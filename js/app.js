'use strict';
/* Perakit aplikasi: navigasi, render, event. */

const NAV = [
  ['', [['home', 'Beranda', 'home']]],
  ['Penjualan', [['ra', 'Performa RA', 'users'], ['sales', 'Analisa Penjualan', 'chart'], ['target', 'Target', 'target'], ['promo', 'Promo & Story WA', 'tag'], ['report', 'Laporan WhatsApp', 'send']]],
  ['Stok & display', [['restock', 'Isi Ulang & Stok', 'bolt'], ['display', 'Kepatuhan Display', 'grid'], ['cek', 'Cek Produk', 'search'], ['blind', 'Blind Counting & BA', 'clip']]],
  ['Lainnya', [['shift', 'Shift & Briefing', 'cal'], ['lembur', 'Kalkulator Lembur', 'clock'], ['settings', 'Pengaturan & Data', 'settings']]]
];
const TABS = [['home', 'Beranda', 'home'], ['ra', 'RA', 'users'], ['restock', 'Stok', 'box'], ['cek', 'Cek', 'search']];

App.route = () => { const r = (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0]; return App.views[r] ? r : 'home'; };
App.theme = () => {
  const t = App.cfg.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = (t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches)) ? '#0f1b16' : '#0d4a36';
};

/* ---------- layar awal: pilih kode site ---------- */
const CREDIT = 'Website ini dibuat oleh Muhammad Naufal Adib';
function sitePrevHtml(q) {
  const s = siteInfo(q);
  if (s) return `<div class="site-ok">${ic('check')}<div><b>${esc(s.short)}</b><div class="sm-t">${esc(s.raw)} · ${esc(s.branch)} · ${esc(s.reg)} · ${esc(s.prov)}</div></div></div>`;
  const list = siteSearch(q);
  if (!String(q || '').trim()) return '<div class="mut sm-t">Contoh: 2192. Bisa juga ketik nama kota atau mal untuk mencari.</div>';
  if (!list.length) return '<div class="note warn">Kode site tidak ditemukan. Periksa kembali kode toko Anda.</div>';
  return `<div class="site-list">${list.map(k => `<button type="button" class="site-opt" data-act="sitePick" data-k="${k}"><b>${k}</b><span>${esc(SITES[k][0])}</span><small>${esc(SITES[k][2])}</small></button>`).join('')}</div>`;
}
function gateHtml() {
  const q = App._siteQ || '';
  return `<div class="gate"><div class="gate-card">
    <img src="icons/icon.svg" alt="" class="gate-logo">
    <div class="gate-k">STORE HEAD KIT · EIGER</div>
    <h2>Selamat datang</h2>
    <p class="mut">Masukkan <b>kode site</b> toko Anda. Nama toko, branch, dan regional akan terisi otomatis di seluruh aplikasi.</p>
    <label class="f" for="siteIn">Kode site toko</label>
    <input id="siteIn" class="in gate-in" inputmode="search" autocomplete="off" placeholder="mis. 2192" value="${esc(q)}" data-inp="siteIn">
    <div id="sitePrev" style="margin-top:10px">${sitePrevHtml(q)}</div>
    <button class="btn" style="width:100%;margin-top:14px;padding:12px" data-act="siteGo">Mulai gunakan</button>
    <div class="gate-credit">${CREDIT}</div>
  </div></div>`;
}
App.acts.siteIn = el => { App._siteQ = el.value; const p = $('#sitePrev'); if (p) p.innerHTML = sitePrevHtml(el.value); };
App.acts.sitePick = el => { App._siteQ = el.dataset.k; App.render(); };
App.acts.siteGo = () => {
  const q = ($('#siteIn') && $('#siteIn').value || '').trim();
  const k = siteInfo(q) ? q : (siteSearch(q).length === 1 ? siteSearch(q)[0] : '');
  if (!k) return toast('Pilih kode site yang valid terlebih dahulu');
  App.applySite(k); App._siteQ = '';
  location.hash = '#/home'; App.render();
  toast('Profil toko diatur: ' + App.cfg.store);
};

App.render = function () {
  const id = App.route(), v = App.views[id];
  const fs0 = $('#footStore'); if (fs0) fs0.textContent = App.storeName();
  if (!App.cfg.site) {
    $('#side').innerHTML = `<div class="brand"><img src="icons/icon.svg" alt=""><div><b>STORE HEAD KIT</b><small>EIGER</small></div></div><div class="side-foot">${CREDIT.replace('oleh ', 'oleh<br><b>')}</b></div>`;
    $('#top').innerHTML = '<h1>Pilih toko</h1>';
    $('#view').innerHTML = gateHtml();
    $('#tabbar').innerHTML = '';
    document.title = 'Store Head Kit EIGER';
    App._last = 'gate';
    return;
  }
  const ae = document.activeElement, fid = ae && ae.id, fs = ae && ae.selectionStart, fe = ae && ae.selectionEnd;
  const sy = window.scrollY, same = App._last === id;
  $('#side').innerHTML = `<div class="brand"><img src="icons/icon.svg" alt=""><div><b>${esc(App.storeName())}</b><small>Site ${esc(App.cfg.site)}${App.cfg.branch ? ' · ' + esc(App.cfg.branch) : ''}</small></div></div>` +
    NAV.map(([g, items]) => (g ? `<div class="sgrp">${g}</div>` : '') + items.map(([k, l, i]) => `<a class="nv ${k === id ? 'on' : ''}" href="#/${k}">${ic(i)}<span>${l}</span></a>`).join('')).join('') +
    `<div class="side-foot">Website ini dibuat oleh<br><b>Muhammad Naufal Adib</b></div>`;
  $('#top').innerHTML = `<h1>${v.title}</h1><button class="site-pill hide-m" data-act="siteReset" title="Ganti kode site toko">${ic('home')}<span>Site ${esc(App.cfg.site)}</span></button><button class="btn sm" data-act="pick" aria-label="Unggah file">${ic('upload')}<span class="hide-m">Unggah file</span></button><button class="btn sec sm ico" data-act="toggleTheme" aria-label="Ganti tema">${ic('moon')}</button>`;
  let html;
  try { html = v.render(); } catch (e) { console.error(e); html = `<div class="card"><div class="note bad">Terjadi kesalahan saat menampilkan halaman: ${esc(e.message)}</div></div>`; }
  $('#view').innerHTML = html;
  $('#tabbar').innerHTML = TABS.map(([k, l, i]) => `<a href="#/${k}" class="${k === id ? 'on' : ''}">${ic(i)}<span>${l}</span></a>`).join('') + `<button data-act="menu" class="${['sales', 'target', 'promo', 'report', 'display', 'blind', 'shift', 'lembur', 'settings'].includes(id) ? 'on' : ''}">${ic('menu')}<span>Menu</span></button>`;
  document.title = v.title + ' · ' + App.storeName();
  App._last = id;
  window.scrollTo(0, same ? sy : 0);
  if (fid) { const n = document.getElementById(fid); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); try { if (fs != null) n.setSelectionRange(fs, fe); } catch (e) { } } }
  const dz = $('#drop'); if (dz) bindDrop(dz);
};
function bindDrop(dz) {
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
}

App.acts.closeModal = () => { if (App.stopScan) App.stopScan(); closeModal(); };
App.acts.toggleTheme = () => {
  const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme:dark)').matches);
  App.cfg.theme = dark ? 'light' : 'dark'; App.saveCfg(); App.theme();
};
App.acts.menu = () => openModal(modalHead('Menu') + NAV.map(([g, items]) => (g ? `<div class="sgrp" style="color:var(--mut);padding:12px 4px 4px">${g}</div>` : '') + items.map(([k, l, i]) => `<a class="nv" style="color:var(--ink)" href="#/${k}" data-act="closeModal">${ic(i)}<span>${l}</span></a>`).join('')).join(''));

/* ---------- event ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'modal') return App.acts.closeModal();
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const f = App.acts[el.dataset.act];
  if (f) f(el, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]');
  if (el && App.acts[el.dataset.chg]) App.acts[el.dataset.chg](el, e);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-inp]');
  if (el && App.acts[el.dataset.inp]) App.acts[el.dataset.inp](el, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal').classList.contains('open')) App.acts.closeModal();
  if (e.key === 'Enter' && e.target && e.target.id === 'siteIn') { e.preventDefault(); App.acts.siteGo(); }
  if (e.key === 'Enter' && e.target && e.target.id === 'stNm' && App.acts.shAddStaffSave) { e.preventDefault(); App.acts.shAddStaffSave(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('rac') && e.target.dataset.act) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) P.ingest(e.dataTransfer.files); });
$('#filePick').addEventListener('change', e => { const f = e.target.files; P.ingest(f).then(() => { e.target.value = ''; }); });
document.addEventListener('change', e => { if (e.target.id === 'restoreFile' && e.target.files[0]) { App.restore(e.target.files[0]); e.target.value = ''; } });
window.addEventListener('hashchange', () => { App.acts.closeModal(); App.render(); });
window.addEventListener('afterprint', () => { $('#printArea').innerHTML = ''; });
if (window.matchMedia) { const mq = matchMedia('(prefers-color-scheme:dark)'); if (mq.addEventListener) mq.addEventListener('change', App.theme); }

/* ---------- mulai ---------- */
App.load();
App.theme();
App.render();
App.loadAsync();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
