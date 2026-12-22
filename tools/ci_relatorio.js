#!/usr/bin/env node
// Relatório de CI: sucesso/falha e tempo de cada item, comparado com o histórico.
// O histórico fica na branch `ci-historico` (arquivo historico.json), só as últimas execuções.
//
// Uso:
//   node tools/ci_relatorio.js --robot results/robot/output.xml --junit results/unit.xml \
//        --historico historico.json --saida results/relatorio [--registrar]
//
// --registrar grava a execução atual no historico.json (usado só em push na main).

const fs = require('fs');
const path = require('path');

const MAX_EXECUCOES = 20; // guardadas na branch
const BASE = 5;           // execuções usadas como referência de tempo (mediana)
const LIMITE_PCT = 0.30;  // 30% mais lento/rápido
const LIMITE_SEG = 0.5;   // e pelo menos 0,5 s de diferença (ignora ruído)

function desescapar(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
}

function atributos(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = desescapar(m[2]);
  return out;
}

// Robot 7 usa <status elapsed="..">; Robot 6 usa starttime/endtime. Vale o último <status> do <test>.
function lerRobot(xml) {
  const itens = [];
  const pilha = [];
  const re = /<suite\b([^>]*)>|<\/suite>|<test\b([^>]*)>([\s\S]*?)<\/test>/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[0].startsWith('</suite')) { pilha.pop(); continue; }
    if (m[0].startsWith('<suite')) { if (!m[0].endsWith('/>')) pilha.push(atributos(m[1]).name); continue; }
    const nome = atributos(m[2]).name;
    const status = [...m[3].matchAll(/<status\b([^>]*?)\/?>([^<]*)/g)].pop();
    if (!status) continue;
    const a = atributos(status[1]);
    let seg = parseFloat(a.elapsed);
    if (Number.isNaN(seg) && a.starttime && a.endtime) seg = (dataRobot(a.endtime) - dataRobot(a.starttime)) / 1000;
    itens.push({ fonte: 'robot', suite: pilha.join(' › '), nome, ok: a.status === 'PASS', seg: Number.isNaN(seg) ? 0 : seg, erro: desescapar(status[2] || '').trim() });
  }
  return itens;
}

function dataRobot(s) { // 20240101 10:00:00.123
  const m = /(\d{4})(\d\d)(\d\d) (\d\d):(\d\d):(\d\d)\.(\d+)/.exec(s);
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]) : NaN;
}

// JUnit do `node --test --test-reporter=junit`
function lerJunit(xml) {
  const itens = [];
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const a = atributos(m[1]);
    const corpo = m[2] || '';
    const falhou = /<failure\b|<error\b/.test(corpo);
    const pulou = /<skipped\b/.test(corpo);
    if (pulou) continue;
    const msg = /<failure\b[^>]*message="([^"]*)"/.exec(corpo);
    itens.push({ fonte: 'unit', suite: a.classname || '', nome: a.name, ok: !falhou, seg: parseFloat(a.time) || 0, erro: msg ? desescapar(msg[1]) : '' });
  }
  return itens;
}

const chave = (i) => `${i.fonte}|${i.suite}|${i.nome}`;

function mediana(v) {
  const s = [...v].sort((a, b) => a - b);
  const n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null;
}

// Compara cada item com a mediana das últimas BASE execuções em que ele passou.
function comparar(itens, historico) {
  const recentes = historico.slice(-BASE);
  return itens.map((i) => {
    const antes = recentes.map((e) => e.itens && e.itens[chave(i)]).filter((x) => x && x.ok).map((x) => x.seg);
    const ref = mediana(antes);
    let tendencia = 'novo';
    if (ref !== null) {
      const dif = i.seg - ref;
      if (dif > LIMITE_SEG && dif / Math.max(ref, 0.001) > LIMITE_PCT) tendencia = 'mais lento';
      else if (-dif > LIMITE_SEG && -dif / Math.max(ref, 0.001) > LIMITE_PCT) tendencia = 'mais rápido';
      else tendencia = 'igual';
    }
    return { ...i, ref, tendencia };
  });
}

function nova(execucao, itens) {
  const mapa = {};
  for (const i of itens) mapa[chave(i)] = { ok: i.ok, seg: Math.round(i.seg * 1000) / 1000 };
  return { ...execucao, passou: itens.every((i) => i.ok), total: itens.length, falhas: itens.filter((i) => !i.ok).length, seg: Math.round(itens.reduce((s, i) => s + i.seg, 0) * 10) / 10, itens: mapa };
}

const fmt = (s) => (s === null || s === undefined ? '—' : s >= 60 ? `${Math.floor(s / 60)}min ${Math.round(s % 60)}s` : `${s.toFixed(2)}s`);
const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function relatorio({ execucao, itens, historico }) {
  const comp = comparar(itens, historico);
  const atual = nova(execucao, itens);
  const falhas = comp.filter((i) => !i.ok);
  const lentos = comp.filter((i) => i.tendencia === 'mais lento');
  const rapidos = comp.filter((i) => i.tendencia === 'mais rápido');
  const novos = comp.filter((i) => i.tendencia === 'novo').length;
  const L = [];
  L.push(`# ${atual.passou ? '✅ PASSOU' : '❌ FALHOU'} — Projeto Dashboard Automação MyHome`);
  L.push('');
  L.push(`Commit \`${(execucao.commit || '').slice(0, 7)}\` na branch \`${execucao.branch || '?'}\` · ${execucao.data || ''}`);
  L.push('');
  L.push(`| Itens | Passaram | Falharam | Tempo somado | Mais lentos | Mais rápidos |`);
  L.push(`|---|---|---|---|---|---|`);
  L.push(`| ${atual.total} | ${atual.total - atual.falhas} | ${atual.falhas} | ${fmt(atual.seg)} | ${lentos.length} | ${rapidos.length} |`);
  if (!historico.length) L.push('\n_Sem histórico ainda: esta execução será a primeira referência de tempo._');
  else if (novos) L.push(`\n_${novos} item(ns) sem histórico para comparar._`);
  if (falhas.length) {
    L.push('\n## ❌ Falhas\n');
    L.push('| Item | Erro |', '|---|---|');
    for (const f of falhas) L.push(`| ${esc(f.suite ? f.suite + ' › ' : '')}${esc(f.nome)} | ${esc(f.erro || '').slice(0, 300)} |`);
  }
  if (lentos.length) {
    L.push(`\n## 🐢 Ficaram mais lentos (mediana das últimas ${BASE} execuções)\n`);
    L.push('| Item | Antes | Agora | Diferença |', '|---|---|---|---|');
    for (const i of lentos.sort((a, b) => b.seg - b.ref - (a.seg - a.ref))) L.push(`| ${esc(i.nome)} | ${fmt(i.ref)} | ${fmt(i.seg)} | +${Math.round(((i.seg - i.ref) / i.ref) * 100)}% |`);
  }
  if (rapidos.length) {
    L.push('\n## 🚀 Ficaram mais rápidos\n');
    L.push('| Item | Antes | Agora | Diferença |', '|---|---|---|---|');
    for (const i of rapidos) L.push(`| ${esc(i.nome)} | ${fmt(i.ref)} | ${fmt(i.seg)} | ${Math.round(((i.seg - i.ref) / i.ref) * 100)}% |`);
  }
  const ult = historico.slice(-5).reverse();
  if (ult.length) {
    L.push('\n## Últimas execuções\n');
    L.push('| Quando | Branch | Commit | Resultado | Itens | Tempo |', '|---|---|---|---|---|---|');
    for (const e of ult) L.push(`| ${e.data || ''} | ${e.branch || ''} | \`${(e.commit || '').slice(0, 7)}\` | ${e.passou ? '✅' : '❌'} | ${e.total} | ${fmt(e.seg)} |`);
  }
  L.push('\n## Todos os itens\n');
  L.push('| | Item | Tempo | Referência | Situação |', '|---|---|---|---|---|');
  for (const i of comp) L.push(`| ${i.ok ? '✅' : '❌'} | ${esc(i.nome)} | ${fmt(i.seg)} | ${fmt(i.ref)} | ${i.tendencia} |`);
  return { markdown: L.join('\n') + '\n', atual, comp };
}

function ler(arq) { return arq && fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : null; }

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const itens = [];
  const rx = ler(arg('--robot'));
  if (rx) itens.push(...lerRobot(rx));
  const jx = ler(arg('--junit'));
  if (jx) itens.push(...lerJunit(jx));
  if (!itens.length) { console.error('Nenhum resultado de teste encontrado.'); process.exit(2); }
  let historico = [];
  const h = ler(arg('--historico'));
  if (h) { try { historico = JSON.parse(h); } catch { historico = []; } }
  const execucao = {
    data: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    commit: process.env.GITHUB_SHA || '',
    branch: process.env.GITHUB_REF_NAME || '',
    run: process.env.GITHUB_RUN_ID || '',
  };
  const { markdown, atual } = relatorio({ execucao, itens, historico });
  const saida = arg('--saida') || 'results/relatorio';
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  fs.writeFileSync(saida + '.md', markdown);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  if (argv.includes('--registrar') && arg('--historico')) {
    // execução que falhou também entra no histórico, mas só as que passaram servem de referência de tempo
    fs.writeFileSync(arg('--historico'), JSON.stringify([...historico, atual].slice(-MAX_EXECUCOES), null, 1) + '\n');
  }
  console.log(markdown);
  process.exit(atual.passou ? 0 : 1);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { lerRobot, lerJunit, comparar, nova, relatorio, chave };
