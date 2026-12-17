'use strict';
/* Studio Promo & Story WA: manajemen promo aktif, pencocokan Excel Promo HO x Inventory, dan generator poster Single & Katalog 4 Produk (9:16 / 1:1). */
const Promo = {};

Promo.list = () => (App.data.promos && App.data.promos.list) || [];
Promo.isExpired = p => !!(p && p.to && p.to < ymd(new Date()));
Promo.activeList = () => Promo.list().filter(p => p.active !== false && !Promo.isExpired(p));

Promo.matchHOItem = function (promo, item) {
  if (!promo || promo.scope !== 'ho' || !promo.skus) return null;
  const map = promo.skus;
  const skus = item.skus ? item.skus.map(s => s.sku) : [item.sku];
  for (const sku of skus) {
    if (!sku) continue;
    const u = sku.toUpperCase();
    if (map[u]) return map[u];
    const g9 = u.length >= 9 ? u.slice(0, 9) : '';
    if (g9 && item.color) {
      const ck = g9 + '.' + String(item.color).trim().toUpperCase();
      if (map[ck]) return map[ck];
    }
    if (g9 && map[g9]) return map[g9];
  }
  if (item.gen && map[String(item.gen).toUpperCase()]) return map[String(item.gen).toUpperCase()];
  return null;
};

Promo.appliesTo = function (promo, item) {
  if (!promo || promo.active === false) return null;
  if (promo.scope === 'ho') {
    const m = Promo.matchHOItem(promo, item);
    if (!m) return null;
    return { promo, kind: m.kind || promo.kind || 'pct', val: m.val != null ? m.val : (promo.val || 0), norm: m.norm || 0, label: m.label || promo.label || '' };
  }
  if (promo.scope === 'cat') {
    const cats = String(promo.cats || '').toUpperCase().split(/[,;]+/).map(s => s.trim()).filter(Boolean);
    if (!cats.length) return null;
    const hay = (item.cat + ' ' + item.model + ' ' + item.mc).toUpperCase();
    if (!cats.some(c => hay.includes(c))) return null;
    return { promo, kind: promo.kind, val: promo.val, norm: 0, label: promo.label || '' };
  }
  if (promo.scope === 'all') return { promo, kind: promo.kind, val: promo.val, norm: 0, label: promo.label || '' };
  return null;
};

Promo.calcPrice = function (normalPrice, rule) {
  const norm = Math.max(0, Math.round(normalPrice || 0));
  if (!rule) return { norm, final: norm, save: 0, pct: 0, badge: '' };
  let fin = norm, badge = rule.label || '';
  if (rule.kind === 'pct' && rule.val > 0) {
    fin = Math.max(0, Math.round(norm * (1 - rule.val / 100)));
    badge = badge || `DISKON ${fmt(rule.val, rule.val % 1 ? 1 : 0)}%`;
  } else if (rule.kind === 'amt' && rule.val > 0) {
    fin = Math.max(0, norm - Math.round(rule.val));
    badge = badge || `HEMAT ${rpS(rule.val)}`;
  } else if (rule.kind === 'fixed' && rule.val > 0) {
    fin = Math.round(rule.val);
    const p = norm > fin && norm > 0 ? Math.round((norm - fin) / norm * 100) : 0;
    badge = badge || (p >= 5 ? `HEMAT ${p}%` : 'SPECIAL PRICE');
  } else if (rule.kind === 'bogo') {
    fin = norm;
    badge = badge || rule.promo.name || 'PROMO SPESIAL';
  }
  const save = Math.max(0, norm - fin);
  const pct = norm > 0 && save > 0 ? Math.round(save / norm * 100) : (rule.kind === 'pct' ? rule.val : 0);
  return { norm, final: fin, save, pct, badge };
};

Promo.bestFor = function (item) {
  const act = Promo.activeList();
  for (const sc of ['ho', 'cat', 'all']) {
    for (const p of act) {
      if (p.scope !== sc) continue;
      const r = Promo.appliesTo(p, item);
      if (r) return r;
    }
  }
  return null;
};

/* Katalog produk ready di toko (dikelompokkan per Model + Warna, dilengkapi harga 4 lapis & jumlah terjual) */
Promo.catalog = function () {
  const items = Stock.build();
  if (!items) return [];
  const dsrPrice = Stock.price();
  const c = A.ctx();
  const soldByColor = c ? Stock.soldByColor(c.L) : {};
  const map = new Map();
  for (const x of items) {
    const tot = x.sa + x.wh + x.ot;
    if (tot <= 0) continue;
    const key = x.model + '|' + x.color;
    let it = map.get(key);
    if (!it) {
      it = {
        key, model: x.model, color: x.color, gen: x.gen, mc: x.mc,
        cat: Stock.catOf(x), sku: x.sku, skus: [], sizes: [], sa: 0, wh: 0, tot: 0,
        price: 0, sold: soldByColor[key] || 0, hasImg: false
      };
      map.set(key, it);
    }
    it.skus.push(x);
    it.sa += x.sa; it.wh += x.wh; it.tot += tot;
    if (x.size && !it.sizes.includes(x.size)) it.sizes.push(x.size);
    if (!it.price) it.price = masterPriceFor(x.sku, x.gen, x.color) || dsrPrice[x.sku] || 0;
  }
  const arr = Array.from(map.values());
  const szOrd = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL'];
  for (const it of arr) {
    it.sizes.sort((a, b) => {
      const ia = szOrd.indexOf(a.toUpperCase()), ib = szOrd.indexOf(b.toUpperCase());
      if (ia >= 0 && ib >= 0) return ia - ib;
      return a.localeCompare(b, 'id', { numeric: true });
    });
    it.hasImg = !!imgUrlFor(it.sku, it.gen, it.color);
    it.best = Promo.bestFor(it);
    if (!it.price && it.best && it.best.norm) it.price = it.best.norm;
  }
  return arr;
};

/* ---------- Tema Poster ---------- */
const THEMES = {
  emerald: { name: 'Eiger Emerald', bg1: '#072a1e', bg2: '#0f563d', acc: '#f06418', accFg: '#ffffff', fg: '#ffffff', sub: '#b7dfd0', card: '#ffffff', badgeBg: '#f06418', badgeFg: '#ffffff', priceBox: '#062017' },
  dark:    { name: 'Adventure Dark', bg1: '#101413', bg2: '#1f2925', acc: '#ff7a2f', accFg: '#101413', fg: '#f4f7f5', sub: '#9fb0a8', card: '#ffffff', badgeBg: '#ff7a2f', badgeFg: '#101413', priceBox: '#0b0e0d' },
  flash:   { name: 'Flash Promo', bg1: '#7a120b', bg2: '#c92a1d', acc: '#ffd43b', accFg: '#2b0704', fg: '#ffffff', sub: '#ffd8d4', card: '#ffffff', badgeBg: '#ffd43b', badgeFg: '#2b0704', priceBox: '#570a05' },
  clean:   { name: 'Clean Minimal', bg1: '#f5f1e8', bg2: '#eae3d3', acc: '#0d4a36', accFg: '#ffffff', fg: '#16221d', sub: '#5c6b64', card: '#ffffff', badgeBg: '#e8590c', badgeFg: '#ffffff', priceBox: '#0d4a36' }
};

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width <= maxW) cur = test;
    else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + '…').width > maxW && last.length > 3) last = last.slice(0, -1);
    if (words.join(' ').length > lines.join(' ').length) lines[maxLines - 1] = last.trim() + '…';
  }
  return lines;
}
function drawBg(ctx, W, H, T, theme) {
  const grd = ctx.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, T.bg1); grd.addColorStop(1, T.bg2);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = theme === 'clean' ? 0.06 : 0.08;
  ctx.strokeStyle = theme === 'clean' ? '#0d4a36' : '#ffffff';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.arc(W * 0.88, H * 0.10, 150 + i * 68, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, H * 0.88); ctx.lineTo(W * 0.28, H * 0.80); ctx.lineTo(W * 0.54, H * 0.86);
  ctx.lineTo(W * 0.82, H * 0.77); ctx.lineTo(W, H * 0.83); ctx.lineTo(W, H); ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = theme === 'clean' ? '#0d4a36' : '#000000';
  ctx.fill();
  ctx.restore();
}

Promo._imgCache = new Map();
Promo.loadImage = function (url) {
  if (!url) return Promise.resolve(null);
  if (Promo._imgCache.has(url)) return Promo._imgCache.get(url);
  const p = new Promise(resolve => {
    const tryLoad = (useCors) => {
      const img = new Image();
      if (useCors) img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => resolve({ img, tainted: !useCors });
      img.onerror = () => {
        if (useCors && !url.startsWith('data:')) tryLoad(false);
        else resolve(null);
      };
      img.src = url;
    };
    tryLoad(!url.startsWith('data:'));
  });
  Promo._imgCache.set(url, p);
  return p;
};

/* ---------- Gambar Poster Single Spotlight ---------- */
Promo.drawSingle = async function (canvas, st, seq) {
  const sq = st.format === '1:1';
  const W = 1080, H = sq ? 1080 : 1920;
  const imgUrl = st.customImg || imgUrlFor(st.item.sku, st.item.gen, st.item.color);
  const loaded = await Promo.loadImage(imgUrl);
  if (seq != null && seq !== Promo._drawSeq) return;
  st._tainted = !!(loaded && loaded.tainted);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const T = THEMES[st.theme] || THEMES.emerald;
  const item = st.item;
  const calc = Promo.calcPrice(Math.max(0, intIn(st.price)), st.rule);
  const hasDisc = calc.save > 0 && calc.norm > 0;
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  drawBg(ctx, W, H, T, st.theme);
  const padX = 68, topY = sq ? 46 : 74;

  /* Header */
  ctx.fillStyle = T.fg; ctx.font = `900 ${sq ? 40 : 48}px ${font}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(App.storeName(), padX, topY);

  const subHead = (st.tagline || (st.rule ? st.rule.promo.name : 'READY STOCK DI TOKO')).toUpperCase();
  ctx.fillStyle = T.sub; ctx.font = `600 ${sq ? 22 : 26}px ${font}`;
  ctx.fillText(subHead, padX, topY + (sq ? 48 : 58), W - padX * 2 - 360);

  const badgeTxt = (calc.badge || (st.rule ? 'PROMO' : 'READY STOCK')).toUpperCase();
  ctx.font = `900 ${sq ? 28 : 34}px ${font}`;
  const bw = Math.min(460, ctx.measureText(badgeTxt).width + 58), bh = sq ? 64 : 78;
  rrect(ctx, W - padX - bw, topY, bw, bh, 20);
  ctx.fillStyle = T.badgeBg; ctx.fill();
  ctx.fillStyle = T.badgeFg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(badgeTxt, W - padX - bw / 2, topY + bh / 2 + 1, bw - 28);

  /* Kartu Foto */
  const boxX = padX, boxY = sq ? 146 : 210, boxW = W - padX * 2, boxH = sq ? 470 : 880;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 14;
  rrect(ctx, boxX, boxY, boxW, boxH, 38); ctx.fillStyle = T.card; ctx.fill();
  ctx.restore();

  if (loaded && loaded.img && loaded.img.naturalWidth > 0 && loaded.img.naturalHeight > 0) {
    const im = loaded.img, innerPad = sq ? 26 : 42;
    const scale = Math.min((boxW - innerPad * 2) / im.naturalWidth, (boxH - innerPad * 2) / im.naturalHeight);
    const dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    ctx.save();
    rrect(ctx, boxX + 8, boxY + 8, boxW - 16, boxH - 16, 32); ctx.clip();
    ctx.drawImage(im, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = '#9aa8a1'; ctx.font = `700 30px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Foto belum tersedia — unggah foto di panel kiri', W / 2, boxY + boxH / 2);
  }

  if (st.showStock && item.tot > 0) {
    const stTxt = `STOK TOKO: ${item.tot} PCS`;
    ctx.font = `800 ${sq ? 22 : 24}px ${font}`;
    const sw = ctx.measureText(stTxt).width + 38;
    rrect(ctx, boxX + 24, boxY + 24, sw, 48, 14);
    ctx.fillStyle = 'rgba(13, 74, 54, 0.92)'; ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(stTxt, boxX + 24 + sw / 2, boxY + 48);
  }

  /* Info Produk */
  let y = boxY + boxH + (sq ? 26 : 46);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const cleanCat = String(item.cat || '').replace(/^MC\s+/i, '').split('.').pop().trim();
  const catTxt = [cleanCat, item.color].filter(Boolean).join('  •  ').toUpperCase();
  if (catTxt) {
    ctx.fillStyle = T.sub; ctx.font = `800 ${sq ? 22 : 26}px ${font}`;
    ctx.fillText(catTxt, padX, y); y += sq ? 34 : 42;
  }

  ctx.fillStyle = T.fg; ctx.font = `900 ${sq ? 38 : 54}px ${font}`;
  for (const ln of wrapLines(ctx, item.model || item.sku, boxW, 2)) {
    ctx.fillText(ln, padX, y); y += sq ? 46 : 64;
  }

  if (st.showSize && item.sizes && item.sizes.length) {
    y += sq ? 6 : 14;
    const szTxt = 'READY SIZE:  ' + item.sizes.join('  ·  ');
    ctx.font = `800 ${sq ? 22 : 27}px ${font}`;
    const sw = Math.min(boxW, ctx.measureText(szTxt).width + 44), sh = sq ? 46 : 56;
    rrect(ctx, padX, y, sw, sh, 14);
    ctx.fillStyle = st.theme === 'clean' ? 'rgba(13,74,54,0.12)' : 'rgba(255,255,255,0.14)'; ctx.fill();
    ctx.fillStyle = T.fg; ctx.textBaseline = 'middle';
    ctx.fillText(szTxt, padX + 22, y + sh / 2 + 1, sw - 44);
    y += sh + (sq ? 16 : 28);
  } else y += sq ? 12 : 22;

  /* Blok Harga */
  const pBoxH = sq ? 132 : 230, pBoxY = Math.min(y, H - (sq ? 210 : 385));
  rrect(ctx, padX, pBoxY, boxW, pBoxH, 28); ctx.fillStyle = T.priceBox; ctx.fill();

  const pFg = '#ffffff', pSub = st.theme === 'clean' ? '#bfe3d5' : T.sub;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  if (hasDisc) {
    const oldStr = rp(calc.norm);
    ctx.font = `700 ${sq ? 28 : 38}px ${font}`; ctx.fillStyle = pSub;
    const oy = pBoxY + (sq ? 18 : 30);
    ctx.fillText(oldStr, padX + 34, oy);
    const ow = ctx.measureText(oldStr).width;
    ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = sq ? 4 : 5;
    ctx.beginPath(); ctx.moveTo(padX + 30, oy + (sq ? 16 : 22)); ctx.lineTo(padX + 38 + ow, oy + (sq ? 16 : 22)); ctx.stroke();

    const svTxt = `HEMAT ${rp(calc.save)}`;
    ctx.font = `800 ${sq ? 22 : 28}px ${font}`;
    const svw = ctx.measureText(svTxt).width + 36, svh = sq ? 38 : 48;
    rrect(ctx, padX + 52 + ow, oy - 4, svw, svh, 12);
    ctx.fillStyle = T.acc; ctx.fill();
    ctx.fillStyle = T.accFg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(svTxt, padX + 52 + ow + svw / 2, oy - 4 + svh / 2 + 1);

    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = pFg;
    ctx.font = `900 ${sq ? 58 : 88}px ${font}`;
    ctx.fillText(rp(calc.final), padX + 34, pBoxY + (sq ? 58 : 96));
  } else {
    ctx.fillStyle = pSub; ctx.font = `700 ${sq ? 24 : 30}px ${font}`;
    ctx.fillText(calc.norm > 0 ? (st.rule ? (st.rule.promo.name || 'HARGA PROMO').toUpperCase() : 'HARGA RESMI') : 'INFO HARGA', padX + 34, pBoxY + (sq ? 20 : 34));
    ctx.fillStyle = pFg; ctx.font = `900 ${sq ? 58 : 88}px ${font}`;
    ctx.fillText(calc.norm > 0 ? rp(calc.norm) : 'Tanya via WA', padX + 34, pBoxY + (sq ? 54 : 86));
  }

  /* Footer */
  const footY = H - (sq ? 64 : 132);
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = T.fg; ctx.font = `700 ${sq ? 22 : 28}px ${font}`;
  const cta = st.cta || (`Tersedia di ${App.cfg.storeFull || App.cfg.store}` + (App.cfg.wa ? ` · WA ${App.cfg.wa}` : ''));
  ctx.fillText(cta, padX, footY, boxW);
  if (!sq) {
    ctx.fillStyle = T.sub; ctx.font = `600 24px ${font}`;
    const periodTxt = st.rule && st.rule.promo.to ? `Promo berlaku s/d ${fd(st.rule.promo.to)} · S&K berlaku · Stok terbatas` : 'Chat WhatsApp kami untuk pemesanan & cek ketersediaan warna/ukuran';
    ctx.fillText(periodTxt, padX, footY + 42, boxW);
  }
};

/* ---------- Gambar Poster Katalog 4 Produk (Grid 2x2) ---------- */
Promo.drawGrid4 = async function (canvas, st, seq) {
  const W = 1080, H = 1920;
  const items = st.gridItems.slice(0, 4);
  const loadedAll = await Promise.all(items.map(it => Promo.loadImage(imgUrlFor(it.sku, it.gen, it.color))));
  if (seq != null && seq !== Promo._drawSeq) return;
  st._tainted = loadedAll.some(x => x && x.tainted);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const T = THEMES[st.theme] || THEMES.emerald;
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  drawBg(ctx, W, H, T, st.theme);

  const padX = 56, topY = 72;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = T.sub; ctx.font = `800 26px ${font}`;
  ctx.fillText(App.storeName() + '  •  KATALOG READY STOCK', padX, topY);

  ctx.fillStyle = T.fg; ctx.font = `900 54px ${font}`;
  const headline = (st.tagline || 'REKOMENDASI PILIHAN HARI INI').toUpperCase();
  ctx.fillText(headline, padX, topY + 42, W - padX * 2);

  const gap = 28, cardW = (W - padX * 2 - gap) / 2, cardH = 710, startY = 230;
  for (let i = 0; i < items.length; i++) {
    const it = items[i], col = i % 2, row = Math.floor(i / 2);
    const cx = padX + col * (cardW + gap), cy = startY + row * (cardH + gap);
    const rule = Promo.resolveRuleFor(it, st.promoId);
    const calc = Promo.calcPrice(it.price, rule);
    const hasDisc = calc.save > 0 && calc.norm > 0;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    rrect(ctx, cx, cy, cardW, cardH, 28);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();

    /* Area foto */
    const imgH = 390;
    const ld = loadedAll[i];
    if (ld && ld.img && ld.img.naturalWidth > 0 && ld.img.naturalHeight > 0) {
      const im = ld.img, p = 22;
      const sc = Math.min((cardW - p * 2) / im.naturalWidth, (imgH - p * 2) / im.naturalHeight);
      const dw = im.naturalWidth * sc, dh = im.naturalHeight * sc;
      ctx.save();
      rrect(ctx, cx + 6, cy + 6, cardW - 12, imgH - 6, 22); ctx.clip();
      ctx.drawImage(im, cx + (cardW - dw) / 2, cy + (imgH - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#9aa8a1'; ctx.font = `700 22px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Tanpa foto', cx + cardW / 2, cy + imgH / 2);
    }

    /* Badge diskon di pojok foto */
    if (calc.badge) {
      ctx.font = `900 21px ${font}`;
      const bt = calc.badge.toUpperCase();
      const bw = Math.min(cardW - 32, ctx.measureText(bt).width + 30);
      rrect(ctx, cx + 18, cy + 18, bw, 42, 12);
      ctx.fillStyle = T.badgeBg; ctx.fill();
      ctx.fillStyle = T.badgeFg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(bt, cx + 18 + bw / 2, cy + 39, bw - 14);
    }

    /* Teks di bawah foto */
    let ty = cy + imgH + 14;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#5c6b64'; ctx.font = `700 20px ${font}`;
    const cleanCat = String(it.cat || '').replace(/^MC\s+/i, '').split('.').pop().trim();
    ctx.fillText([cleanCat, it.color].filter(Boolean).join(' · ').toUpperCase(), cx + 22, ty, cardW - 44);
    ty += 28;

    ctx.fillStyle = '#16221d'; ctx.font = `900 27px ${font}`;
    for (const ln of wrapLines(ctx, it.model, cardW - 44, 2)) {
      ctx.fillText(ln, cx + 22, ty); ty += 33;
    }

    if (st.showSize && it.sizes.length) {
      ctx.fillStyle = '#0d4a36'; ctx.font = `700 20px ${font}`;
      ctx.fillText('Size: ' + it.sizes.slice(0, 6).join(', '), cx + 22, ty + 4, cardW - 44);
    }

    /* Harga di bagian bawah kartu */
    const py = cy + cardH - 102;
    rrect(ctx, cx + 16, py, cardW - 32, 86, 18);
    ctx.fillStyle = T.priceBox; ctx.fill();
    if (hasDisc) {
      const oldS = rp(calc.norm);
      ctx.fillStyle = '#b7dfd0'; ctx.font = `700 20px ${font}`;
      ctx.fillText(oldS, cx + 30, py + 12);
      const ow = ctx.measureText(oldS).width;
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx + 28, py + 23); ctx.lineTo(cx + 32 + ow, py + 23); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = `900 34px ${font}`;
      ctx.fillText(rp(calc.final), cx + 30, py + 40, cardW - 60);
    } else {
      ctx.fillStyle = '#b7dfd0'; ctx.font = `700 18px ${font}`;
      ctx.fillText('HARGA RESMI', cx + 30, py + 12);
      ctx.fillStyle = '#ffffff'; ctx.font = `900 34px ${font}`;
      ctx.fillText(calc.norm ? rp(calc.norm) : 'Tanya via WA', cx + 30, py + 38, cardW - 60);
    }
  }

  /* Footer */
  const footY = H - 134;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = T.fg; ctx.font = `800 28px ${font}`;
  const cta = st.cta || (`Tersedia di ${App.cfg.storeFull || App.cfg.store}` + (App.cfg.wa ? ` · WA ${App.cfg.wa}` : ''));
  ctx.fillText(cta, padX, footY, W - padX * 2);
  ctx.fillStyle = T.sub; ctx.font = `600 24px ${font}`;
  ctx.fillText('Balas Story ini untuk pesan / cek stok · Stok dapat berubah sewaktu-waktu', padX, footY + 42, W - padX * 2);
};

Promo.resolveRuleFor = function (item, promoId) {
  if (!item) return null;
  if (promoId === 'auto') return item.best;
  if (!promoId || promoId === 'none') return null;
  const p = Promo.list().find(x => x.id === promoId);
  if (!p) return null;
  const m = p.scope === 'ho' ? Promo.matchHOItem(p, item) : null;
  return { promo: p, kind: (m && m.kind) || p.kind, val: (m && m.val != null) ? m.val : p.val, norm: (m && m.norm) || 0, label: (m && m.label) || p.label || '' };
};

Promo.caption = function (st) {
  if (!st) return '';
  if (st.mode === 'grid4') {
    const lines = [`🔥 *${(st.tagline || 'REKOMENDASI PILIHAN HARI INI').toUpperCase()} — ${App.storeName()}* 🔥`, ''];
    st.gridItems.slice(0, 4).forEach((it, i) => {
      const calc = Promo.calcPrice(it.price, Promo.resolveRuleFor(it, st.promoId));
      const pr = calc.save > 0 ? `~${rp(calc.norm)}~ → *${rp(calc.final)}*` : (calc.norm ? `*${rp(calc.norm)}*` : 'Tanya WA');
      lines.push(`${i + 1}. *${it.model}*${it.color ? ` (${it.color})` : ''}`);
      lines.push(`   ${pr}${it.sizes.length ? ` · Size: ${it.sizes.join(', ')}` : ''}`);
    });
    lines.push('', `📍 ${App.cfg.storeFull || App.cfg.store}`);
    lines.push(App.cfg.wa ? `📲 Order / tanya stok WA: ${App.cfg.wa}` : '📲 Balas story ini untuk pesan atau cek stok ya!');
    return lines.join('\n');
  }
  if (!st.item) return '';
  const item = st.item, calc = Promo.calcPrice(intIn(st.price), st.rule);
  const lines = [];
  if (st.rule && calc.badge) lines.push(`🔥 *${calc.badge} — ${st.rule.promo.name}* 🔥`);
  else lines.push(`✨ *${(st.tagline || 'READY STOCK').toUpperCase()} DI ${App.storeName()}* ✨`);
  lines.push('', `*${item.model}*${item.color ? ` (${item.color})` : ''}`);
  if (st.showSize && item.sizes.length) lines.push(`📏 Ukuran tersedia: *${item.sizes.join(', ')}*`);
  if (calc.save > 0) {
    lines.push(`💰 Harga Normal: ~${rp(calc.norm)}~`, `✅ *Harga Promo: ${rp(calc.final)}* (Hemat ${rp(calc.save)}!)`);
  } else if (calc.norm > 0) lines.push(`💰 Harga: *${rp(calc.norm)}*`);
  if (st.rule && st.rule.promo.to) lines.push(`📅 Berlaku s/d ${fd(st.rule.promo.to)}`);
  lines.push('', `📍 ${App.cfg.storeFull || App.cfg.store}`);
  lines.push(App.cfg.wa ? `📲 Order / tanya stok WA: ${App.cfg.wa}` : '📲 Balas story ini untuk pesan atau cek stok ya!');
  return lines.join('\n');
};

/* ---------- State & View ---------- */
function promoVs() {
  return App.vs.promo = App.vs.promo || {
    tab: 'studio', mode: 'single', pickFilter: 'photo', q: '',
    key: '', gridKeys: [], promoId: 'auto', price: '',
    theme: 'emerald', format: '9:16', tagline: '',
    showSize: true, showStock: false, cta: '', customImg: '',
    hoId: '', hoQ: ''
  };
}

function resolveStudioState(cat) {
  const vs = promoVs();
  let item = cat.find(x => x.key === vs.key) || cat.find(x => x.hasImg && x.best) || cat.find(x => x.hasImg && x.price) || cat[0] || null;
  if (item && vs.key !== item.key) {
    vs.key = item.key;
    vs.price = item.price ? String(item.price) : '';
    vs.promoId = 'auto';
    vs.customImg = '';
  }
  const byK = new Map(cat.map(x => [x.key, x]));
  let gridItems = (vs.gridKeys || []).map(k => byK.get(k)).filter(Boolean);
  if (!gridItems.length && cat.length) {
    gridItems = cat.filter(x => x.hasImg).sort((a, b) => (b.sold - a.sold) || (b.tot - a.tot)).slice(0, 4);
    if (!gridItems.length) gridItems = cat.slice(0, 4);
    vs.gridKeys = gridItems.map(x => x.key);
  }
  const rule = Promo.resolveRuleFor(item, vs.promoId);
  return {
    mode: vs.mode, item, gridItems, rule, promoId: vs.promoId,
    price: vs.price, theme: vs.theme, format: vs.mode === 'grid4' ? '9:16' : vs.format,
    tagline: vs.tagline, showSize: vs.showSize, showStock: vs.showStock, cta: vs.cta, customImg: vs.customImg
  };
}

Promo._drawSeq = 0;
function redrawStudio() {
  const cv = $('#promoCanvas');
  if (!cv) return;
  const cat = Promo.catalog();
  const st = resolveStudioState(cat);
  Promo._lastSt = st;
  const seq = ++Promo._drawSeq;
  if (st.mode === 'grid4' && st.gridItems.length) Promo.drawGrid4(cv, st, seq);
  else if (st.item) Promo.drawSingle(cv, st, seq);
}
function promoPriceResHtml(calc, st) {
  if (!calc) return '';
  return `<div><div class="mut sm-t">Hasil di poster</div><div class="b">${calc.save > 0 ? `<s class="mut">${rp(calc.norm)}</s> → <span style="color:var(--acc)">${rp(calc.final)}</span>` : (calc.norm ? rp(calc.norm) : 'Harga belum diisi')}</div></div>
    ${calc.save > 0 ? `<span class="chip ok">Hemat ${rp(calc.save)} (${calc.pct}%)</span>` : (st.rule ? `<span class="chip acc">${esc(calc.badge)}</span>` : '<span class="chip">Non-promo</span>')}`;
}

const KIND_LBL = { pct: 'Diskon %', amt: 'Potongan Rp', fixed: 'Harga Spesial', bogo: 'Label / Mekanisme Khusus' };
const SCOPE_LBL = { all: 'Semua produk', cat: 'Kategori tertentu', ho: 'Item tertentu (Excel HO)' };

App.views.promo = {
  title: 'Promo & Story WA',
  render() {
    const vs = promoVs();
    const promos = Promo.list();
    const hoPromos = promos.filter(p => p.scope === 'ho');
    const tabs = tabsHtml([
      ['studio', 'Studio Poster WA'],
      ['list', `Promo Berjalan (${Promo.activeList().length})`],
      ['ho', `Cocokkan Promo HO (${hoPromos.length})`]
    ], vs.tab, 'prTab');

    let body = '';
    if (vs.tab === 'studio') {
      const cat = Promo.catalog();
      if (!cat.length) {
        body = empty('Belum ada data stok toko', 'Unggah file inventory by bin dulu agar Anda bisa memilih produk yang tersedia di toko untuk dibuatkan poster Story WA.', `<button class="btn" data-act="pick">${ic('upload')} Unggah inventory</button>`);
      } else {
        const st = resolveStudioState(cat);
        const q = vs.q.trim().toLowerCase();
        let list = cat.slice();
        if (vs.pickFilter === 'photo') list = list.filter(x => x.hasImg);
        else if (vs.pickFilter === 'ho') list = list.filter(x => x.best && x.best.promo.scope === 'ho');
        else if (vs.pickFilter === 'best') list = list.filter(x => x.sold > 0).sort((a, b) => b.sold - a.sold);
        else if (vs.pickFilter === 'stock') list.sort((a, b) => b.tot - a.tot);
        if (q) list = list.filter(x => (x.model + ' ' + x.color + ' ' + x.sku + ' ' + x.cat).toLowerCase().includes(q));
        if (vs.pickFilter === 'photo' || vs.pickFilter === 'all') list.sort((a, b) => (b.sold - a.sold) || (b.tot - a.tot));
        list = list.slice(0, 45);
        const calc = st.item ? Promo.calcPrice(intIn(vs.price), st.rule) : null;
        const withPrice = cat.filter(x => x.price > 0).length;

        const filterChips = [
          ['photo', `Ada Foto (${cat.filter(x => x.hasImg).length})`],
          ['best', 'Terlaris'],
          ['stock', 'Stok Banyak'],
          ...(hoPromos.length ? [['ho', 'Promo HO']] : []),
          ['all', `Semua (${cat.length})`]
        ];

        body = `<div class="promo-grid">
          <div class="stack">
            <div class="card">
              <div class="row sp" style="margin-bottom:10px">
                <h3 style="margin:0">1. Pilih produk ready di toko <small>${fmt(withPrice)}/${fmt(cat.length)} punya harga</small></h3>
                <div class="tabs" style="padding:3px">
                  <button class="tab ${vs.mode === 'single' ? 'on' : ''}" data-act="prMode" data-v="single">1 Produk</button>
                  <button class="tab ${vs.mode === 'grid4' ? 'on' : ''}" data-act="prMode" data-v="grid4">Katalog 4 Produk</button>
                </div>
              </div>
              <div class="row" style="margin-bottom:8px">
                <input id="prQ" class="in grow" placeholder="Cari nama produk, warna, kategori, atau SKU…" value="${esc(vs.q)}" data-inp="prQ">
              </div>
              <div class="row" style="margin-bottom:10px;gap:6px">
                ${filterChips.map(([k, l]) => `<button type="button" class="btn sm ${vs.pickFilter === k ? '' : 'sec'}" data-act="prFilter" data-v="${k}">${l}</button>`).join('')}
              </div>
              ${vs.mode === 'grid4' ? `<div class="row sp" style="margin-bottom:8px;padding:8px 10px;background:var(--soft);border-radius:10px">
                <span class="sm-t"><b>${st.gridItems.length}/4</b> produk dipilih untuk kolase Story WA</span>
                <div class="row" style="gap:6px">
                  <button class="btn sec sm" data-act="prAuto4" data-v="best">Isi 4 Terlaris</button>
                  <button class="btn sec sm" data-act="prAuto4" data-v="stock">Isi 4 Stok Banyak</button>
                </div>
              </div>` : ''}
              <div class="pr-list" id="prList">
                ${promoListItemsHtml(list, st, vs)}
              </div>
            </div>

            ${st.item ? `<div class="card">
              <h3>2. Promo &amp; harga</h3>
              <div class="fgrid">
                <div>
                  <label class="f" for="prPromoSel">Promo yang dipakai</label>
                  <select id="prPromoSel" class="in" data-chg="prPromoSel">
                    <option value="auto" ${vs.promoId === 'auto' ? 'selected' : ''}>Otomatis (${st.item.best ? esc(st.item.best.promo.name) : 'Sesuai promo aktif'})</option>
                    <option value="none" ${vs.promoId === 'none' ? 'selected' : ''}>Tanpa Promo (Harga Normal)</option>
                    ${promos.map(p => `<option value="${p.id}" ${vs.promoId === p.id ? 'selected' : ''}>${esc(p.name)}${p.active === false ? ' (nonaktif)' : ''}</option>`).join('')}
                  </select>
                </div>
                ${vs.mode === 'single' ? `<div>
                  <label class="f" for="prPrice">Harga normal (Rp · tersimpan otomatis)</label>
                  <input id="prPrice" class="in" inputmode="numeric" placeholder="mis. 299000" value="${esc(vs.price)}" data-inp="prPrice">
                </div>` : `<div>
                  <label class="f" for="prTag">Judul katalog (atas poster)</label>
                  <input id="prTag" class="in" placeholder="REKOMENDASI PILIHAN HARI INI" value="${esc(vs.tagline)}" data-inp="prTag">
                </div>`}
              </div>
              ${vs.mode === 'single' ? `<div id="prPriceRes" class="row sp" style="margin-top:10px;padding:10px 12px;background:var(--soft);border-radius:12px">
                ${promoPriceResHtml(calc, st)}
              </div>` : ''}
              <div class="row" style="margin-top:10px">
                <button class="btn sec sm" data-act="prAddModal">${ic('plus')} Tambah promo berjalan</button>
                <button class="btn sec sm" data-act="prHOModal">${ic('upload')} Unggah Excel Promo HO</button>
              </div>
            </div>

            <div class="card">
              <h3>3. Desain poster</h3>
              <div class="fgrid">
                ${vs.mode === 'single' ? `<div>
                  <label class="f" for="prFmt">Ukuran</label>
                  <select id="prFmt" class="in" data-chg="prFmt">
                    <option value="9:16" ${vs.format === '9:16' ? 'selected' : ''}>Story WA (9:16 · 1080×1920)</option>
                    <option value="1:1" ${vs.format === '1:1' ? 'selected' : ''}>Feed / Katalog (1:1 · 1080×1080)</option>
                  </select>
                </div>` : ''}
                <div>
                  <label class="f" for="prTheme">Tema warna</label>
                  <select id="prTheme" class="in" data-chg="prTheme">
                    ${Object.entries(THEMES).map(([k, t]) => `<option value="${k}" ${vs.theme === k ? 'selected' : ''}>${t.name}</option>`).join('')}
                  </select>
                </div>
                ${vs.mode === 'single' ? `<div>
                  <label class="f" for="prTag">Subjudul / Tagline (opsional)</label>
                  <input id="prTag" class="in" placeholder="mis. BEST SELLER / STOK TERBATAS" value="${esc(vs.tagline)}" data-inp="prTag">
                </div>` : ''}
              </div>
              <div class="row" style="margin-top:10px">
                <label class="row sm-t" style="gap:6px"><input type="checkbox" class="chk" ${vs.showSize ? 'checked' : ''} data-chg="prSize"> Tampilkan ukuran ready</label>
                ${vs.mode === 'single' ? `<label class="row sm-t" style="gap:6px"><input type="checkbox" class="chk" ${vs.showStock ? 'checked' : ''} data-chg="prStock"> Tampilkan jumlah stok</label>` : ''}
              </div>
              <label class="f" for="prCta">Teks footer / kontak WA (opsional)</label>
              <input id="prCta" class="in" placeholder="Tersedia di ${esc(App.cfg.storeFull || App.cfg.store)} · WA ..." value="${esc(vs.cta)}" data-inp="prCta">
              ${vs.mode === 'single' ? `<div class="row" style="margin-top:10px">
                <button class="btn sec sm" data-act="prPhotoPick">${ic('img')} ${vs.customImg ? 'Ganti foto manual' : 'Pakai foto sendiri (opsional)'}</button>
                ${vs.customImg ? '<button class="btn ghost sm" data-act="prPhotoClr">Kembali ke foto master</button>' : ''}
                <input type="file" id="prPhotoFile" accept="image/*" hidden>
              </div>` : ''}
            </div>` : ''}
          </div>

          <div class="stack">
            <div class="card" style="position:sticky;top:74px">
              <div class="row sp" style="margin-bottom:10px"><h3 style="margin:0">Preview ${vs.mode === 'grid4' ? 'Katalog 4 Produk' : 'Story WA'}</h3><span class="chip">${st.format === '1:1' ? '1080×1080' : '1080×1920'}</span></div>
              <div class="pr-stage"><canvas id="promoCanvas"></canvas></div>
              <div class="row" style="margin-top:12px;gap:8px">
                <button class="btn sm grow" data-act="prDown">${ic('down')} Unduh PNG</button>
                <button class="btn sec sm" data-act="prCopyCap">${ic('copy')} Caption</button>
                <button class="btn acc sm" data-act="prShare">${ic('send')} Bagikan</button>
              </div>
            </div>
          </div>
        </div>`;
        setTimeout(redrawStudio, 0);
      }
    } else if (vs.tab === 'list') {
      const cat = Promo.catalog();
      body = `<div class="card">
        <div class="row sp"><h3 style="margin:0">Daftar promo yang sedang berjalan</h3>
          <div class="row">
            <button class="btn sm" data-act="prAddModal">${ic('plus')} Tambah promo toko</button>
            <button class="btn acc sm" data-act="prHOModal">${ic('upload')} Unggah Excel Promo HO</button>
          </div>
        </div>
        ${promos.length ? `<div class="tbl-w" style="margin-top:12px"><table><thead><tr><th>Status</th><th>Nama promo</th><th>Mekanisme</th><th>Cakupan</th><th>Periode</th><th></th></tr></thead><tbody>
          ${promos.map(p => {
            const mech = p.kind === 'pct' ? `Diskon ${p.val}%` : p.kind === 'amt' ? `Potongan ${rp(p.val)}` : p.kind === 'fixed' ? `Harga spesial ${rp(p.val)}` : (p.label || 'Label khusus');
            const hoCnt = p.scope === 'ho' ? Object.keys(p.skus || {}).length : 0;
            const readyCnt = p.scope === 'ho' ? cat.filter(x => Promo.matchHOItem(p, x)).length : 0;
            return `<tr>
              <td><input type="checkbox" class="chk" ${p.active !== false ? 'checked' : ''} data-chg="prToggle" data-id="${p.id}" aria-label="Aktifkan promo"></td>
              <td><b>${esc(p.name)}</b>${p.label ? `<div class="mut sm-t">${esc(p.label)}</div>` : ''}</td>
              <td><span class="chip acc">${esc(p.scope === 'ho' && !p.val ? 'Sesuai Excel HO' : mech)}</span></td>
              <td class="sm-t">${SCOPE_LBL[p.scope] || p.scope}${p.scope === 'cat' && p.cats ? `<div class="mut">${esc(p.cats)}</div>` : ''}${p.scope === 'ho' ? `<div class="mut">${fmt(hoCnt)} kode · <b style="color:var(--ok)">${fmt(readyCnt)} ready di toko</b></div>` : ''}</td>
              <td class="sm-t nowrap">${p.from ? fd(p.from) : '-'} s/d ${p.to ? fd(p.to) : '-'}${Promo.isExpired(p) ? ' <span class="chip bad">Berakhir</span>' : ''}</td>
              <td class="r nowrap">
                ${p.scope === 'ho' ? `<button class="btn sec sm" data-act="prOpenHO" data-id="${p.id}">Lihat ready</button> ` : ''}
                <button class="btn ghost sm" data-act="prDel" data-id="${p.id}" aria-label="Hapus">${ic('trash')}</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody></table></div>` : `<div class="empty">Belum ada promo tersimpan.<div class="sm-t mut" style="margin-top:6px">Tambahkan promo toko (mis. Payday 20%, Promo Tas, dll.) atau unggah file Excel promo item tertentu dari HO.</div></div>`}
      </div>`;
    } else {
      if (!hoPromos.length) {
        body = empty('Belum ada file Promo HO', 'Unggah file Excel daftar item promo dari HO untuk mencocokkan otomatis dengan stok yang ready di toko Anda.', `<button class="btn" data-act="prHOModal">${ic('upload')} Unggah Excel Promo HO</button>`);
      } else {
        const cur = hoPromos.find(p => p.id === vs.hoId) || hoPromos[0];
        vs.hoId = cur.id;
        const cat = Promo.catalog();
        const readyItems = [];
        for (const x of cat) {
          const m = Promo.matchHOItem(cur, x);
          if (!m) continue;
          const rule = { promo: cur, kind: m.kind || cur.kind || 'pct', val: m.val != null ? m.val : (cur.val || 0), norm: m.norm || 0, label: m.label || cur.label || '' };
          const calc = Promo.calcPrice(x.price || m.norm || 0, rule);
          readyItems.push({ x, rule, calc });
        }
        const totalHO = Object.keys(cur.skus || {}).length;
        const totalPcs = sum(readyItems, r => r.x.tot);
        const q = vs.hoQ.trim().toLowerCase();
        let rows = readyItems;
        if (q) rows = rows.filter(r => (r.x.model + ' ' + r.x.color + ' ' + r.x.sku + ' ' + r.x.cat).toLowerCase().includes(q));
        rows.sort((a, b) => b.x.tot - a.x.tot);

        body = `<div class="row sp">
          <div class="row">
            <select class="in sm" style="width:auto" data-chg="prHOSel">${hoPromos.map(p => `<option value="${p.id}" ${p.id === cur.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
            <button class="btn sec sm" data-act="prHOModal">${ic('upload')} Unggah Excel HO baru</button>
          </div>
          <div class="row">
            ${rows.length >= 2 ? `<button class="btn sm" data-act="prHOGrid" data-id="${cur.id}">${ic('grid')} Buat Katalog 4 Produk</button>` : ''}
            <button class="btn sec sm" data-act="prHOExcel" ${rows.length ? '' : 'disabled'}>${ic('down')} Unduh Excel Ready</button>
          </div>
        </div>
        <div class="grid g3">
          <div class="card kpi"><div class="l">Item di Excel HO</div><div class="v">${fmt(totalHO)}</div><div class="s">${esc(cur.file || cur.name)}</div></div>
          <div class="card kpi hero"><div class="l">Ready stock di toko</div><div class="v">${fmt(readyItems.length)}</div><div class="s">artikel warna tersedia · ${fmt(totalPcs)} pcs</div></div>
          <div class="card kpi"><div class="l">Periode promo</div><div class="v" style="font-size:20px">${cur.to ? fd(cur.to) : '-'}</div><div class="s">${cur.from ? 'Mulai ' + fd(cur.from) : 'Aktif'}</div></div>
        </div>
        <div class="card">
          <div class="row sp" style="margin-bottom:12px"><h3 style="margin:0">Artikel Promo HO yang Ready di Toko <small id="prHoCnt">${fmt(rows.length)} item</small></h3>
            <input id="prHoQ" class="in" style="max-width:280px" placeholder="Cari produk / SKU…" value="${esc(vs.hoQ)}" data-inp="prHoQ">
          </div>
          <div id="prHoList">${promoHoTableHtml(rows, cur, cat.length)}</div>
        </div>`;
      }
    }
    return `<div class="stack">${tabs}${body}</div>`;
  }
};

/* ---------- Aksi ---------- */
function promoFilterList(cat, vs) {
  const q = vs.q.trim().toLowerCase();
  let list = cat.slice();
  if (vs.pickFilter === 'photo') list = list.filter(x => x.hasImg);
  else if (vs.pickFilter === 'ho') list = list.filter(x => x.best && x.best.promo.scope === 'ho');
  else if (vs.pickFilter === 'best') list = list.filter(x => x.sold > 0).sort((a, b) => b.sold - a.sold);
  else if (vs.pickFilter === 'stock') list.sort((a, b) => b.tot - a.tot);
  if (q) list = list.filter(x => (x.model + ' ' + x.color + ' ' + x.sku + ' ' + x.cat).toLowerCase().includes(q));
  if (vs.pickFilter === 'photo' || vs.pickFilter === 'all') list.sort((a, b) => (b.sold - a.sold) || (b.tot - a.tot));
  return list.slice(0, 45);
}
function promoHoTableHtml(rows, cur, catLen) {
  return rows.length ? `<div class="tbl-w"><table><thead><tr><th>Produk</th><th>Ukuran ready</th><th class="r">Stok</th><th class="r">Normal</th><th class="r">Promo</th><th></th></tr></thead><tbody>
    ${rows.slice(0, 100).map(r => `<tr>
      <td><div class="pcell">${prodThumb(r.x.sku, r.x.model, r.x.gen, false, r.x.color)}<div><b>${esc(r.x.model)}</b><div class="mut sm-t">${esc(r.x.color || '-')} · ${esc(r.x.sku)}</div></div></div></td>
      <td class="sm-t">${r.x.sizes.length ? esc(r.x.sizes.join(', ')) : '-'}</td>
      <td class="r b">${r.x.tot}<div class="mut sm-t">SA ${r.x.sa} / WH ${r.x.wh}</div></td>
      <td class="r">${r.calc.norm ? rp(r.calc.norm) : '-'}</td>
      <td class="r b">${r.calc.save > 0 ? `<span style="color:var(--acc)">${rp(r.calc.final)}</span>` : (r.calc.norm ? rp(r.calc.norm) : '-')}<div class="sm-t"><span class="chip acc">${esc(r.calc.badge || 'PROMO')}</span></div></td>
      <td class="r"><button class="btn sm" data-act="prMakePoster" data-k="${esc(r.x.key)}" data-pid="${cur.id}">Buat Poster</button></td>
    </tr>`).join('')}
  </tbody></table></div>` : `<div class="empty">${catLen ? 'Tidak ada artikel dari Excel Promo HO ini yang cocok dengan stok toko saat ini.' : 'Unggah data inventory by bin dulu untuk mencocokkan stok toko.'}</div>`;
}
function promoListItemsHtml(list, st, vs) {
  return list.length ? list.map(x => {
    const sel = vs.mode === 'grid4' ? st.gridItems.some(g => g.key === x.key) : (st.item && st.item.key === x.key);
    const b = x.best ? Promo.calcPrice(x.price, x.best) : null;
    return `<button type="button" class="pr-item ${sel ? 'on' : ''}" data-act="prPick" data-k="${esc(x.key)}">
      ${prodThumb(x.sku, x.model, x.gen, false, x.color, true)}
      <div class="grow" style="text-align:left;min-width:0">
        <div class="b" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.model)}</div>
        <div class="mut sm-t">${esc(x.color || '-')} · Stok ${x.tot}${x.sold ? ' · Laku ' + x.sold : ''}${x.sizes.length ? ' · ' + esc(x.sizes.slice(0, 5).join(',')) : ''}</div>
      </div>
      <div class="r nowrap">
        <div class="b sm-t">${x.price ? rp(b && b.save > 0 ? b.final : x.price) : '<span class="mut">Isi harga</span>'}</div>
        ${b && b.badge ? `<span class="chip acc" style="font-size:11px">${esc(b.badge)}</span>` : (sel && vs.mode === 'grid4' ? '<span class="chip ok" style="font-size:11px">Dipilih</span>' : '')}
      </div>
    </button>`;
  }).join('') : '<div class="empty" style="padding:20px">Tidak ada produk yang cocok. Coba pilih filter "Semua".</div>';
}
App.acts.prTab = el => { promoVs().tab = el.dataset.v; App.render(); };
App.acts.prMode = el => { promoVs().mode = el.dataset.v; App.render(); };
App.acts.prFilter = el => { promoVs().pickFilter = el.dataset.v; App.render(); };
App.acts.prQ = el => {
  const vs = promoVs(); vs.q = el.value;
  const wrap = $('#prList');
  if (wrap) {
    const cat = Promo.catalog(), st = resolveStudioState(cat);
    wrap.innerHTML = promoListItemsHtml(promoFilterList(cat, vs), st, vs);
  } else App.render();
};
App.acts.prPick = el => {
  const vs = promoVs(), cat = Promo.catalog(), it = cat.find(x => x.key === el.dataset.k);
  if (!it) return;
  if (vs.mode === 'grid4') {
    vs.gridKeys = vs.gridKeys || [];
    const idx = vs.gridKeys.indexOf(it.key);
    if (idx >= 0) { if (vs.gridKeys.length > 1) vs.gridKeys.splice(idx, 1); }
    else { if (vs.gridKeys.length >= 4) vs.gridKeys.shift(); vs.gridKeys.push(it.key); }
  } else {
    vs.key = it.key;
    vs.price = it.price ? String(it.price) : '';
    vs.promoId = 'auto';
    vs.customImg = '';
  }
  App.render();
};
App.acts.prAuto4 = el => {
  const vs = promoVs(), cat = Promo.catalog();
  let src = cat.filter(x => x.hasImg);
  if (src.length < 4) src = cat.slice();
  if (el.dataset.v === 'best') src.sort((a, b) => (b.sold - a.sold) || (b.tot - a.tot));
  else src.sort((a, b) => b.tot - a.tot);
  vs.gridKeys = src.slice(0, 4).map(x => x.key);
  vs.tagline = el.dataset.v === 'best' ? 'TOP 4 BEST SELLER READY' : 'REKOMENDASI PILIHAN HARI INI';
  App.render();
};
App.acts.prHOGrid = el => {
  const vs = promoVs(), cur = Promo.list().find(p => p.id === el.dataset.id), cat = Promo.catalog();
  if (!cur) return;
  const matched = cat.filter(x => Promo.matchHOItem(cur, x)).sort((a, b) => (b.hasImg - a.hasImg) || (b.tot - a.tot));
  vs.mode = 'grid4';
  vs.gridKeys = matched.slice(0, 4).map(x => x.key);
  vs.promoId = cur.id;
  vs.tagline = cur.name.toUpperCase();
  vs.tab = 'studio';
  App.render();
};
App.acts.prPromoSel = el => { promoVs().promoId = el.value; App.render(); };
App.acts.prPrice = el => {
  const vs = promoVs(); vs.price = el.value;
  const v = intIn(el.value);
  if (v > 0 && Promo._lastSt && Promo._lastSt.item) {
    App.data.prices = App.data.prices || {};
    for (const s of Promo._lastSt.item.skus) App.data.prices[s.sku] = v;
    App.save('prices');
  }
  redrawStudio();
  const prBox = $('#prPriceRes');
  if (prBox && Promo._lastSt && Promo._lastSt.item) {
    prBox.innerHTML = promoPriceResHtml(Promo.calcPrice(v, Promo._lastSt.rule), Promo._lastSt);
  }
};
App.acts.prFmt = el => { promoVs().format = el.value; App.render(); };
App.acts.prTheme = el => { promoVs().theme = el.value; redrawStudio(); };
App.acts.prTag = el => { promoVs().tagline = el.value; redrawStudio(); };
App.acts.prSize = el => { promoVs().showSize = el.checked; redrawStudio(); };
App.acts.prStock = el => { promoVs().showStock = el.checked; redrawStudio(); };
App.acts.prCta = el => { promoVs().cta = el.value; redrawStudio(); };
App.acts.prPhotoPick = () => { const f = $('#prPhotoFile'); if (f) f.click(); };
App.acts.prPhotoClr = () => { promoVs().customImg = ''; App.render(); };

document.addEventListener('change', e => {
  if (e.target && e.target.id === 'prPhotoFile' && e.target.files[0]) {
    const r = new FileReader();
    r.onload = () => { promoVs().customImg = r.result; App.render(); };
    r.readAsDataURL(e.target.files[0]);
    e.target.value = '';
  }
});

App.acts.prDown = () => {
  const cv = $('#promoCanvas'), st = Promo._lastSt;
  if (!cv || !st) return;
  if (st._tainted) {
    toast('Foto dari server luar membatasi unduh otomatis. Pakai tombol "Pakai foto sendiri" untuk unduh PNG.');
    return;
  }
  const slug = st.mode === 'grid4' ? 'Katalog-4-Produk' : String((st.item && (st.item.model || st.item.sku)) || 'Produk').replace(/[^a-z0-9]+/gi, '-').slice(0, 32);
  cv.toBlob(blob => {
    if (!blob) return toast('Gagal membuat gambar PNG.');
    download(blob, `Story-EIGER_${slug}.png`);
    toast('Poster PNG diunduh (siap unggah ke Story WA)');
  }, 'image/png');
};
App.acts.prCopyCap = () => { if (Promo._lastSt) copyText(Promo.caption(Promo._lastSt)); };
App.acts.prShare = async () => {
  const cv = $('#promoCanvas'), st = Promo._lastSt;
  if (!cv || !st) return;
  const cap = Promo.caption(st);
  if (st._tainted) return copyText(cap);
  try {
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const file = new File([blob], 'Story-EIGER.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text: cap, title: (st.item && st.item.model) || 'Promo EIGER' });
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  copyText(cap);
  App.acts.prDown();
};

App.acts.prAddModal = () => {
  const today = ymd(new Date()), next = addDays(today, 14);
  openModal(modalHead('Tambah promo berjalan') + `
    <label class="f" for="pmName">Nama promo</label>
    <input id="pmName" class="in" placeholder="mis. Payday Sale 20% / Promo Akhir Tahun">
    <div class="fgrid">
      <div><label class="f" for="pmKind">Jenis promo</label>
        <select id="pmKind" class="in">${Object.entries(KIND_LBL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      </div>
      <div><label class="f" for="pmVal">Nilai diskon (% atau Rp)</label>
        <input id="pmVal" class="in" inputmode="numeric" placeholder="mis. 20 atau 50000" value="20">
      </div>
    </div>
    <label class="f" for="pmLabel">Label badge khusus (opsional)</label>
    <input id="pmLabel" class="in" placeholder="mis. BELI 2 GRATIS 1 / EXTRA DISC">
    <div class="fgrid">
      <div><label class="f" for="pmScope">Berlaku untuk</label>
        <select id="pmScope" class="in"><option value="all">Semua produk</option><option value="cat">Kategori tertentu</option></select>
      </div>
      <div><label class="f" for="pmCats">Kata kunci kategori (jika tertentu)</label>
        <input id="pmCats" class="in" placeholder="mis. BACKPACK, JACKET, TEES">
      </div>
    </div>
    <div class="fgrid">
      <div><label class="f" for="pmFrom">Mulai</label><input id="pmFrom" type="date" class="in" value="${today}"></div>
      <div><label class="f" for="pmTo">Berakhir</label><input id="pmTo" type="date" class="in" value="${next}"></div>
    </div>
    <div class="row" style="margin-top:16px"><button class="btn" data-act="prAddSave">Simpan promo</button></div>`);
};
const parsePromoVal = (kind, raw) => (kind === 'amt' || kind === 'fixed') ? intIn(raw) : (parseFloat(String(raw || '').replace(',', '.')) || 0);
App.acts.prAddSave = () => {
  const name = $('#pmName').value.trim();
  if (!name) return toast('Nama promo wajib diisi');
  const kind = $('#pmKind').value;
  const p = {
    id: uid(), name, kind, val: parsePromoVal(kind, $('#pmVal').value),
    label: $('#pmLabel').value.trim(), scope: $('#pmScope').value, cats: $('#pmCats').value.trim(),
    skus: {}, from: $('#pmFrom').value, to: $('#pmTo').value, active: true
  };
  App.data.promos = App.data.promos || { list: [] };
  App.data.promos.list.unshift(p);
  App.save('promos');
  closeModal(); App.render(); toast('Promo ditambahkan');
};

App.acts.prHOModal = () => {
  const today = ymd(new Date()), next = addDays(today, 14);
  openModal(modalHead('Unggah Excel Promo HO') + `
    <p class="mut sm-t" style="margin-bottom:10px">Unggah daftar artikel promo dari HO (.xlsx / .xls / .csv). Aplikasi otomatis membaca kolom <b>SKU / Article / Generic</b>, <b>Diskon %</b>, <b>Harga Promo</b>, atau <b>Potongan Rp</b> dan mencocokkannya dengan stok toko Anda.</p>
    <label class="f" for="hoFile">File Excel Promo HO</label>
    <input id="hoFile" type="file" accept=".xlsx,.xls,.csv" class="in">
    <label class="f" for="hoName">Nama promo (opsional, otomatis dari file jika kosong)</label>
    <input id="hoName" class="in" placeholder="mis. Promo HO End of Season">
    <div class="fgrid">
      <div><label class="f" for="hoKind">Diskon bawaan (jika file HO tidak ada kolom diskon)</label>
        <select id="hoKind" class="in"><option value="pct">Diskon %</option><option value="amt">Potongan Rp</option><option value="fixed">Harga Spesial Rp</option><option value="bogo">Label Promo</option></select>
      </div>
      <div><label class="f" for="hoVal">Nilai bawaan</label>
        <input id="hoVal" class="in" inputmode="numeric" placeholder="mis. 20" value="0">
      </div>
    </div>
    <div class="fgrid">
      <div><label class="f" for="hoFrom">Mulai</label><input id="hoFrom" type="date" class="in" value="${today}"></div>
      <div><label class="f" for="hoTo">Berakhir</label><input id="hoTo" type="date" class="in" value="${next}"></div>
    </div>
    <div class="row" style="margin-top:16px"><button class="btn" data-act="prHOSave">${ic('upload')} Proses &amp; cocokkan stok</button></div>`);
};
App.acts.prHOSave = async () => {
  const f = $('#hoFile') && $('#hoFile').files[0];
  if (!f) return toast('Pilih file Excel Promo HO terlebih dahulu');
  try {
    toast('Membaca file Promo HO...');
    const rows = await P.readRows(f);
    const hoKind = $('#hoKind').value;
    const res = P.promoHO(rows, f.name, {
      name: $('#hoName').value.trim(), kind: hoKind, val: parsePromoVal(hoKind, $('#hoVal').value),
      from: $('#hoFrom').value, to: $('#hoTo').value
    });
    const vs = promoVs();
    vs.tab = 'ho'; vs.hoId = res.promo.id;
    closeModal(); App.render(); toast('Berhasil: ' + res.info);
  } catch (e) { toast('Gagal: ' + e.message); console.error(e); }
};

App.acts.prToggle = el => { const p = Promo.list().find(x => x.id === el.dataset.id); if (p) { p.active = el.checked; App.save('promos'); App.render(); } };
App.acts.prDel = el => { if (!confirm('Hapus promo ini?')) return; App.data.promos.list = Promo.list().filter(x => x.id !== el.dataset.id); App.save('promos'); App.render(); toast('Promo dihapus'); };
App.acts.prOpenHO = el => { const vs = promoVs(); vs.tab = 'ho'; vs.hoId = el.dataset.id; App.render(); };
App.acts.prHOSel = el => { promoVs().hoId = el.value; App.render(); };
App.acts.prHoQ = el => {
  const vs = promoVs(); vs.hoQ = el.value;
  const wrap = $('#prHoList'), cnt = $('#prHoCnt');
  const cur = Promo.list().find(p => p.id === vs.hoId && p.scope === 'ho');
  if (wrap && cur) {
    const cat = Promo.catalog(), readyItems = [];
    for (const x of cat) {
      const m = Promo.matchHOItem(cur, x);
      if (!m) continue;
      const rule = { promo: cur, kind: m.kind || cur.kind || 'pct', val: m.val != null ? m.val : (cur.val || 0), norm: m.norm || 0, label: m.label || cur.label || '' };
      readyItems.push({ x, rule, calc: Promo.calcPrice(x.price || m.norm || 0, rule) });
    }
    const q = vs.hoQ.trim().toLowerCase();
    const rows = (q ? readyItems.filter(r => (r.x.model + ' ' + r.x.color + ' ' + r.x.sku + ' ' + r.x.cat).toLowerCase().includes(q)) : readyItems).sort((a, b) => b.x.tot - a.x.tot);
    wrap.innerHTML = promoHoTableHtml(rows, cur, cat.length);
    if (cnt) cnt.textContent = `${fmt(rows.length)} item`;
  } else App.render();
};
App.acts.prMakePoster = el => {
  const vs = promoVs(), cat = Promo.catalog(), it = cat.find(x => x.key === el.dataset.k);
  if (!it) return;
  vs.mode = 'single'; vs.key = it.key; vs.promoId = el.dataset.pid || 'auto';
  vs.price = it.price ? String(it.price) : ''; vs.customImg = ''; vs.tab = 'studio';
  if (location.hash === '#/promo') App.render(); else location.hash = '#/promo';
};
App.acts.prHOExcel = () => {
  const vs = promoVs(), cur = Promo.list().find(p => p.id === vs.hoId);
  if (!cur) return;
  const cat = Promo.catalog();
  const rows = [['SKU', 'Produk', 'Warna', 'Ukuran Ready', 'Stok SA', 'Stok WH', 'Total Stok', 'Harga Normal', 'Harga Promo', 'Hemat', 'Keterangan']];
  for (const x of cat) {
    const m = Promo.matchHOItem(cur, x);
    if (!m) continue;
    const rule = { promo: cur, kind: m.kind || cur.kind || 'pct', val: m.val != null ? m.val : (cur.val || 0), norm: m.norm || 0, label: m.label || cur.label || '' };
    const calc = Promo.calcPrice(x.price || m.norm || 0, rule);
    rows.push([x.sku, x.model, x.color, x.sizes.join(', '), x.sa, x.wh, x.tot, calc.norm, calc.final, calc.save, calc.badge]);
  }
  exportXlsx([{ name: 'Promo HO Ready', rows, widths: [15, 34, 10, 18, 9, 9, 10, 14, 14, 12, 18] }], `Promo-HO-Ready_${ymd(new Date())}.xlsx`);
};
