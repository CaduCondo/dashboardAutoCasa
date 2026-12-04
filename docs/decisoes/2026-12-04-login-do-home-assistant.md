# Login do próprio Home Assistant no painel

Data: 04/12/2026. Issue: #41. Escolhida pelo CaDu entre "login do Home Assistant" e "token só digitado na tela".

## Problema

O painel vai morar em `config/www/painel/` do Home Assistant (#11), e essa pasta é servida em `/local/` **sem autenticação**. Um token de longa duração em `config.local.js` ali fica legível por qualquer pessoa no Wi-Fi, e ele dá acesso à casa toda, portão inclusive.

## Decisão

O painel usa o fluxo de login do Home Assistant ([API de autenticação](https://developers.home-assistant.io/docs/auth_api/)), o mesmo do app oficial:

1. **Entrar com o Home Assistant** leva a `/auth/authorize` com `client_id` = origem do painel e `redirect_uri` = a própria página, mais um `state` aleatório guardado em `sessionStorage`.
2. Na volta (`?code=&state=`), o painel confere o `state`, troca o código em `/auth/token` e limpa o endereço.
3. Fica guardado no navegador só `{access, refresh, expires}`. O acesso dura 30 minutos e é renovado com o refresh token antes de conectar, ou uma vez se o Home Assistant recusar.
4. Renovação recusada (sessão encerrada no perfil do Home Assistant) limpa a sessão e mostra o botão de entrar.
5. **Sair** chama `/auth/revoke`.

`token` no `config.local.js` é **ignorado** (com aviso na tela Conexão). O token de longa duração digitado na tela continua em *Avançado*, só para testes.

## Consequências

- Painel hospedado no Home Assistant: mesma origem, sem configurar CORS.
- Painel em outro computador (`npm start`): precisa de `http.cors_allowed_origins`, como já era para o WebSocket.
- O usuário do painel deve ser próprio e, de preferência, não administrador; cada tablet aparece como uma sessão em *perfil > Segurança*.
- Testes: o Home Assistant simulado (`tests/mock-ha.js`) implementa `/auth/authorize`, `/auth/token` e `/auth/revoke`; `tests/robot/features/04_login.robot` cobre entrar, renovar, sessão encerrada, sair e `state` errado.
