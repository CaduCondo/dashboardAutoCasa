# CI: testes em duas fases, produção e relatório por email

Resumo: **primeiro a fase rápida (smoke + sanity, até 5 minutos). Se ela falhar, o pacote para ali**: a suíte completa não roda, o Pull Request fica vermelho e a Release não sai. Cada cenário que falhar vira uma issue com o passo a passo, a massa e a evidência, e chega **um** email por execução com o relatório.

## 1. As duas fases

| Fase | O que roda | Tempo | Se falhar |
|---|---|---|---|
| **Rápida** | lint, testes de lógica, Robot **smoke** (o que não pode quebrar de jeito nenhum) + **sanity** (o caminho principal da área que mudou) | limite de **5 min** (hoje uns 50 s) | o pacote é rejeitado: nada mais roda |
| **Completa** | todos os cenários Robot + ensaio dos testes de produção contra o Home Assistant simulado | uns 2 min | issue, email, PR vermelho, sem Release |

### Por que a completa não roda quando a rápida falha

É o que a literatura de testes manda. O ISTQB define o smoke test como o conjunto que cobre o principal "para decidir se o sistema funciona bem o bastante **antes de começar os testes planejados**" ([glossário ISTQB, via Imbus](https://www.imbus.de/en/glossar/term/smoke-test)); ele também é chamado de *build verification test*, e um build que não passa nele é **rejeitado** e volta para o desenvolvimento ([Wikipedia](https://en.wikipedia.org/wiki/Smoke_testing_(software))). No CI isso é o princípio de *fail fast* ([Software Sustainability Institute](https://www.software.ac.uk/blog/continuous-integration-fail-fast-and-fail-first), [CloudBees](https://www.cloudbees.com/blog/the-smoke-sanity-and-regression-testing-triad)). Rodar a completa num pacote quebrado gastaria tempo, geraria falhas em cascata (ruído) e não mudaria a decisão: o pacote não sobe.

### Smoke e sanity

- **Smoke** (`[Tags] smoke`, 9 cenários): o painel abre com blocos, câmeras e cenas; ligar uma luz; a planta 3D desenha a casa; conecta ao Home Assistant e traz os estados sem mandar comandos; o comando certo chega ao Home Assistant; ar-condicionado, persiana, TV e **portão**; Home Assistant fora do ar não derruba o painel; entrar com o login do Home Assistant; renovação do acesso (o tablet não pode "deslogar" sozinho).
- **Sanity** (`[Tags] sanity`, 12 cenários): o caminho principal de cada área (painel, planta, home-assistant, login). Só roda o sanity da área que o pacote mexeu. Quem decide é `tools/selecionar_testes.js`, a partir dos arquivos alterados:

| Mudou | Sanity que roda |
|---|---|
| `js/plan3d.js`, `js/plan-data.js`, `docs/plantas/` | planta |
| `js/bridge.js`, `tests/mock-ha*.js` | home-assistant e login |
| `js/ui.js` | painel |
| `css/` | painel e planta |
| `js/core.js`, `js/logic.js`, `index.html`, `vendor/`, frases do Robot | todas as áreas |
| um arquivo `tests/robot/features/0N_*.robot` | a área daquele arquivo |
| só documentação ou workflow | nenhum (só o smoke) |

Cenário novo: coloque `smoke` só se ele for daquilo que não pode quebrar de jeito nenhum (a fase rápida tem limite de 5 minutos); `sanity` se for o caminho principal da área.

## 2. Produção

Regra: **nunca mexer em aparelho real nem em dado real**. O navegador de teste começa limpo, sem o login e sem os vínculos do tablet.

| Fase | Arquivo | O que faz |
|---|---|---|
| Rápida | `tests/robot/producao/01_fumaca.robot` | Somente leitura: painel abre, câmeras, planta 3D, sem erros. Com `HA_TOKEN`, conecta ao Home Assistant **sem nenhum vínculo** (não tem como mandar comando a aparelho nenhum). |
| Completa | `tests/robot/producao/02_ponta_a_ponta.robot` | Cria um **interruptor virtual** no Home Assistant (`input_boolean` "CI Teste Painel ...", sem aparelho por trás), vincula à luz 1 só no navegador de teste, liga pelo painel, confere no Home Assistant, desliga pelo Home Assistant, confere no painel e **apaga o interruptor no fim, passando ou falhando**. Antes e depois da suíte, apaga sobras de execuções interrompidas. |

`tools/ha_massa.js` só aceita apagar ou mudar entidades `input_boolean.ci_teste_painel_*`: qualquer outra é recusada.

O CI de DEV ensaia estes testes contra o Home Assistant simulado (que também sabe criar e apagar `input_boolean`), então eles chegam à casa já testados.

## 3. Relatório por email

Título:

```
✅ Projeto Dashboard Automação MyHome - DEV - PASSOU
❌ Projeto Dashboard Automação MyHome - PROD - FALHOU
```

Corpo (feito com tabelas, que aparecem certo no Gmail e no Outlook):

- **KPIs**: cenários que passaram e taxa de sucesso; falhas e issues; tempo total comparado com a média das execuções anteriores; tempo da fase rápida contra o limite de 5 minutos.
- **Fases**: o que passou, falhou ou não rodou, com o tempo de cada uma.
- **Últimas 5 execuções**: barra de tempo total e taxa de sucesso de cada uma.
- **Tempo de cada cenário**: barra, tempo e "▲ 27% mais lento" ou "▼ 15% mais rápido" contra a média anterior (menos de 10% conta como igual).
- **Falhas**: cada uma com link direto para a issue, o passo que falhou, o erro e a foto da tela no momento da falha; link para o quadro Kanban.
- **O que está neste pacote**: commits desde a execução anterior do mesmo ambiente.
- **Evidências**: anexo `evidencias.zip` com `log.html` (cada passo com a foto), `report.html` e as fotos de **todos** os cenários.

### Histórico (só os últimos 5)

Fica na branch `ci-historico` (`historico/dev.json` e `historico/prod.json`). A cada execução a branch é refeita com um commit só, guardando as 5 mais recentes de cada ambiente: quando entra a 6ª, a mais antiga sai de verdade. Pull Requests leem o histórico para comparar, mas não gravam.

### Issues das falhas

Uma por cenário que falhou, título `[CI DEV] Falhou: <cenário>`, etiquetas `tipo:bug`, `origem:ci`, `estado:pronto`, `prioridade:alta` e a área. Corpo: ambiente, fase, commit, execução, erro, **passo a passo** (✅ ❌ ⏭️ com tempo), **massa usada** (modo, Home Assistant, token de teste, vínculos, interruptor criado) e **evidência** (DEV: foto na própria issue; PROD: as fotos mostram a casa e o repositório é público, então ficam só no email e no notebook). Se a issue do mesmo cenário ainda estiver aberta, ganha um comentário em vez de uma issue repetida.

### Sem enxurrada de email

- **Um email por execução**: DEV no push da `main` (ou disparo manual na `main`); PROD no disparo manual depois de publicar. **Pull Request não manda email** nem abre issue (o PR fica vermelho e o resumo aparece na própria execução).
- Execuções repetidas do mesmo PR cancelam a anterior.
- Sem agendamento (nada de email "porque sim").
- Issues abertas pelo CI não disparam o workflow do quadro de novo (o próprio relatório coloca a issue no quadro).
- A enxurrada de antes veio dos emails do **próprio GitHub** (em 19/11 o workflow do quadro falhou 14 vezes, e cada falha manda um email). Como o relatório agora já avisa, desligue esses: GitHub > Settings > **Notifications** > **Actions** > desmarque **Email** (ou deixe só "Only notify for failed workflows").

## 4. O que configurar (uma vez)

### Segredos do repositório (Settings > Secrets and variables > Actions)

| Segredo | Para quê | Exemplo |
|---|---|---|
| `SMTP_USUARIO` | conta que envia | um Gmail |
| `SMTP_SENHA` | senha de app do Gmail (Conta Google > Segurança > Verificação em duas etapas > Senhas de app), nunca a senha normal | 16 letras |
| `EMAIL_PARA` | quem recebe (vírgula para mais de um) | seu email |
| `SMTP_SERVIDOR`, `SMTP_PORTA` | opcionais; padrão `smtp.gmail.com` e `465` | |
| `HA_TOKEN_TESTES` | token de longa duração de um usuário **só para testes** no Home Assistant (administrador, porque criar ajudante exige) | |
| `PROJECT_TOKEN` | já existe: coloca as issues novas no quadro | |

Variável opcional: `PROD_BASE_URL` (padrão `http://homeassistant.local/local/painel`).

Sem os segredos de email o CI roda igual e só avisa que não enviou.

### Runner da casa (para os testes de PROD)

O Home Assistant só existe na rede de casa, então os testes de produção rodam no notebook:

1. GitHub > repositório > Settings > Actions > **Runners** > New self-hosted runner > Windows. Siga os comandos que o GitHub mostra; quando perguntar as etiquetas, digite `casa`. Instale como serviço para ele ligar com o Windows.
2. No notebook já precisam estar Node 22, Python 3.10+ e o Git (com o Git Bash).
3. Depois de publicar o painel: Actions > **Testes PROD** > Run workflow.

Rodar à mão no notebook, sem o runner:

```bash
BASE_URL=http://homeassistant.local/local/painel npm run test:fumaca                         # só a fumaça
BASE_URL=http://homeassistant.local/local/painel HA_TOKEN=... npm run test:producao            # fumaça + ponta a ponta
```

## 5. Comandos

```bash
node tools/selecionar_testes.js js/bridge.js            # argumentos do Robot da fase rápida
npm run test:ensaio-producao                            # testes de produção contra o simulador
python tools/relatorio.py montar --ambiente DEV --fase rapido=results/rapido/output.xml --fase completo=results/completo/output.xml
python tools/relatorio.py email --ambiente DEV          # gera results/relatorio/email.html para ver no navegador
```
