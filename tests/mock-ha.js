/* Home Assistant falso (WebSocket + login) para testar a ligação sem depender de uma casa real.
 * Login como na API real (https://developers.home-assistant.io/docs/auth_api/):
 *   GET  /auth/authorize  aprova na hora e volta para redirect_uri com ?code=&state=
 *   POST /auth/token      authorization_code ou refresh_token -> access_token (30 min)
 *   POST /auth/revoke     encerra o refresh token
 * O /auth/token responde com CORS, como o Home Assistant configurado com http.cors_allowed_origins. */
const http = require('http');
const { WebSocketServer } = require('ws');

function startMockHA(initial) {
  const states = {};
  Object.entries(initial).forEach(([id, v]) => { states[id] = { entity_id: id, state: v.state, attributes: v.attributes || {} }; });
  const calls = [], clients = new Set(), helpers = [];
  const server = http.createServer(onHttp);
  const wss = new WebSocketServer({ server });
  const token = 'TESTTOKEN';
  const codes = new Map(), refreshes = new Map(), accesses = new Set(), authLog = [];
  let n = 0;
  const novo = p => p + '-' + (++n);
  function form(req) { return new Promise(r => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => r(new URLSearchParams(b))); }); }
  function json(res, code, body, origin) {
    res.writeHead(code, Object.assign({ 'Content-Type': 'application/json' }, origin ? { 'Access-Control-Allow-Origin': origin } : {}));
    res.end(JSON.stringify(body));
  }
  async function onHttp(req, res) {
    const u = new URL(req.url, 'http://x'), origin = req.headers.origin;
    if (req.method === 'GET' && u.pathname === '/auth/authorize') {
      const cid = u.searchParams.get('client_id') || '', ru = u.searchParams.get('redirect_uri') || '';
      authLog.push({ op: 'authorize', client_id: cid, redirect_uri: ru });
      let ok = false;
      try { ok = new URL(cid).host === new URL(ru).host; } catch (e) { ok = false; }
      if (!ok) { res.writeHead(400); return res.end('redirect_uri fora do host do client_id'); }
      const code = novo('CODE'); codes.set(code, cid);
      const dest = new URL(ru); dest.searchParams.set('code', code); dest.searchParams.set('state', u.searchParams.get('state') || '');
      res.writeHead(302, { Location: dest.toString() }); return res.end();
    }
    if (req.method === 'POST' && u.pathname === '/auth/token') {
      const f = await form(req), cid = f.get('client_id');
      authLog.push({ op: 'token', grant_type: f.get('grant_type'), client_id: cid });
      if (f.get('grant_type') === 'authorization_code') {
        if (codes.get(f.get('code')) !== cid) return json(res, 400, { error: 'invalid_request', error_description: 'Invalid code' }, origin);
        codes.delete(f.get('code'));
        const a = novo('ACCESS'), r = novo('REFRESH'); accesses.add(a); refreshes.set(r, cid);
        return json(res, 200, { access_token: a, expires_in: 1800, refresh_token: r, token_type: 'Bearer' }, origin);
      }
      if (f.get('grant_type') === 'refresh_token') {
        if (refreshes.get(f.get('refresh_token')) !== cid) return json(res, 400, { error: 'invalid_grant' }, origin);
        const a = novo('ACCESS'); accesses.add(a);
        return json(res, 200, { access_token: a, expires_in: 1800, token_type: 'Bearer' }, origin);
      }
      return json(res, 400, { error: 'unsupported_grant_type' }, origin);
    }
    if (req.method === 'POST' && u.pathname === '/auth/revoke') {
      const f = await form(req); authLog.push({ op: 'revoke', token: f.get('token') }); refreshes.delete(f.get('token'));
      res.writeHead(200, origin ? { 'Access-Control-Allow-Origin': origin } : {}); return res.end();
    }
    res.writeHead(404); res.end();
  }
  wss.on('connection', ws => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: 'auth_required', ha_version: 'mock' }));
    ws.on('close', () => clients.delete(ws));
    ws.on('message', raw => {
      const m = JSON.parse(raw);
      if (m.type === 'auth') {
        if (m.access_token === token || accesses.has(m.access_token)) ws.send(JSON.stringify({ type: 'auth_ok', ha_version: 'mock' }));
        else ws.send(JSON.stringify({ type: 'auth_invalid', message: 'Invalid access token' }));
      } else if (m.type === 'get_states') ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: Object.values(states) }));
      else if (m.type === 'subscribe_events') ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: null }));
      else if (m.type === 'call_service') {
        calls.push({ domain: m.domain, service: m.service, data: m.service_data || {}, entity: m.target && m.target.entity_id });
        // ajudantes input_boolean mudam de estado como no Home Assistant real (usados pela massa dos testes de produção)
        const alvo = m.target && m.target.entity_id;
        [].concat(alvo || []).filter(e => e.startsWith('input_boolean.') && states[e]).forEach(e => {
          const novoEstado = m.service === 'toggle' ? (states[e].state === 'on' ? 'off' : 'on') : m.service === 'turn_on' ? 'on' : m.service === 'turn_off' ? 'off' : states[e].state;
          setState(e, novoEstado, {});
        });
        ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: {} }));
      } else if (m.type === 'input_boolean/list') {
        ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: helpers.slice() }));
      } else if (m.type === 'input_boolean/create') {
        const id = String(m.name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        const h = { id, name: m.name, icon: m.icon };
        helpers.push(h);
        setState('input_boolean.' + id, m.initial ? 'on' : 'off', { friendly_name: m.name });
        ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: h }));
      } else if (m.type === 'input_boolean/delete') {
        const i = helpers.findIndex(h => h.id === m.input_boolean_id);
        if (i < 0) return ws.send(JSON.stringify({ id: m.id, type: 'result', success: false, error: { code: 'not_found', message: 'Unable to find input_boolean_id' } }));
        helpers.splice(i, 1); delete states['input_boolean.' + m.input_boolean_id];
        ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: null }));
      }
    });
  });
  function setState(id, state, attributes) {
    const old = states[id];
    states[id] = { entity_id: id, state, attributes: Object.assign({}, old && old.attributes, attributes) };
    const msg = JSON.stringify({ type: 'event', id: 1, event: { event_type: 'state_changed', data: { entity_id: id, old_state: old, new_state: states[id] } } });
    clients.forEach(c => c.send(msg));
  }
  return new Promise(res => server.listen(0, '127.0.0.1', () => res({
    url: 'http://127.0.0.1:' + server.address().port, token, calls, setState, states, authLog, helpers,
    /** o acesso de 30 min venceu: só o refresh token ainda vale */
    expireAccess: () => accesses.clear(),
    /** o usuário encerrou a sessão no perfil do Home Assistant */
    revokeAll: () => { accesses.clear(); refreshes.clear(); },
    resetAuth: () => { codes.clear(); refreshes.clear(); accesses.clear(); authLog.length = 0; },
    close: () => new Promise(r => { clients.forEach(c => c.terminate()); wss.close(() => server.close(r)); })
  })));
}
module.exports = { startMockHA };
