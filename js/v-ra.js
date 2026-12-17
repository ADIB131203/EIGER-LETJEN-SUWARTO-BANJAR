'use strict';
/* Performa RA & Target. */

const intIn = v => parseInt(String(v || '').replace(/[^\d]/g, ''), 10) || 0;

const RA_SORTS = [['sales', 'Penjualan'], ['trx', 'Transaksi'], ['upt', 'UPT'], ['atv', 'BS / ATV'], ['discPct', 'Diskon'], ['eaSales', 'Endless Aisle']];
App.views.ra = {
  title: 'Performa RA',
  render() {
    const c = A.ctx();
    if (!c) return needData();
    const vs = App.vs.ra = App.vs.ra || { sort: 'sales' };
    if (vs.sort === 'net') vs.sort = 'sales';
    if (vs.sort === 'eaNet') vs.sort = 'eaSales';
    const { r, all, ra, tg } = c;
    const sorted = ra.slice().sort((a, b) => vs.sort === 'discPct' ? a.discPct - b.discPct : b[vs.sort] - a[vs.sort]);
    const chipCmp = (v, avg, inv, d = 2) => {
      if (!avg) return '';
      const good = inv ? v <= avg : v >= avg;
      return `<span class="chip ${good ? 'ok' : 'warn'}" title="Rata-rata toko">${good ? '▲' : '▼'}</span>`;
    };
    const cards = sorted.map((x, i) => {
      const t = tg && (tg.ra[x.ra] || {}).sales;
      return `<div class="card rac" data-act="raDetail" data-ra="${esc(x.ra)}" tabindex="0" role="button">
        <div class="row sp"><div class="row" style="flex-wrap:nowrap"><span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${i + 1}</span><div><div class="b">${esc(x.ra)}</div><div class="mut sm-t">${pc(all.sales ? x.sales / all.sales * 100 : 0, 0)} kontribusi toko</div></div></div>
        <div class="right"><div class="b" style="font-size:18px">${rp(x.sales)}</div>${t ? `<div class="sm-t mut">${pc(x.sales / t * 100, 0)} dari target</div>` : ''}</div></div>
        ${t ? `<div class="bar ${x.sales / t >= .9 ? '' : 'acc'}" style="margin-top:10px"><i style="width:${Math.min(100, x.sales / t * 100)}%"></i></div>` : ''}
        <div class="mini"><div><small>Transaksi</small><b>${fmt(x.trx)}</b></div><div><small>UPT</small><b>${fmt(x.upt, 2)}</b> ${chipCmp(x.upt, all.upt)}</div><div><small>BS / ATV</small><b>${rpS(x.atv)}</b> ${chipCmp(x.atv, all.atv)}</div><div><small>Diskon</small><b>${pc(x.discPct, 0)}</b> ${chipCmp(x.discPct, all.discPct, true)}</div></div>
        ${(x.eaTrx || x.retQ) ? `<div class="sm-t mut" style="margin-top:8px">${x.eaTrx ? `Endless Aisle: <b>${rpS(x.eaSales)}</b> (${x.eaTrx} trx · UPT ${fmt(x.eaUpt, 2)})` : ''}${x.eaTrx && x.retQ ? ' · ' : ''}${x.retQ ? 'Retur ' + x.retQ + ' pcs' : ''}</div>` : ''}</div>`;
    }).join('');
    return `<div class="stack">
      <div class="row sp">${periodBar()}<button class="btn sec sm" data-act="raExcel">${ic('down')} Unduh Excel</button></div>
      <div class="grid g4 keep">
        <div class="card kpi"><div class="l">Sales toko (Gross)</div><div class="v">${rpS(all.sales)}</div><div class="s">tanpa voucher</div></div>
        <div class="card kpi"><div class="l">UPT toko</div><div class="v">${fmt(all.upt, 2)}</div><div class="s">tanpa paper bag</div></div>
        <div class="card kpi"><div class="l">BS / ATV toko</div><div class="v">${rpS(all.atv)}</div><div class="s">gross per invoice</div></div>
        <div class="card kpi"><div class="l">Transaksi</div><div class="v">${fmt(all.trx)}</div><div class="s">invoice unik · ${ra.length} RA</div></div></div>
      <div class="row sp"><div class="mut sm-t">Urutkan:</div>${tabsHtml(RA_SORTS, vs.sort, 'raSort')}</div>
      <div class="grid g2">${cards}</div>
      <div class="note">Sales dihitung dari <b>Gross Amount</b> (tidak termasuk penjualan voucher). Transaksi dihitung dari jumlah <b>Invoice No unik</b>. UPT tidak memasukkan Paper Bag${App.cfg.excl ? ` (${esc(App.cfg.excl)})` : ''}. Endless Aisle (pembelian online) dihitung KPI-nya tersendiri. Ketuk kartu RA untuk coaching.</div>
    </div>`;
  }
};
App.acts.raSort = el => { App.vs.ra.sort = el.dataset.v; App.render(); };
App.acts.raExcel = () => {
  const c = A.ctx(); if (!c) return;
  const head = ['Peringkat', 'RA', 'Sales Gross', 'Kontribusi %', 'Transaksi (Inv)', 'Item UPT', 'UPT', 'BS/ATV', 'Diskon %', 'Retur (pcs)', 'Retur (Rp)', 'EA Sales Gross', 'EA Trx', 'EA UPT', 'EA BS/ATV'];
  const rows = [head].concat(c.ra.map((x, i) => [i + 1, x.ra, Math.round(x.sales), +(x.sales / (c.all.sales || 1) * 100).toFixed(1), x.trx, x.unitsU, +x.upt.toFixed(2), Math.round(x.atv), +x.discPct.toFixed(1), x.retQ, Math.round(x.retV), Math.round(x.eaSales), x.eaTrx, +x.eaUpt.toFixed(2), Math.round(x.eaAtv)]));
  rows.push(['', 'TOTAL TOKO', Math.round(c.all.sales), 100, c.all.trx, c.all.unitsU, +c.all.upt.toFixed(2), Math.round(c.all.atv), +c.all.discPct.toFixed(1), c.all.retQ, Math.round(c.all.retV), Math.round(c.all.eaSales), c.all.eaTrx, +c.all.eaUpt.toFixed(2), Math.round(c.all.eaAtv)]);
  const days = c.daily.map(d => d.d), names = c.ra.map(x => x.ra);
  const byD = {}; c.L.forEach(l => { if (A.isVoucher(l)) return; const k = l.ra + '|' + l.d; byD[k] = (byD[k] || 0) + l.gr; });
  const m = [['Tanggal'].concat(names, ['Total'])];
  days.forEach(d => m.push([d].concat(names.map(n => Math.round(byD[n + '|' + d] || 0)), [Math.round(sum(names, n => byD[n + '|' + d] || 0))])));
  exportXlsx([{ name: 'Peringkat RA', rows, widths: [10, 30, 16, 12, 13, 10, 8, 12, 10, 11, 14, 16, 10, 9, 13] }, { name: 'Harian per RA', rows: m, widths: [12].concat(names.map(() => 18), [16]) }], `Performa-RA_${c.r.from}_${c.r.dataTo}.xlsx`);
};

App.acts.raDetail = el => {
  const name = el.dataset.ra, c = A.ctx(); if (!c) return;
  const L = c.L.filter(l => l.ra === name && !A.isVoucher(l)), s = A.sum(L), all = c.all;
  const daily = A.daily(L, c.r.from, c.r.dataTo);
  const cat = A.byField(L, l => l.c3 || '-').slice(0, 5);
  const sku = A.topSku(L.filter(l => l.q > 0)).sort((a, b) => b.q - a.q).slice(0, 5);
  const hs = Array(24).fill(0); L.forEach(l => { if (l.q > 0) hs[l.h] += l.gr; });
  const bestH = hs.indexOf(Math.max(...hs));
  const cmp = (l, v, avg, f, inv) => `<tr><td>${l}</td><td class="r b">${f(v)}</td><td class="r mut">${f(avg)}</td><td class="r">${avg ? `<span class="chip ${(inv ? v <= avg : v >= avg) ? 'ok' : 'warn'}">${v >= avg ? '+' : ''}${fmt((v - avg) / (avg || 1) * 100, 0)}%</span>` : ''}</td></tr>`;
  const tips = [];
  if (all.upt && s.upt < all.upt - .05) tips.push(`UPT ${fmt(s.upt, 2)} di bawah toko (${fmt(all.upt, 2)}). Latih tawaran item pendamping saat pelanggan menuju kasir.`);
  else if (s.upt >= all.upt) tips.push(`UPT ${fmt(s.upt, 2)} sudah di atas rata-rata toko. Jadikan contoh cara menawarkan item tambahan.`);
  if (all.atv && s.atv < all.atv * .9) tips.push(`BS/ATV ${rpS(s.atv)} di bawah toko (${rpS(all.atv)}). Arahkan ke produk bernilai lebih tinggi atau paket bundling.`);
  if (all.discPct && s.discPct > all.discPct + 4) tips.push(`Porsi diskon ${pc(s.discPct)} lebih tinggi dari toko (${pc(all.discPct)}). Coba tawarkan produk harga normal lebih dulu.`);
  if (s.retPct > 4) tips.push(`Retur ${pc(s.retPct)} dari penjualannya. Pastikan konsultasi ukuran dan fungsi produk sudah tepat.`);
  const t = c.tg && (c.tg.ra[name] || {}).sales;
  if (t) { const gap = Math.max(0, t - s.sales); tips.push(`Target ${rp(t)}: tercapai ${pc(s.sales / t * 100, 0)}${c.r.remaining ? `, butuh ${rp(gap / c.r.remaining)}/hari lagi` : ''}.`); }
  openModal(modalHead(esc(name)) + `
    <div class="grid g3 keep"><div class="card kpi"><div class="l">Sales (Gross)</div><div class="v" style="font-size:20px">${rp(s.sales)}</div></div><div class="card kpi"><div class="l">Transaksi (Inv)</div><div class="v" style="font-size:20px">${fmt(s.trx)}</div></div><div class="card kpi"><div class="l">Item (UPT)</div><div class="v" style="font-size:20px">${fmt(s.unitsU)}</div></div></div>
    ${s.eaTrx ? `<div class="card" style="margin-top:12px"><h3>KPI Endless Aisle (Online)</h3><div class="grid g4 keep"><div class="kpi"><div class="l">Sales EA</div><div class="v" style="font-size:16px">${rpS(s.eaSales)}</div></div><div class="kpi"><div class="l">Trx EA</div><div class="v" style="font-size:16px">${fmt(s.eaTrx)}</div></div><div class="kpi"><div class="l">UPT EA</div><div class="v" style="font-size:16px">${fmt(s.eaUpt, 2)}</div></div><div class="kpi"><div class="l">BS EA</div><div class="v" style="font-size:16px">${rpS(s.eaAtv)}</div></div></div></div>` : ''}
    <div class="card" style="margin-top:12px"><h3>Penjualan harian (Gross)</h3>${barChart(daily.map(d => ({ l: fdl(d.d), s: pd(d.d).getDate(), v: Math.max(0, d.sales) })), { h: 150 })}</div>
    <div class="card" style="margin-top:12px"><h3>Dibanding rata-rata toko</h3><table><thead><tr><th>Ukuran</th><th class="r">RA</th><th class="r">Toko</th><th class="r"></th></tr></thead><tbody>
      ${cmp('UPT', s.upt, all.upt, v => fmt(v, 2))}${cmp('BS / ATV', s.atv, all.atv, rp)}${cmp('Diskon', s.discPct, all.discPct, v => pc(v), true)}${cmp('Retur', s.retPct, all.retPct, v => pc(v), true)}</tbody></table></div>
    <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Kategori terkuat</h3>${hbars(cat.map(x => ({ n: x.n, v: x.sales, x: rpS(x.sales) })))}</div>
    <div class="card"><h3>Produk paling banyak dijual</h3>${sku.map(x => `<div class="row sp sm-t" style="padding:5px 0;border-bottom:1px solid var(--line)"><span>${esc(x.n)}</span><b>${fmt(x.q)}</b></div>`).join('') || '<div class="mut">-</div>'}</div></div>
    <div class="card" style="margin-top:12px"><h3>Bahan coaching</h3>${tips.map(x => `<div class="ins"><span class="dot"></span><div>${x}</div></div>`).join('')}${Math.max(...hs) > 0 ? `<div class="ins"><span class="dot"></span><div>Jam paling produktif sekitar <b>${pad(bestH)}.00</b>.</div></div>` : ''}</div>`, true);
};

/* ---------- Target ---------- */
App.views.target = {
  title: 'Target',
  render() {
    const months = A.months();
    const last = months[months.length - 1] || ymd(new Date()).slice(0, 7);
    const nxt = (() => { const [y, m] = last.split('-').map(Number); const d = new Date(y, m, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); })();
    const opts = Array.from(new Set(months.concat([nxt]))).sort().reverse();
    const vs = App.vs.target = App.vs.target || {};
    const m = vs.m && opts.includes(vs.m) ? vs.m : (A.range() && A.range().month) || last;
    vs.m = m;
    const tg = A.target(m);
    const names = Array.from(new Set(App.data.sales.filter(l => !A.isVoucher(l)).map(l => l.ra))).sort();
    const L = A.lines(m + '-01', m + '-' + pad(dim(m)));
    const byRa = {}; A.byRA(L).forEach(x => byRa[x.ra] = x);
    const St = A.sum(L);
    const lastD = A.lastDay(), end = m + '-' + pad(dim(m));
    const elapsed = lastD >= m + '-01' ? Math.min(diffDays(m + '-01', lastD < end ? lastD : end) + 1, dim(m)) : 0, rem = dim(m) - elapsed;
    const row = (name, t, s) => {
      const gap = Math.max(0, t - s);
      return `<tr><td class="b">${esc(name)}</td><td><input class="in sm" inputmode="numeric" style="min-width:120px" value="${t || ''}" placeholder="0" data-chg="tgRa" data-ra="${esc(name)}" data-k="sales" aria-label="Target ${esc(name)}"></td><td class="r">${rp(s)}</td><td class="r">${t ? `<span class="chip ${s / t >= 1 ? 'ok' : s / t >= .8 ? 'warn' : 'bad'}">${pc(s / t * 100, 0)}</span>` : '-'}</td><td class="r">${t ? rp(gap) : '-'}</td><td class="r">${t && rem > 0 ? rp(gap / rem) : '-'}</td></tr>`;
    };
    return `<div class="stack">
      <div class="row sp"><h3 class="sec-h" style="margin:0">Target bulanan</h3><select class="in" style="width:auto" data-chg="tgMonth" aria-label="Bulan">${opts.map(o => `<option value="${o}" ${o === m ? 'selected' : ''}>${monthLabel(o)}</option>`).join('')}</select></div>
      <div class="card"><h3>Target toko · ${monthLabel(m)}</h3><div class="fgrid"><div><label class="f" for="tgS">Target sales toko — Gross (Rp)</label><input id="tgS" class="in" inputmode="numeric" value="${tg.store.sales || ''}" placeholder="mis. 650000000" data-chg="tgStore" data-k="sales"></div>
        <div><label class="f" for="tgE">Target Endless Aisle — Online (Rp)</label><input id="tgE" class="in" inputmode="numeric" value="${tg.store.ea || ''}" placeholder="mis. 50000000" data-chg="tgStore" data-k="ea"></div></div>
        ${tg.store.sales ? `<div style="margin-top:14px"><div class="row sp sm-t"><span>Capaian Toko ${rp(St.sales)}</span><b>${pc(St.sales / tg.store.sales * 100)}</b></div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, St.sales / tg.store.sales * 100)}%"></i></div><div class="sm-t mut" style="margin-top:6px">${rem > 0 ? `Sisa ${rem} hari · butuh ${rp(Math.max(0, tg.store.sales - St.sales) / rem)}/hari` : 'Periode selesai'}</div></div>` : ''}
        ${tg.store.ea ? `<div style="margin-top:14px"><div class="row sp sm-t"><span>Capaian Endless Aisle ${rp(St.eaSales)} (${St.eaTrx} trx)</span><b>${pc(St.eaSales / tg.store.ea * 100)}</b></div><div class="bar ${St.eaSales / tg.store.ea >= .9 ? '' : 'acc'}" style="margin-top:6px"><i style="width:${Math.min(100, St.eaSales / tg.store.ea * 100)}%"></i></div><div class="sm-t mut" style="margin-top:6px">${rem > 0 ? `Sisa ${rem} hari · butuh ${rp(Math.max(0, tg.store.ea - St.eaSales) / rem)}/hari` : 'Periode selesai'}</div></div>` : ''}</div>
      <div class="card"><div class="row sp"><h3 style="margin:0">Target per RA</h3><div class="row"><button class="btn sec sm" data-act="tgSplit">Bagi rata dari target toko</button><button class="btn sec sm" data-act="tgCopy">Salin bulan lalu</button></div></div>
        ${names.length ? `<div class="tbl-w" style="margin-top:10px"><table><thead><tr><th>RA</th><th>Target (Rp)</th><th class="r">Capaian</th><th class="r">%</th><th class="r">Kurang</th><th class="r">Butuh/hari</th></tr></thead><tbody>${names.map(n => row(n, (tg.ra[n] || {}).sales || 0, (byRa[n] || { sales: 0 }).sales)).join('')}</tbody></table></div>` : '<div class="mut" style="margin-top:10px">Daftar RA muncul setelah file DSR diunggah.</div>'}</div></div>`;
  }
};
App.acts.tgMonth = el => { App.vs.target = { m: el.value }; App.render(); };
App.acts.tgStore = el => {
  const m = App.vs.target.m; const t = A.target(m);
  t.store[el.dataset.k] = intIn(el.value); App.data.targets[m] = t; App.save('targets'); App.render();
};
App.acts.tgRa = el => {
  const m = App.vs.target.m; const t = A.target(m);
  t.ra[el.dataset.ra] = Object.assign(t.ra[el.dataset.ra] || {}, { [el.dataset.k]: intIn(el.value) }); App.data.targets[m] = t; App.save('targets'); App.render();
};
App.acts.tgSplit = () => {
  const m = App.vs.target.m; const t = A.target(m);
  let names = Array.from(new Set(App.data.sales.filter(l => !A.isVoucher(l) && l.d.slice(0, 7) === m).map(l => l.ra)));
  if (!names.length) names = Array.from(new Set(App.data.sales.filter(l => !A.isVoucher(l)).map(l => l.ra)));
  if (!t.store.sales) return toast('Isi target toko dulu');
  if (!names.length) return toast('Belum ada data RA');
  const each = Math.round(t.store.sales / names.length / 1000) * 1000;
  names.forEach(n => t.ra[n] = Object.assign(t.ra[n] || {}, { sales: each }));
  App.data.targets[m] = t; App.save('targets'); App.render(); toast('Target dibagi rata. Silakan sesuaikan.');
};
App.acts.tgCopy = () => {
  const m = App.vs.target.m;
  const [y, mo] = m.split('-').map(Number), d = new Date(y, mo - 2, 1), pm = d.getFullYear() + '-' + pad(d.getMonth() + 1);
  const src = App.data.targets[pm]; if (!src) return toast('Bulan lalu belum punya target');
  App.data.targets[m] = JSON.parse(JSON.stringify(src)); App.save('targets'); App.render(); toast('Target ' + monthLabel(pm) + ' disalin');
};
