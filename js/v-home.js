'use strict';
/* Beranda, bilah periode, laporan WhatsApp. */

function periodBar() {
  const r = A.range();
  if (!r) return '';
  const cur = r.month ? 'm:' + r.month : App.period.mode;
  const opts = A.months().slice().reverse().map(m => `<option value="m:${m}" ${cur === 'm:' + m ? 'selected' : ''}>${monthLabel(m)}</option>`).join('');
  const custom = App.period.mode === 'custom'
    ? `<input type="date" class="in sm" style="width:auto" value="${App.period.from || r.from}" data-chg="pFrom" aria-label="Dari tanggal"><span class="mut">s/d</span><input type="date" class="in sm" style="width:auto" value="${App.period.to || r.to}" data-chg="pTo" aria-label="Sampai tanggal">` : '';
  return `<div class="period">${ic('cal')}<select class="in" data-chg="period" aria-label="Periode">${opts}<option value="last7" ${cur === 'last7' ? 'selected' : ''}>7 hari terakhir</option><option value="all" ${cur === 'all' ? 'selected' : ''}>Semua data</option><option value="custom" ${cur === 'custom' ? 'selected' : ''}>Pilih tanggal…</option></select>${custom}</div>`;
}
App.acts.period = el => {
  const v = el.value;
  if (v.startsWith('m:')) App.period = { mode: 'month', v: v.slice(2) };
  else if (v === 'custom') { const l = A.lastDay(); App.period = { mode: 'custom', from: addDays(l, -13), to: l }; }
  else App.period = { mode: v };
  DB.set('period', App.period); App.render();
};
App.acts.pFrom = el => { if (!el.value) return; App.period.from = el.value; DB.set('period', App.period); App.render(); };
App.acts.pTo = el => { if (!el.value) return; App.period.to = el.value; DB.set('period', App.period); App.render(); };
App.acts.pick = () => $('#filePick').click();

const needData = (title) => empty(title || 'Belum ada data penjualan', 'Unggah file Daily Sales Report (DSR) dari sistem untuk mulai.', `<button class="btn" data-act="pick">${ic('upload')} Unggah file</button>`);

function dropzone(big) {
  return `<div class="drop" id="drop"><div>${ic('upload')}</div><div class="b" style="font-size:${big ? 18 : 15}px">Tarik file ke sini atau ketuk untuk memilih</div>
  <div class="mut sm-t" style="margin:4px 0 14px">Bisa banyak file sekaligus. Jenis file dikenali otomatis (DSR, inventory by bin, blind counting).</div>
  <button class="btn" data-act="pick">${ic('upload')} Pilih file Excel</button></div>`;
}

App.views.home = {
  title: 'Beranda',
  render() {
    const c = A.ctx();
    const name = esc(App.storeName());
    const credit = `<div class="credit-bar"><span><b>${name}</b> · Site ${esc(App.cfg.site || '-')}${App.cfg.branch ? ' · ' + esc(App.cfg.branch) + ' · ' + esc(App.cfg.reg || '') : ''}</span><b>Website ini dibuat oleh Muhammad Naufal Adib</b></div>`;
    if (!c) {
      return `<div class="stack">${credit}
        <div class="card" style="background:var(--brand);color:#fff;border-color:transparent"><div style="font-size:12px;letter-spacing:.14em;opacity:.75;font-weight:700">SELAMAT DATANG</div>
        <h2 style="font-size:28px;line-height:1.15;margin:6px 0 8px">${name}</h2>
        <p style="opacity:.85;max-width:560px">Satu tempat untuk membaca performa RA, penjualan, stok, display, dan blind counting. Semua dihitung otomatis dari file export sistem Anda.</p></div>
        ${dropzone(true)}
        <div class="grid g2"><div class="card"><h3>Mulai dalam 3 langkah</h3><ol class="steps">
          <li><b>Isi profil toko</b><div class="mut sm-t">Nama toko dan penanda tangan, cukup sekali. <a href="#/settings">Buka Pengaturan</a></div></li>
          <li><b>Export dari sistem</b><div class="mut sm-t">DSR (penjualan), inventory by bin, dan blind counting.</div></li>
          <li><b>Unggah</b><div class="mut sm-t">Semua langsung diolah di perangkat ini.</div></li></ol></div>
        <div class="card"><h3>Privasi data</h3><p class="mut">File tidak dikirim ke server mana pun. Semua data disimpan di peramban perangkat Anda sendiri, dan Anda bisa mencadangkannya kapan saja dari menu Pengaturan.</p></div></div></div>`;
    }
    const { r, all, ra, prev, daily } = c;
    const pace = A.pace(c);
    const ins = A.insights(c);
    const lastD = A.lastDay();
    const kp = (l, v, s) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="s">${s || ''}</div></div>`;
    const tgl = pace ? pace.target / r.total : 0;
    return `<div class="stack">${credit}
      <div class="row sp"><div><div class="mut sm-t">Data terakhir: ${fdl(lastD)}</div></div><div class="row">${periodBar()}<button class="btn sm" data-act="pick">${ic('upload')} Unggah</button></div></div>
      <div class="grid g21">
        <div class="card kpi hero"><div class="l">Sales (Gross) · ${esc(r.label)}</div>
          <div class="v" style="font-size:34px">${rp(all.sales)}</div>
          <div class="s">${prev && prev.sales > 0 ? 'Dibanding periode sebelumnya sama panjang: ' + (all.sales >= prev.sales ? '▲ ' : '▼ ') + fmt(Math.abs((all.sales - prev.sales) / prev.sales * 100), 1) + '%' : fmt(r.elapsed) + ' hari berjalan'}${all.vouchGross ? ' · Voucher ' + rpS(all.vouchGross) + ' tidak dihitung' : ''}</div>
          ${pace ? `<div style="margin-top:14px"><div class="row sp sm-t"><span>Target ${rp(pace.target)}</span><b>${pc(pace.ach)}</b></div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, pace.ach)}%"></i></div>
          <div class="row sp sm-t" style="margin-top:8px"><span>Kurang ${rp(pace.gap)}</span><span>${r.remaining ? 'Butuh ' + rp(pace.need) + '/hari' : 'Periode selesai'}</span></div></div>`
        : `<div class="s" style="margin-top:10px">${r.month ? 'Belum ada target bulan ini. <a href="#/target" style="color:#fff;font-weight:700">Atur target</a>' : ''}</div>`}</div>
        <div class="card"><h3>Proyeksi</h3>${pace && r.remaining ? `<div class="kpi"><div class="v">${rp(pace.proj)}</div><div class="s">akhir ${monthLabel(r.month)} bila laju ${rp(pace.avg)}/hari bertahan</div></div><div class="bar ${pace.projPct >= 100 ? '' : 'acc'}" style="margin-top:12px"><i style="width:${Math.min(100, pace.projPct)}%"></i></div><div class="sm-t mut" style="margin-top:6px">${pc(pace.projPct, 0)} dari target</div>`
        : `<div class="kpi"><div class="v">${rp(all.sales / r.elapsed)}</div><div class="s">rata-rata per hari (${r.elapsed} hari)</div></div>`}</div>
      </div>
      <div class="grid g4 keep">${kp('Transaksi', fmt(all.trx), 'invoice unik ' + (prev ? delta(all.trx, prev.trx) : ''))}${kp('UPT', fmt(all.upt, 2), 'tanpa paper bag ' + (prev ? delta(all.upt, prev.upt) : ''))}
        ${kp('ATV / BS', rpS(all.atv), 'gross per invoice ' + (prev ? delta(all.atv, prev.atv) : ''))}${kp('Diskon', pc(all.discPct), 'dari gross amount')}</div>
      ${(() => {
        const acts = [];
        if (typeof Stock !== 'undefined' && App.data.inv) {
          const fl = Stock.flags(c);
          const emptyDisp = fl.refill.filter(x => x.kosong).length;
          if (fl.refill.length) acts.push({ href: '#/restock', cls: emptyDisp ? 'bad' : 'warn', t: `${fmt(fl.refill.length)} produk laku perlu diisi ke display`, s: emptyDisp ? `${fmt(emptyDisp)} di antaranya kosong di sales area padahal ada di gudang` : 'Stok display menipis di bawah kebutuhan harian' });
          const dp = Stock.display();
          const tgt = App.cfg.dispTarget || 95;
          if (dp && dp.genPct2 < tgt) {
            const need = Math.max(0, Math.ceil(tgt / 100 * dp.nGen) - dp.shownGen - dp.checked);
            acts.push({ href: '#/display', cls: 'warn', t: `Kepatuhan display ${pc(dp.genPct2)} (target ${tgt}%)`, s: `Pajang ${fmt(need)} generic lagi dari gudang untuk mencapai target` });
          }
        }
        const actPromos = typeof Promo !== 'undefined' ? Promo.activeList() : [];
        acts.push({ href: '#/promo', cls: 'ok', t: `Blast Story WA hari ini`, s: actPromos.length ? `${actPromos.length} promo aktif siap dibuatkan poster 1 produk atau katalog 4 produk` : 'Buat poster Story WA produk terlaris atau katalog 4 produk dalam 10 detik' });
        const bcIds = Object.keys(App.data.bc || {}).sort();
        if (bcIds.length) {
          const lb = App.data.bc[bcIds[bcIds.length - 1]];
          if (lb && lb.mism) acts.push({ href: '#/blind', cls: 'warn', t: `Blind counting ${esc(lb.id)}: ${fmt(lb.mism)} item selisih`, s: 'Cek investigasi & siapkan Berita Acara REG-FRM-35' });
        }
        return `<div class="card"><div class="row sp"><h3 style="margin:0">Prioritas aksi Store Head</h3><a class="btn sm acc" href="#/promo">${ic('tag')} Buat Story WA</a></div>
          <div class="grid g2" style="margin-top:10px">${acts.map(a => `<a href="${a.href}" class="ins ${a.cls}" style="text-decoration:none;color:inherit;margin:0;padding:10px 12px;border:1px solid var(--line);border-radius:12px"><span class="dot"></span><div><b>${a.t}</b><div class="mut sm-t">${a.s}</div></div></a>`).join('')}</div></div>`;
      })()}
      ${(all.eaTrx || (c.tg && c.tg.store.ea)) ? (() => {
        const eaT = c.tg ? c.tg.store.ea : 0;
        const eaAch = eaT ? all.eaSales / eaT * 100 : 0;
        return `<div class="card"><div class="row sp"><h3 style="margin:0">KPI Endless Aisle <small>pembelian online · ${pc(all.eaPct)} dari sales toko</small></h3><a class="btn sec sm" href="#/sales" data-act="openEA">Lihat detail EA</a></div>
          <div class="grid g4 keep" style="margin-top:12px">
            <div class="kpi"><div class="l">Sales EA (Gross)</div><div class="v" style="font-size:20px">${rp(all.eaSales)}</div>${eaT ? `<div class="s">${pc(eaAch)} dari target ${rpS(eaT)}</div>` : ''}</div>
            <div class="kpi"><div class="l">Transaksi EA</div><div class="v" style="font-size:20px">${fmt(all.eaTrx)}</div><div class="s">invoice online</div></div>
            <div class="kpi"><div class="l">UPT EA</div><div class="v" style="font-size:20px">${fmt(all.eaUpt, 2)}</div><div class="s">${fmt(all.eaUnitsU)} item (tanpa bag)</div></div>
            <div class="kpi"><div class="l">BS / ATV EA</div><div class="v" style="font-size:20px">${rpS(all.eaAtv)}</div><div class="s">rata-rata per invoice</div></div>
          </div>
          ${eaT ? `<div class="bar ${eaAch >= 90 ? '' : 'acc'}" style="margin-top:12px"><i style="width:${Math.min(100, eaAch)}%"></i></div>` : ''}</div>`;
      })() : ''}
      <div class="card"><h3>Penjualan harian (Gross) <small>${esc(r.label)}</small></h3>${barChart(daily.map(d => ({ l: fdl(d.d), s: pd(d.d).getDate(), v: Math.max(0, d.sales), hi: d.d === lastD })), { line: tgl, lineLabel: 'target/hari', label: 'Penjualan harian' })}</div>
      <div class="grid g2">
        <div class="card"><h3>Peringkat RA <small>berdasarkan sales gross</small></h3>${hbars(ra.slice(0, 8).map(x => ({ n: x.ra, v: x.sales, x: rpS(x.sales) })))}<a class="btn sec sm" href="#/ra" style="margin-top:8px">Lihat detail RA</a></div>
        <div class="card"><h3>Sorotan otomatis</h3>${ins.length ? ins.map(i => `<div class="ins ${i.t}"><span class="dot"></span><div>${i.h}</div></div>`).join('') : '<div class="mut">Belum cukup data untuk membuat sorotan.</div>'}</div>
      </div>
      <div class="grid g3">
        <a class="card rac" href="#/report" style="text-decoration:none;color:inherit"><div class="b">${ic('send')} Laporan WhatsApp</div><div class="mut sm-t" style="margin-top:4px">Susun laporan harian siap kirim ke atasan dalam satu ketukan.</div></a>
        <a class="card rac" href="#/restock" style="text-decoration:none;color:inherit"><div class="b">${ic('bolt')} Isi ulang display</div><div class="mut sm-t" style="margin-top:4px">Produk laku yang displaynya kosong tetapi ada di gudang.</div></a>
        <a class="card rac" href="#/blind" style="text-decoration:none;color:inherit"><div class="b">${ic('clip')} Berita acara blind counting</div><div class="mut sm-t" style="margin-top:4px">Selisih plus/minus, siap cetak dan tanda tangan.</div></a>
      </div>
    </div>`;
  }
};

/* ---------- Laporan WhatsApp ---------- */
App.views.report = {
  title: 'Laporan WhatsApp',
  render() {
    const c = A.ctx();
    if (!c) return needData();
    const vs = App.vs.report = App.vs.report || {};
    const day = (vs.day && /^\d{4}-\d{2}-\d{2}$/.test(vs.day)) ? vs.day : A.lastDay();
    vs.day = day;
    const txt = vs.text != null && vs.forDay === day ? vs.text : App.buildReport(day);
    return `<div class="stack"><div class="card"><div class="row sp"><div><h3 style="margin:0">Laporan harian</h3><div class="mut sm-t">Pilih tanggal, periksa isinya, lalu salin atau kirim langsung.</div></div>
      <input type="date" class="in sm" style="width:auto" value="${day}" min="${A.days()[0]}" max="${A.lastDay()}" data-chg="reportDay" aria-label="Tanggal laporan"></div>
      <label class="f" for="repTxt">Isi laporan (bisa diedit)</label><textarea class="in" id="repTxt" style="min-height:360px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13.5px" data-inp="reportText">${esc(txt)}</textarea>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="copyReport">${ic('copy')} Salin</button><button class="btn acc" data-act="waReport">${ic('send')} Buka WhatsApp</button><button class="btn sec" data-act="resetReport">Susun ulang</button></div></div></div>`;
  }
};
App.acts.openEA = () => { App.vs.sales = Object.assign(App.vs.sales || {}, { tab: 'ea' }); };
App.acts.reportDay = el => { if (!el.value) return; App.vs.report = { day: el.value }; App.render(); };
App.acts.reportText = el => { App.vs.report.text = el.value; App.vs.report.forDay = App.vs.report.day || A.lastDay(); };
App.acts.copyReport = () => copyText($('#repTxt').value);
App.acts.waReport = () => window.open('https://wa.me/?text=' + encodeURIComponent($('#repTxt').value), '_blank', 'noopener');
App.acts.resetReport = () => { const d = App.vs.report.day; App.vs.report = { day: d }; App.render(); };

App.buildReport = function (day) {
  const month = day.slice(0, 7), from = month + '-01';
  const D = A.sum(A.lines(day, day)), M = A.lines(from, day), MS = A.sum(M), tg = A.target(month);
  const st = App.storeName();
  const el = diffDays(from, day) + 1, tot = dim(month), rem = tot - el;
  const o = [];
  o.push(`*LAPORAN HARIAN ${st}*`, fdl(day), '');
  o.push('*Hari ini (Gross, non-voucher)*', `Sales: ${rp(D.sales)}`, `Transaksi: ${fmt(D.trx)} inv | UPT: ${fmt(D.upt, 2)} | BS: ${rp(D.atv)}`);
  if (D.eaTrx) o.push(`Endless Aisle: ${rp(D.eaSales)} | ${D.eaTrx} trx | UPT ${fmt(D.eaUpt, 2)} | BS ${rpS(D.eaAtv)}`);
  if (D.retQ) o.push(`Retur: ${fmt(D.retQ)} pcs (${rp(D.retV)})`);
  o.push('', `*Akumulasi (1 - ${pd(day).getDate()} ${BLS[pd(day).getMonth()]})*`, `Sales: ${rp(MS.sales)}`);
  if (tg.store.sales) {
    const ach = MS.sales / tg.store.sales * 100, gap = Math.max(0, tg.store.sales - MS.sales);
    o.push(`Target: ${rp(tg.store.sales)} (${pc(ach)})`, `Kurang: ${rp(gap)}${rem > 0 ? ` | Butuh ${rp(gap / rem)}/hari` : ''}`);
  }
  o.push(`Transaksi: ${fmt(MS.trx)} inv | UPT: ${fmt(MS.upt, 2)} | BS: ${rp(MS.atv)}`);
  if (MS.eaTrx || tg.store.ea) {
    o.push('', '*Endless Aisle (Online)*', `Sales EA: ${rp(MS.eaSales)}${tg.store.ea ? ` (${pc(MS.eaSales / tg.store.ea * 100)} dari target ${rp(tg.store.ea)})` : ''}`, `Transaksi EA: ${fmt(MS.eaTrx)} inv | UPT EA: ${fmt(MS.eaUpt, 2)} | BS EA: ${rp(MS.eaAtv)}`);
  }
  const dra = A.byRA(A.lines(day, day)).filter(x => x.sales !== 0 || x.trx);
  if (dra.length) { o.push('', '*RA hari ini*'); dra.forEach((x, i) => o.push(`${i + 1}. ${x.ra}: ${rp(x.sales)} | ${x.trx} trx | UPT ${fmt(x.upt, 2)} | BS ${rpS(x.atv)}`)); }
  const mra = A.byRA(M);
  if (mra.length) {
    o.push('', '*RA akumulasi*');
    mra.forEach((x, i) => {
      const t = (tg.ra[x.ra] || {}).sales;
      o.push(`${i + 1}. ${x.ra}: ${rp(x.sales)}${t ? ' (' + pc(x.sales / t * 100, 0) + ' target)' : ''} | UPT ${fmt(x.upt, 2)} | BS ${rpS(x.atv)}${x.eaTrx ? ` | EA ${rpS(x.eaSales)} (${x.eaTrx} trx)` : ''}`);
    });
  }
  o.push('', `_${App.cfg.head ? 'Store Head ' + App.cfg.head : 'Store Head'}_`);
  return o.join('\n');
};
