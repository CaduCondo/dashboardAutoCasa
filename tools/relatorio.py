#!/usr/bin/env python3
"""Relatório do CI: lê os resultados do Robot, compara com as últimas execuções, abre issues e manda UM email.

Uso (o workflow chama nesta ordem):
  python tools/relatorio.py montar  --ambiente DEV --fase rapido=results/rapido/output.xml --fase completo=results/completo/output.xml
  python tools/relatorio.py salvar  --ambiente DEV            guarda o resultado na branch ci-historico (só os últimos 5)
  python tools/relatorio.py issues  --ambiente DEV            uma issue por cenário que falhou (ou comentário na que já está aberta)
  python tools/relatorio.py email   --ambiente DEV [--enviar] monta o email (e envia, se houver SMTP configurado)

Tudo fica em results/relatorio/ (dados.json, email.html, assunto.txt, resumo.md, evidencias.zip).
Variáveis: GITHUB_* (do Actions), GH_TOKEN (issues e push), SMTP_SERVIDOR, SMTP_PORTA, SMTP_USUARIO, SMTP_SENHA, EMAIL_PARA,
           KANBAN_URL (padrão: quadro 7 do CaduCondo).
"""
import argparse
import datetime as dt
import glob
import html
import json
import os
import re
import shutil
import smtplib
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile
from email.message import EmailMessage

PROJETO = 'Projeto Dashboard Automação MyHome'
GUARDAR = 5                      # quantas execuções o histórico guarda por ambiente
GUARDAR_EVIDENCIAS = 10          # quantas pastas de evidência de falha (DEV) ficam na branch
BRANCH = 'ci-historico'
SAIDA = os.path.join('results', 'relatorio')
FUSO = dt.timezone(dt.timedelta(hours=-3), 'Brasília')
ANEXO_MAX = 15 * 1024 * 1024
FASES = {'rapido': 'Fase rápida (smoke + sanity)', 'completo': 'Suíte completa'}
AREA_ETIQUETA = {'painel': 'area:painel', 'planta': 'area:planta', 'home-assistant': 'area:home-assistant',
                 'login': 'area:home-assistant', 'producao': 'area:home-assistant'}
VERDE, VERMELHO, CINZA, AZUL, AMARELO = '#1a7f37', '#cf222e', '#8c959f', '#0969da', '#9a6700'


# ---------------------------------------------------------------- utilidades
def gh_ctx():
    repo = os.environ.get('GITHUB_REPOSITORY', 'CaduCondo/dashboardAutoCasa')
    server = os.environ.get('GITHUB_SERVER_URL', 'https://github.com')
    run = os.environ.get('GITHUB_RUN_ID', '')
    return {
        'repo': repo, 'server': server, 'run_id': run,
        'run_url': f'{server}/{repo}/actions/runs/{run}' if run else '',
        'sha': os.environ.get('GITHUB_SHA') or git('rev-parse', 'HEAD'),
        'ref': os.environ.get('GITHUB_REF_NAME') or git('rev-parse', '--abbrev-ref', 'HEAD'),
        'evento': os.environ.get('GITHUB_EVENT_NAME', 'local'),
        'kanban': os.environ.get('KANBAN_URL', 'https://github.com/users/CaduCondo/projects/7'),
    }


def git(*args, cwd=None, check=False):
    r = subprocess.run(['git', *args], cwd=cwd, capture_output=True, text=True, encoding='utf-8')
    if check and r.returncode:
        raise RuntimeError(f'git {" ".join(args)}: {r.stderr.strip()}')
    return r.stdout.strip()


def seg(td):
    return round(td.total_seconds() if hasattr(td, 'total_seconds') else float(td or 0), 2)


def tempo(s):
    s = float(s or 0)
    if s < 60:
        return f'{s:.1f} s'.replace('.', ',')
    return f'{int(s // 60)} min {int(round(s % 60)):02d} s'


def nome_curto(nome):
    return nome.split(':', 1)[-1].strip() if nome.lower().startswith('cenário:') else nome


def arquivo_dados():
    return os.path.join(SAIDA, 'dados.json')


def ler_json(caminho, padrao):
    try:
        with open(caminho, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return padrao


def gravar_json(caminho, dados):
    os.makedirs(os.path.dirname(caminho) or '.', exist_ok=True)
    with open(caminho, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, indent=2)


def api(metodo, caminho, corpo=None):
    token = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
    if not token:
        raise RuntimeError('Sem GH_TOKEN')
    req = urllib.request.Request(f'https://api.github.com/{caminho}', method=metodo,
                                 data=None if corpo is None else json.dumps(corpo).encode(),
                                 headers={'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
                                          'User-Agent': 'relatorio-ci'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b'null')


# ---------------------------------------------------------------- leitura do Robot
def _mensagens(item, achados):
    for x in getattr(item, 'body', []) or []:
        if getattr(x, 'type', '') == 'MESSAGE':
            achados.append(x)
        else:
            _mensagens(x, achados)
    for extra in ('setup', 'teardown'):
        k = getattr(item, extra, None)
        if k and getattr(k, 'name', None):
            _mensagens(k, achados)


def _erro_mais_fundo(kw):
    for x in getattr(kw, 'body', []) or []:
        if getattr(x, 'type', '') != 'MESSAGE' and getattr(x, 'status', '') == 'FAIL':
            return _erro_mais_fundo(x)
    return getattr(kw, 'message', '') or ''


def _achar(caminho, pasta_base):
    if os.path.exists(caminho):
        return caminho
    return os.path.join(pasta_base, 'browser', 'screenshot', os.path.basename(caminho.replace('\\', '/')))


def ler_fase(caminho, pasta_base):
    from robot.api import ExecutionResult
    res = ExecutionResult(caminho)
    testes = []

    def suites(s):
        for t in s.tests:
            yield s, t
        for filho in s.suites:
            yield from suites(filho)

    for suite, t in suites(res.suite):
        msgs = []
        _mensagens(t, msgs)
        massa = [m.message[6:].strip() for m in msgs if m.message.startswith('MASSA:')]
        # caminhos absolutos do job que rodou o teste: no job do relatório os arquivos estão em pasta_base
        evid = [_achar(m.message[11:].strip(), pasta_base) for m in msgs if m.message.startswith('EVIDENCIA:')]
        falha = [os.path.join(pasta_base, s) for m in msgs if m.html for s in re.findall(r'src="([^"]+\.(?:png|jpe?g))"', m.message)
                 if 'evidencia-' not in s]
        passos = []
        for k in t.body:
            if getattr(k, 'type', '') not in ('KEYWORD',):
                continue
            passos.append({'passo': k.name, 'status': k.status, 'tempo': seg(k.elapsed_time),
                           'erro': _erro_mais_fundo(k) if k.status == 'FAIL' else ''})
        area = next((a for a in ('login', 'planta', 'home-assistant', 'painel', 'producao') if a in t.tags), 'painel')
        testes.append({
            'nome': t.name, 'curto': nome_curto(t.name), 'funcionalidade': suite.name, 'doc': suite.doc.split('\n')[0],
            'tags': list(t.tags), 'area': area, 'status': t.status, 'tempo': seg(t.elapsed_time),
            'erro': t.message, 'passos': passos, 'massa': list(dict.fromkeys(massa)),
            'evidencias': [e for e in evid if os.path.exists(e)], 'fotos_falha': [f for f in falha if os.path.exists(f)],
        })
    st = res.statistics.total
    return {'status': res.suite.status, 'tempo': seg(res.suite.elapsed_time), 'total': st.total,
            'passou': st.passed, 'falhou': st.failed, 'pulou': st.skipped, 'testes': testes,
            'pasta': pasta_base}


# ---------------------------------------------------------------- montar
def commits_do_pacote(base, limite=30):
    if base and git('cat-file', '-t', base) == 'commit':
        faixa = [f'{base}..HEAD']
    else:
        faixa = ['-n', '10']
    linhas = git('log', '--no-merges', f'--max-count={limite}', '--format=%h%x1f%s%x1f%an%x1f%ad', '--date=format:%d/%m %H:%M', *faixa)
    return [dict(zip(('sha', 'assunto', 'autor', 'quando'), ln.split('\x1f'))) for ln in linhas.splitlines() if ln]


def cmd_montar(a):
    ctx = gh_ctx()
    historico = ler_json(a.historico, []) if a.historico else []
    fases = {}
    for f in a.fase:
        nome, caminho = f.split('=', 1)
        if os.path.exists(caminho):
            fases[nome] = ler_fase(caminho, os.path.dirname(caminho))
        else:
            fases[nome] = None
    ordem = [n for n in FASES if n in fases]
    rodou = [n for n in ordem if fases[n]]
    passou = bool(rodou) and all(fases[n] and fases[n]['status'] == 'PASS' for n in ordem)
    # cenários: tempo da suíte completa quando ela rodou, senão da fase rápida
    cen = {}
    for n in ordem:
        for t in (fases[n] or {}).get('testes', []):
            if n == 'completo' or t['nome'] not in cen:
                cen[t['nome']] = dict(t, fase=n)
    falhas = [dict(t, fase=n) for n in rodou for t in fases[n]['testes'] if t['status'] == 'FAIL']
    base = a.base or (historico[-1]['sha'] if historico else '')
    dados = {
        'ambiente': a.ambiente, 'resultado': 'PASSOU' if passou else 'FALHOU', 'quando': dt.datetime.now(FUSO).isoformat(timespec='seconds'),
        'ctx': ctx, 'fases': fases, 'ordem': ordem, 'cenarios': cen, 'falhas': falhas,
        'tempo_total': round(sum(fases[n]['tempo'] for n in rodou), 2),
        'commits': commits_do_pacote(base), 'base': base, 'anterior': historico[-(GUARDAR - 1):] if historico else [],
        'issues': [],
    }
    gravar_json(arquivo_dados(), dados)
    print(f'{a.ambiente}: {dados["resultado"]} ({len(falhas)} falha(s), {tempo(dados["tempo_total"])})')


def entrada_historico(d):
    soma = lambda k: sum((d['fases'][n] or {}).get(k, 0) for n in d['ordem'] if d['fases'][n])
    return {
        'quando': d['quando'], 'sha': d['ctx']['sha'], 'execucao': d['ctx']['run_url'], 'resultado': d['resultado'],
        'tempo': d['tempo_total'], 'cenarios_total': len(d['cenarios']),
        'cenarios_ok': sum(1 for t in d['cenarios'].values() if t['status'] == 'PASS'),
        'falhou': len(d['falhas']), 'execucoes': soma('total'),
        'fases': {n: ({'status': f['status'], 'tempo': f['tempo'], 'total': f['total'], 'falhou': f['falhou']} if f else None)
                  for n, f in d['fases'].items()},
        'cenarios': {k: v['tempo'] for k, v in d['cenarios'].items()},
    }


# ---------------------------------------------------------------- histórico (branch ci-historico)
def baixar_historico(destino):
    """Copia historico/*.json da branch ci-historico para a pasta destino (vazio se a branch ainda não existe)."""
    os.makedirs(os.path.join(destino, 'historico'), exist_ok=True)
    git('fetch', '--depth=1', 'origin', f'+refs/heads/{BRANCH}:refs/remotes/origin/{BRANCH}')
    for amb in ('dev', 'prod'):
        conteudo = git('show', f'origin/{BRANCH}:historico/{amb}.json')
        if conteudo:
            with open(os.path.join(destino, 'historico', f'{amb}.json'), 'w', encoding='utf-8') as f:
                f.write(conteudo)


def cmd_baixar(a):
    baixar_historico(a.dir)
    print(f'Histórico em {a.dir}/historico')


def cmd_salvar(a):
    """Acrescenta esta execução ao histórico do ambiente, mantém só as últimas 5 e grava a branch como um commit só."""
    d = ler_json(arquivo_dados(), None)
    amb = a.ambiente.lower()
    for tentativa in range(4):
        trabalho = tempfile.mkdtemp(prefix='ci-historico-')
        git('fetch', '--depth=1', 'origin', f'+refs/heads/{BRANCH}:refs/remotes/origin/{BRANCH}')
        antigo = git('rev-parse', '--verify', '-q', f'refs/remotes/origin/{BRANCH}')
        git('worktree', 'add', '--detach', trabalho, check=True)
        try:
            git('checkout', '-q', '--orphan', 'ci-historico-novo', cwd=trabalho, check=True)
            git('rm', '-rq', '--cached', '.', cwd=trabalho)
            for item in os.listdir(trabalho):
                if item != '.git':
                    caminho = os.path.join(trabalho, item)
                    shutil.rmtree(caminho) if os.path.isdir(caminho) else os.remove(caminho)
            if antigo:
                arq = subprocess.run(['git', 'archive', antigo], capture_output=True)
                if arq.returncode == 0:
                    import io
                    import tarfile
                    tarfile.open(fileobj=io.BytesIO(arq.stdout)).extractall(trabalho)
            hist_arq = os.path.join(trabalho, 'historico', f'{amb}.json')
            hist = ler_json(hist_arq, [])
            hist = [h for h in hist if h.get('execucao') != d['ctx']['run_url'] or not h.get('execucao')]
            hist.append(entrada_historico(d))
            hist = hist[-GUARDAR:]
            gravar_json(hist_arq, hist)
            # evidências das falhas (só DEV: produção mostra a casa e o repositório é público)
            if a.ambiente == 'DEV' and d['falhas']:
                pasta = os.path.join(trabalho, 'evidencias', d['ctx']['run_id'] or 'local')
                os.makedirs(pasta, exist_ok=True)
                for t in d['falhas']:
                    for foto in t["fotos_falha"] + t["evidencias"]:
                        alvo = f'{t["fase"]}-{os.path.basename(foto)}'
                        shutil.copy(foto, os.path.join(pasta, alvo))
            pastas = sorted(glob.glob(os.path.join(trabalho, 'evidencias', '*')),
                            key=lambda p: int(os.path.basename(p)) if os.path.basename(p).isdigit() else 0)
            for velha in pastas[:-GUARDAR_EVIDENCIAS]:
                shutil.rmtree(velha)
            with open(os.path.join(trabalho, 'README.md'), 'w', encoding='utf-8') as f:
                f.write('# Histórico do CI\n\nGerado pelo `tools/relatorio.py`. Guarda só as últimas 5 execuções de cada ambiente '
                        '(`historico/dev.json`, `historico/prod.json`) e as fotos das falhas mais recentes de DEV (`evidencias/`).\n'
                        'A branch é refeita a cada execução, então resultados antigos somem de verdade.\n')
            git('add', '-A', cwd=trabalho, check=True)
            git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
                'commit', '-qm', f'historico: {a.ambiente} {d["resultado"]} {d["ctx"]["sha"][:7]}', cwd=trabalho, check=True)
            lease = f'--force-with-lease=refs/heads/{BRANCH}:{antigo}' if antigo else '--force'
            r = subprocess.run(['git', 'push', lease, 'origin', f'HEAD:refs/heads/{BRANCH}'], cwd=trabalho, capture_output=True, text=True)
            if r.returncode == 0:
                print(f'Histórico {amb}: {len(hist)} execução(ões) guardada(s)')
                return
            print(f'Tentativa {tentativa + 1}: outro job gravou ao mesmo tempo, tentando de novo. {r.stderr.strip()[:200]}')
        finally:
            git('worktree', 'remove', '--force', trabalho)
            git('branch', '-D', 'ci-historico-novo')
    print('::warning::Não consegui gravar o histórico do CI.')


# ---------------------------------------------------------------- issues
def corpo_issue(d, t):
    ctx = d['ctx']
    amb = d['ambiente']
    linhas = [f'Aberta pelo CI ({amb}) porque este cenário falhou. Ela some do quadro quando for corrigida e fechada.', '',
              '## O que falhou', '',
              f'- **Ambiente:** {amb}',
              f'- **Fase:** {FASES.get(t["fase"], t["fase"])}',
              f'- **Funcionalidade:** {t["funcionalidade"]} ({t["doc"]})',
              f'- **Tags:** {", ".join(t["tags"])}',
              f'- **Commit:** [{ctx["sha"][:7]}]({ctx["server"]}/{ctx["repo"]}/commit/{ctx["sha"]})',
              f'- **Execução:** {ctx["run_url"] or "local"}', '',
              '**Erro:**', '```', (t['erro'] or '(sem mensagem)')[:1500], '```', '',
              '## Passo a passo', '']
    icone = {'PASS': '✅', 'FAIL': '❌', 'NOT RUN': '⏭️', 'SKIP': '⏭️'}
    for i, p in enumerate(t['passos'], 1):
        extra = f' — `{p["erro"][:300]}`' if p['erro'] else ''
        linhas.append(f'{i}. {icone.get(p["status"], "•")} {p["passo"]} ({tempo(p["tempo"])}){extra}')
    linhas += ['', '## Massa usada', '']
    linhas += [f'- {m}' for m in t['massa']] or ['- (o cenário não registrou massa)']
    linhas += ['', '## Evidência', '']
    if amb == 'DEV':
        raw = f'https://raw.githubusercontent.com/{ctx["repo"]}/{BRANCH}/evidencias/{ctx["run_id"] or "local"}'
        fotos = [f'{t["fase"]}-{os.path.basename(f)}' for f in t['fotos_falha'] + t['evidencias']]
        linhas += [f'![{f}]({raw}/{f})' for f in fotos] or ['(sem foto)']
        linhas += ['', f'Log completo com todos os passos e fotos: artefato **evidencias-dev** da [execução]({ctx["run_url"]}).']
    else:
        linhas += ['As fotos de produção mostram a casa, então **não** vão para o GitHub (repositório público). '
                   'Estão anexadas no email do relatório e na pasta `results/` do notebook.']
    linhas += ['', '## Como reproduzir', '', '```bash']
    if amb == 'DEV':
        linhas.append(f'python -m robot --outputdir results/robot --test "{t["nome"]}" tests/robot/features')
    else:
        linhas.append(f'BASE_URL=http://homeassistant.local/local/painel python -m robot --outputdir results/producao --test "{t["nome"]}" tests/robot/producao')
    linhas += ['```']
    return '\n'.join(linhas)


def cmd_issues(a):
    d = ler_json(arquivo_dados(), None)
    repo = d['ctx']['repo']
    if not d['falhas']:
        print('Nenhuma falha, nenhuma issue.')
        return
    try:
        abertas = api('GET', f'repos/{repo}/issues?state=open&labels=origem:ci&per_page=100')
    except Exception as e:  # noqa: BLE001
        print(f'::warning::Não consegui listar as issues: {e}')
        return
    por_titulo = {i['title']: i for i in abertas}
    feitas = {}
    for t in d['falhas']:
        titulo = f'[CI {d["ambiente"]}] Falhou: {t["curto"]}'
        if titulo in feitas:
            continue
        corpo = corpo_issue(d, t)
        try:
            if titulo in por_titulo:
                i = por_titulo[titulo]
                api('POST', f'repos/{repo}/issues/{i["number"]}/comments', {'body': 'Falhou de novo.\n\n' + corpo})
                novo = False
            else:
                i = api('POST', f'repos/{repo}/issues', {
                    'title': titulo, 'body': corpo,
                    'labels': ['tipo:bug', 'origem:ci', 'estado:pronto', 'prioridade:alta', AREA_ETIQUETA.get(t['area'], 'area:painel')]})
                novo = True
            feitas[titulo] = {'numero': i['number'], 'url': i['html_url'], 'titulo': titulo, 'nova': novo, 'fase': t['fase']}
            print(f'#{i["number"]} {"aberta" if novo else "comentada"}: {titulo}')
        except Exception as e:  # noqa: BLE001
            print(f'::warning::Não consegui abrir a issue "{titulo}": {e}')
    d['issues'] = list(feitas.values())
    gravar_json(arquivo_dados(), d)
    with open(os.path.join(SAIDA, 'issues.txt'), 'w') as f:
        f.write('\n'.join(str(i['numero']) for i in feitas.values() if i['nova']))


# ---------------------------------------------------------------- email
def barra(valor, maximo, cor, largura=100):
    pct = 0 if not maximo else max(1, min(100, round(100 * valor / maximo)))
    return (f'<table role="presentation" width="{largura}%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">'
            f'<tr><td width="{pct}%" style="background:{cor};height:12px;font-size:0;line-height:0">&nbsp;</td>'
            f'<td style="background:#eaeef2;height:12px;font-size:0;line-height:0">&nbsp;</td></tr></table>')


def variacao(atual, anteriores):
    """Texto e cor da variação contra a média das execuções anteriores (mais rápido = verde)."""
    ant = [x for x in anteriores if x]
    if not ant or not atual:
        return '<span style="color:#8c959f">sem histórico</span>'
    media = sum(ant) / len(ant)
    pct = 100 * (atual - media) / media
    if abs(pct) < 10:
        return f'<span style="color:#57606a">≈ igual ({pct:+.0f}%)</span>'
    cor, seta, txt = (VERMELHO, '▲', 'mais lento') if pct > 0 else (VERDE, '▼', 'mais rápido')
    return f'<span style="color:{cor};font-weight:600">{seta} {abs(pct):.0f}% {txt}</span>'


def tile(titulo, valor, sub, cor='#1f2328'):
    return (f'<td width="25%" valign="top" style="padding:6px"><table role="presentation" width="100%" style="border:1px solid #d0d7de;border-radius:8px">'
            f'<tr><td style="padding:12px"><div style="font-size:12px;color:#57606a">{titulo}</div>'
            f'<div style="font-size:24px;font-weight:700;color:{cor};margin:4px 0">{valor}</div>'
            f'<div style="font-size:12px;color:#57606a">{sub}</div></td></tr></table></td>')


def secao(titulo, conteudo, sub=''):
    s = f'<div style="font-size:12px;color:#57606a;margin:-6px 0 8px">{sub}</div>' if sub else ''
    return (f'<h2 style="font-size:16px;margin:28px 0 8px;border-bottom:1px solid #d0d7de;padding-bottom:6px">{titulo}</h2>{s}{conteudo}')


def montar_email(d, fotos=None):
    """fotos: nome do cenário -> src da foto da falha (cid: no email, caminho no arquivo de prévia)."""
    fotos = fotos or {}
    e = html.escape
    ctx, amb, ok = d['ctx'], d['ambiente'], d['resultado'] == 'PASSOU'
    icone = '✅' if ok else '❌'
    assunto = f'{icone} {PROJETO} - {amb} - {d["resultado"]}'
    ant = d['anterior']
    cen = d['cenarios']
    total = len(cen)
    passou = sum(1 for t in cen.values() if t['status'] == 'PASS')
    pulou = sum(1 for t in cen.values() if t['status'] == 'SKIP')
    nao_rodou = [n for n in d['ordem'] if not d['fases'][n]]
    taxa = (100 * passou / (total - pulou)) if total - pulou else 0
    cor = VERDE if ok else VERMELHO
    h = []
    h.append('<div style="font-family:Segoe UI,Roboto,Arial,sans-serif;color:#1f2328;max-width:760px;margin:0 auto">')
    h.append(f'<div style="background:{cor};color:#fff;padding:18px 20px;border-radius:10px">'
             f'<div style="font-size:13px;opacity:.9">{e(PROJETO)} · ambiente {amb}</div>'
             f'<div style="font-size:24px;font-weight:700;margin-top:4px">{icone} {d["resultado"]}</div>'
             f'<div style="font-size:13px;margin-top:6px;opacity:.95">{dt.datetime.fromisoformat(d["quando"]).strftime("%d/%m/%Y %H:%M")} (Brasília) · '
             f'commit <a style="color:#fff" href="{ctx["server"]}/{ctx["repo"]}/commit/{ctx["sha"]}">{ctx["sha"][:7]}</a> · branch {e(ctx["ref"])}</div></div>')
    if nao_rodou:
        h.append('<p style="background:#fff8c5;border:1px solid #d4a72c;padding:10px;border-radius:6px;margin-top:14px">'
                 f'⛔ A fase rápida falhou, então <b>a suíte completa não rodou</b> e este pacote <b>não deve seguir</b> '
                 f'(nem Release, nem produção) até a correção.</p>')

    # KPIs
    tempos_ant = [x['tempo'] for x in ant]
    h.append('<table role="presentation" width="100%" style="margin-top:14px"><tr>')
    h.append(tile('Cenários que passaram', f'{passou}/{total}', f'{taxa:.0f}% de sucesso' + (f' · {pulou} pulado(s)' if pulou else ''), cor))
    h.append(tile('Falhas', str(len(d['falhas'])), f'{len(d["issues"])} issue(s) no quadro' if d['issues'] else 'nenhuma issue nova',
                  VERMELHO if d['falhas'] else VERDE))
    h.append(tile('Tempo total', tempo(d['tempo_total']), variacao(d['tempo_total'], tempos_ant)))
    rapida = d['fases'].get('rapido')
    h.append(tile('Fase rápida', tempo(rapida['tempo']) if rapida else '—',
                  ('limite 5 min · ' + ('dentro' if rapida and rapida['tempo'] <= 300 else 'ESTOUROU')) if rapida else 'não rodou',
                  VERMELHO if rapida and rapida['tempo'] > 300 else '#1f2328'))
    h.append('</tr></table>')

    # Fases
    linhas = []
    for n in d['ordem']:
        f = d['fases'][n]
        if not f:
            linhas.append(f'<tr><td style="padding:6px">{FASES[n]}</td><td style="color:{CINZA}">⏭️ não rodou</td><td></td><td></td></tr>')
            continue
        st = '✅ passou' if f['status'] == 'PASS' else '❌ falhou'
        linhas.append(f'<tr><td style="padding:6px">{FASES[n]}</td><td>{st}</td>'
                      f'<td>{f["passou"]} ok · {f["falhou"]} falha · {f["pulou"]} pulado</td><td align="right">{tempo(f["tempo"])}</td></tr>')
    h.append(secao('Fases', '<table width="100%" style="border-collapse:collapse;font-size:14px">'
                   '<tr style="color:#57606a;font-size:12px"><td style="padding:6px">Fase</td><td>Resultado</td><td>Cenários</td><td align="right">Tempo</td></tr>'
                   + ''.join(linhas) + '</table>',
                   'A suíte completa só roda se a fase rápida passar (pacote com smoke vermelho é rejeitado).'))

    # Últimas execuções
    serie = ant + [{'quando': d['quando'], 'tempo': d['tempo_total'], 'resultado': d['resultado'],
                    'cenarios_ok': passou, 'cenarios_total': total, 'sha': ctx['sha'], 'atual': True}]
    maxt = max(x['tempo'] for x in serie) or 1
    rows = []
    for x in serie:
        quando = dt.datetime.fromisoformat(x['quando']).strftime('%d/%m %H:%M')
        corb = VERDE if x['resultado'] == 'PASSOU' else VERMELHO
        tag = ' <b>(esta)</b>' if x.get('atual') else ''
        tx = (100 * x['cenarios_ok'] / x['cenarios_total']) if x.get('cenarios_total') else 0
        rows.append(f'<tr><td style="padding:4px 6px;white-space:nowrap;font-size:12px">{quando}{tag}<br><span style="color:#57606a">{x["sha"][:7]}</span></td>'
                    f'<td width="55%">{barra(x["tempo"], maxt, corb)}</td>'
                    f'<td align="right" style="font-size:12px;white-space:nowrap">{tempo(x["tempo"])}</td>'
                    f'<td align="right" style="font-size:12px;white-space:nowrap;color:{corb}">{tx:.0f}% ok</td></tr>')
    h.append(secao(f'Últimas {len(serie)} execuções ({amb})', '<table width="100%" style="border-collapse:collapse">' + ''.join(rows) + '</table>',
                   'Barra = tempo total. Verde passou, vermelho falhou. O histórico guarda só as 5 mais recentes.'))

    # Tempo por cenário
    maxc = max([t['tempo'] for t in cen.values()] or [1]) or 1
    rows = []
    for nome, t in sorted(cen.items(), key=lambda kv: -kv[1]['tempo']):
        hist = [x['cenarios'].get(nome) for x in ant if x.get('cenarios')]
        st = {'PASS': '✅', 'FAIL': '❌', 'SKIP': '⏭️'}.get(t['status'], '•')
        corb = VERMELHO if t['status'] == 'FAIL' else (CINZA if t['status'] == 'SKIP' else AZUL)
        marca = ' <span style="font-size:11px;color:#9a6700">smoke</span>' if 'smoke' in t['tags'] else (
            ' <span style="font-size:11px;color:#8250df">sanity</span>' if 'sanity' in t['tags'] else '')
        rows.append(f'<tr><td style="padding:3px 6px;font-size:12px">{st} {e(t["curto"])}{marca}<br>'
                    f'<span style="color:#57606a;font-size:11px">{e(t["funcionalidade"])}</span></td>'
                    f'<td width="28%">{barra(t["tempo"], maxc, corb)}</td>'
                    f'<td align="right" style="font-size:12px;white-space:nowrap">{tempo(t["tempo"])}</td>'
                    f'<td align="right" style="font-size:11px;white-space:nowrap">{variacao(t["tempo"], hist)}</td></tr>')
    h.append(secao('Tempo de cada cenário', '<table width="100%" style="border-collapse:collapse">' + ''.join(rows) + '</table>',
                   'Comparado com a média das execuções anteriores guardadas. Variação abaixo de 10% conta como igual.'))

    # Falhas e issues
    if d['falhas']:
        itens = []
        por_titulo = {i['titulo']: i for i in d['issues']}
        for t in d['falhas']:
            i = por_titulo.get(f'[CI {amb}] Falhou: {t["curto"]}')
            link = (f'<a href="{i["url"]}">#{i["numero"]}</a> ({"nova" if i["nova"] else "já estava aberta, ganhou comentário"})' if i
                    else '<span style="color:#57606a">sem issue (Pull Request ou sem permissão)</span>')
            passo = next((p for p in t['passos'] if p['status'] == 'FAIL'), None)
            itens.append(f'<li style="margin-bottom:10px"><b>{e(t["curto"])}</b> · {FASES[t["fase"]]} · {link}<br>'
                         f'<span style="font-size:12px">Passo: {e(passo["passo"]) if passo else "preparação do cenário"}</span><br>'
                         f'<code style="font-size:12px;color:{VERMELHO}">{e((t["erro"] or "")[:300])}</code>'
                         + (f'<br><img src="{fotos[t["nome"]]}" alt="tela no momento da falha" width="560" '
                            f'style="max-width:100%;border:1px solid #d0d7de;margin-top:6px">' if t['nome'] in fotos else '') + '</li>')
        h.append(secao('Falhas', f'<ol style="padding-left:20px">{"".join(itens)}</ol>'
                       f'<p><a href="{ctx["kanban"]}">Abrir o quadro Kanban</a></p>'))

    # Commits
    if d['commits']:
        itens = ''.join(f'<li><a href="{ctx["server"]}/{ctx["repo"]}/commit/{c["sha"]}"><code>{c["sha"]}</code></a> {e(c["assunto"])} '
                        f'<span style="color:#57606a;font-size:12px">({e(c["autor"])}, {c["quando"]})</span></li>' for c in d['commits'])
        desde = f' desde a última execução de {amb} ({d["base"][:7]})' if d['base'] else ''
        h.append(secao('O que está neste pacote', f'<ul style="padding-left:20px;font-size:13px">{itens}</ul>', f'{len(d["commits"])} commit(s){desde}.'))

    # Evidências
    ev = ('Todos os cenários têm foto da tela no fim (e uma no momento exato da falha). Estão no anexo <b>evidencias.zip</b> '
          f'(abra <code>log.html</code>: cada passo com a foto) ')
    if ctx['run_url']:
        ev += f'e na <a href="{ctx["run_url"]}">execução do GitHub Actions</a>.' if amb == 'DEV' else '. Produção não envia fotos ao GitHub.'
    h.append(secao('Evidências', f'<p style="font-size:13px">{ev}</p>'))
    h.append(f'<p style="font-size:11px;color:#8c959f;margin-top:30px">Email automático do CI ({e(ctx["evento"])}). '
             f'Um email por execução de {amb}; Pull Requests não mandam email.</p></div>')
    return assunto, ''.join(h)


def resumo_md(d, assunto):
    linhas = [f'## {assunto}', '', '| Fase | Resultado | Cenários | Tempo |', '|---|---|---|---|']
    for n in d['ordem']:
        f = d['fases'][n]
        linhas.append(f'| {FASES[n]} | ' + (f'{"✅" if f["status"] == "PASS" else "❌"} | {f["passou"]}/{f["total"]} | {tempo(f["tempo"])} |' if f
                                          else '⏭️ não rodou | — | — |'))
    if d['falhas']:
        linhas += ['', '### Falhas', ''] + [f'- ❌ **{t["curto"]}** ({FASES[t["fase"]]}): `{(t["erro"] or "")[:200]}`' for t in d['falhas']]
    if d['issues']:
        linhas += [''] + [f'- [#{i["numero"]}]({i["url"]}) {i["titulo"]}' for i in d['issues']]
    return '\n'.join(linhas) + '\n'


def zip_evidencias(d):
    destino = os.path.join(SAIDA, 'evidencias.zip')
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED) as z:
        for n in d['ordem']:
            f = d['fases'][n]
            if not f:
                continue
            for arq in ('log.html', 'report.html'):
                p = os.path.join(f['pasta'], arq)
                if os.path.exists(p):
                    z.write(p, f'{n}/{arq}')
            for foto in glob.glob(os.path.join(f['pasta'], 'browser', 'screenshot', '*')):
                z.write(foto, f'{n}/browser/screenshot/{os.path.basename(foto)}')
    return destino


def cmd_email(a):
    d = ler_json(arquivo_dados(), None)
    primeira = {}
    for t in d['falhas']:
        foto = (t['fotos_falha'] + t['evidencias'] or [None])[0]
        if foto and t['nome'] not in primeira:
            primeira[t['nome']] = foto
    primeira = dict(list(primeira.items())[:5])  # no máximo 5 fotos no corpo; todas vão no anexo
    cids = {nome: f'falha{i}' for i, nome in enumerate(primeira)}
    assunto, corpo = montar_email(d, {n: 'cid:' + c for n, c in cids.items()})
    _, previa = montar_email(d, {n: os.path.relpath(os.path.abspath(f), os.path.abspath(SAIDA)) for n, f in primeira.items()})
    with open(os.path.join(SAIDA, 'assunto.txt'), 'w', encoding='utf-8') as f:
        f.write(assunto)
    with open(os.path.join(SAIDA, 'email.html'), 'w', encoding='utf-8') as f:
        f.write(f'<!doctype html><html><head><meta charset="utf-8"><title>{html.escape(assunto)}</title></head><body>{previa}</body></html>')
    md = resumo_md(d, assunto)
    with open(os.path.join(SAIDA, 'resumo.md'), 'w', encoding='utf-8') as f:
        f.write(md)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write(md)
    anexo = zip_evidencias(d)
    print(assunto)
    if not a.enviar:
        return
    cfg = {k: os.environ.get(k, '') for k in ('SMTP_SERVIDOR', 'SMTP_PORTA', 'SMTP_USUARIO', 'SMTP_SENHA', 'EMAIL_PARA')}
    if not (cfg['SMTP_USUARIO'] and cfg['SMTP_SENHA'] and cfg['EMAIL_PARA']):
        print('::warning::Email não enviado: faltam os segredos SMTP_USUARIO, SMTP_SENHA e EMAIL_PARA (veja docs/CI.md).')
        return
    msg = EmailMessage()
    msg['Subject'] = assunto
    msg['From'] = f'CI MyHome <{cfg["SMTP_USUARIO"]}>'
    msg['To'] = cfg['EMAIL_PARA']
    msg.set_content(md)
    msg.add_alternative(f'<html><body>{corpo}</body></html>', subtype='html')
    parte_html = msg.get_payload()[1]
    for nome, cid in cids.items():
        foto = primeira[nome]
        sub = 'png' if foto.endswith('.png') else 'jpeg'
        with open(foto, 'rb') as f:
            parte_html.add_related(f.read(), maintype='image', subtype=sub, cid=f'<{cid}>', filename=os.path.basename(foto))
    if os.path.getsize(anexo) <= ANEXO_MAX:
        with open(anexo, 'rb') as f:
            msg.add_attachment(f.read(), maintype='application', subtype='zip', filename='evidencias.zip')
    servidor = cfg['SMTP_SERVIDOR'] or 'smtp.gmail.com'
    porta = int(cfg['SMTP_PORTA'] or 465)
    cls = smtplib.SMTP_SSL if porta == 465 else smtplib.SMTP
    with cls(servidor, porta, timeout=60) as s:
        if porta != 465:
            s.starttls()
        s.login(cfg['SMTP_USUARIO'], cfg['SMTP_SENHA'])
        s.send_message(msg)
    print(f'Email enviado para {cfg["EMAIL_PARA"].split("@")[0]}@…')


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('baixar')
    s.add_argument('--dir', default='.ci-historico')
    s = sub.add_parser('montar')
    s.add_argument('--ambiente', required=True, choices=['DEV', 'PROD'])
    s.add_argument('--fase', action='append', default=[], help='nome=caminho/output.xml (rapido, completo)')
    s.add_argument('--historico', help='arquivo json com as execuções anteriores')
    s.add_argument('--base', help='commit da execução anterior (para listar os commits do pacote)')
    for nome in ('salvar', 'issues', 'email'):
        s = sub.add_parser(nome)
        s.add_argument('--ambiente', required=True, choices=['DEV', 'PROD'])
        if nome == 'email':
            s.add_argument('--enviar', action='store_true')
    a = p.parse_args(argv)
    {'baixar': cmd_baixar, 'montar': cmd_montar, 'salvar': cmd_salvar, 'issues': cmd_issues, 'email': cmd_email}[a.cmd](a)


if __name__ == '__main__':
    sys.exit(main())
