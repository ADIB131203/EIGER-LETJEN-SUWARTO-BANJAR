'use strict';
/* EIGER BANJAR - inti aplikasi: utilitas, penyimpanan, antarmuka dasar. */
const App = { views: {}, acts: {}, vs: {}, data: {}, cfg: {}, period: { mode: 'month', v: '' } };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ---------- format ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = v => {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '').trim());
  return isFinite(x) ? x : 0;
};
const fmt = (n, d = 0) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d }).format(isFinite(n) ? n : 0);
const rp = n => (n < 0 ? '-' : '') + 'Rp ' + fmt(Math.abs(Math.round(n || 0)));
const rpS = n => {
  const a = Math.abs(n || 0), s = n < 0 ? '-' : '';
  if (a >= 1e9) return s + fmt(a / 1e9, 2) + ' M';
  if (a >= 1e6) return s + fmt(a / 1e6, 1) + ' jt';
  if (a >= 1e3) return s + fmt(a / 1e3, 0) + ' rb';
  return s + fmt(a);
};
const pc = (n, d = 1) => fmt(n, d) + '%';
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BLS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => {
  const m = String(s || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(NaN);
};
const addDays = (s, n) => { const d = pd(s); if (isNaN(d)) return ''; d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => { const da = pd(a), db = pd(b); return (isNaN(da) || isNaN(db)) ? 0 : Math.round((db - da) / 864e5); };
const dim = m => { const p = String(m || '').split('-').map(Number); return (p[0] && p[1] >= 1 && p[1] <= 12) ? new Date(p[0], p[1], 0).getDate() : 30; };
const fd = s => { if (!s) return '-'; const d = pd(s); return isNaN(d) ? '-' : d.getDate() + ' ' + BLS[d.getMonth()] + ' ' + d.getFullYear(); };
const fdl = s => { if (!s) return '-'; const d = pd(s); return isNaN(d) ? '-' : HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear(); };
const monthLabel = m => { const [y, mo] = String(m || '').split('-').map(Number); return (y && mo >= 1 && mo <= 12) ? BLN[mo - 1] + ' ' + y : (m || '-'); };
const sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);
const group = (a, f) => { const m = new Map(); for (const x of a) { const k = f(x); (m.get(k) || m.set(k, []).get(k)).push(x); } return m; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

/* ---------- penyimpanan lokal ---------- */
const DB = {
  get(k, d) { try { const v = localStorage.getItem('ebj.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    try { localStorage.setItem('ebj.' + k, JSON.stringify(v)); return true; }
    catch (e) { toast('Penyimpanan peramban penuh. Hapus data lama di Pengaturan.'); return false; }
  },
  del(k) { try { localStorage.removeItem('ebj.' + k); } catch (e) { } },
  keys() { const o = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('ebj.')) o.push(k.slice(4)); } return o; },
  size() { let n = 0; for (const k of DB.keys()) n += (localStorage.getItem('ebj.' + k) || '').length; return n; }
};
const IDB = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('IndexedDB tidak tersedia'));
      const req = indexedDB.open('ebj_db', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onsuccess = () => { this._db = req.result; res(this._db); };
      req.onerror = () => rej(req.error);
    });
  },
  async get(k) {
    try {
      const db = await this.open();
      return await new Promise((res, rej) => {
        const r = db.transaction('kv', 'readonly').objectStore('kv').get(k);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    } catch (e) { return null; }
  },
  async set(k, v) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  },
  async del(k) {
    try {
      const db = await this.open();
      return await new Promise((res, rej) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete(k);
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
      });
    } catch (e) { return false; }
  }
};

const DEF_CFG = {
  store: '', storeFull: '', site: '', head: '',
  mgr: '', regHead: '', depHead: '', witness: '', wa: '', formNo: 'REG-FRM-35', formRev: '0',
  excl: 'PAPER BAG, PACKING WAB', dispExcl: 'VOUCHER, ECO FRIENDLY SHOPPING BAG, DRAWSTRING BAG, DRAWSTING BAG', dispTarget: 95, coverDays: 14, theme: 'auto', umk: 0
};

App.load = function () {
  App.cfg = Object.assign({}, DEF_CFG, DB.get('cfg', {}));
  App.data.sales = DB.get('sales', []);
  App.data.inv = DB.get('inv', null);
  App.data.bc = DB.get('bc', {});
  App.data.names = DB.get('names', {});
  App.data.cat = DB.get('cat', {});
  App.data.imgs = DB.get('imgs', null);
  App.data.targets = DB.get('targets', {});
  App.data.notes = DB.get('notes', {});
  App.data.ovt = DB.get('ovt', { emps: [], recs: [] });
  App.data.promos = DB.get('promos', { list: [] });
  App.data.prices = DB.get('prices', {});
  App.data.shifts = DB.get('shifts', { staff: [], weeks: {}, checks: {} });
  App.data.meta = DB.get('meta', { files: [] });
  const p = DB.get('period', null);
  if (p) App.period = p;
  if (App.cfg.site && !App.cfg.branch) {
    const s = siteInfo(App.cfg.site);
    if (s) Object.assign(App.cfg, { branch: s.branch, reg: s.reg, prov: s.prov, store: App.cfg.store || s.short, storeFull: App.cfg.storeFull || s.full });
  }
};
App.loadAsync = async function () {
  const v = await IDB.get('imgs');
  if (v && (v._v === 2 || Object.keys(v).length)) { App.data.imgs = v; App.render(); }
};
/* ---------- master kode site ---------- */
const SITE_SHORT = { '2192': 'EIGER BANJAR' };
function siteInfo(code) {
  code = String(code || '').trim();
  const s = (typeof SITES !== 'undefined') && SITES[code];
  if (!s) return null;
  const raw = s[0];
  const rest = raw.replace(/^(ST\.?|SH|BAZ)\s+EG\s+/i, '').replace(/^EIGER STORE\s+/i, '').trim();
  const isStore = /^ST\.?\s+EG\s+|^EIGER STORE/i.test(raw);
  const isSis = /^SH\s+EG\s+/i.test(raw);
  return {
    code, raw, prov: s[1], branch: s[2], reg: s[3],
    short: SITE_SHORT[code] || ('EIGER ' + rest),
    full: isStore ? 'EIGER STORE ' + rest : isSis ? 'EIGER SHOP IN SHOP ' + rest : raw
  };
}
function siteSearch(q, lim = 8) {
  q = String(q || '').trim().toLowerCase();
  if (!q || typeof SITES === 'undefined') return [];
  const out = [];
  for (const k in SITES) {
    const s = SITES[k];
    if (k.startsWith(q) || (q.length >= 3 && (s[0] + ' ' + s[1] + ' ' + s[2]).toLowerCase().includes(q))) out.push(k);
    if (out.length >= lim) break;
  }
  return out;
}
App.applySite = function (code) {
  const s = siteInfo(code);
  if (!s) return false;
  Object.assign(App.cfg, { site: s.code, store: s.short, storeFull: s.full, branch: s.branch, reg: s.reg, prov: s.prov });
  App.saveCfg();
  return true;
};
App.storeName = () => (App.cfg.store || 'EIGER BANJAR').toUpperCase();
App.save = function (k) { DB.set(k, App.data[k]); };
App.saveCfg = function () { DB.set('cfg', App.cfg); };

/* ---------- antarmuka dasar ---------- */
const IC = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.7a3.5 3.5 0 010 6.6M18 14.8c2 .6 3.2 2.3 3.5 5.2"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5M12 16V7M16 16v-8"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  down: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  file: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><circle cx="7" cy="7" r="1.5"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200);
}
function openModal(html, wide) {
  const m = $('#modal');
  m.innerHTML = `<div class="panel ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  m.classList.add('open'); m.setAttribute('aria-hidden', 'false');
}
function closeModal() { const m = $('#modal'); m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); m.innerHTML = ''; }
const modalHead = (t) => `<div class="ph"><h2>${t}</h2><button class="x" data-act="closeModal" aria-label="Tutup">${ic('x')}</button></div>`;

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
/* sheets: [{name, rows:[[...]], widths:[..], merges:[...], autofilter:'A3:P42', numFmt:{...}}] */
function exportXlsx(sheets, file) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    if (s.widths) ws['!cols'] = s.widths.map(w => ({ wch: w }));
    if (s.merges) ws['!merges'] = s.merges.map(m => typeof m === 'string' ? XLSX.utils.decode_range(m) : m);
    if (s.autofilter) ws['!autofilter'] = { ref: s.autofilter };
    if (s.rowsH) ws['!rows'] = s.rowsH;
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, file);
}
const IMG_PFX = [
  ['@i/', 'https://id-live.slatic.net/p/'],
  ['@s/', 'https://sg-live-01.slatic.net/p/'],
  ['@g/', 'https://lh3.googleusercontent.com/d/']
];
function packImgUrl(u) {
  for (const [p, full] of IMG_PFX) if (u.startsWith(full)) return p + u.slice(full.length);
  return u;
}
function unpackImgUrl(u) {
  if (!u) return '';
  for (const [p, full] of IMG_PFX) if (u.startsWith(p)) return full + u.slice(p.length);
  return u;
}
function imgCount() {
  const m = App.data.imgs;
  if (!m) return { skus: 0, uniq: 0, prices: 0, descs: 0 };
  if (m._v === 2) return { skus: Object.keys(m.s || {}).length, uniq: (m.u || []).length, prices: Object.keys(m.p || {}).length, descs: Object.keys(m.d || {}).length };
  const k = Object.keys(m).length;
  return { skus: k, uniq: k, prices: 0, descs: 0 };
}
function prodName(sku, fallback = '') {
  sku = String(sku || '').trim();
  if (!sku) return fallback;
  if (App.data.names && App.data.names[sku]) return App.data.names[sku];
  const m = App.data.imgs;
  if (m && m._v === 2 && m.d) {
    if (m.d[sku]) return m.d[sku];
    if (sku.length >= 9 && m.d[sku.slice(0, 9)]) return m.d[sku.slice(0, 9)];
  }
  return fallback;
}
function masterPriceFor(sku, gen, color) {
  const cp = App.data.prices || {};
  if (sku && cp[sku]) return cp[sku];
  const g9 = sku && sku.length >= 9 ? sku.slice(0, 9) : (gen && /^\d{9}/.test(gen) ? gen.slice(0, 9) : '');
  const m = App.data.imgs;
  if (m && m._v === 2 && m.p) {
    if (sku && m.p[sku]) return m.p[sku];
    if (g9 && color) {
      const ck = g9 + '.' + String(color).trim().toUpperCase();
      if (m.p[ck]) return m.p[ck];
    }
    if (g9 && m.p[g9]) return m.p[g9];
  }
  if (sku) {
    for (const k in (App.data.bc || {})) {
      const rows = (App.data.bc[k] && App.data.bc[k].rows) || [];
      for (const r of rows) {
        if (r.sku === sku && r.exp > 0 && r.cut > 0) return Math.round(r.cut / r.exp);
        if (r.sku === sku && r.cnt > 0 && r.scan > 0) return Math.round(r.scan / r.cnt);
      }
    }
  }
  return 0;
}
function imgUrlFor(sku, gen, color) {
  const m = App.data.imgs;
  sku = String(sku || '').trim();
  gen = String(gen || '').trim();
  if (!m || (!sku && !gen)) return '';
  if (m._v === 2) {
    let idx;
    if (sku && m.s && sku in m.s) idx = m.s[sku];
    const g9 = sku && sku.length >= 9 ? sku.slice(0, 9) : (gen && /^\d{9}/.test(gen) ? gen.slice(0, 9) : '');
    if (idx === undefined && g9 && color && m.c) {
      const ck = g9 + '.' + String(color).trim().toUpperCase();
      if (ck in m.c) idx = m.c[ck];
    }
    if (idx === undefined && gen && m.c && gen in m.c) idx = m.c[gen];
    if (idx === undefined && g9 && m.g && g9 in m.g) idx = m.g[g9];
    if (idx === undefined && gen && m.g && gen in m.g) idx = m.g[gen];
    return idx !== undefined ? unpackImgUrl(m.u[idx]) : '';
  }
  if (sku && m[sku]) return m[sku];
  if (gen && m[gen]) return m[gen];
  if (sku && sku.length >= 9 && m[sku.slice(0, 9)]) return m[sku.slice(0, 9)];
  return '';
}
function prodThumb(sku, name, gen, lg, color, noZoom) {
  if (!color && name && typeof P !== 'undefined' && P.parseName) color = P.parseName(name).color;
  const u = imgUrlFor(sku, gen, color);
  const ph = `<span class="pimg-ph${lg ? ' lg' : ''}" aria-hidden="true">${ic('box')}</span>`;
  if (!u) return ph;
  const zoomAttr = noZoom ? '' : ` data-act="zoomImg" data-src="${esc(u)}" data-t="${esc(name || sku)}"`;
  return `<span class="pimg-w${lg ? ' lg' : ''}"><img class="pimg${lg ? ' lg' : ''}${noZoom ? ' no-zoom' : ''}" src="${esc(u)}" alt="${esc(name || sku)}" loading="lazy" referrerpolicy="no-referrer"${zoomAttr} onerror="this.parentNode.outerHTML='<span class=\\'pimg-ph${lg ? ' lg' : ''}\\'></span>'"></span>`;
}
App.acts.zoomImg = el => {
  const u = el.dataset.src, t = el.dataset.t || 'Foto produk';
  if (!u) return;
  openModal(modalHead(esc(t)) + `<div style="text-align:center"><img src="${esc(u)}" alt="${esc(t)}" referrerpolicy="no-referrer" style="max-width:100%;max-height:70vh;border-radius:10px;object-fit:contain"></div>`);
};
function copyText(t) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(() => toast('Tersalin'), () => fallbackCopy(t));
  fallbackCopy(t);
}
function fallbackCopy(t) {
  const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0';
  document.body.appendChild(a); a.select();
  try { document.execCommand('copy'); toast('Tersalin'); } catch (e) { toast('Gagal menyalin'); }
  a.remove();
}
function printDoc(html) {
  $('#printArea').innerHTML = `<div class="doc">${html}</div>`;
  setTimeout(() => window.print(), 80);
}

/* ---------- komponen visual ---------- */
function empty(title, sub, btn) {
  return `<div class="card"><div class="empty">${ic('file')}<div class="b">${title}</div><div class="sm-t" style="margin-top:4px">${sub || ''}</div>${btn ? `<div style="margin-top:14px">${btn}</div>` : ''}</div></div>`;
}
function hbars(items, opt = {}) { // items [{n, v, x}]
  const max = Math.max(1, ...items.map(i => Math.abs(i.v)));
  return items.map(i => `<div class="hb"><div class="n" title="${esc(i.n)}">${esc(i.n)}</div><div class="bar ${opt.cls || ''}"><i style="width:${Math.max(2, Math.abs(i.v) / max * 100)}%"></i></div><div class="x">${i.x}</div></div>`).join('');
}
/* grafik batang SVG. data: [{l, v, hi}], line: nilai garis target */
function barChart(data, opt = {}) {
  const W = 640, H = opt.h || 190, pl = 36, pb = 22, pt = 10, pr = 8;
  const max = Math.max(1, ...data.map(d => d.v), opt.line || 0) * 1.08;
  const bw = (W - pl - pr) / Math.max(1, data.length);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(opt.label || 'Grafik')}">`;
  for (let i = 0; i <= 4; i++) {
    const y = pt + (H - pt - pb) * (1 - i / 4);
    s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${pl - 5}" y="${y + 3}" text-anchor="end">${rpS(max * i / 4)}</text>`;
  }
  const step = Math.ceil(data.length / 12);
  data.forEach((d, i) => {
    const h = (H - pt - pb) * (d.v / max), x = pl + i * bw + bw * .14, y = H - pb - h;
    s += `<rect x="${x}" y="${y}" width="${bw * .72}" height="${Math.max(0, h)}" rx="3" fill="${d.hi ? 'var(--acc)' : 'var(--brand2)'}"><title>${esc(d.l)}: ${rp(d.v)}</title></rect>`;
    if (i % step === 0) s += `<text x="${x + bw * .36}" y="${H - 6}" text-anchor="middle">${esc(d.s || d.l)}</text>`;
  });
  if (opt.line) {
    const y = pt + (H - pt - pb) * (1 - opt.line / max);
    s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="var(--acc)" stroke-dasharray="5 4" stroke-width="1.6"/><text x="${W - pr}" y="${y - 4}" text-anchor="end" style="fill:var(--acc);font-weight:700">${esc(opt.lineLabel || 'target')}</text>`;
  }
  return s + '</svg>';
}
const delta = (cur, prev, inv) => {
  if (prev == null || !isFinite(prev) || prev === 0) return '';
  const d = (cur - prev) / Math.abs(prev) * 100, good = inv ? d <= 0 : d >= 0;
  return `<span class="chip ${good ? 'ok' : 'bad'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)}%</span>`;
};
const tabsHtml = (items, cur, act) => `<div class="tabs" role="tablist">${items.map(([k, l]) => `<button class="tab ${cur === k ? 'on' : ''}" role="tab" data-act="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
