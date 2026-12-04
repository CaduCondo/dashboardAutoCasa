---
title: Login do Home Assistant no painel (sem token em arquivo público)
labels: tipo:infra, area:painel, prioridade:alta
column: Em andamento
---
## Contexto
A pasta `config/www` do Home Assistant é servida em `/local/` **sem autenticação**. O plano atual (#11 e #12) permite colocar o token de longa duração em `config.local.js` dentro dessa pasta, o que deixa o token (acesso total à casa, portão inclusive) legível por qualquer pessoa no Wi-Fi.

## Decisão (04/12/2026): login do próprio Home Assistant
Usar o login do próprio Home Assistant (fluxo de autorização em https://developers.home-assistant.io/docs/auth_api/): o tablet faz login uma vez e o painel guarda só uma sessão revogável. Alternativa: manter o token só digitado na tela Conexão e proibir `config.local.js` em produção.

## Critérios de aceite
- [ ] Nenhum token em arquivo servido por `/local/`
- [ ] Painel hospedado no HA entra sem colar token
- [ ] Sessão expirada ou revogada volta para a tela de login sem erro de script
- [ ] Documentação de instalação e segurança atualizada
- [ ] Testes com o Home Assistant simulado cobrindo login e renovação
