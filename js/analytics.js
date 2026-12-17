'use strict';
/* Mesin hitung: periode, ringkasan penjualan, per RA, pola jam & hari, insight. */
const A = {};

A.days = function () {
  const s = App.data.sales;
  if (A._dk !== s) { A._dk = s; A._days = Array.from(new Set(s.map(l => l.d))).sort(); }
  return A._days;
};
A.months = () => Array.from(new Set(A.days().map(d => d.slice(0, 7)))).sort();
A.lastDay = () => { const d = A.days(); return d[d.length - 1] || ''; };

A.range = function () {
  const days = A.days();
  if (!days.length) return null;
  const last = days[days.length - 1], p = App.period;
  let from, to, label, month = '';
  if (p.mode === 'last7') { to = last; from = addDays(last, -6); label = '7 hari terakhir'; }
  else if (p.mode === 'all') { from = days[0]; to = last; label = 'Semua data'; }
  else if (p.mode === 'custom' && p.from && p.to) {
    from = p.from <= p.to ? p.from : p.to;
    to = p.from <= p.to ? p.to : p.from;
    label = fd(from) + ' - ' + fd(to);
  }
  else {
    month = (p.mode === 'month' && p.v && A.months().includes(p.v)) ? p.v : last.slice(0, 7);
    from = month + '-01'; to = month + '-' + pad(dim(month)); label = monthLabel(month);
  }
  const dataTo = to < last ? to : (from > last ? to : last);
  const elapsed = Math.max(1, diffDays(from, dataTo) + 1);
  const total = Math.max(1, diffDays(from, to) + 1);
  return { from, to, label, month, dataTo, elapsed, total, remaining: Math.max(0, total - elapsed), mode: month ? 'month' : p.mode };
};
A.prevRange = function (r) {
  if (!r) return null;
  const len = r.elapsed;
  let from, to;
  if (r.month) {
    const [y, m] = r.month.split('-').map(Number), d = new Date(y, m - 2, 1);
    const pm = d.getFullYear() + '-' + pad(d.getMonth() + 1);
    from = pm + '-01'; to = addDays(from, Math.min(len, dim(pm)) - 1);
  } else { to = addDays(r.from, -1); from = addDays(to, -(len - 1)); }
  return { from, to };
};
A.lines = (from, to) => App.data.sales.filter(l => l.d >= from && l.d <= to);
A.isVoucher = l => /voucher/i.test(l.c4 || '') || /voucher/i.test(l.nm || '');
A.exRx = function () {
  const t = (App.cfg.excl || '').split(',').map(s => s.trim()).filter(Boolean).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return t.length ? new RegExp(t.join('|'), 'i') : null;
};
A.isNonUpt = (l, rx) => A.isVoucher(l) || (rx ? rx.test(l.nm || '') : false) || /paper\s*bag|packing\s*wab/i.test(l.nm || '');

/* Ringkasan sekumpulan baris transaksi:
   - Sales dihitung dari Gross Amount, tidak termasuk penjualan Voucher
   - Transaksi dihitung dari jumlah Invoice No unik (1 invoice = 1 transaksi)
   - UPT tidak menghitung Paper Bag (dan item di aturan pengecualian)
   - Endless Aisle (pembelian online) dihitung KPI-nya tersendiri */
A.sum = function (L) {
  const rx = A.exRx();
  const inv = new Set(), eaInv = new Set(), vInv = new Set();
  let sales = 0, saleGross = 0, net = 0, disc = 0, units = 0, unitsU = 0, retQ = 0, retV = 0, promoQ = 0;
  let eaSales = 0, eaSaleGross = 0, eaNet = 0, eaUnits = 0, eaUnitsU = 0;
  let vouchGross = 0, vouchQ = 0;
  for (const l of L) {
    if (A.isVoucher(l)) {
      vouchGross += l.gr;
      if (l.q > 0) { vouchQ += l.q; vInv.add(l.inv); }
      continue;
    }
    const isEA = l.type === 'Endless Aisle';
    sales += l.gr;
    net += l.net;
    if (isEA) { eaSales += l.gr; eaNet += l.net; }
    if (l.q > 0) {
      inv.add(l.inv);
      saleGross += l.gr;
      disc += l.dc;
      units += l.q;
      const ex = A.isNonUpt(l, rx);
      if (!ex) { unitsU += l.q; if (l.pn && !/^shopping bag$/i.test(l.pn) && l.gr > 10) promoQ += l.q; }
      if (isEA) {
        eaInv.add(l.inv);
        eaSaleGross += l.gr;
        eaUnits += l.q;
        if (!ex) eaUnitsU += l.q;
      }
    } else if (l.q < 0) {
      retQ += -l.q;
      retV += Math.abs(l.gr);
    }
  }
  const trx = inv.size, eaTrx = eaInv.size;
  return {
    sales, saleGross, net, gross: saleGross, disc, trx, units, unitsU,
    upt: trx ? unitsU / trx : 0,
    atv: trx ? saleGross / trx : 0,
    discPct: saleGross > 0 ? disc / saleGross * 100 : 0,
    retQ, retV, retPct: saleGross > 0 ? retV / saleGross * 100 : 0,
    eaSales, eaSaleGross, eaNet, eaTrx, eaQ: eaUnitsU, eaUnits, eaUnitsU,
    eaUpt: eaTrx ? eaUnitsU / eaTrx : 0,
    eaAtv: eaTrx ? eaSaleGross / eaTrx : 0,
    eaPct: sales > 0 ? eaSales / sales * 100 : 0,
    promoPct: unitsU ? promoQ / unitsU * 100 : 0,
    vouchGross, vouchQ, vouchTrx: vInv.size
  };
};

A.byRA = function (L) {
  const m = group(L.filter(l => !A.isVoucher(l)), l => l.ra), out = [];
  for (const [ra, ls] of m) out.push(Object.assign({ ra, lines: ls }, A.sum(ls)));
  return out.sort((a, b) => b.sales - a.sales);
};
A.daily = function (L, from, to) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || from > to) return [];
  const m = group(L, l => l.d), out = [];
  let guard = 0;
  for (let d = from; d && d <= to && guard++ < 3660; d = addDays(d, 1)) out.push(Object.assign({ d, dow: pd(d).getDay() }, A.sum(m.get(d) || [])));
  return out;
};
A.heat = function (L) {
  const cell = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => new Set()));
  for (const l of L) {
    if (l.q > 0 && !A.isVoucher(l)) {
      const dow = pd(l.d).getDay(), hr = (l.h >= 0 && l.h <= 23) ? l.h : 0;
      if (dow >= 0 && dow <= 6) cell[dow][hr].add(l.inv);
    }
  }
  return cell.map(r => r.map(s => s.size));
};
A.byField = function (L, f, labelFn) {
  const m = group(L.filter(l => !A.isVoucher(l)), f), out = [];
  for (const [k, ls] of m) {
    const sales = sum(ls, l => l.gr), net = sum(ls, l => l.net), q = sum(ls, l => l.q);
    out.push({ k, n: labelFn ? labelFn(k, ls) : k, sales, net, q, lines: ls });
  }
  return out.sort((a, b) => b.sales - a.sales);
};
A.topSku = L => A.byField(L, l => l.sku || l.nm, (k, ls) => ls[0].nm || k);
A.target = m => Object.assign({ store: { sales: 0, ea: 0 }, ra: {} }, App.data.targets[m] || {});
A.dowAvg = function (daily) {
  const a = Array.from({ length: 7 }, () => ({ s: 0, n: 0 }));
  for (const d of daily) if (d.d <= A.lastDay() && d.sales !== 0) { a[d.dow].s += d.sales; a[d.dow].n++; }
  return a.map((x, i) => ({ dow: i, avg: x.n ? x.s / x.n : 0, n: x.n }));
};

/* Dasar umum yang dipakai banyak halaman */
A.ctx = function () {
  const r = A.range();
  if (!r) return null;
  const L = A.lines(r.from, r.to);
  const all = A.sum(L);
  const pr = A.prevRange(r);
  const PL = pr ? A.lines(pr.from, pr.to) : [];
  const prevS = PL.length ? A.sum(PL) : null;
  const tg = r.month ? A.target(r.month) : null;
  return { r, L, all, ra: A.byRA(L), prev: prevS, pr, tg, daily: A.daily(L, r.from, r.dataTo) };
};

/* Target & proyeksi untuk satu bulan */
A.pace = function (c) {
  const { r, all, tg } = c;
  if (!tg || !tg.store.sales) return null;
  const target = tg.store.sales, ach = all.sales / target * 100;
  const proj = all.sales / r.elapsed * r.total;
  const need = r.remaining > 0 ? Math.max(0, target - all.sales) / r.remaining : 0;
  return { target, ach, proj, projPct: proj / target * 100, need, gap: Math.max(0, target - all.sales), avg: all.sales / r.elapsed };
};

/* Insight otomatis dalam bahasa sehari-hari */
A.insights = function (c) {
  const out = [], { r, all, ra, daily } = c;
  const add = (t, h) => out.push({ t, h });
  const pace = A.pace(c);
  if (pace) {
    if (r.remaining > 0) {
      if (pace.projPct >= 100) add('ok', `Dengan laju sekarang (${rp(pace.avg)}/hari), bulan ini diproyeksikan <b>${rp(pace.proj)}</b> atau ${pc(pace.projPct, 0)} dari target. Pertahankan.`);
      else add('bad', `Laju sekarang hanya memproyeksikan <b>${pc(pace.projPct, 0)}</b> dari target. Butuh <b>${rp(pace.need)}/hari</b> selama ${r.remaining} hari ke depan (laju sekarang ${rp(pace.avg)}).`);
    } else add(pace.ach >= 100 ? 'ok' : 'bad', `Bulan ditutup di <b>${pc(pace.ach, 1)}</b> dari target.`);
  }
  const d = A.dowAvg(daily).filter(x => x.n >= 1).sort((a, b) => b.avg - a.avg);
  if (d.length >= 4) add('', `Hari paling kuat: <b>${HARI[d[0].dow]}</b> (rata-rata ${rpS(d[0].avg)}). Terlemah: <b>${HARI[d[d.length - 1].dow]}</b> (${rpS(d[d.length - 1].avg)}). Atur jadwal libur dan briefing mengikuti pola ini.`);
  const hm = A.heat(c.L), hs = Array(24).fill(0);
  hm.forEach(r2 => r2.forEach((v, h) => hs[h] += v));
  const tot = sum(hs);
  if (tot > 20) {
    let bi = 0, bs = 0;
    for (let h = 0; h < 22; h++) { const s = hs[h] + hs[h + 1] + hs[h + 2]; if (s > bs) { bs = s; bi = h; } }
    add('', `Jam tersibuk <b>${pad(bi)}.00 - ${pad(bi + 3)}.00</b> (${pc(bs / tot * 100, 0)} dari seluruh transaksi). Pastikan semua RA di lantai dan kasir siap pada jam ini.`);
  }
  const rs = ra.filter(x => x.trx >= 8);
  if (rs.length >= 2) {
    const lowU = rs.slice().sort((a, b) => a.upt - b.upt)[0];
    if (lowU.upt < all.upt - 0.08) add('warn', `UPT <b>${esc(lowU.ra)}</b> ${fmt(lowU.upt, 2)}, di bawah rata-rata toko ${fmt(all.upt, 2)}. Coaching: tawarkan item pendamping (kaos kaki, topi, botol) sebelum ke kasir.`);
    const lowA = rs.slice().sort((a, b) => a.atv - b.atv)[0];
    if (lowA.atv < all.atv * .85) add('warn', `ATV/BS <b>${esc(lowA.ra)}</b> ${rpS(lowA.atv)}, jauh di bawah rata-rata toko ${rpS(all.atv)}. Coaching: arahkan ke produk bernilai lebih tinggi / bundling.`);
    const top = rs[0];
    add('ok', `Penjualan terbesar: <b>${esc(top.ra)}</b> (${rp(top.sales)}, ${pc(all.sales ? top.sales / all.sales * 100 : 0, 0)} kontribusi toko).`);
  }
  if (all.discPct > 22) add('warn', `Rata-rata diskon ${pc(all.discPct)} dari harga normal. Cek apakah promo menggerus margin atau sudah sesuai strategi.`);
  if (all.retPct > 3) add('bad', `Nilai retur ${pc(all.retPct)} dari penjualan (${rp(all.retV)}). Telusuri alasan retur terbanyak.`);
  if (all.eaTrx) add('', `<b>Endless Aisle (Online):</b> ${rp(all.eaSales)} (${pc(all.eaPct)} dari sales) · ${fmt(all.eaTrx)} trx · UPT ${fmt(all.eaUpt, 2)} · BS ${rpS(all.eaAtv)}.`);
  if (typeof Stock !== 'undefined' && App.data.inv) {
    try {
      const f = Stock.flags(c);
      if (f.refill.length) add('warn', `<b>${f.refill.length} produk</b> sudah terjual tetapi display-nya kosong sedangkan stok masih di gudang. Buka menu Isi Ulang.`);
      if (f.out.length) add('bad', `<b>${f.out.length} produk</b> terjual dan stok totalnya habis. Pertimbangkan permintaan stok.`);
    } catch (e) { console.error(e); }
  }
  return out;
};
