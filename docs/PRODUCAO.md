# Produção: publicar, testar e voltar atrás

"Produção" é o painel que a casa usa de verdade: a pasta `config/www/painel/` do Home Assistant, aberta no tablet em `http://ENDERECO-DO-HOME-ASSISTANT/local/painel/index.html`.

`ENDERECO-DO-HOME-ASSISTANT` é o endereço que o próprio Home Assistant mostra (em Configurações > Sistema > Rede, ou no console da máquina virtual). O padrão é `IP:8123`, mas na casa ele responde na porta 80: `http://homeassistant.local` ou `http://IP-DA-VM`, **sem** `:8123`.

O IP da máquina virtual vem do roteador e **muda** quando ela reinicia, enquanto não houver reserva de IP (era `192.168.68.57`; em 7/12/2026 virou `192.168.68.65`). Se o painel "sumir" do tablet, descubra o IP atual no notebook com `arp -a | findstr 08-00-27` (o MAC da VM começa com `08-00-27`) e reserve esse IP no roteador para o MAC da VM.

Regra do projeto: **nada é "Feito" sem o teste de fumaça verde depois da publicação** (veja [PROCESSO.md](PROCESSO.md)).

## 1. Marcar uma versão (Release)

Só com a `main` verde:

```bash
git checkout main && git pull
git tag v1.1.0
git push origin v1.1.0
```

O workflow `release.yml` roda lint e testes de lógica, monta `painel-v1.1.0.zip` (só `index.html`, `css/`, `js/`, `vendor/` e `config.example.js`) e publica na página **Releases** do GitHub.

## 2. Publicar no Home Assistant

O `config.local.js` (endereço e vínculos, nunca token) **nunca é sobrescrito**.

**Opção A: pelo zip (mais simples).** Baixe o zip da Release, abra o zip e copie a pasta `painel` para `config/www/` do Home Assistant (add-on *Samba share* ou *File editor*), mantendo o `config.local.js` que já estava lá.

**Opção B: pelo script** (no computador/servidor que tem o repositório, com a pasta `config/www` acessível):

```bash
git pull
tools/publicar.sh /caminho/do/config/www/painel
```

O script guarda a versão que estava no ar em `painel.anterior` antes de trocar.

Depois de publicar, no tablet: recarregue a página (ou limpe o cache). O servidor do Home Assistant pode demorar alguns segundos para servir os arquivos novos.

## 3. Teste de fumaça

Somente leitura: abre o painel real, confere blocos, câmeras, planta 3D e erros de script. Não aperta nenhum botão da casa. Rode **na rede da casa**:

```bash
BASE_URL=http://ENDERECO-DO-HOME-ASSISTANT/local/painel npm run test:fumaca
```

Com o painel já configurado (login feito no tablet), exija também a conexão verde:

```bash
EXIGIR_CONEXAO=1 BASE_URL=http://ENDERECO-DO-HOME-ASSISTANT/local/painel npm run test:fumaca
```

O relatório fica em `results/fumaca/report.html`. Instalação das ferramentas: [TESTES.md](TESTES.md).

## 4. Voltar atrás

Se o teste de fumaça falhar ou algo estranho aparecer:

```bash
tools/publicar.sh /caminho/do/config/www/painel --voltar
```

Isso troca a pasta atual pela `painel.anterior` (e a versão ruim fica guardada no lugar, para investigar). Sem o script: renomeie `painel` para `painel.ruim` e `painel.anterior` para `painel`. Depois comente na issue o que falhou e volte o estado para `estado:andamento`.

Se nunca publicou com o script, use o zip da Release anterior (Opção A) em cima da pasta.
