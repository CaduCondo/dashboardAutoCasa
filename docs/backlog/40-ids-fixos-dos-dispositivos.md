---
title: Id fixo para cada dispositivo (vínculos não dependem da posição na lista)
labels: tipo:infra, area:painel, prioridade:alta
column: Em andamento
---
## Contexto
Hoje cada dispositivo é identificado pela posição na lista (`lights:0`, `ac:2`). Vínculos com o Home Assistant, posições na planta 3D, cenas e horários guardam essa posição. Quando #1 (assistente de canais) e #19 (nomes editáveis) adicionarem, removerem ou reordenarem itens, os vínculos passam a apontar para a entidade errada.

## Critérios de aceite
- [ ] Cada dispositivo tem um id fixo (`lights:sala_de_estar`), usado em vínculos, planta, cenas, horários e no YAML exportado
- [ ] Configuração salva no formato antigo é convertida ao abrir o painel, sem perder nada
- [ ] `config.local.js` com vínculos antigos continua funcionando
- [ ] Ids faltando, repetidos ou inválidos geram erro no console (e derrubam os testes)
- [ ] Testes de lógica e Robot cobrindo reordenação e migração

Plano: lacuna B do plano de implementação de 04/12/2026.
