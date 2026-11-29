/* ===== FITUR TAMBAHAN: studio bingkai & kolase, slideshow, Google Photos, pasang aplikasi =====
   Memakai STICKERS (index.html) untuk hiasan tema. Foto studio hanya disimpan selama aplikasi terbuka. */
(() => {
'use strict';
const App = window.App;
const { el, toast } = App;
const $ = id => document.getElementById(id);

const THEME_NAMES = {
  klasik: '🎨 Klasik', modern: '🎨 Modern', gelap: '🎨 Gelap', alam: '🎨 Alam', sakura: '🌸 Sakura', laut: '🌊 Laut', royal: '👑 Royal',
  jdm: '🚗 Mobil JDM', hewan: '🐰 Binatang', dino: '🦖 Dinosaurus', hero: '🦸 Super Hero', gta: '🌴 Tim GTA', stroberi: '🍓 Stroberi',
  rally: '🏁 Mobil Rally', proyek: '🚜 Konstruksi', barbie: '👗 Barbie'
};
const ORNAMENT = { klasik: '❦', modern: '●', gelap: '✦', alam: '🍃', sakura: '🌸', laut: '🐚', royal: '👑' };
const themeOptions = () => App.themes.map(t => `<option value="${t}">${THEME_NAMES[t] || t}</option>`).join('');

/* ---------- Kumpulan foto (dipakai studio & slideshow) ---------- */
const MAX_SIDE = 1800, MAX_POOL = 200;
let pool = [], nextId = 1;
function shrink(img) {
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const c = el('canvas');
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function addSource(src, caption = '') {
  if (pool.length >= MAX_POOL) return null;
  const img = await App.loadImage(src);
  if (!img) return null;
  const canvas = shrink(img);
  const item = { id: nextId++, canvas, url: canvas.toDataURL('image/jpeg', 0.9), caption, zoom: 1, x: 0.5, y: 0.4 };
  pool.push(item);
  return item;
}
async function addFiles(files) {
  const added = [];
  for (const file of [...files].filter(f => f.type.startsWith('image/'))) {
    const url = URL.createObjectURL(file);
    const item = await addSource(url);
    URL.revokeObjectURL(url);
    if (item) added.push(item);
  }
  if (added.length < files.length) toast('Sebagian file dilewati (bukan foto atau sudah terlalu banyak).');
  return added;
}
const treePeople = () => App.state.people.filter(p => p.photo);
async function addFromTree() {
  const added = [];
  for (const p of treePeople()) {
    const caption = [p.name, p.role].filter(Boolean).join(' – ');
    if (pool.some(i => i.tree === p.photo)) continue;
    const item = await addSource(p.photo, caption);
    if (item) { item.tree = p.photo; added.push(item); }
  }
  if (!treePeople().length) toast('Belum ada foto asli di pohon keluarga yang dibuka.');
  return added;
}

/* ---------- Menggambar ---------- */
function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
/* Gambar foto mengisi kotak (cover) dengan zoom & titik fokus */
function drawCover(g, item, x, y, w, h, radius) {
  const img = item.canvas;
  const scale = Math.max(w / img.width, h / img.height) * item.zoom;
  const sw = w / scale, sh = h / scale;
  const sx = Math.min(img.width - sw, Math.max(0, item.x * img.width - sw / 2));
  const sy = Math.min(img.height - sh, Math.max(0, item.y * img.height - sh / 2));
  item.x = (sx + sw / 2) / img.width; item.y = (sy + sh / 2) / img.height;
  g.save();
  rounded(g, x, y, w, h, radius);
  g.clip();
  g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  g.restore();
  return { scale };
}
function fitText(g, text, x, y, maxWidth, size, font, color, stroke) {
  if (!text) return;
  let s = size;
  do { g.font = `400 ${s}px ${font}`; s -= 2; } while (g.measureText(text).width > maxWidth && s > 16);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = Math.max(4, s * 0.16); g.strokeText(text, x, y, maxWidth); }
  g.fillStyle = color;
  g.fillText(text, x, y, maxWidth);
}
const assets = new Map();
function themeAssets(theme) {
  if (!assets.has(theme)) {
    assets.set(theme, (async () => {
      const vars = App.themeVars(theme), art = STICKERS[theme];
      const titleFont = (art && vars['title-font']) || vars.font;
      await Promise.allSettled([document.fonts.load(`400 40px ${titleFont}`, 'Keluarga'), document.fonts.load(`400 30px ${vars.font}`, 'Keluarga')]);
      const images = art ? await Promise.all([art.bg, art.left, art.right, art.strip].map(App.loadImage)) : [];
      return { vars, art: !!art, titleFont, tile: images[0], left: images[1], right: images[2], strip: images[3] };
    })());
  }
  return assets.get(theme);
}

/* Latar bingkai: warna tema, stiker, dan garis tepi */
function paintBackdrop(g, W, H, t) {
  const v = t.vars;
  const grad = g.createLinearGradient(0, 0, W, H);
  if (t.art) { grad.addColorStop(0, v.head1); grad.addColorStop(1, v.head2); }
  else { grad.addColorStop(0, v.bg); grad.addColorStop(1, v.panel); }
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const inset = Math.round(Math.min(W, H) * 0.028);
  rounded(g, inset, inset, W - inset * 2, H - inset * 2, inset * 1.2);
  g.fillStyle = v.bg; g.fill();
  if (t.tile) {
    g.save(); g.clip(); g.globalAlpha = 0.4;
    for (let y = 0; y < H; y += 600) for (let x = 0; x < W; x += 600) g.drawImage(t.tile, x, y, 600, 600);
    g.restore();
  }
  g.strokeStyle = v.accent; g.lineWidth = Math.max(4, inset * 0.28); g.stroke();
  if (!t.art) {   // tema umum: garis ganda + ornamen sudut
    const m = inset * 1.65;
    rounded(g, m, m, W - m * 2, H - m * 2, inset * 0.6);
    g.lineWidth = 2; g.stroke();
  }
  return inset;
}
function paintHeading(g, W, y, height, t, title) {
  const v = t.vars;
  if (!title) return;
  const side = height * 1.35;
  if (t.art) {
    if (t.left) g.drawImage(t.left, W * 0.045, y + height / 2 - side * 0.3, side, side * 0.6);
    if (t.right) g.drawImage(t.right, W * 0.955 - side, y + height / 2 - side * 0.3, side, side * 0.6);
    rounded(g, W * 0.045 + side + 10, y + height * 0.12, W * 0.91 - side * 2 - 20, height * 0.76, height * 0.3);
    g.fillStyle = v.head1; g.fill();
    fitText(g, title, W / 2, y + height / 2, W * 0.86 - side * 2, height * 0.5, t.titleFont, v['title-color'], v['title-stroke']);
  } else {
    fitText(g, title, W / 2, y + height / 2, W * 0.72, height * 0.52, t.titleFont, v.text);
    const mark = ORNAMENT[t.name] || '◆';
    [0.1, 0.9].forEach(k => fitText(g, mark, W * k, y + height / 2, W * 0.1, height * 0.34, t.vars.font, v.accent));
  }
}
function paintCaption(g, W, y, height, t, caption) {
  if (!caption) return;
  g.font = `400 ${height * 0.42}px ${t.vars.font}`;
  const w = Math.min(W * 0.86, g.measureText(caption).width + height * 1.2);
  rounded(g, (W - w) / 2, y + height * 0.12, w, height * 0.76, height * 0.38);
  g.fillStyle = t.vars.card; g.fill();
  g.strokeStyle = t.vars.accent; g.lineWidth = 3; g.stroke();
  fitText(g, caption, W / 2, y + height / 2, w - height * 0.6, height * 0.42, t.vars.font, t.vars.text);
}

/* ---------- Tata letak ---------- */
const LAYOUTS = {
  auto: 'Kisi otomatis', besar: '1 besar + kecil', strip: 'Strip photobooth', polaroid: 'Polaroid acak', kolom: 'Kolom sejajar'
};
function slotRects(layout, n, x, y, w, h, gap) {
  const grid = (count, gx, gy, gw, gh, cols) => {
    const rows = Math.ceil(count / cols), cellH = (gh - gap * (rows - 1)) / rows;
    return Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / cols), inRow = row === rows - 1 ? count - cols * (rows - 1) : cols;
      const cellW = (gw - gap * (inRow - 1)) / inRow;   // baris terakhir melebar mengisi ruang
      return { x: gx + (i - row * cols) * (cellW + gap), y: gy + row * (cellH + gap), w: cellW, h: cellH, tilt: 0 };
    });
  };
  const cols = Math.max(1, Math.round(Math.sqrt(n * w / h)));
  if (n === 1) return grid(1, x, y, w, h, 1);
  if (layout === 'kolom') return grid(n, x, y, w, h, w >= h ? n : 1);
  if (layout === 'strip') {
    const wide = w > h * 1.2;
    return grid(n, wide ? x : x + w * 0.16, y, wide ? w : w * 0.68, h, wide ? n : (n > 4 ? 2 : 1));
  }
  if (layout === 'besar') {
    if (h >= w) return [{ x, y, w, h: h * 0.62, tilt: 0 }, ...grid(n - 1, x, y + h * 0.62 + gap, w, h * 0.38 - gap, Math.min(n - 1, 4))];
    return [{ x, y, w: w * 0.64, h, tilt: 0 }, ...grid(n - 1, x + w * 0.64 + gap, y, w * 0.36 - gap, h, n > 4 ? 2 : 1)];
  }
  const cells = grid(n, x, y, w, h, Math.min(cols, n));
  if (layout === 'polaroid') cells.forEach((c, i) => { c.tilt = [-5, 4, -2.5, 5.5, -4, 2.5, 3.5, -5.5, 1.5][i % 9] * Math.PI / 180; });
  return cells;
}

/* ---------- Studio ---------- */
const SIZES = { persegi: [1500, 1500, 'Persegi 1:1'], potret: [1440, 1800, 'Potret 4:5'], lanskap: [1800, 1200, 'Lanskap 3:2'], story: [1080, 1920, 'Story 9:16'] };
const MODES = { satu: { label: '🖼️ Satu Foto', max: 1, size: 'potret' }, keluarga: { label: '👨‍👩‍👧 Foto Keluarga', max: 1, size: 'lanskap' }, kolase: { label: '🧩 Kolase', max: 9, size: 'persegi' } };
const studio = { mode: 'satu', theme: 'klasik', size: 'potret', layout: 'auto', title: '', caption: '', picked: [], active: 0, slots: [] };

async function drawStudio(canvas, guides) {
  const [W, H] = SIZES[studio.size];
  const t = { ...(await themeAssets(studio.theme)), name: studio.theme };
  const items = studio.picked.map(id => pool.find(i => i.id === id)).filter(Boolean).slice(0, MODES[studio.mode].max);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const v = t.vars, unit = Math.min(W, H);
  const inset = paintBackdrop(g, W, H, t);
  const pad = inset + unit * 0.04;
  const headH = studio.title ? unit * (studio.mode === 'keluarga' ? 0.15 : 0.12) : 0;
  const footH = studio.caption ? unit * 0.085 : 0;
  const single = studio.mode === 'satu';
  const titleBottom = single;   // bingkai satu foto: judul di bawah foto
  const top = pad + (titleBottom ? 0 : headH);
  const bottom = H - pad - footH - (titleBottom ? headH : 0);
  const area = { x: pad, y: top + unit * 0.012, w: W - pad * 2, h: bottom - top - unit * 0.024 };
  studio.slots = [];
  const count = studio.mode === 'kolase' ? Math.max(2, items.length) : 1;
  const rects = slotRects(studio.layout, count, area.x, area.y, area.w, area.h, unit * 0.022);
  rects.forEach((r, i) => {
    const item = items[i], polaroid = studio.mode === 'kolase' && studio.layout === 'polaroid';
    const radius = polaroid ? 6 : t.art ? unit * 0.035 : unit * 0.012;
    const mat = unit * (studio.mode === 'kolase' ? 0.011 : 0.022);
    g.save();
    g.translate(r.x + r.w / 2, r.y + r.h / 2);
    g.rotate(r.tilt);
    const shrinkBy = r.tilt ? 0.9 : 1, w = r.w * shrinkBy, h = r.h * shrinkBy, x = -w / 2, y = -h / 2;
    g.shadowColor = '#00000055'; g.shadowBlur = unit * 0.022; g.shadowOffsetY = unit * 0.008;
    rounded(g, x, y, w, h, radius + mat * 0.5);
    g.fillStyle = polaroid ? '#ffffff' : v.card; g.fill();
    g.shadowColor = 'transparent';
    const ix = x + mat, iy = y + mat, iw = w - mat * 2, ih = h - mat * 2 - (polaroid ? h * 0.1 : 0);
    let scale = 1;
    if (item) scale = drawCover(g, item, ix, iy, iw, ih, radius).scale;
    else {
      rounded(g, ix, iy, iw, ih, radius); g.fillStyle = v.panel; g.fill();
      fitText(g, '＋ Tambah foto', ix + iw / 2, iy + ih / 2, iw * 0.9, unit * 0.04, v.font, v.muted);
    }
    rounded(g, ix, iy, iw, ih, radius);
    g.strokeStyle = v.accent; g.lineWidth = unit * 0.004; g.stroke();
    if (!polaroid) {   // garis luar bingkai
      rounded(g, x, y, w, h, radius + mat * 0.5);
      g.lineWidth = unit * 0.006; g.stroke();
    } else if (item?.caption) fitText(g, item.caption, 0, y + h - h * 0.065, w * 0.9, h * 0.065, v.font, '#333333');
    if (guides && studio.mode === 'kolase' && item && i === studio.active) {
      g.setLineDash([18, 12]); g.lineWidth = unit * 0.008; g.strokeStyle = '#ffffff';
      rounded(g, ix + 6, iy + 6, iw - 12, ih - 12, radius); g.stroke();
      g.setLineDash([]);
    }
    g.restore();
    studio.slots.push({ ...r, item, scale });
  });
  // hiasan stiker di tepi atas bingkai satu foto
  if (single && t.art) {
    if (t.left) g.drawImage(t.left, inset, inset, unit * 0.2, unit * 0.12);
    if (t.right) g.drawImage(t.right, W - inset - unit * 0.2, inset, unit * 0.2, unit * 0.12);
  }
  if (headH) paintHeading(g, W, titleBottom ? bottom : pad - unit * 0.012, headH, t, studio.title);
  if (footH) paintCaption(g, W, H - pad - footH + unit * 0.006, footH, t, studio.caption);
}

document.body.insertAdjacentHTML('beforeend', `
<div class="overlay" id="menuOverlay">
  <div class="modal" role="dialog" aria-labelledby="menuHeading">
    <h2 id="menuHeading">✨ Fitur</h2>
    <button type="button" class="btn choice" data-open="satu"><b>🖼️ Bingkai Foto</b><small>Satu foto dengan bingkai sesuai tema</small></button>
    <button type="button" class="btn choice" data-open="keluarga"><b>👨‍👩‍👧 Bingkai Foto Keluarga</b><small>Foto keluarga dengan nama keluarga dan keterangan</small></button>
    <button type="button" class="btn choice" data-open="kolase"><b>🧩 Kolase Foto</b><small>Gabungkan 2–9 foto jadi satu</small></button>
    <button type="button" class="btn choice" data-open="latar"><b>🪄 Ganti Latar Foto</b><small>Potong latar otomatis, ganti dengan latar sesuai tema</small></button>
    <button type="button" class="btn choice" data-open="slide"><b>🎞️ Slideshow</b><small>Putar foto dengan tema, transisi, dan musik</small></button>
    <button type="button" class="btn choice" data-open="google"><b>🌈 Slideshow dari Google Photos</b><small>Pilih foto dari akun Google Photos Anda</small></button>
    <button type="button" class="btn choice" data-open="cloud"><b>☁️ Isi Bersama</b><small>Diisi ramai-ramai, tersimpan di Google Drive</small></button>
    <button type="button" class="btn choice" data-open="install"><b>📲 Pasang di HP</b><small>Buka seperti aplikasi, bisa tanpa internet</small></button>
    <div class="actions"><button type="button" class="btn" data-x>Tutup</button></div>
  </div>
</div>

<div class="screen" id="studio" hidden>
  <div class="screen-bar"><b>Studio Bingkai</b><button type="button" class="btn" id="studioClose">✕ Tutup</button></div>
  <div class="studio-body">
    <div class="studio-preview"><canvas id="studioCanvas" aria-label="Pratinjau bingkai. Tarik foto untuk menggeser."></canvas></div>
    <div class="studio-side">
      <div class="tabs" id="studioModes"></div>
      <div class="two">
        <label class="field">Tema<select id="sTheme" class="btn"></select></label>
        <label class="field">Ukuran<select id="sSize" class="btn"></select></label>
      </div>
      <label class="field" id="sLayoutField">Tata letak<select id="sLayout" class="btn"></select></label>
      <label class="field">Judul<input id="sTitle" class="text" maxlength="60" placeholder="Judul (boleh kosong)"></label>
      <label class="field">Keterangan<input id="sCaption" class="text" maxlength="90" placeholder="Contoh: Liburan 2026"></label>
      <div class="two">
        <button type="button" class="btn primary" id="sAdd">📁 Pilih foto</button>
        <button type="button" class="btn" id="sTree">🌳 Dari pohon</button>
      </div>
      <button type="button" class="btn" id="sGoogle">🌈 Dari Google Photos</button>
      <p class="note left" id="sHint"></p>
      <div class="thumbs" id="sThumbs"></div>
      <label class="field">Perbesar foto terpilih<input type="range" id="sZoom" min="100" max="400" value="100"></label>
      <div class="two">
        <button type="button" class="btn" id="sBg">🪄 Ganti latar</button>
        <button type="button" class="btn" id="sBgUndo">↺ Latar asli</button>
      </div>
      <div class="two">
        <button type="button" class="btn primary" id="sSave">⬇️ Simpan gambar</button>
        <button type="button" class="btn" id="sShare">📤 Bagikan</button>
      </div>
    </div>
  </div>
</div>
<input type="file" id="studioFiles" accept="image/*" multiple hidden>`);

const canvas = $('studioCanvas');
let drawing = false, redraw = false;
async function refreshCanvas() {
  if (drawing) { redraw = true; return; }
  drawing = true;
  do { redraw = false; await drawStudio(canvas, true); } while (redraw);
  drawing = false;
}
const activeItem = () => pool.find(i => i.id === studio.picked[studio.active]);
function syncZoom() {
  const item = activeItem();
  $('sZoom').value = Math.round((item?.zoom || 1) * 100);
  $('sZoom').disabled = $('sBg').disabled = !item;
  $('sBgUndo').disabled = !item?.original;
}
/* Ganti isi foto (misalnya latarnya) tanpa kehilangan foto asli */
function replacePhoto(item, canvas) {
  item.original ||= item.canvas;
  item.canvas = canvas === item.original ? item.original : shrink(canvas);
  item.url = item.canvas.toDataURL('image/jpeg', 0.9);
  if (canvas === item.original) delete item.original;
  renderThumbs(); refreshCanvas();
}
$('sBgUndo').onclick = () => { const item = activeItem(); if (item?.original) replacePhoto(item, item.original); };
function renderThumbs() {
  const kolase = studio.mode === 'kolase';
  $('sThumbs').replaceChildren(...pool.map(item => {
    const order = studio.picked.indexOf(item.id);
    const box = el('div', 'thumb' + (order >= 0 ? ' on' : ''));
    const pick = el('button');
    pick.type = 'button';
    pick.style.backgroundImage = `url("${item.url}")`;
    pick.setAttribute('aria-label', order >= 0 ? `Foto nomor ${order + 1}` : 'Pakai foto ini');
    if (order >= 0) pick.append(el('span', '', String(order + 1)));
    pick.onclick = () => {
      if (!kolase) studio.picked = [item.id];
      else if (order < 0) {
        if (studio.picked.length >= 9) return toast('Kolase maksimal 9 foto.');
        studio.picked.push(item.id);
      } else if (studio.active !== order) { studio.active = order; syncZoom(); refreshCanvas(); return; }
      else studio.picked.splice(order, 1);
      studio.active = Math.max(0, studio.picked.indexOf(item.id));
      renderThumbs(); refreshCanvas();
    };
    const remove = el('button', 'thumb-x', '✕');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Buang foto dari daftar');
    remove.onclick = () => {
      pool = pool.filter(i => i !== item);
      studio.picked = studio.picked.filter(id => id !== item.id);
      studio.active = 0;
      renderThumbs(); refreshCanvas();
    };
    box.append(pick, remove);
    return box;
  }));
  syncZoom();
}
function usePhotos(items) {
  if (!items.length) return;
  if (studio.mode === 'kolase') {
    items.forEach(i => { if (studio.picked.length < 9 && !studio.picked.includes(i.id)) studio.picked.push(i.id); });
  } else { studio.picked = [items[0].id]; studio.active = 0; }
  renderThumbs(); refreshCanvas();
}
function setMode(mode) {
  studio.mode = mode;
  studio.size = MODES[mode].size;
  studio.active = 0;
  if (mode !== 'kolase') studio.picked = studio.picked.slice(0, 1);
  if (mode === 'kolase' && studio.picked.length < 2) {   // kolase langsung terisi sampai 4 foto
    pool.forEach(i => { if (studio.picked.length < 4 && !studio.picked.includes(i.id)) studio.picked.push(i.id); });
  } else if (!studio.picked.length && pool.length) studio.picked = [pool[0].id];
  if (mode === 'keluarga') {
    studio.title = App.state.title; studio.caption = studio.caption || App.state.subtitle;
    $('sTitle').value = studio.title; $('sCaption').value = studio.caption;
  }
  $('sSize').value = studio.size;
  $('sLayoutField').hidden = mode !== 'kolase';
  [...$('studioModes').children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('sHint').textContent = mode === 'kolase'
    ? 'Pilih 2–9 foto sesuai urutan. Tarik foto di pratinjau untuk menggeser. Ketuk nomor yang sedang aktif untuk mengeluarkannya.'
    : 'Tarik foto di pratinjau untuk menggeser wajah. Cubit, scroll, atau pakai slider untuk memperbesar.';
  renderThumbs(); refreshCanvas();
}
Object.entries(MODES).forEach(([mode, m]) => {
  const b = el('button', 'btn', m.label);
  b.type = 'button'; b.dataset.mode = mode; b.onclick = () => setMode(mode);
  $('studioModes').append(b);
});
$('sSize').innerHTML = Object.entries(SIZES).map(([k, s]) => `<option value="${k}">${s[2]}</option>`).join('');
$('sLayout').innerHTML = Object.entries(LAYOUTS).map(([k, s]) => `<option value="${k}">${s}</option>`).join('');
['sTheme', 'sSize', 'sLayout', 'sTitle', 'sCaption'].forEach(id => $(id).addEventListener('input', () => {
  Object.assign(studio, { theme: $('sTheme').value, size: $('sSize').value, layout: $('sLayout').value, title: $('sTitle').value.trim(), caption: $('sCaption').value.trim() });
  refreshCanvas();
}));
function openStudio(mode) {
  App.closeOverlays(); closeExtra();
  $('sTheme').innerHTML = themeOptions();
  studio.theme = $('sTheme').value = App.state.theme;
  studio.title = $('sTitle').value || (mode === 'satu' ? '' : App.state.title);
  $('sTitle').value = studio.title;
  $('studio').hidden = false;
  setMode(mode);
}
$('studioClose').onclick = () => { $('studio').hidden = true; };
$('sAdd').onclick = () => { filePurpose = 'studio'; $('studioFiles').click(); };
$('sTree').onclick = async () => usePhotos(await addFromTree());
$('sGoogle').onclick = () => openGoogle('studio');
let filePurpose = 'studio';
$('studioFiles').addEventListener('change', async e => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  toast('Memuat foto…');
  const added = await addFiles(files);
  if (filePurpose === 'slide') renderSlideSource();
  else usePhotos(added);
});
$('sZoom').addEventListener('input', e => { const item = activeItem(); if (item) { item.zoom = e.target.value / 100; refreshCanvas(); } });

/* Geser & cubit foto langsung di pratinjau */
const touches = new Map();
const canvasPoint = e => {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
};
function slotAt(p) {
  for (let i = studio.slots.length - 1; i >= 0; i--) {
    const s = studio.slots[i];
    if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) return i;
  }
  return -1;
}
canvas.addEventListener('pointerdown', e => {
  const p = canvasPoint(e), i = slotAt(p);
  if (i >= 0 && !studio.slots[i].item) { filePurpose = 'studio'; $('studioFiles').click(); return; }
  if (i >= 0) { studio.active = i; syncZoom(); refreshCanvas(); }
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* diabaikan */ }
  touches.set(e.pointerId, p);
});
canvas.addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return;
  const before = [...touches.values()], old = touches.get(e.pointerId), now = canvasPoint(e);
  touches.set(e.pointerId, now);
  const item = activeItem(), slot = studio.slots[studio.active];
  if (!item || !slot) return;
  if (touches.size === 1) {
    item.x -= (now.x - old.x) / slot.scale / item.canvas.width;
    item.y -= (now.y - old.y) / slot.scale / item.canvas.height;
  } else {
    const after = [...touches.values()], dist = a => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
    if (dist(before) > 0) item.zoom = Math.min(4, Math.max(1, item.zoom * dist(after) / dist(before)));
    syncZoom();
  }
  refreshCanvas();
});
['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, e => touches.delete(e.pointerId)));
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const item = activeItem();
  if (!item) return;
  item.zoom = Math.min(4, Math.max(1, item.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
  syncZoom(); refreshCanvas();
}, { passive: false });

async function studioBlob() {
  const count = studio.picked.length;
  if (!count || (studio.mode === 'kolase' && count < 2)) { toast(studio.mode === 'kolase' ? 'Pilih minimal 2 foto untuk kolase.' : 'Pilih foto dulu.'); return null; }
  const out = el('canvas');
  await drawStudio(out, false);
  const blob = await new Promise(res => out.toBlob(res, 'image/jpeg', 0.93));
  refreshCanvas();
  return blob;
}
const studioName = () => `bingkai-${studio.mode}-${studio.theme}.jpg`;
$('sSave').onclick = async () => {
  const blob = await studioBlob();
  if (blob) { App.download(blob, studioName()); toast('Gambar disimpan di folder unduhan.'); }
};
$('sShare').onclick = async () => {
  const blob = await studioBlob();
  if (!blob) return;
  const file = new File([blob], studioName(), { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
  else toast('Perangkat ini tidak mendukung bagikan langsung. Gunakan "Simpan gambar".');
};

/* ---------- Slideshow ---------- */
const EFFECTS = { pudar: 'Pudar', geser: 'Geser', zoom: 'Zoom pelan (Ken Burns)', putar: 'Balik kartu', acak: 'Acak' };
document.body.insertAdjacentHTML('beforeend', `
<div class="overlay" id="slideOverlay">
  <div class="modal wide" role="dialog" aria-labelledby="slideHeading">
    <h2 id="slideHeading">🎞️ Slideshow</h2>
    <div class="two">
      <button type="button" class="btn primary" id="vAdd">📁 Pilih foto</button>
      <button type="button" class="btn" id="vTree">🌳 Dari pohon</button>
    </div>
    <button type="button" class="btn" id="vGoogle">🌈 Dari Google Photos</button>
    <p class="note" id="vCount"></p>
    <div class="thumbs" id="vThumbs"></div>
    <div class="two">
      <label class="field">Tema<select id="vTheme" class="btn"></select></label>
      <label class="field">Transisi<select id="vEffect" class="btn"></select></label>
    </div>
    <label class="field"><span>Lama tiap foto: <b id="vSecondsText">5</b> detik</span><input type="range" id="vSeconds" min="2" max="20" value="5"></label>
    <label class="check"><input type="checkbox" id="vCaptions" checked> Tampilkan keterangan foto</label>
    <label class="check"><input type="checkbox" id="vShuffle"> Acak urutan</label>
    <label class="check"><input type="checkbox" id="vLoop" checked> Ulangi terus</label>
    <label class="field">Musik latar dari perangkat (opsional)<input type="file" id="vMusic" accept="audio/*"></label>
    <div class="actions"><button type="button" class="btn" data-x>Tutup</button><button type="button" class="btn primary" id="vStart">▶ Mulai</button></div>
  </div>
</div>
<div id="player" hidden>
  <div class="player-bg" id="pBg"></div>
  <div class="player-head"><span class="player-deco" id="pLeft"></span><h3 id="pTitle"></h3><span class="player-deco" id="pRight"></span></div>
  <div class="player-stage" id="pStage"></div>
  <div class="player-caption" id="pCaption"></div>
  <div class="player-controls" id="pControls">
    <button type="button" id="pPrev" aria-label="Foto sebelumnya">⏮</button>
    <button type="button" id="pPlay" aria-label="Jeda atau lanjutkan">⏸</button>
    <button type="button" id="pNext" aria-label="Foto berikutnya">⏭</button>
    <span id="pNumber"></span>
    <button type="button" id="pFull" aria-label="Layar penuh">⛶</button>
    <button type="button" id="pClose" aria-label="Tutup slideshow">✕</button>
  </div>
</div>`);
$('vEffect').innerHTML = Object.entries(EFFECTS).map(([k, s]) => `<option value="${k}">${s}</option>`).join('');
$('vEffect').value = 'zoom';
function renderSlideSource() {
  $('vCount').textContent = pool.length ? `${pool.length} foto siap diputar` : 'Belum ada foto. Pilih dari galeri, pohon keluarga, atau Google Photos.';
  $('vThumbs').replaceChildren(...pool.map(item => {
    const box = el('div', 'thumb on');
    const view = el('button'); view.type = 'button'; view.style.backgroundImage = `url("${item.url}")`; view.setAttribute('aria-label', item.caption || 'Foto');
    const remove = el('button', 'thumb-x', '✕'); remove.type = 'button'; remove.setAttribute('aria-label', 'Buang foto');
    remove.onclick = () => { pool = pool.filter(i => i !== item); studio.picked = studio.picked.filter(id => id !== item.id); renderSlideSource(); };
    box.append(view, remove);
    return box;
  }));
  $('vStart').disabled = !pool.length;
}
function openSlides() {
  App.closeOverlays(); closeExtra();
  $('vTheme').innerHTML = themeOptions();
  $('vTheme').value = App.state.theme;
  renderSlideSource();
  $('slideOverlay').classList.add('open');
}
$('vSeconds').addEventListener('input', e => { $('vSecondsText').textContent = e.target.value; });
$('vAdd').onclick = () => { filePurpose = 'slide'; $('studioFiles').click(); };
$('vTree').onclick = async () => { await addFromTree(); renderSlideSource(); };
$('vGoogle').onclick = () => openGoogle('slide');

const show = { list: [], at: 0, timer: null, playing: false, options: {}, audio: null, wake: null };
function showSlide(index, direction = 1) {
  const n = show.list.length;
  if (index >= n && !show.options.loop) return pause();
  show.at = (index + n) % n;
  const item = show.list[show.at];
  const names = Object.keys(EFFECTS).filter(k => k !== 'acak');
  const effect = show.options.effect === 'acak' ? names[Math.floor(Math.random() * names.length)] : show.options.effect;
  const frame = el('figure', `slide fx-${effect}`);
  frame.style.setProperty('--dir', direction);
  frame.style.setProperty('--time', `${show.options.seconds + 1}s`);
  const img = el('img');
  img.src = item.url; img.alt = item.caption || 'Foto keluarga';
  frame.append(img);
  const stage = $('pStage');
  [...stage.children].forEach(old => { old.classList.add('leaving'); setTimeout(() => old.remove(), 900); });
  stage.append(frame);
  const caption = show.options.captions ? item.caption : '';
  $('pCaption').textContent = caption;
  $('pCaption').hidden = !caption;
  $('pNumber').textContent = `${show.at + 1} / ${n}`;
  schedule();
}
function schedule() {
  clearTimeout(show.timer);
  if (show.playing) show.timer = setTimeout(() => showSlide(show.at + 1), show.options.seconds * 1000);
}
function pause() {
  show.playing = false; clearTimeout(show.timer);
  $('pPlay').textContent = '▶'; $('player').classList.add('paused'); show.audio?.pause();
}
function play() {
  show.playing = true;
  $('pPlay').textContent = '⏸'; $('player').classList.remove('paused'); show.audio?.play().catch(() => {});
  if (!show.options.loop && show.at === show.list.length - 1) showSlide(0); else schedule();
}
let hideTimer;
function wakeControls() {
  $('player').classList.remove('idle');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => $('player').classList.add('idle'), 3500);
}
async function keepAwake() { try { show.wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* opsional */ } }
async function startShow(options, items) {
  const list = [...items];
  if (!list.length) return toast('Belum ada foto untuk diputar.');
  if (options.shuffle) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  Object.assign(show, { list, at: 0, playing: true, options });
  const music = $('vMusic').files[0];
  if (music) { show.audio = new Audio(URL.createObjectURL(music)); show.audio.loop = true; }
  const t = await themeAssets(options.theme), v = t.vars, player = $('player'), art = STICKERS[options.theme];
  Object.entries({ '--p-bg': v.bg, '--p-head1': v.head1 || v.panel, '--p-head2': v.head2 || v.bg, '--p-accent': v.accent, '--p-card': v.card, '--p-text': v.text, '--p-font': v.font, '--p-title-font': t.titleFont, '--p-title': art ? v['title-color'] : v.text, '--p-stroke': art ? v['title-stroke'] : 'transparent' })
    .forEach(([k, value]) => player.style.setProperty(k, value));
  $('pBg').style.backgroundImage = art ? `url("${art.bg}")` : '';
  $('pLeft').style.backgroundImage = art ? `url("${art.left}")` : '';
  $('pRight').style.backgroundImage = art ? `url("${art.right}")` : '';
  $('pTitle').textContent = App.state.title;
  $('pStage').replaceChildren();
  closeExtra();
  player.hidden = false;
  $('pPlay').textContent = '⏸'; player.classList.remove('paused');
  show.audio?.play().catch(() => {});
  showSlide(0);
  wakeControls();
  keepAwake();
}
function stopShow() {
  pause();
  if (show.audio) { URL.revokeObjectURL(show.audio.src); show.audio = null; }
  show.wake?.release().catch(() => {}); show.wake = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('player').hidden = true;
}
$('vStart').onclick = () => startShow({
  theme: $('vTheme').value, effect: $('vEffect').value, seconds: Number($('vSeconds').value),
  captions: $('vCaptions').checked, shuffle: $('vShuffle').checked, loop: $('vLoop').checked
}, pool);
$('pPrev').onclick = () => showSlide(show.at - 1, -1);
$('pNext').onclick = () => showSlide(show.at + 1);
$('pPlay').onclick = () => (show.playing ? pause() : play());
$('pClose').onclick = stopShow;
$('pFull').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else $('player').requestFullscreen?.().catch(() => toast('Layar penuh tidak didukung di perangkat ini.'));
};
['pointermove', 'pointerdown'].forEach(type => $('player').addEventListener(type, wakeControls));
let swipeStart = null;
$('pStage').addEventListener('pointerdown', e => { swipeStart = e.clientX; });
$('pStage').addEventListener('pointerup', e => {
  if (swipeStart === null) return;
  const dx = e.clientX - swipeStart;
  swipeStart = null;
  if (Math.abs(dx) > 50) showSlide(show.at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('player').hidden) keepAwake(); });

/* ---------- Google Photos (Picker API) ----------
   Google hanya mengizinkan aplikasi mengambil foto yang DIPILIH pengguna; album tidak bisa dibaca otomatis. */
const CLIENT_KEY = 'familyTree.googleClient';
const PICKER = 'https://photospicker.googleapis.com/v1/';
document.body.insertAdjacentHTML('beforeend', `
<div class="overlay" id="googleOverlay">
  <div class="modal wide" role="dialog" aria-labelledby="googleHeading">
    <h2 id="googleHeading">🌈 Google Photos</h2>
    <p class="note">Anda memilih sendiri foto yang dipakai. Aplikasi tidak bisa membaca seluruh pustaka atau memantau album.</p>
    <label class="field">OAuth Client ID<input id="gClient" autocomplete="off" spellcheck="false" placeholder="xxxxx.apps.googleusercontent.com"></label>
    <button type="button" class="btn primary" id="gConnect">1. Hubungkan akun Google</button>
    <a class="btn primary center" id="gPick" target="_blank" rel="noopener" hidden>2. Buka Google Photos &amp; pilih foto</a>
    <p class="note" id="gStatus" role="status"></p>
    <p class="note left">Perlu persiapan sekali: lihat <b>apps-script/PANDUAN.md</b> bagian Google Photos.<br>Cara tanpa persiapan: tombol <b>📁 Pilih foto</b>. Di banyak HP Android, pemilih file juga menampilkan Google Photos.</p>
    <div class="actions"><button type="button" class="btn" data-x>Tutup</button></div>
  </div>
</div>`);
let googleTarget = 'slide', googleRun = 0;
let gisLoading = null;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ||= new Promise((resolve, reject) => {
    const s = el('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = resolve;
    s.onerror = () => { gisLoading = null; s.remove(); reject(new Error('Layanan login Google tidak bisa dimuat.')); };
    document.head.append(s);
  });
  return gisLoading;
}
function openGoogle(target) {
  App.closeOverlays(); closeExtra();
  googleTarget = target;
  googleRun++;
  $('gClient').value = App.storage.get(CLIENT_KEY) || '';
  $('gPick').hidden = true;
  $('gConnect').disabled = false;
  $('gStatus').textContent = '';
  $('googleOverlay').classList.add('open');
  loadGis().catch(e => { $('gStatus').textContent = e.message; });
}
function requestToken(clientId) {
  return new Promise((resolve, reject) => {
    google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
      callback: r => (r.access_token ? resolve(r.access_token) : reject(new Error('Izin tidak diberikan.'))),
      error_callback: () => reject(new Error('Jendela login ditutup atau diblokir.'))
    }).requestAccessToken();
  });
}
async function googleCall(token, path, method = 'GET', body) {
  const res = await fetch(PICKER + path, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(res.status === 403 ? 'Ditolak Google. Pastikan Photos Picker API aktif dan akun Anda terdaftar sebagai penguji.' : `Google Photos mengembalikan kesalahan ${res.status}.`);
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}
/* Unduh langsung; bila diblokir browser, lewat Apps Script milik sendiri */
async function googleDownload(token, url) {
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) return await new Promise((resolve, reject) => {
      res.blob().then(blob => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob); }, reject);
    });
  } catch (e) { /* diblokir CORS */ }
  const proxy = window.Cloud?.proxyAccess();
  if (!proxy) throw new Error('Browser memblokir unduhan foto Google. Aktifkan Isi Bersama (Apps Script) sebagai perantara.');
  return (await window.Cloud.api(proxy.url, { action: 'googlePhoto', ...proxy.auth, token, url })).dataUrl;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
$('gConnect').onclick = async () => {
  const clientId = $('gClient').value.trim(), run = ++googleRun;
  const stale = () => run !== googleRun || !$('googleOverlay').classList.contains('open');
  const say = text => { $('gStatus').textContent = text; };
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) return say('Client ID belum benar.');
  App.storage.set(CLIENT_KEY, clientId);
  $('gConnect').disabled = true;
  try {
    await loadGis();
    say('Menunggu izin Google…');
    const token = await requestToken(clientId);
    const session = await googleCall(token, 'sessions', 'POST', {});
    if (!/^https:\/\/photos\.google\.com\//.test(session.pickerUri)) throw new Error('Alamat pemilih tidak dikenali.');
    $('gPick').href = session.pickerUri.replace(/\/$/, '') + '/autoclose';
    $('gPick').hidden = false;
    say('Tekan tombol 2, pilih foto, lalu tekan Selesai. Halaman ini menunggu.');
    let info = session;
    for (let waited = 0; !info.mediaItemsSet; waited += 3) {
      if (waited > 600) throw new Error('Waktu memilih habis. Ulangi dari awal.');
      await sleep(3000);
      if (stale()) return;
      info = await googleCall(token, `sessions/${encodeURIComponent(session.id)}`);
    }
    $('gPick').hidden = true;
    let items = [], page = '';
    do {
      const res = await googleCall(token, `mediaItems?sessionId=${encodeURIComponent(session.id)}&pageSize=100${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
      items = items.concat(res.mediaItems || []);
      page = res.nextPageToken || '';
    } while (page && items.length < MAX_POOL);
    const photos = items.filter(i => i.type === 'PHOTO' && i.mediaFile?.baseUrl).slice(0, MAX_POOL - pool.length);
    const added = [];
    for (const [i, media] of photos.entries()) {
      if (stale()) return;
      say(`Mengambil foto ${i + 1} dari ${photos.length}…`);
      const item = await addSource(await googleDownload(token, `${media.mediaFile.baseUrl}=w1600-h1600`));
      if (item) added.push(item);
    }
    googleCall(token, `sessions/${encodeURIComponent(session.id)}`, 'DELETE').catch(() => {});
    if (!added.length) throw new Error('Tidak ada foto yang bisa dipakai (video dilewati).');
    toast(`${added.length} foto dari Google Photos ditambahkan.`);
    if (googleTarget === 'studio') { closeExtra(); usePhotos(added); }
    else openSlides();
  } catch (e) { if (!stale()) say('⚠️ ' + e.message); }
  $('gConnect').disabled = false;
};

/* ---------- Pasang sebagai aplikasi ---------- */
let installPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
addEventListener('appinstalled', () => { installPrompt = null; toast('Aplikasi berhasil dipasang. Buka dari layar utama.'); });
async function install() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return toast('Anda sudah membuka versi aplikasi.');
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    return;
  }
  const apple = /iphone|ipad|ipod/i.test(navigator.userAgent);
  alert(apple
    ? 'Di iPhone/iPad:\n1. Buka halaman ini di Safari.\n2. Tekan tombol Bagikan (kotak dengan panah).\n3. Pilih "Tambahkan ke Layar Utama".\n\nBuat cadangan dulu: aplikasi di layar utama bisa memakai penyimpanan terpisah dari Safari.'
    : 'Buka menu browser (⋮), lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama".\n\nPilihan ini muncul bila halaman dibuka lewat alamat https (misalnya GitHub Pages).');
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ---------- Menu ---------- */
const EXTRA = ['menuOverlay', 'slideOverlay', 'googleOverlay', 'cloudOverlay'];
function closeExtra() { EXTRA.forEach(id => $(id)?.classList.remove('open')); }
document.querySelectorAll('#menuOverlay [data-x], #slideOverlay [data-x], #googleOverlay [data-x]').forEach(b => { b.onclick = closeExtra; });
$('btnMenu').onclick = () => { App.closeOverlays(); closeExtra(); $('menuOverlay').classList.add('open'); };
$('menuOverlay').addEventListener('click', e => {
  const open = e.target.closest('[data-open]')?.dataset.open;
  if (!open) return;
  closeExtra();
  if (MODES[open]) openStudio(open);
  else if (open === 'latar') window.Background.pickFile();
  else if (open === 'slide') openSlides();
  else if (open === 'google') openGoogle('slide');
  else if (open === 'cloud') window.Cloud.open();
  else install();
});
/* Tombol keyboard: slideshow & studio didahulukan agar tidak memicu pintasan pohon */
addEventListener('keydown', e => {
  if (!$('player').hidden) {
    const action = { ArrowLeft: () => showSlide(show.at - 1, -1), ArrowRight: () => showSlide(show.at + 1), ' ': () => (show.playing ? pause() : play()), Escape: stopShow }[e.key];
    if (action) { e.preventDefault(); action(); }
    e.stopImmediatePropagation();
  } else if (e.key === 'Escape') {
    if (EXTRA.some(id => $(id)?.classList.contains('open'))) { closeExtra(); e.stopImmediatePropagation(); }
    else if (!$('studio').hidden) { $('studio').hidden = true; e.stopImmediatePropagation(); }
  } else if (!$('studio').hidden && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') e.stopImmediatePropagation();
}, true);

window.Studio = { open: openStudio, slides: openSlides, addSource, activeItem, replacePhoto, get pool() { return pool; } };
})();
