/* Valida os arquivos que o painel exporta (scripts.yaml e automations.yaml) com um leitor de YAML de verdade
   e confere a estrutura que o Home Assistant exige. Issue #13 (parte que não precisa da casa). */
const test = require('node:test');
const assert = require('node:assert/strict');
const YAML = require('yaml');
const L = require('../js/logic.js');

const groups = [
  { id: 'lights', name: 'Luzes', items: [{ id: 'sala', k: 'toggle', n: 'Sala' }, { id: 'cozinha', k: 'toggle', n: 'Cozinha' }] },
  { id: 'blinds', name: 'Persianas', items: [{ id: 's1', k: 'cover', n: 'S "1"', sk: 'cover', sch: [{ d: [1, 2], t: '07:00', a: 'Abrir', on: true }, { d: [0, 1, 2, 3, 4, 5, 6], t: '19:00', a: 'Fechar', on: true }] }] },
  { id: 'irrig', name: 'Irrigação', items: [{ id: 'frente', k: 'toggle', n: 'Frente', sk: 'dur', sch: [{ d: [1, 3, 5], t: '06:00', m: 15, on: true }] }] },
  { id: 'pets', name: 'Ração', items: [{ id: 'chico', k: 'feeder', n: 'Chico', sch: [{ d: [0, 1, 2, 3, 4, 5, 6], t: '08:00', on: true }] }] },
  { id: 'robo', name: 'Robô', items: [{ id: 'aspirador', k: 'vac', n: 'Aspirador', sch: [{ d: [2], t: '10:00', on: true }] }] }
];
const map = {
  'lights:sala': 'light.sala', 'lights:cozinha': 'light.cozinha', 'blinds:s1': 'cover.s1', 'irrig:frente': 'switch.irrig_frente',
  'pets:chico': 'button.chico', 'robo:aspirador': 'vacuum.aspirador', 'call:interfone': 'binary_sensor.interfone'
};
const scenes = [
  { id: 's1', name: 'Boa noite, Mãe!', acts: [{ ref: 'g:lights', act: 'off' }, { ref: 'blinds:s1', act: 'close' }] },
  { id: 's2', name: 'Vazia', acts: [] }
];
const rules = [
  { id: 'r1', on: true, trig: 'time', t: '23:30', d: [1, 2, 3], scene: 's1' },
  { id: 'r2', on: true, trig: 'sunset', scene: 's1' },
  { id: 'r3', on: true, trig: 'call', scene: 's2' }
];
const out = L.exportHA({ groups, scenes, rules, map });
const scripts = YAML.parse(out.scriptsYaml);
const autos = YAML.parse(out.automationsYaml);

const SERVICE = /^[a-z_]+\.[a-z_]+$/;
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const checkStep = st => {
  if (st.delay) { assert.ok(Number.isInteger(st.delay.minutes) && st.delay.minutes > 0); return; }
  assert.match(st.service, SERVICE);
  if (st.target) assert.match(st.target.entity_id, ENTITY);
  if (st.data !== undefined) assert.equal(typeof st.data, 'object');
};

test('scripts.yaml é YAML válido: mapa de scripts com alias, mode e sequence', () => {
  assert.deepEqual(Object.keys(scripts), ['painel_boa_noite_mae', 'painel_vazia']);
  for (const [id, s] of Object.entries(scripts)) {
    assert.match(id, /^[a-z0-9_]+$/);
    assert.equal(typeof s.alias, 'string');
    assert.equal(s.mode, 'single');
    assert.ok(Array.isArray(s.sequence));
    s.sequence.forEach(checkStep);
  }
  assert.equal(scripts.painel_boa_noite_mae.alias, 'Boa noite, Mãe!');
  assert.equal(scripts.painel_boa_noite_mae.sequence.length, 3);
});

test('automations.yaml é YAML válido: lista com id único, gatilho e ação', () => {
  assert.ok(Array.isArray(autos));
  const ids = autos.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  for (const a of autos) {
    assert.equal(typeof a.alias, 'string');
    assert.match(a.id, /^[a-z0-9_]+$/);
    assert.ok(Array.isArray(a.trigger) && a.trigger.length > 0);
    assert.ok(Array.isArray(a.action) && a.action.length > 0);
    a.action.forEach(checkStep);
    for (const t of a.trigger) {
      if (t.platform === 'time') assert.match(t.at, /^([01]\d|2[0-3]):[0-5]\d:00$/);
      else if (t.platform === 'sun') assert.ok(['sunrise', 'sunset'].includes(t.event));
      else if (t.platform === 'state') { assert.match(t.entity_id, ENTITY); assert.equal(t.to, 'on'); }
      else assert.fail('gatilho desconhecido: ' + t.platform);
    }
    for (const c of a.condition || []) {
      assert.equal(c.condition, 'time');
      assert.ok(c.weekday.length > 0 && c.weekday.every(w => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].includes(w)));
    }
  }
});

test('automações exportadas: regras, horários de cobertura, irrigação, ração e robô', () => {
  const alias = autos.map(a => a.alias);
  assert.ok(alias.includes('Painel: Boa noite, Mãe! (time)'));
  assert.ok(alias.includes('Painel: Boa noite, Mãe! (sunset)'));
  assert.ok(alias.includes('Painel: Vazia (call)'));
  const irrig = autos.find(a => a.id === 'painel_horario_irrig_frente_0');
  assert.deepEqual(irrig.action.map(s => s.service || 'delay'), ['homeassistant.turn_on', 'delay', 'homeassistant.turn_off']);
  assert.deepEqual(irrig.condition[0].weekday, ['mon', 'wed', 'fri']);
  assert.equal(autos.find(a => a.id === 'painel_horario_pets_chico_0').action[0].service, 'button.press');
  assert.equal(autos.find(a => a.id === 'painel_horario_robo_aspirador_0').action[0].service, 'vacuum.start');
  const todos = autos.find(a => a.id === 'painel_horario_blinds_s1_1');
  assert.equal(todos.condition, undefined, 'sete dias não precisa de condição');
  assert.equal(todos.action[0].service, 'cover.close_cover');
});

test('texto com aspas e acento sobrevive à ida e volta do YAML', () => {
  const nome = 'Luz "da Vovó": 100% \\ #1';
  const r = L.exportHA({ groups: [], map: {}, rules: [], scenes: [{ id: 'x', name: nome, acts: [] }] });
  assert.equal(YAML.parse(r.scriptsYaml).painel_luz_da_vovo_100_1.alias, nome);
});

test('nada sai como "undefined" ou "null" no YAML', () => {
  assert.ok(!/undefined|\bnull\b|NaN/.test(out.scriptsYaml + out.automationsYaml));
});
