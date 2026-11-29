# 🌳 Family Tree Builder

Halaman pembuat silsilah keluarga. Cukup satu file `index.html`, tanpa instalasi.

## Fitur

- Susun pohon dari satu kotak: tambah ke atas, bawah, kiri, dan kanan.
- Tombol **+** langsung membuat kotak kosong. Foto, nama, posisi, dan tahun bisa diisi belakangan.
- Pilihan **2 pasang Kakek–Nenek** (pihak Ayah dan pihak Ibu).
- **Foto dummy** siluet untuk kotak tanpa foto. Bentuknya mengikuti posisi (kakek, nenek, ayah, ibu, anak, bayi), warna dan aksesorinya mengikuti tema. Bila posisi tidak menunjukkan jenisnya (misalnya "Anak" atau "Adik"), siluet bisa dipilih di form **Edit**.
- Menyimpan **beberapa keluarga** (Keluarga A, B, C, dan seterusnya).
- Tema umum: Klasik, Modern, Gelap, Alam, Sakura, Laut, Royal.
- Tema anak: Mobil JDM, Binatang, Dinosaurus, Super Hero, Tim GTA, Stroberi, Mobil Rally, Konstruksi, Barbie.
- Unduh **PDF** (A4, A3, ukuran penuh) atau **PNG**.
- Tampilan untuk desktop maupun HP.

## Upload ke GitHub Pages

1. **Ekstrak** file ZIP terlebih dahulu. GitHub tidak mengekstraknya secara otomatis.
2. Buat repository baru di GitHub.
3. Pilih **Add file → Upload files**, tarik `index.html` dan `README.md` (serta `.nojekyll` bila terlihat), lalu **Commit changes**. `index.html` harus berada di folder paling luar repository.
4. Buka **Settings → Pages**. Pada *Source* pilih **Deploy from a branch**, branch **main**, folder **/ (root)**, lalu **Save**.
5. Tunggu beberapa menit. Alamatnya: `https://NAMA-USER.github.io/NAMA-REPO/`

`.nojekyll` bersifat opsional.

Untuk memperbarui versi lama, unggah `index.html` yang baru ke repository yang sama. Data keluarga di browser tetap ada selama alamat situsnya tidak berubah. Sebagai jaga-jaga, simpan cadangan dulu.

## Cara pakai

| Aksi | Caranya |
|---|---|
| Tambah orang tua / kakek-nenek | Tekan **+** di atas, lalu pilih |
| Tambah anak | Tekan **+** di bawah |
| Tambah pasangan / saudara | Tekan **+** di kiri atau kanan, lalu pilih |
| Isi data | Tekan **✎** atau klik 2× pada kotak |
| Hapus kotak | Tekan **✕** |
| Pindahkan kotak | Tarik kotaknya |
| Geser / zoom | Tarik latar belakang, scroll mouse, atau cubit di HP |
| Ganti judul | Klik judul di bagian atas |
| Ganti tema | Menu tema di bagian atas |
| Batalkan perubahan | **Undo** atau Ctrl+Z (berlaku untuk keluarga yang sedang dibuka) |
| Unduh | Tombol **Unduh** |

### Di HP

- Ketuk kotak, lalu pakai bar tombol di bawah layar: **Ortu, Anak, Kiri, Kanan, Edit, Hapus**.
- Geser dengan satu jari, cubit dengan dua jari untuk zoom.
- Untuk memindahkan kotak: ketuk dulu sampai terpilih, lalu tarik.

## Beberapa keluarga

Tekan tombol **📁 Keluarga**:

| Aksi | Caranya |
|---|---|
| Buat keluarga baru | Ketik namanya, lalu **＋ Buat** |
| Pindah keluarga | Tekan nama keluarga di daftar |
| Ganti nama | Buka keluarganya, lalu klik judul di bagian atas |
| Duplikat | Tombol **⧉** |
| Hapus | Tombol **🗑** (tidak bisa di-Undo) |
| Kosongkan pohon | **Kosongkan pohon yang dibuka** |

Setiap keluarga punya judul, keterangan, tema, dan pohon sendiri.

## Penyimpanan dan cadangan

Data tersimpan otomatis **hanya di browser yang dipakai**, tidak ikut terunggah ke GitHub. Menghapus data situs di browser akan menghapus semua keluarga, jadi simpan cadangan secara rutin.

Kapasitas penyimpanan browser terbatas (umumnya sekitar 5 MB), terutama terpakai oleh foto. Jika penuh, muncul peringatan.

Di menu **Keluarga**, bagian **Cadangan file**:

- **Simpan keluarga yang dibuka:** satu file `.json` untuk keluarga itu.
- **Simpan semua keluarga:** file `data.json` berisi semua keluarga.
- **Buka file cadangan:** isi file ditambahkan sebagai keluarga baru, tanpa menimpa keluarga yang sudah diisi. Membuka file yang sama dua kali menghasilkan dua salinan.

### Menampilkan silsilah ke pengunjung website

Unggah `data.json` ke repository, satu folder dengan `index.html`.

- Nama file harus persis `data.json`. Jika browser menamainya `data (1).json`, ganti namanya dulu.
- Browser yang sudah punya data sendiri tetap menampilkan data lokalnya. Untuk melihat isi `data.json` terbaru, gunakan jendela samaran (incognito).
- Editan pengunjung tidak mengubah data di GitHub.

> **Perhatian privasi:** situs GitHub Pages umumnya dapat dibuka siapa saja. Jika `data.json` diunggah, nama, tahun lahir, dan foto **semua keluarga di dalamnya** bisa dilihat publik. Pastikan anggota keluarga tidak keberatan.

## Catatan

- Font tema anak diambil dari Google Fonts. Tanpa internet, halaman memakai font bawaan perangkat.
- Stiker digambar di dalam file ini, tanpa memakai logo atau karakter resmi merek mana pun.
