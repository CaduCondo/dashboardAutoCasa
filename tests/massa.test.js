const test = require('node:test');
const assert = require('node:assert/strict');
const { startMockHA } = require('./mock-ha.js');
const { executar, ehDaMassa } = require('../tools/ha_massa.js');

test('massa: só aceita mexer no que os testes criaram', () => {
  assert.ok(ehDaMassa('input_boolean.ci_teste_painel_20261207_123'));
  assert.ok(!ehDaMassa('light.cozinha'));
  assert.ok(!ehDaMassa('input_boolean.modo_ferias'));
});

test('massa: cria, liga, confere, apaga e limpa sobras no Home Assistant', async () => {
  const ha = await startMockHA({ 'light.cozinha': { state: 'off' } });
  const env = { HA_URL: ha.url, HA_TOKEN: ha.token };
  try {
    const e = await executar('criar', ['t1'], env);
    assert.equal(e, 'input_boolean.ci_teste_painel_t1');
    assert.equal(await executar('estado', [e], env), 'off');
    await executar('mudar', [e, 'on'], env);
    assert.equal(await executar('estado', [e], env), 'on');
    await assert.rejects(executar('mudar', ['light.cozinha', 'on'], env), /Recusado/);
    await assert.rejects(executar('apagar', ['light.cozinha'], env), /Recusado/);
    await executar('apagar', [e], env);
    assert.equal(await executar('estado', [e], env), 'inexistente');
    await executar('criar', ['sobra1'], env); await executar('criar', ['sobra2'], env);
    assert.equal(await executar('limpar', [], env), '2 sobra(s) apagada(s)');
    assert.equal(ha.calls.filter(c => c.entity === 'light.cozinha').length, 0, 'nenhum aparelho real recebeu comando');
  } finally { await ha.close(); }
});

test('massa: token errado é recusado', async () => {
  const ha = await startMockHA({});
  try { await assert.rejects(executar('limpar', [], { HA_URL: ha.url, HA_TOKEN: 'ERRADO' }), /recusado/); } finally { await ha.close(); }
});
