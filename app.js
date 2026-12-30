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
    try { if (await rpc('auto_check', {p_key: KEY})) ping(); } catch (e) { if (/hogar_no_encontrado/.test(e.message)) throw e; }
    S = await rpc('get_state', {p_key: KEY});
    lastSync = Date.now(); loadErr = ''; setTimeout(claimLastWeek, 0); setTimeout(ensurePlan, 0);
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
    while (days.has(dayKey(d)) || onVac(d)) { if (days.has(dayKey(d))) s++; d.setDate(d.getDate() - 1); } // las vacaciones no rompen la racha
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
// ---- vacaciones: {a: primer día, b: último día fuera o null} ----
const vacAt = d => { const k = ymd(d); return (S.vac || []).find(v => v.a <= k && (!v.b || v.b >= k)); };
const onVac = d => !!vacAt(d);
const vacNext = () => { const k = ymd(new Date()); return (S.vac || []).find(v => !v.b || v.b >= k); }; // la actual o la próxima
const parseDay = k => new Date(k + 'T00:00:00');
const dayTxt = k => { const d = parseDay(k); return `${DOWL[dow(d)]} ${d.getDate()}/${d.getMonth() + 1}`; };
const freeDays = (ws, from = 0) => { let n = 0; for (let i = from; i < 7; i++) if (!onVac(addDays(new Date(ws), i))) n++; return n; };
function homeDays(t) { // días pasados desde t sin contar los de vacaciones
  let n = Math.floor((Date.now() - t) / 864e5);
  for (let d = dayOnly(new Date()), a = addDays(dayOnly(new Date(t)), 1); d >= a; d = addDays(d, -1)) if (onVac(d)) n--;
  return Math.max(0, n);
}
const schedLogs = s => S.log.filter(e => e.s === s.id);
const skippedOn = (s, d) => (S.skips || []).some(k => k.s === s.id && k.d === ymd(d));
const doneOn = (s, d) => S.log.find(e => e.s === s.id && e.d === ymd(d));
function nextDue(s) { // solo modo 'cada'
  const ls = schedLogs(s); const last = ls.length ? ls[ls.length - 1] : null;
  let due = last ? addDays(new Date(last.d + 'T00:00:00'), s.every) : dayOnly(new Date(s.c)), v;
  while ((v = vacAt(due)) && v.b) due = addDays(parseDay(v.b), 1); // si tocaba estando fuera, toca al volver
  return due;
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
  if (onVac(d)) return out;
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
    const d = addDays(today, i); if (onVac(d)) continue;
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
    const sk = isToday && skippedOn(s, d), auto = dn && dn.g === 'auto', who = dn ? dn.who : o;
    const chip = `<span class="chip" style="--c:${who === 'xy' ? 'var(--ink)' : col(who)}">${who === 'xy' ? (dn ? 'Hecho juntos' : 'Juntos') : (dn ? 'Hecho por ' : 'Le toca a ') + esc(S.h[who])}</span>`;
    const status = auto ? '<small>Marcada sola al pasar la hora</small>' : sk ? '<small class="err">No se hizo: márcala cuando esté</small>' : late ? '<small class="err">Con retraso</small>' : '';
    const btn = !isToday ? '' : auto ? `<button class="x" data-skip="${esc(s.id)}">No se hizo</button>` : dn ? `<button class="x" data-del="${esc(dn.id)}">Deshacer</button>` : `<button class="btn small" data-done="${esc(s.id)}">Hecho</button>`;
    return `<li class="${dn ? 'done' : ''}"><span class="hr">${esc(s.time)}</span><span class="what"><b>${esc(s.n)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}${status}${chip}</span>${btn}</li>`;
  }).join('')}</ul>` : `<p class="note">${onVac(d) ? 'De vacaciones.' : isToday ? 'Nada programado. Día libre de basuras.' : 'Nada programado.'}</p>`}</div>`;
}
function viewAgenda() {
  const today = dayOnly(new Date()), tom = addDays(today, 1);
  const hasSched = (S.sched || []).length;
  if (onVac(today) && (onVac(tom) || !hasSched)) return '';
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

    ${viewVacationSettings()}

    <div class="scard"><h2>La mascota</h2>
      <p class="help">Vive en «La casa hoy». Se pone contenta si la casa va al día y triste si se pasa la hora de la basura, hay una tarea maldita muy vieja o la balanza se descompensa.</p>
      <form id="pet" class="stack-form"><label><span>Nombre de la mascota</span><input id="pn" value="${esc(S.h.pet || 'Mochi')}" maxlength="16" required></label><button class="btn">Guardar nombre</button></form></div>

    <div class="scard"><h2>Botones de tareas</h2>
      <p class="help">Son los botones de la pantalla principal. Al pulsarlos eliges si fue rápido, normal o a fondo, o pones los minutos exactos. Aquí ajustas cuánto dura «normal»; rápido es la mitad y a fondo el doble.</p>
      <ul class="rows">${S.tasks.map(t => `<li><span><b>${esc(t.n)}</b><small>${t.k === 'c' ? 'Pensar' : 'Hacer'}${t.j ? ' · juntos' : ''}</small></span><label class="own"><span>Normal</span><select data-tm="${esc(t.id)}">${[...new Set([5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120, t.m])].sort((a, b) => a - b).map(m => `<option value="${m}" ${m === t.m ? 'selected' : ''}>${fmt(m)}</option>`).join('')}</select></label><button class="x" data-rm="${esc(t.id)}">Quitar</button></li>`).join('')}</ul>
      <form id="add" class="stack-form addbox"><h3>Añadir un botón</h3>
        <label><span>Nombre de la tarea</span><input id="an" required maxlength="40" placeholder="Por ejemplo: regar las plantas"></label>
        <label><span>¿Cuánto se suele tardar?</span><select id="am">${[5, 10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${m === 15 ? 'selected' : ''}>${fmt(m)}</option>`).join('')}</select></label>
        <div><span class="lab">¿Qué tipo de tarea es?</span>${seg('ak', [['h', 'Hacer <small>limpiar, cocinar…</small>'], ['c', 'Pensar <small>recordar, planificar, gestionar</small>']], 'h')}</div>
        <label class="check"><input type="checkbox" id="aj"> Normalmente la hacemos juntos</label>
        <button class="btn">Añadir botón</button>
      </form></div>

    ${viewRoutineSettings()}

    <div class="scard"><h2>Tareas con día fijo</h2>
      <p class="help">Lo que toca en días concretos, como la basura. Aparecen arriba en «Toca hoy» con el nombre de quien le toca. Cuando pasa la hora se marcan solas como hechas por esa persona; si no se hizo, pulsad «No se hizo» y quedará pendiente.</p>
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
const fmt = m => { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 : '') : m + ' min'; };

// ---- dibujo de la balanza ----
function scale(mx, my, diff, nx, ny) {
  // Piezas dibujadas (img/): medidas en unidades de una escena de 400×300
  const a = -Math.max(-16, Math.min(16, diff * 0.5)), rad = a * Math.PI / 180, AX = 200, AY = 70, ARM = 137.1;
  const ends = {x: [AX - ARM * Math.cos(rad), AY - ARM * Math.sin(rad)], y: [AX + ARM * Math.cos(rad), AY + ARM * Math.sin(rad)]};
  const mins = {x: mx, y: my}, names = {x: nx, y: ny};
  const PW = 116.6, PH = 132.2, HX = 58.6, HY = 7.2, WW = 24, WH = 29;
  const pan = w => {
    const [ex, ey] = ends[w], px = ex - HX, py = ey - HY, n = Math.min(7, Math.ceil(mins[w] / 40));
    let weights = '';
    for (let i = 0; i < n; i++) {
      const row = i < 4 ? 0 : 1, inRow = row ? n - 4 : Math.min(n, 4), k = row ? i - 4 : i;
      const wx = ex - (inRow * (WW + 2)) / 2 + k * (WW + 2), wy = py + PH * 0.76 - WH - row * (WH - 4);
      weights += `<image href="img/pesa-${w === 'x' ? 'azul' : 'roja'}.webp" x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${WW}" height="${WH}"/>`;
    }
    const label = names[w] ? `<text x="${ex.toFixed(1)}" y="${(py + PH + 20).toFixed(1)}" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="${names[w].length > 7 ? 15 : 18}" fill="${col(w)}" stroke="var(--bg-page)" stroke-width="5" paint-order="stroke" stroke-linejoin="round">${esc(names[w].length > 12 ? names[w].slice(0, 11) + '…' : names[w])}</text>` : '';
    return `<image href="img/platillo.webp" x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${PW}" height="${PH}"/>${weights}${label}`;
  };
  return `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Balanza del reparto de esta semana" style="overflow:visible">
  <ellipse cx="200" cy="281" rx="70" ry="8" fill="var(--line)" opacity=".2"/>
  <image href="img/pie.webp" x="136.5" y="64" width="126.9" height="215.7"/>
  <g id="beam" transform="rotate(${a.toFixed(2)} ${AX} ${AY})"><image href="img/brazo.webp" x="45.2" y="46.6" width="309.5" height="46.9"/></g>
  ${pan('x')}${pan('y')}</svg>`;
}
function verdict(r) {
  if (!r.T && onVac(new Date())) return 'La balanza también descansa. ¡Buenas vacaciones!';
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
  if (onVac(new Date())) return null;
  const houseAge = S.h.c ? homeDays(S.h.c) : 0;
  let best = null;
  for (const t of S.tasks) {
    if (t.m < 15) continue;
    let last = null; for (let i = S.log.length - 1; i >= 0; i--) if (S.log[i].n === t.n && !S.log[i].s) { last = S.log[i]; break; }
    const never = !last, age = never ? houseAge : homeDays(last.t);
    if (age < 4) continue;
    if (!best || age > best.age || (age === best.age && t.m > best.t.m)) best = {t, age, never};
  }
  return best;
}
function viewCursed(c) {
  if (onVac(new Date())) return `<div class="game cursed calm"><span class="glabel">La tarea maldita</span><p class="gbig">De vacaciones</p><p class="help">La maldición también descansa: estos días no cuentan.</p></div>`;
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
  if (freeDays(ws) < 4) return []; // semana casi entera de vacaciones: sin cartas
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
  if (S.h.c && ws < S.h.c) return; // la primera semana, incompleta, no reparte cartas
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
const other = w => w === 'x' ? 'y' : 'x';
function pendingFavors() { return (S.cards || []).filter(c => c.u && !c.done); }
function viewFavors() {
  const p = pendingFavors(); if (!p.length) return '';
  return `<div class="favors"><h3>Favores pendientes</h3><ul>${p.map(c => {
    const debtor = other(c.o), days = Math.floor((Date.now() - c.u) / DAY);
    const when = days < 1 ? 'desde hoy' : days === 1 ? 'desde ayer' : `desde hace ${days} días`;
    const mine = me === debtor;
    return `<li style="--c:${col(debtor)}"><span><b>${mine ? `Le debes a ${esc(S.h[c.o])}` : `${esc(S.h[debtor])} le debe a ${esc(S.h[c.o])}`}:</b> «${esc(c.kind)}»<small>${when}${c.fm ? ` · al cumplirlo suma ${c.fm} min` : ''}</small></span>
      ${mine ? `<button class="btn small" data-donecard="${esc(c.id)}">Cumplido</button>` : ''}</li>`;
  }).join('')}</ul></div>`;
}
function viewCards() {
  const cards = S.cards || [], live = cards.filter(c => !c.u), used = cards.filter(c => c.u).sort((a, b) => b.u - a.u).slice(0, 4);
  const now = earned(weekStart(Date.now()));
  const preview = freeDays(weekStart(Date.now())) < 4 ? 'Esta semana estáis casi toda de vacaciones: no se reparten cartas.' : now.length ? (now[0].r === 'equilibrio' ? 'Si la semana acabara ahora, ganaríais <b>una carta cada uno</b> por ir equilibrados.' : `Si la semana acabara ahora, <b>${esc(S.h[now[0].o])}</b> ganaría <b>${now[0].n} carta${now[0].n > 1 ? 's' : ''}</b>.`) : 'Si la semana acabara ahora, nadie ganaría cartas.';
  return `<section class="band" style="padding-top:0"><div class="wrap">
    <h2>Cartas de favor</h2>
    <p class="help">Quien hace más de su parte en una semana gana una carta por cada hora de más (máximo 3). Si la semana acaba equilibrada, ganáis una cada uno. Se reparten los lunes. Al usar una carta, la otra persona tiene un favor pendiente; cuando lo cumple, pulsa «Cumplido» y los minutos del favor le suman en la balanza.</p>
    <p class="preview">${preview}</p>
    ${viewFavors()}
    <div class="people">${['x', 'y'].map(w => { const mine = live.filter(c => c.o === w); return `<div class="pc"><h3><i style="background:${col(w)}"></i>${esc(S.h[w])}</h3>
      ${mine.length ? `<div class="fcards">${mine.map(c => cardHTML(c, me === w)).join('')}</div>` : '<p class="help" style="margin:6px 0 0">Sin cartas por ahora.</p>'}</div>`; }).join('')}</div>
    ${used.length ? `<ul class="usedlist">${used.map(c => `<li><b>${esc(S.h[c.o])}</b> usó «${esc(c.kind)}» · ${new Date(c.u).toLocaleDateString('es', {weekday: 'long', day: 'numeric'})}${c.done ? ' · cumplido' : ' · pendiente'}</li>`).join('')}</ul>` : ''}
  </div></section>`;
}
function mood() {
  const today = dayOnly(new Date()), now = new Date(), reasons = [];
  let score = 100;
  if (onVac(today)) return {score, lvl: 'feliz', reasons};
  for (const {s, late} of agendaFor(today)) {
    if (doneOn(s, today)) continue;
    const [hh, mm] = s.time.split(':').map(Number), due = new Date(today); due.setHours(hh, mm);
    if (late || skippedOn(s, today) || (s.mode === 'dias' && now > due && Date.now() - lastSync > 15 * 60e3)) { score -= 25; reasons.push(`Se ha pasado la hora de «${s.n}»`); }
  }
  const c = cursed(); if (c && c.age >= 7) { score -= 15; reasons.push(`Nadie hace «${c.t.n}» desde hace ${c.age} días`); }
  for (const f of pendingFavors()) { const d = homeDays(f.u); if (d >= 3) { score -= 15; reasons.push(`«${f.kind}» lleva ${d} días sin cumplirse`); break; } }
  const r = stats(); if (r.T >= 60 && Math.abs(r.dx) > 120) { score -= 20; reasons.push('La balanza está muy descompensada'); }
  { const yd = ymd(addDays(today, -1)); const missed = onVac(addDays(today, -1)) ? [] : (S.asg || []).filter(a => a.day === yd && !asgLog(a) && rById(a.r));
    if (missed.length) { score -= Math.min(24, missed.length * 8); reasons.push(`Ayer se quedó sin hacer «${rById(missed[0].r).n}»`); } }
  const lastT = S.log.length ? S.log[S.log.length - 1].t : 0;
  if (Date.now() - lastT > 2 * DAY && (!lastT || homeDays(lastT) >= 2)) { score -= 15; reasons.push('Hace dos días que no apuntáis nada'); }
  if (S.log.filter(e => e.t >= today.getTime()).length >= 3) score += 10;
  score = Math.max(0, Math.min(100, score));
  const lvl = score >= 80 ? 'feliz' : score >= 55 ? 'tranquilo' : score >= 30 ? 'triste' : 'enfadado';
  return {score, lvl, reasons};
}
const MOOD_TXT = {feliz: 'Feliz', tranquilo: 'Tranquilo', triste: 'Triste', enfadado: 'Enfurruñado'};
const HAPPY = ['¡Qué gusto de casa!', 'Todo en orden. Ronroneo.', 'Me encanta vivir aquí.', 'Casa limpia, siesta larga.'];
function viewPet() {
  const m = mood(), say = onVac(new Date()) ? 'De vacaciones. Aquí todo tranquilo, yo vigilo la casa.' : m.reasons.length && m.lvl !== 'feliz' ? m.reasons[0] + '…' : HAPPY[new Date().getDate() % HAPPY.length];
  return `<div class="game petcard"><div class="petfig" data-act="pet"><img class="pet ${m.lvl}" src="mochi-${m.lvl}.webp" width="400" height="400" alt="${esc(S.h.pet || 'Mochi')}, ${MOOD_TXT[m.lvl].toLowerCase()}"><span class="hearts" id="hearts"></span></div>
    <div><span class="glabel">${esc(S.h.pet || 'Mochi')} está ${MOOD_TXT[m.lvl].toLowerCase()}</span>
    <p class="bubble">${esc(say)}</p>
    <div class="moodbar" aria-label="Ánimo ${m.score} de 100"><span style="width:${m.score}%"></span></div>
    <p class="help" style="margin:8px 0 0">Se alegra cuando la casa va al día y la balanza está equilibrada. Tócalo.</p></div></div>`;
}

// ---- rutina de limpieza con reparto automático ----
const FREQS = [['dia', 'Cada día'], ['semana', 'Cada semana'], ['2semanas', 'Cada 2 semanas'], ['mes', 'Cada mes']];
const ROUTINE_TPL = [
  ['Fregar los platos', 'dia', 1, 20], ['Recoger la cocina', 'dia', 1, 10], ['Ordenar el salón', 'dia', 1, 10],
  ['Limpiar el baño', 'semana', 1, 40], ['Aspirar y fregar suelos', 'semana', 1, 40], ['Lavadora y tender', 'semana', 3, 30],
  ['Cambiar las sábanas', 'semana', 1, 20], ['Limpiar la cocina a fondo', 'semana', 1, 45], ['Quitar el polvo', 'semana', 1, 20],
  ['Limpiar espejos y cristales', '2semanas', 1, 20], ['Limpiar el microondas', '2semanas', 1, 15],
  ['Limpiar la nevera', 'mes', 1, 30], ['Limpiar el horno', 'mes', 1, 30], ['Limpiar las ventanas', 'mes', 1, 45]
];
const freqTxt = r => r.freq === 'dia' ? 'cada día' : r.freq === 'semana' ? (r.veces > 1 ? `${r.veces} veces por semana` : 'cada semana') : r.freq === '2semanas' ? 'cada 2 semanas' : 'cada mes';
const wkOf = ts => ymd(new Date(weekStart(ts)));
const rById = id => (S.routine || []).find(r => r.id === id);
const asgLog = a => S.log.find(e => e.a === a.id);
let routineFilter = null, planning = {};
function planWeek(ws, fromIdx) {
  const wk = ymd(new Date(ws)), asg = S.asg || [], occ = [], home = freeDays(ws);
  const doneHere = asg.filter(a => a.w === wk && asgLog(a));
  const prevWeeks = n => { const out = new Set(); for (let i = 1; i <= n; i++) out.add(ymd(new Date(ws - i * 7 * DAY))); return out; };
  for (const r of S.routine || []) {
    const doneR = doneHere.filter(a => a.r === r.id);
    if (r.freq === 'dia') {
      for (let i = fromIdx; i < 7; i++) { const d = ymd(addDays(new Date(ws), i)); if (!onVac(parseDay(d)) && !doneR.some(a => a.day === d)) occ.push({r, day: d}); }
      continue;
    }
    let need = 1;
    if (r.freq === 'semana') need = fromIdx > 0 && !asg.some(a => a.w !== wk) ? Math.max(1, Math.round(r.veces * (7 - fromIdx) / 7)) : r.veces; // la primera semana, empezada a mitad, lleva menos
    if (r.freq === '2semanas' && asg.some(a => a.r === r.id && prevWeeks(1).has(a.w))) need = 0;
    if (r.freq === 'mes' && asg.some(a => a.r === r.id && prevWeeks(3).has(a.w))) need = 0;
    if (home < 7) need = home < 3 || !freeDays(ws, fromIdx) ? 0 : Math.min(need, Math.max(1, Math.round(r.veces * home / 7))); // semana con vacaciones: solo lo que cabe en los días en casa
    need -= doneR.length;
    for (let i = 0; i < need; i++) occ.push({r, day: null});
  }
  // carga de partida: lo ya hecho esta semana, la mitad de la diferencia de la semana pasada y la basura prevista
  const done = weekSums(ws), prev = weekSums(ws - 7 * DAY), t = S.h.target / 100;
  let lx = done.x, ly = done.y;
  const pT = prev.x + prev.y; if (pT >= 60) { const dx = prev.x - pT * t; if (dx > 0) lx += dx * 0.5; else ly += -dx * 0.5; }
  for (let i = fromIdx; i < 7; i++) {
    const d = addDays(new Date(ws), i); if (onVac(d)) continue;
    for (const s of S.sched || []) if (s.mode === 'dias' && s.days.includes(dow(d)) && !doneOn(s, d)) { const o = ownerOn(s, d); if (o === 'x' || o === 'xy') lx += s.m; if (o === 'y' || o === 'xy') ly += s.m; }
  }
  occ.sort((a, b) => b.r.m - a.r.m || a.r.n.localeCompare(b.r.n) || String(a.day).localeCompare(String(b.day)));
  const items = [];
  for (const o of occ) {
    let best = null;
    for (const c of ['x', 'y']) {
      const nx = lx + (c === 'x' ? o.r.m : 0), ny = ly + (c === 'y' ? o.r.m : 0);
      const share = nx / ((nx + ny) || 1), pref = c === 'x' ? o.r.px : o.r.py;
      let score = Math.abs(share - t) + (pref === -1 ? 0.08 : pref === 1 ? -0.04 : 0);
      if (o.day) { const yd = ymd(addDays(new Date(o.day + 'T00:00:00'), -1)); if (items.some(it => it.r === o.r.id && it.day === yd && it.who === c)) score += 0.02; }
      if (!best || score < best.score - 1e-9) best = {c, score};
    }
    items.push({r: o.r.id, day: o.day, who: best.c});
    if (best.c === 'x') lx += o.r.m; else ly += o.r.m;
  }
  return items;
}
async function ensurePlan() {
  if (!S || !(S.routine || []).length) return;
  const ws = weekStart(Date.now()), wk = ymd(new Date(ws));
  if ((S.asg || []).some(a => a.w === wk) || planning[wk]) return;
  const fromIdx = dow(new Date());
  if (!freeDays(ws, fromIdx)) return; // lo que queda de semana es todo vacaciones
  planning[wk] = true;
  const items = planWeek(ws, fromIdx);
  if (!items.length) { planning[wk] = 'vacia'; render(); return; }
  try { await rpc('save_plan', {p_key: KEY, p_week: wk, p_items: items, p_replace: false}); ping(); await load(); } catch (e) { planning[wk] = false; }
}
async function replan(msg) {
  const ws = weekStart(Date.now()), wk = ymd(new Date(ws));
  try { await rpc('save_plan', {p_key: KEY, p_week: wk, p_items: planWeek(ws, dow(new Date())), p_replace: true}); ping(); if (msg) toast(msg); }
  catch (e) { toast('No se ha podido repartir. ¿Hay conexión?'); }
  await load();
}
// ---- modo vacaciones: pantallas y acciones ----
const vacRange = v => v.b ? (v.a === v.b ? `el ${dayTxt(v.a)}` : `del ${dayTxt(v.a)} al ${dayTxt(v.b)}`) : `desde el ${dayTxt(v.a)}`;
function viewVacation() {
  const v = vacNext(); if (!v) return '';
  const active = onVac(new Date());
  return `<div class="vac">
    <div><span class="glabel">${active ? 'Modo vacaciones' : 'Vacaciones a la vista'}</span>
    <p>${active ? `${v.b ? `Hasta el ${dayTxt(v.b)}, incluido.` : 'Hasta que aviséis de que habéis vuelto.'} Basura, rutina, rachas y tarea maldita están en pausa.` : `${vacRange(v).replace(/^./, c => c.toUpperCase())}. Esos días no os tocará nada.`}</p></div>
    <div class="vacbtns">${active ? '<button class="btn" data-act="vacend">Ya hemos vuelto</button>' : ''}<button class="btn ghost" data-act="vacedit">Cambiar</button></div>
  </div>`;
}
function viewVacationSettings() {
  if (!S.vac) return ''; // el servidor aún no tiene las vacaciones
  const v = vacNext(), active = v && onVac(new Date()), today = ymd(new Date());
  return `<div class="scard" id="vacset"><h2>Modo vacaciones</h2>
      <p class="help">Para cuando os vais los dos. Mientras dura no toca la basura ni la rutina, nada se marca solo, no se rompen las rachas y la tarea maldita no envejece. Lo que apuntéis a mano sí cuenta.</p>
      ${v ? `<p class="preview">${active ? 'Activado' : 'Programado'}: ${vacRange(v)}${v.b ? '' : ', sin fecha de vuelta'}.</p>` : ''}
      <form id="vacf" class="stack-form">
        <div class="row2">${active ? '' : `<label><span>Primer día fuera</span><input id="va" type="date" min="${today}" value="${v ? v.a : today}" required></label>`}
        <label><span>Último día fuera</span><input id="vb" type="date" min="${today}" value="${v && v.b || ''}"></label></div>
        <p class="help" style="margin:0">Si no sabéis cuándo volvéis, dejad vacío el último día y pulsad «Ya hemos vuelto» al llegar.</p>
        <button class="btn">${v ? 'Guardar fechas' : 'Activar vacaciones'}</button>
        ${v ? `<button type="button" class="btn ghost" data-act="vacend">${active ? 'Ya hemos vuelto' : 'Cancelar vacaciones'}</button>` : ''}
      </form></div>`;
}
async function vacation(fn, args, msg) {
  const ws = weekStart(Date.now()), left = () => { let k = ''; for (let i = dow(new Date()); i < 7; i++) k += onVac(addDays(new Date(ws), i)) ? 'v' : 'c'; return k; }, before = left();
  try { await rpc(fn, {p_key: KEY, p_today: ymd(new Date()), ...args}); }
  catch (e) { toast(/fechas_invalidas/.test(e.message) ? 'Esas fechas no cuadran' : 'No se ha guardado. ¿Hay conexión?'); return; }
  planning = {};
  try { S = await rpc('get_state', {p_key: KEY}); } catch (e) {}
  if ((S.routine || []).length && left() !== before) await replan(msg); // si cambia esta semana, se reparte de nuevo con los días en casa
  else { ping(); toast(msg); await load(); }
}
function asgRow(a, today) {
  const r = rById(a.r); if (!r) return '';
  const lg = asgLog(a), who = lg ? lg.who : a.who, oth = a.who === 'x' ? 'y' : 'x';
  const chip = `<span class="chip" style="--c:${who === 'xy' ? 'var(--ink)' : col(who)}">${who === 'xy' ? 'Hecho juntos' : (lg ? 'Hecho por ' : 'Le toca a ') + esc(S.h[who])}</span>`;
  const late = !lg && a.day && a.day < today;
  const btns = lg ? `<button class="x" data-del="${esc(lg.id)}">Deshacer</button>`
    : `<span class="abtns"><button class="btn small" data-adone="${esc(a.id)}">Hecho</button><button class="x" data-aswap="${esc(a.id)}">Pasar a ${esc(S.h[oth])}</button></span>`;
  return `<li class="${lg ? 'done' : ''}"><span class="what"><b>${esc(r.n)}</b><small>~${fmt(r.m)} · ${freqTxt(r)}${late ? ' · <span class="err">se quedó sin hacer</span>' : ''}</small>${chip}</span>${btns}</li>`;
}
function viewRoutine() {
  if (!S.routine) return ''; // el servidor aún no tiene la rutina
  if (onVac(new Date())) return '';
  if (!(S.routine || []).length) return `<section class="band" style="padding-top:0"><div class="wrap"><h2>Rutina de la semana</h2>
    <div class="pc"><p style="margin:0 0 12px"><b>Todavía no tenéis rutina.</b> La app reparte cada lunes las tareas de la semana entre los dos, según vuestro objetivo y lo que odia cada uno.</p>
    <button class="btn" data-act="rtpl">Empezar con la rutina básica</button><p class="help" style="margin:10px 0 0">Luego la cambiáis en Ajustes → Rutina de limpieza.</p></div></div></section>`;
  const today = ymd(new Date()), wk = wkOf(Date.now());
  const all = (S.asg || []).filter(a => a.w === wk && rById(a.r) && (asgLog(a) || !a.day || !onVac(parseDay(a.day))));
  const f = routineFilter || (me ? 'mio' : 'todo');
  const vis = all.filter(a => f === 'todo' || a.who === me || (asgLog(a) && asgLog(a).who === me));
  const done = all.filter(a => asgLog(a)).length;
  const plan = {x: 0, y: 0}; for (const a of all) plan[a.who] += rById(a.r).m;
  const hoy = vis.filter(a => a.day === today), semana = vis.filter(a => !a.day), atras = vis.filter(a => a.day && a.day < today && !asgLog(a));
  const futuras = vis.filter(a => a.day && a.day > today).length;
  const list = (title, arr) => arr.length ? `<h3 class="rh">${title}</h3><ul class="ag rlist">${[...arr].sort((a, b) => !!asgLog(a) - !!asgLog(b)).map(a => asgRow(a, today)).join('')}</ul>` : '';
  return `<section class="band" style="padding-top:0"><div class="wrap">
    <div class="bar-row"><h2 style="margin:0">Rutina de la semana</h2>${me ? seg('rf', [['mio', 'Lo mío'], ['todo', 'Todo']], f) : ''}</div>
    <div class="pc rsum"><div class="split"><span><b>${done}</b> de ${all.length} hechas</span><span class="help" style="margin:0">Reparto: <b style="color:var(--x)">${esc(S.h.x)} ${fmt(plan.x)}</b> · <b style="color:var(--y)">${esc(S.h.y)} ${fmt(plan.y)}</b></span></div>
      <div class="moodbar" style="margin-top:8px"><span style="width:${all.length ? Math.round(done / all.length * 100) : 0}%;background:var(--ink)"></span></div></div>
    ${!all.length ? `<p class="help">${planning[wk] === 'vacia' ? 'Esta semana ya no toca nada. El lunes se reparte la siguiente.' : 'Repartiendo la semana…'}</p>` : ''}
    ${list('Hoy', hoy)}${list('Durante la semana', semana)}${list('Pendiente de días anteriores', atras)}
    ${futuras ? `<p class="help">Y ${futuras} tarea${futuras > 1 ? 's' : ''} diaria${futuras > 1 ? 's' : ''} más en los próximos días.</p>` : ''}
    ${all.length && !hoy.length && !semana.length && !atras.length ? `<p class="help">${f === 'mio' ? 'Nada pendiente para ti hoy. ¡A descansar!' : 'Nada pendiente hoy.'}</p>` : ''}
  </div></section>`;
}
function viewRoutineSettings() {
  if (!S.routine) return '';
  const R = S.routine || [];
  return `<div class="scard"><h2>Rutina de limpieza</h2>
      <p class="help">Las tareas que se repiten. Cada lunes la app las reparte entre los dos para acercarse a vuestro objetivo, teniendo en cuenta lo que ya ha hecho cada uno, la basura que le toca y las tareas que cada uno odia.</p>
      ${R.length ? '' : '<button class="btn" data-act="rtpl" style="margin-bottom:14px">Empezar con la rutina básica</button>'}
      <ul class="rows">${R.map(r => { const myPref = me === 'x' ? r.px : me === 'y' ? r.py : 0; return `<li><span><b>${esc(r.n)}</b><small>${freqTxt(r)}</small></span>
        <label class="own"><span>Dura</span><select data-rtm="${esc(r.id)}">${[...new Set([5, 10, 15, 20, 25, 30, 40, 45, 60, 75, 90, 120, r.m])].sort((a, b) => a - b).map(m => `<option value="${m}" ${m === r.m ? 'selected' : ''}>${fmt(m)}</option>`).join('')}</select></label>
        ${me ? `<label class="own"><span>A ti</span><select data-rpref="${esc(r.id)}"><option value="1" ${myPref === 1 ? 'selected' : ''}>Me gusta</option><option value="0" ${myPref === 0 ? 'selected' : ''}>Normal</option><option value="-1" ${myPref === -1 ? 'selected' : ''}>La odio</option></select></label>` : ''}
        <button class="x" data-rrm="${esc(r.id)}">Quitar</button></li>`; }).join('')}</ul>
      ${R.length ? '<p class="help">«A ti» solo lo ve cada uno en su móvil: si marcas que odias una tarea, el reparto intentará dártela menos.</p>' : ''}
      <form id="addR" class="stack-form addbox"><h3>Añadir a la rutina</h3>
        <label><span>Tarea</span><input id="rn" required maxlength="40" placeholder="Por ejemplo: regar las plantas"></label>
        <div><span class="lab">¿Cada cuánto?</span>${seg('rfq', FREQS, 'semana')}</div>
        <label id="rvL"><span>¿Cuántas veces por semana?</span><select id="rv">${[1, 2, 3, 4, 5, 6].map(v => `<option value="${v}">${v}</option>`).join('')}</select></label>
        <label><span>¿Cuánto se suele tardar?</span><select id="rm">${[5, 10, 15, 20, 30, 45, 60, 90].map(m => `<option value="${m}" ${m === 20 ? 'selected' : ''}>${fmt(m)}</option>`).join('')}</select></label>
        <button class="btn">Añadir</button>
      </form>
      ${R.length ? '<button class="btn ghost" data-act="replan" style="margin-top:14px;width:100%">Rehacer el reparto de esta semana</button><p class="help" style="margin-top:8px">Vuelve a repartir lo que queda de semana. Lo ya hecho se queda como está.</p>' : ''}
    </div>`;
}

// ---- botones de tareas ordenados ----
let taskQuery = '', openCats = null;
const CATS = [['top', 'Las que más usáis'], ['cocina', 'Cocina'], ['limpieza', 'Limpieza'], ['ropa', 'Ropa'], ['compras', 'Compras y casa'], ['pensar', 'Pensar y organizar'], ['otras', 'Otras']];
const norm = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function catOf(t) {
  const n = norm(t.n);
  if (t.k === 'c') return 'pensar';
  if (/lavadora|tender|ropa|sabanas|planchar|doblar|toallas|cortinas/.test(n)) return 'ropa';
  if (/cocinar|platos|cocina|microondas|horno|nevera|lavavajillas|desayuno|cena|comida/.test(n)) return 'cocina';
  if (/super|compra|comprar|cosas para casa|recado/.test(n)) return 'compras';
  if (/limpiar|aspirar|fregar|polvo|bano|basura|ventana|espejo|cristal|suelo|ordenar|recoger|barrer/.test(n)) return 'limpieza';
  return 'otras';
}
function taskBtn(t, cz) {
  const c = cz && cz.t.id === t.id;
  return `<button class="task ${c ? 'is-cursed' : ''}" data-t="${esc(t.id)}">${c ? '<span class="tagm cornr">×2 maldita</span>' : ''}<span class="min">~${t.m} min</span><b>${esc(t.n)}</b>${t.j ? '<span class="tag">Juntos</span>' : ''}</button>`;
}
function viewTaskGroups() {
  const cz = cursed(), q = norm(taskQuery.trim());
  if (q) {
    const hits = S.tasks.filter(t => norm(t.n).includes(q));
    return hits.length ? `<div class="grid">${hits.map(t => taskBtn(t, cz)).join('')}</div>` : `<p class="help">Ninguna tarea se llama así. Puedes crearla en Ajustes → Botones de tareas.</p>`;
  }
  const since = Date.now() - 30 * DAY, uses = {};
  for (const e of S.log) if (e.t >= since && !e.s && !e.a && !e.g) uses[e.n] = (uses[e.n] || 0) + 1;
  const top = S.tasks.filter(t => uses[t.n] >= 2).sort((a, b) => uses[b.n] - uses[a.n]).slice(0, 6);
  const groups = {top}; for (const t of S.tasks) (groups[catOf(t)] = groups[catOf(t)] || []).push(t);
  if (cz && !top.some(t => t.id === cz.t.id)) top.unshift(cz.t);
  if (!openCats) openCats = new Set([top.length ? 'top' : 'limpieza']);
  return CATS.filter(([k]) => (groups[k] || []).length).map(([k, label]) => `<details class="tcat" data-cat="${k}" ${openCats.has(k) ? 'open' : ''}><summary><span>${label}</span><small>${groups[k].length}</small></summary><div class="grid">${groups[k].map(t => taskBtn(t, cz)).join('')}</div></details>`).join('');
}

// ---- historial de la semana y resumen del domingo ----
let histOff = 0, histMode = 'tarea', histOpen = false;
const histRow = e => `<li><span class="who" style="background:${e.who === 'xy' ? 'linear-gradient(90deg,var(--x) 50%,var(--y) 50%)' : col(e.who)}"></span><span class="what"><b>${N(e.who)}</b> · ${esc(e.n)} · ${e.id === 'tmp' ? e.m + ' min' : `<button class="minbtn" data-editm="${esc(e.id)}" aria-label="Cambiar minutos">${e.m} min</button>`}${e.g === 'maldita' ? ' · <span class="tagm">×2 maldita</span>' : e.g === 'favor' ? ' · <span class="tagm fav">favor</span>' : e.g === 'auto' ? ' · <span class="tagm auto">automática</span>' : ''}</span><time>${new Date(e.t).toLocaleDateString('es', {weekday: 'short'})} ${new Date(e.t).toLocaleTimeString('es', {hour: '2-digit', minute: '2-digit'})}</time>${e.g === 'auto' && e.s ? `<button class="x" data-skip="${esc(e.s)}" data-d="${esc(e.d)}">No se hizo</button>` : `<button class="x" data-del="${esc(e.id)}">Deshacer</button>`}</li>`;
const weekLog = ws => S.log.filter(e => e.t >= ws && e.t < ws + 7 * DAY);
function byTask(list) {
  const g = {};
  for (const e of list) { const k = e.n; const r = g[k] = g[k] || {n: e.n, x: 0, y: 0, xy: 0, cx: 0, cy: 0, cxy: 0}; r[e.who] += e.m; r['c' + e.who]++; }
  return Object.values(g).sort((a, b) => (b.x + b.y + b.xy) - (a.x + a.y + a.xy));
}
const vez = n => n === 1 ? '1 vez' : n + ' veces';
function taskSumRow(r) {
  const T = r.x + r.y + r.xy || 1, parts = [];
  if (r.y) parts.push(`<b style="color:var(--y)">${esc(S.h.y)} ${fmt(r.y)}</b> <small>(${vez(r.cy)})</small>`);
  if (r.x) parts.push(`<b style="color:var(--x)">${esc(S.h.x)} ${fmt(r.x)}</b> <small>(${vez(r.cx)})</small>`);
  if (r.xy) parts.push(`<b>Juntos ${fmt(r.xy)}</b> <small>(${vez(r.cxy)})</small>`);
  if (r.x && r.y && r.y < r.x) parts.unshift(parts.splice(1, 1)[0]);
  return `<li><div class="tsh"><b>${esc(r.n)}</b><span>${fmt(r.x + r.y + r.xy)}</span></div>
    <div class="bar thin"><span style="width:${r.x / T * 100}%;background:var(--x)"></span><span style="width:${r.xy / T * 100}%;background:var(--ink)"></span><span style="flex:1;background:${r.y ? 'var(--y)' : 'transparent'}"></span></div>
    <p class="tsp">${parts.join(' · ')}</p></li>`;
}
function viewHistory() {
  const ws = weekStart(Date.now()) - histOff * 7 * DAY, list = weekLog(ws), sums = weekSums(ws);
  const d0 = new Date(ws), d6 = addDays(d0, 6), oldest = S.log.length ? S.log[0].t : Date.now();
  const canOlder = ws - 7 * DAY + 7 * DAY > oldest && histOff < 9, label = histOff === 0 ? 'Esta semana' : histOff === 1 ? 'La semana pasada' : `Semana del ${d0.getDate()}/${d0.getMonth() + 1}`;
  let body = '';
  if (!list.length) body = '<p class="help">No hay nada apuntado esta semana.</p>';
  else if (histMode === 'tarea') body = `<ul class="tsum">${byTask(list).map(taskSumRow).join('')}</ul>`;
  else {
    const days = {}; for (const e of [...list].sort((a, b) => b.t - a.t)) { const k = ymd(new Date(e.t)); (days[k] = days[k] || []).push(e); }
    body = Object.entries(days).map(([k, es]) => { const d = new Date(k + 'T00:00:00'); return `<h3 class="rh">${DOWL[dow(d)]} ${d.getDate()}/${d.getMonth() + 1}</h3><ul class="hist">${es.map(histRow).join('')}</ul>`; }).join('');
  }
  return `<section class="band" style="padding-top:0"><div class="wrap"><details id="histd" class="histbox" ${histOpen ? 'open' : ''}>
    <summary><span><b>Lo hecho</b><small>${label} · ${list.length} tarea${list.length === 1 ? '' : 's'} · ${esc(S.h.x)} ${fmt(sums.x)} · ${esc(S.h.y)} ${fmt(sums.y)}</small></span></summary>
    <div class="wnav"><button class="btn ghost small" data-wk="1" ${canOlder ? '' : 'disabled'} aria-label="Semana anterior">‹</button><b>${label}<small>${d0.getDate()}/${d0.getMonth() + 1} – ${d6.getDate()}/${d6.getMonth() + 1}</small></b><button class="btn ghost small" data-wk="-1" ${histOff ? '' : 'disabled'} aria-label="Semana siguiente">›</button></div>
    ${seg('hm', [['tarea', 'Por tarea'], ['dia', 'Por día']], histMode)}
    <div class="histbody">${body}</div>
  </details></div></section>`;
}
function recapWeek() {
  const now = new Date(), d = dow(now);
  if (d === 6 && now.getHours() >= 20) return weekStart(Date.now());
  if (d === 0) return weekStart(Date.now()) - 7 * DAY;
  return null;
}
function viewRecap() {
  const ws = recapWeek(); if (ws === null) return '';
  const wk = ymd(new Date(ws)); if (store.get('balanza-recap') === wk) return '';
  const list = weekLog(ws); if (!list.length) return '';
  const sums = weekSums(ws), T = sums.x + sums.y, px = T ? Math.round(sums.x / T * 100) : 0, tasks = byTask(list);
  const topFor = w => tasks.filter(r => r[w] > 0).sort((a, b) => b[w] - a[w]).slice(0, 3).map(r => `${esc(r.n)} <b>${fmt(r[w])}</b> <small>(${vez(r['c' + w])})</small>`);
  const e = earned(ws), cardsTxt = !e.length ? 'Esta semana nadie gana cartas de favor.' : e[0].r === 'equilibrio' ? '¡Semana equilibrada! Ganáis una carta de favor cada uno.' : `${esc(S.h[e[0].o])} gana ${e[0].n} carta${e[0].n > 1 ? 's' : ''} de favor.`;
  const d0 = new Date(ws), d6 = addDays(d0, 6);
  return `<section class="band" style="padding-bottom:0"><div class="wrap"><div class="recap">
    <span class="glabel">Resumen de la semana · ${d0.getDate()}/${d0.getMonth() + 1} – ${d6.getDate()}/${d6.getMonth() + 1}</span>
    <div class="split"><span class="big" style="color:var(--x);font-size:34px">${esc(S.h.x)} ${fmt(sums.x)}</span><span class="big" style="color:var(--y);font-size:34px">${esc(S.h.y)} ${fmt(sums.y)}</span></div>
    <div class="bar"><span style="width:${px}%;background:var(--x)"></span><span style="flex:1;background:var(--y)"></span><i class="mark" style="left:calc(${S.h.target}% - 1px)"></i></div>
    <p class="help" style="margin:4px 0 12px">${px}% / ${100 - px}% · objetivo ${S.h.target}% / ${100 - S.h.target}%</p>
    <div class="people">${['x', 'y'].map(w => `<div><h3 style="color:${col(w)}">Lo que más hizo ${esc(S.h[w])}</h3><ul class="rtop">${topFor(w).map(x => `<li>${x}</li>`).join('') || '<li class="help">Nada esta semana</li>'}</ul></div>`).join('')}</div>
    <p class="preview" style="margin:12px 0">${cardsTxt}</p>
    <div class="row2"><button class="btn" data-act="recapopen" data-off="${Math.round((weekStart(Date.now()) - ws) / (7 * DAY))}">Ver tarea a tarea</button><button class="btn ghost" data-act="recapclose" data-wkk="${wk}">Cerrar</button></div>
  </div></div></section>`;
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
  return `${installBar()}
  <section class="band hero"><div class="wrap">
    <div class="top"><div><h1>La balanza de casa</h1><div class="sub">Semana del ${ws.getDate()}/${ws.getMonth() + 1} · objetivo ${esc(S.h.x)} ${T}% · ${esc(S.h.y)} ${100 - T}%</div></div>
    <div class="topbtns"><button class="me" data-act="who">${me ? `<i style="background:${col(me)}"></i>Soy ${esc(S.h[me])}` : 'Elige quién eres'}</button><button class="me" data-act="settings">Ajustes</button></div></div>
    ${viewVacation()}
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
  ${viewRecap()}
  <section class="band housetoday"><div class="wrap"><h2>La casa hoy</h2><div class="games">${viewPet()}${viewCursed(cursed())}</div></div></section>
  ${viewAgenda()}
  ${viewRoutine()}
  <section class="band" style="padding-top:0"><div class="wrap">
    <div class="bar-row"><h2 style="margin:0">Apunta lo que acabas de hacer</h2></div>
    <div class="tsearch"><input id="qs" type="search" placeholder="Buscar tarea…" value="${esc(taskQuery)}" autocomplete="off" aria-label="Buscar tarea"></div>
    <div id="taskgrid">${viewTaskGroups()}</div>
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
  ${viewHistory()}
  <section class="band" style="padding-top:0"><div class="wrap"><button class="btn ghost" data-act="settings" style="width:100%">Ajustes</button></div></section>
  ${me ? '' : `<div class="modal"><div><h2>¿Quién eres?</h2><p class="note">Se recuerda en este móvil. Puedes cambiarlo arriba.</p><div class="row2" style="margin-top:18px"><button class="btn" style="background:var(--x)" data-me="x">${esc(S.h.x)}</button><button class="btn" style="background:var(--y)" data-me="y">${esc(S.h.y)}</button></div></div></div>`}`;
}
let sheet = null;
const r5 = v => Math.max(5, Math.round(v / 5) * 5);
function viewSheet() {
  if (!sheet || !S) return '';
  const stepper = `<div class="stepper"><button class="btn ghost" data-step="-5" aria-label="5 minutos menos">−5</button><label><input id="shm" type="number" min="1" max="300" inputmode="numeric" value="${sheet.m}" aria-label="Minutos"><span>min</span></label><button class="btn ghost" data-step="5" aria-label="5 minutos más">+5</button></div>`;
  if (sheet.type === 'edit') return `<div class="modal sheetwrap"><div class="sheet"><h2>${esc(sheet.n)}</h2><p class="help">Cambia los minutos que se apuntaron.</p>${stepper}
    <div class="row2"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn" data-act="sheetok">Guardar</button></div></div></div>`;
  const k = sheet.type === 'asg' ? rById((S.asg.find(a => a.id === sheet.id) || {}).r) : S.tasks.find(x => x.id === sheet.id); if (!k) return '';
  const c = cursed(), cursedHere = sheet.type !== 'asg' && c && c.t.id === k.id;
  const opts = [['Rápido', r5(k.m * 0.5)], ['Normal', k.m], ['A fondo', r5(k.m * 2)]];
  return `<div class="modal sheetwrap"><div class="sheet"><h2>${esc(k.n)}</h2><p class="help">¿Cuánto has tardado?</p>
    <div class="opts">${opts.map(([l, m]) => `<button class="opt ${sheet.m === m ? 'on' : ''}" data-pick="${m}"><b>${l}</b><span>${m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 : '') : m + ' min'}</span></button>`).join('')}</div>
    <p class="help" style="margin:12px 0 6px">O pon los minutos exactos:</p>${stepper}
    ${cursedHere ? `<p class="cursednote">Es la tarea maldita: cuenta el doble, <b>${sheet.m * 2} min</b>.</p>` : ''}
    <label class="check"><input type="checkbox" id="shj" ${sheet.joint ? 'checked' : ''}> Lo hemos hecho juntos</label>
    <div class="row2"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn" data-act="sheetok">Apuntar</button></div></div></div>`;
}
function sheetOk() {
  const inp = document.getElementById('shm'); if (inp) sheet.m = Math.max(1, Math.min(300, Math.round(+inp.value || sheet.m)));
  const sh = sheet; sheet = null;
  if (sh.type === 'edit') {
    const e = S.log.find(x => x.id === sh.id); if (e) e.m = sh.m; render();
    mutate('set_log_minutes', {p_key: KEY, p_id: sh.id, p_minutes: sh.m}, 'Minutos cambiados'); return;
  }
  if (sh.type === 'asg') {
    const a = S.asg.find(x => x.id === sh.id), r = a && rById(a.r); if (!r || !me) { render(); return; }
    const jEl = document.getElementById('shj'), who = jEl && jEl.checked ? 'xy' : me;
    S.log.push({id: 'tmp', t: Date.now(), who, n: r.n, m: sh.m, k: r.k, a: a.id}); confetti(); render();
    mutate('done_assignment', {p_key: KEY, p_id: a.id, p_who: who, p_minutes: sh.m}, (who !== 'xy' && who !== a.who ? '¡Cubriste a ' + S.h[a.who] + '! ' : CHEERS[Math.floor(Math.random() * CHEERS.length)] + ' ') + '+' + sh.m + ' min'); return;
  }
  const k = S.tasks.find(x => x.id === sh.id); if (!k || !me) { render(); return; }
  { const today = ymd(new Date()), wk = wkOf(Date.now());
    const match = (S.asg || []).find(a => a.w === wk && !asgLog(a) && (!a.day || a.day === today) && rById(a.r) && norm(rById(a.r).n) === norm(k.n));
    if (match) { sheet = {type: 'asg', id: match.id, m: sh.m}; const jEl = document.getElementById('shj'); sheetOk.joint = jEl && jEl.checked; return sheetOk(); } }
  const jEl = document.getElementById('shj'), joint = jEl ? jEl.checked : sh.joint;
  const who = joint ? 'xy' : me, c = cursed(), mult = c && c.t.id === k.id ? 2 : 1;
  S.log.push({id: 'tmp', t: Date.now(), who, n: k.n, m: sh.m * mult, k: k.k, g: mult === 2 ? 'maldita' : null});
  together = false; confetti(); if (mult === 2) confetti(); render();
  mutate('add_log', {p_key: KEY, p_task: k.id, p_who: who, p_mult: mult, p_minutes: sh.m}, (mult === 2 ? '¡Maldición rota! ' : CHEERS[Math.floor(Math.random() * CHEERS.length)] + ' ') + '+' + sh.m * mult + ' min');
}
function render() {
  { const j = document.getElementById('shj'); if (j && sheet) sheet.joint = j.checked; const mi = document.getElementById('shm'); if (mi && sheet && document.activeElement === mi) sheet.m = Math.max(1, Math.min(300, +mi.value || sheet.m)); }
  const keep = {sm: pick('sm'), more: document.querySelector('details.more')?.open};
  root.innerHTML = screen === 'welcome' ? viewWelcome() : screen === 'invite' ? viewInvite() : screen === 'offline' ? viewOffline() : screen === 'settings' && S ? viewSettings() : screen === 'main' && S ? viewMain() + viewSheet() : root.innerHTML;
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
  if (e.target.classList && e.target.classList.contains('sheetwrap')) { sheet = null; render(); return; }
  const t = e.target.closest('[data-wk],[data-adone],[data-aswap],[data-rrm],[data-pick],[data-step],[data-editm],[data-t],[data-del],[data-rm],[data-me],[data-act],[data-done],[data-rms],[data-ics],[data-target],[data-use],[data-donecard],[data-skip]');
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
  if (act === 'vacedit') { go('settings'); const c = document.getElementById('vacset'); if (c) c.scrollIntoView({block: 'start'}); return; }
  if (act === 'vacend') { const was = onVac(new Date()); t.disabled = true; vacation('end_vacation', {}, was ? '¡Bienvenidos a casa!' : 'Vacaciones canceladas').finally(() => { t.disabled = false; }); return; }
  if (t.dataset.skip) {
    const id = t.dataset.skip, d = t.dataset.d || ymd(new Date());
    S.log = S.log.filter(x => !(x.s === id && x.d === d)); (S.skips = S.skips || []).push({s: id, d}); render();
    mutate('skip_schedule', {p_key: KEY, p_id: id, p_date: d}, 'Vale, queda pendiente'); return;
  }
  if (t.dataset.donecard) {
    const c = (S.cards || []).find(x => x.id === t.dataset.donecard); if (!c || !me || c.o === me) return;
    c.done = Date.now(); if (c.fm) S.log.push({id: 'tmp', t: Date.now(), who: me, n: 'Favor: ' + c.kind, m: c.fm, k: 'h', g: 'favor'});
    confetti(); render();
    mutate('complete_card', {p_key: KEY, p_id: c.id, p_by: me}, '¡Favor cumplido!' + (c.fm ? ' +' + c.fm + ' min' : '')); return;
  }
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
  if (t.dataset.wk) { histOff = Math.max(0, Math.min(9, histOff + +t.dataset.wk)); histOpen = true; render(); return; }
  if (act === 'recapopen') { histOff = +t.dataset.off || 0; histMode = 'tarea'; histOpen = true; render(); const h = document.getElementById('histd'); if (h) h.scrollIntoView({behavior: reduced() ? 'auto' : 'smooth', block: 'start'}); return; }
  if (act === 'recapclose') { store.set('balanza-recap', t.dataset.wkk); render(); return; }
  if (t.dataset.adone) { if (!me) { render(); return; } const a = S.asg.find(x => x.id === t.dataset.adone), r = a && rById(a.r); if (r) { sheet = {type: 'asg', id: a.id, m: r.m, base: r.m, joint: false}; render(); } return; }
  if (t.dataset.aswap) { const a = S.asg.find(x => x.id === t.dataset.aswap); if (!a) return; a.who = a.who === 'x' ? 'y' : 'x'; render(); mutate('set_assignment_who', {p_key: KEY, p_id: a.id, p_who: a.who}, 'Ahora le toca a ' + S.h[a.who]); return; }
  if (t.dataset.rrm) { S.routine = S.routine.filter(x => x.id !== t.dataset.rrm); render(); (async () => { try { await rpc('remove_routine', {p_key: KEY, p_id: t.dataset.rrm}); ping(); toast('Quitada de la rutina'); } catch (er) { toast('No se ha guardado. ¿Hay conexión?'); } load(); })(); return; }
  if (act === 'replan') { replan('Semana repartida de nuevo'); return; }
  if (act === 'rtpl') {
    t.disabled = true; t.textContent = 'Creando la rutina…';
    (async () => { try { for (const [n, f, v, m] of ROUTINE_TPL) await rpc('add_routine', {p_key: KEY, p_n: n, p_freq: f, p_veces: v, p_m: m, p_k: 'h'}); S = await rpc('get_state', {p_key: KEY}); await replan('¡Rutina creada y repartida!'); } catch (er) { toast('No se ha podido crear. ¿Hay conexión?'); load(); } })();
    return;
  }
  if (t.dataset.pick) { sheet.m = +t.dataset.pick; render(); return; }
  if (t.dataset.step) { sheet.m = Math.max(1, Math.min(300, (sheet.m || 0) + +t.dataset.step)); render(); return; }
  if (act === 'close') { sheet = null; render(); return; }
  if (act === 'sheetok') { sheetOk(); return; }
  if (t.dataset.editm) { const e = S.log.find(x => x.id === t.dataset.editm); if (e) { sheet = {type: 'edit', id: e.id, m: e.m, base: e.m, n: e.n}; render(); } return; }
  if (t.dataset.t) {
    if (!me) { render(); return; }
    const k = S.tasks.find(x => x.id === t.dataset.t); if (!k) return;
    sheet = {type: 'log', id: k.id, m: k.m, base: k.m, joint: together || !!k.j}; render();
    return;
  }
  if (t.dataset.del && t.dataset.del !== 'tmp') { S.log = S.log.filter(x => x.id !== t.dataset.del); render(); mutate('delete_log', {p_key: KEY, p_id: t.dataset.del}, 'Deshecho'); return; }
  if (t.dataset.rm) { S.tasks = S.tasks.filter(x => x.id !== t.dataset.rm); render(); mutate('remove_task', {p_key: KEY, p_id: t.dataset.rm}); return; }
});
root.addEventListener('toggle', e => { const d = e.target; if (d.id === 'histd') histOpen = d.open; if (d.classList && d.classList.contains('tcat') && openCats) { if (d.open) openCats.add(d.dataset.cat); else openCats.delete(d.dataset.cat); } }, true);
root.addEventListener('change', e => {
  if (e.target.id === 'tog') together = e.target.checked;
  if (e.target.name === 'sm') { const c = e.target.value === 'cada'; document.getElementById('sdays').hidden = c; document.getElementById('severyL').hidden = !c; }
  if (e.target.name === 'hm') { histMode = e.target.value; histOpen = true; render(); return; }
  if (e.target.name === 'rf') { routineFilter = e.target.value; render(); return; }
  if (e.target.name === 'rfq') { const l = document.getElementById('rvL'); if (l) l.hidden = e.target.value !== 'semana'; return; }
  if (e.target.dataset.rtm) { const r = rById(e.target.dataset.rtm); if (r) r.m = +e.target.value; render(); mutate('set_routine', {p_key: KEY, p_id: e.target.dataset.rtm, p_m: +e.target.value, p_pref_who: null, p_pref: null}, 'Guardado'); return; }
  if (e.target.dataset.rpref) { const r = rById(e.target.dataset.rpref); if (r && me) r[me === 'x' ? 'px' : 'py'] = +e.target.value; render(); mutate('set_routine', {p_key: KEY, p_id: e.target.dataset.rpref, p_m: null, p_pref_who: me, p_pref: +e.target.value}, 'Preferencia guardada'); return; }
  if (e.target.dataset.tm) { const k = S.tasks.find(x => x.id === e.target.dataset.tm); if (k) k.m = +e.target.value; render(); mutate('set_task_minutes', {p_key: KEY, p_id: e.target.dataset.tm, p_minutes: +e.target.value}, 'Tiempo normal guardado'); return; }
  if (e.target.dataset.own) { const s = S.sched.find(x => x.id === e.target.dataset.own); if (s) s.owner = e.target.value; render(); mutate('set_schedule_owner', {p_key: KEY, p_id: e.target.dataset.own, p_owner: e.target.value}, 'Guardado'); }
  if (e.target.id === 'tg') setTarget(+e.target.value);
});
root.addEventListener('input', e => {
  if (e.target.id === 'qs') { taskQuery = e.target.value; const g = document.getElementById('taskgrid'); if (g) g.innerHTML = viewTaskGroups(); return; }
  if (e.target.id === 'shm' && sheet) { sheet.m = Math.max(1, Math.min(300, Math.round(+e.target.value || 0))) || sheet.m; document.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', +b.dataset.pick === sheet.m)); const cn = document.querySelector('.cursednote b'); if (cn) cn.textContent = sheet.m * 2 + ' min'; return; } if (e.target.id === 'tg') document.getElementById('tv').innerHTML = `<span style="color:var(--x)">${esc(S.h.x)} ${e.target.value}%</span> · <span style="color:var(--y)">${esc(S.h.y)} ${100 - e.target.value}%</span>`; });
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
  if (id === 'vacf') {
    const a = document.getElementById('va') ? v('va') : null, b = v('vb') || null, had = !!vacNext();
    if (b && b < (a || ymd(new Date()))) { toast('El último día no puede ser antes del primero'); return; }
    const btn = e.target.querySelector('button'); btn.disabled = true;
    await vacation('start_vacation', {p_from: a, p_to: b}, had ? 'Fechas guardadas' : 'Modo vacaciones listo'); btn.disabled = false;
  }
  if (id === 'pet') { S.h.pet = v('pn') || S.h.pet; render(); mutate('set_pet', {p_key: KEY, p_name: S.h.pet}, 'Nombre guardado'); }
  if (id === 'names') { S.h.x = v('nx') || S.h.x; S.h.y = v('ny') || S.h.y; render(); mutate('update_settings', {p_key: KEY, p_x: S.h.x, p_y: S.h.y, p_target: S.h.target}, 'Nombres guardados'); }
  if (id === 'addR') {
    const f = pick('rfq') || 'semana';
    try { await rpc('add_routine', {p_key: KEY, p_n: v('rn'), p_freq: f, p_veces: f === 'semana' ? +v('rv') : 1, p_m: +v('rm') || 20, p_k: 'h'}); S = await rpc('get_state', {p_key: KEY}); await replan('Añadida y repartida'); }
    catch (er) { toast('No se ha guardado. ¿Hay conexión?'); }
  }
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
