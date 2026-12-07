---
title: Testes em duas fases (smoke/sanity e completo), testes em produção e relatório do CI por email
labels: tipo:infra, area:painel, prioridade:alta
column: Em andamento
---
## Contexto
Organizar os testes e o CI: uma fase rápida (smoke + sanity) que barra o pacote em até 5 minutos, a suíte completa só depois dela, testes em produção que nunca mexem em dados reais e um relatório por email, claro, com KPIs e comparação com as últimas 5 execuções.

## Critérios de aceite
- [ ] Fase rápida: smoke (caminhos críticos) + sanity (caminho principal da área alterada), no máximo 5 minutos
- [ ] Se a fase rápida falhar, a suíte completa não roda e o pacote não segue (nem Release)
- [ ] Cada cenário que falhar abre uma issue (ou comenta na que já está aberta) com passos, massa e evidência
- [ ] Testes de produção: só leitura na fase rápida; na completa, a massa é criada e apagada pelo próprio teste
- [ ] Email de DEV e de PROD: título com projeto, ambiente e resultado; KPIs, gráficos, comparação com as últimas 5 execuções, issues abertas, link do Kanban e commits do pacote
- [ ] Histórico guarda só os últimos 5 resultados de cada ambiente
- [ ] Um email por execução, nunca em Pull Request
