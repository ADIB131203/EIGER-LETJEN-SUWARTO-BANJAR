'use strict';
/* Blind counting: ringkasan akurasi, selisih plus/minus, BA resmi REG-FRM-35 (Excel 3 sheet & cetak A4). */

const bcSign = r => (r.diff !== 0 ? r.diff : r.qd) > 0 ? 1 : (r.diff !== 0 ? r.diff : r.qd) < 0 ? -1 : 0;
const bcName = sku => prodName(sku);
const bcNote = r => { const n = (App.data.notes.bc || {})[r.k]; return n != null ? n : r.rm; };
const bcInBA = r => { const m = (App.data.notes.bcExcl || {})[r.k]; return !m; };

function bcAnalyze(p) {
  const rows = p.rows.map(r => Object.assign({ s: bcSign(r), inBA: bcInBA(r) }, r));
  const baRows = rows.filter(r => r.inBA);
  const minus = rows.filter(r => r.s < 0).sort((a, b) => a.diff - b.diff);
  const plus = rows.filter(r => r.s > 0).sort((a, b) => b.diff - a.diff);
  const baMinus = baRows.filter(r => r.s < 0);
  const baPlus = baRows.filter(r => r.s > 0);
  const bySku = group(rows, r => r.sku), swap = new Set();
  for (const [sku, rs] of bySku) {
    if (rs.some(r => r.s > 0) && rs.some(r => r.s < 0)) rs.forEach(r => r.mix = true);
    if (rs.length > 1 && sum(rs, r => r.qd) === 0) swap.add(sku);
  }
  const vm = sum(minus, r => r.diff), vp = sum(plus, r => r.diff);
  const baVm = sum(baMinus, r => r.diff), baVp = sum(baPlus, r => r.diff);
  return {
    rows, baRows, minus, plus, baMinus, baPlus, swap,
    vm, vp, net: vm + vp, qm: sum(minus, r => r.qd), qp: sum(plus, r => r.qd),
    baVm, baVp, baNet: baVm + baVp, baQm: sum(baMinus, r => r.qd), baQp: sum(baPlus, r => r.qd),
    accLine: p.lines ? p.matched / p.lines * 100 : 0,
    accVal: p.cutoff ? Math.max(0, 100 - (Math.abs(vm) + vp) / p.cutoff * 100) : 0
  };
}

function bcPeriodRange(p) {
  if (p.month) {
    const [y, m] = p.month.split('-').map(Number);
    return {
      label: monthLabel(p.month),
      upper: monthLabel(p.month).toUpperCase(),
      span: `1 ${BLN[m - 1]} ${y} – ${dim(p.month)} ${BLN[m - 1]} ${y}`
    };
  }
  const f = p.from && p.from < '9' ? fd(p.from) : '-', t = p.to ? fd(p.to) : '-';
  return { label: p.id, upper: p.id.toUpperCase(), span: `${f} – ${t}` };
}

const rpBA = n => (n < 0 ? '-Rp' : 'Rp') + fmt(Math.abs(Math.round(n || 0)));
const accNum = n => n < 0 ? `(${fmt(Math.abs(Math.round(n)))})` : fmt(Math.round(n || 0));

App.views.blind = {
  title: 'Blind Counting & BA',
  render() {
    const ids = Object.keys(App.data.bc).sort();
    if (!ids.length) return empty('Belum ada data blind counting', 'Unggah file blind_counting_details dari sistem. Berita acara resmi REG-FRM-35 akan dibuat otomatis.', `<button class="btn" data-act="pick">${ic('upload')} Unggah file</button>`);
    const vs = App.vs.bc = App.vs.bc || {};
    if (!vs.period || !App.data.bc[vs.period]) vs.period = ids[ids.length - 1];
    vs.tab = vs.tab || 'minus';
    const p = App.data.bc[vs.period], a = bcAnalyze(p);
    vs.ba = vs.ba || {};
    const ba = vs.ba;
    ba.date = ba.date || ymd(new Date());
    ba.kind = ba.kind || 'akhir'; // 'berjalan' | 'akhir'
    const lst = vs.tab === 'minus' ? a.minus : vs.tab === 'plus' ? a.plus : [];
    const missNames = a.rows.filter(r => !bcName(r.sku)).length;
    const kat = Object.entries(p.cats).map(([n, c]) => Object.assign({ n }, c)).sort((x, y) => x.diff - y.diff);
    const noteIn = r => `<input class="in sm" style="min-width:150px" value="${esc(bcNote(r))}" placeholder="Penyebab / penyelesaian…" data-inp="bcNote" data-chg="bcNote" data-k="${esc(r.k)}" aria-label="Keterangan">`;
    const table = rows => rows.length ? `<div class="tbl-w"><table><thead><tr><th style="width:42px" title="Centang untuk memasukkan baris ke BA">BA</th><th>Produk</th><th>Bin</th><th class="r">Fisik</th><th class="r">CARE</th><th class="r">Gap</th><th class="r">Nominal</th><th>Penyebab / Penyelesaian</th></tr></thead><tbody>${rows.slice(0, vs.limit || 100).map(r => {
      const nm = bcName(r.sku) || '(nama belum tersedia)';
      const th = prodThumb(r.sku, nm);
      return `<tr style="${r.inBA ? '' : 'opacity:.48'}"><td><input type="checkbox" ${r.inBA ? 'checked' : ''} data-chg="bcInBA" data-k="${esc(r.k)}" aria-label="Masuk BA"></td><td><div class="pcell">${th}<div><div>${esc(nm)}</div><div class="mut sm-t">${esc(r.sku)} · ${esc(r.cat)} · ${fd(r.d)}</div>${r.mix ? `<span class="chip ${a.swap.has(r.sku) ? 'ok' : 'warn'}">${a.swap.has(r.sku) ? 'impas antar bin' : 'ada plus & minus'}</span>` : ''}</div></div></td><td class="nowrap">${esc(r.bin)}</td><td class="r">${r.cnt}</td><td class="r">${r.exp}</td><td class="r b">${r.qd > 0 ? '+' : ''}${r.qd}</td><td class="r nowrap">${rp(r.diff)}</td><td>${noteIn(r)}</td></tr>`;
    }).join('')}</tbody><tfoot><tr><td colspan="5">Total ${vs.tab === 'minus' ? 'minus' : 'plus'} (masuk BA: ${vs.tab === 'minus' ? a.baMinus.length : a.baPlus.length} dari ${rows.length} baris)</td><td class="r">${vs.tab === 'minus' ? a.baQm : '+' + a.baQp}</td><td class="r nowrap">${rp(vs.tab === 'minus' ? a.baVm : a.baVp)}</td><td></td></tr></tfoot></table></div>${rows.length > (vs.limit || 100) ? `<div style="text-align:center;margin-top:12px"><button class="btn sec" data-act="bcMore">Tampilkan semua (${rows.length})</button></div>` : ''}` : '<div class="empty">Tidak ada barang pada kelompok ini.</div>';
    return `<div class="stack">
      <div class="row sp"><div class="row"><select class="in" style="width:auto" data-chg="bcPeriod" aria-label="Periode">${ids.map(i => `<option value="${esc(i)}" ${i === vs.period ? 'selected' : ''}>${App.data.bc[i].month ? esc(monthLabel(App.data.bc[i].month)) : esc(i)} (${esc(i)})</option>`).join('')}</select><span class="chip">${p.sessions} sesi · ${p.from && p.from < '9' ? fd(p.from) + ' - ' + fd(p.to) : ''}</span></div>
      <div class="row"><button class="btn sec sm" data-act="bcExcel">${ic('down')} Unduh BA Excel</button><button class="btn acc sm" data-act="bcPrint">${ic('print')} Cetak BA</button></div></div>
      <div class="grid g4 keep">
        <div class="card kpi hero"><div class="l">Akurasi baris</div><div class="v">${pc(a.accLine)}</div><div class="s">${fmt(p.matched)} dari ${fmt(p.lines)} baris sesuai</div></div>
        <div class="card kpi"><div class="l">Akurasi nilai</div><div class="v">${pc(a.accVal)}</div><div class="s">nilai CARE ${rpS(p.cutoff)}</div></div>
        <div class="card kpi"><div class="l">Minus (masuk BA)</div><div class="v" style="color:var(--bad)">${rpS(a.baVm)}</div><div class="s">${a.baMinus.length} baris · ${Math.abs(a.baQm)} pcs</div></div>
        <div class="card kpi"><div class="l">Plus (masuk BA)</div><div class="v" style="color:var(--ok)">${rpS(a.baVp)}</div><div class="s">${a.baPlus.length} baris · ${a.baQp} pcs</div></div></div>
      <div class="note ${a.baNet < 0 ? 'warn' : 'ok'}">Selisih bersih masuk BA: <b>${rp(a.baNet)}</b> (${a.baRows.length} dari ${a.rows.length} baris selisih). ${a.swap.size ? `<b>${a.swap.size} SKU</b> terlihat impas antar bin (bisa uncheck kolom <b>BA</b> jika tidak dimasukkan ke BA). ` : ''}${missNames ? `<b>${missNames} baris belum punya nama artikel:</b> unggah file <b>Master Artikel &amp; Foto</b> agar semua nama artikel di BA terisi 100% otomatis.` : ''}</div>
      <div class="card"><h3>Pengaturan Berita Acara (${esc(App.cfg.formNo || 'REG-FRM-35')})</h3><div class="fgrid">
        <div><label class="f" for="baKind">Perihal berita acara</label><select id="baKind" class="in" data-chg="baKind"><option value="akhir" ${ba.kind === 'akhir' ? 'selected' : ''}>☑ Penyelesaian selisih stock (akhir periode)</option><option value="berjalan" ${ba.kind === 'berjalan' ? 'selected' : ''}>☑ Selisih stock di bulan berjalan</option></select></div>
        <div><label class="f" for="baDate">Tanggal BA</label><input id="baDate" type="date" class="in" value="${ba.date}" data-chg="baDate"></div></div>
        <div class="mut sm-t" style="margin-top:8px">Toko di BA: <b>${esc(App.cfg.storeFull || App.cfg.store || 'Toko EIGER')}</b> · Store Head: <b>${esc(App.cfg.head || 'Belum diisi')}</b> · <a href="#/settings">Ubah di Pengaturan</a></div></div>
      ${tabsHtml([['minus', `Minus (${a.minus.length})`], ['plus', `Plus (${a.plus.length})`], ['kat', 'Per kategori']], vs.tab, 'bcTab')}
      <div class="card">${vs.tab === 'kat' ? `<h3>Akurasi per kategori</h3><div class="tbl-w"><table><thead><tr><th>Kategori</th><th class="r">Baris</th><th class="r">Selisih</th><th class="r">Akurasi</th><th class="r">Nilai selisih</th></tr></thead><tbody>${kat.map(k => { const acc = k.lines ? (1 - k.mism / k.lines) : 1; return `<tr><td>${esc(k.n)}</td><td class="r">${k.lines}</td><td class="r">${k.mism}</td><td class="r"><span class="chip ${k.mism === 0 ? 'ok' : acc >= .95 ? 'warn' : 'bad'}">${pc(acc * 100, 0)}</span></td><td class="r">${k.diff ? rp(k.diff) : '-'}</td></tr>`; }).join('')}</tbody></table></div>` : table(lst)}</div></div>`;
  }
};
App.acts.bcPeriod = el => { App.vs.bc.period = el.value; App.render(); };
App.acts.bcTab = el => { App.vs.bc.tab = el.dataset.v; App.render(); };
App.acts.bcMore = () => { App.vs.bc.limit = 5000; App.render(); };
App.acts.bcNote = el => { const n = App.data.notes.bc = App.data.notes.bc || {}; n[el.dataset.k] = el.value; App.save('notes'); };
App.acts.bcInBA = el => {
  const m = App.data.notes.bcExcl = App.data.notes.bcExcl || {};
  if (el.checked) delete m[el.dataset.k]; else m[el.dataset.k] = 1;
  App.save('notes'); App.render();
};
App.acts.baKind = el => { App.vs.bc.ba.kind = el.value; };
App.acts.baDate = el => { App.vs.bc.ba.date = el.value; };

/* ---------- Unduh Excel BA 3 Sheet sesuai template resmi REG-FRM-35 ---------- */
App.acts.bcExcel = () => {
  const vs = App.vs.bc || {}, p = App.data.bc[vs.period];
  if (!p) return;
  const a = bcAnalyze(p), ba = vs.ba || {}, c = App.cfg;
  const pr = bcPeriodRange(p);
  const storeName = c.storeFull || c.store || 'Toko EIGER';
  const dt = ba.date || ymd(new Date()), dObj = pd(dt);
  const dateShort = `${dObj.getDate()} ${BLS[dObj.getMonth()]} ${dObj.getFullYear()}`;
  const isAkhir = (ba.kind || 'akhir') === 'akhir';
  const formNo = c.formNo || 'REG-FRM-35', formRev = c.formRev != null && c.formRev !== '' ? c.formRev : '0';

  /* Sheet 1: BA BC <BULAN TAHUN> */
  const s1 = [], m1 = [];
  const intro = `Pada hari ini ${fdl(dt)} terdapat selisih stock pada pelaksanaan blind counting ${storeName} periode ${pr.label} (${pr.span}) dengan nominal selisih bersih mencapai ${rpBA(a.baNet)}, terdiri dari barang plus ${fmt(a.baQp)} pcs senilai ${rpBA(a.baVp)} dan barang minus ${fmt(Math.abs(a.baQm))} pcs senilai ${rpBA(a.baVm)}.`;
  s1.push(['EIGERINDO MPI', '', 'BERITA ACARA SELISIH STOCK BLIND COUNTING', '', '', '', '', 'Form No', formNo]);
  s1.push(['', '', '', '', '', '', '', 'Revision', Number(formRev) || 0]);
  s1.push(['', '', '', '', '', '', '', 'Date', dateShort]);
  s1.push([]);
  s1.push(['Perihal berita acara:', '', `${isAkhir ? '☐' : '☑'}  Selisih stock di bulan berjalan`]);
  s1.push(['', '', `${isAkhir ? '☑' : '☐'}  Penyelesaian selisih stock (akhir periode)`]);
  s1.push([]);
  s1.push([intro]);
  s1.push(['Adapun detail selisih stock tersebut serta keterangan penyebab/penyelesaian selisih stock adalah sebagai berikut:']);
  s1.push([]);
  s1.push(['No', 'SKU', 'Nama Produk', 'Selisih (pcs)', '', '', 'Nominal', 'Penyebab/Penyelesaian Selisih*', '']);
  s1.push(['', '', '', 'Fisik', 'CARE', 'Gap Qty', '', '', '']);
  m1.push('A1:B3', 'C1:G3', 'A8:I8', 'A9:I9', 'A11:A12', 'B11:B12', 'C11:C12', 'D11:F11', 'G11:G12', 'H11:I12');

  let no = 1;
  const rSecM = s1.length + 1;
  s1.push(['A. BARANG MINUS (fisik kurang dari CARE)']);
  m1.push(`A${rSecM}:I${rSecM}`);
  const mStart = s1.length + 1;
  a.baMinus.forEach(r => {
    const rn = s1.length + 1;
    s1.push([no++, r.sku, bcName(r.sku) || r.cat || '-', r.cnt, r.exp, r.qd, { t: 'n', v: Math.round(r.diff), z: '#,##0;(#,##0);"-"' }, bcNote(r), '']);
    m1.push(`H${rn}:I${rn}`);
  });
  const mEnd = s1.length;
  const rSubM = s1.length + 1;
  s1.push([
    'Subtotal barang minus', '', '',
    a.baMinus.length ? { t: 'n', f: `SUM(D${mStart}:D${mEnd})` } : 0,
    a.baMinus.length ? { t: 'n', f: `SUM(E${mStart}:E${mEnd})` } : 0,
    a.baMinus.length ? { t: 'n', f: `SUM(F${mStart}:F${mEnd})` } : 0,
    a.baMinus.length ? { t: 'n', f: `SUM(G${mStart}:G${mEnd})` } : 0,
    `${a.baMinus.length} baris`, ''
  ]);
  m1.push(`A${rSubM}:C${rSubM}`, `H${rSubM}:I${rSubM}`);

  const rSecP = s1.length + 1;
  s1.push(['B. BARANG PLUS (fisik lebih dari CARE)']);
  m1.push(`A${rSecP}:I${rSecP}`);
  const pStart = s1.length + 1;
  a.baPlus.forEach(r => {
    const rn = s1.length + 1;
    s1.push([no++, r.sku, bcName(r.sku) || r.cat || '-', r.cnt, r.exp, r.qd, { t: 'n', v: Math.round(r.diff), z: '#,##0;(#,##0);"-"' }, bcNote(r), '']);
    m1.push(`H${rn}:I${rn}`);
  });
  const pEnd = s1.length;
  const rSubP = s1.length + 1;
  s1.push([
    'Subtotal barang plus', '', '',
    a.baPlus.length ? { t: 'n', f: `SUM(D${pStart}:D${pEnd})` } : 0,
    a.baPlus.length ? { t: 'n', f: `SUM(E${pStart}:E${pEnd})` } : 0,
    a.baPlus.length ? { t: 'n', f: `SUM(F${pStart}:F${pEnd})` } : 0,
    a.baPlus.length ? { t: 'n', f: `SUM(G${pStart}:G${pEnd})` } : 0,
    `${a.baPlus.length} baris`, ''
  ]);
  m1.push(`A${rSubP}:C${rSubP}`, `H${rSubP}:I${rSubP}`);

  const rTot = s1.length + 1;
  s1.push([
    'Total Selisih', '', '',
    { t: 'n', f: `D${rSubM}+D${rSubP}` },
    { t: 'n', f: `E${rSubM}+E${rSubP}` },
    { t: 'n', f: `F${rSubM}+F${rSubP}` },
    { t: 'n', f: `G${rSubM}+G${rSubP}` },
    `${a.baRows.length} baris`, ''
  ]);
  m1.push(`A${rTot}:C${rTot}`, `H${rTot}:I${rTot}`);

  s1.push([], []);
  const rSigH = s1.length + 1;
  s1.push(['Dibuat oleh', '', 'Diperiksa oleh', 'Disetujui oleh**']);
  m1.push(`A${rSigH}:B${rSigH}`, `D${rSigH}:I${rSigH}`);
  s1.push([], [], [], []);
  const rSigN = s1.length + 1;
  s1.push([`(${(c.head || '____________________').toUpperCase()})`, '', `(${c.mgr ? c.mgr.toUpperCase() : '____________________'})`, '(____________________)', '', '', '(____________________)', '', '']);
  const rSigT = s1.length + 1;
  s1.push(['Store Head', '', 'Head of Branch', 'Head of Regional Dept.', '', '', 'Deputy Head of Retail & Sales Div.', '', '']);
  m1.push(`A${rSigN}:B${rSigN}`, `D${rSigN}:F${rSigN}`, `G${rSigN}:H${rSigN}`, `A${rSigT}:B${rSigT}`, `D${rSigT}:F${rSigT}`, `G${rSigT}:H${rSigT}`);
  s1.push([]);
  s1.push(['* Penyebab selisih diisi untuk Berita Acara selisih stock di bulan berjalan. Penyelesaian selisih diisi untuk Berita Acara penyelesaian selisih stock (akhir periode)']);
  s1.push(['** Persetujuan sesuai dengan nominal selisih:']);
  s1.push(['   - Selisih Rp5.000.000 persetujuan oleh Head of Branch, Head of Regional Dept.']);
  s1.push(['   - Selisih Rp10.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&S Division']);
  s1.push(['   - Selisih Rp15.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&S Division, Head of R&S Division']);

  /* Sheet 2: Rincian */
  const s2 = [
    [`RINCIAN SELISIH BLIND COUNTING — ${pr.upper}`],
    [`${storeName} · periode ${p.id} · ${pr.span}${p.file ? ' · sumber ' + p.file : ''}`],
    ['No', 'Tanggal BC', 'Blind Counting ID', 'Bin', 'Kategori', 'SKU', 'Nama Produk', 'CARE', 'Fisik', 'Gap Qty', 'Nominal', 'Jenis', 'Status Issue', 'Investigasi', 'Masuk BA', 'Keterangan']
  ];
  const sortedR = a.rows.slice().sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : (x.bc < y.bc ? -1 : 1)));
  sortedR.forEach((r, i) => {
    s2.push([i + 1, fd(r.d), r.bc, r.bin, r.cat, r.sku, bcName(r.sku) || r.cat || '-', r.exp, r.cnt, r.qd, { t: 'n', v: Math.round(r.diff), z: '#,##0;(#,##0);"-"' }, r.s > 0 ? 'Plus' : 'Minus', r.iss || '-', r.is || '-', r.inBA ? 'Ya' : 'Tidak', bcNote(r)]);
  });
  const r2End = s2.length;
  s2.push([
    'TOTAL', '', '', '', '', '', '',
    sortedR.length ? { t: 'n', f: `SUM(H4:H${r2End})` } : 0,
    sortedR.length ? { t: 'n', f: `SUM(I4:I${r2End})` } : 0,
    sortedR.length ? { t: 'n', f: `SUM(J4:J${r2End})` } : 0,
    sortedR.length ? { t: 'n', f: `SUM(K4:K${r2End})` } : 0
  ]);
  const m2 = ['A1:P1', 'A2:P2', `A${r2End + 1}:G${r2End + 1}`];

  /* Sheet 3: Ringkasan */
  const s3 = [
    [`RINGKASAN BLIND COUNTING — ${pr.upper}`],
    [`${storeName} · ${pr.span}`],
    [],
    ['Indikator', '', 'Nilai'],
    ['Sesi blind counting', '', p.sessions],
    ['Baris SKU-bin dihitung', '', p.lines],
    ['Baris sesuai (matched)', '', p.matched],
    ['Baris selisih (mismatch)', '', a.rows.length],
    ['Akurasi baris', '', { t: 'n', v: +(a.accLine / 100).toFixed(4), z: '0.0%' }],
    ['Qty CARE (sistem)', '', p.totExp || sum(a.rows, r => r.exp)],
    ['Qty fisik terhitung', '', p.totCnt || sum(a.rows, r => r.cnt)],
    ['Nilai stok CARE (Rp)', '', Math.round(p.cutoff)],
    ['Barang plus — semua (Rp)', '', Math.round(a.vp)],
    ['Barang minus — semua (Rp)', '', Math.round(a.vm)],
    ['Selisih bersih — semua (Rp)', '', Math.round(a.net)],
    ['Akurasi nilai (1 − |plus|+|minus| ÷ nilai CARE)', '', { t: 'n', v: +(a.accVal / 100).toFixed(4), z: '0.0%' }],
    ['Selisih bersih masuk BA', '', Math.round(a.baNet)],
    [],
    ['Kategori (MC Lv 4)', 'Baris selisih', 'Plus (pcs)', 'Plus (Rp)', 'Minus (pcs)', 'Minus (Rp)', 'Bersih (Rp)']
  ];
  const m3 = ['A1:G1', 'A2:G2'];
  for (let i = 4; i <= 17; i++) m3.push(`A${i}:B${i}`);
  const byCat = group(a.rows, r => r.cat || '(Tanpa kategori)');
  const catList = Array.from(byCat).map(([cat, rs]) => {
    const pl = rs.filter(x => x.s > 0), mn = rs.filter(x => x.s < 0);
    return { cat, n: rs.length, pq: sum(pl, x => x.qd), pv: sum(pl, x => x.diff), mq: sum(mn, x => x.qd), mv: sum(mn, x => x.diff), net: sum(rs, x => x.diff) };
  }).sort((x, y) => x.net - y.net);
  const cStart = s3.length + 1;
  catList.forEach(k => {
    const rn = s3.length + 1;
    s3.push([k.cat, k.n, k.pq, Math.round(k.pv), k.mq, Math.round(k.mv), { t: 'n', f: `D${rn}+F${rn}` }]);
  });
  const cEnd = s3.length;
  s3.push([
    'TOTAL',
    catList.length ? { t: 'n', f: `SUM(B${cStart}:B${cEnd})` } : 0,
    catList.length ? { t: 'n', f: `SUM(C${cStart}:C${cEnd})` } : 0,
    catList.length ? { t: 'n', f: `SUM(D${cStart}:D${cEnd})` } : 0,
    catList.length ? { t: 'n', f: `SUM(E${cStart}:E${cEnd})` } : 0,
    catList.length ? { t: 'n', f: `SUM(F${cStart}:F${cEnd})` } : 0,
    catList.length ? { t: 'n', f: `SUM(G${cStart}:G${cEnd})` } : 0
  ]);

  s3.push([], ['Status Issue', 'Baris', 'Plus (Rp)', 'Minus (Rp)', 'Bersih (Rp)', 'Masuk BA']);
  const byIss = group(a.rows, r => (!r.iss || r.iss === '-') ? 'Belum ada status' : r.iss);
  for (const [iss, rs] of byIss) {
    const pv = sum(rs.filter(x => x.s > 0), x => x.diff), mv = sum(rs.filter(x => x.s < 0), x => x.diff);
    const inAny = rs.some(x => x.inBA) ? (rs.every(x => x.inBA) ? 'Ya' : 'Sebagian') : 'Tidak';
    s3.push([iss, rs.length, Math.round(pv), Math.round(mv), Math.round(pv + mv), inAny]);
  }

  exportXlsx([
    { name: `BA BC ${pr.upper}`, rows: s1, widths: [5, 16, 36, 8, 8, 9, 14, 24, 14], merges: m1 },
    { name: 'Rincian', rows: s2, widths: [5, 13, 18, 14, 18, 15, 34, 8, 8, 9, 14, 8, 13, 12, 10, 26], merges: m2, autofilter: sortedR.length ? `A3:P${r2End}` : undefined },
    { name: 'Ringkasan', rows: s3, widths: [28, 14, 14, 14, 14, 14, 14], merges: m3 }
  ], `BA-BC_${pr.upper.replace(/\s+/g, '-')}_${p.id}.xlsx`);
  toast('File Excel BA (3 sheet) diunduh');
};

/* ---------- Cetak BA A4 sesuai template resmi REG-FRM-35 ---------- */
App.acts.bcPrint = () => {
  const vs = App.vs.bc || {}, p = App.data.bc[vs.period];
  if (!p) return;
  const a = bcAnalyze(p), ba = vs.ba || {}, c = App.cfg;
  const pr = bcPeriodRange(p);
  const storeName = c.storeFull || c.store || 'Toko EIGER';
  const dt = ba.date || ymd(new Date()), dObj = pd(dt);
  const dateShort = `${dObj.getDate()} ${BLS[dObj.getMonth()]} ${dObj.getFullYear()}`;
  const isAkhir = (ba.kind || 'akhir') === 'akhir';
  const formNo = c.formNo || 'REG-FRM-35', formRev = c.formRev != null && c.formRev !== '' ? c.formRev : '0';

  let no = 1;
  const rowsHtml = (arr) => arr.map(r => `<tr>
    <td class="c">${no++}</td><td class="c">${esc(r.sku)}</td><td>${esc(bcName(r.sku) || r.cat || '-')}</td>
    <td class="r">${accNum(r.cnt)}</td><td class="r">${accNum(r.exp)}</td>
    <td class="r ${r.qd < 0 ? 'neg' : ''}">${accNum(r.qd)}</td>
    <td class="r ${r.diff < 0 ? 'neg' : ''}">${accNum(r.diff)}</td>
    <td>${esc(bcNote(r))}</td></tr>`).join('');

  const mFis = sum(a.baMinus, r => r.cnt), mCar = sum(a.baMinus, r => r.exp);
  const pFis = sum(a.baPlus, r => r.cnt), pCar = sum(a.baPlus, r => r.exp);

  printDoc(`
    <table class="kop">
      <tr><td rowspan="3" style="width:20%" class="logo">EIGERINDO MPI</td><td rowspan="3" style="width:56%" class="ttl">BERITA ACARA SELISIH STOCK BLIND COUNTING</td><td style="width:11%">Form No</td><td style="width:13%"><b>${esc(formNo)}</b></td></tr>
      <tr><td>Revision</td><td>${esc(formRev)}</td></tr>
      <tr><td>Date</td><td>${esc(dateShort)}</td></tr>
    </table>
    <table style="margin-top:8px;border:none">
      <tr><td style="border:none;width:24%;padding:2px 0">Perihal berita acara:</td><td style="border:none;padding:2px 0">${isAkhir ? '☐' : '☑'} &nbsp;Selisih stock di bulan berjalan</td></tr>
      <tr><td style="border:none;padding:2px 0"></td><td style="border:none;padding:2px 0">${isAkhir ? '☑' : '☐'} &nbsp;Penyelesaian selisih stock (akhir periode)</td></tr>
    </table>
    <p style="margin:10px 0 4px;text-align:justify">Pada hari ini ${fdl(dt)} terdapat selisih stock pada pelaksanaan blind counting <b>${esc(storeName)}</b> periode ${esc(pr.label)} (${esc(pr.span)}) dengan nominal selisih bersih mencapai <b>${rpBA(a.baNet)}</b>, terdiri dari barang plus ${fmt(a.baQp)} pcs senilai ${rpBA(a.baVp)} dan barang minus ${fmt(Math.abs(a.baQm))} pcs senilai ${rpBA(a.baVm)}.</p>
    <p style="margin:0 0 8px">Adapun detail selisih stock tersebut serta keterangan penyebab/penyelesaian selisih stock adalah sebagai berikut:</p>
    <table>
      <thead>
        <tr><th rowspan="2" style="width:4%">No</th><th rowspan="2" style="width:15%">SKU</th><th rowspan="2" style="width:28%">Nama Produk</th><th colspan="3" style="width:18%">Selisih (pcs)</th><th rowspan="2" style="width:13%">Nominal</th><th rowspan="2" style="width:22%">Penyebab/Penyelesaian Selisih*</th></tr>
        <tr><th>Fisik</th><th>CARE</th><th>Gap Qty</th></tr>
      </thead>
      <tbody>
        <tr class="sec-m"><td colspan="8">A. BARANG MINUS (fisik kurang dari CARE)</td></tr>
        ${rowsHtml(a.baMinus) || '<tr><td colspan="8" class="c"><i>Nihil</i></td></tr>'}
        <tr class="sub"><td colspan="3">Subtotal barang minus</td><td class="r">${accNum(mFis)}</td><td class="r">${accNum(mCar)}</td><td class="r neg">${accNum(a.baQm)}</td><td class="r neg">${accNum(a.baVm)}</td><td>${a.baMinus.length} baris</td></tr>
        <tr class="sec-p"><td colspan="8">B. BARANG PLUS (fisik lebih dari CARE)</td></tr>
        ${rowsHtml(a.baPlus) || '<tr><td colspan="8" class="c"><i>Nihil</i></td></tr>'}
        <tr class="sub"><td colspan="3">Subtotal barang plus</td><td class="r">${accNum(pFis)}</td><td class="r">${accNum(pCar)}</td><td class="r">${accNum(a.baQp)}</td><td class="r">${accNum(a.baVp)}</td><td>${a.baPlus.length} baris</td></tr>
        <tr class="tot"><td colspan="3">Total Selisih</td><td class="r">${accNum(mFis + pFis)}</td><td class="r">${accNum(mCar + pCar)}</td><td class="r ${(a.baQm + a.baQp) < 0 ? 'neg' : ''}">${accNum(a.baQm + a.baQp)}</td><td class="r ${a.baNet < 0 ? 'neg' : ''}">${accNum(a.baNet)}</td><td>${a.baRows.length} baris</td></tr>
      </tbody>
    </table>
    <div class="sig4">
      <div>Dibuat oleh<span class="sp"></span><b>(${esc((c.head || '____________________').toUpperCase())})</b><br>Store Head</div>
      <div>Diperiksa oleh<span class="sp"></span><b>(${esc(c.mgr ? c.mgr.toUpperCase() : '____________________')})</b><br>Head of Branch</div>
      <div>Disetujui oleh**<span class="sp"></span><b>(____________________)</b><br>Head of Regional Dept.</div>
      <div>&nbsp;<span class="sp"></span><b>(____________________)</b><br>Deputy Head of Retail &amp; Sales Div.</div>
    </div>
    <div class="fn">
      <div>* Penyebab selisih diisi untuk Berita Acara selisih stock di bulan berjalan. Penyelesaian selisih diisi untuk Berita Acara penyelesaian selisih stock (akhir periode)</div>
      <div>** Persetujuan sesuai dengan nominal selisih:</div>
      <div style="padding-left:12px">- Selisih Rp5.000.000 persetujuan oleh Head of Branch, Head of Regional Dept.</div>
      <div style="padding-left:12px">- Selisih Rp10.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&amp;S Division</div>
      <div style="padding-left:12px">- Selisih Rp15.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&amp;S Division, Head of R&amp;S Division</div>
    </div>`);
};
