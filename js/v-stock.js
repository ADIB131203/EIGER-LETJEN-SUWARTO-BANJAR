'use strict';
/* Stok: kepatuhan display, isi ulang, stok lambat, cek produk. */
const Stock = {};

Stock.build = function () {
  const inv = App.data.inv;
  if (!inv) return null;
  if (Stock._k === inv) return Stock._v;
  const m = new Map(), names = App.data.names;
  for (const [sku, gen, bin, zone, q, mc] of inv.rows) {
    let x = m.get(sku);
    if (!x) {
      const nm = prodName(sku, sku), pn = P.parseName(nm);
      x = { sku, name: nm, model: pn.model, color: pn.color, size: pn.size, gen: gen || pn.model, mc, sa: 0, wh: 0, ot: 0, sab: [], whb: [] };
      m.set(sku, x);
    }
    if (P.isSales(zone)) { x.sa += q; x.sab.push([bin, q]); }
    else if (zone === 'Warehouse') { x.wh += q; x.whb.push([bin, q]); }
    else x.ot += q;
  }
  Stock._k = inv; Stock._v = Array.from(m.values());
  return Stock._v;
};
Stock.catOf = x => { const c = App.data.cat[x.sku]; return c ? (c[0] || c[1] || 'Lainnya') : 'MC ' + x.mc; };
Stock.price = function () {
  if (Stock._pk !== App.data.sales) {
    const p = {};
    for (const l of App.data.sales) if (l.q > 0 && l.pr) p[l.sku] = l.pr;
    Stock._p = p; Stock._pk = App.data.sales;
  }
  return Stock._p;
};
Stock.ckey = (model, color) => model + '|' + color;

/* terjual per kunci warna / generic pada periode aktif */
Stock.soldByColor = function (L) {
  const m = {};
  for (const l of L) { if (l.q <= 0 || A.isVoucher(l)) continue; const p = P.parseName(l.nm); const k = Stock.ckey(p.model, p.color); m[k] = (m[k] || 0) + l.q; }
  return m;
};
Stock.soldByGen = function (L) {
  const items = Stock.build() || [];
  const skuGen = new Map(items.map(x => [x.sku, x.gen]));
  const m = {};
  for (const l of L) {
    if (l.q <= 0 || A.isVoucher(l)) continue;
    const g = (l.sku && skuGen.get(l.sku)) || P.parseName(l.nm).model;
    if (g) m[g] = (m[g] || 0) + l.q;
  }
  return m;
};

Stock.dispExclTerms = () => String(App.cfg.dispExcl || DEF_CFG.dispExcl || '').toUpperCase().split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
Stock.isDispExcluded = x => {
  const terms = Stock.dispExclTerms();
  if (!terms.length) return false;
  const hay = (String(x.name || '') + ' ' + String(x.model || '') + ' ' + String(Stock.catOf(x) || '')).toUpperCase();
  return terms.some(t => hay.includes(t));
};

Stock.display = function () {
  const items = Stock.build();
  if (!items) return null;
  const chk = App.data.notes.disp || {};
  const gens = new Map(), colors = new Map();
  let exclCount = 0;
  for (const x of items) {
    if (Stock.isDispExcluded(x)) { exclCount++; continue; }
    const gk = x.gen || x.model;
    let g = gens.get(gk);
    if (!g) {
      g = { key: gk, gen: gk, model: x.model, colors: [], _cs: new Set(), sa: 0, wh: 0, skus: [], cat: Stock.catOf(x), bins: {} };
      gens.set(gk, g);
    }
    g.sa += x.sa; g.wh += x.wh; g.skus.push(x);
    if (x.color && !g._cs.has(x.color)) { g._cs.add(x.color); g.colors.push(x.color); }
    x.whb.forEach(([b, q]) => g.bins[b] = (g.bins[b] || 0) + q);

    const ck = Stock.ckey(x.model, x.color);
    let c = colors.get(ck);
    if (!c) { c = { key: ck, gen: gk, sa: 0, wh: 0 }; colors.set(ck, c); }
    c.sa += x.sa; c.wh += x.wh;
  }
  const G = Array.from(gens.values());
  const C = Array.from(colors.values());
  const miss = G.filter(g => g.sa === 0 && g.wh > 0);
  const shownGen = G.filter(g => g.sa > 0).length;
  const checked = miss.filter(g => chk[g.key]).length;
  const shownCol = C.filter(c => c.sa > 0).length;
  const checkedCol = C.filter(c => c.sa === 0 && c.wh > 0 && chk[c.gen]).length;
  return {
    gens: G, colors: C, miss, exclCount,
    genPct: G.length ? shownGen / G.length * 100 : 0,
    genPct2: G.length ? (shownGen + checked) / G.length * 100 : 0,
    colPct: C.length ? shownCol / C.length * 100 : 0,
    colPct2: C.length ? (shownCol + checkedCol) / C.length * 100 : 0,
    checked, nGen: G.length, shownGen, nCol: C.length, shownCol
  };
};

/* Penanda: isi ulang, habis, lambat */
Stock.flags = function (c) {
  const items = Stock.build() || [];
  const bySku = new Map(items.map(x => [x.sku, x]));
  const sold = {};
  for (const l of c.L) if (!A.isVoucher(l)) sold[l.sku] = (sold[l.sku] || 0) + l.q;
  const days = Math.max(1, c.r.elapsed), cover = App.cfg.coverDays || 14, price = Stock.price();
  const refill = [], out = [], slow = [];
  for (const sku in sold) {
    const q = sold[sku]; if (q <= 0 || !sku) continue;
    const x = bySku.get(sku), daily = q / days, nm = prodName(sku, sku);
    if (!x || x.sa + x.wh + x.ot === 0) { out.push({ sku, name: nm, sold: q, daily, price: price[sku] || 0 }); continue; }
    if (x.wh > 0 && x.sa <= Math.ceil(daily * 3)) {
      refill.push({ x, sold: q, daily, move: Math.min(x.wh, Math.max(1, Math.ceil(daily * cover) - x.sa)), kosong: x.sa === 0 });
    }
  }
  if (days >= 10) for (const x of items) if (!sold[x.sku] && x.sa + x.wh > 0) slow.push({ x, tot: x.sa + x.wh + x.ot, val: (x.sa + x.wh + x.ot) * (price[x.sku] || 0) });
  refill.sort((a, b) => (b.kosong - a.kosong) || b.sold - a.sold);
  out.sort((a, b) => b.sold - a.sold);
  slow.sort((a, b) => b.tot - a.tot);
  return { refill, out, slow, days };
};

const binTxt = (a, n = 3) => a.slice().sort((x, y) => y[1] - x[1]).slice(0, n).map(([b, q]) => `${esc(b)} (${q})`).join(', ') + (a.length > n ? ` +${a.length - n}` : '');
const needInv = () => empty('Belum ada data stok', 'Unggah file export inventory by bin dari sistem.', `<button class="btn" data-act="pick">${ic('upload')} Unggah file</button>`);
const invStamp = () => App.data.inv ? `<span class="chip">Stok per ${fd(App.data.inv.at.slice(0, 10))} ${App.data.inv.at.slice(11)}</span>` : '';

/* ---------- Kepatuhan display (By Generic) ---------- */
function dispTableHtml(D, vs) {
  const c = A.ctx(), sold = c ? Stock.soldByGen(c.L) : {};
  let list = D.miss.map(x => Object.assign({ sold: sold[x.key] || 0 }, x));
  if (vs.cat) list = list.filter(x => x.cat === vs.cat);
  if (vs.sold) list = list.filter(x => x.sold > 0);
  const q = vs.q.trim().toLowerCase();
  if (q) list = list.filter(x => (x.model + ' ' + x.gen + ' ' + x.colors.join(' ') + ' ' + Object.keys(x.bins).join(' ')).toLowerCase().includes(q));
  list.sort((a, b) => (b.sold - a.sold) || (b.wh - a.wh));
  const chk = App.data.notes.disp || {};
  return {
    n: list.length,
    html: list.length ? `<div class="tbl-w"><table><thead><tr><th style="width:38px"></th><th>Produk (Generic)</th><th>Kategori</th><th class="r">Terjual</th><th class="r">Gudang</th><th>Lokasi bin</th></tr></thead><tbody>${list.slice(0, vs.limit).map(x => `<tr><td><input type="checkbox" class="chk" ${chk[x.key] ? 'checked' : ''} data-chg="dispChk" data-k="${esc(x.key)}" aria-label="Sudah dipajang"></td><td><div class="pcell">${prodThumb(x.skus[0] && x.skus[0].sku, x.model, x.gen, false, x.colors[0])}<div><b>${esc(x.model)}</b><div class="mut sm-t">${x.gen && x.gen !== x.model ? esc(x.gen) + ' · ' : ''}${x.colors.length ? esc(x.colors.slice(0, 3).join(', ')) + (x.colors.length > 3 ? ' +' + (x.colors.length - 3) : '') + ' · ' : ''}${x.skus.length} varian</div></div></div></td><td class="mut sm-t">${esc(x.cat)}</td><td class="r">${x.sold ? `<span class="chip acc">${x.sold}</span>` : '-'}</td><td class="r b">${x.wh}</td><td class="sm-t">${binTxt(Object.entries(x.bins))}</td></tr>`).join('')}</tbody></table></div>
      ${list.length > vs.limit ? `<div style="text-align:center;margin-top:12px"><button class="btn sec" data-act="dispMore">Tampilkan lebih banyak (${list.length - vs.limit})</button></div>` : ''}` : '<div class="empty">Tidak ada item yang cocok dengan filter.</div>'
  };
}
App.views.display = {
  title: 'Kepatuhan Display',
  render() {
    const D = Stock.display();
    if (!D) return needInv();
    const vs = App.vs.display = App.vs.display || { cat: '', q: '', sold: false, limit: 60 };
    const tgt = App.cfg.dispTarget || 95;
    const cats = Array.from(new Set(D.miss.map(x => x.cat))).sort();
    const tbl = dispTableHtml(D, vs);
    const need = Math.max(0, Math.ceil(tgt / 100 * D.nGen) - D.shownGen - D.checked);
    const ring = (l, v, v2, showTgt = true) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${pc(v2)}</div><div class="bar ${!showTgt || v2 >= tgt ? '' : 'acc'}" style="margin:8px 0 4px"><i style="width:${Math.min(100, v2)}%"></i></div><div class="s">Resmi ${pc(v)}${showTgt ? ` · target ${tgt}% ${v2 >= tgt ? '<span class="chip ok">tercapai</span>' : ''}` : ' · referensi saja'}</div></div>`;
    return `<div class="stack">
      <div class="row sp"><div class="row">${invStamp()}</div><div class="row"><button class="btn sec sm" data-act="dispExcel">${ic('down')} Unduh daftar</button><button class="btn sm" data-act="pick">${ic('upload')} Unggah stok</button></div></div>
      <div class="grid g3">${ring('By generic (utama · per artikel)', D.genPct, D.genPct2, true)}${ring('By color (info tambahan)', D.colPct, D.colPct2, false)}
        <div class="card kpi"><div class="l">Belum dipajang</div><div class="v">${fmt(D.miss.length)}</div><div class="s">generic di gudang saja · ${need ? `butuh <b>${need}</b> lagi untuk ${tgt}%` : 'sudah memenuhi target'}</div></div></div>
      <div class="note"><b>Aturan kepatuhan display (By Generic):</b> Cukup minimal <b>1 perwakilan (1 warna &amp; 1 ukuran)</b> dari setiap generic/artikel terpajang di sales area — tidak perlu semua warna atau semua ukuran dipajang. Item non-display (${esc(App.cfg.dispExcl || DEF_CFG.dispExcl)}) dikecualikan otomatis${D.exclCount ? ` (<b>${fmt(D.exclCount)}</b> SKU dikecualikan)` : ''} dan bisa diubah di <a href="#/settings">Pengaturan</a>.</div>
      <div class="card"><div class="row sp"><h3 style="margin:0">Daftar generic belum dipajang <small id="dispCnt">${fmt(tbl.n)} generic · yang pernah terjual diprioritaskan</small></h3></div>
        <div class="row" style="margin:12px 0"><input class="in grow" id="dispQ" style="min-width:180px" placeholder="Cari produk, generic, warna, atau bin…" value="${esc(vs.q)}" data-inp="dispQ"><select class="in" style="width:auto" data-chg="dispCat" aria-label="Kategori"><option value="">Semua kategori</option>${cats.map(k => `<option ${k === vs.cat ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <label class="row sm-t" style="gap:6px"><input type="checkbox" class="chk" ${vs.sold ? 'checked' : ''} data-chg="dispSold"> Yang terjual saja</label></div>
        <div id="dispList">${tbl.html}</div></div></div>`;
  }
};
App.acts.dispQ = el => {
  App.vs.display.q = el.value; App.vs.display.limit = 60;
  const D = Stock.display(), w = $('#dispList'), c = $('#dispCnt');
  if (D && w) { const t = dispTableHtml(D, App.vs.display); w.innerHTML = t.html; if (c) c.textContent = `${fmt(t.n)} generic · yang pernah terjual diprioritaskan`; }
  else App.render();
};
App.acts.dispCat = el => { App.vs.display.cat = el.value; App.vs.display.limit = 60; App.render(); };
App.acts.dispSold = el => { App.vs.display.sold = el.checked; App.render(); };
App.acts.dispMore = () => { App.vs.display.limit += 100; App.render(); };
App.acts.dispChk = el => {
  const d = App.data.notes.disp = App.data.notes.disp || {};
  if (el.checked) d[el.dataset.k] = 1; else delete d[el.dataset.k];
  App.save('notes'); App.render();
};
App.acts.dispExcel = () => {
  const D = Stock.display(); if (!D) return;
  const c = A.ctx(), sold = c ? Stock.soldByGen(c.L) : {}, chk = App.data.notes.disp || {};
  const rows = [['Generic', 'Produk', 'Warna tersedia', 'Kategori', 'Jumlah varian', 'Terjual (periode)', 'Qty gudang', 'Lokasi bin', 'Sudah dipajang']].concat(
    D.miss.slice().sort((a, b) => ((sold[b.key] || 0) - (sold[a.key] || 0)) || b.wh - a.wh).map(x => [x.gen, x.model, x.colors.join(', '), x.cat, x.skus.length, sold[x.key] || 0, x.wh, Object.entries(x.bins).map(([b, q]) => `${b}(${q})`).join(', '), chk[x.key] ? 'Ya' : '']));
  exportXlsx([{ name: 'Belum dipajang (Generic)', rows, widths: [16, 38, 22, 16, 12, 14, 10, 44, 14] }], `Belum-dipajang-Generic_${ymd(new Date())}.xlsx`);
};

/* ---------- Isi ulang & stok ---------- */
App.views.restock = {
  title: 'Isi Ulang & Stok',
  render() {
    const c = A.ctx();
    if (!c) return needData('Butuh data penjualan');
    if (!App.data.inv) return needInv();
    const vs = App.vs.restock = App.vs.restock || { tab: 'refill', limit: 80 };
    const F = Stock.flags(c);
    const tab = vs.tab;
    let body = '';
    const cap = (a) => a.slice(0, vs.limit);
    if (tab === 'refill') {
      body = F.refill.length ? `<div class="tbl-w"><table><thead><tr><th>Produk</th><th class="r">Terjual</th><th class="r">Display</th><th class="r">Gudang</th><th class="r">Pindah</th><th>Bin gudang</th></tr></thead><tbody>${cap(F.refill).map(r => `<tr><td><div class="pcell">${prodThumb(r.x.sku, r.x.name, r.x.gen)}<div>${esc(r.x.name)}<div class="mut sm-t">${esc(r.x.sku)} · ${esc(Stock.catOf(r.x))}</div></div></div></td><td class="r">${r.sold}</td><td class="r">${r.kosong ? '<span class="chip bad">kosong</span>' : '<span class="chip warn">' + r.x.sa + '</span>'}</td><td class="r">${r.x.wh}</td><td class="r b">${r.move}</td><td class="sm-t">${binTxt(r.x.whb)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">Tidak ada produk laku yang displaynya kosong. Bagus.</div>`;
    } else if (tab === 'out') {
      body = F.out.length ? `<div class="tbl-w"><table><thead><tr><th>Produk</th><th class="r">Terjual</th><th class="r">Rata-rata/hari</th><th class="r">Harga</th></tr></thead><tbody>${cap(F.out).map(r => `<tr><td><div class="pcell">${prodThumb(r.sku, r.name)}<div>${esc(r.name)}<div class="mut sm-t">${esc(r.sku)}</div></div></div></td><td class="r b">${r.sold}</td><td class="r">${fmt(r.daily, 1)}</td><td class="r">${r.price ? rp(r.price) : '-'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Semua produk yang terjual masih punya stok.</div>';
    } else {
      body = F.days < 10 ? '<div class="empty">Butuh periode minimal 10 hari untuk menilai stok lambat. Pilih periode yang lebih panjang.</div>' : (F.slow.length ? `<div class="tbl-w"><table><thead><tr><th>Produk</th><th>Kategori</th><th class="r">Display</th><th class="r">Gudang</th><th class="r">Nilai stok</th></tr></thead><tbody>${cap(F.slow).map(r => `<tr><td><div class="pcell">${prodThumb(r.x.sku, r.x.name, r.x.gen)}<div>${esc(r.x.name)}<div class="mut sm-t">${esc(r.x.sku)}</div></div></div></td><td class="mut sm-t">${esc(Stock.catOf(r.x))}</td><td class="r">${r.x.sa}</td><td class="r">${r.x.wh}</td><td class="r">${r.val ? rp(r.val) : '-'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Tidak ada stok lambat.</div>');
    }
    const lst = ({ refill: F.refill, out: F.out, slow: F.slow })[tab];
    return `<div class="stack">
      <div class="row sp">${periodBar()}<div class="row">${invStamp()}<button class="btn sec sm" data-act="restockExcel">${ic('down')} Unduh Excel</button></div></div>
      <div class="grid g3 keep"><div class="card kpi"><div class="l">Perlu diisi ulang</div><div class="v">${F.refill.length}</div><div class="s">laku, display kosong/tipis</div></div><div class="card kpi"><div class="l">Terjual & habis</div><div class="v">${F.out.length}</div><div class="s">stok total nol</div></div><div class="card kpi"><div class="l">Stok lambat</div><div class="v">${F.days >= 10 ? F.slow.length : '-'}</div><div class="s">ada stok, tidak terjual</div></div></div>
      ${tabsHtml([['refill', 'Isi ulang display'], ['out', 'Terjual & habis'], ['slow', 'Stok lambat']], tab, 'restockTab')}
      <div class="card"><h3>${({ refill: 'Pindahkan dari gudang ke display', out: 'Pertimbangkan permintaan stok', slow: 'Kandidat promo / rotasi display' })[tab]} <small>${fmt(lst.length)} item</small></h3>${body}${lst.length > vs.limit ? `<div style="text-align:center;margin-top:12px"><button class="btn sec" data-act="restockMore">Tampilkan lebih banyak</button></div>` : ''}</div>
      <div class="note">Jumlah "Pindah" = kebutuhan ${App.cfg.coverDays || 14} hari dari laju jual periode ini, dibatasi stok gudang. Angka bisa disesuaikan di Pengaturan. Stok memakai file inventory terakhir yang diunggah, jadi unggah ulang sebelum menyiapkan pekerjaan harian.</div></div>`;
  }
};
App.acts.restockTab = el => { App.vs.restock.tab = el.dataset.v; App.vs.restock.limit = 80; App.render(); };
App.acts.restockMore = () => { App.vs.restock.limit += 120; App.render(); };
App.acts.restockExcel = () => {
  const c = A.ctx(); if (!c || !App.data.inv) return;
  const F = Stock.flags(c);
  const a = [['SKU', 'Produk', 'Kategori', 'Terjual', 'Qty display', 'Qty gudang', 'Pindahkan', 'Bin gudang']].concat(F.refill.map(r => [r.x.sku, r.x.name, Stock.catOf(r.x), r.sold, r.x.sa, r.x.wh, r.move, r.x.whb.map(([b, q]) => `${b}(${q})`).join(', ')]));
  const b = [['SKU', 'Produk', 'Terjual', 'Rata-rata/hari', 'Harga']].concat(F.out.map(r => [r.sku, r.name, r.sold, +r.daily.toFixed(2), r.price]));
  const d = [['SKU', 'Produk', 'Kategori', 'Qty display', 'Qty gudang', 'Nilai stok']].concat(F.slow.map(r => [r.x.sku, r.x.name, Stock.catOf(r.x), r.x.sa, r.x.wh, Math.round(r.val)]));
  exportXlsx([{ name: 'Isi ulang', rows: a, widths: [16, 44, 16, 8, 10, 10, 10, 40] }, { name: 'Terjual & habis', rows: b, widths: [16, 44, 8, 14, 12] }, { name: 'Stok lambat', rows: d, widths: [16, 44, 16, 10, 10, 14] }], `Isi-ulang_${c.r.from}_${c.r.dataTo}.xlsx`);
};

/* ---------- Cek produk ---------- */
function cekResultsHtml(q) {
  const items = Stock.build();
  const ql = q.trim().toLowerCase();
  if (ql.length < 2) return '';
  const price = Stock.price(), c = A.ctx();
  const sold = {}; if (c) for (const l of c.L) sold[l.sku] = (sold[l.sku] || 0) + l.q;
  const seen = new Set(), res = [];
  for (const x of (items || [])) {
    if ((x.name + ' ' + x.sku + ' ' + x.sab.map(b => b[0]).join(' ') + ' ' + x.whb.map(b => b[0]).join(' ')).toLowerCase().includes(ql)) { res.push({ x, sold: sold[x.sku] || 0, price: price[x.sku] || 0 }); seen.add(x.sku); }
    if (res.length >= 40) break;
  }
  if (res.length < 40) for (const sku in App.data.names) {
    if (seen.has(sku)) continue;
    const nm = App.data.names[sku];
    if ((nm + ' ' + sku).toLowerCase().includes(ql) && sold[sku]) { res.push({ x: { sku, name: nm, sa: 0, wh: 0, ot: 0, sab: [], whb: [] }, sold: sold[sku], price: price[sku] || 0 }); if (res.length >= 40) break; }
  }
  return res.length ? `<div class="grid g2">${res.map(({ x, sold, price }) => {
    const p0 = price || masterPriceFor(x.sku, x.gen) || 0;
    const ckey = (x.model || P.parseName(x.name).model) + '|' + (x.color || P.parseName(x.name).color);
    return `<div class="card"><div class="pcell">${prodThumb(x.sku, x.name, x.gen, true)}<div class="grow" style="min-width:0"><div class="b">${esc(x.name)}</div><div class="mut sm-t">${esc(x.sku)}${p0 ? ' · ' + rp(p0) : ''}</div></div>${x.sa + x.wh > 0 ? `<button class="btn sec sm" data-act="prMakePoster" data-k="${esc(ckey)}" title="Buat poster Story WA">${ic('tag')} Story</button>` : ''}</div>
    <div class="mini" style="grid-template-columns:repeat(3,1fr)"><div><small>Display</small><b>${x.sa}</b></div><div><small>Gudang</small><b>${x.wh}</b></div><div><small>Terjual</small><b>${sold}</b></div></div>
    ${x.sab.length ? `<div class="sm-t" style="margin-top:8px"><span class="mut">Display:</span> ${binTxt(x.sab, 4)}</div>` : ''}${x.whb.length ? `<div class="sm-t"><span class="mut">Gudang:</span> ${binTxt(x.whb, 4)}</div>` : ''}${!x.sa && !x.wh ? '<div class="chip bad" style="margin-top:8px">stok tidak ada</div>' : (!x.sa && x.wh ? '<div class="chip warn" style="margin-top:8px">belum dipajang</div>' : '')}</div>`;
  }).join('')}</div>` : `<div class="card"><div class="empty">Tidak ditemukan untuk "${esc(q)}".</div></div>`;
}
App.views.cek = {
  title: 'Cek Produk',
  render() {
    const items = Stock.build();
    const vs = App.vs.cek = App.vs.cek || { q: '' };
    return `<div class="stack"><div class="card"><div class="row"><input class="in grow" id="cekQ" style="min-width:200px;font-size:17px;padding:13px 14px" placeholder="Ketik nama, kode SKU, atau bin…" value="${esc(vs.q)}" data-inp="cekQ" autocomplete="off" autofocus aria-label="Cari produk"><button class="btn" data-act="scan">${ic('cam')} Scan</button></div>
      <div class="mut sm-t" style="margin-top:8px">Scanner barcode USB/Bluetooth juga bisa dipakai: arahkan ke kolom ini lalu scan. ${invStamp()}</div></div>
      ${!items ? '<div class="note warn">Data stok belum diunggah, hasil hanya menampilkan produk dari penjualan. Unggah inventory by bin untuk lokasi dan jumlah.</div>' : ''}
      <div id="cekRes">${cekResultsHtml(vs.q)}</div></div>`;
  }
};
App.acts.cekQ = el => { App.vs.cek.q = el.value; const r = $('#cekRes'); if (r) r.innerHTML = cekResultsHtml(el.value); else App.render(); };
let scanStream = null, scanOn = false;
App.stopScan = () => { scanOn = false; if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; } };
App.acts.scan = async () => {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return toast('Peramban ini belum mendukung scan kamera. Gunakan scanner barcode atau ketik kodenya.');
  openModal(modalHead('Arahkan ke barcode') + '<video id="scanV" playsinline muted style="width:100%;border-radius:14px;background:#000;max-height:60vh"></video>');
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('#scanV'); v.srcObject = scanStream; await v.play();
    const det = new BarcodeDetector(); scanOn = true;
    const tick = async () => {
      if (!scanOn) return;
      try {
        const r = await det.detect(v);
        if (r.length) { App.stopScan(); closeModal(); App.vs.cek.q = r[0].rawValue; App.render(); return; }
      } catch (e) { }
      setTimeout(tick, 250);
    };
    tick();
  } catch (e) { App.stopScan(); closeModal(); toast('Kamera tidak bisa dibuka. Periksa izin kamera.'); }
};
