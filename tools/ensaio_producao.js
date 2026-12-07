#!/usr/bin/env node
/* Ensaia os testes de produção (tests/robot/producao) contra o painel local e o Home Assistant simulado.
 * O CI de DEV roda isto na suíte completa, para o teste de produção chegar à casa já testado.
 *   node tools/ensaio_producao.js [argumentos do robot...]
 * Exemplo: node tools/ensaio_producao.js --outputdir results/ensaio tests/robot/producao */
const path = require('path'), { spawn } = require('child_process');
const { createServer } = require('./serve.js');

const raiz = path.resolve(__dirname, '..');
const mock = spawn(process.execPath, [path.join(raiz, 'tests', 'mock-ha-server.js')], { stdio: ['ignore', 'pipe', 'inherit'] });
const painel = createServer(raiz);

mock.stdout.once('data', linha => {
  const ha = JSON.parse(String(linha).split('\n')[0]);
  painel.listen(0, '127.0.0.1', () => {
    const env = Object.assign({}, process.env, {
      BASE_URL: `http://127.0.0.1:${painel.address().port}`, HA_URL: ha.ha, HA_TOKEN: ha.token
    });
    const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const robot = spawn(python, ['-m', 'robot', ...process.argv.slice(2)], { stdio: 'inherit', env, cwd: raiz });
    robot.on('exit', code => { mock.kill(); painel.close(); process.exit(code); });
  });
});
