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

/* ---------- Generator Excel .xlsx berformat lengkap (OOXML + styling, warna, border, freeze pane) ---------- */
function bcZipBytes(files) {
  const enc = new TextEncoder();
  const crc = b => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) {
      c ^= b[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const nb = enc.encode(f.name), db = enc.encode(f.text), c = crc(db);
    const lh = new Uint8Array(30 + nb.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true);
    lv.setUint32(14, c, true); lv.setUint32(18, db.length, true); lv.setUint32(22, db.length, true);
    lv.setUint16(26, nb.length, true); lh.set(nb, 30);
    parts.push(lh, db);

    const ch = new Uint8Array(46 + nb.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint32(16, c, true); cv.setUint32(20, db.length, true); cv.setUint32(24, db.length, true);
    cv.setUint16(28, nb.length, true); cv.setUint32(42, off, true); ch.set(nb, 46);
    central.push(ch);
    off += lh.length + db.length;
  }
  const cSize = central.reduce((t, a) => t + a.length, 0);
  const eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cSize, true); ev.setUint32(16, off, true);
  return new Blob([...parts, ...central, eocd], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function bcExportStyledXlsx(sheets, filename) {
  const xe = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = n => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const dateSerial = dStr => {
    const d = pd(dStr);
    if (isNaN(d)) return null;
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5);
  };

  /* Style registry:
     0: default
     1: bold
     2: title 13pt bold center middle wrap (bordered)
     3: logo 12pt bold center middle (bordered)
     4: header gray #F2F2F2 bold center middle wrap (bordered)
     5: header gray #F2F2F2 bold left middle (bordered)
     6: section minus #FCE4E4 bold left (bordered)
     7: section plus #E3F4E8 bold left (bordered)
     8: data text left middle wrap (bordered)
     9: data text center middle (bordered)
     10: data num #,##0_);[RED](#,##0) right (bordered)
     11: subtotal text #F2F2F2 bold left (bordered)
     12: subtotal num #F2F2F2 bold #,##0_);[RED](#,##0) right (bordered)
     13: total text #D9D9D9 bold left (bordered)
     14: total num #D9D9D9 bold #,##0_);[RED](#,##0) right (bordered)
     15: date D MMM YYYY center (bordered)
     16: percent 0.0% right (bordered)
     17: intro wrap left top
     18: center plain (sig)
     19: center bold (sig name)
     20: footnote 9pt
     21: kop label left (bordered)
     22: kop val bold left (bordered)
     23: sheet title 12pt bold
     24: sheet sub 10pt italic
  */
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0_);[RED](#,##0)"/>
    <numFmt numFmtId="165" formatCode="D MMM YYYY"/>
    <numFmt numFmtId="166" formatCode="0.0%"/>
  </numFmts>
  <fonts count="6">
    <font><sz val="10"/><name val="Arial"/></font>
    <font><b/><sz val="10"/><name val="Arial"/></font>
    <font><b/><sz val="13"/><name val="Arial"/></font>
    <font><b/><sz val="12"/><name val="Arial"/></font>
    <font><sz val="9"/><name val="Arial"/></font>
    <font><i/><sz val="9.5"/><color rgb="FF555555"/><name val="Arial"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFCE4E4"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE3F4E8"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF333333"/></left>
      <right style="thin"><color rgb="FF333333"/></right>
      <top style="thin"><color rgb="FF333333"/></top>
      <bottom style="thin"><color rgb="FF333333"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="25">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

  const files = [
    {
      name: '[Content_Types].xml',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
</Types>`
    },
    {
      name: '_rels/.rels',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    },
    { name: 'xl/styles.xml', text: stylesXml }
  ];

  sheets.forEach((sh, si) => {
    const colsXml = sh.widths ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const viewXml = sh.freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
    let rowsXml = '';
    sh.rows.forEach((row, ri) => {
      const rNum = ri + 1;
      const ht = sh.heights && sh.heights[rNum] ? ` ht="${sh.heights[rNum]}" customHeight="1"` : '';
      let cXml = '';
      row.forEach((cell, ci) => {
        if (cell === null || cell === undefined) return;
        const ref = colName(ci + 1) + rNum;
        if (typeof cell === 'object') {
          const s = cell.s != null ? ` s="${cell.s}"` : '';
          if (cell.f) {
            const vTag = cell.v != null ? `<v>${cell.v}</v>` : '';
            cXml += `<c r="${ref}"${s}><f>${xe(cell.f)}</f>${vTag}</c>`;
          } else if (cell.d) {
            const ser = dateSerial(cell.d);
            if (ser != null) cXml += `<c r="${ref}"${s}><v>${ser}</v></c>`;
            else cXml += `<c r="${ref}" t="inlineStr"${s}><is><t>${xe(cell.d)}</t></is></c>`;
          } else if (typeof cell.v === 'number') {
            cXml += `<c r="${ref}"${s}><v>${isFinite(cell.v) ? cell.v : 0}</v></c>`;
          } else {
            cXml += `<c r="${ref}" t="inlineStr"${s}><is><t>${xe(cell.v)}</t></is></c>`;
          }
        } else if (typeof cell === 'number') {
          cXml += `<c r="${ref}"><v>${isFinite(cell) ? cell : 0}</v></c>`;
        } else if (cell !== '') {
          cXml += `<c r="${ref}" t="inlineStr"><is><t>${xe(cell)}</t></is></c>`;
        }
      });
      if (cXml || ht) rowsXml += `<row r="${rNum}"${ht}>${cXml}</row>`;
    });
    const mergesXml = sh.merges && sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    const afXml = sh.autofilter ? `<autoFilter ref="${sh.autofilter}"/>` : '';
    const pageXml = sh.fitA4 ? `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` : '';
    const psXml = sh.fitA4 ? `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>` : '';
    files.push({
      name: `xl/worksheets/sheet${si + 1}.xml`,
      text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${pageXml}${viewXml}${colsXml}<sheetData>${rowsXml}</sheetData>${afXml}${mergesXml}${psXml}
</worksheet>`
    });
  });

  download(bcZipBytes(files), filename);
}

/* ---------- Unduh Excel BA 3 Sheet sesuai template resmi REG-FRM-35 ---------- */
App.acts.bcExcel = () => {
  const vs = App.vs.bc || {}, p = App.data.bc[vs.period];
  if (!p) return;
  const a = bcAnalyze(p), ba = vs.ba || {}, c = App.cfg;
  const pr = bcPeriodRange(p);
  const storeName = c.storeFull || c.store || 'Toko EIGER';
  const dt = ba.date || ymd(new Date()), dObj = pd(dt);
  const isAkhir = (ba.kind || 'akhir') === 'akhir';
  const formNo = c.formNo || 'REG-FRM-35', formRev = c.formRev != null && c.formRev !== '' ? c.formRev : '0';
  const C = (v, s) => ({ v, s });
  const F = (f, v, s) => ({ f, v, s });
  const D = (d, s) => ({ d, s });

  /* Sheet 1: BA BC <BULAN TAHUN> */
  const s1 = [], m1 = [], h1 = { 1: 20, 2: 20, 3: 20, 8: 46, 11: 22, 12: 20, 13: 22 };
  const dtStr = `${HARI[dObj.getDay()]}, tanggal ${dObj.getDate()} ${BLN[dObj.getMonth()]} ${dObj.getFullYear()}`;
  const intro = `Pada hari ini ${dtStr} terdapat selisih stock pada pelaksanaan blind counting ${storeName} periode ${pr.label} (${pr.span}) dengan nominal selisih bersih mencapai ${rpBA(a.baNet)}, terdiri dari barang plus ${fmt(a.baQp)} pcs senilai ${rpBA(a.baVp)} dan barang minus ${fmt(Math.abs(a.baQm))} pcs senilai ${rpBA(a.baVm)}.`;
  s1.push([C('EIGERINDO MPI', 3), C('', 3), C('BERITA ACARA SELISIH STOCK BLIND COUNTING', 2), C('', 2), C('', 2), C('', 2), C('', 2), C('Form No', 21), C(formNo, 22)]);
  s1.push([C('', 3), C('', 3), C('', 2), C('', 2), C('', 2), C('', 2), C('', 2), C('Revision', 21), C(Number(formRev) || 0, 21)]);
  s1.push([C('', 3), C('', 3), C('', 2), C('', 2), C('', 2), C('', 2), C('', 2), C('Date', 21), D(dt, 15)]);
  s1.push([]);
  s1.push([C('Perihal berita acara:', 0), '', C(`${isAkhir ? '☐' : '☑'}  Selisih stock di bulan berjalan`, 0)]);
  s1.push(['', '', C(`${isAkhir ? '☑' : '☐'}  Penyelesaian selisih stock (akhir periode)`, 0)]);
  s1.push([]);
  s1.push([C(intro, 17)]);
  s1.push([C('Adapun detail selisih stock tersebut serta keterangan penyebab/penyelesaian selisih stock adalah sebagai berikut:', 0)]);
  s1.push([]);
  s1.push([C('No', 4), C('SKU', 4), C('Nama Produk', 4), C('Selisih (pcs)', 4), C('', 4), C('', 4), C('Nominal', 4), C('Penyebab/Penyelesaian Selisih*', 4), C('', 4)]);
  s1.push([C('', 4), C('', 4), C('', 4), C('Fisik', 4), C('CARE', 4), C('Gap Qty', 4), C('', 4), C('', 4), C('', 4)]);
  m1.push('A1:B3', 'C1:G3', 'A8:I8', 'A9:I9', 'A11:A12', 'B11:B12', 'C11:C12', 'D11:F11', 'G11:G12', 'H11:I12');

  let no = 1;
  const rSecM = s1.length + 1;
  s1.push([C('A. BARANG MINUS (fisik kurang dari CARE)', 6), C('', 6), C('', 6), C('', 6), C('', 6), C('', 6), C('', 6), C('', 6), C('', 6)]);
  m1.push(`A${rSecM}:I${rSecM}`);
  const mStart = s1.length + 1;
  a.baMinus.forEach(r => {
    const rn = s1.length + 1;
    s1.push([C(no++, 9), C(r.sku, 9), C(bcName(r.sku) || '', 8), C(r.cnt, 10), C(r.exp, 10), C(r.qd, 10), C(Math.round(r.diff), 10), C(bcNote(r), 8), C('', 8)]);
    m1.push(`H${rn}:I${rn}`);
  });
  const mEnd = s1.length;
  const rSubM = s1.length + 1;
  const mFis = sum(a.baMinus, r => r.cnt), mCar = sum(a.baMinus, r => r.exp);
  s1.push([
    C('Subtotal barang minus', 11), C('', 11), C('', 11),
    a.baMinus.length ? F(`SUM(D${mStart}:D${mEnd})`, mFis, 12) : C(0, 12),
    a.baMinus.length ? F(`SUM(E${mStart}:E${mEnd})`, mCar, 12) : C(0, 12),
    a.baMinus.length ? F(`SUM(F${mStart}:F${mEnd})`, a.baQm, 12) : C(0, 12),
    a.baMinus.length ? F(`SUM(G${mStart}:G${mEnd})`, Math.round(a.baVm), 12) : C(0, 12),
    C(`${a.baMinus.length} baris`, 11), C('', 11)
  ]);
  m1.push(`A${rSubM}:C${rSubM}`, `H${rSubM}:I${rSubM}`);

  const rSecP = s1.length + 1;
  h1[rSecP] = 22;
  s1.push([C('B. BARANG PLUS (fisik lebih dari CARE)', 7), C('', 7), C('', 7), C('', 7), C('', 7), C('', 7), C('', 7), C('', 7), C('', 7)]);
  m1.push(`A${rSecP}:I${rSecP}`);
  const pStart = s1.length + 1;
  a.baPlus.forEach(r => {
    const rn = s1.length + 1;
    s1.push([C(no++, 9), C(r.sku, 9), C(bcName(r.sku) || '', 8), C(r.cnt, 10), C(r.exp, 10), C(r.qd, 10), C(Math.round(r.diff), 10), C(bcNote(r), 8), C('', 8)]);
    m1.push(`H${rn}:I${rn}`);
  });
  const pEnd = s1.length;
  const rSubP = s1.length + 1;
  const pFis = sum(a.baPlus, r => r.cnt), pCar = sum(a.baPlus, r => r.exp);
  s1.push([
    C('Subtotal barang plus', 11), C('', 11), C('', 11),
    a.baPlus.length ? F(`SUM(D${pStart}:D${pEnd})`, pFis, 12) : C(0, 12),
    a.baPlus.length ? F(`SUM(E${pStart}:E${pEnd})`, pCar, 12) : C(0, 12),
    a.baPlus.length ? F(`SUM(F${pStart}:F${pEnd})`, a.baQp, 12) : C(0, 12),
    a.baPlus.length ? F(`SUM(G${pStart}:G${pEnd})`, Math.round(a.baVp), 12) : C(0, 12),
    C(`${a.baPlus.length} baris`, 11), C('', 11)
  ]);
  m1.push(`A${rSubP}:C${rSubP}`, `H${rSubP}:I${rSubP}`);

  const rTot = s1.length + 1;
  h1[rTot] = 22;
  s1.push([
    C('Total Selisih', 13), C('', 13), C('', 13),
    F(`D${rSubM}+D${rSubP}`, mFis + pFis, 14),
    F(`E${rSubM}+E${rSubP}`, mCar + pCar, 14),
    F(`F${rSubM}+F${rSubP}`, a.baQm + a.baQp, 14),
    F(`G${rSubM}+G${rSubP}`, Math.round(a.baNet), 14),
    C(`${a.baRows.length} baris`, 13), C('', 13)
  ]);
  m1.push(`A${rTot}:C${rTot}`, `H${rTot}:I${rTot}`);

  s1.push([], []);
  const rSigH = s1.length + 1;
  s1.push([C('Dibuat oleh', 18), '', C('Diperiksa oleh', 18), C('Disetujui oleh**', 18)]);
  m1.push(`A${rSigH}:B${rSigH}`, `D${rSigH}:I${rSigH}`);
  s1.push([], [], [], []);
  const rSigN = s1.length + 1;
  const sigName = v => `(${v ? String(v).trim().toUpperCase() : '____________________'})`;
  s1.push([C(sigName(c.head), 19), '', C(sigName(c.mgr), 19), C(sigName(c.regHead), 19), '', '', C(sigName(c.depHead), 19), '', '']);
  const rSigT = s1.length + 1;
  s1.push([C('Store Head', 18), '', C('Head of Branch', 18), C('Head of Regional Dept.', 18), '', '', C('Deputy Head of Retail & Sales Div.', 18), '', '']);
  m1.push(`A${rSigN}:B${rSigN}`, `D${rSigN}:F${rSigN}`, `G${rSigN}:H${rSigN}`, `A${rSigT}:B${rSigT}`, `D${rSigT}:F${rSigT}`, `G${rSigT}:H${rSigT}`);
  s1.push([]);
  s1.push([C('* Penyebab selisih diisi untuk Berita Acara selisih stock di bulan berjalan. Penyelesaian selisih diisi untuk Berita Acara penyelesaian selisih stock (akhir periode)', 20)]);
  s1.push([C('** Persetujuan sesuai dengan nominal selisih:', 20)]);
  s1.push([C('   - Selisih Rp5.000.000 persetujuan oleh Head of Branch, Head of Regional Dept.', 20)]);
  s1.push([C('   - Selisih Rp10.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&S Division', 20)]);
  s1.push([C('   - Selisih Rp15.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&S Division, Head of R&S Division', 20)]);

  /* Sheet 2: Rincian */
  const s2 = [
    [C(`RINCIAN SELISIH BLIND COUNTING — ${pr.upper}`, 23)],
    [C(`${storeName} · periode ${p.id} · ${pr.span}${p.file ? ' · sumber ' + p.file : ''}`, 24)],
    ['No', 'Tanggal BC', 'Blind Counting ID', 'Bin', 'Kategori', 'SKU', 'Nama Produk', 'CARE', 'Fisik', 'Gap Qty', 'Nominal', 'Jenis', 'Status Issue', 'Investigasi', 'Masuk BA', 'Keterangan'].map(t => C(t, 4))
  ];
  const sortedR = a.rows.slice().sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : (x.bc < y.bc ? -1 : 1)));
  sortedR.forEach((r, i) => {
    s2.push([C(i + 1, 9), D(r.d, 15), C(r.bc, 9), C(r.bin, 8), C(r.cat, 8), C(r.sku, 9), C(bcName(r.sku) || '', 8), C(r.exp, 10), C(r.cnt, 10), C(r.qd, 10), C(Math.round(r.diff), 10), C(r.s > 0 ? 'Plus' : 'Minus', 9), C(r.iss || '-', 9), C(r.is || '-', 9), C(r.inBA ? 'Ya' : 'Tidak', 9), C(bcNote(r), 8)]);
  });
  const r2End = s2.length;
  s2.push([
    C('TOTAL', 13), C('', 13), C('', 13), C('', 13), C('', 13), C('', 13), C('', 13),
    sortedR.length ? F(`SUM(H4:H${r2End})`, sum(sortedR, r => r.exp), 14) : C(0, 14),
    sortedR.length ? F(`SUM(I4:I${r2End})`, sum(sortedR, r => r.cnt), 14) : C(0, 14),
    sortedR.length ? F(`SUM(J4:J${r2End})`, sum(sortedR, r => r.qd), 14) : C(0, 14),
    sortedR.length ? F(`SUM(K4:K${r2End})`, Math.round(sum(sortedR, r => r.diff)), 14) : C(0, 14),
    C('', 13), C('', 13), C('', 13), C('', 13), C('', 13)
  ]);
  const m2 = ['A1:P1', 'A2:P2', `A${r2End + 1}:G${r2End + 1}`];

  /* Sheet 3: Ringkasan */
  const baNoteLbl = a.baRows.length === a.rows.length ? 'Selisih bersih masuk BA (seluruh selisih)' : `Selisih bersih masuk BA (${a.baRows.length} dari ${a.rows.length} baris)`;
  const s3 = [
    [C(`RINGKASAN BLIND COUNTING — ${pr.upper}`, 23)],
    [C(`${storeName} · ${pr.span}`, 24)],
    [],
    [C('Indikator', 5), C('', 5), C('Nilai', 4)],
    [C('Sesi blind counting', 8), C('', 8), C(p.sessions, 10)],
    [C('Baris SKU-bin dihitung', 8), C('', 8), C(p.lines, 10)],
    [C('Baris sesuai (matched)', 8), C('', 8), C(p.matched, 10)],
    [C('Baris selisih (mismatch)', 8), C('', 8), C(a.rows.length, 10)],
    [C('Akurasi baris', 8), C('', 8), C(+(a.accLine / 100).toFixed(4), 16)],
    [C('Qty CARE (sistem)', 8), C('', 8), C(p.totExp || sum(a.rows, r => r.exp), 10)],
    [C('Qty fisik terhitung', 8), C('', 8), C(p.totCnt || sum(a.rows, r => r.cnt), 10)],
    [C('Nilai stok CARE (Rp)', 8), C('', 8), C(Math.round(p.cutoff), 10)],
    [C('Barang plus — semua (Rp)', 8), C('', 8), C(Math.round(a.vp), 10)],
    [C('Barang minus — semua (Rp)', 8), C('', 8), C(Math.round(a.vm), 10)],
    [C('Selisih bersih — semua (Rp)', 8), C('', 8), C(Math.round(a.net), 10)],
    [C('Akurasi nilai (1 − |plus|+|minus| ÷ nilai CARE)', 8), C('', 8), C(+(a.accVal / 100).toFixed(4), 16)],
    [C(baNoteLbl, 8), C('', 8), C(Math.round(a.baNet), 10)],
    [],
    ['Kategori (MC Lv 4)', 'Baris selisih', 'Plus (pcs)', 'Plus (Rp)', 'Minus (pcs)', 'Minus (Rp)', 'Bersih (Rp)'].map(t => C(t, 4))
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
    s3.push([C(k.cat, 8), C(k.n, 10), C(k.pq, 10), C(Math.round(k.pv), 10), C(k.mq, 10), C(Math.round(k.mv), 10), F(`D${rn}+F${rn}`, Math.round(k.net), 10)]);
  });
  const cEnd = s3.length;
  s3.push([
    C('TOTAL', 13),
    catList.length ? F(`SUM(B${cStart}:B${cEnd})`, a.rows.length, 14) : C(0, 14),
    catList.length ? F(`SUM(C${cStart}:C${cEnd})`, a.qp, 14) : C(0, 14),
    catList.length ? F(`SUM(D${cStart}:D${cEnd})`, Math.round(a.vp), 14) : C(0, 14),
    catList.length ? F(`SUM(E${cStart}:E${cEnd})`, a.qm, 14) : C(0, 14),
    catList.length ? F(`SUM(F${cStart}:F${cEnd})`, Math.round(a.vm), 14) : C(0, 14),
    catList.length ? F(`SUM(G${cStart}:G${cEnd})`, Math.round(a.net), 14) : C(0, 14)
  ]);

  s3.push([], ['Status Issue', 'Baris', 'Plus (Rp)', 'Minus (Rp)', 'Bersih (Rp)', 'Masuk BA'].map(t => C(t, 4)));
  const byIss = group(a.rows, r => (!r.iss || r.iss === '-') ? 'Belum ada status' : r.iss);
  for (const [iss, rs] of byIss) {
    const pv = sum(rs.filter(x => x.s > 0), x => x.diff), mv = sum(rs.filter(x => x.s < 0), x => x.diff);
    const inAny = rs.some(x => x.inBA) ? (rs.every(x => x.inBA) ? 'Ya' : 'Sebagian') : 'Tidak';
    s3.push([C(iss, 8), C(rs.length, 10), C(Math.round(pv), 10), C(Math.round(mv), 10), C(Math.round(pv + mv), 10), C(inAny, 9)]);
  }

  bcExportStyledXlsx([
    { name: `BA BC ${pr.upper}`, rows: s1, widths: [5, 16, 36, 8, 8, 9, 14, 24, 14], merges: m1, heights: h1, fitA4: true },
    { name: 'Rincian', rows: s2, widths: [5, 13, 18, 14, 18, 15, 34, 8, 8, 9, 14, 8, 13, 12, 10, 26], merges: m2, autofilter: sortedR.length ? `A3:P${r2End}` : undefined, freeze: 3, heights: { 3: 24 } },
    { name: 'Ringkasan', rows: s3, widths: [28, 14, 14, 14, 14, 14, 14], merges: m3, heights: { 4: 22, 19: 22 } }
  ], `BA-BC_${pr.upper.replace(/\s+/g, '-')}_${p.id}.xlsx`);
  toast('File Excel BA (3 sheet berformat) diunduh');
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
    <p style="margin:10px 0 4px;text-align:justify">Pada hari ini ${HARI[dObj.getDay()]}, tanggal ${dObj.getDate()} ${BLN[dObj.getMonth()]} ${dObj.getFullYear()} terdapat selisih stock pada pelaksanaan blind counting <b>${esc(storeName)}</b> periode ${esc(pr.label)} (${esc(pr.span)}) dengan nominal selisih bersih mencapai <b>${rpBA(a.baNet)}</b>, terdiri dari barang plus ${fmt(a.baQp)} pcs senilai ${rpBA(a.baVp)} dan barang minus ${fmt(Math.abs(a.baQm))} pcs senilai ${rpBA(a.baVm)}.</p>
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
      <div>Disetujui oleh**<span class="sp"></span><b>(${esc(c.regHead ? c.regHead.toUpperCase() : '____________________')})</b><br>Head of Regional Dept.</div>
      <div>&nbsp;<span class="sp"></span><b>(${esc(c.depHead ? c.depHead.toUpperCase() : '____________________')})</b><br>Deputy Head of Retail &amp; Sales Div.</div>
    </div>
    <div class="fn">
      <div>* Penyebab selisih diisi untuk Berita Acara selisih stock di bulan berjalan. Penyelesaian selisih diisi untuk Berita Acara penyelesaian selisih stock (akhir periode)</div>
      <div>** Persetujuan sesuai dengan nominal selisih:</div>
      <div style="padding-left:12px">- Selisih Rp5.000.000 persetujuan oleh Head of Branch, Head of Regional Dept.</div>
      <div style="padding-left:12px">- Selisih Rp10.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&amp;S Division</div>
      <div style="padding-left:12px">- Selisih Rp15.000.000 persetujuan oleh Head of Branch, Head of Regional Dept., Deputy Head of R&amp;S Division, Head of R&amp;S Division</div>
    </div>`);
};
