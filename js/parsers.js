'use strict';
/* Pembaca file export sistem: DSR (penjualan), inventory by bin, blind counting. */
const P = {};

P.readRows = async function (file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  if (!wb.SheetNames || !wb.SheetNames.length) throw new Error('File Excel kosong (tidak ada sheet).');
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error('Sheet pertama tidak dapat dibaca.');
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
};
const low = v => String(v == null ? '' : v).trim().toLowerCase();
const S = v => String(v == null ? '' : v).trim();

P.mapHeader = function (row) {
  const m = {};
  row.forEach((c, i) => { const k = low(c); if (k && !(k in m)) m[k] = i; });
  return m;
};
P.findHeader = function (rows, key) {
  const lim = Math.min(rows.length, 15);
  for (let i = 0; i < lim; i++) if (rows[i].some(c => low(c) === key)) return i;
  return -1;
};
P.detect = function (rows) {
  if (P.findHeader(rows, 'order no') >= 0 && P.findHeader(rows, 'sales person') >= 0) return 'dsr';
  if (P.findHeader(rows, 'blind counting id') >= 0) return 'bc';
  if (P.findHeader(rows, 'bin code') >= 0 && P.findHeader(rows, 'zone code') >= 0) return 'inv';
  if (P.findImgHeader(rows) >= 0) return 'img';
  return null;
};
P.findImgHeader = function (rows) {
  const lim = Math.min(rows.length, 10);
  const kSku = /^(sku|sku code|skucode|article|article code|kode|kode sku|generic|generic code|cross-site|cross site|item code|material)$/;
  const kUrl = /(foto|photo|image|gambar|img|url|link|thumb)/;
  for (let i = 0; i < lim; i++) {
    const r = (rows[i] || []).map(low);
    if (r.some(c => kSku.test(c)) && r.some(c => kUrl.test(c))) return i;
  }
  return -1;
};
P.normImgUrl = function (u) {
  u = S(u);
  if (!u) return '';
  let m = u.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i) || u.match(/drive\.google\.com\/open\?id=([^&#]+)/i) || u.match(/drive\.google\.com\/uc\?.*id=([^&#]+)/i);
  if (m) return `https://lh3.googleusercontent.com/d/${m[1]}`;
  return u;
};
P.img = async function (rows, fname) {
  const hi = P.findImgHeader(rows);
  const r0 = (rows[hi] || []).map(low);
  const iSku = r0.findIndex(c => /^(sku|sku code|skucode|article|article code|kode|kode sku|item code|material)$/.test(c));
  const iCross = r0.findIndex(c => /^(cross-site|cross site|generic|generic code|parent|style)$/.test(c));
  const iUrl = r0.findIndex(c => /(foto|photo|image|gambar|img|url|link|thumb)/.test(c));
  const iNm = r0.findIndex(c => /^(article description|nama|name|sku name|nama produk|product name|deskripsi)$/.test(c));
  const iPr = r0.findIndex(c => /^(loc amount|harga|price|retail price|het|mrp|sale price)$/.test(c));
  const iC3 = r0.findIndex(c => /^(lv3-description|category lv\.?3|mc lv 3)$/.test(c));
  const iC4 = r0.findIndex(c => /^(lv4-description|category lv\.?4|mc lv 4)$/.test(c));
  if ((iSku < 0 && iCross < 0) || iUrl < 0) throw new Error('Kolom Article/SKU dan kolom Foto tidak ditemukan.');

  const prev = App.data.imgs && App.data.imgs._v === 2 ? App.data.imgs : { _v: 2, u: [], s: {}, c: {}, g: {}, p: {}, d: {} };
  const uList = prev.u.slice(), uMap = new Map(uList.map((x, idx) => [x, idx]));
  const sMap = Object.assign({}, prev.s), cMap = Object.assign({}, prev.c), gMap = Object.assign({}, prev.g), pMap = Object.assign({}, prev.p || {}), dMap = Object.assign({}, prev.d || {});
  const idxOf = url => {
    const p = packImgUrl(url);
    let idx = uMap.get(p);
    if (idx === undefined) { idx = uList.length; uList.push(p); uMap.set(p, idx); }
    return idx;
  };

  /* Kumpulkan SKU yang sudah dikenal (sales/inv/bc) agar backfill nama & kategori tidak memenuhi localStorage */
  const known = new Set();
  for (const l of App.data.sales || []) if (l.sku) known.add(l.sku);
  if (App.data.inv && App.data.inv.rows) for (const r of App.data.inv.rows) if (r[0]) known.add(r[0]);
  for (const k in App.data.bc || {}) for (const r of (App.data.bc[k].rows || [])) if (r.sku) known.add(r.sku);

  const names = App.data.names, cats = App.data.cat;
  let nImg = 0, nPrice = 0, nameAdded = 0, catAdded = 0;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const sku = iSku >= 0 ? S(r[iSku]) : '';
    const cross = iCross >= 0 ? S(r[iCross]).toUpperCase() : '';
    if (!sku && (!cross || cross === '-')) continue;
    const g9 = sku && sku.length >= 9 ? sku.slice(0, 9) : (cross && cross !== '-' ? cross.split('.')[0] : '');

    /* 1. Simpan harga resmi (Loc Amount) untuk SEMUA baris, walau belum punya foto */
    const pr = iPr >= 0 ? N(r[iPr]) : 0;
    if (pr > 0) {
      if (sku) { pMap[sku] = pr; nPrice++; }
      if (cross && cross !== '-') pMap[cross] = pr;
      if (g9 && !(g9 in pMap)) pMap[g9] = pr;
    }

    /* 2. Simpan nama produk (Article Description) ke IndexedDB untuk SEMUA SKU (agar BA Blind Counting tidak pernah kosong namanya) */
    const nm = iNm >= 0 ? S(r[iNm]) : '';
    const validNm = nm && !/^not used$/i.test(nm);
    if (validNm) {
      if (sku) dMap[sku] = nm;
      if (g9 && !(g9 in dMap)) dMap[g9] = nm;
    }

    /* 3. Backfill nama & kategori bersih ke localStorage khusus SKU yang ada di toko */
    if (sku && known.has(sku)) {
      if (validNm && !names[sku]) { names[sku] = nm; nameAdded++; }
      if ((iC3 >= 0 || iC4 >= 0) && !cats[sku]) {
        const c3 = iC3 >= 0 ? S(r[iC3]) : '', c4 = iC4 >= 0 ? S(r[iC4]) : '';
        if (c3 || c4) { cats[sku] = [c3, c4]; catAdded++; }
      }
    }

    /* 4. Simpan URL foto (jika ada) */
    const u = P.normImgUrl(r[iUrl]);
    if (!u || !/^https?:\/\/|^data:image\//i.test(u)) continue;
    const idx = idxOf(u);
    if (sku) {
      sMap[sku] = idx;
      if (g9 && !(g9 in gMap)) gMap[g9] = idx;
      nImg++;
    }
    if (cross && cross !== '-') {
      cMap[cross] = idx;
      if (g9 && !(g9 in gMap)) gMap[g9] = idx;
      if (!sku) nImg++;
    }
  }
  if (!nImg && !nPrice) throw new Error('Tidak ada URL foto atau harga valid ditemukan di file ini.');
  const store = { _v: 2, u: uList, s: sMap, c: cMap, g: gMap, p: pMap, d: dMap };
  App.data.imgs = store;
  if (typeof Promo !== 'undefined' && Promo._imgCache) Promo._imgCache.clear();
  DB.del('imgs');
  try { await IDB.set('imgs', store); } catch (e) { console.error(e); toast('Data master dimuat ke memori, namun gagal disimpan permanen di peramban.'); }
  if (nameAdded) App.save('names');
  if (catAdded) App.save('cat');
  return { type: 'Master Artikel & Foto', info: `${fmt(nImg)} foto (${fmt(uList.length)} unik) · ${fmt(nPrice)} harga · ${fmt(Object.keys(dMap).length)} nama artikel` };
};
P.toDT = function (v) {
  if (v instanceof Date && !isNaN(v)) {
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}`;
  }
  if (typeof v === 'number' && v > 20000) {
    const d = new Date(Math.round((v - 25569) * 864e5));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  const m = String(v).match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4] || '00'}:${m[5] || '00'}`;
  const m2 = String(v).match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m2) return `${m2[3]}-${pad(m2[2])}-${pad(m2[1])} ${pad(m2[4] || 0)}:${m2[5] || '00'}`;
  return '';
};

/* Nama produk "MODEL, WARNA, UKURAN" -> bagian-bagiannya */
P.parseName = function (name) {
  const p = String(name || '').split(',').map(s => s.trim());
  if (p.length >= 3) return { model: p.slice(0, -2).join(', '), color: p[p.length - 2], size: p[p.length - 1] };
  if (p.length === 2) return { model: p[0], color: p[1], size: '' };
  return { model: p[0] || '', color: '', size: '' };
};

/* ---------- DSR ---------- */
P.dsr = function (rows, fname) {
  const hi = P.findHeader(rows, 'order no');
  const h = P.mapHeader(rows[hi]);
  const need = ['invoice no', 'order date', 'sku code', 'quantity', 'sales person', 'gross amount'];
  const miss = need.filter(k => !(k in h));
  if (miss.length) throw new Error('Kolom DSR tidak lengkap: ' + miss.join(', '));
  let loc = '', from = '', to = '';
  for (let i = 0; i < hi; i++) {
    const t = S(rows[i][0]);
    let m;
    if ((m = t.match(/^Location:\s*(.+)$/i))) loc = m[1].replace(/\s+/g, ' ');
    if ((m = t.match(/^From Date:\s*(\S+)/i))) from = P.toDT(m[1]).slice(0, 10);
    if ((m = t.match(/^To Date:\s*(\S+)/i))) to = P.toDT(m[1]).slice(0, 10);
  }
  const g = (r, k) => (k in h ? r[h[k]] : '');
  const lines = [];
  const names = App.data.names, cats = App.data.cat;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const inv = S(g(r, 'invoice no'));
    if (!inv || !/\d/.test(inv)) continue;
    const dt = P.toDT(g(r, 'order date'));
    if (!dt) continue;
    const sku = S(g(r, 'sku code')), nm = S(g(r, 'sku name'));
    let c3 = S(g(r, 'category lv.3')), c4 = S(g(r, 'category lv.4'));
    if (/^\d*$/.test(c3)) c3 = 'LAINNYA';
    if (/^\d*$/.test(c4)) c4 = 'LAINNYA';
    if (sku) { if (nm) names[sku] = nm; if (c3 || c4) cats[sku] = [c3, c4]; }
    const hr = +dt.slice(11, 13);
    lines.push({
      inv, d: dt.slice(0, 10), h: (hr >= 0 && hr <= 23) ? hr : 0, type: S(g(r, 'transaction type')) || 'Walk In',
      st: S(g(r, 'bill status')), sku, nm, c3, c4, q: N(g(r, 'quantity')), pr: N(g(r, 'sale price')),
      ra: S(g(r, 'sales person')).toUpperCase() || '(TANPA RA)', gr: N(g(r, 'gross amount')),
      pv: N(g(r, 'promotion value')), pn: S(g(r, 'promotion name')), dc: N(g(r, 'discount amount')), net: N(g(r, 'net amount'))
    });
  }
  if (!lines.length) throw new Error('Tidak ada baris transaksi pada file DSR.');
  const ds = lines.map(l => l.d).sort();
  const f = from || ds[0], t = to || ds[ds.length - 1];
  const keep = App.data.sales.filter(l => l.d < f || l.d > t);
  App.data.sales = keep.concat(lines).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.inv < b.inv ? -1 : 1));
  if (loc) {
    App.cfg.loc = loc;
    const m = loc.match(/^(\d{3,5})\s*-/);
    if (m) {
      if (!App.cfg.site || !App.cfg.store) App.applySite(m[1]) || (App.cfg.site = m[1]);
      else if (App.cfg.site !== m[1]) setTimeout(() => toast(`Perhatian: DSR ini milik site ${m[1]}, sedangkan profil toko ini site ${App.cfg.site}.`), 1200);
    }
    App.saveCfg();
  }
  App.save('sales'); App.save('names'); App.save('cat');
  const nonV = lines.filter(l => !(/voucher/i.test(l.c4 || '') || /voucher/i.test(l.nm || '')));
  const total = sum(nonV, l => l.gr);
  return { type: 'Penjualan (DSR)', info: `${fd(f)} - ${fd(t)} · ${fmt(new Set(nonV.filter(l => l.q > 0).map(l => l.inv)).size)} invoice · ${rp(total)}`, from: f, to: t };
};

/* ---------- Inventory by bin ---------- */
P.inv = function (rows, fname) {
  const hi = P.findHeader(rows, 'bin code');
  const h = P.mapHeader(rows[hi]);
  const need = ['sku code', 'bin code', 'zone code', 'total qty'];
  const miss = need.filter(k => !(k in h));
  if (miss.length) throw new Error('Kolom inventory tidak lengkap: ' + miss.join(', '));
  const g = (r, k) => (k in h ? r[h[k]] : '');
  const out = [], names = App.data.names;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const sku = S(g(r, 'sku code'));
    if (!sku) continue;
    const q = N(g(r, 'total qty'));
    const nm = S(g(r, 'sku name'));
    if (nm) names[sku] = nm;
    if (q <= 0) continue;
    const gen = S(g(r, 'generic code'));
    out.push([sku, gen === '-' ? '' : gen, S(g(r, 'bin code')), S(g(r, 'zone code')), q, S(g(r, 'mc lv 3')) + '.' + S(g(r, 'mc lv 4'))]);
  }
  if (!out.length) throw new Error('File inventory tidak berisi stok.');
  let at = ymd(new Date()) + ' 00:00';
  const m = String(fname).match(/(\d{2})(\d{2})(\d{4})_(\d{2})(\d{2})/);
  const mIso = String(fname).match(/(20\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})/);
  if (mIso) at = `${mIso[1]}-${mIso[2]}-${mIso[3]} ${mIso[4]}:${mIso[5]}`;
  else if (m) at = `${m[3]}-${m[2]}-${m[1]} ${m[4]}:${m[5]}`;
  App.data.inv = { at, file: fname, rows: out };
  App.save('inv'); App.save('names');
  const sa = sum(out.filter(r => P.isSales(r[3])), r => r[4]), wh = sum(out.filter(r => r[3] === 'Warehouse'), r => r[4]);
  return { type: 'Inventory by bin', info: `${fmt(out.length)} baris · ${fmt(sa)} pcs di sales area · ${fmt(wh)} pcs di gudang`, at };
};
P.isSales = z => z === 'Sales Area' || z === 'POS';

/* ---------- Blind counting ---------- */
P.bc = function (rows, fname) {
  const hi = P.findHeader(rows, 'blind counting id');
  const h = P.mapHeader(rows[hi]);
  if (!('skucode' in h) || !('bin code' in h)) throw new Error('Kolom blind counting tidak lengkap.');
  const g = (r, k) => (k in h ? r[h[k]] : '');
  const periods = {};
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const id = S(g(r, 'blind counting id'));
    if (!id) continue;
    const pid = S(g(r, 'period id')) || 'PERIODE';
    const p = periods[pid] || (periods[pid] = { id: pid, file: fname, lines: 0, matched: 0, mism: 0, totExp: 0, totCnt: 0, cutoff: 0, scan: 0, sess: {}, cats: {}, rows: [], from: '9999', to: '' });
    const d = P.toDT(g(r, 'tanggal')).slice(0, 10);
    const exp = N(g(r, 'qty yang diharapkan')), cnt = N(g(r, 'qty yang dihitung'));
    const cut = N(g(r, 'total price (cutoff)')), scn = N(g(r, 'total price (scan)'));
    const rawDiff = g(r, 'selisih total price');
    const diff = rawDiff === '' ? scn - cut : N(rawDiff);
    const cat = S(g(r, 'mc level 4 name')) || '(Tanpa kategori)';
    p.lines++; p.totExp += exp; p.totCnt += cnt; p.cutoff += cut; p.scan += scn;
    p.sess[id] = 1;
    if (d) { if (d < p.from) p.from = d; if (d > p.to) p.to = d; }
    const c = p.cats[cat] || (p.cats[cat] = { lines: 0, mism: 0, cut: 0, diff: 0 });
    c.lines++; c.cut += cut;
    const isM = low(g(r, 'status stock')) === 'mismatch' || diff !== 0 || cnt !== exp;
    if (isM) {
      p.mism++; c.mism++; c.diff += diff;
      let rm = S(g(r, 'remark')); if (rm === '-') rm = '';
      const skuC = S(g(r, 'skucode'));
      const bcNm = S(g(r, 'sku name') || g(r, 'article description') || g(r, 'product name') || g(r, 'nama produk'));
      if (skuC && bcNm && !App.data.names[skuC]) App.data.names[skuC] = bcNm;
      p.rows.push({
        k: `${skuC}|${S(g(r, 'bin code'))}|${id}`, sku: skuC, bin: S(g(r, 'bin code')), cat, d, bc: id,
        exp, cnt, cut, scan: scn, diff, qd: cnt - exp, is: S(g(r, 'status investigasi')), iss: S(g(r, 'status issue')), rm
      });
    } else p.matched++;
  }
  const ids = Object.keys(periods);
  if (!ids.length) throw new Error('File blind counting kosong.');
  let info = [];
  for (const id of ids) {
    const p = periods[id];
    p.sessions = Object.keys(p.sess).length; delete p.sess;
    const m = id.match(/(\d{2})(\d{2})$/);
    const mYr = m ? +m[1] : 0, mMo = m ? +m[2] : 0;
    const validFrom = p.from && p.from < '9' ? p.from.slice(0, 7) : '';
    p.month = (m && mYr >= 20 && mYr <= 49 && mMo >= 1 && mMo <= 12) ? `20${m[1]}-${m[2]}` : validFrom;
    p.at = ymd(new Date());
    App.data.bc[id] = p;
    info.push(`${id}: ${fmt(p.lines)} baris, ${fmt(p.mism)} selisih`);
  }
  App.save('bc'); App.save('names');
  App.vs.bc = App.vs.bc || {}; App.vs.bc.period = ids[ids.length - 1];
  return { type: 'Blind counting', info: info.join(' · ') };
};

/* ---------- Promo HO (Excel item tertentu) ---------- */
P.promoHO = function (rows, fname, opt = {}) {
  const kSku = /^(sku|sku code|skucode|article|article code|article no|kode|kode sku|kode artikel|item code|material)$/;
  const kCross = /^(cross-site|cross site|generic|generic code|parent|style|article generic)$/;
  let hi = -1;
  const lim = Math.min(rows.length, 15);
  for (let i = 0; i < lim; i++) {
    const r = (rows[i] || []).map(low);
    if (r.some(c => kSku.test(c) || kCross.test(c))) { hi = i; break; }
  }
  if (hi < 0) throw new Error('Kolom SKU / Article / Generic tidak ditemukan pada file Excel Promo HO.');
  const r0 = (rows[hi] || []).map(low);
  const iSku = r0.findIndex(c => kSku.test(c));
  const iCross = r0.findIndex(c => kCross.test(c));
  const iFix = r0.findIndex(c => /(promo price|harga promo|special price|harga spesial|net price|nett price|after disc|harga setelah|final price|harga jual)/.test(c));
  const iAmt = r0.findIndex((c, idx) => idx !== iFix && /(potongan|cashback|disc amount|discount amount|disc rp|diskon rp|cut price)/.test(c));
  const iPct = r0.findIndex((c, idx) => idx !== iFix && idx !== iAmt && (/(%|pct|persen)/.test(c) || (/(disc|diskon|discount|off)/.test(c) && !/(amount|rp|rupiah|price|harga|value)/.test(c))));
  const iNorm = r0.findIndex((c, idx) => idx !== iFix && idx !== iAmt && idx !== iPct && /(normal price|harga normal|loc amount|het|mrp|retail price|harga asli|^price$|^harga$)/.test(c));
  const iNm = r0.findIndex(c => /(article description|sku name|nama produk|product name|^nama$|^deskripsi$|^description$)/.test(c));
  const iProg = r0.findIndex((c, idx) => idx !== iFix && idx !== iPct && idx !== iAmt && /(nama promo|promo name|program|campaign|mekanisme|keterangan|remark|note|^promo$)/.test(c));

  const parsePct = v => {
    if (v === '' || v == null) return 0;
    const s = String(v).trim();
    if (s.includes('%')) return Math.abs(N(s.replace(/%/g, '')));
    const x = Math.abs(N(v));
    if (x > 0 && x <= 1) return Math.round(x * 1000) / 10;
    return x <= 100 ? x : 0;
  };

  const skus = {};
  let count = 0, autoName = '';
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const sku = iSku >= 0 ? S(r[iSku]).toUpperCase() : '';
    const cross = iCross >= 0 ? S(r[iCross]).toUpperCase() : '';
    const key = sku || (cross && cross !== '-' ? cross : '');
    if (!key || key === '-') continue;
    const pct = iPct >= 0 ? parsePct(r[iPct]) : 0;
    const fix = iFix >= 0 ? N(r[iFix]) : 0;
    const amt = iAmt >= 0 ? N(r[iAmt]) : 0;
    const norm = iNorm >= 0 ? N(r[iNorm]) : 0;
    const prog = iProg >= 0 ? S(r[iProg]) : '';
    const nm = iNm >= 0 ? S(r[iNm]) : '';
    if (prog && !autoName) autoName = prog;

    const item = {};
    if (fix > 0) { item.kind = 'fixed'; item.val = fix; }
    else if (pct > 0) { item.kind = 'pct'; item.val = pct; }
    else if (amt > 0) { item.kind = 'amt'; item.val = amt; }
    if (norm > 0) item.norm = norm;
    if (prog) item.label = prog;
    if (nm && !/^not used$/i.test(nm)) item.name = nm;

    skus[key] = item;
    if (cross && cross !== '-' && cross !== key) skus[cross] = item;
    count++;
  }
  if (!count) throw new Error('Tidak ada baris artikel valid ditemukan di file Excel Promo HO.');

  const baseName = opt.name || autoName || String(fname || 'Promo HO').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  const p = {
    id: uid(),
    name: baseName,
    kind: opt.kind || 'pct',
    val: N(opt.val) || 0,
    label: opt.label || '',
    scope: 'ho',
    cats: '',
    skus,
    file: fname || '',
    from: opt.from || ymd(new Date()),
    to: opt.to || addDays(ymd(new Date()), 14),
    active: true,
    note: opt.note || ''
  };
  App.data.promos = App.data.promos || { list: [] };
  App.data.promos.list.unshift(p);
  App.save('promos');
  return { type: 'Promo HO', info: `${baseName} · ${fmt(count)} artikel`, promo: p };
};

/* ---------- pintu masuk unggah ---------- */
P.ingest = async function (files) {
  files = Array.from(files || []);
  if (!files.length) return;
  const ok = [], bad = [];
  toast('Membaca ' + files.length + ' file...');
  for (const f of files) {
    try {
      const rows = await P.readRows(f);
      const t = P.detect(rows);
      if (!t) throw new Error('Format tidak dikenali. Gunakan export DSR, inventory by bin, blind counting, atau master foto produk.');
      const res = await P[t](rows, f.name);
      App.data.meta.files.unshift({ name: f.name, type: res.type, info: res.info, at: new Date().toISOString() });
      App.data.meta.files = App.data.meta.files.slice(0, 30);
      ok.push(`${res.type}: ${res.info}`);
    } catch (e) { bad.push(`${f.name}: ${e.message}`); console.error(e); }
  }
  App.save('meta');
  App.render();
  if (ok.length) toast('Berhasil membaca ' + ok.length + ' file');
  if (bad.length) openModal(modalHead('Sebagian file gagal') + `<ul style="padding-left:18px">${bad.map(b => `<li>${esc(b)}</li>`).join('')}</ul>${ok.length ? `<p class="note ok" style="margin-top:12px">Berhasil: ${ok.map(esc).join('; ')}</p>` : ''}`);
};
