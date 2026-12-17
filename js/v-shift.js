'use strict';
/* Jadwal Shift Mingguan RA & Checklist Briefing Opening/Closing Toko. */
const Shift = {};

const SHIFT_CODES = [
  { c: 'P', l: 'Pagi', t: '09:00-17:00', bg: 'var(--oksoft)', fg: 'var(--ok)' },
  { c: 'M', l: 'Middle', t: '11:00-19:00', bg: 'var(--warnsoft)', fg: 'var(--warn)' },
  { c: 'S', l: 'Sore', t: '13:00-21:00', bg: 'var(--accsoft)', fg: 'var(--acc)' },
  { c: 'F', l: 'Full', t: '09:00-21:00', bg: 'var(--badsoft)', fg: 'var(--bad)' },
  { c: 'OFF', l: 'Libur', t: 'Libur', bg: 'var(--soft)', fg: 'var(--mut)' },
  { c: 'C', l: 'Cuti', t: 'Cuti/Izin', bg: 'var(--soft)', fg: 'var(--mut)' }
];
const SHIFT_MAP = Object.fromEntries(SHIFT_CODES.map(x => [x.c, x]));

const DEF_CHECKLIST = {
  open: [
    'Cek kebersihan area depan, kaca display, dan lantai toko',
    'Nyalakan lampu display, AC, musik, dan cek POS / EDC siap pakai',
    'Cek modal kasir (petty cash) dan ketersediaan paper bag / shopping bag',
    'Briefing pagi 5 menit: target hari ini, fokus UPT/BS, dan promo berjalan',
    'Cek daftar Isi Ulang Display & pajang warna yang kosong di sales area',
    'Upload minimal 1-2 Story WA produk promo / best seller hari ini'
  ],
  close: [
    'Rekap penjualan harian (DSR), cek selisih kas tunai, QRIS, dan EDC',
    'Rapikan kembali display produk, lipatan apparel, dan ukuran sepatu',
    'Catat produk laku habis / perlu restock besok pagi',
    'Kirim Laporan WhatsApp harian ke atasan / grup operasional',
    'Matikan AC, lampu display, perangkat kasir, dan pastikan pintu terkunci aman'
  ]
};

Shift.mondayOf = function (dStr) {
  const d = pd(dStr || ymd(new Date()));
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  return ymd(d);
};
Shift.weekDays = function (mon) {
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
};
Shift.data = () => App.data.shifts = App.data.shifts || { staff: [], weeks: {}, checks: {} };

Shift.ensureStaff = function () {
  const d = Shift.data();
  if (!d.staff.length && !d._seeded) {
    const names = new Set();
    if (App.cfg.head) names.add(App.cfg.head.toUpperCase());
    for (const l of App.data.sales || []) if (l.ra && l.ra !== '(TANPA RA)') names.add(l.ra);
    if (names.size) { d.staff = Array.from(names); d._seeded = true; App.save('shifts'); }
  }
  return d.staff;
};

Shift.getWeek = function (mon) {
  const d = Shift.data();
  return d.weeks[mon] = d.weeks[mon] || {};
};

function shiftVs() {
  return App.vs.shift = App.vs.shift || {
    tab: 'sched',
    mon: Shift.mondayOf(ymd(new Date())),
    day: ymd(new Date())
  };
}

Shift.waText = function (mon) {
  const days = Shift.weekDays(mon), wk = Shift.getWeek(mon), staff = Shift.ensureStaff();
  const o = [];
  o.push(`*JADWAL SHIFT ${App.storeName()}*`);
  o.push(`Periode: ${fd(days[0])} - ${fd(days[6])}`, '');
  for (const s of staff) {
    const row = wk[s] || {};
    const parts = days.map((d, i) => `${HARI[pd(d).getDay()].slice(0, 3)}: *${row[d] || '-'}*`);
    o.push(`👤 *${s}*`, parts.join(' | '), '');
  }
  o.push('Keterangan: P=Pagi, M=Middle, S=Sore, F=Full, OFF=Libur, C=Cuti');
  if (App.cfg.head) o.push(`_${App.cfg.head} — Store Head_`);
  return o.join('\n');
};

App.views.shift = {
  title: 'Shift & Briefing',
  render() {
    const vs = shiftVs();
    const tabs = tabsHtml([
      ['sched', 'Jadwal Shift Mingguan'],
      ['check', 'Briefing & Checklist Harian']
    ], vs.tab, 'shTab');

    let body = '';
    if (vs.tab === 'sched') {
      const staff = Shift.ensureStaff();
      const days = Shift.weekDays(vs.mon);
      const wk = Shift.getWeek(vs.mon);

      /* Hitung coverage Pagi & Sore per hari */
      const cov = days.map(d => {
        let p = 0, m = 0, s = 0, off = 0;
        for (const st of staff) {
          const c = (wk[st] || {})[d] || '';
          if (c === 'P' || c === 'F') p++;
          if (c === 'M') m++;
          if (c === 'S' || c === 'F') s++;
          if (c === 'OFF' || c === 'C') off++;
        }
        return { d, p, m, s, off, warn: staff.length > 0 && (p === 0 || s === 0) };
      });
      const warnDays = cov.filter(x => x.warn);

      body = `<div class="card">
        <div class="row sp">
          <div class="row">
            <button class="btn sec sm" data-act="shPrev" aria-label="Minggu sebelumnya">◀</button>
            <b>${fd(days[0])} – ${fd(days[6])}</b>
            <button class="btn sec sm" data-act="shNext" aria-label="Minggu berikutnya">▶</button>
            <button class="btn ghost sm" data-act="shToday">Minggu ini</button>
          </div>
          <div class="row">
            <button class="btn sec sm" data-act="shAddStaff">${ic('plus')} Anggota</button>
            <button class="btn sec sm" data-act="shCopyPrev">Salin minggu lalu</button>
            <button class="btn sm" data-act="shCopyWA">${ic('copy')} Salin WA</button>
            <button class="btn acc sm" data-act="shSendWA">${ic('send')} Kirim WA</button>
            <button class="btn sec sm" data-act="shExcel" ${staff.length ? '' : 'disabled'}>${ic('down')} Excel</button>
          </div>
        </div>
        <div class="row" style="margin-top:10px;gap:6px">
          ${SHIFT_CODES.map(x => `<span class="chip" style="background:${x.bg};color:${x.fg}"><b>${x.c}</b> ${x.l} (${x.t})</span>`).join('')}
        </div>
        ${warnDays.length ? `<div class="note warn" style="margin-top:10px">Perhatian: ${warnDays.length} hari belum memiliki jadwal lengkap Pagi &amp; Sore (${warnDays.map(w => HARI[pd(w.d).getDay()].slice(0, 3) + ' ' + pd(w.d).getDate()).join(', ')}). Ketuk sel di bawah untuk mengganti shift.</div>` : ''}
        ${staff.length ? `<div class="tbl-w" style="margin-top:12px"><table><thead><tr><th>Nama Tim</th>${days.map(d => `<th class="c">${HARI[pd(d).getDay()].slice(0, 3)}<div class="mut" style="font-size:11px">${pd(d).getDate()} ${BLS[pd(d).getMonth()]}</div></th>`).join('')}<th class="c">Kerja</th><th></th></tr></thead><tbody>
          ${staff.map(st => {
            const row = wk[st] || {};
            const workDays = days.filter(d => row[d] && row[d] !== 'OFF' && row[d] !== 'C').length;
            return `<tr>
              <td class="b nowrap">${esc(st)}</td>
              ${days.map(d => {
                const c = row[d] || '';
                const info = SHIFT_MAP[c];
                return `<td class="c"><button type="button" class="sh-cell" data-act="shCycle" data-s="${esc(st)}" data-d="${d}" style="${info ? `background:${info.bg};color:${info.fg};border-color:transparent` : ''}">${c || '·'}</button></td>`;
              }).join('')}
              <td class="c"><span class="chip ${workDays > 6 ? 'bad' : (workDays >= 5 ? 'ok' : '')}">${workDays} hr</span></td>
              <td class="r"><button class="btn ghost sm" data-act="shDelStaff" data-s="${esc(st)}" aria-label="Hapus">${ic('trash')}</button></td>
            </tr>`;
          }).join('')}
        </tbody><tfoot><tr><td><b>Masuk (P / M / S)</b></td>${cov.map(x => `<td class="c sm-t ${x.warn ? 'mut' : ''}"><b>${x.p}</b>/${x.m}/<b>${x.s}</b></td>`).join('')}<td colspan="2"></td></tr></tfoot></table></div>
        <div class="mut sm-t" style="margin-top:8px">Tips: Ketuk kotak shift untuk berputar cepat (<b>P → M → S → F → OFF → C → kosong</b>). Jadwal otomatis tersimpan di perangkat.</div>` : `<div class="empty">Belum ada daftar tim toko. Klik <b>+ Anggota</b> atau unggah DSR agar nama RA masuk otomatis.</div>`}
      </div>`;
    } else {
      const d = Shift.data();
      const day = vs.day;
      const rec = d.checks[day] || { open: {}, close: {}, note: '' };
      const openDone = DEF_CHECKLIST.open.filter((_, i) => rec.open[i]).length;
      const closeDone = DEF_CHECKLIST.close.filter((_, i) => rec.close[i]).length;
      const listHtml = (grp, title, items, done) => `<div class="card">
        <div class="row sp" style="margin-bottom:10px"><h3 style="margin:0">${title}</h3><span class="chip ${done === items.length ? 'ok' : 'warn'}">${done}/${items.length} selesai</span></div>
        <div class="bar ${done === items.length ? '' : 'acc'}" style="margin-bottom:12px"><i style="width:${done / items.length * 100}%"></i></div>
        <div class="stack" style="gap:8px">${items.map((t, i) => `<label class="row" style="align-items:flex-start;gap:10px;padding:8px 10px;border:1px solid var(--line);border-radius:11px;cursor:pointer;${rec[grp][i] ? 'opacity:.65;text-decoration:line-through' : ''}"><input type="checkbox" class="chk" style="margin-top:2px" ${rec[grp][i] ? 'checked' : ''} data-chg="shChk" data-g="${grp}" data-i="${i}"><span class="grow">${esc(t)}</span></label>`).join('')}</div>
      </div>`;

      body = `<div class="row sp">
        <div class="row"><input type="date" class="in sm" style="width:auto" value="${day}" data-chg="shDay" aria-label="Tanggal checklist"><span class="mut sm-t">${fdl(day)}</span></div>
        <button class="btn sec sm" data-act="shResetDay">Reset hari ini</button>
      </div>
      <div class="grid g2">
        ${listHtml('open', 'Checklist Opening & Briefing Pagi', DEF_CHECKLIST.open, openDone)}
        ${listHtml('close', 'Checklist Closing Toko', DEF_CHECKLIST.close, closeDone)}
      </div>
      <div class="card">
        <h3>Catatan Briefing / Handover Shift <small>${fd(day)}</small></h3>
        <textarea class="in" id="shNote" style="min-height:110px" placeholder="Catat target fokus hari ini, barang titipan customer, kendala operasional, atau pesan untuk shift sore…" data-inp="shNote">${esc(rec.note || '')}</textarea>
      </div>`;
    }
    return `<div class="stack">${tabs}${body}</div>`;
  }
};

App.acts.shTab = el => { shiftVs().tab = el.dataset.v; App.render(); };
App.acts.shPrev = () => { const v = shiftVs(); v.mon = addDays(v.mon, -7); App.render(); };
App.acts.shNext = () => { const v = shiftVs(); v.mon = addDays(v.mon, 7); App.render(); };
App.acts.shToday = () => { shiftVs().mon = Shift.mondayOf(ymd(new Date())); App.render(); };
App.acts.shCycle = el => {
  const vs = shiftVs(), wk = Shift.getWeek(vs.mon), s = el.dataset.s, d = el.dataset.d;
  wk[s] = wk[s] || {};
  const seq = ['', 'P', 'M', 'S', 'F', 'OFF', 'C'];
  const idx = seq.indexOf(wk[s][d] || '');
  wk[s][d] = seq[(idx + 1) % seq.length];
  App.save('shifts'); App.render();
};
App.acts.shAddStaff = () => openModal(modalHead('Tambah anggota tim') + `<label class="f" for="stNm">Nama karyawan / RA</label><input id="stNm" class="in" placeholder="mis. RINA / ANDI"><div class="row" style="margin-top:14px"><button class="btn" data-act="shAddStaffSave">Simpan</button></div>`);
App.acts.shAddStaffSave = () => {
  const nm = ($('#stNm').value || '').trim().toUpperCase();
  if (!nm) return toast('Nama wajib diisi');
  const d = Shift.data();
  if (!d.staff.includes(nm)) { d.staff.push(nm); App.save('shifts'); }
  closeModal(); App.render(); toast('Anggota ditambahkan');
};
App.acts.shDelStaff = el => {
  const s = el.dataset.s;
  if (!confirm(`Hapus ${s} dari daftar jadwal shift?`)) return;
  const d = Shift.data();
  d.staff = d.staff.filter(x => x !== s);
  d._seeded = true;
  App.save('shifts'); App.render();
};
App.acts.shCopyPrev = () => {
  const vs = shiftVs(), prevMon = addDays(vs.mon, -7), d = Shift.data();
  const prev = d.weeks[prevMon];
  if (!prev || !Object.keys(prev).length) return toast('Belum ada jadwal di minggu sebelumnya');
  const cur = Shift.getWeek(vs.mon);
  const pDays = Shift.weekDays(prevMon), cDays = Shift.weekDays(vs.mon);
  for (const st of Object.keys(prev)) {
    cur[st] = cur[st] || {};
    for (let i = 0; i < 7; i++) if (prev[st][pDays[i]]) cur[st][cDays[i]] = prev[st][pDays[i]];
  }
  App.save('shifts'); App.render(); toast('Jadwal minggu lalu disalin');
};
App.acts.shCopyWA = () => copyText(Shift.waText(shiftVs().mon));
App.acts.shSendWA = () => window.open('https://wa.me/?text=' + encodeURIComponent(Shift.waText(shiftVs().mon)), '_blank', 'noopener');
App.acts.shExcel = () => {
  const mon = shiftVs().mon, days = Shift.weekDays(mon), wk = Shift.getWeek(mon), staff = Shift.ensureStaff();
  const head = ['Nama'].concat(days.map(d => `${HARI[pd(d).getDay()].slice(0, 3)} ${pd(d).getDate()}/${pd(d).getMonth() + 1}`), ['Hari Kerja']);
  const rows = [head].concat(staff.map(st => {
    const row = wk[st] || {};
    const wd = days.filter(d => row[d] && row[d] !== 'OFF' && row[d] !== 'C').length;
    return [st].concat(days.map(d => row[d] || ''), [wd]);
  }));
  exportXlsx([{ name: 'Jadwal Shift', rows, widths: [24, 11, 11, 11, 11, 11, 11, 11, 11] }], `Jadwal-Shift_${mon}.xlsx`);
};
App.acts.shDay = el => { if (!el.value) return; shiftVs().day = el.value; App.render(); };
App.acts.shChk = el => {
  const vs = shiftVs(), d = Shift.data(), rec = d.checks[vs.day] = d.checks[vs.day] || { open: {}, close: {}, note: '' };
  if (el.checked) rec[el.dataset.g][el.dataset.i] = 1; else delete rec[el.dataset.g][el.dataset.i];
  App.save('shifts'); App.render();
};
App.acts.shNote = el => {
  const vs = shiftVs(), d = Shift.data(), rec = d.checks[vs.day] = d.checks[vs.day] || { open: {}, close: {}, note: '' };
  rec.note = el.value; App.save('shifts');
};
App.acts.shResetDay = () => {
  const vs = shiftVs(), d = Shift.data();
  delete d.checks[vs.day]; App.save('shifts'); App.render(); toast('Checklist direset');
};
