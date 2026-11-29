/* ===== GANTI LATAR FOTO: potong latar otomatis, ganti dengan latar sesuai tema =====
   Foto diproses di perangkat. Yang diunduh dari internet hanya komponen AI (pustaka & model). */
(() => {
'use strict';
const App = window.App;
const { el, toast } = App;
const $ = id => document.getElementById(id);
const MAX_SIDE = 1100;

/* ---------- Mesin AI: MediaPipe Image Segmenter (versi dikunci) ---------- */
const LIBRARY = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.0';
const MODELS = {
  cepat: 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Square/resolve/main/selfie_segmenter.tflite',
  detail: 'https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass/resolve/main/selfie_multiclass_256x256.tflite'
};
const segmenters = {};
async function createSegmenter(kind) {
  const lib = await import(`${LIBRARY}/vision_bundle.mjs`);
  const files = await lib.FilesetResolver.forVisionTasks(`${LIBRARY}/wasm`);
  return lib.ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODELS[kind], delegate: 'CPU' },
    runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false
  });
}
const engine = { create: createSegmenter };

/* Ubah keluaran model menjadi peluang "orang" (0..1) untuk tiap piksel */
function personMask(masks, kind) {
  if (!masks?.length) throw new Error('Model tidak menghasilkan potongan.');
  const { width, height } = masks[0];
  const read = m => (m.getAsFloat32Array ? m.getAsFloat32Array() : m.data);
  let data;
  if (kind === 'detail' && masks.length > 2) data = Float32Array.from(read(masks[0]), v => 1 - v);   // indeks 0 = latar
  else if (masks.length >= 2) data = Float32Array.from(read(masks[1]));                              // 0 = latar, 1 = orang
  else {
    data = Float32Array.from(read(masks[0]));
    // satu mask saja: bila tepi foto lebih "terang" daripada tengah, berarti itu mask latar
    const mean = pick => { let sum = 0, n = 0; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (pick(x, y)) { sum += data[y * width + x]; n++; } return sum / (n || 1); };
    const edge = mean((x, y) => x < width * 0.06 || x > width * 0.94 || y < height * 0.06);
    const middle = mean((x, y) => x > width * 0.35 && x < width * 0.65 && y > height * 0.35 && y < height * 0.75);
    if (edge > middle) data = data.map(v => 1 - v);
  }
  return { width, height, data };
}
async function runModel(source, kind) {
  segmenters[kind] ||= engine.create(kind).catch(error => { delete segmenters[kind]; throw error; });
  const segmenter = await segmenters[kind];
  const result = segmenter.segment(source);
  try { return personMask(result.confidenceMasks, kind); }
  finally { result.close?.(); }
}

/* Perbesar mask kecil dari model ke ukuran foto dengan halus */
function scaleMask(mask, width, height) {
  const small = el('canvas');
  small.width = mask.width; small.height = mask.height;
  const sg = small.getContext('2d'), image = sg.createImageData(mask.width, mask.height);
  mask.data.forEach((v, i) => { image.data.set([v * 255, v * 255, v * 255, 255], i * 4); });
  sg.putImageData(image, 0, 0);
  const big = el('canvas');
  big.width = width; big.height = height;
  const bg = big.getContext('2d', { willReadFrequently: true });
  bg.imageSmoothingQuality = 'high';
  bg.drawImage(small, 0, 0, width, height);
  const pixels = bg.getImageData(0, 0, width, height).data;
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = pixels[i * 4];
  return out;
}

/* Latar polos: telusuri dari tepi foto, buang warna yang mirip warna tepi (tanpa unduhan) */
function plainMask(pixels, width, height, tolerance) {
  const data = pixels.data, out = new Uint8Array(width * height).fill(255);
  const seen = new Uint8Array(width * height), stack = [];
  const border = [];
  const step = Math.max(1, Math.round(Math.max(width, height) / 220));
  for (let x = 0; x < width; x += step) border.push(x);                                   // tepi atas
  for (let y = 0; y < height * 0.75; y += step) border.push(y * width, y * width + width - 1);   // sisi kiri & kanan (bawah biasanya badan)
  // warna acuan: nilai tengah piksel tepi
  const median = c => { const v = border.map(i => data[i * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const ref = [median(0), median(1), median(2)];
  const distance = (i, r, g, b) => Math.hypot(data[i * 4] - r, data[i * 4 + 1] - g, data[i * 4 + 2] - b);
  const limit = 18 + tolerance * 1.3;
  border.forEach(i => { if (!seen[i] && distance(i, ...ref) < limit) { seen[i] = 1; stack.push(i); } });
  while (stack.length) {
    const i = stack.pop(), x = i % width;
    out[i] = 0;
    const around = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width];
    for (const n of around) {
      if (n < 0 || n >= out.length || seen[n]) continue;
      // mirip warna acuan, atau perubahan halus (gradasi) dari tetangganya
      const local = distance(n, data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      const global = distance(n, ...ref);
      if (global < limit || (local < limit * 0.22 && global < limit * 1.7)) { seen[n] = 1; stack.push(n); }
    }
  }
  // haluskan tepi satu piksel
  const soft = out.slice();
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    soft[i] = (out[i] * 4 + out[i - 1] + out[i + 1] + out[i - width] + out[i + width]) >> 3;
  }
  return soft;
}

/* ---------- Latar sesuai tema ---------- */
const circle = (g, x, y, r, color) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); };
const shape = (g, points, color) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = color; g.fill(); };
function sky(g, W, H, colors) {
  const grad = g.createLinearGradient(0, 0, 0, H);
  colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
}
/* angka acak yang selalu sama, agar latar tidak berubah setiap digambar ulang */
function random(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function dots(g, W, H, count, colors, min, max, seed, alpha = 1, top = 1) {
  const r = random(seed);
  g.save(); g.globalAlpha = alpha;
  for (let i = 0; i < count; i++) circle(g, r() * W, r() * H * top, min + r() * (max - min), colors[i % colors.length]);
  g.restore();
}
function hill(g, W, H, y, bump, color) {
  g.beginPath(); g.moveTo(0, H);
  g.lineTo(0, y);
  g.bezierCurveTo(W * 0.25, y - bump, W * 0.4, y + bump * 0.6, W * 0.62, y);
  g.bezierCurveTo(W * 0.78, y - bump * 0.8, W * 0.9, y - bump * 0.3, W, y + bump * 0.2);
  g.lineTo(W, H); g.closePath(); g.fillStyle = color; g.fill();
}
function cloud(g, x, y, s, color = '#ffffffcc') { [[0, 0, 1], [1.1, 0.2, 0.75], [-1.1, 0.25, 0.7], [0.4, -0.5, 0.75]].forEach(([dx, dy, k]) => circle(g, x + dx * s, y + dy * s, s * k, color)); }
function pine(g, x, y, s, color) { [0, 1, 2].forEach(i => shape(g, [[x, y - s * (2 - i * 0.45)], [x - s * (0.45 + i * 0.14), y - s * (1 - i * 0.45)], [x + s * (0.45 + i * 0.14), y - s * (1 - i * 0.45)]], color)); g.fillStyle = '#7a5334'; g.fillRect(x - s * 0.08, y - s * 0.12, s * 0.16, s * 0.3); }
function palm(g, x, y, s, color) {
  g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = s * 0.09;
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * 0.18, y - s * 0.6, x, y - s * 1.2); g.stroke();
  [[-0.7, 0.05], [-0.5, -0.4], [0.05, -0.55], [0.55, -0.35], [0.72, 0.12]].forEach(([dx, dy]) => {
    g.lineWidth = s * 0.07; g.beginPath(); g.moveTo(x, y - s * 1.2);
    g.quadraticCurveTo(x + dx * s * 0.6, y - s * 1.2 + (dy - 0.3) * s * 0.6, x + dx * s, y - s * 1.2 + dy * s); g.stroke();
  });
}
function city(g, W, base, H, color, windows, seed) {
  const r = random(seed);
  for (let x = 0; x < W;) {
    const w = W * (0.07 + r() * 0.07), h = H * (0.1 + r() * 0.24);
    g.fillStyle = color; g.fillRect(x, base - h, w, h + H);
    g.fillStyle = windows;
    for (let wy = base - h + w * 0.18; wy < base - w * 0.15; wy += w * 0.3) for (let wx = x + w * 0.18; wx < x + w * 0.8; wx += w * 0.3) if (r() > 0.4) g.fillRect(wx, wy, w * 0.12, w * 0.14);
    x += w + W * 0.006;
  }
}
function rays(g, W, H, cx, cy, color) {
  const R = Math.hypot(W, H);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 9) shape(g, [[cx, cy], [cx + Math.cos(a) * R, cy + Math.sin(a) * R], [cx + Math.cos(a + Math.PI / 18) * R, cy + Math.sin(a + Math.PI / 18) * R]], color);
}
const sparkle = (g, x, y, s, color) => shape(g, [[x, y - s], [x + s * 0.18, y - s * 0.18], [x + s, y], [x + s * 0.18, y + s * 0.18], [x, y + s], [x - s * 0.18, y + s * 0.18], [x - s, y], [x - s * 0.18, y - s * 0.18]], color);

const SCENES = {
  klasik(g, W, H, u) { sky(g, W, H, ['#f6ead0', '#d9bd8c']); for (let y = 0; y < H; y += u * 0.12) for (let x = (y / (u * 0.12) % 2) * u * 0.06; x < W; x += u * 0.12) sparkle(g, x, y, u * 0.018, '#a67c4655'); g.strokeStyle = '#8b5a2b'; g.lineWidth = u * 0.012; g.strokeRect(u * 0.035, u * 0.035, W - u * 0.07, H - u * 0.07); g.lineWidth = u * 0.004; g.strokeRect(u * 0.06, u * 0.06, W - u * 0.12, H - u * 0.12); },
  modern(g, W, H, u) { sky(g, W, H, ['#eef4ff', '#b9cffa']); circle(g, W * 0.86, H * 0.16, u * 0.26, '#2563eb33'); circle(g, W * 0.08, H * 0.74, u * 0.34, '#2563eb26'); circle(g, W * 0.72, H * 0.8, u * 0.16, '#ffffff88'); },
  gelap(g, W, H, u) { sky(g, W, H, ['#141b2b', '#27344d']); dots(g, W, H, 70, ['#22d3ee', '#ffffff', '#7c8cff'], u * 0.006, u * 0.045, 7, 0.28); },
  alam(g, W, H, u) { sky(g, W, H, ['#bfe3f5', '#eef8e4']); circle(g, W * 0.82, H * 0.18, u * 0.1, '#ffe27a'); cloud(g, W * 0.24, H * 0.18, u * 0.07); hill(g, W, H, H * 0.62, u * 0.18, '#a5cf86'); hill(g, W, H, H * 0.74, u * 0.12, '#76ad57'); [0.07, 0.16, 0.86, 0.95].forEach((x, i) => pine(g, W * x, H * (0.78 + (i % 2) * 0.04), u * 0.13, '#3f7d3a')); hill(g, W, H, H * 0.88, u * 0.06, '#5a9440'); },
  sakura(g, W, H, u) { sky(g, W, H, ['#ffe3ee', '#fff6f9']); hill(g, W, H, H * 0.76, u * 0.1, '#f7c2d4'); g.strokeStyle = '#8a5a4a'; g.lineWidth = u * 0.03; g.lineCap = 'round'; g.beginPath(); g.moveTo(-u * 0.03, H * 0.34); g.quadraticCurveTo(W * 0.18, H * 0.08, W * 0.42, H * 0.1); g.stroke(); dots(g, W * 0.5, H * 0.26, 90, ['#ffa8c5', '#ff8cb2', '#ffc4d8'], u * 0.012, u * 0.032, 11); dots(g, W, H, 70, ['#ff9dbd', '#ffbdd3'], u * 0.006, u * 0.014, 23, 0.85); },
  laut(g, W, H, u) { sky(g, W, H, ['#a9dcf5', '#e8f9fd']); circle(g, W * 0.78, H * 0.2, u * 0.09, '#fff2a8'); cloud(g, W * 0.25, H * 0.2, u * 0.065); g.fillStyle = '#1f9bb4'; g.fillRect(0, H * 0.56, W, H); [0.62, 0.69, 0.76].forEach((y, i) => hill(g, W, H, H * y, u * 0.03, ['#35adc4', '#58c1d3', '#8ad6e0'][i])); hill(g, W, H, H * 0.84, u * 0.05, '#f3d9a0'); },
  royal(g, W, H, u) { sky(g, W, H, ['#2c376e', '#141a3a']); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#ffffff10' : '#00000026'; g.fillRect(i * W / 12, 0, W / 12, H); } for (let x = 0; x <= W; x += W / 6) circle(g, x, -u * 0.02, W / 11, '#8a1f35'); g.fillStyle = '#d9b44a'; g.fillRect(0, H - u * 0.05, W, u * 0.012); dots(g, W, H, 40, ['#f2d67a'], u * 0.003, u * 0.01, 5, 0.9); },
  jdm(g, W, H, u) { sky(g, W, H, ['#d4f5e2', '#ffffff']); circle(g, W * 0.76, H * 0.26, u * 0.14, '#ff8a6a55'); shape(g, [[W * 0.05, H * 0.64], [W * 0.38, H * 0.28], [W * 0.46, H * 0.28], [W * 0.82, H * 0.64]], '#57a57d'); shape(g, [[W * 0.31, H * 0.36], [W * 0.38, H * 0.28], [W * 0.46, H * 0.28], [W * 0.53, H * 0.36], [W * 0.47, H * 0.34], [W * 0.42, H * 0.39], [W * 0.37, H * 0.34]], '#ffffff'); g.fillStyle = '#9fd9b8'; g.fillRect(0, H * 0.64, W, H); g.fillStyle = '#3d4a44'; g.fillRect(0, H * 0.76, W, H); for (let x = 0, i = 0; x < W; x += u * 0.08, i++) { g.fillStyle = i % 2 ? '#ffffff' : '#0f8a4b'; g.fillRect(x, H * 0.74, u * 0.08, u * 0.035); } g.fillStyle = '#fff'; for (let x = 0; x < W; x += u * 0.2) g.fillRect(x, H * 0.89, u * 0.11, u * 0.018); },
  hewan(g, W, H, u) { sky(g, W, H, ['#ffd1e6', '#fff3f8']); ['#ff9db5', '#ffd08a', '#fff09a', '#b9ecb0', '#b8d8ff', '#d9c2ff'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = u * 0.028; g.beginPath(); g.arc(W / 2, H * 0.72, W * 0.46 - i * u * 0.028, Math.PI, 0); g.stroke(); }); cloud(g, W * 0.12, H * 0.62, u * 0.08, '#fff'); cloud(g, W * 0.88, H * 0.62, u * 0.08, '#fff'); hill(g, W, H, H * 0.74, u * 0.1, '#c8ecaa'); hill(g, W, H, H * 0.86, u * 0.06, '#a9dc88'); dots(g, W, H, 0, ['#fff'], 1, 1, 1); const r = random(9); for (let i = 0; i < 26; i++) { const x = r() * W, y = H * (0.82 + r() * 0.16); [0, 1, 2, 3, 4].forEach(p => circle(g, x + Math.cos(p * 1.257) * u * 0.014, y + Math.sin(p * 1.257) * u * 0.014, u * 0.011, i % 2 ? '#ff86b6' : '#fff')); circle(g, x, y, u * 0.008, '#ffd23f'); } },
  dino(g, W, H, u) { sky(g, W, H, ['#ffd9a0', '#f4f6c8']); shape(g, [[W * 0.58, H * 0.7], [W * 0.73, H * 0.33], [W * 0.82, H * 0.33], [W, H * 0.7]], '#8a5a3c'); shape(g, [[W * 0.73, H * 0.33], [W * 0.82, H * 0.33], [W * 0.84, H * 0.39], [W * 0.8, H * 0.37], [W * 0.775, H * 0.43], [W * 0.75, H * 0.37], [W * 0.72, H * 0.38]], '#ff6a2b'); [0, 1, 2].forEach(i => circle(g, W * (0.775 + i * 0.025), H * (0.27 - i * 0.06), u * (0.035 + i * 0.012), '#8d8d8daa')); hill(g, W, H, H * 0.68, u * 0.14, '#8fbd4c'); hill(g, W, H, H * 0.8, u * 0.1, '#5d9234'); palm(g, W * 0.09, H * 0.88, u * 0.3, '#2f6b27'); palm(g, W * 0.94, H * 0.94, u * 0.24, '#24561f'); hill(g, W, H, H * 0.92, u * 0.05, '#3f7326'); },
  hero(g, W, H, u) { sky(g, W, H, ['#1c4fc0', '#6fb0ff']); rays(g, W, H, W / 2, H * 0.78, '#ffffff26'); city(g, W, H * 0.8, H, '#17255f', '#ffe027', 17); g.fillStyle = '#0e1844'; g.fillRect(0, H * 0.88, W, H); [[0.1, 0.12], [0.86, 0.1], [0.72, 0.26], [0.22, 0.3]].forEach(([x, y]) => sparkle(g, W * x, H * y, u * 0.035, '#ffe027')); },
  gta(g, W, H, u) { sky(g, W, H, ['#3b1766', '#c23f7e', '#ff9a56']); circle(g, W / 2, H * 0.6, u * 0.28, '#ffd36b'); for (let i = 0; i < 6; i++) { g.fillStyle = '#d9577a'; g.fillRect(0, H * 0.6 + i * u * 0.035, W, u * 0.006 + i * u * 0.002); } city(g, W, H * 0.78, H * 0.8, '#2a1644', '#ffcf6e', 31); palm(g, W * 0.1, H, u * 0.52, '#160b26'); palm(g, W * 0.92, H, u * 0.44, '#160b26'); },
  stroberi(g, W, H, u) { sky(g, W, H, ['#ffdbe0', '#fff6ef']); cloud(g, W * 0.2, H * 0.18, u * 0.065, '#fff'); cloud(g, W * 0.8, H * 0.28, u * 0.05, '#fff'); hill(g, W, H, H * 0.72, u * 0.1, '#a6d67c'); hill(g, W, H, H * 0.84, u * 0.07, '#79b956'); const r = random(41); for (let i = 0; i < 22; i++) { const x = r() * W, y = H * (0.8 + r() * 0.17), s = u * (0.018 + r() * 0.016); shape(g, [[x, y + s * 1.4], [x - s, y], [x - s * 0.7, y - s * 0.6], [x, y - s * 0.3], [x + s * 0.7, y - s * 0.6], [x + s, y]], '#e5323f'); shape(g, [[x, y - s * 0.2], [x - s * 0.7, y - s * 0.8], [x, y - s * 0.6], [x + s * 0.7, y - s * 0.8]], '#2f8a35'); } dots(g, W, H, 40, ['#ffffff'], u * 0.004, u * 0.01, 13, 0.9, 0.6); },
  rally(g, W, H, u) { sky(g, W, H, ['#8fc4f5', '#e6f2ff']); cloud(g, W * 0.75, H * 0.16, u * 0.065); shape(g, [[0, H * 0.66], [W * 0.22, H * 0.34], [W * 0.4, H * 0.6], [W * 0.62, H * 0.28], [W, H * 0.66]], '#7388a6'); shape(g, [[W * 0.62, H * 0.28], [W * 0.55, H * 0.37], [W * 0.61, H * 0.36], [W * 0.65, H * 0.4], [W * 0.7, H * 0.36]], '#fff'); hill(g, W, H, H * 0.68, u * 0.06, '#6b9c52'); [0.05, 0.13, 0.22, 0.8, 0.9, 0.97].forEach((x, i) => pine(g, W * x, H * (0.73 + (i % 3) * 0.025), u * 0.12, '#25664a')); shape(g, [[W * 0.4, H * 0.7], [W * 0.56, H * 0.7], [W * 0.98, H], [W * 0.05, H]], '#b9864f'); dots(g, W, H * 0.12, 0, ['#000'], 1, 1, 1); const r = random(3); for (let i = 0; i < 60; i++) circle(g, W * (0.15 + r() * 0.72), H * (0.82 + r() * 0.18), u * (0.003 + r() * 0.012), '#8f6234'); },
  proyek(g, W, H, u) { sky(g, W, H, ['#bfe0f7', '#fff6cf']); cloud(g, W * 0.7, H * 0.17, u * 0.065); city(g, W, H * 0.72, H * 0.7, '#c9bf9a', '#fff2b8', 53); g.strokeStyle = '#d99a00'; g.lineWidth = u * 0.022; g.beginPath(); g.moveTo(W * 0.14, H * 0.74); g.lineTo(W * 0.14, H * 0.14); g.lineTo(W * 0.5, H * 0.14); g.moveTo(W * 0.14, H * 0.08); g.lineTo(W * 0.42, H * 0.14); g.moveTo(W * 0.14, H * 0.08); g.lineTo(W * 0.14, H * 0.14); g.stroke(); g.lineWidth = u * 0.005; g.beginPath(); g.moveTo(W * 0.44, H * 0.14); g.lineTo(W * 0.44, H * 0.3); g.stroke(); g.fillStyle = '#e0572c'; g.fillRect(W * 0.405, H * 0.3, W * 0.07, u * 0.05); g.fillStyle = '#d9a24a'; g.fillRect(0, H * 0.74, W, H); hill(g, W, H, H * 0.8, u * 0.04, '#c08a35'); for (let x = -u, i = 0; x < W + u; x += u * 0.09, i++) shape(g, [[x, H], [x + u * 0.09, H - u * 0.07], [x + u * 0.18, H - u * 0.07], [x + u * 0.09, H]], i % 2 ? '#1f1a0a' : '#ffc400'); },
  barbie(g, W, H, u) { sky(g, W, H, ['#ff9ad2', '#ffe3f3']); const castle = (x, y, w, h) => { g.fillStyle = '#ffffffcc'; g.fillRect(x - w / 2, y - h, w, h + u); shape(g, [[x - w * 0.7, y - h], [x, y - h - w * 1.4], [x + w * 0.7, y - h]], '#e0218a'); circle(g, x, y - h - w * 1.45, w * 0.1, '#ffd23f'); circle(g, x, y - h * 0.6, w * 0.2, '#ff8cc9'); }; castle(W * 0.16, H * 0.74, u * 0.09, u * 0.24); castle(W * 0.27, H * 0.74, u * 0.12, u * 0.16); castle(W * 0.84, H * 0.74, u * 0.09, u * 0.26); castle(W * 0.73, H * 0.74, u * 0.12, u * 0.15); hill(g, W, H, H * 0.76, u * 0.08, '#ff8cc9'); hill(g, W, H, H * 0.87, u * 0.06, '#ff6fba'); const r = random(77); for (let i = 0; i < 38; i++) sparkle(g, r() * W, r() * H * 0.72, u * (0.008 + r() * 0.022), '#ffffff'); }
};
const STYLES = { pemandangan: '🏞️ Pemandangan tema', stiker: '✨ Stiker tema', studio: '📸 Studio foto', polos: '🟦 Warna polos' };
const artCache = new Map();
async function themeArt(theme) {
  if (!artCache.has(theme)) {
    const art = STICKERS[theme];
    artCache.set(theme, (async () => ({ vars: App.themeVars(theme), images: art ? await Promise.all([art.bg, art.left, art.right].map(App.loadImage)) : [] }))());
  }
  return artCache.get(theme);
}
async function renderBackdrop(theme, style, W, H) {
  const { vars, images: [tile, left, right] } = await themeArt(theme);
  const c = el('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), u = Math.min(W, H);
  if (style === 'pemandangan') {
    (SCENES[theme] || SCENES.modern)(g, W, H, u);
    if (left) g.drawImage(left, u * 0.02, H - u * 0.2, u * 0.28, u * 0.168);
    if (right) g.drawImage(right, W - u * 0.3, H - u * 0.2, u * 0.28, u * 0.168);
  } else if (style === 'stiker') {
    sky(g, W, H, [vars.bg, STICKERS[theme] ? vars.head2 : vars.panel]);
    if (tile) {
      const size = u * 0.9;
      g.globalAlpha = 0.75;
      for (let y = 0; y < H; y += size) for (let x = 0; x < W; x += size) g.drawImage(tile, x, y, size, size);
      g.globalAlpha = 1;
    } else for (let y = u * 0.08; y < H; y += u * 0.17) for (let x = u * 0.08; x < W; x += u * 0.17) sparkle(g, x, y, u * 0.03, vars.accent + '66');
  } else if (style === 'studio') {
    g.fillStyle = vars.accent; g.fillRect(0, 0, W, H);
    const light = g.createRadialGradient(W / 2, H * 0.38, u * 0.05, W / 2, H * 0.45, Math.max(W, H) * 0.72);
    light.addColorStop(0, '#ffffffe6'); light.addColorStop(0.55, '#ffffff66'); light.addColorStop(1, '#00000055');
    g.fillStyle = light; g.fillRect(0, 0, W, H);
  } else { g.fillStyle = vars.bg; g.fillRect(0, 0, W, H); }
  return c;
}

/* ---------- Editor ---------- */
const state = {
  source: null, pixels: null, base: null, erase: null, keep: null, method: null,
  tool: 'geser', scale: 1, dx: 0, dy: 0, onApply: null, backdrop: null, cut: null, silhouette: null, run: 0
};
document.body.insertAdjacentHTML('beforeend', `
<div class="screen" id="bgEditor" hidden>
  <div class="screen-bar"><b>🪄 Ganti Latar Foto</b><button type="button" class="btn" id="bgClose">✕ Tutup</button></div>
  <div class="studio-body">
    <div class="studio-preview">
      <div class="bg-wrap">
        <canvas id="bgCanvas" aria-label="Pratinjau foto dengan latar baru"></canvas>
        <div id="bgBusy" role="status" hidden></div>
      </div>
    </div>
    <div class="studio-side">
      <div class="two">
        <button type="button" class="btn primary" id="bgAuto">🤖 Potong otomatis</button>
        <button type="button" class="btn" id="bgPlain">🎯 Latar polos</button>
      </div>
      <label class="check"><input type="checkbox" id="bgDetail"> Mode detail untuk rambut & tubuh (unduhan lebih besar)</label>
      <p class="note left" id="bgHint">Pilih cara memotong. <b>Potong otomatis</b> mengenali orang. <b>Latar polos</b> untuk foto berlatar satu warna, tanpa unduhan.</p>
      <div id="bgAfter" class="stack" hidden>
        <div class="two">
          <label class="field">Tema latar<select id="bgTheme" class="btn"></select></label>
          <label class="field">Jenis latar<select id="bgStyle" class="btn"></select></label>
        </div>
        <label class="field"><span id="bgCutLabel">Ketegasan potongan</span><input type="range" id="bgCut" min="5" max="95" value="50"></label>
        <label class="field">Kelembutan tepi<input type="range" id="bgSoft" min="1" max="45" value="14"></label>
        <label class="field">Ukuran orang<input type="range" id="bgSize" min="40" max="150" value="100"></label>
        <div class="tabs" id="bgTools">
          <button type="button" class="btn" data-tool="geser">✋ Geser</button>
          <button type="button" class="btn" data-tool="hapus">🧽 Hapus</button>
          <button type="button" class="btn" data-tool="pulih">🖌️ Pulihkan</button>
        </div>
        <label class="field">Ukuran kuas<input type="range" id="bgBrush" min="1" max="12" value="4"></label>
        <label class="check"><input type="checkbox" id="bgOutline"> Tepi putih seperti stiker</label>
        <label class="check"><input type="checkbox" id="bgShadow" checked> Bayangan lembut</label>
        <button type="button" class="btn" id="bgReset">↺ Kembalikan hasil potong awal</button>
        <button type="button" class="btn primary" id="bgApply">✓ Pakai foto ini</button>
        <button type="button" class="btn" id="bgSave">⬇️ Simpan gambar</button>
      </div>
    </div>
  </div>
</div>
<input type="file" id="bgFile" accept="image/*" hidden>`);

const view = $('bgCanvas');
const names = [...$('menuOverlay').ownerDocument.querySelectorAll('#theme option')].map(o => [o.value, o.textContent]);
$('bgTheme').innerHTML = names.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
$('bgStyle').innerHTML = Object.entries(STYLES).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');

/* mask akhir -> potongan orang transparan */
function buildCut() {
  const { width: W, height: H } = state.source;
  const t = $('bgCut').value / 100, soft = $('bgSoft').value / 100;
  const lookup = new Uint8Array(256);
  const low = t - soft, span = Math.max(0.02, soft * 2);
  for (let i = 0; i < 256; i++) {
    // hasil "latar polos" sudah tegas; slider ketegasan mengatur kepekaannya, bukan ambang ini
    const x = Math.min(1, Math.max(0, state.method === 'polos' ? i / 255 : (i / 255 - low) / span));
    lookup[i] = Math.round(x * x * (3 - 2 * x) * 255);
  }
  const image = new ImageData(new Uint8ClampedArray(state.pixels.data), W, H);
  for (let i = 0; i < state.base.length; i++) {
    const alpha = lookup[state.base[i]] * (255 - state.erase[i]) / 255;
    image.data[i * 4 + 3] = Math.max(alpha, state.keep[i]);
  }
  state.cut ||= el('canvas');
  state.cut.width = W; state.cut.height = H;
  state.cut.getContext('2d').putImageData(image, 0, 0);
  state.silhouette = null;
}
function silhouette() {
  if (state.silhouette) return state.silhouette;
  const c = el('canvas');
  c.width = state.cut.width; c.height = state.cut.height;
  const g = c.getContext('2d');
  g.drawImage(state.cut, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  return (state.silhouette = c);
}
/* skala berpusat di tengah-bawah agar orang tetap "berdiri" saat diperkecil */
function drawSubject(g, W, H) {
  g.save();
  g.translate(W / 2 + state.dx, H + state.dy);
  g.scale(state.scale, state.scale);
  g.translate(-W / 2, -H);
  if ($('bgOutline').checked) {
    const r = Math.max(4, Math.min(W, H) * 0.012);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) g.drawImage(silhouette(), Math.cos(a) * r, Math.sin(a) * r);
  }
  if ($('bgShadow').checked) { g.shadowColor = '#00000066'; g.shadowBlur = Math.min(W, H) * 0.025; g.shadowOffsetY = Math.min(W, H) * 0.008; }
  g.drawImage(state.cut, 0, 0);
  g.restore();
}
function paint() {
  if (!state.source) return;
  const { width: W, height: H } = state.source;
  if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
  const g = view.getContext('2d');
  g.clearRect(0, 0, W, H);
  if (!state.base) { g.drawImage(state.source, 0, 0); return; }
  if (state.backdrop) g.drawImage(state.backdrop, 0, 0);
  drawSubject(g, W, H);
}
let queued = false, dirtyCut = false;
function update(cutChanged) {
  dirtyCut ||= cutChanged;
  if (queued) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    if (!state.base) return;
    if (dirtyCut) { buildCut(); dirtyCut = false; }
    paint();
  }, 30);
}
async function updateBackdrop() {
  if (!state.source) return;
  const run = state.run;
  const canvas = await renderBackdrop($('bgTheme').value, $('bgStyle').value, state.source.width, state.source.height);
  if (run === state.run) { state.backdrop = canvas; paint(); }
}
function busy(message) {
  $('bgBusy').hidden = !message;
  $('bgBusy').textContent = message || '';
  ['bgAuto', 'bgPlain', 'bgApply', 'bgSave'].forEach(id => { $(id).disabled = !!message; });
}
async function setResult(base, method) {
  state.base = base; state.method = method;
  state.erase = new Uint8Array(base.length); state.keep = new Uint8Array(base.length);
  $('bgAfter').hidden = false;
  $('bgSoft').closest('label').hidden = method === 'polos';
  $('bgCutLabel').textContent = method === 'polos' ? 'Kepekaan warna latar' : 'Ketegasan potongan';
  buildCut();
  await updateBackdrop();
  paint();
  const covered = base.reduce((n, v) => n + (v > 127 ? 1 : 0), 0) / base.length;
  $('bgHint').textContent = covered < 0.02 || covered > 0.97
    ? '⚠️ Orang sulit dipisahkan dari latar. Coba cara lain, geser slider, atau rapikan dengan kuas.'
    : 'Rapikan bila perlu: 🧽 Hapus membuang sisa latar, 🖌️ Pulihkan mengembalikan bagian yang terpotong. ✋ Geser memindahkan orangnya.';
}
function choosePlain() {
  const { width: W, height: H } = state.source;
  if (state.method !== 'polos') $('bgCut').value = 35;
  setResult(plainMask(state.pixels, W, H, Number($('bgCut').value)), 'polos');
}
const CONSENT_KEY = 'familyTree.aiConsent';
async function chooseAuto() {
  const kind = $('bgDetail').checked ? 'detail' : 'cepat';
  if (!App.storage.get(CONSENT_KEY + kind)) {
    if (!confirm(`Potong otomatis perlu mengunduh komponen AI satu kali dari cdn.jsdelivr.net dan huggingface.co${kind === 'detail' ? ' (mode detail berukuran lebih besar)' : ''}.\n\nFoto diproses di perangkat ini; aplikasi tidak mengunggah foto Anda. Lanjutkan?`)) return;
  }
  const run = state.run;
  busy('🤖 Menyiapkan AI dan memotong latar… pemakaian pertama bisa agak lama.');
  try {
    let timer;
    const mask = await Promise.race([
      runModel(state.source, kind),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('waktu habis')), 90000); })
    ]).finally(() => clearTimeout(timer));
    if (run !== state.run) return;
    App.storage.set(CONSENT_KEY + kind, '1');
    if (state.method !== 'ai') $('bgCut').value = 50;
    await setResult(scaleMask(mask, state.source.width, state.source.height), 'ai');
  } catch (e) {
    console.warn('Potong otomatis gagal:', e);
    if (run === state.run) {
      $('bgHint').textContent = '⚠️ Potong otomatis gagal dijalankan. Periksa internet (diperlukan saat pertama kali), perbarui browser, atau pakai 🎯 Latar polos.';
      toast('Potong otomatis gagal dijalankan.');
    }
  } finally { if (run === state.run) busy(''); }
}

function open(source, options = {}) {
  state.run++;
  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const work = el('canvas');
  work.width = Math.round(source.width * scale); work.height = Math.round(source.height * scale);
  const g = work.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, work.width, work.height);
  g.drawImage(source, 0, 0, work.width, work.height);
  Object.assign(state, { source: work, pixels: g.getImageData(0, 0, work.width, work.height), base: null, method: null, backdrop: null, silhouette: null, scale: 1, dx: 0, dy: 0, onApply: options.onApply || null });
  $('bgTheme').value = App.state.theme;
  $('bgStyle').value = 'pemandangan';
  $('bgSize').value = 100; $('bgCut').value = 50; $('bgSoft').value = 14;
  $('bgAfter').hidden = true;
  $('bgApply').style.display = state.onApply ? '' : 'none';
  $('bgHint').textContent = 'Pilih cara memotong. "Potong otomatis" mengenali orang. "Latar polos" untuk foto berlatar satu warna, tanpa unduhan.';
  setTool('geser');
  busy('');
  $('bgEditor').hidden = false;
  paint();
}
function close() {
  state.run++;
  $('bgEditor').hidden = true;
  Object.assign(state, { source: null, pixels: null, base: null, erase: null, keep: null, cut: null, silhouette: null, backdrop: null, onApply: null });
}
function setTool(tool) {
  state.tool = tool;
  [...$('bgTools').children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
  view.style.cursor = tool === 'geser' ? 'grab' : 'crosshair';
}
$('bgTools').addEventListener('click', e => { const tool = e.target.closest('[data-tool]')?.dataset.tool; if (tool) setTool(tool); });

/* Kuas: koordinat layar -> koordinat foto asli (memperhitungkan posisi & ukuran orang) */
function brushAt(point) {
  const { width: W, height: H } = state.source;
  const cx = (point.x - W / 2 - state.dx) / state.scale + W / 2;
  const cy = (point.y - H - state.dy) / state.scale + H;
  const radius = Math.max(3, Math.min(W, H) * $('bgBrush').value / 100) / state.scale;
  const erase = state.tool === 'hapus';
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(H - 1, Math.ceil(cy + radius)); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(W - 1, Math.ceil(cx + radius)); x++) {
      const d = Math.hypot(x - cx, y - cy) / radius;
      if (d > 1) continue;
      const power = Math.round(255 * Math.min(1, (1 - d) / 0.3));
      const i = y * W + x, add = erase ? state.erase : state.keep, other = erase ? state.keep : state.erase;
      add[i] = Math.max(add[i], power);
      other[i] = Math.min(other[i], 255 - power);
    }
  }
}
let dragging = null;
const pointOf = e => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left) * view.width / r.width, y: (e.clientY - r.top) * view.height / r.height }; };
view.addEventListener('pointerdown', e => {
  if (!state.base || dragging) return;
  e.preventDefault();
  try { view.setPointerCapture(e.pointerId); } catch (err) { /* diabaikan */ }
  dragging = { id: e.pointerId, last: pointOf(e) };
  if (state.tool !== 'geser') { brushAt(dragging.last); update(true); }
});
view.addEventListener('pointermove', e => {
  if (!dragging || e.pointerId !== dragging.id || !state.base) return;
  const now = pointOf(e), last = dragging.last;
  if (state.tool === 'geser') { state.dx += now.x - last.x; state.dy += now.y - last.y; update(false); }
  else {
    const steps = Math.max(1, Math.ceil(Math.hypot(now.x - last.x, now.y - last.y) / 6));
    for (let i = 1; i <= steps; i++) brushAt({ x: last.x + (now.x - last.x) * i / steps, y: last.y + (now.y - last.y) * i / steps });
    update(true);
  }
  dragging.last = now;
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => view.addEventListener(type, e => { if (dragging?.id === e.pointerId) dragging = null; }));

$('bgAuto').onclick = chooseAuto;
$('bgPlain').onclick = choosePlain;
$('bgTheme').addEventListener('change', updateBackdrop);
$('bgStyle').addEventListener('change', updateBackdrop);
$('bgCut').addEventListener('input', () => { if (state.method !== 'polos') update(true); });
$('bgCut').addEventListener('change', () => {
  if (state.method !== 'polos') return;
  const { width: W, height: H } = state.source;
  state.base = plainMask(state.pixels, W, H, Number($('bgCut').value));   // koreksi kuas tetap dipertahankan
  update(true);
});
$('bgSoft').addEventListener('input', () => update(true));
$('bgSize').addEventListener('input', () => { state.scale = $('bgSize').value / 100; update(false); });
['bgOutline', 'bgShadow'].forEach(id => $(id).addEventListener('change', () => update(false)));
$('bgReset').onclick = () => {
  state.erase.fill(0); state.keep.fill(0); state.dx = state.dy = 0; state.scale = 1; $('bgSize').value = 100;
  update(true);
};
function result() {
  if (dirtyCut) { buildCut(); dirtyCut = false; }
  paint();
  const c = el('canvas');
  c.width = view.width; c.height = view.height;
  c.getContext('2d').drawImage(view, 0, 0);
  return c;
}
$('bgApply').onclick = () => {
  if (!state.base || !state.onApply) return;
  const out = result(), apply = state.onApply;
  close();
  apply(out);
};
$('bgSave').onclick = () => {
  if (!state.base) return;
  result().toBlob(blob => { if (blob) { App.download(blob, `foto-latar-${$('bgTheme').value}.jpg`); toast('Gambar disimpan di folder unduhan.'); } }, 'image/jpeg', 0.93);
};
$('bgClose').onclick = close;
addEventListener('keydown', e => {
  if ($('bgEditor').hidden) return;
  if (e.key === 'Escape') close();
  e.stopImmediatePropagation();   // jangan sampai menutup form atau membatalkan perubahan pohon
}, true);

/* ---------- Sambungan ke form anggota, Studio, dan menu Fitur ---------- */
$('btnBg').onclick = () => App.photoForBackground().then(source => { if (source) open(source, { onApply: App.useBackgroundPhoto() }); });
$('sBg').onclick = () => {
  const item = window.Studio.activeItem();
  if (!item) return toast('Pilih foto dulu.');
  open(item.original || item.canvas, { onApply: canvas => window.Studio.replacePhoto(item, canvas) });
};
$('bgFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file), image = await App.loadImage(url);
  URL.revokeObjectURL(url);
  if (image) open(image); else toast('Foto tidak bisa dibaca.');
});

window.Background = { open, engine, plainMask, personMask, renderBackdrop, pickFile: () => $('bgFile').click() };
})();
