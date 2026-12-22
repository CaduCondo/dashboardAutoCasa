const test = require('node:test');
const assert = require('node:assert');
const { lerRobot, lerJunit, comparar, nova, relatorio, chave } = require('../tools/ci_relatorio.js');

const ROBOT = `<robot><suite name="Features"><suite name="Painel">
<test id="s1-s1-t1" name="Abre o painel"><kw name="x"><status status="PASS" elapsed="0.1"/></kw><status status="PASS" start="x" elapsed="2.5"/></test>
<test id="s1-s1-t2" name="Liga a luz"><status status="FAIL" start="x" elapsed="1.0">Esperava 3/8 &amp; veio 2/8</status></test>
</suite></suite></robot>`;

test('lê o resultado do Robot com suíte, status, tempo e erro', () => {
  const r = lerRobot(ROBOT);
  assert.strictEqual(r.length, 2);
  assert.deepStrictEqual([r[0].suite, r[0].ok, r[0].seg], ['Features › Painel', true, 2.5]);
  assert.strictEqual(r[1].ok, false);
  assert.match(r[1].erro, /3\/8 & veio/);
});

test('lê o JUnit dos testes de lógica', () => {
  const r = lerJunit('<testsuites><testcase name="soma" classname="a" time="0.01"/><testcase name="quebra" classname="a" time="0.2"><failure message="x"/></testcase><testcase name="p"><skipped/></testcase></testsuites>');
  assert.deepStrictEqual(r.map((i) => i.ok), [true, false]);
});

const item = (seg, ok = true) => ({ fonte: 'robot', suite: 's', nome: 'n', ok, seg });
const hist = (...segs) => segs.map((seg) => nova({}, [item(seg)]));

test('compara com a mediana: mais lento, mais rápido, igual e novo', () => {
  const h = hist(2, 2, 2, 2, 2);
  assert.strictEqual(comparar([item(4)], h)[0].tendencia, 'mais lento');
  assert.strictEqual(comparar([item(1)], h)[0].tendencia, 'mais rápido');
  assert.strictEqual(comparar([item(2.3)], h)[0].tendencia, 'igual');
  assert.strictEqual(comparar([item(4)], [])[0].tendencia, 'novo');
});

test('diferença pequena em item rápido não conta como lento (ruído)', () => {
  assert.strictEqual(comparar([item(0.4)], hist(0.1, 0.1, 0.1))[0].tendencia, 'igual');
});

test('só passes entram como referência de tempo', () => {
  const h = [nova({}, [item(50, false)]), ...hist(2, 2)];
  assert.strictEqual(comparar([item(2)], h)[0].ref, 2);
});

test('relatório marca FALHOU e lista a falha', () => {
  const { markdown, atual } = relatorio({ execucao: { branch: 'main', commit: 'abcdef123' }, itens: lerRobot(ROBOT), historico: [] });
  assert.strictEqual(atual.passou, false);
  assert.match(markdown, /❌ FALHOU/);
  assert.match(markdown, /Liga a luz/);
  assert.ok(chave(item(1)));
});
