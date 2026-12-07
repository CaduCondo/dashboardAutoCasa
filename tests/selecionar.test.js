const test = require('node:test');
const assert = require('node:assert/strict');
const { areasAlteradas, argumentosRobot, AREAS } = require('../tools/selecionar_testes.js');

test('selecionar: só documentação roda só o smoke', () => {
  assert.deepEqual(areasAlteradas(['README.md', 'docs/TESTES.md', '.github/workflows/ci.yml']), []);
  assert.deepEqual(argumentosRobot([]), ['--include', 'smoke']);
});
test('selecionar: mudar a planta 3D roda o sanity da planta', () => {
  assert.deepEqual(areasAlteradas(['js/plan3d.js']), ['planta']);
  assert.deepEqual(argumentosRobot(['planta']), ['--include', 'smoke', '--include', 'sanityANDplanta']);
});
test('selecionar: mudar a ponte com o Home Assistant roda Home Assistant e login', () => {
  assert.deepEqual(areasAlteradas(['js/bridge.js']), ['home-assistant', 'login']);
});
test('selecionar: o núcleo, as frases do Robot ou lista desconhecida rodam todas as áreas', () => {
  assert.deepEqual(areasAlteradas(['js/logic.js']), AREAS);
  assert.deepEqual(areasAlteradas(['tests/robot/resources/painel.resource']), AREAS);
  assert.deepEqual(areasAlteradas(null), AREAS);
});
test('selecionar: aceita caminho do Windows e linhas vazias', () => {
  assert.deepEqual(areasAlteradas(['js\\ui.js', '', 'tests/robot/features/02_planta.robot']), ['painel', 'planta']);
});
