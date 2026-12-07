#!/usr/bin/env node
/* Massa de teste no Home Assistant de PRODUÇÃO: o teste cria o que vai usar e apaga no fim. Nunca toca em aparelho real.
 * Cria só ajudantes "input_boolean" com nome começando por "CI Teste Painel" (um interruptor virtual, sem aparelho por trás).
 *   node tools/ha_massa.js criar <sufixo>          cria "CI Teste Painel <sufixo>" desligado e imprime o entity_id
 *   node tools/ha_massa.js apagar <entity_id>      apaga um ajudante criado pelo teste (recusa qualquer outro)
 *   node tools/ha_massa.js limpar                  apaga todos os ajudantes "CI Teste Painel ..." que sobraram de execuções interrompidas
 *   node tools/ha_massa.js estado <entity_id>      imprime o estado atual
 *   node tools/ha_massa.js mudar <entity_id> on|off  liga/desliga pelo Home Assistant (como se fosse outra pessoa mexendo)
 * Variáveis: HA_URL (ex.: http://homeassistant.local) e HA_TOKEN (token de longa duração de um usuário de testes, administrador,
 * porque criar ajudante exige administrador). Documentação: docs/CI.md. */
const WebSocket = require('ws');

const PREFIXO = 'CI Teste Painel';
const ID_PREFIXO = 'ci_teste_painel';

function conectar(url, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/api/websocket');
    let n = 0; const pendentes = new Map();
    const pedir = msg => new Promise((ok, falha) => {
      const id = ++n; pendentes.set(id, { ok, falha });
      ws.send(JSON.stringify(Object.assign({ id }, msg)));
    });
    const tempo = setTimeout(() => { ws.terminate(); reject(new Error('O Home Assistant não respondeu em 15 s')); }, 15000);
    ws.on('error', e => { clearTimeout(tempo); reject(e); });
    ws.on('message', raw => {
      const m = JSON.parse(raw);
      if (m.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
      else if (m.type === 'auth_ok') { clearTimeout(tempo); resolve({ pedir, fechar: () => ws.close() }); }
      else if (m.type === 'auth_invalid') { clearTimeout(tempo); reject(new Error('Token recusado pelo Home Assistant')); }
      else if (m.type === 'result' && pendentes.has(m.id)) {
        const p = pendentes.get(m.id); pendentes.delete(m.id);
        if (m.success) p.ok(m.result); else p.falha(new Error((m.error && m.error.message) || 'erro'));
      }
    });
  });
}

const ehDaMassa = entidade => new RegExp(`^input_boolean\\.${ID_PREFIXO}(_|$)`).test(entidade);

async function executar(cmd, args, env = process.env) {
  if (!env.HA_URL || !env.HA_TOKEN) throw new Error('Informe HA_URL e HA_TOKEN');
  const ha = await conectar(env.HA_URL, env.HA_TOKEN);
  try {
    if (cmd === 'criar') {
      const nome = `${PREFIXO} ${args[0] || Date.now()}`;
      const h = await ha.pedir({ type: 'input_boolean/create', name: nome, icon: 'mdi:test-tube' });
      return 'input_boolean.' + h.id;
    }
    if (cmd === 'apagar') {
      if (!ehDaMassa(args[0])) throw new Error(`Recusado: ${args[0]} não foi criado pelos testes`);
      await ha.pedir({ type: 'input_boolean/delete', input_boolean_id: args[0].split('.')[1] });
      return 'apagado ' + args[0];
    }
    if (cmd === 'limpar') {
      const lista = await ha.pedir({ type: 'input_boolean/list' });
      const sobras = lista.filter(h => String(h.name || '').startsWith(PREFIXO) && ehDaMassa('input_boolean.' + h.id));
      for (const h of sobras) await ha.pedir({ type: 'input_boolean/delete', input_boolean_id: h.id });
      return `${sobras.length} sobra(s) apagada(s)`;
    }
    if (cmd === 'estado') {
      const todos = await ha.pedir({ type: 'get_states' });
      const e = todos.find(s => s.entity_id === args[0]);
      return e ? e.state : 'inexistente';
    }
    if (cmd === 'mudar') {
      if (!ehDaMassa(args[0])) throw new Error(`Recusado: ${args[0]} não foi criado pelos testes`);
      await ha.pedir({ type: 'call_service', domain: 'input_boolean', service: args[1] === 'on' ? 'turn_on' : 'turn_off', target: { entity_id: args[0] } });
      return `${args[0]} ${args[1]}`;
    }
    throw new Error('Comandos: criar | apagar | limpar | estado | mudar');
  } finally { ha.fechar(); }
}

module.exports = { executar, ehDaMassa, PREFIXO };

if (require.main === module) {
  const [cmd, ...args] = process.argv.slice(2);
  executar(cmd, args).then(r => console.log(r), e => { console.error(e.message); process.exit(1); });
}
