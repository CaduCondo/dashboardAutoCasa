# Instalação passo a passo

## 1. Home Assistant

Escolha um lugar que fique sempre ligado: Raspberry Pi 4/5, mini PC ou NAS. Siga https://www.home-assistant.io/installation/ (para quem não é da área, o **Home Assistant OS** num Raspberry Pi é o caminho mais simples). Há um exemplo de `docker-compose.yml` na raiz do projeto.

Depois do primeiro acesso, crie um usuário para o painel: *Configurações > Pessoas > Usuários*.

## 2. Adicionar os aparelhos

Cada app vira uma integração. Veja [INTEGRACOES.md](INTEGRACOES.md). Ao terminar, confira em *Configurações > Dispositivos e serviços > Entidades* se cada luz, câmera, ar-condicionado etc. aparece com um nome reconhecível. Nomes bons ("Luz Sala de estar") ajudam a sugestão automática do painel.

## 3. Usuário do painel

O painel entra com o **login do próprio Home Assistant**, como o app oficial: não é preciso criar token. Use o usuário criado no passo 1 (de preferência sem ser administrador). Cada tablet guarda só uma sessão, que você encerra quando quiser em *seu perfil > Segurança > Tokens de atualização*.

## 4. Colocar o painel para rodar

**Opção A (recomendada): dentro do próprio Home Assistant.** Copie a pasta do projeto para `config/www/painel/` do Home Assistant e abra `http://ENDERECO-DO-HOME-ASSISTANT/local/painel/index.html` (o endereço que o Home Assistant mostra; na casa é `http://homeassistant.local`, porta 80, sem `:8123`). Fica no mesmo endereço, então não há bloqueio de CORS.

**Opção B: em outro computador** (`npm start`). O login e a conexão vêm de outro endereço, então adicione ao `configuration.yaml` do Home Assistant:

```yaml
http:
  cors_allowed_origins:
    - http://IP-DO-COMPUTADOR:8080
```

e reinicie o Home Assistant.

> **Atenção ao https:** se o painel for aberto por `https://`, o navegador bloqueia conexões `ws://` sem criptografia. Use http nos dois (rede da casa) ou https/`wss` nos dois.

## 5. Conectar o painel

1. Abra o painel e toque em **Conexão** (canto superior direito).
2. Endereço: já vem preenchido quando o painel está dentro do Home Assistant (Opção A); na Opção B, o endereço do Home Assistant (`http://IP:8123` por padrão; na casa, `http://homeassistant.local`).
3. **Entrar com o Home Assistant**: abre a tela de login do Home Assistant; entre com o usuário do painel. Você volta para o painel e a bolinha fica verde.
   - O acesso dura 30 minutos e é renovado sozinho. Se a sessão for encerrada no Home Assistant, o painel avisa e mostra o botão de entrar de novo.
   - **Sair** encerra a sessão também no Home Assistant.
4. **Sugerir automaticamente** vincula pelo nome o que for óbvio. Confira cada linha e preencha o resto (o campo tem lista de entidades do tipo certo).
5. Teste: ligue uma luz no painel e veja no Home Assistant; mude no Home Assistant e veja no painel.

Opcional: copie `config.example.js` para `config.local.js` para deixar o endereço e os vínculos prontos. O que for feito na tela Conexão vale mais.

> **Por que não há token em arquivo:** a pasta `config/www` do Home Assistant é aberta sem senha em `/local/`, então qualquer pessoa no Wi-Fi conseguiria ler um token guardado ali. Por isso o painel **ignora** `token` no `config.local.js` (e avisa na tela Conexão). Para testes existe *Conexão > Avançado: token de longa duração*, que fica só no navegador.

## 6. Cenas, regras e horários no Home Assistant

O tablet não deve ser quem agenda: se ele desligar, a irrigação deixa de rodar. Por isso:

1. Em **Conexão > Exportar para o Home Assistant**, copie `scripts.yaml` e `automations.yaml` para a configuração do Home Assistant (ou cole em *Ferramentas do desenvolvedor > YAML* e recarregue scripts e automações).
2. Cada cena vira um script (`script.painel_boa_noite`). Cada regra e cada horário viram automações.
3. Para falar "Alexa, boa noite": exponha os scripts à Alexa (Nabu Casa ou integração Alexa Smart Home) ou ao Google Assistant. Os scripts aparecem como cenas/dispositivos.
4. Sempre que mudar cenas, regras ou horários no painel, exporte de novo.

## 7. Tablet em tela cheia

Abra a página no navegador do tablet e use **Tela cheia**. Se o navegador bloquear, use "Adicionar à tela inicial" (iPad/Android), que abre sem barras. Mantenha a tela ligada (modo quiosque, ou app como Fully Kiosk no Android).
