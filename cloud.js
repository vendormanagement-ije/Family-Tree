/* ===== ISI BERSAMA lewat Google Apps Script =====
   Pengaturan & kode akses disimpan terpisah dari data keluarga,
   sehingga tidak pernah ikut ke file cadangan, publikasi GitHub, atau link berbagi. */
(() => {
'use strict';
const App = window.App;
const { storage, el, toast } = App;
const $ = id => document.getElementById(id);
const OWNER_KEY = 'familyTree.cloudOwner';
const cloudKey = id => 'familyTree.cloud.' + id;
const SCRIPT_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;
const INTERVAL = 25000;

const readJson = key => { try { return JSON.parse(storage.get(key)); } catch (e) { return null; } };
const getConfig = id => readJson(cloudKey(id));
const setConfig = (id, cfg) => storage.set(cloudKey(id), JSON.stringify(cfg));
const owner = () => readJson(OWNER_KEY) || {};
const clone = value => JSON.parse(JSON.stringify(value));
const same = (a, b) => stable(a) === stable(b);
/* JSON dengan urutan kunci tetap, agar perbandingan tidak terpengaruh urutan */
function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
  return JSON.stringify(value);
}

async function api(url, payload) {
  let res;
  try {
    // text/plain agar browser tidak mengirim preflight yang ditolak Apps Script
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow' });
  } catch (e) { throw new Error('Tidak bisa menghubungi Apps Script. Periksa internet dan URL web app.'); }
  let body;
  try { body = await res.json(); } catch (e) { throw new Error('Balasan tidak dikenali. Pastikan deployment bertipe Web app dengan akses "Anyone".'); }
  if (!body.ok) throw new Error(body.error || 'Permintaan ditolak.');
  return body;
}

/* ---------- Foto dikirim terpisah, dikenali dari sidik SHA-256 ---------- */
const hashes = new Map(), photos = new Map();   // foto -> sidik, sidik -> foto
async function hashPhoto(photo) {
  if (!hashes.has(photo)) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(photo));
    const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    hashes.set(photo, hex);
    photos.set(hex, photo);
  }
  return hashes.get(photo);
}
async function toRemote(data) {
  const out = { title: data.title, subtitle: data.subtitle, theme: data.theme, people: [], links: clone(data.links) };
  for (const p of data.people) {
    out.people.push({ id: p.id, x: p.x, y: p.y, name: p.name, role: p.role, years: p.years, avatar: p.avatar || '', photo: p.photo ? 'ref:' + await hashPhoto(p.photo) : '' });
  }
  return out;
}
const refsOf = data => [...new Set((data?.people || []).map(p => p.photo).filter(r => /^ref:[a-f0-9]{64}$/.test(r)).map(r => r.slice(4)))];
async function fromRemote(remote, cfg) {
  const missing = refsOf(remote).filter(h => !photos.has(h));
  for (let i = 0; i < missing.length; i += 6) {
    const batch = missing.slice(i, i + 6);
    const res = await api(cfg.url, { action: 'getPhotos', spaceId: cfg.spaceId, code: cfg.code, hashes: batch });
    batch.forEach(h => {
      const photo = res.photos?.[h];
      if (!photo) throw new Error('Sebagian foto belum tersedia di server. Dicoba lagi nanti.');
      photos.set(h, photo); hashes.set(photo, h);
    });
  }
  const copy = clone(remote);
  copy.people.forEach(p => { p.photo = p.photo ? photos.get(p.photo.slice(4)) || '' : ''; });
  return App.sanitize(copy);
}
async function uploadPhotos(data, remote, cfg, code) {
  const known = new Set(refsOf(remote));
  for (const hash of refsOf(data).filter(h => !known.has(h))) {
    if (!photos.has(hash)) continue;
    await api(cfg.url, { action: 'putPhoto', spaceId: cfg.spaceId, code, hash, dataUrl: photos.get(hash) });
  }
}

/* ---------- Penggabungan tiga arah: base = versi terakhir yang sama-sama dilihat ---------- */
function merge(base, local, remote) {
  const pick = (b, l, r) => (same(l, b) ? r : l);
  const out = {};
  ['title', 'subtitle', 'theme'].forEach(k => { out[k] = pick(base[k], local[k], remote[k]); });
  const map = data => new Map(data.people.map(p => [p.id, p]));
  const b = map(base), l = map(local), r = map(remote);
  out.people = [];
  for (const id of new Set([...r.keys(), ...l.keys()])) {
    const was = b.get(id), mine = l.get(id), theirs = r.get(id);
    let person;
    if (same(mine, was)) person = theirs;                       // saya tidak mengubah
    else if (same(theirs, was)) person = mine;                  // mereka tidak mengubah
    else if (!mine || !theirs) person = mine || theirs;         // diubah vs dihapus: pertahankan yang diubah
    else {                                                      // keduanya mengubah: gabung per isian
      person = {};
      Object.keys({ ...theirs, ...mine }).forEach(k => { person[k] = was && same(mine[k], was[k]) ? theirs[k] : mine[k]; });
    }
    if (person) out.people.push({ ...person });
  }
  if (!out.people.length) return clone(remote);
  const key = x => `${x.type}|${x.a}|${x.b}`;
  const sets = [base, local, remote].map(d => new Map(d.links.map(x => [key(x), x])));
  const ids = new Set(out.people.map(p => p.id));
  out.links = [...new Set([...sets[2].keys(), ...sets[1].keys()])]
    .filter(k => (sets[1].has(k) !== sets[0].has(k) ? sets[1].has(k) : sets[2].has(k)))
    .map(k => sets[1].get(k) || sets[2].get(k))
    .filter(x => ids.has(x.a) && ids.has(x.b));
  // dua orang yang menambah kotak di tempat sama: geser agar tidak bertumpuk
  const placed = [];
  out.people.forEach(p => {
    while (placed.some(q => q.y === p.y && Math.abs(q.x - p.x) < 0.99)) p.x += 1;
    placed.push(p);
  });
  return out;
}

/* ---------- Sinkronisasi ---------- */
let busy = false, again = false, timer = null;
function status(text, kind = '') {
  const chip = $('cloudChip');
  chip.hidden = !getConfig(App.familyId);
  if (text !== null) { chip.textContent = text; chip.dataset.kind = kind; }
}
async function sync(manual = false) {
  const familyId = App.familyId, cfg = getConfig(familyId);
  if (!cfg || App.viewOnly) return;
  if (busy) { again = true; return; }
  if (App.isEditing) { if (manual) toast('Selesaikan dulu pengisian yang sedang terbuka.'); return; }
  if (!navigator.onLine) return status('☁️ Offline – akan dikirim nanti', 'warn');
  busy = true;
  status('☁️ Menyinkronkan…');
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const before = clone(App.state);
      const local = await toRemote(before);
      const changed = !cfg.base || !same(local, cfg.base);
      const res = await api(cfg.url, { action: 'pull', spaceId: cfg.spaceId, code: cfg.code, knownRev: cfg.base ? cfg.rev : 0 });
      cfg.role = res.role;
      const remote = res.unchanged ? cfg.base : res.data;
      const canEdit = res.role === 'edit';
      let result = remote;
      if (canEdit && changed && cfg.base) result = merge(cfg.base, local, remote);
      if (canEdit && !same(result, remote)) {
        await uploadPhotos(result, remote, cfg, cfg.code);
        const pushed = await api(cfg.url, { action: 'push', spaceId: cfg.spaceId, code: cfg.code, baseRev: res.rev, data: result });
        if (pushed.conflict) continue;   // ada yang menyimpan lebih dulu: gabungkan ulang
        res.rev = pushed.rev;
      }
      const full = same(result, local) ? null : await fromRemote(result, cfg);
      // pengguna mengubah sesuatu atau pindah keluarga selagi menunggu: ulangi nanti
      if (App.familyId !== familyId || App.isEditing || !same(await toRemote(App.state), local)) { again = true; break; }
      cfg.base = result; cfg.rev = res.rev; cfg.lastSync = Date.now();
      if (!getConfig(familyId)) break;   // sambungan diputus selagi berjalan
      setConfig(familyId, cfg);
      if (full) App.applyRemote(full);
      App.setLocked(!canEdit);
      status(canEdit ? '☁️ Tersinkron' : '☁️ Tersinkron (lihat saja)', 'ok');
      if (manual) toast('Data sudah yang terbaru.');
      break;
    }
  } catch (e) {
    status('⚠️ Gagal sinkron – ketuk untuk detail', 'error');
    $('cloudChip').title = e.message;
    if (manual) toast(e.message);
  }
  busy = false;
  if (again) { again = false; schedule(1500); }
}
function schedule(delay = 3500) {
  clearTimeout(timer);
  timer = setTimeout(() => sync(), delay);
}
function onFamily() {
  const cfg = getConfig(App.familyId);
  App.setLocked(cfg?.role === 'view');
  status(cfg ? '☁️ Menunggu sinkron' : null);
  if (cfg) schedule(300);
}

/* ---------- Dialog ---------- */
const inviteLink = (cfg, code) => {
  const text = btoa(JSON.stringify({ u: cfg.url, s: cfg.spaceId, c: code })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}#gabung=${text}`;   // bagian setelah # tidak dikirim ke server situs
};
function parseInvite(link) {
  const match = String(link).match(/#gabung=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  try {
    const { u, s, c } = JSON.parse(atob(match[1].replace(/-/g, '+').replace(/_/g, '/')));
    return SCRIPT_URL.test(u) && /^[a-f0-9]{16}$/.test(s) && /^[a-f0-9]{20,40}$/.test(c) ? { url: u, spaceId: s, code: c } : null;
  } catch (e) { return null; }
}

document.body.insertAdjacentHTML('beforeend', `
<div class="overlay" id="cloudOverlay">
  <div class="modal wide" role="dialog" aria-labelledby="cloudHeading">
    <h2 id="cloudHeading">☁️ Isi Bersama</h2>
    <p class="note" id="cloudInfo"></p>
    <div id="cloudConnected" class="stack">
      <button type="button" class="btn primary" id="cloudSync">🔄 Sinkronkan sekarang</button>
      <div id="cloudInvites" class="stack"></div>
      <button type="button" class="btn" id="cloudRotate">🔑 Ganti kode (cabut akses lama)</button>
      <button type="button" class="btn" id="cloudLeave">⏏️ Putuskan dari perangkat ini</button>
      <button type="button" class="btn danger" id="cloudDelete">🗑 Hapus data dari Google Drive</button>
    </div>
    <div id="cloudSetup" class="stack">
      <fieldset>
        <legend>Pemilik: bagikan keluarga yang sedang dibuka</legend>
        <label class="field">URL Web App Apps Script<input id="cloudUrl" autocomplete="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec"></label>
        <label class="field">Kode admin<input id="cloudAdmin" type="password" autocomplete="off" placeholder="dari log fungsi siapkan"></label>
        <label class="check"><input type="checkbox" id="cloudRemember"> Ingat kode admin di perangkat pribadi ini</label>
        <button type="button" class="btn primary" id="cloudCreate">☁️ Aktifkan isi bersama</button>
        <p class="note left">Belum punya URL? Ikuti <b>apps-script/PANDUAN.md</b> (sekali pasang, sekitar 10 menit).</p>
      </fieldset>
      <fieldset>
        <legend>Anggota: gabung memakai link undangan</legend>
        <input id="cloudInvite" class="text" autocomplete="off" placeholder="Tempel link undangan di sini" aria-label="Link undangan">
        <button type="button" class="btn" id="cloudJoin">➕ Gabung</button>
      </fieldset>
    </div>
    <div class="actions"><button type="button" class="btn" data-x>Tutup</button></div>
  </div>
</div>
<button type="button" id="cloudChip" hidden></button>`);
document.getElementById('stage').append($('cloudChip'));
const closeDialog = () => $('cloudOverlay').classList.remove('open');
$('cloudOverlay').querySelector('[data-x]').onclick = closeDialog;

function inviteRow(label, link) {
  const row = el('div', 'field');
  const line = el('div', 'linkrow');
  const input = el('input');
  input.readOnly = true; input.value = link; input.setAttribute('aria-label', label);
  const copy = el('button', 'btn', 'Salin');
  copy.type = 'button';
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast('Link disalin. Bagikan hanya ke anggota keluarga.'); }
    catch (e) { input.focus(); input.select(); toast('Salin manual: link sudah diblok.'); }
  };
  line.append(input, copy);
  row.append(el('span', '', label), line);
  return row;
}
function renderDialog(message) {
  const cfg = getConfig(App.familyId), mine = owner();
  $('cloudConnected').hidden = !cfg;
  $('cloudSetup').hidden = !!cfg;
  $('cloudInfo').textContent = message || (cfg
    ? `"${App.state.title}" tersambung ke Google Drive (${cfg.role === 'view' ? 'lihat saja' : 'bisa mengedit'}).${cfg.lastSync ? ' Sinkron terakhir: ' + new Date(cfg.lastSync).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : ''}`
    : 'Beberapa orang bisa mengisi pohon yang sama dari HP masing-masing. Foto disimpan privat di Google Drive pemilik.');
  if (!cfg) {
    $('cloudUrl').value = $('cloudUrl').value || mine.url || '';
    if (mine.adminCode) { $('cloudAdmin').value = mine.adminCode; $('cloudRemember').checked = true; }
    return;
  }
  const rows = [];
  if (cfg.editCode) rows.push(inviteRow('✏️ Link untuk MENGEDIT', inviteLink(cfg, cfg.editCode)));
  if (cfg.viewCode) rows.push(inviteRow('👁️ Link untuk MELIHAT saja', inviteLink(cfg, cfg.viewCode)));
  if (!cfg.isOwner) rows.push(el('p', 'note', 'Link undangan dibagikan oleh pemilik keluarga ini.'));
  else rows.push(el('p', 'note', 'Siapa pun yang memegang link bisa masuk. Kirim secara pribadi.'));
  $('cloudInvites').replaceChildren(...rows);
  ['cloudRotate', 'cloudDelete'].forEach(id => { $(id).style.display = cfg.isOwner ? '' : 'none'; });
}
function openDialog() {
  App.closeOverlays();
  App.flushSave();
  renderDialog();
  $('cloudOverlay').classList.add('open');
}

let working = false;
async function task(button, work) {
  if (working) return;
  working = true; button.disabled = true;
  try { await work(); } catch (e) { renderDialog('⚠️ ' + e.message); toast(e.message); }
  working = false; button.disabled = false;
}
function readOwnerForm() {
  const url = $('cloudUrl').value.trim() || owner().url || '', adminCode = $('cloudAdmin').value.trim() || owner().adminCode || '';
  if (!SCRIPT_URL.test(url)) throw new Error('URL harus berupa alamat Web App yang berakhiran /exec.');
  if (!adminCode) throw new Error('Isi kode admin.');
  storage.set(OWNER_KEY, JSON.stringify({ url, ...($('cloudRemember').checked ? { adminCode } : {}) }));
  return { url, adminCode };
}
/* kode admin tidak diingat: minta lagi saat diperlukan */
function askAdmin(cfg) {
  const code = $('cloudAdmin').value.trim() || owner().adminCode || prompt('Masukkan kode admin Apps Script:');
  if (!code) throw new Error('Kode admin diperlukan.');
  return { url: cfg.url, adminCode: code.trim() };
}

$('cloudCreate').onclick = e => task(e.currentTarget, async () => {
  const { url, adminCode } = readOwnerForm();
  if (!confirm(`Unggah "${App.state.title}" beserta fotonya ke Google Drive Anda untuk diisi bersama?`)) return;
  const familyId = App.familyId;
  const data = await toRemote(App.state);
  renderDialog('Membuat ruang di Google Drive…');
  const made = await api(url, { action: 'create', adminCode, data: { ...data, people: data.people.map(p => ({ ...p, photo: '' })) } });
  const cfg = { url, spaceId: made.spaceId, code: made.editCode, editCode: made.editCode, viewCode: made.viewCode, isOwner: true, role: 'edit', rev: made.rev, base: { ...data, people: data.people.map(p => ({ ...p, photo: '' })) } };
  setConfig(familyId, cfg);   // foto diunggah oleh sinkronisasi pertama
  await sync();
  renderDialog('✅ Isi bersama aktif. Salin link undangan di bawah.');
});
async function join(invite) {
  const res = await api(invite.url, { action: 'pull', spaceId: invite.spaceId, code: invite.code, knownRev: 0 });
  const joined = App.readIndex().list.find(f => getConfig(f.id)?.spaceId === invite.spaceId);
  if (joined) throw new Error(`Keluarga ini sudah tersambung di perangkat ini ("${joined.title}"). Buka lewat menu Keluarga.`);
  const cfg = { ...invite, role: res.role, rev: res.rev, base: res.data, isOwner: false, lastSync: Date.now() };
  const data = await fromRemote(res.data, cfg);
  const id = App.addAndOpen(data);
  if (!id) throw new Error('Penyimpanan perangkat penuh.');
  setConfig(id, cfg);
  closeDialog();
  onFamily();
  toast(res.role === 'view' ? 'Berhasil gabung (lihat saja).' : 'Berhasil gabung. Perubahan Anda tersinkron otomatis.');
}
$('cloudJoin').onclick = e => task(e.currentTarget, async () => {
  const invite = parseInvite($('cloudInvite').value);
  if (!invite) throw new Error('Link undangan tidak dikenali.');
  await join(invite);
  $('cloudInvite').value = '';
});
$('cloudSync').onclick = e => task(e.currentTarget, async () => { await sync(true); renderDialog(); });
function disconnect(id) {
  storage.remove(cloudKey(id));
  if (id === App.familyId) { App.setLocked(false); status(null); }
}
$('cloudLeave').onclick = () => {
  if (!confirm('Putuskan keluarga ini dari isi bersama di perangkat ini? Salinan lokal tetap ada, data di Drive tidak dihapus.')) return;
  disconnect(App.familyId);
  renderDialog('Sambungan diputus.');
};
$('cloudRotate').onclick = e => task(e.currentTarget, async () => {
  const id = App.familyId, cfg = getConfig(id);
  if (!confirm('Buat kode baru? Semua link undangan lama berhenti berfungsi.')) return;
  const admin = askAdmin(cfg);
  const res = await api(admin.url, { action: 'rotate', adminCode: admin.adminCode, spaceId: cfg.spaceId });
  setConfig(id, { ...getConfig(id), code: res.editCode, editCode: res.editCode, viewCode: res.viewCode });
  renderDialog('✅ Kode diganti. Kirim link yang baru ke anggota keluarga.');
});
$('cloudDelete').onclick = e => task(e.currentTarget, async () => {
  const id = App.familyId, cfg = getConfig(id);
  if (!confirm('Hapus keluarga ini dari Google Drive? Semua anggota tidak bisa sinkron lagi. File dipindahkan ke Sampah Drive.')) return;
  const admin = askAdmin(cfg);
  await api(admin.url, { action: 'remove', adminCode: admin.adminCode, spaceId: cfg.spaceId });
  disconnect(id);
  renderDialog('Data di Google Drive dipindahkan ke Sampah. Salinan di perangkat ini tetap ada.');
});
$('cloudChip').onclick = () => {
  const failed = $('cloudChip').dataset.kind === 'error';
  if (failed) toast($('cloudChip').title);
  sync(!failed);
};

/* Link undangan yang dibuka langsung */
async function openInvite() {
  const invite = parseInvite(location.hash);
  if (!invite) return;
  history.replaceState(null, '', location.pathname + location.search);   // jangan tinggalkan kode di alamat
  if (App.viewOnly) return;
  if (!confirm('Anda diundang untuk bergabung ke sebuah keluarga bersama. Gabung sekarang?\n\nLanjutkan hanya bila link ini dikirim oleh orang yang Anda kenal.')) return;
  try { await join(invite); } catch (e) { toast(e.message); }
}

addEventListener('ft:saved', () => { if (getConfig(App.familyId) && !busy) schedule(); });
addEventListener('ft:family', onFamily);
addEventListener('ft:dropped', e => storage.remove(cloudKey(e.detail)));
addEventListener('ft:ready', () => { onFamily(); openInvite(); });
addEventListener('hashchange', openInvite);
addEventListener('online', () => schedule(500));
document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(500); });
setInterval(() => { if (!document.hidden) sync(); }, INTERVAL);

window.Cloud = {
  open: openDialog, sync, merge, parseInvite,
  /* Dipakai studio.js untuk perantara Google Photos */
  proxyAccess() {
    const mine = owner();
    if (mine.url && mine.adminCode) return { url: mine.url, auth: { adminCode: mine.adminCode } };
    for (const id of [App.familyId, ...App.readIndex().list.map(f => f.id)]) {
      const cfg = getConfig(id);
      if (cfg && cfg.role === 'edit') return { url: cfg.url, auth: { spaceId: cfg.spaceId, code: cfg.code } };
    }
    return null;
  },
  api
};
})();
