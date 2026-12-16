/* Ligação com o Home Assistant (WebSocket). Sem configuração, o painel roda em modo demonstração. */
(function () {
  'use strict';
  const LS = 'casa.ha', LS_STATE = 'casa.ha.state';
  const A = Logic.auth;
  let fileToken = false, refreshing = null, triedRefresh = false, access = '', gen = 0;
  let cfg = loadCfg(), ws = null, seq = 1, pend = {}, states = {}, status = 'off', msg = '', last = null;
  let inbound = false, soonT = null, retryT = null, retry = 0, showExport = false, showAll = false, waiters = {};

  function loadCfg() {
    const base = window.PAINEL_CONFIG || {};
    let s = {};
    try { s = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { /* sem armazenamento */ }
    const map = Object.assign({}, base.entities || {}, s.map || {});
    // Token em arquivo é ignorado: config.local.js dentro de config/www fica público em /local/ (issue 41).
    fileToken = !!base.token;
    // vínculos antigos ("lights:0") passam a usar o id fixo do dispositivo ("lights:sala_de_estar")
    return { url: s.url || base.haUrl || A.defaultHaUrl(location), token: s.token || '', auth: s.auth || null, map: Logic.migrateRefs(GROUPS, { map }).map };
  }
  function persist() { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) { /* ignorar */ } }
  const enabled = () => !!(cfg.url && (cfg.token || (cfg.auth && cfg.auth.refresh)));
  const base = () => cfg.url.replace(/\/+$/, '');
  const wsUrl = () => cfg.url.replace(/\/+$/, '').replace(/^http/, 'ws') + '/api/websocket';

  function setStatus(s, m) {
    status = s; msg = m || '';
    const d = document.getElementById('cfgDot'); if (d) d.className = 'dot ' + s;
    if (typeof open !== 'undefined' && open && (open.v === 'conn' || open.v === 'health')) renderLayer();
    if (typeof renderTiles === 'function' && document.getElementById('tiles')) renderTiles();
  }

  /* lista de dispositivos que podem ser vinculados */
  function refs() {
    const out = [];
    GROUPS.forEach(g => g.items.forEach(it => {
      if (it.k === 'plan') return;
      out.push({ ref: Logic.refOf(g, it), name: it.k === 'call' ? 'Interfone' : lab(g, it), k: it.k, group: g.name });
    }));
    CAMS.forEach((c, i) => out.push({ ref: 'cam:' + i, name: c.n, k: 'cam', group: 'Câmeras' }));
    return out;
  }
  const itemOf = ref => { const f = Logic.findItem(GROUPS, ref); return f && f.it; };

  function snapshot() {
    const o = {};
    GROUPS.forEach(g => g.items.forEach(it => { const f = Logic.FIELDS[it.k]; if (f) o[Logic.refOf(g, it)] = f.map(x => it[x]); }));
    return o;
  }

  /* painel -> Home Assistant */
  function afterRefresh() {
    if (inbound) return;
    const cur = snapshot();
    const changed = last ? Object.keys(cur).filter(ref => JSON.stringify(cur[ref]) !== JSON.stringify(last[ref])) : [];
    const prev = last;
    last = cur;
    if (!changed.length) return;
    // Sem isso a mudança fica só na tela e parece que "o botão não funciona".
    if (status !== 'on') {
      if (enabled()) toast('Sem conexão com o Home Assistant: a mudança ficou só na tela. Veja Conexão.');
      return;
    }
    const unlinked = [];
    changed.forEach(ref => {
      const ent = cfg.map[ref], it = itemOf(ref);
      if (!it) return;
      if (!ent) { unlinked.push(it.n || ref); return; }
      Logic.FIELDS[it.k].forEach((f, n) => {
        if (JSON.stringify(cur[ref][n]) === JSON.stringify(prev[ref] && prev[ref][n])) return;
        Logic.serviceFor(it.k, ent, { field: f, value: cur[ref][n], item: it }).forEach(callService);
      });
    });
    if (unlinked.length) toast('Sem vínculo com o Home Assistant: ' + unlinked.join(', ') + '. Ligue em Conexão > Vínculos.');
  }
  function soon() { clearTimeout(soonT); soonT = setTimeout(afterRefresh, 250); }
  function callService(c) {
    send({ type: 'call_service', domain: c.domain, service: c.service, service_data: c.data, target: c.target }).then(r => {
      if (r && r.success === false) toast('O Home Assistant recusou: ' + ((r.error && r.error.message) || c.service));
    });
  }

  /* Home Assistant -> painel */
  function applyEntity(eid) {
    const e = states[eid];
    Object.keys(cfg.map).filter(r => cfg.map[r] === eid).forEach(ref => {
      if (ref === 'call:interfone') { call = (e.state === 'on' || e.state === 'ringing') ? 'ring' : (call === 'talk' ? 'talk' : false); return; }
      if (ref.startsWith('cam:')) return;
      const it = itemOf(ref); if (it) Logic.applyState(it, e);
    });
  }
  function repaint() {
    inbound = true;
    try { last = snapshot(); } finally { inbound = false; }
    renderCams(); refresh();
  }
  function onEntity(eid) {
    if (!Object.keys(cfg.map).some(r => cfg.map[r] === eid)) return;
    applyEntity(eid);
    cancelAnimationFrame(onEntity.raf);
    onEntity.raf = requestAnimationFrame(repaint);
  }
  function syncAll() {
    Object.keys(cfg.map).forEach(ref => { if (states[cfg.map[ref]]) applyEntity(cfg.map[ref]); });
    repaint();
  }

  /* conexão */
  function send(m) {
    return new Promise(res => {
      if (!ws || ws.readyState !== 1) return res({ success: false, error: { message: 'sem conexão' } });
      m.id = seq++; pend[m.id] = res; ws.send(JSON.stringify(m));
    });
  }
  function handle(m) {
    if (m.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: access }));
    else if (m.type === 'auth_invalid') {
      retry = -1;
      if (cfg.token) setStatus('error', 'Token recusado pelo Home Assistant.');
      else if (!triedRefresh) { triedRefresh = true; cfg.auth.expires = 0; retry = 0; connect(); }
      else endSession('Sua sessão no Home Assistant terminou. Toque em Entrar com o Home Assistant.');
    } else if (m.type === 'auth_ok') {
      retry = 0; triedRefresh = false;
      send({ type: 'get_states' }).then(r => {
        states = {}; (r.result || []).forEach(e => { states[e.entity_id] = e; });
        setStatus('on', (r.result || []).length + ' entidades encontradas.');
        syncAll();
      });
      send({ type: 'subscribe_events', event_type: 'state_changed' });
    } else if (m.type === 'result' && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    else if (m.type === 'event' && m.event && m.event.event_type === 'state_changed') {
      const d = m.event.data;
      if (d.new_state) { states[d.entity_id] = d.new_state; onEntity(d.entity_id); (waiters[d.entity_id] || []).splice(0).forEach(f => f(d.new_state)); }
    }
  }
  function disconnect() {
    gen++; clearTimeout(retryT);
    if (ws) { const w = ws; ws = null; w.onclose = null; try { w.close(); } catch (e) { /* ignorar */ } }
    pend = {};
  }
  /* sessão do login: troca o código, renova o acesso e encerra */
  function postForm(path, body) {
    return fetch(base() + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: A.form(body) })
      .then(r => r.ok ? r.json() : r.json().catch(() => ({})).then(j => Promise.reject(new Error(j.error_description || j.error || ('HTTP ' + r.status)))));
  }
  function getAccess() {
    if (cfg.token) return Promise.resolve(cfg.token);
    if (!A.expired(cfg.auth, Date.now())) return Promise.resolve(cfg.auth.access);
    if (!refreshing) {
      refreshing = postForm('/auth/token', { grant_type: 'refresh_token', refresh_token: cfg.auth.refresh, client_id: A.clientId(location.href) })
        .then(r => { cfg.auth = A.session(r, Date.now(), cfg.auth); persist(); return cfg.auth.access; })
        .finally(() => { refreshing = null; });
    }
    return refreshing;
  }
  function endSession(m) {
    cfg.auth = null; persist(); disconnect(); last = null; retry = -1;
    setStatus('error', m);
  }
  function login() {
    const url = document.getElementById('haUrl').value.trim();
    if (!/^https?:\/\//.test(url)) { setStatus('error', 'Coloque o endereço completo, começando com http:// ou https://'); return; }
    cfg.url = url; cfg.token = ''; persist();
    const st = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    try { sessionStorage.setItem(LS_STATE, st); } catch (e) { /* sem armazenamento */ }
    location.assign(A.authorizeUrl(cfg.url, location.href, st));
  }
  /** volta do login: ?code=...&state=... */
  function finishLogin() {
    const cb = A.readCallback(location.search);
    if (!cb) return Promise.resolve();
    let expected = null;
    try { expected = sessionStorage.getItem(LS_STATE); sessionStorage.removeItem(LS_STATE); } catch (e) { /* sem armazenamento */ }
    history.replaceState(null, '', A.redirectUri(location.href) + location.hash);
    if (!expected || cb.state !== expected || !cfg.url) { setStatus('error', 'O login não foi concluído (resposta inesperada). Tente entrar de novo.'); return Promise.resolve(); }
    setStatus('connecting', 'Concluindo o login…');
    return postForm('/auth/token', { grant_type: 'authorization_code', code: cb.code, client_id: A.clientId(location.href) })
      .then(r => { cfg.auth = A.session(r, Date.now()); cfg.token = ''; persist(); toast('Login feito no Home Assistant'); })
      .catch(e => setStatus('error', 'O Home Assistant recusou o login: ' + e.message));
  }
  function logout() {
    const s = cfg.auth;
    if (s && s.refresh) postForm('/auth/revoke', { token: s.refresh }).catch(() => { /* o Home Assistant responde 200 mesmo assim */ });
    cfg.auth = null; cfg.token = ''; persist(); disconnect(); last = null;
    setStatus('off', 'Você saiu. O painel voltou ao modo demonstração.');
  }

  function connect() {
    disconnect();
    if (!enabled()) { setStatus('off', ''); return; }
    setStatus('connecting', 'Conectando…');
    const g = gen;
    getAccess().then(tok => { if (g !== gen) return; access = tok; open_(); }, e => {
      if (g !== gen) return;
      if (/HTTP 4|invalid/i.test(e.message)) endSession('Sua sessão no Home Assistant terminou. Toque em Entrar com o Home Assistant.');
      else { setStatus('error', 'Não foi possível falar com o Home Assistant. Confira o endereço.'); retry = Math.min(retry + 1, 6); retryT = setTimeout(connect, Math.min(30000, 1000 * Math.pow(2, retry))); }
    });
  }
  function open_() {
    let w;
    try { w = new WebSocket(wsUrl()); } catch (e) { setStatus('error', 'Endereço inválido.'); return; }
    ws = w;
    w.onmessage = ev => { try { handle(JSON.parse(ev.data)); } catch (e) { /* mensagem inválida */ } };
    w.onerror = () => { if (ws === w && status !== 'on') setStatus('error', 'Não foi possível falar com o Home Assistant. Confira o endereço.'); };
    w.onclose = () => {
      if (ws !== w) return;
      last = null;
      if (retry < 0) return;
      retry = Math.min(retry + 1, 6);
      setStatus('off', 'Conexão perdida. Tentando de novo…');
      retryT = setTimeout(connect, Math.min(30000, 1000 * Math.pow(2, retry)));
    };
  }

  /* câmeras */
  const camSrc = i => (status === 'on' && cfg.map['cam:' + i]) ? Logic.camUrl(cfg.url, states[cfg.map['cam:' + i]]) : '';

  /* tela "Conexão" */
  const tok = s => Logic.slug(s).split('_').filter(t => t.length > 2 && !['luz', 'das', 'dos', 'casa'].includes(t));
  function suggest() {
    let n = 0;
    refs().forEach(r => {
      if (cfg.map[r.ref]) return;
      const toks = tok(r.name + ' ' + r.group); let best = null, bs = 0;
      Object.values(states).forEach(e => {
        if (!Logic.DOMAINS[r.k] || !Logic.DOMAINS[r.k].includes(Logic.domainOf(e.entity_id))) return;
        const et = tok(e.entity_id.split('.')[1] + ' ' + ((e.attributes && e.attributes.friendly_name) || ''));
        const sc = toks.filter(t => et.includes(t)).length;
        if (sc > bs) { bs = sc; best = e.entity_id; }
      });
      if (best) { cfg.map[r.ref] = best; n++; }
    });
    persist(); toast(n + ' vínculos sugeridos. Confira antes de usar.');
  }
  function exportBlock() {
    const r = Logic.exportHA({ groups: GROUPS, scenes: SCENES, rules: RULES, map: cfg.map });
    const w = r.warnings.length ? `<p class='note'>${r.warnings.map(esc).join('<br>')}</p>` : '';
    const box = (id, t, v) => `<label class='fld' style='width:100%'>${t}<textarea id='${id}' readonly style='width:100%;min-height:150px;font:12px monospace;color:var(--fg);background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:8px'>${esc(v)}</textarea></label><div><button class='btn small' data-a='hacopy' data-id='${id}'>Copiar</button></div>`;
    return `<div class='item'><div class='row' style='flex-direction:column;align-items:stretch;gap:10px'><b>Arquivos para o Home Assistant</b><span class='note' style='padding:0'>Cole em scripts.yaml e automations.yaml (ou use Ferramentas do desenvolvedor, YAML). Assim cenas, frases de voz, regras e horários continuam funcionando com o tablet desligado.</span>${w}${box('yamlScripts', 'scripts.yaml', r.scriptsYaml)}${box('yamlAuto', 'automations.yaml', r.automationsYaml)}</div></div>`;
  }
  function html() {
    const all = refs();
    const mapped = all.filter(r => cfg.map[r.ref]).length;
    const label = { on: 'Conectado', connecting: 'Conectando…', error: 'Erro', off: enabled() ? 'Desconectado' : 'Modo demonstração' }[status];
    const dls = Object.keys(Logic.DOMAINS).map(k => `<datalist id='dl-${k}'>${Object.keys(states).filter(e => Logic.DOMAINS[k].includes(Logic.domainOf(e))).sort().map(e => `<option value='${esc(e)}'>`).join('')}</datalist>`).join('');
    const rows = all.map(r => `<div class='item'><div class='row'><div class='info'><b>${esc(r.name)}</b><span>${esc(r.group)}</span></div><label class='fld' style='flex:0 0 250px'><input list='dl-${r.k}' data-a='hamap' data-ref='${r.ref}' value='${esc(cfg.map[r.ref] || '')}' placeholder='${(Logic.DOMAINS[r.k] || ['entidade'])[0]}.exemplo' style='width:100%'></label></div></div>`).join('');
    const logged = !!(cfg.auth && cfg.auth.refresh);
    const how = cfg.token ? 'Entrando com token de longa duração (modo avançado).' : logged ? 'Entrando com o login do Home Assistant. A sessão pode ser encerrada aqui em Sair ou no seu perfil do Home Assistant.' : 'Toque em Entrar: a tela de login do Home Assistant abre, e depois você volta para cá. Nenhum token fica guardado em arquivo.';
    const warn = fileToken ? `<span class='note' style='padding:0'>O token do config.local.js foi ignorado: esse arquivo fica aberto para qualquer um na rede quando o painel está dentro do Home Assistant. Apague o token de lá.</span>` : '';
    return `<div class='item'><div class='row' style='flex-direction:column;align-items:stretch;gap:10px'>
      <label class='fld'>Endereço do Home Assistant<input id='haUrl' type='url' style='width:100%' placeholder='http://homeassistant.local:8123' value='${esc(cfg.url)}'></label>
      <div class='ctl'>${logged || cfg.token ? `<button class='btn primary' data-a='hacon'>Reconectar</button><button class='btn' data-a='hadis'>Sair</button>` : `<button class='btn primary' data-a='halogin'>Entrar com o Home Assistant</button>`}<span class='pill'><span class='dot ${status}'></span> ${label}</span></div>
      <span class='note' style='padding:0'>${esc(how)}</span>${warn}
      <span class='note' style='padding:0'>${esc(msg)}</span>
      <details><summary class='note' style='padding:0;cursor:pointer'>Avançado: token de longa duração</summary>
        <label class='fld'>Token (fica só neste navegador; use para testes)<input id='haTok' type='password' autocomplete='off' style='width:100%' value='${esc(cfg.token)}'></label>
        <div class='ctl'><button class='btn small' data-a='hatok'>Conectar com token</button></div>
      </details></div></div>
      <div class='item'><div class='row'><div class='info'><b>Vínculos</b><span>${mapped} de ${all.length} dispositivos ligados a uma entidade</span></div><div class='ctl'><button class='btn small' data-a='hasug' ${status === 'on' ? '' : 'disabled'}>Sugerir automaticamente</button><button class='btn small' data-a='haexp'>${showExport ? 'Ocultar' : 'Exportar para o Home Assistant'}</button></div></div></div>
      ${showExport ? exportBlock() : ''}${dls}${rows}`;
  }
  function viewAct(a, t) {
    switch (a) {
      case 'halogin': login(); return true;
      case 'hacon': cfg.url = document.getElementById('haUrl').value.trim(); persist(); triedRefresh = false; retry = 0; connect(); return true;
      case 'hatok': cfg.url = document.getElementById('haUrl').value.trim(); cfg.token = document.getElementById('haTok').value.trim(); cfg.auth = null; persist(); retry = 0; connect(); return true;
      case 'hadis': logout(); return true;
      case 'hasug': suggest(); return true;
      case 'haexp': showExport = !showExport; return true;
      case 'haall': showAll = !showAll; return true;
      case 'hause': cfg.map[t.dataset.ref] = t.dataset.ent; persist(); if (states[t.dataset.ent]) { applyEntity(t.dataset.ent); repaint(); } toast(nameOf(t.dataset.ref) + ' agora usa ' + t.dataset.ent); return true;
      case 'hatest': testRef(t.dataset.ref); return true;
      case 'hareload': reloadRef(t.dataset.ref); return true;
      case 'haname': renameRefs([t.dataset.ref]); return true;
      case 'hanameall': renameRefs(Object.keys(cfg.map)); return true;
      case 'hacopy': {
        const el = document.getElementById(t.dataset.id); el.select();
        (navigator.clipboard ? navigator.clipboard.writeText(el.value) : Promise.reject()).then(() => toast('Copiado'), () => { try { document.execCommand('copy'); toast('Copiado'); } catch (e) { toast('Selecione o texto e copie'); } });
        return true;
      }
      default: return false;
    }
  }
  function viewInput(a, t) {
    if (a !== 'hamap') return false;
    const v = t.value.trim();
    if (v) cfg.map[t.dataset.ref] = v; else delete cfg.map[t.dataset.ref];
    persist();
    if (status === 'on' && v && states[v]) { applyEntity(v); repaint(); }
    return true;
  }
  /* tela "Precisam de atenção": interruptores que se perderam */
  const health = () => Logic.health(refs().filter(r => r.k !== 'cam'), cfg.map, status === 'on' ? states : null);
  const problems = () => health().filter(r => r.problem);
  const nameOf = ref => { const r = refs().find(x => x.ref === ref); return r ? r.name : ref; };
  /** espera a entidade mudar de estado (ou desiste depois de ms) */
  function waitChange(eid, ms) {
    return new Promise(res => {
      const f = st => { clearTimeout(t); res(st); };
      const t = setTimeout(() => { waiters[eid] = (waiters[eid] || []).filter(x => x !== f); res(null); }, ms);
      (waiters[eid] = waiters[eid] || []).push(f);
    });
  }
  /** Testar: inverte o interruptor, vê se o Home Assistant confirma e volta como estava. */
  function testRef(ref) {
    const eid = cfg.map[ref], name = nameOf(ref);
    if (!eid || status !== 'on') return;
    toast('Testando ' + name + '…');
    const w = waitChange(eid, 6000);
    send({ type: 'call_service', domain: 'homeassistant', service: 'toggle', service_data: {}, target: { entity_id: eid } }).then(r => {
      if (r && r.success === false) { toast('O Home Assistant recusou o teste: ' + ((r.error && r.error.message) || 'erro')); return; }
      w.then(st => {
        if (!st || st.state === 'unavailable' || st.state === 'unknown') { toast(name + ' não respondeu. Veja as dicas no fim desta tela.'); return; }
        toast(name + ' respondeu. Voltando como estava…');
        setTimeout(() => send({ type: 'call_service', domain: 'homeassistant', service: 'toggle', service_data: {}, target: { entity_id: eid } }), 1500);
      });
    });
  }
  /** Recarregar a integração (Tuya, Sonoff...) da entidade: costuma trazer de volta o que ficou indisponível. */
  function reloadRef(ref) {
    const eid = cfg.map[ref];
    if (!eid || status !== 'on') return;
    toast('Recarregando a integração de ' + nameOf(ref) + '…');
    send({ type: 'call_service', domain: 'homeassistant', service: 'reload_config_entry', service_data: {}, target: { entity_id: eid } }).then(r => {
      toast(r && r.success === false ? 'Não deu para recarregar: ' + ((r.error && r.error.message) || 'erro') : 'Integração recarregada. Aguarde alguns segundos e teste.');
    });
  }
  /** Muda o nome da entidade no Home Assistant; a Alexa usa esse nome. */
  const WHY = {
    not_found: 'essa entidade não tem id único no Home Assistant. Mude o nome lá, na própria integração.',
    unauthorized: 'seu usuário do Home Assistant não é administrador.'
  };
  function renameRefs(list) {
    const todo = list.map(ref => ({ ref, eid: cfg.map[ref], it: itemOf(ref) })).filter(x => x.eid && x.it && x.it.n);
    if (status !== 'on' || !todo.length) { toast('Nada para mandar: conecte e vincule os dispositivos primeiro.'); return Promise.resolve(); }
    return Promise.all(todo.map(x => send({ type: 'config/entity_registry/update', entity_id: x.eid, name: x.it.n }).then(r => ({ x, r })))).then(res => {
      const bad = res.filter(o => !o.r || o.r.success === false);
      if (!bad.length) { toast(todo.length === 1 ? 'Nome mandado. Diga: “Alexa, descubra dispositivos”.' : todo.length + ' nomes mandados. Diga: “Alexa, descubra dispositivos”.'); return; }
      const e = bad[0].r && bad[0].r.error, why = (e && WHY[e.code]) || (e && e.message) || 'erro';
      toast((bad.length === 1 ? nameOf(bad[0].x.ref) : bad.length + ' nomes') + ' não mudou: ' + why);
    });
  }
  function healthHtml() {
    const list = health(), bad = list.filter(r => r.problem), show = showAll ? list : bad;
    const conn = status === 'on';
    const head = `<div class='item'><div class='row'><div class='info'><b>${bad.length ? bad.length + ' de ' + list.length + ' precisam de atenção' : 'Tudo respondendo'}</b><span>${conn ? 'Situação ao vivo do Home Assistant' : 'Sem conexão com o Home Assistant: aparecem só os que estão sem vínculo. Entre em Conexão para ver quem está indisponível.'}</span></div><div class='ctl'><button class='btn small' data-a='haall'>${showAll ? 'Só os com problema' : 'Ver todos'}</button></div></div></div>`;
    const dls = Object.keys(Logic.DOMAINS).map(k => `<datalist id='dl-${k}'>${Object.keys(states).filter(e => Logic.DOMAINS[k].includes(Logic.domainOf(e))).sort().map(e => `<option value='${esc(e)}'>`).join('')}</datalist>`).join('');
    const rows = show.map(r => {
      const s = conn && r.entity ? states[r.entity] : null;
      const pill = r.problem ? `<span class='pill bad'>${esc(Logic.PROBLEM_TXT[r.problem])}</span>` : `<span class='pill okp'>${s ? esc(s.state === 'on' ? 'Ligado' : s.state === 'off' ? 'Desligado' : s.state) : 'Vinculado'}</span>`;
      const sug = conn && r.problem ? Logic.matchEntities(r, states, { onlyWorking: true, exclude: r.entity }) : [];
      const sugH = sug.length ? `<div class='ctl' style='flex-wrap:wrap'><span class='note' style='padding:0'>Parecidas que estão funcionando:</span>${sug.map(m => `<button class='btn small' data-a='hause' data-ref='${r.ref}' data-ent='${esc(m.entity)}'>Usar ${esc(m.name)}</button>`).join('')}</div>` : '';
      const can = conn && r.entity && r.problem !== 'missing';
      return `<div class='item' data-health='${r.ref}'><div class='row'><div class='info'><b>${esc(r.name)}</b><span>${esc(r.group)}${r.entity ? ' · ' + esc(r.entity) : ''}</span></div>${pill}</div>
        <div class='row' style='align-items:flex-end'><label class='fld' style='flex:1 1 220px'>Trocar a entidade<input list='dl-${r.k}' data-a='hamap' data-ref='${r.ref}' value='${esc(r.entity)}' placeholder='${(Logic.DOMAINS[r.k] || ['entidade'])[0]}.exemplo' style='width:100%'></label>
        <div class='ctl'>${r.k === 'toggle' ? `<button class='btn small' data-a='hatest' data-ref='${r.ref}' ${can ? '' : 'disabled'}>Testar</button>` : ''}<button class='btn small' data-a='hareload' data-ref='${r.ref}' ${can ? '' : 'disabled'}>Recarregar integração</button></div></div>${sugH}</div>`;
    }).join('');
    const tips = `<div class='item'><div class='row' style='flex-direction:column;align-items:stretch;gap:6px'><b>Se o interruptor continuar sem responder</b>
      <span class='note' style='padding:0'>1. Toque em Recarregar integração e depois em Testar.</span>
      <span class='note' style='padding:0'>2. Abra o app Smart Life (ou eWeLink) e veja se ele aparece offline. Se aparecer, desligue o disjuntor dele por 10 segundos e ligue de novo.</span>
      <span class='note' style='padding:0'>3. Se precisou parear de novo no app, ele volta no Home Assistant com outro nome: escolha a entidade nova em Trocar a entidade (ou toque numa das sugestões).</span>
      <span class='note' style='padding:0'>4. Paralelos virtuais (dois interruptores para a mesma luz) são ligados no app Smart Life. Aqui vincule a luz ao interruptor principal; se o principal se perder, refaça o paralelo no app e teste de novo.</span></div></div>`;
    return head + dls + (rows || `<p class='note'>Nenhum dispositivo com problema agora.</p>`) + tips;
  }

  function start() {
    finishLogin().then(() => {
      if (!enabled()) return;
      call = false; updateBanner();
      connect();
    });
  }

  window.Bridge = { start, afterRefresh, soon, camSrc, html, healthHtml, problems, entityOf: ref => cfg.map[ref] || '', viewAct, viewInput, enabled, status: () => status, _state: () => ({ cfg, states }) };
})();
