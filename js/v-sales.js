'use strict';
/* Analisa penjualan: tren, jam & hari, kategori, produk, promo, endless aisle. */

const SALES_TABS = [['tren', 'Tren harian'], ['jam', 'Jam & hari'], ['kat', 'Kategori'], ['prod', 'Produk'], ['promo', 'Promo & tipe'], ['ea', 'Endless Aisle']];
App.views.sales = {
  title: 'Analisa Penjualan',
  render() {
    const c = A.ctx();
    if (!c) return needData();
    const vs = App.vs.sales = App.vs.sales || { tab: 'tren', q: '', by: 'q' };
    const body = ({ tren: salesTren, jam: salesJam, kat: salesKat, prod: salesProd, promo: salesPromo, ea: salesEA })[vs.tab](c, vs);
    return `<div class="stack"><div class="row sp">${periodBar()}<button class="btn sec sm" data-act="salesExcel">${ic('down')} Unduh Excel</button></div>${tabsHtml(SALES_TABS, vs.tab, 'salesTab')}${body}</div>`;
  }
};
App.acts.salesTab = el => { App.vs.sales.tab = el.dataset.v; App.render(); };
App.acts.salesQ = el => { App.vs.sales.q = el.value; const t = $('#prodBody'); if (t) { const c = A.ctx(); if (c) t.innerHTML = salesProdRows(c, App.vs.sales); } else App.render(); };
App.acts.salesBy = el => { App.vs.sales.by = el.dataset.v; App.render(); };

function salesTren(c) {
  const lastD = A.lastDay();
  const wk = c.daily.filter(d => d.dow >= 1 && d.dow <= 5 && d.sales), we = c.daily.filter(d => (d.dow === 0 || d.dow === 6) && d.sales);
  const avg = a => a.length ? sum(a, x => x.sales) / a.length : 0;
  const rows = c.daily.slice().reverse().map(d => `<tr><td class="nowrap">${fd(d.d)}</td><td>${HARI[d.dow]}</td><td class="r b">${rp(d.sales)}</td><td class="r">${d.trx}</td><td class="r">${d.trx ? fmt(d.upt, 2) : '-'}</td><td class="r">${d.trx ? rpS(d.atv) : '-'}</td><td class="r">${d.retQ || '-'}</td></tr>`).join('');
  return `<div class="card"><h3>Penjualan harian (Gross, non-voucher)</h3>${barChart(c.daily.map(d => ({ l: fdl(d.d), s: pd(d.d).getDate(), v: Math.max(0, d.sales), hi: d.d === lastD })))}</div>
  <div class="grid g3 keep"><div class="card kpi"><div class="l">Rata-rata hari kerja</div><div class="v" style="font-size:20px">${rpS(avg(wk))}</div></div><div class="card kpi"><div class="l">Rata-rata akhir pekan</div><div class="v" style="font-size:20px">${rpS(avg(we))}</div></div><div class="card kpi"><div class="l">Selisih</div><div class="v" style="font-size:20px">${avg(wk) ? (avg(we) >= avg(wk) ? '+' : '') + fmt((avg(we) - avg(wk)) / avg(wk) * 100, 0) + '%' : '-'}</div><div class="s">akhir pekan vs hari kerja</div></div></div>
  <div class="card"><div class="tbl-w"><table><thead><tr><th>Tanggal</th><th>Hari</th><th class="r">Sales Gross</th><th class="r">Trx</th><th class="r">UPT</th><th class="r">BS/ATV</th><th class="r">Retur</th></tr></thead><tbody>${rows}</tbody>
  <tfoot><tr><td colspan="2">Total</td><td class="r">${rp(c.all.sales)}</td><td class="r">${c.all.trx}</td><td class="r">${fmt(c.all.upt, 2)}</td><td class="r">${rpS(c.all.atv)}</td><td class="r">${c.all.retQ || '-'}</td></tr></tfoot></table></div></div>`;
}

function salesJam(c) {
  const hm = A.heat(c.L);
  let mn = 23, mx = 0, max = 1;
  hm.forEach(r => r.forEach((v, h) => { if (v) { mn = Math.min(mn, h); mx = Math.max(mx, h); max = Math.max(max, v); } }));
  if (mx < mn) return empty('Belum ada transaksi pada periode ini');
  const hrs = []; for (let h = mn; h <= mx; h++) hrs.push(h);
  const order = [1, 2, 3, 4, 5, 6, 0];
  let g = `<div class="heat" style="grid-template-columns:44px repeat(${hrs.length},minmax(24px,1fr))"><div></div>${hrs.map(h => `<div class="hd">${pad(h)}</div>`).join('')}`;
  order.forEach(d => { g += `<div class="hd" style="justify-items:start">${HARI[d].slice(0, 3)}</div>` + hrs.map(h => { const v = hm[d][h]; return `<div class="c" title="${HARI[d]} ${pad(h)}.00: ${v} transaksi" style="background:${v ? `color-mix(in srgb,var(--brand2) ${Math.max(10, v / max * 90)}%,var(--soft))` : 'var(--soft)'};${v / max > .6 ? 'color:#fff' : ''}">${v || ''}</div>`; }).join(''); });
  g += '</div>';
  const hs = hrs.map(h => ({ n: pad(h) + '.00', v: sum(hm.map(r => r[h])), x: '' }));
  hs.forEach(x => x.x = fmt(x.v) + ' trx');
  const dow = A.dowAvg(c.daily).filter(x => x.n);
  const dd = order.map(d => dow.find(x => x.dow === d)).filter(Boolean).map(x => ({ n: HARI[x.dow] + ' (' + x.n + ' hari)', v: x.avg, x: rpS(x.avg) }));
  return `<div class="card"><h3>Peta keramaian <small>jumlah invoice per jam</small></h3><div class="tbl-w">${g}</div></div>
  <div class="grid g2"><div class="card"><h3>Transaksi per jam</h3>${hbars(hs)}</div><div class="card"><h3>Rata-rata sales per hari dalam seminggu</h3>${hbars(dd)}</div></div>
  <div class="note">Gunakan peta ini untuk mengatur jam istirahat, pembagian zona RA, dan waktu briefing agar semua siap di jam ramai.</div>`;
}

function salesKat(c) {
  const mk = (arr, tot) => arr.slice(0, 12).map(x => ({ n: x.n || '-', v: x.sales, x: pc(tot ? x.sales / tot * 100 : 0, 0) + ' · ' + rpS(x.sales) }));
  const tot = c.all.sales;
  const c3 = A.byField(c.L, l => l.c3 || '-'), c4 = A.byField(c.L, l => l.c4 || '-');
  const cnt = c3.map(x => `<tr><td>${esc(x.n)}</td><td class="r">${fmt(x.q)}</td><td class="r b">${rp(x.sales)}</td><td class="r">${pc(tot ? x.sales / tot * 100 : 0)}</td></tr>`).join('');
  return `<div class="grid g2"><div class="card"><h3>Kategori utama</h3>${hbars(mk(c3, tot))}</div><div class="card"><h3>Sub-kategori</h3>${hbars(mk(c4, tot))}</div></div>
  <div class="card"><h3>Rincian kategori utama</h3><div class="tbl-w"><table><thead><tr><th>Kategori</th><th class="r">Qty</th><th class="r">Sales Gross</th><th class="r">Porsi</th></tr></thead><tbody>${cnt}</tbody></table></div></div>`;
}

function salesProdRows(c, vs) {
  let items = A.topSku(c.L);
  const q = vs.q.trim().toLowerCase();
  if (q) items = items.filter(x => (x.n + ' ' + x.k).toLowerCase().includes(q));
  items = items.sort((a, b) => vs.by === 'sales' ? b.sales - a.sales : b.q - a.q).slice(0, 40);
  return items.map((x, i) => `<tr><td>${i + 1}</td><td><div class="pcell">${prodThumb(x.k, x.n)}<div>${esc(x.n)}<div class="mut sm-t">${esc(x.k)}</div></div></div></td><td class="mut sm-t">${esc(x.lines[0].c4 || x.lines[0].c3 || '')}</td><td class="r b">${fmt(x.q)}</td><td class="r">${rp(x.sales)}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Tidak ada hasil.</td></tr>';
}
function salesProd(c, vs) {
  if (vs.by === 'net') vs.by = 'sales';
  return `<div class="card"><div class="row sp"><h3 style="margin:0">Produk terlaris</h3><div class="row">${tabsHtml([['q', 'Qty'], ['sales', 'Rupiah']], vs.by, 'salesBy')}</div></div>
  <input class="in" id="prodQ" style="margin:12px 0" placeholder="Cari nama atau kode SKU…" value="${esc(vs.q)}" data-inp="salesQ" aria-label="Cari produk">
  <div class="tbl-w"><table><thead><tr><th>#</th><th>Produk</th><th>Kategori</th><th class="r">Qty</th><th class="r">Sales Gross</th></tr></thead><tbody id="prodBody">${salesProdRows(c, vs)}</tbody></table></div></div>`;
}

function salesPromo(c) {
  const L = c.L.filter(l => l.q > 0 && !A.isVoucher(l));
  const withP = L.filter(l => l.pn && !/^shopping bag$/i.test(l.pn) && l.gr > 10), tot = sum(L, l => l.gr);
  const pm = A.byField(withP, l => l.pn).map(x => ({ n: x.n, sales: x.sales, q: x.q, disc: sum(x.lines, l => l.pv || l.dc), gr: sum(x.lines, l => l.gr) }));
  const tp = A.byField(c.L, l => l.type);
  return `<div class="grid g3 keep"><div class="card kpi"><div class="l">Sales promo</div><div class="v" style="font-size:20px">${pc(tot ? sum(withP, l => l.gr) / tot * 100 : 0, 0)}</div><div class="s">dari gross sales</div></div>
  <div class="card kpi"><div class="l">Total potongan</div><div class="v" style="font-size:20px">${rpS(c.all.disc)}</div><div class="s">${pc(c.all.discPct)} dari gross amount</div></div>
  <div class="card kpi"><div class="l">Item tanpa promo</div><div class="v" style="font-size:20px">${pc(100 - c.all.promoPct, 0)}</div><div class="s">dari item terjual</div></div></div>
  <div class="card"><h3>Efektivitas promo</h3><div class="tbl-w"><table><thead><tr><th>Promo</th><th class="r">Qty</th><th class="r">Potongan</th><th class="r">Sales Gross</th><th class="r">Diskon efektif</th></tr></thead><tbody>${pm.map(x => `<tr><td>${esc(x.n)}</td><td class="r">${fmt(x.q)}</td><td class="r">${rp(x.disc)}</td><td class="r b">${rp(x.sales)}</td><td class="r">${pc(x.gr ? x.disc / x.gr * 100 : 0, 0)}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Tidak ada promo tercatat.</td></tr>'}</tbody></table></div></div>
  <div class="card"><h3>Tipe transaksi</h3>${hbars(tp.map(x => ({ n: x.n, v: Math.max(0, x.sales), x: pc(c.all.sales ? x.sales / c.all.sales * 100 : 0, 0) + ' · ' + rpS(x.sales) })))}</div>`;
}

function salesEA(c) {
  const eaL = c.L.filter(l => l.type === 'Endless Aisle' && !A.isVoucher(l));
  const { all, tg } = c;
  if (!eaL.length) return empty('Belum ada transaksi Endless Aisle', 'Transaksi pembelian online (Endless Aisle) pada periode ini belum tercatat.');
  const eaT = tg ? tg.store.ea : 0;
  const eaAch = eaT ? all.eaSales / eaT * 100 : 0;
  const byRa = A.byRA(eaL);
  const byInv = Array.from(group(eaL, l => l.inv)).map(([inv, ls]) => {
    const s = A.sum(ls);
    return { inv, d: ls[0].d, ra: ls[0].ra, st: ls[0].st, sales: s.sales, q: s.unitsU, items: ls.filter(x => !A.isNonUpt(x, A.exRx())).map(x => x.nm).join('; ') };
  }).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : (a.inv < b.inv ? 1 : -1));
  return `<div class="grid g4 keep">
    <div class="card kpi"><div class="l">Sales EA (Gross)</div><div class="v" style="font-size:20px">${rp(all.eaSales)}</div><div class="s">${pc(all.eaPct)} dari sales toko</div></div>
    <div class="card kpi"><div class="l">Transaksi EA</div><div class="v" style="font-size:20px">${fmt(all.eaTrx)}</div><div class="s">invoice online unik</div></div>
    <div class="card kpi"><div class="l">UPT EA</div><div class="v" style="font-size:20px">${fmt(all.eaUpt, 2)}</div><div class="s">${fmt(all.eaUnitsU)} item (tanpa bag)</div></div>
    <div class="card kpi"><div class="l">BS / ATV EA</div><div class="v" style="font-size:20px">${rpS(all.eaAtv)}</div><div class="s">gross per invoice</div></div>
  </div>
  ${eaT ? `<div class="card"><div class="row sp sm-t"><span>Target Endless Aisle: <b>${rp(eaT)}</b></span><b>${pc(eaAch)}</b></div><div class="bar ${eaAch >= 90 ? '' : 'acc'}" style="margin-top:8px"><i style="width:${Math.min(100, eaAch)}%"></i></div></div>` : ''}
  <div class="card"><h3>Peringkat RA — Endless Aisle</h3><div class="tbl-w"><table><thead><tr><th>#</th><th>RA</th><th class="r">Sales EA</th><th class="r">Trx</th><th class="r">Qty</th><th class="r">UPT</th><th class="r">BS/ATV</th></tr></thead><tbody>
    ${byRa.map((x, i) => `<tr><td>${i + 1}</td><td class="b">${esc(x.ra)}</td><td class="r b">${rp(x.sales)}</td><td class="r">${fmt(x.trx)}</td><td class="r">${fmt(x.unitsU)}</td><td class="r">${fmt(x.upt, 2)}</td><td class="r">${rpS(x.atv)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card"><h3>Daftar transaksi Endless Aisle <small>${fmt(byInv.length)} invoice</small></h3><div class="tbl-w"><table><thead><tr><th>Tanggal</th><th>Invoice</th><th>RA</th><th>Status</th><th>Produk</th><th class="r">Qty</th><th class="r">Sales Gross</th></tr></thead><tbody>
    ${byInv.map(x => `<tr><td class="nowrap">${fd(x.d)}</td><td class="nowrap sm-t">${esc(x.inv)}</td><td class="sm-t">${esc(x.ra)}</td><td><span class="chip ${x.st === 'delivered' ? 'ok' : 'warn'}">${esc(x.st || '-')}</span></td><td class="sm-t">${esc(x.items || '-')}</td><td class="r">${fmt(x.q)}</td><td class="r b">${rp(x.sales)}</td></tr>`).join('')}</tbody></table></div></div>`;
}

App.acts.salesExcel = () => {
  const c = A.ctx(); if (!c) return;
  const daily = [['Tanggal', 'Hari', 'Sales Gross', 'Transaksi (Inv)', 'UPT', 'BS/ATV', 'Diskon %', 'Retur pcs', 'EA Sales', 'EA Trx']].concat(c.daily.map(d => [d.d, HARI[d.dow], Math.round(d.sales), d.trx, +d.upt.toFixed(2), Math.round(d.atv), +d.discPct.toFixed(1), d.retQ, Math.round(d.eaSales), d.eaTrx]));
  const prod = [['SKU', 'Produk', 'Kategori', 'Qty', 'Sales Gross']].concat(A.topSku(c.L).sort((a, b) => b.q - a.q).map(x => [x.k, x.n, x.lines[0].c3, x.q, Math.round(x.sales)]));
  const cat = [['Kategori', 'Sub-kategori', 'Qty', 'Sales Gross']].concat(A.byField(c.L, l => (l.c3 || '-') + '|' + (l.c4 || '-')).map(x => [...x.k.split('|'), x.q, Math.round(x.sales)]));
  exportXlsx([{ name: 'Harian', rows: daily, widths: [12, 10, 15, 13, 8, 12, 10, 10, 14, 9] }, { name: 'Produk', rows: prod, widths: [16, 44, 16, 8, 14] }, { name: 'Kategori', rows: cat, widths: [18, 22, 8, 14] }], `Analisa-Penjualan_${c.r.from}_${c.r.dataTo}.xlsx`);
};
