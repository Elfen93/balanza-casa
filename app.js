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
    lastSync = Date.now(); loadErr = ''; setTimeout(claimLastWeek, 0);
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
// ---- programadas ----
const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DOWL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const EPOCH = new Date(2026, 0, 5); // un lunes
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dow = d => (d.getDay() + 6) % 7;
const dayOnly = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const daysBetween = (a, b) => Math.round((dayOnly(b) - dayOnly(a)) / 864e5);
const schedLogs = s => S.log.filter(e => e.s === s.id);
const doneOn = (s, d) => S.log.find(e => e.s === s.id && e.d === ymd(d));
function nextDue(s) { // solo modo 'cada'
  const ls = schedLogs(s); const last = ls.length ? ls[ls.length - 1] : null;
  return last ? addDays(new Date(last.d + 'T00:00:00'), s.every) : dayOnly(new Date(s.c));
}
function ownerOn(s, d) {
  if (s.owner !== 'alt') return s.owner;
  if (s.mode === 'cada') { const ls = schedLogs(s); const last = ls.length ? ls[ls.length - 1].who : 'y'; return last === 'x' ? 'y' : 'x'; }
  const ds = [...s.days].sort(), n = daysBetween(EPOCH, d), wk = Math.floor(n / 7), r = ((n % 7) + 7) % 7;
  const idx = wk * ds.length + ds.filter(x => x < r).length;
  return idx % 2 ? 'y' : 'x';
}
function agendaFor(d) {
  const today = dayOnly(new Date()), isToday = ymd(d) === ymd(today), out = [];
  for (const s of S.sched || []) {
    if (s.mode === 'dias' && s.days.includes(dow(d))) out.push({s, due: d});
    if (s.mode === 'cada') { const due = nextDue(s); if (isToday ? due <= d || doneOn(s, d) : ymd(due) === ymd(d)) out.push({s, due, late: isToday && due < d}); }
  }
  return out.sort((a, b) => a.s.time.localeCompare(b.s.time));
}
const whenTxt = s => s.mode === 'dias' ? (s.days.length === 7 ? 'Todos los días' : [...s.days].sort().map(x => DOW[x]).join(', ')) : (s.every === 1 ? 'Cada día' : `Cada ${s.every} días`);
const ownerTxt = o => o === 'alt' ? 'Por turnos' : o === 'xy' ? 'Juntos' : esc(S.h[o]);
const OSAKA_TEMPLATE = [
  {n: 'Basura normal (普通ごみ)', days: [0, 3], time: '13:30', owner: 'x', note: 'Sacarla antes de las 13:30'},
  {n: 'Papel y ropa (古紙・衣類)', days: [0], time: '12:30', owner: 'x', note: 'Sacarlo antes de las 12:30'},
  {n: 'Latas, botellas y PET (資源ごみ)', days: [1], time: '08:30', owner: 'y', note: 'Antes de las 8:30 (9:00 en algunos números)'},
  {n: 'Plástico (プラスチック資源)', days: [4], time: '08:30', owner: 'y', note: 'Antes de las 8:30 (9:00 en algunos números)'}
];
function icsFor(who) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//La balanza de casa//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:La balanza de casa'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', today = dayOnly(new Date());
  const t = s => s.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  let n = 0;
  for (let i = 0; i < 91; i++) {
    const d = addDays(today, i);
    for (const s of S.sched || []) {
      if (s.mode !== 'dias' || !s.days.includes(dow(d))) continue;
      const o = ownerOn(s, d); if (!(o === who || o === 'xy')) continue;
      const [hh, mm] = s.time.split(':').map(Number), dt = ymd(d).replace(/-/g, '') + 'T' + pad(hh) + pad(mm) + '00';
      const end = new Date(d); end.setHours(hh, mm + 15);
      const trig = hh < 11 ? `-PT${(hh + 3) * 60 + mm}M` : '-PT60M'; // mañana temprano: aviso a las 21:00 de la víspera; si no, 1 h antes
      lines.push('BEGIN:VEVENT', `UID:${s.id}-${ymd(d)}@balanza`, `DTSTAMP:${stamp}`, `DTSTART:${dt}`, `DTEND:${ymd(end).replace(/-/g, '')}T${pad(end.getHours())}${pad(end.getMinutes())}00`,
        `SUMMARY:${t(s.n)}`, `DESCRIPTION:${t((s.note ? s.note + ' · ' : '') + 'La balanza de casa')}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${t(s.n)}`, `TRIGGER:${trig}`, 'END:VALARM', 'END:VEVENT');
      n++;
    }
  }
  lines.push('END:VCALENDAR');
  return {text: lines.join('\r\n'), n};
}
function viewAgendaDay(label, d, items) {
  const isToday = ymd(d) === ymd(new Date());
  return `<div class="day"><h3>${label} <small>${DOWL[dow(d)]} ${d.getDate()}/${d.getMonth() + 1}</small></h3>${items.length ? `<ul class="ag">${items.map(({s, late}) => {
    const o = ownerOn(s, d), dn = isToday && doneOn(s, d);
    return `<li class="${dn ? 'done' : ''}"><span class="hr">${esc(s.time)}</span><span class="what"><b>${esc(s.n)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}${late ? '<small class="err">Con retraso</small>' : ''}<span class="chip" style="--c:${o === 'xy' ? 'var(--ink)' : col(o)}">${o === 'xy' ? 'Juntos' : 'Le toca a ' + esc(S.h[o])}</span></span>${isToday ? (dn ? `<button class="x" data-del="${esc(dn.id)}">Deshacer</button>` : `<button class="btn small" data-done="${esc(s.id)}">Hecho</button>`) : ''}</li>`;
  }).join('')}</ul>` : `<p class="note">${isToday ? 'Nada programado. Día libre de basuras.' : 'Nada programado.'}</p>`}</div>`;
}
function viewAgenda() {
  const today = dayOnly(new Date()), tom = addDays(today, 1);
  const hasSched = (S.sched || []).length;
  return `<section class="band agenda"><div class="wrap">
    <h2>Toca hoy</h2>
    ${hasSched ? `<div class="days">${viewAgendaDay('Hoy', today, agendaFor(today))}${viewAgendaDay('Mañana', tom, agendaFor(tom))}</div>`
      : `<div class="pc"><p style="margin:0 0 12px"><b>Aún no hay tareas programadas.</b> Empieza con los días de basura de Ichioka 3-chome y la app se acordará por vosotros.</p><button class="btn" data-act="tpl">Añadir días de basura de Ichioka 3</button></div>`}
  </div></section>`;
}
const seg = (name, opts, sel) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === sel ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const pick = name => document.querySelector(`input[name="${name}"]:checked`)?.value;
const daysTxt = s => s.mode === 'dias' ? (s.days.length === 7 ? 'todos los días' : [...s.days].sort().map(x => DOWL[x]).join(', ').replace(/, ([^,]*)$/, ' y $1')) : (s.every === 1 ? 'cada día' : `cada ${s.every} días`);
function viewSettings() {
  const T = S.h.target, hasGarbage = (S.sched || []).some(s => /ごみ|資源/.test(s.n));
  return `<section class="band hero sethead"><div class="wrap">
    <button class="me" data-act="back">← Volver</button>
    <h1 style="margin-top:14px">Ajustes</h1>
    <p class="sub">Todo lo que cambiéis aquí se guarda para los dos.</p>
  </div></section>
  <section class="band"><div class="wrap setlist">

    <div class="scard"><h2>Quiénes sois</h2>
      <p class="help">Cada persona tiene su color en la balanza.</p>
      <form id="names" class="stack-form">
        <label><span><i class="dot" style="background:var(--x)"></i>Persona azul</span><input id="nx" value="${esc(S.h.x)}" maxlength="16" required></label>
        <label><span><i class="dot" style="background:var(--y)"></i>Persona roja</span><input id="ny" value="${esc(S.h.y)}" maxlength="16" required></label>
        <button class="btn">Guardar nombres</button>
      </form></div>

    <div class="scard"><h2>¿Cuánto le toca a cada uno?</h2>
      <p class="help">El reparto del <b>tiempo de casa</b> que os parece justo, teniendo en cuenta cuánto trabaja fuera cada uno. En la balanza, la rayita negra marca este objetivo.</p>
      <p class="tvbig" id="tv"><span style="color:var(--x)">${esc(S.h.x)} ${T}%</span> · <span style="color:var(--y)">${esc(S.h.y)} ${100 - T}%</span></p>
      <input type="range" id="tg" min="20" max="80" step="5" value="${T}" aria-label="Porcentaje de ${esc(S.h.x)}">
      <div class="presets">${[50, 60, 70].map(v => `<button class="btn ghost ${v === T ? 'on' : ''}" data-target="${v}">${v} / ${100 - v}</button>`).join('')}</div></div>

    <div class="scard"><h2>La mascota</h2>
      <p class="help">Vive en «La casa hoy». Se pone contenta si la casa va al día y triste si se pasa la hora de la basura, hay una tarea maldita muy vieja o la balanza se descompensa.</p>
      <form id="pet" class="stack-form"><label><span>Nombre de la mascota</span><input id="pn" value="${esc(S.h.pet || 'Mochi')}" maxlength="16" required></label><button class="btn">Guardar nombre</button></form></div>

    <div class="scard"><h2>Botones de tareas</h2>
      <p class="help">Son los botones de la pantalla principal. Se pulsan al terminar algo y suman minutos a quien lo hizo.</p>
      <ul class="rows">${S.tasks.map(t => `<li><span><b>${esc(t.n)}</b><small>${t.m} min · ${t.k === 'c' ? 'Pensar' : 'Hacer'}${t.j ? ' · juntos' : ''}</small></span><button class="x" data-rm="${esc(t.id)}">Quitar</button></li>`).join('')}</ul>
      <form id="add" class="stack-form addbox"><h3>Añadir un botón</h3>
        <label><span>Nombre de la tarea</span><input id="an" required maxlength="40" placeholder="Por ejemplo: regar las plantas"></label>
        <label><span>¿Cuánto se suele tardar?</span><select id="am">${[5, 10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${m === 15 ? 'selected' : ''}>${fmt(m)}</option>`).join('')}</select></label>
        <div><span class="lab">¿Qué tipo de tarea es?</span>${seg('ak', [['h', 'Hacer <small>limpiar, cocinar…</small>'], ['c', 'Pensar <small>recordar, planificar, gestionar</small>']], 'h')}</div>
        <label class="check"><input type="checkbox" id="aj"> Normalmente la hacemos juntos</label>
        <button class="btn">Añadir botón</button>
      </form></div>

    <div class="scard"><h2>Tareas con día fijo</h2>
      <p class="help">Lo que toca en días concretos, como la basura. Aparecen arriba en «Toca hoy» con el nombre de quien le toca.</p>
      ${hasGarbage ? '' : '<button class="btn" data-act="tpl" style="margin-bottom:14px">Añadir los días de basura de Ichioka 3</button>'}
      <ul class="rows">${(S.sched || []).map(s => `<li class="srow"><span><b>${esc(s.n)}</b><small>${daysTxt(s)}, antes de las ${esc(s.time)}</small></span>
        <label class="own"><span>Le toca a</span><select data-own="${esc(s.id)}">${['x', 'y', 'alt', 'xy'].map(o => `<option value="${o}" ${s.owner === o ? 'selected' : ''}>${ownerTxt(o)}</option>`).join('')}</select></label>
        <button class="x" data-rms="${esc(s.id)}">Quitar</button></li>`).join('') || '<li><span class="help">Todavía ninguna.</span></li>'}</ul>
      <form id="addS" class="stack-form addbox"><h3>Añadir una tarea con día fijo</h3>
        <label><span>1. ¿Qué hay que hacer?</span><input id="sn" required maxlength="40" placeholder="Por ejemplo: limpiar el baño"></label>
        <div><span class="lab">2. ¿Cada cuánto?</span>${seg('sm', [['dias', 'Unos días de la semana'], ['cada', 'Cada cierto número de días']], 'dias')}</div>
        <div id="sdays" class="daypick">${DOW.map((d, i) => `<label><input type="checkbox" value="${i}"><span>${d}</span></label>`).join('')}</div>
        <label id="severyL" hidden><span>¿Cada cuántos días?</span><input id="se" type="number" min="1" max="90" value="7" inputmode="numeric"></label>
        <label><span>3. ¿Antes de qué hora?</span><input id="st" type="time" value="09:00" required></label>
        <div><span class="lab">4. ¿A quién le toca?</span>${seg('so', [['alt', 'Por turnos'], ['x', esc(S.h.x)], ['y', esc(S.h.y)], ['xy', 'Juntos']], 'alt')}</div>
        <details class="more"><summary>Más opciones</summary>
          <label><span>Minutos que cuenta en la balanza</span><input id="smin" type="number" min="1" max="300" value="10" inputmode="numeric"></label>
          <div><span class="lab">Tipo</span>${seg('sk', [['h', 'Hacer'], ['c', 'Pensar']], 'h')}</div>
          <label><span>Nota (opcional)</span><input id="snote" maxlength="80" placeholder="Por ejemplo: en bolsa transparente"></label>
        </details>
        <button class="btn">Guardar tarea</button>
      </form></div>

    <div class="scard"><h2>Avisos en el móvil</h2>
      <p class="help">Para que el móvil os avise de las tareas con día fijo, cada uno las añade a su calendario:</p>
      <ol class="steps"><li>Pulsa el botón con tu nombre.</li><li>Abre el archivo que se descarga y elige «Añadir todo».</li><li>Listo: te avisa la noche antes (21:00) de lo que toca por la mañana, y una hora antes de lo demás.</li></ol>
      <div class="row2"><button class="btn" style="background:var(--x)" data-ics="x">Soy ${esc(S.h.x)}</button><button class="btn" style="background:var(--y)" data-ics="y">Soy ${esc(S.h.y)}</button></div>
      <p class="help" style="margin-top:10px">Cubre los próximos 3 meses. Si cambiáis quién hace qué, volved a descargarlo.</p></div>

    <div class="scard"><h2>Invitar a tu pareja</h2>
      <p class="help">Con este enlace entra directamente en vuestra casa. Compártelo solo con tu pareja: quien lo tenga puede apuntar tareas.</p>
      <div class="linkbox">${esc(inviteLink())}</div>
      <div class="row2" style="margin-top:10px"><button class="btn" data-act="share">Compartir</button><button class="btn ghost" data-act="copy">Copiar</button></div></div>

    <div class="scard quiet"><h2>Este móvil</h2>
      <p class="help">Ahora estás usando la app como <b>${me ? esc(S.h[me]) : 'nadie'}</b>.</p>
      <div class="row2"><button class="btn ghost" data-act="who">Cambiar quién soy</button><button class="btn ghost danger" data-act="leave">Salir de esta casa</button></div>
      <p class="help" style="margin-top:10px">Salir no borra nada: podéis volver a entrar con el enlace.</p></div>
  </div></section>`;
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
    return `<path d="M${ex} ${ey} L${ex - 44} ${by} M${ex} ${ey} L${ex + 44} ${by}" stroke="var(--line)" stroke-width="2" fill="none"/>${blocks}<path d="M${ex - 54} ${by} Q${ex} ${by + 44} ${ex + 54} ${by} Z" fill="var(--card)" stroke="var(--line)" stroke-width="3"/>${names[w] ? `<text x="${ex}" y="${by + 50}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="${names[w].length > 7 ? 15 : 18}" fill="${col(w)}" stroke="var(--bg-page)" stroke-width="5" paint-order="stroke" stroke-linejoin="round">${esc(names[w].length > 12 ? names[w].slice(0, 11) + '…' : names[w])}</text>` : ''}`;
  };
  return `<svg viewBox="0 0 400 270" style="overflow:visible" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Balanza del reparto de esta semana">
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

// ---- juegos: tarea maldita, cartas de favor, mascota ----
const DAY = 864e5;
function cursed() {
  const now = Date.now(), houseAge = S.h.c ? Math.floor((now - S.h.c) / DAY) : 0;
  let best = null;
  for (const t of S.tasks) {
    if (t.m < 15) continue;
    let last = null; for (let i = S.log.length - 1; i >= 0; i--) if (S.log[i].n === t.n && !S.log[i].s) { last = S.log[i]; break; }
    const never = !last, age = never ? houseAge : Math.floor((now - last.t) / DAY);
    if (age < 4) continue;
    if (!best || age > best.age || (age === best.age && t.m > best.t.m)) best = {t, age, never};
  }
  return best;
}
function viewCursed(c) {
  if (!c) return `<div class="game cursed calm"><span class="glabel">La tarea maldita</span><p class="gbig">Ninguna</p><p class="help">Todas las tareas se han hecho en los últimos días. La maldición duerme.</p></div>`;
  return `<div class="game cursed"><span class="glabel">La tarea maldita</span>
    <p class="gbig">${esc(c.t.n)}</p>
    <p class="help">${c.never ? 'Nadie la ha hecho todavía.' : `Nadie la hace desde hace ${c.age} días.`} Quien rompa la maldición se lleva el <b>doble de minutos: ${c.t.m * 2} min</b>.</p>
    <button class="btn" data-t="${esc(c.t.id)}">¡La hago yo!</button></div>`;
}
function weekSums(ws) {
  const r = {x: 0, y: 0}, we = ws + 7 * DAY;
  for (const e of S.log) if (e.t >= ws && e.t < we) for (const w of (e.who === 'xy' ? ['x', 'y'] : [e.who])) r[w] += e.m;
  return r;
}
function earned(ws) {
  const s = weekSums(ws), T = s.x + s.y; if (T < 60) return [];
  const dx = s.x - T * S.h.target / 100;
  if (Math.abs(dx) < 15 && T >= 120) return [{o: 'x', n: 1, r: 'equilibrio'}, {o: 'y', n: 1, r: 'equilibrio'}];
  if (Math.abs(dx) >= 60) return [{o: dx > 0 ? 'x' : 'y', n: Math.min(3, Math.floor(Math.abs(dx) / 60)), r: 'ventaja'}];
  return [];
}
let claimed = false, pendingUse = null;
async function claimLastWeek() {
  if (claimed || !S) return; claimed = true;
  const ws = weekStart(Date.now()) - 7 * DAY, wk = ymd(new Date(ws)); let any = false;
  for (const e of earned(ws)) {
    if ((S.cards || []).some(c => c.w === wk && c.o === e.o)) continue;
    try { await rpc('claim_cards', {p_key: KEY, p_week: wk, p_owner: e.o, p_count: e.n, p_reason: e.r}); any = true; } catch (er) {}
  }
  if (any) { ping(); await load(); toast('¡Nuevas cartas de favor de la semana pasada!'); }
}
function cardHTML(c, mine) {
  const d = new Date(c.w + 'T00:00:00');
  return `<div class="fcard" style="--c:${col(c.o)}"><span class="fsuit">${c.r === 'equilibrio' ? 'Equilibrio' : 'Favor'}</span><b>${esc(c.kind)}</b><small>Semana del ${d.getDate()}/${d.getMonth() + 1}</small>
    ${mine ? (pendingUse === c.id ? `<button class="btn small" data-use="${esc(c.id)}">¿Seguro? Usar</button>` : `<button class="btn ghost small" data-use="${esc(c.id)}">Usar carta</button>`) : ''}</div>`;
}
function viewCards() {
  const cards = S.cards || [], live = cards.filter(c => !c.u), used = cards.filter(c => c.u).sort((a, b) => b.u - a.u).slice(0, 4);
  const now = earned(weekStart(Date.now()));
  const preview = now.length ? (now[0].r === 'equilibrio' ? 'Si la semana acabara ahora, ganaríais <b>una carta cada uno</b> por ir equilibrados.' : `Si la semana acabara ahora, <b>${esc(S.h[now[0].o])}</b> ganaría <b>${now[0].n} carta${now[0].n > 1 ? 's' : ''}</b>.`) : 'Si la semana acabara ahora, nadie ganaría cartas.';
  return `<section class="band" style="padding-top:0"><div class="wrap">
    <h2>Cartas de favor</h2>
    <p class="help">Quien hace más de su parte en una semana gana una carta por cada hora de más (máximo 3). Si la semana acaba equilibrada, ganáis una cada uno. Se reparten los lunes.</p>
    <p class="preview">${preview}</p>
    <div class="people">${['x', 'y'].map(w => { const mine = live.filter(c => c.o === w); return `<div class="pc"><h3><i style="background:${col(w)}"></i>${esc(S.h[w])}</h3>
      ${mine.length ? `<div class="fcards">${mine.map(c => cardHTML(c, me === w)).join('')}</div>` : '<p class="help" style="margin:6px 0 0">Sin cartas por ahora.</p>'}</div>`; }).join('')}</div>
    ${used.length ? `<ul class="usedlist">${used.map(c => `<li><b>${esc(S.h[c.o])}</b> usó «${esc(c.kind)}» · ${new Date(c.u).toLocaleDateString('es', {weekday: 'long', day: 'numeric'})}</li>`).join('')}</ul>` : ''}
  </div></section>`;
}
function mood() {
  const today = dayOnly(new Date()), now = new Date(), reasons = [];
  let score = 100;
  for (const {s, late} of agendaFor(today)) {
    if (doneOn(s, today)) continue;
    const [hh, mm] = s.time.split(':').map(Number), due = new Date(today); due.setHours(hh, mm);
    if (late || (s.mode === 'dias' && now > due)) { score -= 25; reasons.push(`Se ha pasado la hora de «${s.n}»`); }
  }
  const c = cursed(); if (c && c.age >= 7) { score -= 15; reasons.push(`Nadie hace «${c.t.n}» desde hace ${c.age} días`); }
  const r = stats(); if (r.T >= 60 && Math.abs(r.dx) > 120) { score -= 20; reasons.push('La balanza está muy descompensada'); }
  const lastT = S.log.length ? S.log[S.log.length - 1].t : 0;
  if (Date.now() - lastT > 2 * DAY) { score -= 15; reasons.push('Hace dos días que no apuntáis nada'); }
  if (S.log.filter(e => e.t >= today.getTime()).length >= 3) score += 10;
  score = Math.max(0, Math.min(100, score));
  const lvl = score >= 80 ? 'feliz' : score >= 55 ? 'tranquilo' : score >= 30 ? 'triste' : 'enfadado';
  return {score, lvl, reasons};
}
const MOOD_TXT = {feliz: 'Feliz', tranquilo: 'Tranquilo', triste: 'Triste', enfadado: 'Enfurruñado'};
const HAPPY = ['¡Qué gusto de casa!', 'Todo en orden. Ronroneo.', 'Me encanta vivir aquí.', 'Casa limpia, siesta larga.'];
function petSVG(lvl) {
  const eyes = {
    feliz: '<path d="M78 92 q8 -9 16 0 M126 92 q8 -9 16 0" stroke="var(--ink-fixed)" stroke-width="5" fill="none" stroke-linecap="round"/>',
    tranquilo: '<circle cx="86" cy="92" r="6" fill="var(--ink-fixed)"/><circle cx="134" cy="92" r="6" fill="var(--ink-fixed)"/><circle cx="88" cy="90" r="2" fill="#fff"/><circle cx="136" cy="90" r="2" fill="#fff"/>',
    triste: '<path d="M78 90 q8 8 16 0 M126 90 q8 8 16 0" stroke="var(--ink-fixed)" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M84 100 q-4 10 2 14 q6 -4 -2 -14z" fill="#7fb6ff"/>',
    enfadado: '<path d="M76 82 l18 7 M144 82 l-18 7" stroke="var(--ink-fixed)" stroke-width="5" stroke-linecap="round"/><circle cx="86" cy="96" r="5" fill="var(--ink-fixed)"/><circle cx="134" cy="96" r="5" fill="var(--ink-fixed)"/>'
  }[lvl];
  const mouth = {
    feliz: '<path d="M100 108 q5 7 10 0 q5 7 10 0" stroke="var(--ink-fixed)" stroke-width="4" fill="none" stroke-linecap="round"/>',
    tranquilo: '<path d="M102 110 q8 5 16 0" stroke="var(--ink-fixed)" stroke-width="4" fill="none" stroke-linecap="round"/>',
    triste: '<path d="M100 116 q10 -8 20 0" stroke="var(--ink-fixed)" stroke-width="4" fill="none" stroke-linecap="round"/>',
    enfadado: '<path d="M98 116 l6 -5 l6 5 l6 -5 l6 5" stroke="var(--ink-fixed)" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/>'
  }[lvl];
  const tail = lvl === 'feliz' || lvl === 'tranquilo' ? 'M160 178 q48 -6 40 -58' : 'M160 182 q40 10 52 -2';
  return `<svg viewBox="0 0 220 200" class="pet ${lvl}" role="img" aria-label="Mascota ${MOOD_TXT[lvl].toLowerCase()}">
    <ellipse cx="110" cy="190" rx="70" ry="8" fill="var(--line)" opacity=".18"/>
    <path d="${tail}" stroke="#e98b3a" stroke-width="14" fill="none" stroke-linecap="round"/>
    <path d="${tail}" stroke="var(--ink-fixed)" stroke-width="3" fill="none" stroke-linecap="round" opacity=".0"/>
    <ellipse cx="110" cy="150" rx="58" ry="40" fill="#f4a257" stroke="var(--ink-fixed)" stroke-width="4"/>
    <path d="M86 128 q6 14 0 28 M110 124 q6 16 0 32 M134 128 q6 14 0 28" stroke="#d9772b" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M62 64 l8 -40 l30 26 z M158 64 l-8 -40 l-30 26 z" fill="#f4a257" stroke="var(--ink-fixed)" stroke-width="4" stroke-linejoin="round"/>
    <path d="M70 52 l4 -18 l14 12 z M150 52 l-4 -18 l-14 12 z" fill="#ffc9b0"/>
    <circle cx="110" cy="96" r="52" fill="#f4a257" stroke="var(--ink-fixed)" stroke-width="4"/>
    <path d="M96 52 l4 12 M110 48 v14 M124 52 l-4 12" stroke="#d9772b" stroke-width="5" stroke-linecap="round"/>
    ${lvl === 'feliz' ? '<ellipse cx="74" cy="108" rx="9" ry="5" fill="#ff8a8a" opacity=".7"/><ellipse cx="146" cy="108" rx="9" ry="5" fill="#ff8a8a" opacity=".7"/>' : ''}
    ${eyes}<path d="M106 102 h8 l-4 5 z" fill="#e85a6a"/>${mouth}
    <path d="M58 100 h-22 M58 108 l-20 6 M162 100 h22 M162 108 l20 6" stroke="var(--ink-fixed)" stroke-width="2.5" stroke-linecap="round"/>
    <ellipse cx="86" cy="186" rx="14" ry="8" fill="#f4a257" stroke="var(--ink-fixed)" stroke-width="4"/><ellipse cx="134" cy="186" rx="14" ry="8" fill="#f4a257" stroke="var(--ink-fixed)" stroke-width="4"/>
  </svg>`;
}
function viewPet() {
  const m = mood(), say = m.reasons.length && m.lvl !== 'feliz' ? m.reasons[0] + '…' : HAPPY[new Date().getDate() % HAPPY.length];
  return `<div class="game petcard"><div class="petfig" data-act="pet">${petSVG(m.lvl)}<span class="hearts" id="hearts"></span></div>
    <div><span class="glabel">${esc(S.h.pet || 'Mochi')} está ${MOOD_TXT[m.lvl].toLowerCase()}</span>
    <p class="bubble">${esc(say)}</p>
    <div class="moodbar" aria-label="Ánimo ${m.score} de 100"><span style="width:${m.score}%"></span></div>
    <p class="help" style="margin:8px 0 0">Se alegra cuando la casa va al día y la balanza está equilibrada. Tócalo.</p></div></div>`;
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
    <div class="topbtns"><button class="me" data-act="who">${me ? `<i style="background:${col(me)}"></i>Soy ${esc(S.h[me])}` : 'Elige quién eres'}</button><button class="me" data-act="settings">Ajustes</button></div></div>
    <div class="stage"><div class="fig">${scale(r.x.m, r.y.m, r.sx === null ? 0 : r.sx * 100 - T, S.h.x, S.h.y)}</div>
    <div class="verdict">
      <div class="split"><span class="big" style="color:var(--x)">${px === null ? '–' : px + '%'}</span><span class="big">/</span><span class="big" style="color:var(--y)">${px === null ? '–' : 100 - px + '%'}</span></div>
      <div class="bar" aria-label="Reparto real frente al objetivo"><span style="width:${px ?? 0}%;background:var(--x)"></span><span style="flex:1;background:${px === null ? 'transparent' : 'var(--y)'}"></span><i class="mark" style="left:calc(${T}% - 1px)"></i></div>
      <div class="target">La rayita marca el objetivo</div>
      <p class="msg">${verdict(r)}</p>
      <button class="btn" data-act="roll">Ruleta: ¿a quién le toca?</button>
      <div class="roll" id="rollOut" aria-live="polite">${rollText}</div>
      <div class="sync">Actualizado ${new Date(lastSync).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})}</div>
    </div></div>
  </div></section>
  <section class="band housetoday"><div class="wrap"><h2>La casa hoy</h2><div class="games">${viewPet()}${viewCursed(cursed())}</div></div></section>
  ${viewAgenda()}
  <section class="band" style="padding-top:0"><div class="wrap">
    <div class="bar-row"><h2 style="margin:0">Apunta lo que acabas de hacer</h2>
    <label class="toggle"><input type="checkbox" id="tog" ${together ? 'checked' : ''}> Lo hemos hecho juntos</label></div>
    <div class="grid">${(() => { const cz = cursed(); return S.tasks.map(t => `<button class="task ${cz && cz.t.id === t.id ? 'is-cursed' : ''}" data-t="${esc(t.id)}">${cz && cz.t.id === t.id ? '<span class="tagm cornr">×2 maldita</span>' : ''}<span class="min">${t.m} min</span><b>${esc(t.n)}</b><span class="tag ${t.k === 'c' ? 'c' : ''}">${t.k === 'c' ? 'Carga mental' : 'Hacer'}</span>${t.j ? ' <span class="tag">Juntos</span>' : ''}</button>`).join(''); })()}</div>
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
  ${viewCards()}
  <section class="band" style="padding-top:0"><div class="wrap">
    <h2>Lo último</h2>
    ${recent.length ? `<ul class="hist">${recent.map(e => `<li><span class="who" style="background:${e.who === 'xy' ? 'linear-gradient(90deg,var(--x) 50%,var(--y) 50%)' : col(e.who)}"></span><span class="what"><b>${N(e.who)}</b> · ${esc(e.n)} · ${e.m} min${e.g === 'maldita' ? ' · <span class="tagm">×2 maldita</span>' : ''}</span><time>${new Date(e.t).toLocaleDateString('es', {weekday: 'short'})} ${new Date(e.t).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})}</time><button class="x" data-del="${esc(e.id)}">Deshacer</button></li>`).join('')}</ul>` : '<p class="note">Aún no hay nada apuntado.</p>'}
  </div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><button class="btn ghost" data-act="settings" style="width:100%">Ajustes</button></div></section>
  ${me ? '' : `<div class="modal"><div><h2>¿Quién eres?</h2><p class="note">Se recuerda en este móvil. Puedes cambiarlo arriba.</p><div class="row2" style="margin-top:18px"><button class="btn" style="background:var(--x)" data-me="x">${esc(S.h.x)}</button><button class="btn" style="background:var(--y)" data-me="y">${esc(S.h.y)}</button></div></div></div>`}`;
}
function render() {
  const keep = {sm: pick('sm'), more: document.querySelector('details.more')?.open};
  root.innerHTML = screen === 'welcome' ? viewWelcome() : screen === 'invite' ? viewInvite() : screen === 'offline' ? viewOffline() : screen === 'settings' && S ? viewSettings() : screen === 'main' && S ? viewMain() : root.innerHTML;
  if (screen === 'settings' && keep.more) { const d = document.querySelector('details.more'); if (d) d.open = true; }
}
function go(to) { screen = to; render(); window.scrollTo(0, 0); }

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
  const t = e.target.closest('[data-t],[data-del],[data-rm],[data-me],[data-act],[data-done],[data-rms],[data-ics],[data-target],[data-use]');
  if (!t) return;
  const act = t.dataset.act;
  if (t.dataset.done) {
    if (!me) { render(); return; }
    const s = S.sched.find(x => x.id === t.dataset.done); if (!s) return;
    const d = ymd(new Date()), o = ownerOn(s, new Date()), who = o === 'xy' ? 'xy' : me;
    S.log.push({id: 'tmp', t: Date.now(), who, n: s.n, m: s.m, k: s.k, s: s.id, d});
    confetti(); render();
    mutate('done_schedule', {p_key: KEY, p_id: s.id, p_who: who, p_date: d}, (who !== o && o !== 'xy' ? '¡Cubriste a ' + S.h[o] + '! ' : '¡Hecho! ') + '+' + s.m + ' min');
    return;
  }
  if (t.dataset.rms) { S.sched = S.sched.filter(x => x.id !== t.dataset.rms); render(); mutate('remove_schedule', {p_key: KEY, p_id: t.dataset.rms}); return; }
  if (t.dataset.ics) {
    const {text, n} = icsFor(t.dataset.ics);
    if (!n) { toast('No hay días programados para ' + S.h[t.dataset.ics]); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'text/calendar'}));
    a.download = 'balanza-' + S.h[t.dataset.ics].toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.ics'; document.body.appendChild(a); a.click(); a.remove();
    toast(n + ' recordatorios listos para tu calendario'); return;
  }
  if (act === 'tpl') {
    (async () => {
      try { for (const s of OSAKA_TEMPLATE) await rpc('add_schedule', {p_key: KEY, p_n: s.n, p_mode: 'dias', p_days: s.days, p_every: 7, p_time: s.time, p_owner: s.owner, p_m: 5, p_k: 'h', p_note: s.note}); ping(); toast('Días de basura añadidos'); }
      catch (er) { toast('No se ha guardado. ¿Hay conexión?'); }
      load();
    })();
    return;
  }
  if (t.dataset.me) { me = t.dataset.me; store.set('balanza-yo', me); render(); return; }
  if (act === 'who') { me = null; if (screen === 'settings') screen = 'main'; render(); return; }
  if (act === 'share') { share(); return; }
  if (act === 'copy') { copy(); return; }
  if (act === 'go' || act === 'back') { go('main'); return; }
  if (act === 'settings') { go('settings'); return; }
  if (t.dataset.use) {
    const id = t.dataset.use, c = (S.cards || []).find(x => x.id === id); if (!c || c.o !== me) return;
    if (pendingUse !== id) { pendingUse = id; render(); setTimeout(() => { if (pendingUse === id) { pendingUse = null; render(); } }, 5000); return; }
    pendingUse = null; c.u = Date.now(); confetti(); render();
    mutate('use_card', {p_key: KEY, p_id: id, p_owner: me}, 'Carta usada: ' + c.kind + '. ¡A cumplir!'); return;
  }
  if (act === 'pet') {
    const h = document.getElementById('hearts'); if (h) { h.classList.remove('go'); void h.offsetWidth; h.classList.add('go'); }
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    toast(mood().lvl === 'feliz' ? 'Prrrrrr' : mood().lvl === 'enfadado' ? 'Hmpf. Primero la casa.' : 'Miau'); return;
  }
  if (t.dataset.target) { setTarget(+t.dataset.target); return; }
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
    const who = (together || k.j) ? 'xy' : me, c = cursed(), mult = c && c.t.id === k.id ? 2 : 1;
    S.log.push({id: 'tmp', t: Date.now(), who, n: k.n, m: k.m * mult, k: k.k, g: mult === 2 ? 'maldita' : null});
    together = false; confetti(); if (mult === 2) confetti(); render();
    mutate('add_log', {p_key: KEY, p_task: k.id, p_who: who, p_mult: mult}, (mult === 2 ? '¡Maldición rota! ' : CHEERS[Math.floor(Math.random() * CHEERS.length)] + ' ') + '+' + k.m * mult + ' min');
    return;
  }
  if (t.dataset.del && t.dataset.del !== 'tmp') { S.log = S.log.filter(x => x.id !== t.dataset.del); render(); mutate('delete_log', {p_key: KEY, p_id: t.dataset.del}, 'Deshecho'); return; }
  if (t.dataset.rm) { S.tasks = S.tasks.filter(x => x.id !== t.dataset.rm); render(); mutate('remove_task', {p_key: KEY, p_id: t.dataset.rm}); return; }
});
root.addEventListener('change', e => {
  if (e.target.id === 'tog') together = e.target.checked;
  if (e.target.name === 'sm') { const c = e.target.value === 'cada'; document.getElementById('sdays').hidden = c; document.getElementById('severyL').hidden = !c; }
  if (e.target.dataset.own) { const s = S.sched.find(x => x.id === e.target.dataset.own); if (s) s.owner = e.target.value; render(); mutate('set_schedule_owner', {p_key: KEY, p_id: e.target.dataset.own, p_owner: e.target.value}, 'Guardado'); }
  if (e.target.id === 'tg') setTarget(+e.target.value);
});
root.addEventListener('input', e => { if (e.target.id === 'tg') document.getElementById('tv').innerHTML = `<span style="color:var(--x)">${esc(S.h.x)} ${e.target.value}%</span> · <span style="color:var(--y)">${esc(S.h.y)} ${100 - e.target.value}%</span>`; });
function setTarget(v) { S.h.target = v; render(); mutate('update_settings', {p_key: KEY, p_x: S.h.x, p_y: S.h.y, p_target: v}, 'Reparto guardado'); }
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
  if (id === 'pet') { S.h.pet = v('pn') || S.h.pet; render(); mutate('set_pet', {p_key: KEY, p_name: S.h.pet}, 'Nombre guardado'); }
  if (id === 'names') { S.h.x = v('nx') || S.h.x; S.h.y = v('ny') || S.h.y; render(); mutate('update_settings', {p_key: KEY, p_x: S.h.x, p_y: S.h.y, p_target: S.h.target}, 'Nombres guardados'); }
  if (id === 'addS') {
    const mode = pick('sm'), days = [...document.querySelectorAll('#sdays input:checked')].map(x => +x.value);
    if (mode === 'dias' && !days.length) { toast('Elige al menos un día'); return; }
    mutate('add_schedule', {p_key: KEY, p_n: v('sn'), p_mode: mode, p_days: days, p_every: +v('se') || 7, p_time: v('st') || '09:00', p_owner: pick('so') || 'alt', p_m: +v('smin') || 10, p_k: pick('sk') || 'h', p_note: v('snote')}, 'Programada');
  }
  if (id === 'add') {
    const n = v('an'), m = Math.max(1, Math.min(300, +v('am') || 15)), k = pick('ak') || 'h', j = document.getElementById('aj').checked;
    if (n) mutate('add_task', {p_key: KEY, p_n: n, p_m: m, p_k: k, p_j: j}, 'Tarea añadida');
  }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (screen === 'main') render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && KEY && screen === 'main') load(); });
setInterval(() => { if (document.visibilityState === 'visible' && KEY && screen === 'main' && Date.now() - lastSync > 30000) load(); }, 10000);
if ('serviceWorker' in navigator) {
  const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // Cuando llega una versión nueva de la app, recargar una vez para estrenarla
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !reloaded) { reloaded = true; location.reload(); } });
}

// ---- arranque ----
if (KEY) {
  if (location.search.indexOf(KEY) === -1) history.replaceState(null, '', '?casa=' + KEY);
  load().then(connectLive);
} else { screen = 'welcome'; render(); }
}
