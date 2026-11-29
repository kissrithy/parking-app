/* ==========================================================================
   app.js — តក្កវិជ្ជាកម្មវិធីគ្រប់គ្រងចំណតផ្ញើម៉ូតូ និងឡាន
   --------------------------------------------------------------------------
   ផ្នែក៖
     ១. ការកំណត់ដើម និងស្ថានភាព (Config & State)
     ២. មុខងារជំនួយ (Helpers) — ទ្រង់ទ្រាយលុយ ម៉ោង រយៈពេល
     ៣. ការគណនាតម្លៃផ្ញើ — fee()
     ៤. ការរក្សាទុកទិន្នន័យ — PostgreSQL (Supabase) + Login ឬ localStorage
     ៥. Toast និង Dialog
     ៦. ការបង្ហាញ (Render)
     ៧. ព្រឹត្តិការណ៍ (Events) — ទទួលចូល / ចេញ / លុប / ការកំណត់
     ៨. ការប្តូរផ្ទាំង (Routing) និងចាប់ផ្តើមកម្មវិធី

   ទម្រង់ទិន្នន័យសំបុត្រមួយ (ticket)៖
   {
     id:     'M29-4821-lx3k2a',  // លេខសម្គាល់មិនជាន់គ្នា
     code:   'M29-4821',         // លេខសំបុត្រឲ្យភ្ញៀវ (M=ម៉ូតូ, C=ឡាន + ថ្ងៃទី + លេខចៃដន្យ)
     type:   'moto' | 'car',
     plate:  '2AB-1234',         // ផ្លាកលេខ (អាចទទេ)
     note:   'Dream ខ្មៅ',        // កំណត់សម្គាល់
     inAt:   1764405120000,      // ពេលចូល (milliseconds)
     outAt:  1764412320000,      // ពេលចេញ (មានតែពេល status='out')
     status: 'in' | 'out',       // in = កំពុងផ្ញើ, out = បានចេញ
     fee:    2000,               // ប្រាក់បានបង់ (រៀល)
     lost:   false               // បាត់សំបុត្រ?
   }
   ========================================================================== */
(() => {
'use strict';

/* ---------- ១. ការកំណត់ដើម និងស្ថានភាព ---------- */

// តម្លៃគំរូ (កែបានក្នុងផ្ទាំង «ការកំណត់»)
//   slots = ចំណុះ, base = តម្លៃដំបូង, hours = សម្រាប់ប៉ុន្មានម៉ោង,
//   extra = តម្លៃម៉ោងបន្ថែម, cap = អតិបរមា/២៤ម៉ោង (0 = គ្មាន), lost = ពិន័យបាត់សំបុត្រ
const DEF = {
  moto: { slots: 200, base: 1000, hours: 4, extra: 500,  cap: 5000,  lost: 10000 },
  car:  { slots: 40,  base: 3000, hours: 2, extra: 1000, cap: 20000, lost: 30000 }
};
const NAME = { moto: 'ម៉ូតូ', car: 'ឡាន' };
const FIELD_LABEL = {
  slots: 'ចំណុះ (កន្លែង)',
  base:  'តម្លៃដំបូង (៛)',
  hours: 'សម្រាប់ (ម៉ោង)',
  extra: 'ម៉ោងបន្ថែម (៛/ម៉ោង)',
  cap:   'អតិបរមា/ថ្ងៃ (៛, 0=គ្មាន)',
  lost:  'ពិន័យបាត់សំបុត្រ (៛)'
};
const LOCAL_KEY = 'parking-km-v1';   // ឈ្មោះកន្លែងរក្សាទុកក្នុង localStorage

// ស្ថានភាពទាំងមូលរបស់កម្មវិធី
const S = {
  t: new Map(),               // សំបុត្រទាំងអស់៖ id → ticket
  cfg: structuredClone(DEF),  // តម្លៃបច្ចុប្បន្ន
  mode: 'wait',               // 'wait' = កំពុងភ្ជាប់/Login, 'db' = PostgreSQL, 'local' = browser
  started: false,             // បានទាញទិន្នន័យក្រោយ Login ហើយឬនៅ
  type: 'moto',               // ប្រភេទដែលកំពុងជ្រើសពេលទទួលចូល
  sel: null,                  // id សំបុត្រដែលកំពុងគិតប្រាក់
  pt: ''                      // តម្រងតារាង ('' / 'moto' / 'car')
};
let sb = null;                // Supabase client (PostgreSQL) — មានតែពេល config.js បំពេញ
let undoFn = null, toastTimer = null, dialogFn = null;

/* ---------- ២. មុខងារជំនួយ ---------- */
const $ = sel => document.querySelector(sel);

// ការពារ XSS៖ បំប្លែងតួអក្សរពិសេសមុនដាក់ចូល HTML
const esc = v => String(v ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// បញ្ចូលការកំណត់ជាមួយតម្លៃដើម (ការពារលេខខុស ឬបាត់)
const mergeCfg = c => {
  const o = structuredClone(DEF);
  for (const k in o) for (const f in o[k]) {
    const v = Number(c?.[k]?.[f]);
    if (Number.isFinite(v) && v >= 0) o[k][f] = v;
  }
  return o;
};

const money = n => Math.round(n).toLocaleString('en-US') + ' ៛';               // 2000 → "2,000 ៛"
const p2    = n => String(n).padStart(2, '0');                                  // 5 → "05"
const tm    = t => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };       // "15:42"
const dt    = t => { const d = new Date(t); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); }; // "29/11/2026"
const dkey  = t => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }; // "2026-11-29"

// រយៈពេល៖ 93 នាទី → "1ម៉ោង 33នាទី"
const dur = ms => {
  const m = Math.max(0, Math.floor(ms / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return (d ? d + 'ថ្ងៃ ' : '') + (h % 24 ? (h % 24) + 'ម៉ោង ' : '') + (m % 60) + 'នាទី';
};

// សម្រួលអត្ថបទសម្រាប់ស្វែងរក៖ "2ab-1234" → "2AB1234"
const norm = s => String(s || '').toUpperCase().replace(/[\s\-.]/g, '');

const all    = () => [...S.t.values()];
const parked = () => all().filter(o => o.status === 'in').sort((a, b) => b.inAt - a.inAt);

// រូប icon ម៉ូតូ/ឡាន ក្នុងប្រអប់តូច
const vIcon = (t, cls = 'av') => `<span class="${cls}"><svg><use href="#i-${t === 'car' ? 'car' : 'moto'}"/></svg></span>`;
const emptyBox = (msg, t = 'car') => `<div class="empty"><svg><use href="#i-${t}"/></svg>${msg}</div>`;

/* ---------- ៣. ការគណនាតម្លៃផ្ញើ ----------
   ច្បាប់៖
   • ក្នុង «hours» ម៉ោងដំបូង        → base
   • លើសពីនោះ                       → base + (ម៉ោងលើស បង្គត់ឡើង) × extra
   • បើមាន cap៖ ថ្ងៃពេញនីមួយៗ = cap, ម៉ោងសល់ គិតដូចខាងលើ តែមិនលើស cap
   • បាត់សំបុត្រ                     → បូក lost
   ឧទាហរណ៍ម៉ូតូ៖ ៣ម៉ោង = 1,000 · ៦ម៉ោង = 2,000 · ២៦ម៉ោង = 5,000 + 1,000 = 6,000 */
function fee(type, ms, lost) {
  const c = S.cfg[type];
  const hours = Math.max(ms, 0) / 36e5;                // ms → ម៉ោង

  const oneDay = x => x <= c.hours
    ? c.base
    : c.base + Math.ceil(x - c.hours - 1e-9) * c.extra;  // 1e-9 ការពារកំហុសទសភាគ

  let f;
  if (c.cap > 0) {
    const days = Math.floor(hours / 24);
    const rest = hours - days * 24;
    // បើផ្ញើគ្រប់ថ្ងៃពេញល្មម (សល់ < 1 នាទី) មិនគិតម៉ោងសល់ទេ
    f = days * c.cap + (days && rest < 1 / 60 ? 0 : Math.min(c.cap, oneDay(rest)));
  } else {
    f = oneDay(hours);
  }
  return f + (lost ? c.lost : 0);
}

/* ---------- ៤. ការរក្សាទុកទិន្នន័យ — PostgreSQL (Supabase) ----------
   • បើមាន supabaseUrl + supabaseAnonKey ក្នុង js/config.js → ប្រើ PostgreSQL
     - បុគ្គលិកត្រូវ Login (email + ពាក្យសម្ងាត់) ដែលបង្កើតក្នុង Supabase
     - ទិន្នន័យចែករំលែកគ្រប់ឧបករណ៍ និងធ្វើបច្ចុប្បន្នភាពភ្លាមៗ (Realtime)
   • បើគ្មាន → ប្រើ localStorage (ទិន្នន័យនៅតែក្នុង browser នេះ)

   តារាង PostgreSQL (មើល supabase/schema.sql)៖
     tickets  (id, code, type, plate, note, in_at, out_at, status, fee, lost, ...)
     settings (id = 1, data jsonb)  */

const CFG = window.PARKING_CONFIG || {};

function note(msg) { $('#note').textContent = msg || ''; }
function setMode(txt, online) { $('#mode').textContent = txt; $('#dot').classList.toggle('off', !online); }

function fail(e) {
  const m = String(e?.message || e || '');
  const why = /JWT|auth|permission|policy/i.test(m) ? 'សូម Login ម្ដងទៀត ឬគ្មានសិទ្ធិ'
            : /fetch|network/i.test(m)             ? 'មិនមានអ៊ីនធឺណិត'
            : m || 'បញ្ហាមិនស្គាល់';
  note('មិនអាចរក្សាទុកក្នុង PostgreSQL បានទេ៖ ' + why);
}

// បំប្លែងរវាងទម្រង់ JavaScript (ms) និងជួរ PostgreSQL (timestamptz)
const toRow = o => ({
  id: o.id, code: o.code, type: o.type,
  plate: o.plate || null, note: o.note || null,
  in_at: new Date(o.inAt).toISOString(),
  out_at: o.outAt ? new Date(o.outAt).toISOString() : null,
  status: o.status, fee: Math.round(o.fee || 0), lost: !!o.lost
});
const fromRow = r => ({
  id: r.id, code: r.code, type: r.type,
  plate: r.plate || '', note: r.note || '',
  inAt: Date.parse(r.in_at),
  outAt: r.out_at ? Date.parse(r.out_at) : null,
  status: r.status, fee: r.fee || 0, lost: !!r.lost
});

function saveLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ t: all(), cfg: S.cfg })); } catch (e) { /* browser បិទ storage */ }
}
function loadLocal() {
  try {
    const j = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    if (j) {
      (j.t || []).forEach(o => o && o.id && S.t.set(o.id, o));
      S.cfg = mergeCfg(j.cfg);
    }
  } catch (e) { /* ទិន្នន័យខូច — ចាប់ផ្តើមទទេ */ }
}

// រក្សាទុក ឬកែសំបុត្រមួយ — បង្ហាញលើអេក្រង់ភ្លាមសិន រួចទើបផ្ញើទៅ PostgreSQL
async function put(o) {
  S.t.set(o.id, o);
  render();
  if (sb) {
    const { error } = await sb.from('tickets').upsert(toRow(o));
    if (error) fail(error);
  } else saveLocal();
}
// លុបសំបុត្រមួយ
async function del(id) {
  S.t.delete(id);
  render();
  if (sb) {
    const { error } = await sb.from('tickets').delete().eq('id', id);
    if (error) fail(error);
  } else saveLocal();
}
// រក្សាទុកការកំណត់តម្លៃ
async function saveCfg() {
  render();
  if (sb) {
    const { error } = await sb.from('settings').upsert({ id: 1, data: S.cfg, updated_at: new Date().toISOString() });
    if (error) fail(error);
  } else saveLocal();
}

function useLocalMode(msg) {
  S.mode = 'local';
  loadLocal();
  setMode('ក្នុងឧបករណ៍នេះ', false);
  note(msg || 'មិនទាន់ភ្ជាប់ PostgreSQL — ទិន្នន័យរក្សាទុកតែក្នុង browser នេះ។ បំពេញ js/config.js ដើម្បីភ្ជាប់។');
  render();
}

// ទាញទិន្នន័យពី PostgreSQL៖ យានកំពុងផ្ញើទាំងអស់ + សំបុត្រ ៩០ ថ្ងៃចុងក្រោយ + ការកំណត់
async function loadServer() {
  setMode('កំពុងទាញទិន្នន័យ...', false);
  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const [parkedQ, recentQ, cfgQ] = await Promise.all([
    sb.from('tickets').select('*').eq('status', 'in'),
    sb.from('tickets').select('*').gte('in_at', since).order('in_at', { ascending: false }).limit(5000),
    sb.from('settings').select('data').eq('id', 1).maybeSingle()
  ]);
  const err = parkedQ.error || recentQ.error || cfgQ.error;
  if (err) { fail(err); setMode('មានបញ្ហា', false); return; }

  const m = new Map();
  for (const r of [...recentQ.data, ...parkedQ.data]) m.set(r.id, fromRow(r));
  S.t = m;
  if (cfgQ.data) S.cfg = mergeCfg(cfgQ.data.data);
  S.mode = 'db';
  note('');
  render();
  if (location.hash === '#settings') renderSettings();
}

// Realtime៖ ពេលឧបករណ៍ផ្សេងបន្ថែម/កែ/លុប → អេក្រង់នេះធ្វើបច្ចុប្បន្នភាពភ្លាម
function subscribe() {
  sb.channel('parking-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, p => {
      if (p.eventType === 'DELETE') S.t.delete(p.old.id);
      else S.t.set(p.new.id, fromRow(p.new));
      render();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, p => {
      if (p.new && p.new.data) { S.cfg = mergeCfg(p.new.data); render(); }
    })
    .subscribe(status => {
      if (status === 'SUBSCRIBED') setMode('PostgreSQL · Realtime', true);
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setMode('Realtime ផ្ដាច់ — ចុច F5', false);
    });
}

// ផ្ទាំង Login
function showLogin(show) {
  $('#login').classList.toggle('hide', !show);
  $('#logout').classList.toggle('hide', show);
  if (show) { setTimeout(() => $('#lEmail').focus(), 50); }
}
$('#fLogin').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#lBtn');
  btn.disabled = true; $('#lErr').textContent = '';
  const { error } = await sb.auth.signInWithPassword({
    email: $('#lEmail').value.trim(),
    password: $('#lPass').value
  });
  btn.disabled = false;
  if (error) $('#lErr').textContent = /invalid/i.test(error.message)
    ? 'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ'
    : 'Login មិនបាន៖ ' + error.message;
};
$('#logout').onclick = () => ask('ចាកចេញពីគណនី?', () => sb.auth.signOut());

// ចាប់ផ្តើម៖ ពិនិត្យ config → បង្កើត client → រង់ចាំ Login
async function start() {
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) { useLocalMode(); return; }
  if (!window.supabase || !window.supabase.createClient) {
    useLocalMode('ផ្ទុកបណ្ណាល័យ Supabase មិនបាន (គ្មានអ៊ីនធឺណិត?) — កំពុងប្រើ browser នេះជំនួស។');
    return;
  }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
  S.mode = 'wait';
  render();

  // INITIAL_SESSION / SIGNED_IN / SIGNED_OUT
  sb.auth.onAuthStateChange((event, session) => {
    if (session && !S.started) {
      S.started = true;
      $('#who').textContent = session.user.email;
      showLogin(false);
      // រង់ចាំបន្តិច ដើម្បីកុំហៅ Supabase ពីក្នុង callback ផ្ទាល់
      setTimeout(() => { loadServer(); subscribe(); }, 0);
    } else if (!session) {
      S.started = false;
      sb.removeAllChannels();
      S.t = new Map(); S.sel = null;
      $('#who').textContent = '';
      setMode('សូម Login', false);
      render();
      showLogin(true);
    }
  });
}

/* ---------- ៥. Toast និង Dialog ---------- */

// សារលេចឡើង ៨ វិនាទី; បើមាន fn → បង្ហាញប៊ូតុង «មិនធ្វើវិញ»
function toast(msg, fn) {
  $('#tmsg').textContent = msg;
  undoFn = fn;
  $('#undo').classList.toggle('hide', !fn);
  $('#toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').classList.remove('on'); undoFn = null; }, 8000);
}
$('#undo').onclick = () => { if (undoFn) undoFn(); undoFn = null; $('#toast').classList.remove('on'); };

// ប្រអប់បញ្ជាក់ (ជំនួស confirm())
function ask(msg, fn) { $('#dmsg').textContent = msg; dialogFn = fn; $('#dlg').classList.add('on'); $('#dok').focus(); }
$('#dok').onclick = () => { $('#dlg').classList.remove('on'); if (dialogFn) dialogFn(); dialogFn = null; };
$('#dno').onclick = () => { $('#dlg').classList.remove('on'); dialogFn = null; };

/* ---------- ៦. ការបង្ហាញ (Render) ---------- */

function render() {
  renderStats();
  renderSearch();
  renderReceipt();
  renderParked();
  if (location.hash === '#report') renderReport();
}

// រង្វង់ភាគរយ៖ គូរដោយ stroke-dasharray (ប្រវែងពណ៌ = ភាគរយ × បរិមាត្រ)
function ring(n, cap) {
  const p = Math.min(1, n / (cap || 1));
  const L = 2 * Math.PI * 24;                         // បរិមាត្ររង្វង់ r=24
  const color = p >= 0.9 ? 'var(--red)' : 'var(--yel)';  // ≥ 90% → ក្រហម
  return `<div class="ring"><svg viewBox="0 0 58 58">
    <circle cx="29" cy="29" r="24" fill="none" stroke="var(--soft)" stroke-width="7"/>
    <circle cx="29" cy="29" r="24" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"
            stroke-dasharray="${(p * L).toFixed(1)} ${L.toFixed(1)}"/>
  </svg><em>${Math.round(p * 100)}%</em></div>`;
}

// កាតស្ថិតិ ៤ នៅខាងលើតុបញ្ជរ
function renderStats() {
  const p = parked(), now = Date.now(), today = dkey(now);
  const count = t => p.filter(o => o.type === t).length;
  const outsToday = all().filter(o => o.status === 'out' && dkey(o.outAt) === today);
  const revenue = outsToday.reduce((s, o) => s + (o.fee || 0), 0);
  const insToday = all().filter(o => dkey(o.inAt) === today).length;

  const occCard = t => {
    const n = count(t), c = S.cfg[t].slots;
    return `<div class="k">${ring(n, c)}<div class="tx"><span>${NAME[t]} កំពុងផ្ញើ</span>
      <b class="num">${n}<small> / ${c}</small></b><small>${n >= c ? 'ពេញហើយ' : 'នៅទំនេរ ' + (c - n)}</small></div></div>`;
  };
  $('#stats').innerHTML =
    occCard('moto') + occCard('car') +
    `<div class="k"><div class="ico"><svg><use href="#i-cash"/></svg></div><div class="tx"><span>ចំណូលថ្ងៃនេះ</span>
      <b class="num">${money(revenue)}</b><small>${outsToday.length} គ្រឿងបានបង់</small></div></div>` +
    `<div class="k"><div class="ico"><svg><use href="#i-in"/></svg></div><div class="tx"><span>ចូលថ្ងៃនេះ</span>
      <b class="num">${insToday}</b><small>គ្រឿង</small></div></div>`;
  $('#clock').textContent = dt(now) + ' · ' + tm(now);
}

// លទ្ធផលស្វែងរក (អតិបរមា ៦)
function renderSearch() {
  const q = norm($('#q').value), box = $('#res');
  if (!q) { box.innerHTML = ''; return; }
  const m = parked().filter(o => norm(o.code).includes(q) || norm(o.plate).includes(q)).slice(0, 6);
  box.innerHTML = m.length
    ? m.map(o => `<button type="button" data-sel="${esc(o.id)}">${vIcon(o.type)}
        <span class="m"><b class="num">${esc(o.code)}</b><span>${esc(o.plate) || 'គ្មានផ្លាកលេខ'}${o.note ? ' · ' + esc(o.note) : ''}</span></span>
        <span class="pill">${tm(o.inAt)}</span></button>`).join('')
    : emptyBox('រកមិនឃើញក្នុងចំណោមយានកំពុងផ្ញើ', 'moto');
}

// វិក្កយបត្រសម្រាប់សំបុត្រដែលបានជ្រើស
function renderReceipt() {
  const o = S.sel && S.t.get(S.sel), box = $('#rcpt');
  if (!o || o.status !== 'in') {
    box.innerHTML = (S.sel || $('#q').value) ? '' : emptyBox('វាយលេខសំបុត្រ ឬចុច «ចេញ» ក្នុងតារាងខាងក្រោម', 'moto');
    if (S.sel && !o) S.sel = null;
    return;
  }
  const lost = $('#lost')?.checked || false;   // រក្សាស្ថានភាព switch ពេល render ឡើងវិញ
  const ms = Date.now() - o.inAt;
  const f = fee(o.type, ms, lost);
  box.innerHTML = `<div class="rc">
    <div class="hd"><div class="vc">${vIcon(o.type)}<div><b>${esc(o.code)}</b><div class="mut">${NAME[o.type]}</div></div></div>
      <span class="pill ${ms > 864e5 ? 'red' : ''}">${dur(ms)}</span></div>
    <dl>
      <dt>ផ្លាកលេខ</dt><dd>${esc(o.plate) || '—'}</dd>
      ${o.note ? `<dt>សម្គាល់</dt><dd>${esc(o.note)}</dd>` : ''}
      <dt>ម៉ោងចូល</dt><dd class="num">${dt(o.inAt)} ${tm(o.inAt)}</dd>
      <dt>ម៉ោងចេញ</dt><dd class="num">${tm(Date.now())}</dd>
    </dl>
    <div class="total"><span>ត្រូវបង់</span><b>${money(f)}</b></div>
    <label class="sw">បាត់សំបុត្រ (+${money(S.cfg[o.type].lost)})<input type="checkbox" id="lost" ${lost ? 'checked' : ''}></label>
    <div class="act"><button class="go" type="button" id="doOut">ទទួលប្រាក់ និងឲ្យចេញ</button>
      <button class="ghost" type="button" id="cancel">បោះបង់</button></div>
  </div>`;
}

// តារាងយានកំពុងផ្ញើ (ត្រងតាមប្រភេទ និងអត្ថបទ)
function renderParked() {
  const type = S.pt, q = norm($('#pq').value), now = Date.now();
  const rows = parked().filter(o =>
    (!type || o.type === type) &&
    (!q || norm(o.code).includes(q) || norm(o.plate).includes(q) || norm(o.note).includes(q)));

  $('#pTitle').textContent = 'កំពុងផ្ញើ · ' + parked().length + ' គ្រឿង';

  if (S.mode === 'wait') { $('#parked').innerHTML = emptyBox('កំពុងផ្ទុកទិន្នន័យ...'); return; }
  if (!rows.length)      { $('#parked').innerHTML = emptyBox('មិនមានយានជំនិះកំពុងផ្ញើទេ'); return; }

  $('#parked').innerHTML = `<div class="scroll"><table class="stack">
    <thead><tr><th>សំបុត្រ</th><th>ផ្លាកលេខ / សម្គាល់</th><th>ចូល</th><th>រយៈពេល</th><th class="n">តម្លៃពេលនេះ</th><th class="n"></th></tr></thead>
    <tbody>${rows.map(o => {
      const ms = now - o.inAt;
      const sameDay = dt(o.inAt) === dt(now);
      return `<tr>
        <td><div class="vc">${vIcon(o.type)}<span class="cd">${esc(o.code)}</span></div></td>
        <td>${esc(o.plate) || '—'}${o.note ? `<div class="mut">${esc(o.note)}</div>` : ''}</td>
        <td class="num">${sameDay ? '' : dt(o.inAt).slice(0, 5) + ' '}${tm(o.inAt)}</td>
        <td><span class="pill ${ms > 864e5 ? 'red' : ''}">${dur(ms)}</span></td>
        <td class="n num"><b>${money(fee(o.type, ms))}</b></td>
        <td class="n"><button class="sm yel" data-sel="${esc(o.id)}">ចេញ</button></td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
}

// របាយការណ៍ចំណូលប្រចាំថ្ងៃ + ក្រាហ្វ ៧ ថ្ងៃ + តារាងកំណត់ត្រា
function renderReport() {
  const day = $('#day').value || dkey(Date.now());
  const outs = all().filter(o => o.status === 'out' && dkey(o.outAt) === day);
  const ins  = all().filter(o => dkey(o.inAt) === day);
  const rev  = t => outs.filter(o => !t || o.type === t).reduce((s, o) => s + (o.fee || 0), 0);

  const kpi = (icon, label, value, sub) =>
    `<div class="k"><div class="ico"><svg><use href="#i-${icon}"/></svg></div><div class="tx"><span>${label}</span><b class="num">${value}</b><small>${sub}</small></div></div>`;
  $('#kpis').innerHTML =
    kpi('cash', 'ចំណូលសរុប', money(rev()), outs.length + ' គ្រឿងបានបង់') +
    kpi('moto', 'ពីម៉ូតូ', money(rev('moto')), outs.filter(o => o.type === 'moto').length + ' គ្រឿង') +
    kpi('car',  'ពីឡាន',  money(rev('car')),  outs.filter(o => o.type === 'car').length + ' គ្រឿង') +
    kpi('in',   'ចូល / ចេញ', ins.length + ' / ' + outs.length, 'បាត់សំបុត្រ ' + outs.filter(o => o.lost).length);

  // ក្រាហ្វ៖ ៧ ថ្ងៃ បញ្ចប់នៅថ្ងៃដែលបានជ្រើស
  const base = new Date(day + 'T12:00:00'), days = [];
  for (let i = 6; i >= 0; i--) {
    const x = new Date(base); x.setDate(x.getDate() - i);
    const k = dkey(x);
    days.push([k, all().filter(o => o.status === 'out' && dkey(o.outAt) === k).reduce((s, o) => s + (o.fee || 0), 0)]);
  }
  const max = Math.max(1, ...days.map(x => x[1]));
  const short = v => v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : String(v);
  $('#bars').innerHTML = days.map(([k, v]) =>
    `<div class="col ${k === day ? 'cur' : ''}"><b>${short(v)}</b><i style="height:${(v / max * 130).toFixed(0)}px"></i><em>${k.slice(8)}/${k.slice(5, 7)}</em></div>`).join('');

  // តារាង៖ សំបុត្រដែលចូល ឬចេញនៅថ្ងៃនោះ (មិនស្ទួន)
  const rows = [...new Map([...ins, ...outs].map(o => [o.id, o])).values()].sort((a, b) => b.inAt - a.inAt);
  $('#hist').innerHTML = !rows.length ? emptyBox('មិនមានកំណត់ត្រាសម្រាប់ថ្ងៃនេះទេ') :
    `<div class="scroll"><table class="stack">
      <thead><tr><th>សំបុត្រ</th><th>ផ្លាកលេខ</th><th>ចូល</th><th>ចេញ</th><th>រយៈពេល</th><th class="n">បានបង់</th><th class="n"></th></tr></thead>
      <tbody>${rows.map(o => `<tr>
        <td><div class="vc">${vIcon(o.type)}<span class="cd">${esc(o.code)}</span></div></td>
        <td>${esc(o.plate) || '—'}</td>
        <td class="num">${dt(o.inAt).slice(0, 5)} ${tm(o.inAt)}</td>
        <td class="num">${o.outAt ? dt(o.outAt).slice(0, 5) + ' ' + tm(o.outAt) : '<span class="pill grn">នៅក្នុង</span>'}</td>
        <td>${o.outAt ? dur(o.outAt - o.inAt) : ''}</td>
        <td class="n num">${o.status === 'out' ? '<b>' + money(o.fee || 0) + '</b>' : ''}${o.lost ? '<div><span class="pill red">បាត់សំបុត្រ</span></div>' : ''}</td>
        <td class="n"><button class="sm ghost" data-del="${esc(o.id)}">លុប</button></td>
      </tr>`).join('')}</tbody></table></div>`;
}

// ទម្រង់ការកំណត់ + ឧទាហរណ៍តម្លៃ
function renderSettings() {
  $('#cfgBox').innerHTML = ['moto', 'car'].map(t => {
    const c = S.cfg[t];
    return `<div class="sec">
      <div class="vc" style="margin-bottom:4px">${vIcon(t)}<h2 style="font-size:17px">${NAME[t]}</h2></div>
      <div class="cfg">${Object.keys(FIELD_LABEL).map(f =>
        `<div><label for="c-${t}-${f}">${FIELD_LABEL[f]}</label>
         <input type="number" min="0" step="any" class="num" id="c-${t}-${f}" value="${c[f]}"></div>`).join('')}</div>
      <div class="prev">
        <span class="pill">១ម៉ោង = ${money(fee(t, 36e5))}</span>
        <span class="pill">៦ម៉ោង = ${money(fee(t, 6 * 36e5))}</span>
        <span class="pill">១ថ្ងៃ ២ម៉ោង = ${money(fee(t, 26 * 36e5))}</span>
      </div></div>`;
  }).join('');
}

/* ---------- ៧. ព្រឹត្តិការណ៍ (Events) ---------- */

// ជ្រើសម៉ូតូ / ឡាន
document.querySelectorAll('#types button').forEach(b => b.onclick = () => {
  S.type = b.dataset.t;
  document.querySelectorAll('#types button').forEach(x => x.classList.toggle('on', x === b));
  $('#plate').focus();
});

// តម្រងប្រភេទក្នុងតារាង
document.querySelectorAll('#pType button').forEach(b => b.onclick = () => {
  S.pt = b.dataset.v;
  document.querySelectorAll('#pType button').forEach(x => x.classList.toggle('on', x === b));
  renderParked();
});

// ទទួលចូល — ចេញសំបុត្រ
$('#fIn').onsubmit = e => {
  e.preventDefault();
  const plate = $('#plate').value.trim().toUpperCase().slice(0, 40);
  const nt = $('#nt').value.trim().slice(0, 80);
  const t = S.type;

  // ពិនិត្យ៖ ផ្លាកលេខស្ទួន និងចំណតពេញ
  if (plate && parked().some(o => norm(o.plate) === norm(plate))) { note('ផ្លាកលេខ ' + plate + ' កំពុងផ្ញើរួចហើយ — សូមពិនិត្យម្ដងទៀត។'); return; }
  if (parked().filter(o => o.type === t).length >= S.cfg[t].slots) { note('ចំណត' + NAME[t] + 'ពេញហើយ!'); return; }

  // បង្កើតលេខសំបុត្រមិនជាន់គ្នា៖ M/C + ថ្ងៃទី + លេខ ៤ ខ្ទង់
  const now = Date.now(), day = p2(new Date(now).getDate());
  let code;
  do { code = (t === 'moto' ? 'M' : 'C') + day + '-' + Math.floor(1000 + Math.random() * 9000); }
  while (parked().some(o => o.code === code));

  const ticket = { id: code + '-' + now.toString(36), code, type: t, plate, note: nt, inAt: now, status: 'in', fee: 0, lost: false };
  if (S.mode === 'db') note('');
  put(ticket);

  $('#plate').value = ''; $('#nt').value = ''; $('#plate').focus();

  // បង្ហាញសំបុត្រ
  const c = S.cfg[t];
  $('#stub').innerHTML = `<div class="stub new">
    <div class="top"><div><div class="lbl">សំបុត្រផ្ញើ${NAME[t]} · ប្រាប់លេខនេះឲ្យភ្ញៀវ</div><div class="code">${esc(code)}</div></div>
      <svg class="v"><use href="#i-${t}"/></svg></div>
    <div class="bt">
      <div><span class="lbl">ផ្លាកលេខ</span><b>${esc(plate) || '—'}</b></div>
      <div><span class="lbl">ម៉ោងចូល</span><b class="num">${tm(now)}</b></div>
      <div><span class="lbl">តម្លៃ</span><b class="num">${money(c.base)}/${c.hours}ម៉ោង</b></div>
    </div></div>`;

  toast('បានទទួល ' + code, () => { del(ticket.id); $('#stub').innerHTML = ''; });
};

// ចុចលើប៊ូតុងដែលបង្កើតដោយ JS (event delegation)
document.addEventListener('click', e => {
  // ជ្រើសសំបុត្រដើម្បីគិតប្រាក់
  const selBtn = e.target.closest('[data-sel]');
  if (selBtn) {
    S.sel = selBtn.dataset.sel;
    const o = S.t.get(S.sel);
    $('#q').value = o ? o.code : '';
    renderSearch(); renderReceipt();
    $('#q').scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  // លុបកំណត់ត្រា (របាយការណ៍)
  const delBtn = e.target.closest('[data-del]');
  if (delBtn) {
    const o = S.t.get(delBtn.dataset.del);
    if (o) ask('លុបកំណត់ត្រា ' + o.code + '? មិនអាចយកមកវិញបានទេ។', () => del(o.id));
    return;
  }
  // បោះបង់ការគិតប្រាក់
  if (e.target.id === 'cancel') { S.sel = null; $('#q').value = ''; renderSearch(); renderReceipt(); }

  // បញ្ជាក់ទទួលប្រាក់ និងឲ្យចេញ
  if (e.target.id === 'doOut') {
    const o = S.t.get(S.sel);
    if (!o) return;
    const lost = $('#lost').checked, now = Date.now();
    const f = fee(o.type, now - o.inAt, lost);
    put({ ...o, status: 'out', outAt: now, fee: f, lost });
    S.sel = null; $('#q').value = ''; renderSearch(); renderReceipt();
    toast(o.code + ' ចេញ · បានទទួល ' + money(f), () => put({ ...o }));   // មិនធ្វើវិញ = ដាក់សំបុត្រចាស់ត្រឡប់
  }
});

// ប្តូរ switch បាត់សំបុត្រ → គណនាតម្លៃឡើងវិញ
document.addEventListener('change', e => { if (e.target.id === 'lost') renderReceipt(); });

// ស្វែងរក៖ បើលេខសំបុត្រត្រូវគ្នាពិតប្រាកដ → បើកវិក្កយបត្រភ្លាម
$('#q').oninput = () => {
  renderSearch();
  const m = parked().filter(o => norm(o.code) === norm($('#q').value));
  S.sel = m.length === 1 ? m[0].id : null;
  renderReceipt();
};
$('#q').onkeydown = e => { if (e.key === 'Enter') { const b = $('#res [data-sel]'); if (b) b.click(); } };
$('#pq').oninput = renderParked;

// របាយការណ៍៖ ជ្រើសថ្ងៃ
$('#day').value = dkey(Date.now());
$('#day').onchange = renderReport;

// ចម្លង CSV ទៅ clipboard (បិទភ្ជាប់ក្នុង Excel / Google Sheets)
$('#csv').onclick = async () => {
  const day = $('#day').value;
  const rows = all().filter(o => dkey(o.inAt) === day || (o.outAt && dkey(o.outAt) === day));
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = [
    'ticket,type,plate,note,in,out,minutes,fee_riel,lost',
    ...rows.map(o => [
      o.code, o.type, o.plate, o.note,
      dt(o.inAt) + ' ' + tm(o.inAt),
      o.outAt ? dt(o.outAt) + ' ' + tm(o.outAt) : '',
      o.outAt ? Math.round((o.outAt - o.inAt) / 6e4) : '',
      o.status === 'out' ? o.fee : '',
      o.lost ? 'yes' : ''
    ].map(q).join(','))
  ].join('\n');
  try { await navigator.clipboard.writeText(csv); toast('បានចម្លង ' + rows.length + ' ជួរ — បិទភ្ជាប់ក្នុង Excel/Sheets'); }
  catch (e) { toast('មិនអាចចម្លងបានទេ'); }
};

// រក្សាទុកការកំណត់
$('#fCfg').onsubmit = e => {
  e.preventDefault();
  const n = {};
  for (const t of ['moto', 'car']) {
    n[t] = {};
    for (const f in FIELD_LABEL) n[t][f] = Number($(`#c-${t}-${f}`).value);
  }
  S.cfg = mergeCfg(n);
  saveCfg();
  renderSettings();
  toast('បានរក្សាទុកការកំណត់');
};

// តារាង → កាតលើទូរស័ព្ទ៖ ដាក់ឈ្មោះជួរឈរ (data-l) ឲ្យក្រឡានីមួយៗ
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0, p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document.body, { childList: true, subtree: true });

/* ---------- ៨. ការប្តូរផ្ទាំង និងចាប់ផ្តើម ---------- */
function route() {
  const views = ['#desk', '#report', '#settings'];
  const h = views.includes(location.hash) ? location.hash : '#desk';
  for (const v of views) $('#v-' + v.slice(1)).classList.toggle('hide', v !== h);
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === h));
  if (h === '#report') renderReport();
  if (h === '#settings') renderSettings();
}
window.addEventListener('hashchange', route);

// ធ្វើបច្ចុប្បន្នភាពរយៈពេល និងតម្លៃរៀងរាល់ ៣០ វិនាទី
setInterval(() => {
  renderStats();
  renderParked();
  if (S.sel && !document.activeElement?.closest('#rcpt')) renderReceipt();
}, 30000);

route();
render();
start();
})();
