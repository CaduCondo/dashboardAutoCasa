const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('subRect: abertura no meio divide a parede em duas', () => {
  const r = L.subRect([0, 0, 100, 10], [40, -3, 60, 13]);
  assert.deepEqual(r, [[0, 0, 40, 10], [60, 0, 100, 10]]);
});
test('subRect: sem sobreposição devolve a parede inteira', () => {
  assert.deepEqual(L.subRect([0, 0, 100, 10], [200, 0, 220, 10]), [[0, 0, 100, 10]]);
});
test('subRect: abertura cobrindo tudo remove a parede', () => {
  assert.deepEqual(L.subRect([0, 0, 100, 10], [-5, -5, 105, 15]), []);
});
test('subRect: abertura na ponta deixa só um pedaço', () => {
  assert.deepEqual(L.subRect([0, 0, 100, 10], [0, -3, 30, 13]), [[30, 0, 100, 10]]);
});
test('snapToWall: encaixa na parede horizontal mais próxima e respeita a largura', () => {
  const walls = [[0, 100, 200, 112], [300, 0, 312, 200]];
  const r = L.snapToWall(walls, { x0: 0, y0: 0, x1: 44, y1: 12 }, 100, 90);
  assert.deepEqual(r, [78, 100, 122, 112]);
});
test('snapToWall: parede vertical', () => {
  const walls = [[300, 0, 312, 200]];
  const r = L.snapToWall(walls, { x0: 0, y0: 0, x1: 12, y1: 44 }, 290, 50);
  assert.deepEqual(r, [300, 28, 312, 72]);
});
test('snapToWall: longe demais não encaixa', () => {
  assert.equal(L.snapToWall([[0, 100, 200, 112]], { x0: 0, y0: 0, x1: 44, y1: 12 }, 100, 300), null);
});
test('snapToWall: não passa das pontas da parede', () => {
  const r = L.snapToWall([[0, 100, 100, 112]], { x0: 0, y0: 0, x1: 44, y1: 12 }, 99, 100);
  assert.equal(r[2], 100); assert.equal(r[2] - r[0], 44);
});

test('serviceFor: luz liga e desliga', () => {
  assert.deepEqual(L.serviceFor('toggle', 'light.sala', { field: 'on', value: true })[0], { domain: 'homeassistant', service: 'turn_on', data: {}, target: { entity_id: 'light.sala' } });
  assert.equal(L.serviceFor('toggle', 'light.sala', { field: 'on', value: false })[0].service, 'turn_off');
});
test('serviceFor: ar-condicionado liga em modo frio e muda temperatura', () => {
  const on = L.serviceFor('ac', 'climate.sala', { field: 'on', value: true })[0];
  assert.equal(on.service, 'set_hvac_mode'); assert.equal(on.data.hvac_mode, 'cool');
  assert.equal(L.serviceFor('ac', 'climate.sala', { field: 'on', value: false })[0].service, 'turn_off');
  assert.equal(L.serviceFor('ac', 'climate.sala', { field: 't', value: 22 })[0].data.temperature, 22);
});
test('serviceFor: TV converte volume 0-50 para 0-1', () => {
  assert.equal(L.serviceFor('tv', 'media_player.tv', { field: 'vol', value: 25 })[0].data.volume_level, 0.5);
  assert.equal(L.serviceFor('tv', 'media_player.tv', { field: 'vol', value: 80 })[0].data.volume_level, 1);
});
test('serviceFor: persiana abre, fecha e posiciona', () => {
  assert.equal(L.serviceFor('cover', 'cover.p', { field: 'pos', value: 100 })[0].service, 'open_cover');
  assert.equal(L.serviceFor('cover', 'cover.p', { field: 'pos', value: 0 })[0].service, 'close_cover');
  const mid = L.serviceFor('cover', 'cover.p', { field: 'pos', value: 40 })[0];
  assert.equal(mid.service, 'set_cover_position'); assert.equal(mid.data.position, 40);
});
test('serviceFor: portão como cover, switch e botão', () => {
  assert.equal(L.serviceFor('gate', 'cover.portao', { field: 'state', value: 'Aberto' })[0].service, 'open_cover');
  assert.equal(L.serviceFor('gate', 'cover.portao', { field: 'state', value: 'Fechado' })[0].service, 'close_cover');
  assert.equal(L.serviceFor('gate', 'button.portao', { field: 'state', value: 'Aberto' })[0].service, 'press');
  assert.deepEqual(L.serviceFor('gate', 'button.portao', { field: 'state', value: 'Fechado' }), []);
});
test('serviceFor: aspirador e alimentador', () => {
  assert.equal(L.serviceFor('vac', 'vacuum.a', { field: 'state', value: 'Limpando' })[0].service, 'start');
  assert.equal(L.serviceFor('vac', 'vacuum.a', { field: 'state', value: 'Na base' })[0].service, 'return_to_base');
  assert.equal(L.serviceFor('feeder', 'button.racao', { field: 'fed', value: 1 })[0].service, 'press');
});
test('serviceFor: campo desconhecido não gera chamada', () => {
  assert.deepEqual(L.serviceFor('toggle', 'light.x', { field: 'nada', value: 1 }), []);
});

test('applyState: luz, ar, TV, persiana, portão e aspirador', () => {
  const luz = L.applyState({ k: 'toggle', on: false }, { entity_id: 'light.a', state: 'on' }); assert.equal(luz.on, true);
  const ar = L.applyState({ k: 'ac', on: false, t: 24 }, { entity_id: 'climate.a', state: 'cool', attributes: { temperature: 22.4 } });
  assert.equal(ar.on, true); assert.equal(ar.t, 22);
  const arOff = L.applyState({ k: 'ac', on: true, t: 24 }, { entity_id: 'climate.a', state: 'off', attributes: {} }); assert.equal(arOff.on, false);
  const tv = L.applyState({ k: 'tv', on: false, vol: 0 }, { entity_id: 'media_player.t', state: 'playing', attributes: { volume_level: 0.36 } });
  assert.equal(tv.on, true); assert.equal(tv.vol, 18);
  assert.equal(L.applyState({ k: 'cover', pos: 0 }, { entity_id: 'cover.p', state: 'open', attributes: { current_position: 60 } }).pos, 60);
  assert.equal(L.applyState({ k: 'cover', pos: 0 }, { entity_id: 'cover.p', state: 'open', attributes: {} }).pos, 100);
  assert.equal(L.applyState({ k: 'gate', state: 'Fechado' }, { entity_id: 'cover.g', state: 'opening' }).state, 'Aberto');
  const vac = L.applyState({ k: 'vac', state: 'Na base', bat: 0 }, { entity_id: 'vacuum.a', state: 'cleaning', attributes: { battery_level: 71 } });
  assert.equal(vac.state, 'Limpando'); assert.equal(vac.bat, 71);
});
test('applyState: indisponível conta como desligado', () => {
  assert.equal(L.applyState({ k: 'toggle', on: true }, { entity_id: 'light.a', state: 'unavailable' }).on, false);
  assert.equal(L.applyState({ k: 'tv', on: true, vol: 5 }, { entity_id: 'media_player.t', state: 'unavailable' }).on, false);
});
test('camUrl: usa o stream e o token da entidade', () => {
  const u = L.camUrl('http://ha:8123/', { attributes: { entity_picture: '/api/camera_proxy/camera.portao?token=abc' } });
  assert.equal(u, 'http://ha:8123/api/camera_proxy_stream/camera.portao?token=abc');
  assert.equal(L.camUrl('http://ha', {}), '');
});

test('toYaml: objetos, listas e vazios', () => {
  const y = L.toYaml({ a: 1, b: 'x "y"', c: [], d: {}, e: [{ f: 1, g: { h: true } }], i: ['u', 2] });
  assert.equal(y, 'a: 1\nb: "x \\"y\\""\nc: []\nd: {}\ne:\n  - f: 1\n    g:\n      h: true\ni:\n  - "u"\n  - 2\n');
});
test('slug remove acentos', () => assert.equal(L.slug('Boa noite, Mãe!'), 'boa_noite_mae'));

const groups = () => [
  { id: 'lights', name: 'Luzes', items: [{ id: 'sala', k: 'toggle', n: 'Sala' }, { id: 'cozinha', k: 'toggle', n: 'Cozinha' }] },
  { id: 'blinds', name: 'Persianas', items: [{ id: 's1', k: 'cover', n: 'S1', sk: 'cover', sch: [{ d: [1, 2], t: '07:00', a: 'Abrir', on: true }] }] },
  { id: 'irrig', name: 'Irrigação', items: [{ id: 'frente', k: 'toggle', n: 'Frente', sk: 'dur', sch: [{ d: [1, 3, 5], t: '06:00', m: 15, on: true }, { d: [0], t: '09:00', m: 5, on: false }] }] }
];
test('exportHA: cena vira script com um passo por dispositivo vinculado', () => {
  const r = L.exportHA({ groups: groups(), map: { 'lights:sala': 'light.sala', 'lights:cozinha': 'light.cozinha' }, rules: [], scenes: [{ id: 's1', name: 'Boa noite', acts: [{ ref: 'g:lights', act: 'off' }] }] });
  assert.match(r.scriptsYaml, /painel_boa_noite:/);
  assert.equal((r.scriptsYaml.match(/service: "homeassistant.turn_off"/g) || []).length, 2);
  assert.equal(r.warnings.filter(w => /^Cena/.test(w)).length, 0);
});
test('exportHA: dispositivo sem vínculo gera aviso e não quebra', () => {
  const r = L.exportHA({ groups: groups(), map: { 'lights:sala': 'light.sala' }, rules: [], scenes: [{ id: 's1', name: 'X', acts: [{ ref: 'g:lights', act: 'off' }] }] });
  assert.equal((r.scriptsYaml.match(/turn_off/g) || []).length, 1);
  assert.ok(r.warnings.some(w => /lights:cozinha/.test(w)));
});
test('exportHA: regra de horário vira automação com dias da semana', () => {
  const sc = [{ id: 's1', name: 'Boa noite', acts: [] }];
  const r = L.exportHA({ groups: groups(), map: {}, scenes: sc, rules: [{ id: 'r1', on: true, trig: 'time', t: '23:30', d: [1, 2, 3], scene: 's1' }] });
  assert.match(r.automationsYaml, /at: "23:30:00"/);
  assert.match(r.automationsYaml, /weekday:\n\s+- "mon"\n\s+- "tue"\n\s+- "wed"/);
  assert.match(r.automationsYaml, /service: "script.painel_boa_noite"/);
});
test('exportHA: pôr do sol vira gatilho sun; chuva sem sensor vira aviso', () => {
  const sc = [{ id: 's1', name: 'A', acts: [] }];
  const r = L.exportHA({ groups: groups(), map: {}, scenes: sc, rules: [{ id: 'r1', on: true, trig: 'sunset', scene: 's1' }, { id: 'r2', on: true, trig: 'rain', scene: 's1' }, { id: 'r3', on: false, trig: 'sunrise', scene: 's1' }] });
  assert.match(r.automationsYaml, /platform: "sun"/);
  assert.equal((r.automationsYaml.match(/alias:/g) || []).length, 1);
  assert.ok(r.warnings.some(w => /sensor/.test(w)));
});
test('exportHA: horário de irrigação liga, espera e desliga; horário desligado é ignorado', () => {
  const r = L.exportHA({ groups: groups(), map: { 'irrig:frente': 'switch.irrig_frente', 'blinds:s1': 'cover.s1' }, scenes: [], rules: [] });
  assert.match(r.automationsYaml, /minutes: 15/);
  assert.ok(!/minutes: 5\b/.test(r.automationsYaml));
  assert.match(r.automationsYaml, /service: "cover.open_cover"/);
  assert.match(r.automationsYaml, /alias: "Horário: Frente 06:00"/);
});

/* ids fixos dos dispositivos (lacuna B do plano) */
test('findItem: acha pelo id, não pela posição', () => {
  const g = groups();
  assert.equal(L.findItem(g, 'lights:cozinha').it.n, 'Cozinha');
  assert.equal(L.findItem(g, 'lights:1'), null);
  assert.equal(L.findItem(g, 'nada:sala'), null);
});
test('vínculo continua certo depois de reordenar e inserir itens', () => {
  const g = groups();
  const map = { 'lights:cozinha': 'light.cozinha' };
  g[0].items.unshift({ id: 'varanda', k: 'toggle', n: 'Varanda' });
  g[0].items.reverse();
  const r = L.exportHA({ groups: g, map, rules: [], scenes: [{ id: 's1', name: 'X', acts: [{ ref: 'lights:cozinha', act: 'off' }] }] });
  assert.match(r.scriptsYaml, /entity_id: "light.cozinha"/);
  assert.equal((r.scriptsYaml.match(/turn_off/g) || []).length, 1);
});
test('id do horário exportado usa o id do dispositivo', () => {
  const r = L.exportHA({ groups: groups(), map: { 'irrig:frente': 'switch.f' }, scenes: [], rules: [] });
  assert.match(r.automationsYaml, /id: "painel_horario_irrig_frente_0"/);
});
test('checkIds: aponta id faltando, repetido, só dígitos ou com dois-pontos', () => {
  assert.deepEqual(L.checkIds(groups()), []);
  const bad = [{ id: 'x', items: [{ n: 'a' }, { id: 'b' }, { id: 'b' }, { id: '3' }, { id: 'c:d' }] }];
  assert.equal(L.checkIds(bad).length, 4);
});
test('migrateRefs: converte vínculos, posições e cenas do formato antigo', () => {
  const g = groups();
  const old = {
    map: { 'lights:1': 'light.cozinha', 'cam:0': 'camera.portao', 'lights:9': 'light.sumiu' },
    pos3: { 'lights:0': [1, 2] },
    scenes: [{ id: 's1', acts: [{ ref: 'lights:1', act: 'on' }, { ref: 'g:lights', act: 'off' }] }],
    voice: 'Alexa'
  };
  const m = L.migrateRefs(g, old);
  assert.deepEqual(m.map, { 'lights:cozinha': 'light.cozinha', 'cam:0': 'camera.portao', 'lights:9': 'light.sumiu' });
  assert.deepEqual(m.pos3, { 'lights:sala': [1, 2] });
  assert.deepEqual(m.scenes[0].acts.map(a => a.ref), ['lights:cozinha', 'g:lights']);
  assert.equal(m.voice, 'Alexa');
  assert.equal(old.map['lights:1'], 'light.cozinha', 'não altera o original');
  assert.deepEqual(L.migrateRefs(g, m), m, 'rodar de novo não muda nada');
});

/* login pelo Home Assistant (issue 41) */
test('auth: client_id é a origem do painel e o redirect é a própria página, sem query', () => {
  const page = 'http://192.168.0.10:8123/local/painel/index.html?code=x#planta';
  assert.equal(L.auth.clientId(page), 'http://192.168.0.10:8123/');
  assert.equal(L.auth.redirectUri(page), 'http://192.168.0.10:8123/local/painel/index.html');
});
test('auth: endereço de autorização leva client_id, redirect e state', () => {
  const u = new URL(L.auth.authorizeUrl('http://ha.local:8123/', 'http://ha.local:8123/local/painel/index.html', 'abc'));
  assert.equal(u.origin + u.pathname, 'http://ha.local:8123/auth/authorize');
  assert.equal(u.searchParams.get('client_id'), 'http://ha.local:8123/');
  assert.equal(u.searchParams.get('redirect_uri'), 'http://ha.local:8123/local/painel/index.html');
  assert.equal(u.searchParams.get('state'), 'abc');
  assert.equal(u.searchParams.get('response_type'), 'code');
});
test('auth: lê a volta do login e ignora página sem código', () => {
  assert.deepEqual(L.auth.readCallback('?code=123&state=xyz'), { code: '123', state: 'xyz' });
  assert.equal(L.auth.readCallback(''), null);
  assert.equal(L.auth.readCallback('?state=xyz'), null);
});
test('auth: sessão vence 1 minuto antes e a renovação mantém o refresh token', () => {
  const s1 = L.auth.session({ access_token: 'A', refresh_token: 'R', expires_in: 1800 }, 1000);
  assert.deepEqual(s1, { access: 'A', refresh: 'R', expires: 1000 + 1740 * 1000 });
  assert.equal(L.auth.expired(s1, 1000), false);
  assert.equal(L.auth.expired(s1, s1.expires), true);
  const s2 = L.auth.session({ access_token: 'B', expires_in: 1800 }, 5000, s1);
  assert.equal(s2.refresh, 'R');
  assert.equal(L.auth.expired(null, 0), true);
});
test('auth: corpo do formulário e endereço padrão quando hospedado no Home Assistant', () => {
  assert.equal(L.auth.form({ grant_type: 'authorization_code', code: 'a b', client_id: 'http://x/' }), 'grant_type=authorization_code&code=a+b&client_id=http%3A%2F%2Fx%2F');
  assert.equal(L.auth.defaultHaUrl({ pathname: '/local/painel/index.html', origin: 'http://ha:8123' }), 'http://ha:8123');
  assert.equal(L.auth.defaultHaUrl({ pathname: '/index.html', origin: 'http://127.0.0.1:8080' }), '');
});

/* ---------- nomes para a Alexa e dispositivos com problema (issues 19, 47 e 48) ---------- */
test('nameTips: nome curto e único está bom', () => {
  assert.deepEqual(L.nameTips('Luz da sala', ['Ar da sala']), []);
});
test('nameTips: repetido (sem ligar para acento e maiúscula), símbolo, comprido e palavra de ativação', () => {
  assert.match(L.nameTips('Suíte 1', ['suite 1']).join(), /Já existe/);
  assert.match(L.nameTips('Suíte 1 · porta', []).join(), /símbolos/);
  assert.match(L.nameTips('Luz da mesa grande da sala de jantar', []).join(), /comprido/);
  assert.match(L.nameTips('Luz da Alexa', []).join(), /ativação/);
  assert.deepEqual(L.nameTips('  ', []), ['Coloque um nome.']);
});
test('health: sem vínculo, entidade sumida, indisponível e funcionando', () => {
  const refs = [{ ref: 'a:1', k: 'toggle' }, { ref: 'a:2', k: 'toggle' }, { ref: 'a:3', k: 'toggle' }, { ref: 'a:4', k: 'toggle' }];
  const map = { 'a:2': 'light.sumiu', 'a:3': 'light.off', 'a:4': 'light.ok' };
  const st = { 'light.off': { state: 'unavailable' }, 'light.ok': { state: 'on' } };
  assert.deepEqual(L.health(refs, map, st).map(r => r.problem), ['unlinked', 'missing', 'unavailable', null]);
  // sem conexão só dá para saber quem está sem vínculo
  assert.deepEqual(L.health(refs, map, null).map(r => r.problem), ['unlinked', null, null, null]);
});
test('matchEntities: sugere as parecidas que funcionam, do mesmo tipo', () => {
  const st = {
    'light.cozinha': { entity_id: 'light.cozinha', state: 'unavailable' },
    'light.cozinha_2': { entity_id: 'light.cozinha_2', state: 'off', attributes: { friendly_name: 'Cozinha 2' } },
    'climate.cozinha': { entity_id: 'climate.cozinha', state: 'off' },
    'switch.sala': { entity_id: 'switch.sala', state: 'on' }
  };
  const m = L.matchEntities({ name: 'Luz Cozinha', k: 'toggle', group: 'Luzes internas' }, st, { onlyWorking: true });
  assert.deepEqual(m.map(x => x.entity), ['light.cozinha_2']);
  assert.equal(m[0].name, 'Cozinha 2');
  assert.equal(L.matchEntities({ name: 'Luz Cozinha', k: 'toggle' }, st, { onlyWorking: true, exclude: 'light.cozinha_2' }).length, 0);
});
test('health: botão "unknown" é normal (nunca foi apertado), luz "unknown" não', () => {
  const refs = [{ ref: 'p:1', k: 'feeder' }, { ref: 'a:1', k: 'toggle' }];
  const st = { 'button.racao': { state: 'unknown' }, 'light.x': { state: 'unknown' } };
  assert.deepEqual(L.health(refs, { 'p:1': 'button.racao', 'a:1': 'light.x' }, st).map(r => r.problem), [null, 'unknown']);
});
