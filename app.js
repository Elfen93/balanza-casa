{
const SB_URL = 'https://qabslndjlvugctofxowd.supabase.co';
const SB_KEY = 'sb_publishable_Iq-mw9tVO_sb05uUx0dwIA_RJALyICN';
const root = document.getElementById('root');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
};
const LEVELS = ['Aprendiz del estropajo', 'Domador de la colada', 'Ninja del tupper', 'Guardián de la nevera', 'Leyenda doméstica'];
const CHEERS = ['¡Peso al platillo!', '¡Bien hecho!', 'La casa te lo agradece', '¡Eso suma!', 'Punto para el equipo'];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ---- estado ----
let KEY = null, S = null, me = store.get('balanza-yo'), screen = 'loading';
let together = false, rollText = '', loadErr = '', lastSync = 0, channel = null, installEvt = null;
let hideInstall = store.get('balanza-noinstall') === '1';

const params = new URLSearchParams(location.search);
const urlKey = (params.get('casa') || '').trim();
if (/^[a-f0-9]{36}$/.test(urlKey)) { KEY = urlKey; store.set('balanza-casa', KEY); }
else KEY = store.get('balanza-casa');

const inviteLink = () => location.origin + location.pathname + '?casa=' + KEY;
const N = w => w === 'xy' ? esc(S.h.x) + ' y ' + esc(S.h.y) : esc(S.h[w]);
const col = w => w === 'x' ? 'var(--x)' : 'var(--y)';

// ---- servidor ----
async function rpc(fn, args) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: {apikey: SB_KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args)
  });
  const t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message; } catch (e) {} throw new Error(m || ('Error ' + r.status)); }
  return t ? JSON.parse(t) : null;
}
async function load() {
  try {
    S = await rpc('get_state', {p_key: KEY});
    lastSync = Date.now(); loadErr = '';
    if (screen === 'loading' || screen === 'welcome') screen = 'main';
  } catch (e) {
    if (/hogar_no_encontrado/.test(e.message)) { KEY = null; store.set('balanza-casa', null); screen = 'welcome'; loadErr = 'Ese enlace no corresponde a ninguna casa.'; }
    else if (!S) { screen = 'offline'; }
    else toast('Sin conexión: no he podido actualizar');
  }
  render();
}
async function hashKey(k) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('balanza:' + k));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function connectLive() {
  if (!window.supabase || channel || !KEY) return;
  try {
    const client = window.supabase.createClient(SB_URL, SB_KEY, {auth: {persistSession: false}});
    channel = client.channel('casa-' + await hashKey(KEY), {config: {broadcast: {self: false}}});
    channel.on('broadcast', {event: 'cambio'}, () => load()).subscribe();
  } catch (e) { channel = null; }
}
function ping() { try { channel && channel.send({type: 'broadcast', event: 'cambio', payload: {}}); } catch (e) {} }
async function mutate(fn, args, okMsg) {
  try { await rpc(fn, args); ping(); if (okMsg) toast(okMsg); }
  catch (e) { toast('No se ha guardado. ¿Hay conexión?'); }
  await load();
}

// ---- cálculos ----
function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); }
function dayKey(t) { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
function stats() {
  const ws = weekStart(Date.now()), r = {x: {m: 0, c: 0, all: 0}, y: {m: 0, c: 0, all: 0}};
  for (const e of S.log) for (const w of (e.who === 'xy' ? ['x', 'y'] : [e.who])) {
    r[w].all += e.m;
    if (e.t >= ws) { r[w].m += e.m; if (e.k === 'c') r[w].c += e.m; }
  }
  for (const w of ['x', 'y']) {
    const days = new Set(S.log.filter(e => e.who === w || e.who === 'xy').map(e => dayKey(e.t)));
    let s = 0; const d = new Date(); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (days.has(dayKey(d))) { s++; d.setDate(d.getDate() - 1); }
    r[w].streak = s; r[w].lvl = Math.min(LEVELS.length - 1, Math.floor(r[w].all / 600));
  }
  const T = r.x.m + r.y.m; r.T = T; r.sx = T ? r.x.m / T : null;
  r.dx = T ? r.x.m - T * S.h.target / 100 : 0;
  return r;
}
const fmt = m => m >= 60 ? (m / 60).toFixed(m % 60 ? 1 : 0).replace('.', ',') + ' h' : m + ' min';

// ---- dibujo de la balanza ----
function scale(mx, my, diff, nx, ny) {
  const a = -Math.max(-16, Math.min(16, diff * 0.5)), rad = a * Math.PI / 180;
  const ends = {x: [200 - 140 * Math.cos(rad), 70 - 140 * Math.sin(rad)], y: [200 + 140 * Math.cos(rad), 70 + 140 * Math.sin(rad)]};
  const mins = {x: mx, y: my}, names = {x: nx, y: ny};
  const pan = w => {
    const [ex, ey] = ends[w], by = ey + 70, n = Math.min(7, Math.ceil(mins[w] / 40));
    let blocks = '';
    for (let i = 0; i < n; i++) {
      const bx = ex - 36 + (i % 4) * 20 + (i > 3 ? 10 : 0), byy = by - 14 - (i > 3 ? 16 : 0);
      blocks += `<rect x="${bx.toFixed(1)}" y="${byy.toFixed(1)}" width="16" height="14" rx="3" fill="${col(w)}" stroke="var(--line)" stroke-width="2"/>`;
    }
    return `<path d="M${ex} ${ey} L${ex - 44} ${by} M${ex} ${ey} L${ex + 44} ${by}" stroke="var(--line)" stroke-width="2" fill="none"/>${blocks}<path d="M${ex - 54} ${by} Q${ex} ${by + 44} ${ex + 54} ${by} Z" fill="var(--card)" stroke="var(--line)" stroke-width="3"/>${names[w] ? `<text x="${ex}" y="${by + 22}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="16" fill="${col(w)}">${esc(names[w]).slice(0, 10)}</text>` : ''}`;
  };
  return `<svg viewBox="0 0 400 270" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Balanza del reparto de esta semana">
  <ellipse cx="200" cy="252" rx="90" ry="10" fill="var(--line)" opacity=".18"/>
  <path d="M200 74 L168 248 L232 248 Z" fill="var(--card)" stroke="var(--line)" stroke-width="3" stroke-linejoin="round"/>
  <rect x="150" y="240" width="100" height="14" rx="7" fill="var(--ink)"/>
  <g id="beam"><line x1="${ends.x[0]}" y1="${ends.x[1]}" x2="${ends.y[0]}" y2="${ends.y[1]}" stroke="var(--ink)" stroke-width="8" stroke-linecap="round"/></g>
  ${pan('x')}${pan('y')}
  <circle cx="200" cy="70" r="11" fill="var(--bg)" stroke="var(--line)" stroke-width="3"/></svg>`;
}
function verdict(r) {
  if (!r.T) return 'La balanza está vacía. Apuntad la primera tarea y empieza el juego.';
  const d = Math.round(r.dx);
  if (Math.abs(d) < 15) return 'Equilibrio casi perfecto. Así da gusto.';
  const behind = d < 0 ? 'x' : 'y', n = Math.abs(d);
  const t = n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + n % 60 + ' min' : '') : n + ' min';
  return `${N(behind)} va ${t} por detrás de su parte esta semana.`;
}

// ---- pantallas ----
function viewWelcome() {
  return `<div class="welcome"><div class="box">
    <h1>La balanza de casa</h1>
    <div class="fig">${scale(80, 40, 0, '', '')}</div>
    <p>Apuntad lo que hacéis en casa, incluida la carga mental, y mirad hacia dónde se inclina la balanza.</p>
    ${loadErr ? `<p class="err">${esc(loadErr)}</p>` : ''}
    <form class="card" id="create">
      <h2 style="margin:0">Crear nuestra casa</h2>
      <div class="row2"><label>Tu nombre<input id="cx" required maxlength="16" autocomplete="given-name"></label><label>Tu pareja<input id="cy" required maxlength="16"></label></div>
      <button class="btn">Crear casa</button>
    </form>
    <form class="card" id="join">
      <h2 style="margin:0">Ya tengo un enlace</h2>
      <label>Pega aquí el enlace o el código<input id="jk" required autocomplete="off" autocapitalize="off"></label>
      <button class="btn ghost">Entrar</button>
    </form>
  </div></div>`;
}
function viewInvite() {
  return `<div class="welcome"><div class="box">
    <h1>¡Casa creada!</h1>
    <p>Mándale este enlace a ${esc(S.h.y)}. Con él entra directamente a vuestra casa, sin cuentas ni contraseñas.</p>
    <div class="card">
      <div class="linkbox">${esc(inviteLink())}</div>
      <div class="row2"><button class="btn" data-act="share">Compartir</button><button class="btn ghost" data-act="copy">Copiar</button></div>
      <p class="note" style="margin:0">Quien tenga el enlace puede ver y apuntar tareas: compártelo solo con tu pareja.</p>
    </div>
    <button class="btn" style="margin-top:16px;width:100%" data-act="go">Empezar</button>
  </div></div>`;
}
function viewOffline() {
  return `<div class="welcome"><div class="box"><h1>Sin conexión</h1><p>No he podido cargar vuestra casa. Comprueba la conexión y vuelve a intentarlo.</p><button class="btn" data-act="retry">Reintentar</button></div></div>`;
}
function installBar() {
  if (standalone() || hideInstall) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const txt = installEvt ? 'Instálala en tu móvil para tenerla a mano' : ios ? 'Para instalarla: botón Compartir → «Añadir a pantalla de inicio»' : 'Para instalarla: menú del navegador → «Instalar app» o «Añadir a pantalla de inicio»';
  return `<div class="install"><span>${txt}</span><span>${installEvt ? '<button class="btn ghost" data-act="install">Instalar</button>' : ''}<button class="x" data-act="noinstall">Ocultar</button></span></div>`;
}
function viewMain() {
  const r = stats(), px = r.sx === null ? null : Math.round(r.sx * 100), T = S.h.target;
  const ws = new Date(weekStart(Date.now()));
  const cm = r.x.c + r.y.c, cx = cm ? Math.round(r.x.c / cm * 100) : null;
  const brain = cm ? (r.x.c >= r.y.c ? 'x' : 'y') : null;
  const recent = S.log.slice(-15).reverse();
  return `${installBar()}
  <section class="band hero"><div class="wrap">
    <div class="top"><div><h1>La balanza de casa</h1><div class="sub">Semana del ${ws.getDate()}/${ws.getMonth() + 1} · objetivo ${esc(S.h.x)} ${T}% · ${esc(S.h.y)} ${100 - T}%</div></div>
    <button class="me" data-act="who">${me ? `<i style="background:${col(me)}"></i>Soy ${esc(S.h[me])}` : 'Elige quién eres'}</button></div>
    <div class="stage"><div class="fig">${scale(r.x.m, r.y.m, r.sx === null ? 0 : r.sx * 100 - T, S.h.x, S.h.y)}</div>
    <div class="verdict">
      <div class="split"><span class="big" style="color:var(--x)">${px === null ? '–' : px + '%'}</span><span class="big">/</span><span class="big" style="color:var(--y)">${px === null ? '–' : 100 - px + '%'}</span></div>
      <div class="bar" aria-label="Reparto real frente al objetivo"><span style="width:${px ?? 0}%;background:var(--x)"></span><span style="flex:1;background:${px === null ? 'transparent' : 'var(--y)'}"></span><i class="mark" style="left:calc(${T}% - 1px)"></i></div>
      <div class="target">La rayita negra marca el objetivo</div>
      <p class="msg">${verdict(r)}</p>
      <button class="btn" data-act="roll">Ruleta: ¿a quién le toca?</button>
      <div class="roll" id="rollOut" aria-live="polite">${rollText}</div>
      <div class="sync">Actualizado ${new Date(lastSync).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})}</div>
    </div></div>
  </div></section>
  <section class="band"><div class="wrap">
    <div class="bar-row"><h2 style="margin:0">Apunta lo que acabas de hacer</h2>
    <label class="toggle"><input type="checkbox" id="tog" ${together ? 'checked' : ''}> Lo hemos hecho juntos</label></div>
    <div class="grid">${S.tasks.map(t => `<button class="task" data-t="${esc(t.id)}"><span class="min">${t.m} min</span><b>${esc(t.n)}</b><span class="tag ${t.k === 'c' ? 'c' : ''}">${t.k === 'c' ? 'Carga mental' : 'Hacer'}</span>${t.j ? ' <span class="tag">Juntos</span>' : ''}</button>`).join('')}</div>
  </div></section>
  <section class="band" style="padding-top:0"><div class="wrap">
    <h2>Esta semana</h2>
    <div class="people">${['x', 'y'].map(w => {
      const b = [];
      if (r[w].streak >= 3) b.push(`Racha de ${r[w].streak} días`);
      if (brain === w) b.push('Cerebro de la casa');
      if (r.T && Math.abs(Math.round(r.dx)) < 15) b.push('Equilibrista');
      if (r[w].m >= 600) b.push('Más de 10 h');
      return `<div class="pc"><h3><i style="background:${col(w)}"></i>${esc(S.h[w])}</h3><div class="lvl">Nivel ${r[w].lvl + 1} · ${LEVELS[r[w].lvl]}</div>
      <div class="stats"><div><strong>${fmt(r[w].m)}</strong><small>en casa</small></div><div><strong>${fmt(r[w].c)}</strong><small>carga mental</small></div><div><strong>${r[w].streak}</strong><small>días seguidos</small></div></div>
      ${b.length ? `<div class="badges">${b.map(x => `<span>${x}</span>`).join('')}</div>` : ''}</div>`;
    }).join('')}</div>
    <div class="mental" style="margin-top:14px"><h3 style="font-size:20px">Quién lleva la carga mental</h3>
      ${cm ? `<div class="bar"><span style="width:${cx}%;background:var(--x)"></span><span style="flex:1;background:var(--y)"></span></div><p style="margin:6px 0 0;font-weight:700">${esc(S.h.x)} ${cx}% · ${esc(S.h.y)} ${100 - cx}%</p>` : '<p class="note" style="margin:6px 0 0">Todavía nada. Acordarse de las cosas también cuenta: apuntadlo.</p>'}
    </div>
  </div></section>
  <section class="band" style="padding-top:0"><div class="wrap">
    <h2>Lo último</h2>
    ${recent.length ? `<ul class="hist">${recent.map(e => `<li><span class="who" style="background:${e.who === 'xy' ? 'linear-gradient(90deg,var(--x) 50%,var(--y) 50%)' : col(e.who)}"></span><span class="what"><b>${N(e.who)}</b> · ${esc(e.n)} · ${e.m} min</span><time>${new Date(e.t).toLocaleDateString('es', {weekday: 'short'})} ${new Date(e.t).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})}</time><button class="x" data-del="${esc(e.id)}">Deshacer</button></li>`).join('')}</ul>` : '<p class="note">Aún no hay nada apuntado.</p>'}
  </div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><details id="set"><summary>Ajustes</summary>
    <form class="form" id="names"><label>Nombre (azul)<input id="nx" value="${esc(S.h.x)}" maxlength="16" required></label><label>Nombre (tomate)<input id="ny" value="${esc(S.h.y)}" maxlength="16" required></label><button class="btn ghost">Guardar nombres</button></form>
    <label>Objetivo de reparto: <span id="tv">${esc(S.h.x)} ${T}% · ${esc(S.h.y)} ${100 - T}%</span><input type="range" id="tg" min="20" max="80" step="5" value="${T}"></label>
    <h3 style="font-size:20px;margin-top:18px">Tareas</h3>
    <ul class="tl">${S.tasks.map(t => `<li><span>${esc(t.n)} · ${t.m} min · ${t.k === 'c' ? 'carga mental' : 'hacer'}${t.j ? ' · juntos' : ''}</span><button class="x" data-rm="${esc(t.id)}">Quitar</button></li>`).join('')}</ul>
    <form class="form" id="add"><label>Nueva tarea<input id="an" required maxlength="40" placeholder="Regar las plantas"></label><label>Minutos<input id="am" type="number" min="1" max="300" value="15" required></label><label>Tipo<select id="ak"><option value="h">Hacer</option><option value="c">Carga mental</option></select></label><label class="toggle" style="align-self:end"><input type="checkbox" id="aj"> Juntos</label><button class="btn">Añadir</button></form>
    <p class="note">Los minutos son una estimación media: cambiadlos si no os cuadran. Todo se guarda para los dos.</p>
    <h3 style="font-size:20px;margin-top:18px">Invitar a tu pareja</h3>
    <div class="linkbox">${esc(inviteLink())}</div>
    <div class="row2" style="margin:10px 0 14px"><button class="btn" data-act="share">Compartir</button><button class="btn ghost" data-act="copy">Copiar</button></div>
    <p class="note">Quien tenga el enlace puede ver y apuntar tareas. <button class="x" data-act="leave">Salir de esta casa en este móvil</button></p>
  </details></div></section>
  ${me ? '' : `<div class="modal"><div><h2>¿Quién eres?</h2><p class="note">Se recuerda en este móvil. Puedes cambiarlo arriba.</p><div class="row2" style="margin-top:18px"><button class="btn" style="background:var(--x)" data-me="x">${esc(S.h.x)}</button><button class="btn" style="background:var(--y)" data-me="y">${esc(S.h.y)}</button></div></div></div>`}`;
}
function render() {
  const open = document.getElementById('set')?.open;
  root.innerHTML = screen === 'welcome' ? viewWelcome() : screen === 'invite' ? viewInvite() : screen === 'offline' ? viewOffline() : screen === 'main' && S ? viewMain() : root.innerHTML;
  if (open) { const d = document.getElementById('set'); if (d) d.open = true; }
}

// ---- efectos ----
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
function confetti() {
  if (reduced()) return;
  const cs = getComputedStyle(document.documentElement), c = [cs.getPropertyValue('--x'), cs.getPropertyValue('--y'), '#ffd84d'];
  for (let i = 0; i < 24; i++) { const s = document.createElement('span'); s.className = 'conf'; s.style.left = Math.random() * 100 + 'vw'; s.style.background = c[i % 3]; s.style.animationDelay = Math.random() * .3 + 's'; document.body.appendChild(s); setTimeout(() => s.remove(), 1600); }
  if (navigator.vibrate) navigator.vibrate(30);
}
async function share() {
  const url = inviteLink();
  if (navigator.share) { try { await navigator.share({title: 'La balanza de casa', text: 'Nuestra casa en La balanza de casa:', url}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy();
}
async function copy() { try { await navigator.clipboard.writeText(inviteLink()); toast('Enlace copiado'); } catch (e) { toast('Mantén pulsado el enlace para copiarlo'); } }

// ---- eventos ----
root.addEventListener('click', e => {
  const t = e.target.closest('[data-t],[data-del],[data-rm],[data-me],[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  if (t.dataset.me) { me = t.dataset.me; store.set('balanza-yo', me); render(); return; }
  if (act === 'who') { me = null; render(); return; }
  if (act === 'share') { share(); return; }
  if (act === 'copy') { copy(); return; }
  if (act === 'go') { screen = 'main'; render(); return; }
  if (act === 'retry') { screen = 'loading'; load(); return; }
  if (act === 'noinstall') { hideInstall = true; store.set('balanza-noinstall', '1'); render(); return; }
  if (act === 'install' && installEvt) { installEvt.prompt(); installEvt = null; render(); return; }
  if (act === 'leave') { KEY = null; S = null; store.set('balanza-casa', null); history.replaceState(null, '', location.pathname); screen = 'welcome'; render(); return; }
  if (act === 'roll') {
    const r = stats(); let p = S.h.target / 100; if (r.T) p = Math.max(.1, Math.min(.9, p - (r.sx - p)));
    const pick = Math.random() < p ? 'x' : 'y', out = document.getElementById('rollOut');
    if (reduced()) { rollText = `Le toca a ${N(pick)}`; out.innerHTML = rollText; return; }
    let i = 0; const iv = setInterval(() => { out.textContent = S.h[i++ % 2 ? 'y' : 'x']; if (i > 12) { clearInterval(iv); rollText = `Le toca a ${N(pick)}`; out.innerHTML = rollText; } }, 90);
    return;
  }
  if (t.dataset.t) {
    if (!me) { render(); return; }
    const k = S.tasks.find(x => x.id === t.dataset.t); if (!k) return;
    const who = (together || k.j) ? 'xy' : me;
    S.log.push({id: 'tmp', t: Date.now(), who, n: k.n, m: k.m, k: k.k});
    together = false; confetti(); render();
    mutate('add_log', {p_key: KEY, p_task: k.id, p_who: who}, CHEERS[Math.floor(Math.random() * CHEERS.length)] + ' +' + k.m + ' min');
    return;
  }
  if (t.dataset.del && t.dataset.del !== 'tmp') { S.log = S.log.filter(x => x.id !== t.dataset.del); render(); mutate('delete_log', {p_key: KEY, p_id: t.dataset.del}, 'Deshecho'); return; }
  if (t.dataset.rm) { S.tasks = S.tasks.filter(x => x.id !== t.dataset.rm); render(); mutate('remove_task', {p_key: KEY, p_id: t.dataset.rm}); return; }
});
root.addEventListener('change', e => {
  if (e.target.id === 'tog') together = e.target.checked;
  if (e.target.id === 'tg') { S.h.target = +e.target.value; render(); mutate('update_settings', {p_key: KEY, p_x: S.h.x, p_y: S.h.y, p_target: S.h.target}, 'Objetivo guardado'); }
});
root.addEventListener('input', e => { if (e.target.id === 'tg') document.getElementById('tv').textContent = `${S.h.x} ${e.target.value}% · ${S.h.y} ${100 - e.target.value}%`; });
root.addEventListener('submit', async e => {
  e.preventDefault();
  const id = e.target.id, v = x => document.getElementById(x).value.trim();
  if (id === 'create') {
    const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Creando…';
    try {
      KEY = await rpc('create_household', {p_x: v('cx'), p_y: v('cy')});
      store.set('balanza-casa', KEY); me = 'x'; store.set('balanza-yo', 'x');
      history.replaceState(null, '', '?casa=' + KEY);
      S = await rpc('get_state', {p_key: KEY}); lastSync = Date.now(); screen = 'invite'; render(); connectLive();
    } catch (er) { b.disabled = false; b.textContent = 'Crear casa'; toast('No se ha podido crear. ¿Hay conexión?'); }
  }
  if (id === 'join') {
    const m = v('jk').match(/[a-f0-9]{36}/);
    if (!m) { toast('Ese enlace no parece válido'); return; }
    KEY = m[0]; store.set('balanza-casa', KEY); me = null; store.set('balanza-yo', null);
    history.replaceState(null, '', '?casa=' + KEY); screen = 'loading'; await load(); connectLive();
  }
  if (id === 'names') { S.h.x = v('nx') || S.h.x; S.h.y = v('ny') || S.h.y; render(); mutate('update_settings', {p_key: KEY, p_x: S.h.x, p_y: S.h.y, p_target: S.h.target}, 'Nombres guardados'); }
  if (id === 'add') {
    const n = v('an'), m = Math.max(1, Math.min(300, +v('am') || 15)), k = v('ak'), j = document.getElementById('aj').checked;
    if (n) mutate('add_task', {p_key: KEY, p_n: n, p_m: m, p_k: k, p_j: j}, 'Tarea añadida');
  }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (screen === 'main') render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && KEY && screen === 'main') load(); });
setInterval(() => { if (document.visibilityState === 'visible' && KEY && screen === 'main' && Date.now() - lastSync > 30000) load(); }, 10000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// ---- arranque ----
if (KEY) {
  if (location.search.indexOf(KEY) === -1) history.replaceState(null, '', '?casa=' + KEY);
  load().then(connectLive);
} else { screen = 'welcome'; render(); }
}
