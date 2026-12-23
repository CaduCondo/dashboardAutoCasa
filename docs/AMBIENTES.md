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

## Publicar o painel no Home Assistant (prod e develop), sem console da VM

Faça uma vez só a preparação (A) e depois repita o (B) sempre que quiser publicar.

**A. Instalar o Samba (pasta do HA aparece no Windows)**
1. No Home Assistant (navegador, `http://IP-DA-VM`): **Configurações > Add-ons > Loja de add-ons**.
2. Procure **Samba share**, clique em **Instalar**.
3. Aba **Configuração**: em *username* e *password* escolha um usuário e uma senha (anote). **Salvar**.
4. Aba **Info**: **Iniciar** (e marque *Iniciar na inicialização*).

**B. Copiar o painel (PowerShell, na pasta do projeto)**
```powershell
cd C:\Users\debor\Documents\automacao\dashboardAutoCasa
git checkout main; git pull
net use \\IP-DA-VM\config /user:SEU-USUARIO     # pede a senha do Samba; só na primeira vez
$d = "\\IP-DA-VM\config\www\painel"             # prod. Para develop use ...\www\painel-dev
New-Item -ItemType Directory -Force $d | Out-Null
robocopy . $d index.html config.example.js
robocopy css    "$d\css"    /E
robocopy js     "$d\js"     /E
robocopy vendor "$d\vendor" /E
```
(`robocopy` mostra "Copiados" no fim; códigos de saída 0 a 7 são sucesso. Ele nunca apaga o `config.local.js` que já está lá.)

Se a pasta `www` não existia, **reinicie o Home Assistant uma vez** (item abaixo) para ele passar a servir `/local/`.

**URLs para abrir no tablet** (troque IP-DA-VM pelo IP atual):
- prod: `http://IP-DA-VM/local/painel/index.html`
- develop: `http://IP-DA-VM/local/painel-dev/index.html`

Na primeira vez, toque em **Conexão > Entrar com o Home Assistant** e use o seu usuário do HA.

## Não aparece "Add-ons" em Configurações?

O seu Home Assistant é o HAOS (o disco da VM é `haos_ova`), que normalmente tem Add-ons. Se o item não aparece:
1. **Usuário sem permissão de administrador.** Add-ons só aparecem para administrador. Saia (canto inferior esquerdo, seu nome > Sair) e entre com o primeiro usuário, o que criou a conta quando instalou o HA. Confira em Configurações > Pessoas: ele deve ter "Administrador".
2. **Aberto pelo app do tablet ou por link de outro usuário.** Abra pelo navegador do notebook em `http://IP-DA-VM`.
3. Em Configurações > Sistema > Reparos (três pontinhos > Informações do sistema), veja se o *Tipo de instalação* é "Home Assistant OS" e o *Supervisor* está "saudável". Se o Supervisor estiver com problema, reinicie a VM.

Se mesmo assim não aparecer, use o caminho abaixo, que não precisa de Add-ons.

## Publicar pelo console da VM (sem Add-ons, sem Samba)

Pasta compartilhada do VirtualBox **não funciona** no HAOS. O jeito é baixar o painel direto do GitHub, de dentro da VM:
1. Abra a janela do VirtualBox, clique na VM "Home Assistant" e em **Exibir** (a tela preta do console, com `ha >`).
2. Digite `login` e Enter. Aparece um prompt de terminal (`#`).
3. Cole, uma linha de cada vez (prod; para develop troque `main` por `develop` e `painel` por `painel-dev`):
   ```
   mkdir -p /mnt/data/supervisor/homeassistant/www/painel
   cd /tmp && rm -rf dashboardAutoCasa-* p.tgz
   curl -L -o p.tgz https://codeload.github.com/CaduCondo/dashboardAutoCasa/tar.gz/refs/heads/main
   tar xzf p.tgz
   cd dashboardAutoCasa-main
   cp -r index.html config.example.js css js vendor /mnt/data/supervisor/homeassistant/www/painel/
   ```
4. Se foi a primeira vez que a pasta `www` foi criada, reinicie o HA (digite `ha core restart`).
5. Abra no tablet `http://IP-DA-VM/local/painel/index.html` (ou `.../painel-dev/...`).

Esse caminho foi o que funcionou em 7/12, mas o comando `curl`/`tar` exato no console não foi testado de novo.

Para editar o `configuration.yaml` (CORS do localhost) sem File editor, só dá pelo console: `vi /mnt/data/supervisor/homeassistant/configuration.yaml`. Como é difícil para leigo, deixe o localhost para depois: **prod e develop não precisam de CORS**, só o localhost.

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
3. Liberar o localhost no Home Assistant (uma vez só):
   - Instale o add-on **File editor** (Configurações > Add-ons > Loja de add-ons > File editor > Instalar > Iniciar; marque *Mostrar na barra lateral*).
   - Abra o File editor, clique na pasta (ícone no topo) e abra `configuration.yaml`.
   - Se **já existe** uma linha `http:` sozinha, acrescente só as linhas de baixo dentro dela. Se não existe, cole o bloco inteiro no fim do arquivo:
     ```yaml
     http:
       cors_allowed_origins:
         - http://127.0.0.1:8080
         - http://localhost:8080
     ```
   - Clique no disquete (salvar). Depois: Configurações > Sistema > botão de energia (canto superior direito) > **Reiniciar Home Assistant** > Reiniciar (leva 1 a 2 minutos). Se o HA reclamar do arquivo, desfaça a edição e me avise.
4. No painel, tela **Conexão**: endereço `http://IP-DA-VM` e **Entrar com o Home Assistant**.
5. Para abrir no tablet pelo notebook: `$env:HOST="0.0.0.0"; npm start` e acesse `http://IP-DO-NOTEBOOK:8080` (inclua esse endereço no CORS acima).

## Teste de fumaça por ambiente (PowerShell)

```powershell
$env:BASE_URL = node tools/ambientes.js url develop
npm run test:fumaca
```
