# CBT Indonesia v4.1

Aplikasi **Computer Based Test (CBT) formal Indonesia** untuk tryout **CPNS, PPPK, UTBK-SNBT, dan TKA**.

Versi 4.1 dibangun ulang dengan **Vite + React 19 + React Router** sebagai SPA ringan (tanpa server Next.js), dengan **Supabase** sebagai backend (PostgreSQL, Auth, Storage, Row Level Security). Penilaian tetap dijalankan **di database** lewat RPC `SECURITY DEFINER`, sehingga kunci jawaban tidak pernah dikirim ke browser peserta.

| | v3 (Next.js) | v4.1 (Vite) |
| --- | --- | --- |
| Server aplikasi | Node/Next SSR | Tidak perlu (static hosting) |
| Bundel awal | ± 190 kB gzip | ± 175 kB gzip (rute dipisah) |
| Penilaian | API route Node | RPC PostgreSQL |
| Admin editor | Tiptap | Tiptap (dimuat hanya di halaman admin) |

---

## 1. Fitur baru di v4.1

1. **Identitas situs** — admin dapat mengubah **logo** (URL langsung atau unggah file), **judul**, dan **deskripsi** aplikasi. Nilai disimpan di tabel `app_settings` dan langsung dipakai di halaman pembuka, login, sidebar, header, judul tab browser, serta meta description.
2. **Warna tema** — warna utama dan aksen dapat diubah (color picker, input hex, atau preset). Warna diterapkan sebagai CSS variable sehingga seluruh tombol, badge, tautan, dan ring fokus ikut berubah tanpa rebuild.
3. **Gambar via direct link** — pada editor soal tersedia kolom URL gambar untuk **bilah soal** dan **setiap opsi** (A–F), lengkap dengan pratinjau dan tombol hapus.
4. **Pengaturan bobot nilai** — setiap soal punya **bobot soal** (pengali), dan setiap opsi punya **bobot opsi** (dipakai TKP dan opsi kunci PG).
5. **Template CSV lengkap** — tombol *Unduh template CSV* menghasilkan contoh untuk **setiap jenis soal**: PG, PG Kompleks, Benar/Salah, dan TKP, termasuk contoh kolom gambar soal/opsi.
6. **Perbaikan gambar ganda** — gambar soal kini dirender **satu kali** di bawah teks soal, **tanpa nama file/keterangan**, dan tag `<img>` yang tak sengaja tersimpan di rich text dibersihkan otomatis sebelum disimpan. Gambar opsi juga hanya tampil sekali.

---

## 2. Menjalankan

```bash
npm install
cp .env.example .env.local   # isi kredensial Supabase
npm run dev                  # http://localhost:3000
```

Skrip:

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Dev server (hot reload, `0.0.0.0:3000`) |
| `npm run build` | Typecheck + build produksi ke `dist/` |
| `npm run preview` | Menyajikan hasil build |
| `npm run typecheck` | Cek TypeScript |

### 2.1 Supabase

1. Buat proyek di [supabase.com/dashboard](https://supabase.com/dashboard).
2. **SQL Editor** → tempel seluruh [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
   Skrip idempoten (aman dijalankan ulang) dan membuat semua tabel, index, RLS, trigger, RPC, bucket Storage `question-images`, serta baris awal `app_settings`.
3. Salin **Project URL** dan **anon public key** (Settings → API) ke `.env.local`:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

4. Daftar satu akun di `/register`, lalu jadikan admin:

```sql
update public.profiles set role = 'admin' where email = 'admin@email-anda.com';
```

5. Opsional: matikan **Confirm email** (Authentication → Providers → Email) agar peserta langsung bisa masuk.

Tanpa kredensial, aplikasi menampilkan panduan setup, bukan error.

> **Penting untuk database v3:** jalankan ulang `schema.sql`. Perubahan v4.1 (kolom `questions.score_weight`, tabel `app_settings`, RPC ujian, dan kebijakan RLS soal) semuanya ditulis dengan `if not exists` / `create or replace` / `drop policy if exists`.

---

## 3. Alur kerja

1. Admin membuat **kelas** dan **kode klaim** (kuota opsional).
2. Admin membuat **paket soal** (judul, deskripsi, durasi, ambang batas per kategori).
3. Soal diisi lewat editor (rich text + LaTeX + gambar URL + bobot) atau **import spreadsheet**.
4. Admin membuat **penugasan** (paket × kelas × jadwal WIB).
5. Peserta klaim kode → dashboard menampilkan tryout → mengerjakan → submit → pembahasan.
6. Admin memantau **hasil ujian**, mengekspor CSV, dan me-reset sesi bila perlu.

---

## 4. Struktur

```text
index.html
vite.config.ts            # alias @, dev server, manualChunks
src/
├── main.tsx · App.tsx     # router + lazy loading tiap halaman
├── index.css              # Tailwind + token tema + gaya rich text/KaTeX
├── pages/
│   ├── LandingPage · DashboardPage · ClaimCodePage · HistoryPage
│   ├── ExamPage · ExamResultPage
│   ├── auth/ (Login, Register, ResetPassword)
│   └── admin/ (Overview, Classes, Packages, Questions, Assignments, Results, Settings)
├── components/
│   ├── cbt/ (ExamRunner, QuestionCard, NavigationGrid, MathRenderer, ExamResultView)
│   ├── admin/ (QuestionEditor, SpreadsheetImporter, ImageUrlField)
│   ├── editor/ (RichTextEditor — Tiptap)
│   ├── layout/ (AppShell, AuthLayout, RequireAuth, PageHeader)
│   └── ui/ (button, input, card, badge, dialog, tabs, switch, field)
├── lib/
│   ├── supabase.ts · auth.tsx · settings.tsx
│   ├── exam.ts            # pembungkus RPC ujian
│   ├── question.ts        # validasi, sanitasi, ambang batas
│   ├── spreadsheet.ts     # parser CSV/XLSX/TSV + template
│   ├── types.ts · utils.ts
└── hooks/useAntiCheat.ts

supabase/schema.sql        # DDL + RLS + trigger + RPC + storage
```

---

## 5. Penilaian & bobot

Semua nilai dihitung di `submit_exam_session()`:

| Tipe soal | Nilai |
| --- | --- |
| `multiple_choice`, `true_false` | bobot opsi kunci (default 1) bila benar, 0 bila salah |
| `complex_multiple_choice` | `clamp((benar − salah) / jumlah kunci, 0, 1)` |
| `weighted_scale` (TKP) | bobot opsi yang dipilih (1–5), maksimum = bobot opsi tertinggi |

Nilai akhir setiap soal dikalikan **bobot soal** (`questions.score_weight`). Hasil disimpan sebagai `total_score` dan `score_per_category` (`{score, max, passing}`). Ambang batas diambil dari `question_packages.passing_grade_rules` (`TWK: 65`, dst.) dan dievaluasi per kategori di halaman hasil.

**Keamanan:** halaman ujian memakai RPC `start_exam_session()` yang mengembalikan soal **tanpa** `is_correct`/`weight`; pembahasan baru terbuka lewat `get_session_review()` setelah status `submitted`. Kebijakan RLS `questions` hanya mengizinkan admin.

---

## 6. Import spreadsheet

Kolom (urutan bebas, header dikenali otomatis):

```
Kategori | Tipe Soal | Teks Soal | URL Gambar Soal | Opsi A–F | Gambar A–F | Kunci / Bobot | Bobot Soal | Pembahasan
```

- **Tipe Soal:** `PG`, `PG Kompleks`, `Benar/Salah`, `TKP`.
- **Kunci/Bobot:** `B` (PG), `A,C` (kompleks), `Benar`/`Salah`, atau daftar bobot `5,4,3,2,1` (TKP).
- **Gambar:** URL langsung per soal dan per opsi (opsional).
- **Teks Soal:** teks biasa otomatis dibungkus `<p>`; HTML dan LaTeX (`$...$`) didukung.
- Template bawaan (tombol di dialog import) berisi satu baris contoh untuk **setiap** tipe soal.

---

## 7. UI peserta ujian

- Header: logo, judul ujian, nama peserta, countdown besar, tombol **Selesai**.
- Tab kategori berhitung; grid navigasi dengan filter Semua/Sudah/Ragu/Belum dan legenda warna (hijau, kuning, abu-abu, cincin biru).
- Autosave jawaban (debounce 1,2 detik) + tanda ragu disimpan di `localStorage`.
- Auto-submit saat waktu habis; deadline = `started_at + durasi`, dibatasi `end_time` penugasan.
- Anti-cheat: `visibilitychange` + `blur` (maks. 3 pelanggaran → auto-submit, tercatat di database), blokir klik kanan, copy/cut/paste, F12, `Ctrl+Shift+I/J/C`, `Ctrl+U/S/P/A`, serta `user-select: none`.
- Gambar soal dan gambar opsi masing-masing tampil **satu kali**.

---

## 8. Keamanan data (RLS)

| Tabel | Peserta | Admin |
| --- | --- | --- |
| `app_settings` | baca | baca + ubah |
| `profiles` | baca/ubah profil sendiri (hanya `full_name`) | semua |
| `classes`, `user_classes` | kelas yang diikuti + Free Tier | semua |
| `class_claim_codes` | tidak bisa baca langsung (hanya RPC klaim) | semua |
| `question_packages`, `exam_assignments` | hanya yang ditugaskan ke kelasnya | semua |
| `questions` | **tidak ada akses langsung** (lewat RPC) | semua |
| `exam_sessions` | sesi sendiri; update hanya saat `ongoing` dan tidak bisa mengubah status/nilai | semua |

Fungsi bantu `is_admin()`, `has_class_access()`, `has_package_access()`, `has_session_for_package()` berjalan `SECURITY DEFINER` agar tidak rekursif terhadap RLS. Trigger `protect_profile_role` mencegah peserta menaikkan role sendiri. Anon key aman dipakai di klien; **jangan** memakai service role key di aplikasi ini.

---

## 9. Deploy

Aplikasi adalah SPA statis; env dibaca saat build.

**Vercel** — import repo, framework *Vite*, build `npm run build`, output `dist`, tambahkan `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, lalu tambahkan rewrite SPA:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

**Netlify** — build `npm run build`, publish `dist`, dan `public/_redirects` berisi `/* /index.html 200`.

**Cloudflare Pages** — build `npm run build`, output `dist`, env yang sama.

Setelah deploy, daftarkan domain ke **Supabase → Authentication → URL Configuration** (Site URL + Redirect URLs `/reset-password`).

---

## 10. Catatan

- Tidak ada data contoh/mock: alur dimulai dari admin pertama.
- `violation_count` bersifat best-effort dari sisi klien; untuk ujian berisiko tinggi tambahkan proctoring server-side.
- LaTeX dirender KaTeX (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`) pada soal, opsi, dan pembahasan.
- Unggah logo memakai bucket `question-images` (khusus admin, publik untuk dibaca).
