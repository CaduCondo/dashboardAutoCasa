const test = require('node:test'), assert = require('node:assert/strict');
const { carregar, ambiente } = require('../tools/ambientes');

test('ambientes.json tem prod, develop e localhost com URL do painel', () => {
  const cfg = carregar();
  for (const n of ['prod', 'develop', 'localhost']) {
    assert.match(ambiente(n, cfg).painel, /^http:\/\//, n);
    assert.ok(ambiente(n, cfg).ha, n);
  }
  assert.ok(cfg.ambientes[cfg.padrao]);
});
test('ambiente desconhecido dá erro claro', () => {
  assert.throws(() => ambiente('staging'), /não existe/);
});
