'use strict';
/* Kalkulator lembur, pengaturan, cadangan data. */

/* ---------- Lembur (PP 35/2021) ---------- */
function ovtMult(h, type, wk) {
  let tot = 0; const list = [];
  for (let i = 1; i <= Math.ceil(h); i++) {
    const frac = Math.min(1, h - (i - 1));
    let m;
    if (type === 'kerja') m = i === 1 ? 1.5 : 2;
    else if (type === 'pendek') m = i <= 5 ? 2 : (i === 6 ? 3 : 4);
    else { const cut = wk === 5 ? 8 : 7; m = i <= cut ? 2 : (i === cut + 1 ? 3 : 4); }
    tot += m * frac; list.push({ i, m, frac });
  }
  return { tot, list };
}
const OVT_TYPES = { kerja: 'Hari kerja biasa', libur: 'Libur mingguan / libur resmi', pendek: 'Libur di hari kerja terpendek (6 hari kerja)' };
function ovtPay(wage, wk, type, hours) {
  const base = Math.max(wage, App.cfg.umk || 0), hourly = base / 173, m = ovtMult(hours, type, wk);
  return { hourly, base, mult: m, pay: hourly * m.tot };
}

function ovtResultHtml(vs) {
  const w = intIn(vs.wage), r = w ? ovtPay(w, +vs.wk, vs.type, N(vs.hours)) : null;
  return `<h3>Hasil</h3>${r ? `<div class="kpi"><div class="l">Upah lembur</div><div class="v" style="font-size:32px">${rp(r.pay)}</div><div class="s">upah per jam ${rp(r.hourly)} (dasar ${rp(r.base)} ÷ 173) · ${fmt(r.mult.tot, 2)} × upah per jam</div></div>
    <table style="margin-top:12px"><thead><tr><th>Jam ke</th><th class="r">Pengali</th><th class="r">Upah</th></tr></thead><tbody>${r.mult.list.map(x => `<tr><td>${x.i}${x.frac < 1 ? ' (' + Math.round(x.frac * 60) + ' mnt)' : ''}</td><td class="r">${x.m}×</td><td class="r">${rp(r.hourly * x.m * x.frac)}</td></tr>`).join('')}</tbody></table>
    ${vs.type === 'kerja' && N(vs.hours) > 4 ? '<div class="note bad" style="margin-top:10px">Lembur pada hari kerja maksimal 4 jam per hari dan 18 jam per minggu.</div>' : ''}` : '<div class="empty">Isi gaji sebulan untuk melihat hasil.</div>'}`;
}

App.views.lembur = {
  title: 'Kalkulator Lembur',
  render() {
    const vs = App.vs.lembur = App.vs.lembur || { tab: 'calc', wage: '', wk: 6, type: 'kerja', hours: 2, month: '' };
    const ov = App.data.ovt;
    let body = '';
    if (vs.tab === 'calc') {
      body = `<div class="grid g2"><div class="card"><h3>Hitung cepat</h3>
        <label class="f" for="lbW">Gaji sebulan (upah pokok + tunjangan tetap)</label><input id="lbW" class="in" inputmode="numeric" placeholder="mis. 3500000" value="${esc(vs.wage)}" data-inp="lbWage">
        <div class="fgrid"><div><label class="f" for="lbWk">Hari kerja / minggu</label><select id="lbWk" class="in" data-chg="lbWk"><option value="5" ${vs.wk == 5 ? 'selected' : ''}>5 hari</option><option value="6" ${vs.wk == 6 ? 'selected' : ''}>6 hari</option></select></div>
        <div><label class="f" for="lbH">Jumlah jam lembur</label><input id="lbH" type="number" step="0.5" min="0.5" max="12" class="in" value="${esc(vs.hours)}" data-inp="lbHours"></div></div>
        <label class="f" for="lbT">Jenis hari</label><select id="lbT" class="in" data-chg="lbType">${Object.entries(OVT_TYPES).filter(([k]) => k !== 'pendek' || vs.wk == 6).map(([k, v]) => `<option value="${k}" ${vs.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${App.cfg.umk ? `<div class="mut sm-t" style="margin-top:8px">UMK terpasang ${rp(App.cfg.umk)}: upah lembur tidak dihitung di bawah angka ini.</div>` : '<div class="mut sm-t" style="margin-top:8px">Isi UMK daerah di Pengaturan agar dasar hitung tidak di bawah upah minimum.</div>'}</div>
        <div class="card" id="lbRes">${ovtResultHtml(vs)}</div></div>`;
    } else {
      const months = Array.from(new Set(ov.recs.map(r => r.d.slice(0, 7)).concat([ymd(new Date()).slice(0, 7)]))).sort().reverse();
      const m = vs.month && months.includes(vs.month) ? vs.month : months[0];
      vs.month = m;
      const recs = ov.recs.filter(r => r.d.slice(0, 7) === m).sort((a, b) => a.d < b.d ? 1 : -1);
      const wkKey = d => { const x = pd(d); const t = new Date(x); t.setDate(t.getDate() - ((x.getDay() + 6) % 7)); return ymd(t); };
      const tbl = ov.emps.map(e => {
        const rs = recs.filter(r => r.e === e.id);
        const pay = rs.map(r => ovtPay(e.wage, e.wk, r.t, r.h).pay);
        const warn = [];
        rs.filter(r => r.t === 'kerja' && r.h > 4).forEach(r => warn.push(`${fd(r.d)}: ${r.h} jam (>4)`));
        const wk = {}; rs.filter(r => r.t === 'kerja').forEach(r => wk[wkKey(r.d)] = (wk[wkKey(r.d)] || 0) + r.h);
        Object.entries(wk).filter(([, h]) => h > 18).forEach(([k, h]) => warn.push(`Minggu ${fd(k)}: ${h} jam (>18)`));
        return { e, rs, hours: sum(rs, r => r.h), pay: sum(pay), warn };
      });
      body = `<div class="card"><div class="row sp"><h3 style="margin:0">Rekap karyawan</h3><div class="row"><select class="in sm" style="width:auto" data-chg="lbMonth" aria-label="Bulan">${months.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${monthLabel(x)}</option>`).join('')}</select><button class="btn sec sm" data-act="empAdd">${ic('plus')} Karyawan</button><button class="btn sm" data-act="ovtAdd" ${ov.emps.length ? '' : 'disabled'}>${ic('plus')} Catat lembur</button><button class="btn sec sm" data-act="ovtExcel" ${recs.length ? '' : 'disabled'}>${ic('down')} Excel</button></div></div>
        ${ov.emps.length ? `<div class="tbl-w" style="margin-top:12px"><table><thead><tr><th>Karyawan</th><th class="r">Gaji</th><th class="r">Jam</th><th class="r">Upah lembur</th><th></th></tr></thead><tbody>${tbl.map(t => `<tr><td><b>${esc(t.e.name)}</b><div class="mut sm-t">${t.e.wk} hari kerja</div>${t.warn.map(w => `<div class="chip bad" style="margin-top:3px">${esc(w)}</div>`).join(' ')}</td><td class="r">${rp(t.e.wage)}</td><td class="r">${fmt(t.hours, 1)}</td><td class="r b">${rp(t.pay)}</td><td class="r"><button class="btn ghost sm" data-act="empDel" data-id="${t.e.id}" aria-label="Hapus karyawan">${ic('trash')}</button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Total</td><td class="r">${fmt(sum(tbl, t => t.hours), 1)}</td><td class="r">${rp(sum(tbl, t => t.pay))}</td><td></td></tr></tfoot></table></div>` : '<div class="empty">Tambahkan karyawan dulu, lalu catat lembur tiap hari.</div>'}</div>
        ${recs.length ? `<div class="card"><h3>Catatan lembur ${monthLabel(m)}</h3><div class="tbl-w"><table><thead><tr><th>Tanggal</th><th>Karyawan</th><th>Jenis hari</th><th class="r">Jam</th><th class="r">Upah</th><th></th></tr></thead><tbody>${recs.map(r => { const e = ov.emps.find(x => x.id === r.e); return `<tr><td>${fd(r.d)}</td><td>${esc(e ? e.name : '?')}</td><td class="sm-t">${OVT_TYPES[r.t]}</td><td class="r">${r.h}</td><td class="r">${e ? rp(ovtPay(e.wage, e.wk, r.t, r.h).pay) : '-'}</td><td class="r"><button class="btn ghost sm" data-act="ovtDel" data-id="${r.id}" aria-label="Hapus">${ic('trash')}</button></td></tr>`; }).join('')}</tbody></table></div></div>` : ''}
        <div class="note">Data gaji karyawan hanya tersimpan di perangkat ini dan tidak dikirim ke mana pun.</div>`;
    }
    return `<div class="stack">${tabsHtml([['calc', 'Hitung cepat'], ['rekap', 'Rekap karyawan']], vs.tab, 'lbTab')}${body}
      <div class="note">Dasar hitung mengikuti PP 35/2021: upah per jam = upah sebulan ÷ 173. Hari kerja: jam ke-1 = 1,5×, jam berikutnya 2×. Libur (5 hari kerja): 8 jam pertama 2×, ke-9 3×, ke-10 dst 4×. Libur (6 hari kerja): 7 jam pertama 2×, ke-8 3×, ke-9 dst 4×. Libur di hari kerja terpendek: 5 jam pertama 2×, ke-6 3×, ke-7 dst 4×. Hasil ini estimasi, sesuaikan dengan kebijakan perusahaan.</div></div>`;
  }
};
App.acts.lbTab = el => { App.vs.lembur.tab = el.dataset.v; App.render(); };
App.acts.lbWage = el => { App.vs.lembur.wage = el.value; const r = $('#lbRes'); if (r) r.innerHTML = ovtResultHtml(App.vs.lembur); else App.render(); };
App.acts.lbHours = el => { App.vs.lembur.hours = el.value; const r = $('#lbRes'); if (r) r.innerHTML = ovtResultHtml(App.vs.lembur); else App.render(); };
App.acts.lbWk = el => { App.vs.lembur.wk = +el.value; if (+el.value === 5 && App.vs.lembur.type === 'pendek') App.vs.lembur.type = 'libur'; App.render(); };
App.acts.lbType = el => { App.vs.lembur.type = el.value; App.render(); };
App.acts.lbMonth = el => { App.vs.lembur.month = el.value; App.render(); };
App.acts.empAdd = () => openModal(modalHead('Tambah karyawan') + `<label class="f" for="eN">Nama</label><input id="eN" class="in"><label class="f" for="eW">Gaji sebulan (pokok + tunjangan tetap)</label><input id="eW" class="in" inputmode="numeric"><label class="f" for="eK">Hari kerja per minggu</label><select id="eK" class="in"><option value="6">6 hari</option><option value="5">5 hari</option></select><div class="row" style="margin-top:16px"><button class="btn" data-act="empSave">Simpan</button></div>`);
App.acts.empSave = () => {
  const name = $('#eN').value.trim(), wage = intIn($('#eW').value);
  if (!name || !wage) return toast('Nama dan gaji wajib diisi');
  App.data.ovt.emps.push({ id: uid(), name, wage, wk: +$('#eK').value }); App.save('ovt'); closeModal(); App.render();
};
App.acts.empDel = el => { if (!confirm('Hapus karyawan beserta catatan lemburnya?')) return; const id = el.dataset.id; App.data.ovt.emps = App.data.ovt.emps.filter(e => e.id !== id); App.data.ovt.recs = App.data.ovt.recs.filter(r => r.e !== id); App.save('ovt'); App.render(); };
App.acts.ovtAdd = () => {
  const firstEmp = App.data.ovt.emps[0];
  const typesFor = wk => Object.entries(OVT_TYPES).filter(([k]) => k !== 'pendek' || wk === 6).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  openModal(modalHead('Catat lembur') + `<label class="f" for="oE">Karyawan</label><select id="oE" class="in" data-chg="ovtEmpChg">${App.data.ovt.emps.map(e => `<option value="${e.id}">${esc(e.name)} (${e.wk} hr)</option>`).join('')}</select><div class="fgrid"><div><label class="f" for="oD">Tanggal</label><input id="oD" type="date" class="in" value="${ymd(new Date())}"></div><div><label class="f" for="oH">Jam lembur</label><input id="oH" type="number" step="0.5" min="0.5" max="12" class="in" value="2"></div></div><label class="f" for="oT">Jenis hari</label><select id="oT" class="in">${typesFor(firstEmp ? firstEmp.wk : 6)}</select><div class="row" style="margin-top:16px"><button class="btn" data-act="ovtSave">Simpan</button></div>`);
};
App.acts.ovtEmpChg = el => {
  const emp = App.data.ovt.emps.find(e => e.id === el.value), sel = $('#oT');
  if (!emp || !sel) return;
  const cur = sel.value;
  sel.innerHTML = Object.entries(OVT_TYPES).filter(([k]) => k !== 'pendek' || emp.wk === 6).map(([k, v]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${v}</option>`).join('');
};
App.acts.ovtSave = () => {
  const h = N($('#oH').value), d = $('#oD').value;
  if (!d || h <= 0) return toast('Tanggal dan jam wajib diisi');
  App.data.ovt.recs.push({ id: uid(), e: $('#oE').value, d, h, t: $('#oT').value }); App.save('ovt'); closeModal(); App.vs.lembur.month = d.slice(0, 7); App.render();
};
App.acts.ovtDel = el => { App.data.ovt.recs = App.data.ovt.recs.filter(r => r.id !== el.dataset.id); App.save('ovt'); App.render(); };
App.acts.ovtExcel = () => {
  const ov = App.data.ovt, m = App.vs.lembur.month || ymd(new Date()).slice(0, 7);
  const recs = ov.recs.filter(r => r.d.slice(0, 7) === m).sort((a, b) => a.d < b.d ? -1 : 1);
  const rows = [['Karyawan', 'Tanggal', 'Jenis hari', 'Jam', 'Upah per jam', 'Upah lembur']].concat(recs.map(r => { const e = ov.emps.find(x => x.id === r.e) || { name: '?', wage: 0, wk: 6 }; const p = ovtPay(e.wage, e.wk, r.t, r.h); return [e.name, r.d, OVT_TYPES[r.t], r.h, Math.round(p.hourly), Math.round(p.pay)]; }));
  exportXlsx([{ name: 'Lembur ' + m, rows, widths: [26, 12, 40, 8, 14, 14] }], `Rekap-Lembur_${m}.xlsx`);
};

/* ---------- Pengaturan ---------- */
App.views.settings = {
  title: 'Pengaturan & Data',
  render() {
    const c = App.cfg, f = (k, l, ph, extra = '') => `<div><label class="f" for="cf_${k}">${l}</label><input id="cf_${k}" class="in" value="${esc(c[k] || '')}" placeholder="${ph || ''}" data-chg="cfg" data-k="${k}" ${extra}></div>`;
    const sd = A.days(), kb = Math.round(DB.size() / 1024);
    const inv = App.data.inv, bcs = Object.keys(App.data.bc), icnt = imgCount();
    return `<div class="stack">
      <div class="card"><h3>Profil toko</h3><div class="note" style="margin-bottom:12px">Ganti <b>Kode site</b> untuk memakai aplikasi di toko lain — nama toko, branch, dan regional otomatis terisi dari master ${typeof SITES !== 'undefined' ? fmt(Object.keys(SITES).length) : ''} site EIGER.${c.branch ? ` Saat ini: <b>${esc(c.site)}</b> · ${esc(c.branch)} · ${esc(c.reg || '')} · ${esc(c.prov || '')}` : ''} <button class="btn sec sm" style="margin-left:6px" data-act="siteReset">Ganti toko</button></div><div class="fgrid">${f('site', 'Kode site', '2192', 'inputmode="numeric"')}${f('store', 'Nama toko (singkat)', 'EIGER BANJAR')}${f('storeFull', 'Nama toko lengkap (untuk BA)', 'EIGER STORE LETJEN SUWARTO BANJAR')}${f('wa', 'Nomor WA toko (untuk Story WA)', '0812-xxxx-xxxx')}${f('head', 'Nama Store Head', 'Nama lengkap')}${f('mgr', 'Head of Branch (untuk BA)', 'Nama lengkap')}${f('regHead', 'Head of Regional Dept. (untuk BA)', 'Opsional')}${f('depHead', 'Deputy Head of R&S Div. (untuk BA)', 'Opsional')}${f('formNo', 'Nomor formulir BA', 'REG-FRM-35')}${f('formRev', 'Revisi formulir BA', '0')}</div>${c.loc ? `<div class="mut sm-t" style="margin-top:10px">Lokasi terbaca dari DSR: ${esc(c.loc)}</div>` : ''}</div>
      <div class="card"><h3>Aturan hitung</h3><div class="note" style="margin-bottom:12px">Aturan baku aktif: <b>Sales = Gross Amount</b> (penjualan voucher tidak dimasukkan) · <b>Transaksi = Invoice No unik</b> · <b>UPT</b> tidak menghitung Paper Bag &amp; daftar di bawah · <b>Endless Aisle</b> (online) memiliki KPI tersendiri.</div><div class="fgrid">${f('excl', 'Item tidak dihitung ke UPT (pisahkan koma)', 'PAPER BAG, PACKING WAB')}${f('dispExcl', 'Item dikecualikan dari Kepatuhan Display (pisahkan koma)', 'VOUCHER, ECO FRIENDLY SHOPPING BAG, DRAWSTRING BAG')}
        <div><label class="f" for="cf_dispTarget">Target kepatuhan display (%)</label><input id="cf_dispTarget" class="in" type="number" min="1" max="100" value="${c.dispTarget}" data-chg="cfg" data-k="dispTarget"></div>
        <div><label class="f" for="cf_coverDays">Kebutuhan display (hari penjualan)</label><input id="cf_coverDays" class="in" type="number" min="1" max="60" value="${c.coverDays}" data-chg="cfg" data-k="coverDays"></div>
        <div><label class="f" for="cf_umk">UMK daerah (untuk lembur)</label><input id="cf_umk" class="in" inputmode="numeric" value="${c.umk || ''}" placeholder="0" data-chg="cfg" data-k="umk"></div>
        <div><label class="f" for="cf_theme">Tampilan</label><select id="cf_theme" class="in" data-chg="cfg" data-k="theme"><option value="auto" ${c.theme === 'auto' ? 'selected' : ''}>Ikuti perangkat</option><option value="light" ${c.theme === 'light' ? 'selected' : ''}>Terang</option><option value="dark" ${c.theme === 'dark' ? 'selected' : ''}>Gelap</option></select></div></div></div>
      <div class="card"><h3>Data tersimpan <small>${kb.toLocaleString('id-ID')} KB dipakai</small></h3>
        <table><tbody>
          <tr><td><b>Penjualan (DSR)</b><div class="mut sm-t">${sd.length ? fd(sd[0]) + ' - ' + fd(sd[sd.length - 1]) + ' · ' + fmt(App.data.sales.length) + ' baris' : 'Kosong'}</div></td><td class="r"><button class="btn sec sm" data-act="delData" data-k="sales" ${sd.length ? '' : 'disabled'}>Hapus</button></td></tr>
          <tr><td><b>Stok (inventory by bin)</b><div class="mut sm-t">${inv ? 'Per ' + fd(inv.at.slice(0, 10)) + ' · ' + fmt(inv.rows.length) + ' baris' : 'Kosong'}</div></td><td class="r"><button class="btn sec sm" data-act="delData" data-k="inv" ${inv ? '' : 'disabled'}>Hapus</button></td></tr>
          <tr><td><b>Blind counting</b><div class="mut sm-t">${bcs.length ? esc(bcs.join(', ')) : 'Kosong'}</div></td><td class="r"><button class="btn sec sm" data-act="delData" data-k="bc" ${bcs.length ? '' : 'disabled'}>Hapus</button></td></tr>
          <tr><td><b>Master artikel &amp; foto</b><div class="mut sm-t">${icnt.skus || icnt.prices || icnt.descs ? fmt(icnt.skus) + ' foto (' + fmt(icnt.uniq) + ' unik) · ' + fmt(icnt.prices) + ' harga · ' + fmt(icnt.descs) + ' nama artikel' : 'Kosong — unggah Excel master artikel &amp; foto lewat tombol Unggah'}</div></td><td class="r"><button class="btn sec sm" data-act="delData" data-k="imgs" ${icnt.skus || icnt.prices || icnt.descs ? '' : 'disabled'}>Hapus</button></td></tr>
        </tbody></table>
        ${App.data.meta.files.length ? `<div class="sm-t mut" style="margin-top:10px"><b>Riwayat unggahan</b></div>${App.data.meta.files.slice(0, 6).map(x => `<div class="sm-t" style="padding:4px 0;border-bottom:1px solid var(--line)">${esc(x.type)} · <span class="mut">${esc(x.name)} · ${new Date(x.at).toLocaleString('id-ID')}</span></div>`).join('')}` : ''}</div>
      <div class="card"><h3>Cadangkan & pulihkan</h3><p class="mut sm-t">Seluruh data operasional (pengaturan, DSR, stok, blind counting, promo, shift, lembur) tersimpan di peramban ini. Simpan cadangan sebelum ganti HP/laptop atau membersihkan data peramban. <i>Catatan: file Master Artikel &amp; Foto berukuran besar disimpan terpisah di IndexedDB dan dapat diunggah ulang kapan saja.</i></p>
        <div class="row" style="margin-top:10px"><button class="btn" data-act="backup">${ic('down')} Unduh cadangan</button><button class="btn sec" data-act="restorePick">${ic('upload')} Pulihkan dari cadangan</button><input type="file" id="restoreFile" accept=".json" hidden></div></div>
      <div class="card"><h3>Gunakan untuk toko / cabang lain</h3><p class="mut sm-t">Website ini dirancang agar bisa langsung dipakai oleh toko EIGER cabang mana pun tanpa mengubah kode. Cukup bagikan link website ini ke Store Head cabang lain — masing-masing perangkat menyimpan datanya secara terpisah, lalu tinggal ubah <b>Nama toko</b>, <b>Kode site</b>, dan <b>Nama Store Head</b> di atas.</p>
        <div class="row" style="margin-top:10px"><button class="btn sec sm" data-act="copyAppUrl">${ic('copy')} Salin link aplikasi</button></div></div>
      <div class="card"><h3>Tentang</h3><p><b>${esc(App.storeName())}</b>: pusat kerja Store Head.</p><p class="mut sm-t">Website ini dibuat oleh Muhammad Naufal Adib.</p><p class="mut sm-t" style="margin-top:6px">Semua file diolah langsung di perangkat Anda. Tidak ada data yang dikirim ke server.</p></div></div>`;
  }
};
App.acts.cfg = el => {
  const k = el.dataset.k; let v = el.value;
  if (k === 'dispTarget') v = Math.min(100, Math.max(1, N(v) || DEF_CFG.dispTarget));
  if (k === 'coverDays') v = Math.min(60, Math.max(1, N(v) || DEF_CFG.coverDays));
  if (k === 'umk') v = intIn(v);
  if (k === 'site') {
    v = String(v).trim();
    if (v && v !== App.cfg.site) {
      if (!siteInfo(v)) { toast('Kode site ' + v + ' tidak ada di master toko'); App.render(); return; }
      App.applySite(v); App.render(); toast('Toko diganti: ' + App.cfg.store); return;
    }
  }
  App.cfg[k] = v; App.saveCfg(); if (k === 'theme') App.theme(); App.render(); toast('Tersimpan');
};
App.acts.delData = el => {
  const k = el.dataset.k;
  if (!confirm('Hapus data ini dari perangkat?')) return;
  if (k === 'sales') { App.data.sales = []; App.data.cat = {}; App.save('cat'); }
  else if (k === 'inv') App.data.inv = null;
  else if (k === 'bc') App.data.bc = {};
  else if (k === 'imgs') { App.data.imgs = null; if (typeof Promo !== 'undefined' && Promo._imgCache) Promo._imgCache.clear(); DB.del('imgs'); IDB.del('imgs'); }
  if (k === 'inv') DB.del('inv'); else if (k !== 'imgs') App.save(k);
  App.render(); toast('Data dihapus');
};
App.acts.siteReset = () => { App.cfg.site = ''; App.saveCfg(); App._siteQ = ''; location.hash = '#/home'; App.render(); };
App.acts.copyAppUrl = () => copyText(location.href.split('#')[0]);
App.acts.backup = () => {
  const o = { app: 'EIGER BANJAR', v: 1, at: new Date().toISOString(), data: {} };
  for (const k of DB.keys()) o.data[k] = DB.get(k);
  download(new Blob([JSON.stringify(o)], { type: 'application/json' }), `EIGER-BANJAR-cadangan_${ymd(new Date())}.json`);
  toast('Cadangan diunduh');
};
App.acts.restorePick = () => $('#restoreFile').click();
App.restore = async function (file) {
  try {
    const o = JSON.parse(await file.text());
    if (o.app !== 'EIGER BANJAR' || !o.data || typeof o.data !== 'object' || Array.isArray(o.data)) throw new Error('Bukan file cadangan EIGER BANJAR.');
    if (!confirm('Data di perangkat ini akan diganti dengan isi cadangan. Lanjutkan?')) return;
    for (const k of DB.keys()) DB.del(k);
    for (const k in o.data) DB.set(k, o.data[k]);
    App.load(); App.theme(); App.render(); toast('Data berhasil dipulihkan');
  } catch (e) { toast('Gagal memulihkan: ' + e.message); }
};
