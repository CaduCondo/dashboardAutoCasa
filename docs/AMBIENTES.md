# Os 3 ambientes: prod, develop e localhost

Todos os endereços ficam em [`ambientes.json`](../ambientes.json). Veja a lista com `npm run ambientes`.

| Ambiente | O que é | URL |
|---|---|---|
| **prod** | O painel que a casa usa (tablet). Pasta `config/www/painel` do Home Assistant | `http://IP-DA-VM/local/painel` |
| **develop** | Cópia de teste no mesmo Home Assistant. Pasta `config/www/painel-dev` | `http://IP-DA-VM/local/painel-dev` |
| **localhost** | Seu notebook, `npm start`, conversando com o Home Assistant da casa | `http://127.0.0.1:8080` |

## URL fixa: o problema é só o IP da VM

`homeassistant.local` não funciona no tablet Android, e o IP muda quando a VM reinicia. Opções, da mais simples:

1. **Reservar o IP no app Deco** (recomendada). O app Deco usa a sua conta TP-Link, não a "senha do roteador": Mais > Avançado > Reserva de endereço > escolha a VM (MAC `08:00:27:B4:10:9B`). Se a opção não aparecer, vá para a 2.
2. **IP fixo dentro do Home Assistant** (não precisa do roteador). No console da VM, ou em Configurações > Sistema > Rede > Ethernet > IPv4 "Estático": use um IP alto e livre da mesma faixa, por exemplo `192.168.68.250`, máscara `255.255.255.0`, gateway o IP do Deco (`192.168.68.1`) e DNS `192.168.68.1`. Risco pequeno: se o roteador distribuir esse IP a outro aparelho, haverá conflito.
3. **Túnel ou domínio** (Cloudflare Tunnel, Tailscale ou Home Assistant Cloud): dá um endereço que não muda e funciona fora de casa, mas exige conta e configuração. Só vale se você quiser acessar de fora ou deixar a nuvem rodar o teste de fumaça (hoje ela não alcança a rede da casa).

Escolhido o IP, troque `192.168.68.65` em `ambientes.json` (campos `ha` e `painel`) e faça commit.

## develop

1. Copie o painel para `config/www/painel-dev` (mesmo jeito da produção: `tools/publicar.sh /caminho/config/www/painel-dev`).
2. Abra `http://IP-DA-VM/local/painel-dev/index.html` e entre com o login do Home Assistant (o endereço já vem preenchido).

Só promova para `prod` o que passou no develop e no teste de fumaça.

## Subir o localhost no Windows

1. Instale o Node.js LTS (https://nodejs.org) e o Git.
2. No PowerShell:
   ```powershell
   cd C:\Users\debor\Documents\automacao\dashboardAutoCasa
   git pull
   npm install
   npm start
   ```
   Abra http://127.0.0.1:8080 (deixe a janela aberta; `Ctrl+C` para parar).
3. Para o painel falar com o Home Assistant, no `configuration.yaml` do HA permita este endereço (uma vez só, depois reinicie o HA):
   ```yaml
   http:
     cors_allowed_origins:
       - http://127.0.0.1:8080
       - http://localhost:8080
   ```
4. No painel, tela **Conexão**: endereço `http://IP-DA-VM` e **Entrar com o Home Assistant**.
5. Para abrir no tablet pelo notebook: `$env:HOST="0.0.0.0"; npm start` e acesse `http://IP-DO-NOTEBOOK:8080` (inclua esse endereço no CORS acima).

## Teste de fumaça por ambiente (PowerShell)

```powershell
$env:BASE_URL = node tools/ambientes.js url develop
npm run test:fumaca
```
