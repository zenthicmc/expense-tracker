# Keuangan

Pelacak pemasukan, pengeluaran, dan portofolio pribadi. Rancangannya ada di [prd.md](prd.md).

## Coba di komputer sendiri

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Selama Supabase belum diatur, aplikasi berjalan dalam **mode lokal**: tanpa login, data disimpan di folder `.data/`. Hapus folder itu untuk mulai dari kosong.

Data mode lokal tidak ikut pindah ke Supabase, jadi pakai untuk mencoba saja.

## Pasang Supabase

1. Buat proyek di [supabase.com](https://supabase.com) dengan wilayah Singapura.
2. Di **Authentication**, matikan pendaftaran pengguna baru, lalu tambahkan satu pengguna dengan email dan kata sandi Anda.
3. Di pengaturan **API**, matikan **Data API**. Aplikasi ini tidak memakainya.
4. Salin `.env.example` menjadi `.env.local`, lalu isi. Karakter khusus di kata sandi database harus ditulis dalam bentuk URL, misalnya `@` menjadi `%40`.
5. Siapkan tabel, lalu jalankan:

   ```bash
   npm run db:migrate
   npm run dev
   ```

6. Masuk, lalu pindai kode QR dengan aplikasi autentikator.

## Pasang di Vercel

Isi semua variabel dari `.env.example` kecuali `DIRECT_URL`. `CRON_SECRET` diisi teks acak; tugas harian memakainya agar proyek Supabase gratis tidak dijeda.

## Perintah

| Perintah | Guna |
|---|---|
| `npm run dev` | Menjalankan aplikasi |
| `npm test` | Uji hitungan, impor, dan database |
| `npm run typecheck`, `npm run lint` | Pemeriksaan kode |
| `npm run db:generate` | Membuat migrasi setelah `db/schema.ts` berubah |
| `npm run db:migrate` | Menerapkan migrasi ke Supabase |

## Susunan kode

| Folder | Isi |
|---|---|
| `app/` | Halaman dan aksi server |
| `components/` | Tampilan |
| `db/` | Skema, migrasi, kategori bawaan |
| `lib/import/` | Pembaca e-statement, deteksi duplikat dan transfer |
| `lib/services/` | Semua akses data |
| `tests/` | Uji otomatis |

Simpan contoh e-statement asli di `samples-private/`; folder itu tidak ikut git.
