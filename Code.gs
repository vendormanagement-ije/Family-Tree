/**
 * Family Tree – penyimpanan bersama di Google Drive.
 *
 * Pasang: lihat PANDUAN.md. Ringkasnya:
 *   1. Tempel file ini di https://script.google.com (proyek baru).
 *   2. Jalankan fungsi  siapkan  satu kali, izinkan akses, lalu catat KODE ADMIN dari log.
 *   3. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * Keamanan:
 *   - Setiap permintaan wajib membawa kode akses yang diperiksa di sini.
 *   - Hanya hash kode yang disimpan; kode asli tidak bisa dibaca ulang.
 *   - File di Drive tidak pernah dibagikan publik.
 */

var VERSION = 1;
var ROOT_NAME = 'FamilyTree-Data';
var MAX_DATA = 2000000;      // karakter JSON satu pohon (tanpa foto)
var MAX_PHOTO = 600000;      // karakter satu foto (data URL)
var MAX_PHOTOS = 2000;       // foto per keluarga
var MAX_SPACES = 100;

function siapkan() {
  var props = PropertiesService.getScriptProperties();
  rootFolder_();
  if (props.getProperty('adminHash')) {
    Logger.log('Sudah pernah disiapkan. Bila lupa KODE ADMIN, jalankan fungsi resetKodeAdmin.');
    return;
  }
  resetKodeAdmin();
}

function resetKodeAdmin() {
  var code = newCode_();
  PropertiesService.getScriptProperties().setProperty('adminHash', sha256_(code));
  Logger.log('KODE ADMIN (simpan baik-baik, jangan dibagikan): ' + code);
}

function doGet() {
  return json_({ ok: true, app: 'family-tree', version: VERSION });
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var handler = HANDLERS[body.action];
    if (!handler || !Object.prototype.hasOwnProperty.call(HANDLERS, body.action)) throw fail_('Perintah tidak dikenal.');
    var result = handler(body);
    result.ok = true;
    return json_(result);
  } catch (error) {
    return json_({ ok: false, error: error.expose ? error.message : 'Terjadi kesalahan di server: ' + error.message });
  }
}

var HANDLERS = {
  ping: function () { return { version: VERSION }; },

  /* Buat ruang keluarga baru. Hanya pemilik (kode admin). */
  create: function (body) {
    requireAdmin_(body);
    var text = checkData_(body.data);
    return locked_(function () {
      var props = PropertiesService.getScriptProperties();
      var count = Object.keys(props.getProperties()).filter(function (k) { return k.indexOf('space:') === 0; }).length;
      if (count >= MAX_SPACES) throw fail_('Jumlah keluarga bersama sudah mencapai batas.');
      var id = newCode_().slice(0, 16);
      var folder = rootFolder_().createFolder('keluarga-' + id);
      folder.createFolder('foto');
      var file = folder.createFile('data.json', text, 'application/json');
      var editCode = newCode_(), viewCode = newCode_();
      saveSpace_(id, { folderId: folder.getId(), fileId: file.getId(), editHash: sha256_(editCode), viewHash: sha256_(viewCode), rev: 1, photos: 0 });
      return { spaceId: id, editCode: editCode, viewCode: viewCode, rev: 1 };
    });
  },

  pull: function (body) {
    var access = requireAccess_(body, false);
    return locked_(function () {
      var space = getSpace_(body.spaceId);
      if (Number(body.knownRev) === space.rev) return { role: access.role, rev: space.rev, unchanged: true };
      return { role: access.role, rev: space.rev, data: readData_(space) };
    });
  },

  /* Ditolak bila pengirim belum melihat versi terbaru; aplikasi lalu menggabungkan dan mengirim ulang. */
  push: function (body) {
    requireAccess_(body, true);
    var text = checkData_(body.data);
    return locked_(function () {
      var space = getSpace_(body.spaceId);
      if (Number(body.baseRev) !== space.rev) return { conflict: true, rev: space.rev, data: readData_(space) };
      DriveApp.getFileById(space.fileId).setContent(text);
      space.rev += 1;
      saveSpace_(body.spaceId, space);
      return { rev: space.rev };
    });
  },

  putPhoto: function (body) {
    requireAccess_(body, true);
    var match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/.exec(String(body.dataUrl || ''));
    if (!match || body.dataUrl.length > MAX_PHOTO) throw fail_('Foto tidak valid atau terlalu besar.');
    if (sha256_(body.dataUrl) !== body.hash) throw fail_('Sidik foto tidak cocok.');
    return locked_(function () {
      var space = getSpace_(body.spaceId);
      var folder = photoFolder_(space);
      if (folder.getFilesByName(body.hash).hasNext()) return { saved: false };
      if (space.photos >= MAX_PHOTOS) throw fail_('Jumlah foto keluarga ini sudah mencapai batas.');
      folder.createFile(Utilities.newBlob(Utilities.base64Decode(match[2]), 'image/' + match[1], body.hash));
      space.photos += 1;
      saveSpace_(body.spaceId, space);
      return { saved: true };
    });
  },

  getPhotos: function (body) {
    requireAccess_(body, false);
    var folder = photoFolder_(getSpace_(body.spaceId));
    var photos = {};
    (body.hashes || []).slice(0, 8).forEach(function (hash) {
      if (!/^[a-f0-9]{64}$/.test(hash)) return;
      var files = folder.getFilesByName(hash);
      if (!files.hasNext()) return;
      var blob = files.next().getBlob();
      photos[hash] = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    });
    return { photos: photos };
  },

  /* Cabut akses lama: buat kode edit dan kode lihat yang baru. */
  rotate: function (body) {
    requireAdmin_(body);
    return locked_(function () {
      var space = getSpace_(body.spaceId);
      var editCode = newCode_(), viewCode = newCode_();
      space.editHash = sha256_(editCode);
      space.viewHash = sha256_(viewCode);
      saveSpace_(body.spaceId, space);
      return { editCode: editCode, viewCode: viewCode };
    });
  },

  /* Pindahkan ke Sampah Drive (masih bisa dipulihkan 30 hari). */
  remove: function (body) {
    requireAdmin_(body);
    return locked_(function () {
      var space = getSpace_(body.spaceId);
      DriveApp.getFolderById(space.folderId).setTrashed(true);
      PropertiesService.getScriptProperties().deleteProperty('space:' + body.spaceId);
      return {};
    });
  },

  /* Perantara unduhan foto Google Photos (server Google menolak diambil langsung dari browser). */
  googlePhoto: function (body) {
    if (body.adminCode) requireAdmin_(body); else requireAccess_(body, true);
    // hanya alamat foto milik Google, agar tidak bisa dipakai mengambil alamat lain
    if (!/^https:\/\/lh[0-9]+\.googleusercontent\.com\/[A-Za-z0-9_\-\/.=]+$/.test(String(body.url || ''))) throw fail_('Alamat foto tidak diizinkan.');
    var response = UrlFetchApp.fetch(body.url, { headers: { Authorization: 'Bearer ' + body.token }, muteHttpExceptions: true, followRedirects: false });
    if (response.getResponseCode() !== 200) throw fail_('Google Photos menolak unduhan (' + response.getResponseCode() + ').');
    var blob = response.getBlob();
    if (!/^image\//.test(blob.getContentType()) || blob.getBytes().length > 6000000) throw fail_('File bukan foto atau terlalu besar.');
    return { dataUrl: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
  }
};

/* ---------- Bantuan ---------- */
function fail_(message) { var e = new Error(message); e.expose = true; return e; }
function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
function newCode_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 28); }
function sha256_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function locked_(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return work(); } finally { lock.releaseLock(); }
}
function rootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('rootId');
  if (id) return DriveApp.getFolderById(id);
  var folder = DriveApp.createFolder(ROOT_NAME);
  props.setProperty('rootId', folder.getId());
  return folder;
}
function getSpace_(id) {
  var raw = /^[a-f0-9]{16}$/.test(String(id)) && PropertiesService.getScriptProperties().getProperty('space:' + id);
  if (!raw) throw fail_('Keluarga bersama tidak ditemukan atau kode salah.');
  return JSON.parse(raw);
}
function saveSpace_(id, space) { PropertiesService.getScriptProperties().setProperty('space:' + id, JSON.stringify(space)); }
function requireAdmin_(body) {
  var hash = PropertiesService.getScriptProperties().getProperty('adminHash');
  if (!hash || sha256_(body.adminCode || '') !== hash) throw fail_('Kode admin salah.');
}
function requireAccess_(body, needEdit) {
  var space = getSpace_(body.spaceId);
  var hash = sha256_(body.code || '');
  if (hash === space.editHash) return { role: 'edit' };
  if (hash === space.viewHash) {
    if (needEdit) throw fail_('Kode ini hanya untuk melihat.');
    return { role: 'view' };
  }
  throw fail_('Keluarga bersama tidak ditemukan atau kode salah.');
}
function checkData_(data) {
  if (!data || !Array.isArray(data.people) || !data.people.length || !Array.isArray(data.links)) throw fail_('Format data tidak valid.');
  var text = JSON.stringify(data);
  if (text.length > MAX_DATA) throw fail_('Data pohon terlalu besar.');
  if (data.people.some(function (p) { return p.photo && !/^ref:[a-f0-9]{64}$/.test(p.photo); })) throw fail_('Foto harus dikirim terpisah.');
  return text;
}
function readData_(space) { return JSON.parse(DriveApp.getFileById(space.fileId).getBlob().getDataAsString()); }
function photoFolder_(space) { return DriveApp.getFolderById(space.folderId).getFoldersByName('foto').next(); }
