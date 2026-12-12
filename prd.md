# PRD: Pelacak Keuangan & Portofolio Pribadi

| | |
|---|---|
| Pemilik & pengguna | Jagad Raya (satu pengguna) |
| Status | Draf 3, 11 Desember 2026 |
| Platform | Aplikasi web, nyaman dipakai di HP dan laptop |
| Bahasa & mata uang | Bahasa Indonesia, Rupiah sebagai mata uang utama |

## 1. Ringkasan

Aplikasi web pribadi untuk mencatat pemasukan dan pengeluaran dari semua rekening, lalu menggabungkannya dengan nilai emas yang dimiliki sehingga total kekayaan bersih terlihat di satu tempat. Data masuk terutama lewat impor e-statement, jadi pencatatan manual hanya perlu untuk uang tunai dan koreksi.

Aplikasi ini harus bisa menjawab tiga pertanyaan:

1. Bulan ini uang saya habis untuk apa?
2. Berapa total kekayaan bersih saya, dan naik atau turun?
3. Emas saya untung atau rugi berapa?

## 2. Masalah yang diselesaikan

Uang tersebar di beberapa bank, e-wallet, kartu kredit, dan simpanan emas. Menjumlahkan semua mutasi begitu saja memberi angka yang salah, karena uang yang hanya berpindah antar rekening sendiri ikut terhitung sebagai pengeluaran.

Contoh satu bulan:

| Mutasi | Nominal | Benar-benar pengeluaran? |
|---|---:|---|
| Belanja dengan kartu kredit | Rp 2.400.000 | Ya |
| Belanja dengan GoPay | Rp 350.000 | Ya |
| Bayar tagihan kartu kredit | Rp 3.000.000 | Tidak, melunasi utang sendiri |
| Top up GoPay | Rp 500.000 | Tidak, pindah rekening |
| Beli emas | Rp 2.000.000 | Tidak, berubah jadi aset |
| **Jumlah semua mutasi keluar** | **Rp 8.250.000** | |
| **Pengeluaran sebenarnya** | **Rp 2.750.000** | |

Membedakan pengeluaran dari perpindahan uang adalah syarat utama aplikasi ini. Contoh di atas dipakai sebagai kasus uji.

## 3. Tujuan dan ukuran keberhasilan

| Tujuan | Ukuran |
|---|---|
| Pencatatan tidak merepotkan | Impor semua e-statement satu bulan selesai dalam 10 menit |
| Angka bisa dipercaya | Saldo tiap rekening cocok dengan saldo akhir e-statement, selisih Rp 0 |
| Tidak perlu mengategorikan berulang | Setelah 3 bulan, minimal 85% transaksi impor terkategori otomatis |
| Tidak ada transaksi ganda | Impor berkas yang sama dua kali menghasilkan 0 transaksi baru |

### Di luar cakupan

- Banyak pengguna, pendaftaran publik, atau berbagi dengan keluarga
- Koneksi langsung ke bank atau menyimpan PIN dan kata sandi bank
- Melakukan transfer atau jual beli emas dari aplikasi
- Aset selain emas (saham, reksa dana, kripto, obligasi, properti) untuk sementara
- Laporan pajak, saran investasi, dan aplikasi HP native
- PDF hasil pindai atau foto (butuh OCR)

## 4. Aturan bisnis inti

Aturan ini berlaku di seluruh aplikasi. Jika fitur lain bertentangan, aturan ini yang menang.

1. **Ada empat jenis transaksi:** pemasukan, pengeluaran, transfer, dan penyesuaian saldo. Hanya pemasukan dan pengeluaran yang masuk laporan arus kas.
2. **Transfer tidak memengaruhi arus kas.** Ini mencakup pindah antar rekening, top up e-wallet, tarik tunai (ke rekening "Tunai"), dan bayar kartu kredit.
3. **Kartu kredit adalah utang.** Pengeluaran dicatat saat belanja, bukan saat tagihan dibayar.
4. **Membeli emas bukan pengeluaran, menjualnya bukan pemasukan.** Uang hanya berubah bentuk. Untung atau ruginya terlihat di portofolio.
5. **Pengembalian dana mengurangi pengeluaran** di kategori asalnya, bukan menambah pemasukan.
6. **Biaya admin dan biaya transfer adalah pengeluaran**, dipisah dari nominal transfernya.
7. **Saldo rekening = saldo awal + semua mutasi.** Saldo tidak pernah diketik langsung; selisih dikoreksi lewat transaksi penyesuaian.
8. **Kekayaan bersih = saldo kas + nilai emas − utang.** Angka historis dihitung ulang dari transaksi dan riwayat harga, sehingga koreksi data lama otomatis memperbaiki grafik.

## 5. Fitur

Kolom **Fase** menunjukkan urutan pengerjaan (lihat bagian 9).

### 5.1 Rekening

| ID | Kebutuhan | Fase |
|---|---|:-:|
| AKN-1 | Tambah, ubah, dan arsipkan rekening berjenis bank, e-wallet, tunai, kartu kredit, atau pinjaman | 1 |
| AKN-2 | Setiap rekening punya nama, institusi, 4 digit terakhir nomor, saldo awal, dan tanggal saldo awal | 1 |
| AKN-3 | Daftar rekening menampilkan saldo saat ini dan tanggal transaksi terakhir | 1 |
| AKN-4 | Rekening yang sudah punya transaksi hanya bisa diarsipkan; riwayatnya tetap masuk laporan | 1 |
| AKN-5 | Rekening bermata uang asing, dikonversi ke Rupiah di laporan | 3 |

### 5.2 Transaksi

| ID | Kebutuhan | Fase |
|---|---|:-:|
| TRX-1 | Catat transaksi manual: tanggal, rekening, nominal, jenis, kategori, catatan | 1 |
| TRX-2 | Catat transfer sekali isi, otomatis membentuk sisi keluar dan masuk | 1 |
| TRX-3 | Cari dan saring menurut teks, tanggal, rekening, kategori, jenis, dan nominal | 1 |
| TRX-4 | Ubah kategori atau jenis banyak transaksi sekaligus | 1 |
| TRX-5 | Pecah satu transaksi ke beberapa kategori; jumlah pecahan harus sama dengan nominal asli | 2 |
| TRX-6 | Tag bebas, misalnya `liburan-bali`, untuk laporan lintas kategori | 3 |

**Kriteria terima:** transaksi manual bisa dicatat dari HP dalam 15 detik. Dua sisi transfer selalu diubah atau dihapus bersama.

### 5.3 Kategori dan aturan otomatis

| ID | Kebutuhan | Fase |
|---|---|:-:|
| KAT-1 | Kategori dua tingkat (induk dan anak), bisa ditambah, diubah, digabung, dan diarsipkan | 1 |
| KAT-2 | Aturan otomatis, misalnya deskripsi memuat `GOFOOD` → Makan > Pesan antar. Bisa dibatasi rekening dan rentang nominal | 1 |
| KAT-3 | Setelah mengubah kategori, tawarkan "buat aturan dari transaksi ini" dan tampilkan transaksi lama yang akan ikut berubah sebelum diterapkan | 1 |
| KAT-4 | Aturan punya urutan prioritas; yang pertama cocok dipakai. Kategori yang dipilih manual tidak pernah ditimpa | 1 |

Transaksi tanpa aturan yang cocok masuk "Belum dikategorikan". Transaksi itu tetap dihitung dalam laporan dan jumlahnya terlihat di dasbor.

<details>
<summary>Kategori bawaan</summary>

**Pengeluaran**
- Makan: bahan makanan, makan di luar, pesan antar, kopi & jajan
- Transportasi: bensin, ojek & taksi online, transportasi umum, parkir & tol, servis kendaraan
- Rumah: sewa/KPR, listrik, air, internet & pulsa, perabot
- Belanja: pakaian, elektronik, kebutuhan harian
- Kesehatan: dokter & obat, asuransi, olahraga
- Hiburan: langganan, liburan, hobi
- Keluarga & sosial: keluarga, hadiah, donasi & zakat
- Pendidikan: kursus, buku
- Keuangan: biaya admin, bunga & denda, pajak
- Investasi (untuk beli emas, pakai jenis "Beli emas" supaya tidak terhitung sebagai pengeluaran)

**Pemasukan**
- Gaji, bonus & THR, pekerjaan lepas, bunga, dividen & kupon, hadiah, lain-lain, reimburse

</details>

### 5.4 Impor e-statement

| ID | Kebutuhan | Fase |
|---|---|:-:|
| IMP-1 | Impor PDF dan Excel e-statement, termasuk yang berkata sandi, lewat pembaca khusus tiap bank | 1 |
| IMP-2 | Impor CSV dan Excel dari bank mana pun dengan memetakan kolom sendiri; pemetaan tersimpan per rekening | 1 |
| IMP-3 | Pratinjau sebelum simpan: baris baru, duplikat, dugaan transfer, dan usulan kategori. Semuanya bisa diubah | 1 |
| IMP-4 | Deteksi transaksi ganda | 1 |
| IMP-5 | Pencocokan saldo awal, mutasi, dan saldo akhir | 1 |
| IMP-6 | Deteksi transfer antar rekening sendiri | 1 |
| IMP-7 | Riwayat impor; satu impor bisa dibatalkan seluruhnya | 1 |
| IMP-8 | Peringatan jika ada periode e-statement yang terlewat | 2 |
| IMP-9 | Unggah beberapa berkas sekaligus | 2 |

**Alur**

```mermaid
flowchart LR
    A[Pilih berkas] --> B[Baca di browser]
    B --> C[Cek saldo]
    C --> D[Cek duplikat, transfer, kategori]
    D --> E[Tinjau]
    E --> F[Simpan]
```

Berkas dibaca **di browser**. Hanya hasil bacaannya yang dikirim ke server. Dengan begitu berkas asli dan kata sandinya tidak pernah meninggalkan perangkat.

**Pencocokan saldo (IMP-5).** Saldo awal + mutasi harus sama dengan saldo akhir di e-statement. Jika tidak cocok, tampilkan selisihnya. Impor tetap bisa disimpan setelah dikonfirmasi, dan rekeningnya ditandai "belum cocok". Berkas yang tidak memuat saldo ditandai "tidak bisa dicek".

**Duplikat (IMP-4).** Baris dikelompokkan menurut rekening + tanggal + nominal + deskripsi yang sudah dirapikan, lalu jumlahnya dibandingkan dengan yang sudah tersimpan. Hanya kelebihannya yang dianggap baru. Contoh: e-statement berisi 2 kali parkir Rp 5.000 di hari yang sama dan baru 1 yang tersimpan, maka 1 ditambahkan.

Dua kasus meminta keputusan saya:
- Tanggal dan nominal sama tetapi deskripsi berbeda, misalnya versi PDF dan CSV
- Mirip transaksi manual: nominal sama, selisih tanggal maksimal 3 hari. Jika digabung, kategori dan catatan manual dipertahankan

**Transfer (IMP-6).** Usulkan pasangan bila nominal sama, arah berlawanan, rekening berbeda, dan selisih tanggal maksimal 3 hari. Jika ada lebih dari satu kandidat, saya yang memilih. Transfer yang pasangannya belum diimpor boleh disimpan dan dipasangkan belakangan.

**Kriteria terima**
- Mengimpor berkas yang sama dua kali menambah 0 transaksi.
- Dua berkas yang periodenya tumpang tindih tidak menghasilkan transaksi ganda.
- Kata sandi salah atau format tidak dikenal menampilkan pesan jelas dan tidak menyimpan apa pun.
- Penyimpanan berhasil semua atau gagal semua; tidak ada impor setengah jadi.
- Membatalkan impor mengembalikan data seperti sebelumnya, termasuk transaksi manual yang sempat digabung.

### 5.5 Dasbor dan laporan

| ID | Kebutuhan | Fase |
|---|---|:-:|
| DSH-1 | Ringkasan bulan: pemasukan, pengeluaran, selisih, rasio tabungan, dan perbandingan dengan bulan lalu | 1 |
| DSH-2 | Pengeluaran per kategori, bisa dirinci ke subkategori | 1 |
| DSH-3 | Tren pemasukan dan pengeluaran 12 bulan | 1 |
| DSH-4 | Daftar yang perlu ditindaklanjuti: belum dikategorikan, saldo belum cocok, transfer tanpa pasangan | 1 |
| DSH-5 | Grafik kekayaan bersih dan komposisinya | 2 |
| DSH-6 | Tanggal awal bulan bisa diatur mengikuti tanggal gajian | 2 |

**Kriteria terima:** setiap angka bisa diklik untuk melihat transaksi penyusunnya, dan jumlahnya persis sama. Rasio tabungan = (pemasukan − pengeluaran) ÷ pemasukan; tampil "–" bila tidak ada pemasukan.

### 5.6 Portofolio emas

Untuk sementara portofolio hanya berisi emas. Aset lain ditambahkan nanti jika dibutuhkan.

| ID | Kebutuhan | Fase |
|---|---|:-:|
| PRT-1 | Catat simpanan emas, fisik maupun digital, beserta merek dan tempat simpannya | 2 |
| PRT-2 | Catat posisi awal, beli, dan jual dalam gram, dengan harga per gram dan biaya | 2 |
| PRT-3 | Tampilkan total gram, harga rata-rata, nilai sekarang, serta untung/rugi yang belum dan sudah direalisasi | 2 |
| PRT-4 | Isi harga emas per gram secara manual; riwayatnya tersimpan | 2 |
| PRT-5 | Hubungkan beli/jual dengan mutasi rekening agar uangnya tidak terhitung dua kali | 2 |
| PRT-6 | Imbal hasil tahunan (XIRR) | 3 |

Nilai emas memakai **harga jual kembali (buyback)**, karena itulah uang yang benar-benar diterima jika dijual hari ini.

**Perhitungan** memakai metode harga rata-rata. Biaya beli menambah modal dan biaya jual mengurangi hasil. Kasus uji dengan harga contoh:

| Kejadian | Hitungan | Hasil |
|---|---|---:|
| Beli 10 gram @ Rp 2.000.000, biaya Rp 50.000 | Modal Rp 20.050.000 | Rata-rata Rp 2.005.000/gram |
| Jual 4 gram @ Rp 2.100.000, tanpa biaya | Rp 8.400.000 − Rp 8.020.000 | Untung terealisasi Rp 380.000 |
| Sisa 6 gram, buyback Rp 2.080.000 | Rp 12.480.000 − Rp 12.030.000 | Untung belum terealisasi Rp 450.000 |

**Kriteria terima**
- Menjual melebihi gram yang dimiliki pada tanggal itu ditolak.
- Nilai emas selalu disertai tanggal harga terakhir yang dipakai.

### 5.7 Anggaran dan pengingat

| ID | Kebutuhan | Fase |
|---|---|:-:|
| BGT-1 | Anggaran bulanan per kategori beserta sisa dan persentase terpakai | 3 |
| BGT-2 | Tanda saat anggaran mencapai 80% dan 100% | 3 |
| BGT-3 | Kenali langganan dan tagihan rutin dari riwayat | 3 |
| BGT-4 | Target tabungan, misalnya dana darurat, beserta kemajuannya | 3 |

### 5.8 Akun dan data

| ID | Kebutuhan | Fase |
|---|---|:-:|
| SYS-1 | Login satu pengguna dengan kata sandi dan kode autentikator; tidak ada halaman pendaftaran | 1 |
| SYS-2 | Ekspor transaksi ke CSV dan seluruh data ke JSON | 1 |
| SYS-3 | Tombol sembunyikan nominal, untuk saat dibuka di tempat umum | 2 |
| SYS-4 | Tema terang, gelap, atau ikuti sistem (lihat 6.2) | 1 |

## 6. Halaman dan desain

### 6.1 Halaman

| Alamat | Isi |
|---|---|
| `/login` | Masuk |
| `/` | Dasbor |
| `/transaksi` | Daftar, pencarian, dan pencatatan |
| `/impor`, `/impor/[id]` | Impor baru dan riwayat; rincian satu impor |
| `/rekening`, `/rekening/[id]` | Daftar dan rincian rekening |
| `/portofolio`, `/portofolio/[id]` | Ringkasan dan rincian emas (Fase 2) |
| `/anggaran` | Anggaran dan target (Fase 3) |
| `/pengaturan` | Kategori, aturan, tampilan, keamanan, ekspor |

### 6.2 Desain

Gaya SaaS modern: bersih, banyak ruang kosong, dan angka jadi pusat perhatian.

**Tata letak**

```text
┌──────────────┬──────────────────────────────────────────────────────┐
│ Logo         │  Dasbor     ‹ Des 2026 ›     [Cari ⌘K] [+ Tambah]    │
│              ├──────────────────────────────────────────────────────┤
│ Dasbor       │ ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌────────┐ │
│ Transaksi    │ │ Pemasukan │ │Pengeluaran│ │ Selisih   │ │ Rasio  │ │
│ Impor        │ │ 15.000.000│ │  2.750.000│ │ 12.250.000│ │ 81,7%  │ │
│ Rekening     │ └───────────┘ └───────────┘ └───────────┘ └────────┘ │
│ Portofolio   │ ┌─────────────────────────────┐ ┌──────────────────┐ │
│ Anggaran     │ │ Tren 12 bulan               │ │ Per kategori     │ │
│              │ └─────────────────────────────┘ └──────────────────┘ │
│ Pengaturan   │ ┌─────────────────────────────┐ ┌──────────────────┐ │
│ Tema ◐       │ │ Transaksi terbaru           │ │ Perlu tindakan   │ │
└──────────────┴─┴─────────────────────────────┴─┴──────────────────┴─┘
```

- **Laptop:** sidebar kiri yang bisa diciutkan; isi maksimal 1.280 px.
- **HP:** sidebar diganti navigasi bawah berisi Dasbor, Transaksi, tombol Tambah, Impor, dan Lainnya. Tabel menjadi daftar, kartu tersusun dua kolom.
- Menu fitur yang belum dibuat tidak ditampilkan.

**Tema**

- Tiga pilihan: terang, gelap, dan ikuti sistem (bawaan). Pilihan diingat di tiap perangkat.
- Halaman tidak boleh berkedip putih saat dibuka di mode gelap.
- Grafik, form, dan pratinjau impor harus terbaca di kedua tema.

**Warna**

| Peran | Terang | Gelap |
|---|---|---|
| Latar halaman | `#FAFAFA` | `#09090B` |
| Kartu | `#FFFFFF` | `#18181B` |
| Garis tepi | `#E4E4E7` | `#27272A` |
| Teks utama | `#18181B` | `#FAFAFA` |
| Teks sekunder | `#71717A` | `#A1A1AA` |
| Aksen: tombol, tautan, menu aktif | `#2563EB` | `#60A5FA` |
| Teks di atas tombol aksen | `#FFFFFF` | `#09090B` |
| Positif: pemasukan, untung | `#15803D` | `#4ADE80` |
| Negatif: rugi, lewat anggaran, galat | `#DC2626` | `#F87171` |
| Peringatan | `#B45309` | `#FBBF24` |

Semua warna teks di atas memenuhi kontras WCAG AA pada latar halaman dan kartu. Komponen memakai nama peran, bukan kode warna langsung.

**Aturan tampilan**

- Pengeluaran biasa memakai warna teks utama dengan tanda minus. Merah hanya untuk hal yang perlu perhatian, supaya daftar transaksi tidak penuh warna merah.
- Warna selalu disertai tanda +/−, ikon, atau label.
- Huruf Geist (sudah terpasang). Nominal rata kanan dengan lebar angka seragam.
- Kartu memakai garis tepi tipis dan sudut 12 px, tanpa bayangan tebal. Animasi singkat dan mati jika sistem meminta gerakan dikurangi.
- Setiap halaman punya tampilan saat memuat, kosong, dan gagal. Tampilan kosong memberi langkah berikutnya, misalnya "Impor e-statement pertama".
- Format nominal `Rp 1.250.000`, tanggal `11 Des 2026`.

**Kriteria terima:** semua halaman diperiksa di lebar 375 px dan 1.440 px, pada tema terang dan gelap. Semua fungsi utama bisa dipakai dengan keyboard, dan area sentuh di HP minimal 44 px.

## 7. Model data

| Tabel | Isi utama |
|---|---|
| `accounts` | nama, jenis, institusi, 4 digit terakhir, mata uang, saldo awal + tanggal, status arsip |
| `transactions` | rekening, tanggal, nominal (minus = keluar), jenis, kategori, deskripsi asli, catatan, asal (manual/impor), batch impor, grup transfer, penanda beli/jual emas |
| `transaction_splits` | transaksi, kategori, nominal |
| `categories` | nama, induk, jenis (masuk/keluar), status arsip |
| `category_rules` | prioritas, syarat teks/rekening/nominal, kategori tujuan |
| `import_batches` | rekening, hash berkas, periode, saldo awal & akhir, status cocok, waktu |
| `import_templates` | rekening, pemetaan kolom CSV/Excel |
| `gold_holdings` | nama, merek, fisik/digital, tempat simpan (Fase 2) |
| `gold_trades` | simpanan emas, tanggal, jenis, gram, total harga, biaya, transaksi kas terkait (Fase 2) |
| `gold_prices` | simpanan emas, tanggal, harga buyback per gram (Fase 2) |
| `fx_rates` | mata uang, tanggal, kurs ke Rupiah |
| `app_settings` | pengaturan umum, misalnya tanggal awal bulan |
| `budgets` | kategori, bulan, nominal |

Ketentuan:
- Nominal disimpan sebagai `numeric(20,2)` karena bunga bank bisa memuat sen; berat emas `numeric(18,4)` gram. Jangan pernah menghitung uang dengan `float`.
- Tanggal transaksi disimpan sebagai `DATE` tanpa jam. Zona waktu aplikasi Asia/Jakarta.
- Deskripsi asli dari bank tidak pernah diubah, supaya deteksi duplikat dan aturan tetap konsisten.

## 8. Teknis

### 8.1 Teknologi

| Bagian | Pilihan | Alasan |
|---|---|---|
| Aplikasi | Next.js 16.5, React 19, Tailwind 4 | Sudah terpasang |
| Database | Supabase (PostgreSQL) + Drizzle ORM | Cocok untuk data relasional; Drizzle mendukung penyimpanan semua-atau-gagal untuk impor |
| Login | Supabase Auth | Satu paket dengan database; kode autentikator tersedia di paket gratis |
| Baca PDF | pdf.js di Web Worker | Berjalan di browser dan mendukung PDF berkata sandi |
| Baca Excel/CSV | SheetJS, Papa Parse | SheetJS dipasang dari sumber resminya; versi di npm tertinggal dan punya celah keamanan |
| Tampilan | Komponen sendiri dengan Tailwind | Kebutuhannya sederhana, jadi tidak perlu pustaka komponen dan grafik |
| Uji | Vitest dengan Postgres tertanam (PGlite) | Hitungan dan pembaca e-statement wajib diuji otomatis |
| Hosting | Vercel + Supabase, wilayah Singapura | Minim perawatan |

### 8.2 Ketentuan implementasi

- Baca panduan di `node_modules/next/dist/docs/` sebelum menulis kode. Yang paling relevan: `app/guides/authentication-with-cache-components.md` dan `app/guides/data-security.md`.
- `cacheComponents` aktif di proyek ini. **Data keuangan tidak boleh masuk cache bersama (`use cache`)**; muat saat diminta, di dalam `<Suspense>`.
- Semua akses data lewat satu Data Access Layer yang memeriksa sesi. Pemeriksaan di `proxy.ts` hanya lapis pertama.
- Tema dipasang lewat skrip kecil sebelum halaman digambar, sesuai `app/guides/preventing-flash-before-hydration.md`. `app/globals.css` bawaan perlu diganti karena baru mendukung tema sistem dan masih memakai Arial.
- Pembaca e-statement ditulis sebagai fungsi murni (teks masuk, transaksi keluar), satu berkas per bank.
- Server memvalidasi ulang semua data impor. Batas bawaan Server Action adalah 1 MB, jadi impor besar perlu penyesuaian batas.

**Supabase**

- Database hanya diakses dari server lewat Drizzle. Browser tidak pernah membaca tabel langsung.
- Data API dimatikan. Sebagai lapis kedua, RLS aktif di semua tabel tanpa kebijakan akses, sehingga kunci publik tidak bisa membaca apa pun.
- Aplikasi terhubung lewat transaction pooler dengan `prepare: false`. Migrasi memakai koneksi langsung atau session pooler.
- Tanpa Supabase, `npm run dev` berjalan dalam mode lokal: data di folder `.data/` dan login dilewati. Mode ini tidak pernah aktif di hasil build produksi.
- Pendaftaran dimatikan di pengaturan Supabase Auth; akun pemilik dibuat manual.
- Server memeriksa pengguna dengan `getClaims()`, bukan `getSession()`. Akses ditolak jika bukan akun pemilik atau belum lolos kode autentikator (`aal2`).
- Kunci rahasia dan alamat database hanya ada di environment variable server.

Mulai dari **paket gratis**. Batasannya per Desember 2026: database 500 MB, tanpa cadangan otomatis, dan proyek dijeda setelah 1 minggu tidak aktif. Paket Pro mulai $25/bulan sudah termasuk cadangan harian yang disimpan 7 hari.

### 8.3 Harga emas

Harga diisi manual di Fase 2. Pengambilan otomatis dipertimbangkan lagi jika ada sumber yang andal.

### 8.4 Keamanan dan privasi

- Aplikasi tidak menyimpan PIN atau kata sandi bank, kata sandi PDF, berkas e-statement asli, maupun nomor rekening lengkap.
- Data transaksi tidak dikirim ke layanan luar, termasuk AI.
- Nominal dan deskripsi transaksi tidak ditulis ke log.
- Percobaan login dibatasi. Cookie sesi `httpOnly` dan `secure`.
- E-statement asli tidak boleh masuk git; contoh untuk uji harus disamarkan.
- Database dicadangkan tiap minggu dengan tugas terjadwal `supabase db dump`, dienkripsi, dan disimpan di luar Supabase. Pemulihannya dicoba sebelum Fase 1 dianggap selesai.

### 8.5 Performa

Dengan 20.000 transaksi: dasbor tampil dalam 2 detik di jaringan 4G, pencarian dalam 500 ms, dan pratinjau e-statement 10 halaman dalam 5 detik.

## 9. Tahapan

| Fase | Isi | Selesai jika |
|---|---|---|
| **1. Arus kas** | Login, tema terang & gelap, rekening, transaksi, kategori, impor (1 bank PDF + CSV/Excel), dasbor, ekspor | E-statement 3 bulan terakhir terimpor, semua saldo cocok, dan contoh di bagian 2 menghasilkan Rp 2.750.000 |
| **2. Portofolio** | Emas, kekayaan bersih, PDF bank berikutnya | Total gram cocok dengan simpanan sebenarnya dan contoh di 5.6 lolos uji |
| **3. Anggaran** | Anggaran, tagihan rutin, target, XIRR, mata uang asing | Dipakai sebulan penuh tanpa kembali ke catatan lama |

Urutan kerja Fase 1: Supabase & login → kerangka tampilan & tema → rekening, kategori, transaksi → impor CSV/Excel → impor PDF → aturan & deteksi transfer → dasbor.

## 10. Risiko

| Risiko | Penanganan |
|---|---|
| Bank mengubah format PDF | Pencocokan saldo langsung mendeteksinya; CSV/Excel jadi jalur cadangan |
| Transfer salah dikenali | Selalu berupa usulan di pratinjau dan bisa dibatalkan |
| Harga emas lupa diperbarui | Tanggal harga terakhir selalu ditampilkan |
| Data hilang karena paket gratis tanpa cadangan | Cadangan mingguan terenkripsi dan ekspor JSON; naik ke Pro jika perlu |
| Proyek Supabase dijeda karena tidak aktif | Tugas harian kecil yang mengakses database |
| Cakupan melebar | Fase 2 dimulai hanya setelah Fase 1 benar-benar dipakai |

## 11. Pertanyaan terbuka

Pengerjaan bisa dimulai dengan asumsi di bawah. Pertanyaan 1 perlu dijawab sebelum membuat impor PDF.

| # | Pertanyaan | Asumsi sementara |
|:-:|---|---|
| 1 | Bank dan e-wallet apa saja yang dipakai, dan apa format e-statement-nya? | Mulai dari BCA (PDF); lainnya lewat CSV/Excel |
| 2 | Riwayat mau diimpor sejak kapan? | 12 bulan terakhir |
| 3 | Awal bulan ikut kalender atau tanggal gajian? | Kalender; bisa diubah di Fase 2 |
