# Ulangan Online (anti-curang)

Website ulangan pilihan ganda untuk guru dan siswa, siap di-deploy ke Vercel.

- **Siswa** membuka halaman utama (`/`), lalu masuk dengan kode ujian, nama, dan NIS.
- **Guru** membuka `/guru`, login dengan password, membuat ujian, membuka/menutup ujian, dan melihat nilai serta catatan pelanggaran secara langsung.

## Fitur anti-curang
| Fitur | Cara kerja |
|---|---|
| Layar penuh wajib | Keluar dari layar penuh dicatat dan soal disembunyikan sampai siswa kembali ke layar penuh |
| Deteksi pindah tab/aplikasi | `visibilitychange` + `blur` dicatat sebagai pelanggaran |
| Batas pelanggaran | Jika batas tercapai, ujian otomatis dikumpulkan (oleh server) |
| Blokir copy/paste/klik kanan/print | Termasuk Ctrl+C/V/P/U/S, F12, Ctrl+Shift+I, PrintScreen (dicatat) |
| Deteksi DevTools | Lewat shortcut dan perubahan ukuran jendela (desktop) |
| Acak soal & pilihan | Urutan berbeda untuk setiap siswa |
| Kunci jawaban aman | Kunci tidak pernah dikirim ke browser, penilaian di server |
| Timer di server | Mengubah jam perangkat tidak berpengaruh; lewat waktu = otomatis dikumpulkan |
| Satu NIS = satu sesi | NIS yang sama tidak bisa masuk dari perangkat lain; tab ganda terdeteksi dan tab lama dikunci |
| Watermark | Nama dan NIS siswa tampil samar di layar, sehingga foto atau screenshot soal bisa dilacak |
| Log lengkap | Guru melihat waktu dan jenis setiap pelanggaran, IP, dan bisa unduh CSV |

**Batasan jujur:** browser tidak bisa mencegah HP kedua, contekan kertas, atau bertanya ke teman. Pengawasan langsung tetap diperlukan. Di iPhone (Safari), mode layar penuh tidak didukung, jadi di sana yang aktif hanya deteksi pindah aplikasi.

## Deploy ke Vercel

### 1. Unggah kode
**Pilihan A, lewat GitHub (disarankan):**
1. Buat repo baru (privat) di github.com, lalu klik *uploading an existing file* dan unggah semua isi folder ini (kecuali `node_modules` dan `.next`).
2. Di vercel.com, klik **Add New → Project**, pilih repo tersebut, lalu klik **Deploy**. Framework Next.js terdeteksi otomatis.

**Pilihan B, lewat Vercel CLI:** jalankan `npm i -g vercel` di folder ini, lalu `vercel`, dan ikuti petunjuknya.

### 2. Tambahkan database (gratis)
Di dashboard project Vercel, buka **Storage → Create Database / Marketplace → Upstash (Redis)**, pilih paket Free, lalu **Connect** ke project ini. Variabel `KV_REST_API_URL` dan `KV_REST_API_TOKEN` akan terisi otomatis.

### 3. Atur password guru
Di **Settings → Environment Variables**, tambahkan:
- `TEACHER_PASSWORD`: password untuk halaman `/guru`
- `SESSION_SECRET`: teks acak panjang (minimal 32 karakter)

### 4. Redeploy
Buka **Deployments**, klik titik tiga pada deployment terakhir, lalu klik **Redeploy**. Selesai: buka `https://nama-project.vercel.app/guru`.

## Format soal
```
1. Ibu kota Indonesia adalah ...
A. Bandung
*B. Jakarta
C. Surabaya
```
Tanda `*` menandai jawaban benar. Teks soal boleh lebih dari satu baris.

## Uji di komputer sendiri
```
npm install
npm run dev
```
Buka http://localhost:3000. Tanpa database, data disimpan di memori, dan password guru lokalnya `guru123`.
