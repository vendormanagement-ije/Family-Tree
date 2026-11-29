# Panduan: Isi Bersama dan Google Photos

## A. Isi Bersama (Google Apps Script + Google Drive)

Cukup dipasang **sekali** oleh pemilik. Anggota keluarga **tidak perlu** akun Google.

1. Buka https://script.google.com lalu **New project**. Beri nama, misalnya *Family Tree*.
2. Hapus isi `Code.gs`, tempel seluruh isi file [`Code.gs`](Code.gs), lalu **Save**.
3. Pada pilihan fungsi di atas, pilih **`siapkan`**, tekan **Run**.
   - Google meminta izin akses Drive dan koneksi keluar. Karena ini skrip buatan sendiri, muncul peringatan "belum diverifikasi": pilih **Advanced → Go to (nama proyek)**. Lanjutkan hanya untuk skrip yang Anda tempel sendiri.
4. Buka **Execution log**, salin **KODE ADMIN**. Simpan di tempat aman.
5. **Deploy → New deployment → Web app**
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
6. Salin **Web app URL** (berakhiran `/exec`).
7. Di aplikasi: buka keluarga yang ingin dibagikan → **✨ Fitur → ☁️ Isi Bersama** → isi URL dan kode admin → **Aktifkan isi bersama**.
8. Kirim **link untuk mengedit** atau **link untuk melihat** ke anggota keluarga secara pribadi.

### Memperbarui Code.gs
Tempel kode baru, lalu **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. URL tidak berubah.

### Cara kerja sinkron
- Otomatis: beberapa detik setelah Anda mengubah pohon, dan kira-kira tiap 25 detik saat aplikasi terbuka. Perubahan orang lain **tidak seketika**.
- Dua orang mengubah hal berbeda: keduanya digabung.
- Dua orang mengubah **isian yang sama** pada orang yang sama: yang tersinkron belakangan yang dipakai.
- Satu orang menghapus kotak yang sedang diubah orang lain: kotak yang diubah dipertahankan.
- Tanpa internet: perubahan disimpan di perangkat dan dikirim saat tersambung lagi.
- **Undo** dikosongkan setiap menerima perubahan dari orang lain.

### Keamanan
- URL web app bisa dipanggil siapa saja, tetapi semua perintah data ditolak tanpa kode yang benar.
- **Link undangan berisi kode akses.** Siapa pun yang memegangnya bisa masuk. Bila tersebar, pakai **Ganti kode**.
- Kode berlaku per keluarga, bukan per orang. Tidak ada catatan siapa mengubah apa.
- Anggota dengan kode edit bisa mengubah dan menghapus isi pohon. Simpan cadangan secara berkala (menu **📁 Keluarga**). Drive juga menyimpan riwayat versi `data.json` untuk sementara waktu.
- Foto disimpan sebagai file **privat** di folder `FamilyTree-Data` di Drive Anda. Jangan bagikan folder itu.
- Memakai kuota Drive akun Anda, dan tunduk pada kuota harian Apps Script: https://developers.google.com/apps-script/guides/services/quotas

## B. Google Photos (opsional)

> Google tidak mengizinkan aplikasi membaca seluruh pustaka atau album Anda. Yang bisa dilakukan: **Anda memilih foto**, lalu foto itu diputar atau dibingkai. Foto yang ditambahkan ke album sesudahnya tidak ikut otomatis, dan foto tidak disimpan setelah aplikasi ditutup.
>
> Cara tanpa persiapan: tombol **📁 Pilih foto**. Di banyak HP Android, pemilih file juga menampilkan Google Photos.

1. Buka https://console.cloud.google.com, buat proyek.
2. **APIs & Services → Library** → aktifkan **Google Photos Picker API**.
3. Atur **OAuth consent screen** (Google Auth Platform): tipe **External**, dan selama status *Testing* tambahkan email Anda sebagai **Test user**.
4. Tambahkan scope `https://www.googleapis.com/auth/photospicker.mediaitems.readonly`.
5. **Credentials → Create credentials → OAuth client ID → Web application**.
   - *Authorized JavaScript origins*: `https://NAMA-USER.github.io` (tanpa nama repository).
6. Salin **Client ID** (bukan client secret), tempel di **✨ Fitur → Slideshow dari Google Photos**.

**Perantara unduhan:** browser bisa memblokir pengunduhan file foto Google. Bila terjadi, aplikasi memakai Apps Script Anda (bagian A) sebagai perantara. Token Google sementara dikirim hanya ke skrip milik Anda dan tidak disimpan. Karena itu, pasang bagian A lebih dulu, dan isi kode admin dengan "Ingat" tercentang atau aktifkan Isi Bersama di perangkat itu.

Sebagai anggota yang bukan pemilik, jangan hubungkan Google Photos lewat skrip milik orang yang tidak Anda percayai.
