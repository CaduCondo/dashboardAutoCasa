#!/usr/bin/env node
/* Fase rápida do CI: smoke (o que nunca pode quebrar) + sanity (o caminho principal da área que mudou).
 *   node tools/selecionar_testes.js arquivo1 arquivo2 ...    imprime os argumentos do Robot
 *   git diff --name-only BASE...HEAD | node tools/selecionar_testes.js -
 * Tags nos cenários (tests/robot/features): "smoke" roda sempre; "sanity" roda quando a área do cenário mudou.
 * As áreas são as Force Tags de cada funcionalidade: painel, planta, home-assistant, login. */

const AREAS = ['painel', 'planta', 'home-assistant', 'login'];

/* Ordem importa: a primeira regra que casar decide. "todas" = mexeu no que todas as áreas usam. */
const REGRAS = [
  [/^js\/(core|logic)\.js$/, AREAS],
  [/^(index\.html|config\.example\.js|vendor\/)/, AREAS],
  [/^tests\/robot\/(resources|libs)\//, AREAS],
  [/^tests\/mock-ha(-server)?\.js$/, ['home-assistant', 'login']],
  [/^tools\/serve\.js$/, AREAS],
  [/^js\/(plan3d|plan-data)\.js$/, ['planta']],
  [/^docs\/plantas\//, ['planta']],
  [/^js\/bridge\.js$/, ['home-assistant', 'login']],
  [/^js\/ui\.js$/, ['painel']],
  [/^css\//, ['painel', 'planta']],
  [/^tests\/robot\/features\/01_/, ['painel']],
  [/^tests\/robot\/features\/02_/, ['planta']],
  [/^tests\/robot\/features\/03_/, ['home-assistant']],
  [/^tests\/robot\/features\/04_/, ['login']]
];

/** Áreas tocadas pela lista de arquivos alterados. Lista vazia ou desconhecida (null) = todas. */
function areasAlteradas(arquivos) {
  if (!arquivos) return AREAS.slice();
  const out = new Set();
  arquivos.map(a => a.trim().replace(/\\/g, '/')).filter(Boolean).forEach(a => {
    const r = REGRAS.find(([re]) => re.test(a));
    if (r) r[1].forEach(x => out.add(x));
  });
  return AREAS.filter(a => out.has(a));
}

/** Argumentos do Robot: sempre smoke; sanity só das áreas alteradas. */
function argumentosRobot(areas) {
  return ['--include', 'smoke'].concat(...areas.map(a => ['--include', `sanityAND${a}`]));
}

module.exports = { AREAS, areasAlteradas, argumentosRobot };

if (require.main === module) {
  const args = process.argv.slice(2);
  const ler = args[0] === '-' ? require('fs').readFileSync(0, 'utf8').split('\n') : args;
  const todas = args[0] === '--todas';
  const areas = areasAlteradas(todas ? null : ler);
  console.error(`Sanity das áreas: ${areas.length ? areas.join(', ') : 'nenhuma (só smoke)'}`);
  console.log(argumentosRobot(areas).join(' '));
}
