#!/usr/bin/env node
/* Lê ambientes.json (prod, develop, localhost). Uso:
     node tools/ambientes.js            lista os ambientes e as URLs
     node tools/ambientes.js url prod   imprime só a URL do painel (para scripts)
     node tools/ambientes.js ha prod    imprime só o endereço do Home Assistant
   Teste de fumaça (PowerShell): $env:BASE_URL = node tools/ambientes.js url prod; npm run test:fumaca */
const fs = require('fs'), path = require('path');
const ARQ = path.resolve(__dirname, '..', 'ambientes.json');

function carregar(arq = ARQ) { return JSON.parse(fs.readFileSync(arq, 'utf8')); }
function ambiente(nome, cfg = carregar()) {
  const a = cfg.ambientes[nome || cfg.padrao];
  if (!a) throw new Error(`Ambiente "${nome}" não existe. Use: ${Object.keys(cfg.ambientes).join(', ')}`);
  return a;
}
module.exports = { carregar, ambiente };

if (require.main === module) {
  const [cmd, nome] = process.argv.slice(2);
  try {
    const cfg = carregar();
    if (cmd === 'url') console.log(ambiente(nome, cfg).painel);
    else if (cmd === 'ha') console.log(ambiente(nome, cfg).ha);
    else for (const [n, a] of Object.entries(cfg.ambientes)) console.log(`${n.padEnd(10)} ${a.painel}\n           ${a.descricao}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
