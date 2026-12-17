**SRS / SOFTWARE REQUIREMENTS SPECIFICATION**

**Spesifikasi Kebutuhan Perangkat Lunak**

Spesifikasi fungsional, nonfungsional, arsitektur target, aktor, integrasi, kontrol akses, dan kriteria verifikasi.

| **Project**     | Mahira Indonesia Development (brand publik, DEC-001; nama legal TBD)           |
|-----------------|-----------------------------------------------------------------------|
| **Document ID** | SRS-MID                                                               |
| **Version**     | 0.1                                                                   |
| **Status**      | Baseline draft — untuk review dan penyelarasan                        |
| **Tanggal**     | 04 November 2026                                                      |
| **Bahasa**      | Indonesia; istilah teknis dipertahankan bila lebih presisi            |
| **Basis**       | Brief pengguna, mockup homepage, dan dokumen diskusi teknis terlampir |

> **STATUS DOKUMEN**
>
> Dokumen ini menetapkan baseline kebutuhan dan rekomendasi. Item yang belum diputuskan ditandai sebagai asumsi atau keputusan terbuka; jangan menganggapnya sebagai keputusan final sebelum disetujui pemilik produk.

# Kontrol dokumen

| **Item**        | **Keterangan**                                                                           |
|-----------------|------------------------------------------------------------------------------------------|
| Cakupan         | Platform publikasi, Learning Hub, akun pengguna, dan dashboard internal.                 |
| Target stack    | Next.js + Payload CMS + Supabase; rekomendasi baseline yang harus lolos technical spike. |
| Lingkungan      | Development, staging, production.                                                        |
| Dokumen terkait | PRD-MID sebagai sumber kebutuhan; PDD-MID sebagai kontrak desain dan UX.                 |
| Status          | Draft spesifikasi; belum menjadi kontrak implementasi final                              |
| Perubahan 2026-12-15 | Keputusan Owner (DECISIONS §2.27): FR-021 menjadi pra-launch M8-02; FR-030 dan FR-031 baru (Bergabung); catatan FR-003, §5.1, §14; catatan penerapan M8-01 untuk FR-002, FR-003, FR-018. |
| Perubahan 2026-11-19 | Keputusan Owner M3-13 (DECISIONS §2.17): catatan penerapan FR-029 (file toolkit, route unduhan, aturan terbit dan file tayang). |
| Perubahan 2026-11-17 | Keputusan Owner M3-11/M3-12 (DECISIONS §2.16): catatan penerapan FR-018, FR-019, FR-029; model konten dan penyimpanan toolkit tidak lagi OPEN. |
| Perubahan 2026-11-12 | Arahan Owner (DECISIONS §2.8): label fase FR-009–FR-013, FR-018/019, FR-021–FR-025, FR-028; FR-029 baru (Learning Hub panduan dan toolkit); catatan §3, §5.1, §13, §14. |
| Perubahan 2026-11-16 | Keputusan Owner M3-08 (DECISIONS §2.14): kriteria FR-008 dan §8 (file unduhan publik di private bucket + signed URL 60 detik lewat route server; PDF saja, cek isi, 50 MB). |

# 1. Pendahuluan

## 1.1 Tujuan dokumen

SRS mendefinisikan perilaku sistem yang dapat diuji untuk platform Mahira Indonesia Development (nama kerja). Dokumen ini menjadi rujukan implementasi, pengujian, dan penerimaan teknis. Kebutuhan yang belum mendapat keputusan bisnis diberi label “TBD” atau “proposed” dan harus dikonfirmasi sebelum menjadi kontrak final.

## 1.2 Ruang lingkup sistem

Sistem mencakup website publik yang SEO-oriented, katalog dan detail publikasi, pencarian, Learning Hub, autentikasi pengguna umum, area akun, dashboard editorial/admin, penyimpanan file, serta kerangka access level dan entitlement. Integrasi payment gateway dan subscription aktif berada pada fase lanjutan.

## 1.3 Terminologi

| **Istilah**     | **Definisi**                                                                                            |
|-----------------|---------------------------------------------------------------------------------------------------------|
| Payload CMS     | CMS untuk model konten dan dashboard editorial; kandidat baseline yang dipasang dalam aplikasi Next.js. |
| Supabase        | Backend platform yang menyediakan PostgreSQL, Auth untuk pengguna umum, dan Storage.                    |
| Access level    | Tingkat akses yang melekat pada publikasi: public, registered, subscriber.                              |
| Entitlement     | Hak aktual pengguna untuk mengakses konten berdasarkan akun, langganan, atau grant manual.              |
| Signed URL      | URL file privat yang ditandatangani dan memiliki masa berlaku terbatas.                                 |
| Staf            | Istilah payung untuk Editor dan Admin saja, bukan role tersendiri (DEC-009); identitas terpisah dari pengguna umum. |
| ISR / SSG / SSR | Strategi rendering Next.js untuk halaman statis, regenerasi, atau dinamis.                              |

# 2. Gambaran sistem

## 2.1 Aktor dan kelas pengguna

| **Aktor**                     | **Sistem identitas**               | **Kapabilitas minimum**                                                                                 |
|-------------------------------|------------------------------------|---------------------------------------------------------------------------------------------------------|
| Visitor / anonim              | Tidak perlu login.                 | Membaca halaman publik, melihat metadata dan ringkasan publikasi, mencari, serta mengakses file public. |
| Registered user               | Supabase Auth.                     | Kapabilitas visitor + mengakses konten registered dan area akun.                                        |
| Subscriber                    | Supabase Auth + entitlement aktif. | Kapabilitas registered + mengakses publikasi subscriber selama hak akses berlaku.                       |
| Editor                        | Payload user/staff.                | Mengelola konten sesuai access control; membuat draft, metadata, preview, dan publish sesuai policy.    |
| Admin                         | Payload user/staff.                | Mengelola konfigurasi/role staf dan akses editorial penuh sesuai policy.                                |
| Reviewer / Finance            | Tidak dipakai.                     | Owner 2026-11-09: role yang dibutuhkan hanya Public user, Editor, Admin (DEC-009, DEC-016). |

## 2.2 Konteks arsitektur target

| **Lapisan**             | **Komponen baseline**                      | **Tanggung jawab**                                                                                                          |
|-------------------------|--------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|
| Web application         | Next.js App Router + TypeScript            | Situs publik, route akun, route handler/server actions, server-side authorization, rendering SSG/ISR/SSR.                   |
| CMS / staff admin       | Payload CMS 3                              | Konten publikasi, penulis, topik, halaman, Learning Hub, media metadata, localization, draft/versions, access control staf. |
| Database                | Supabase PostgreSQL                        | Data aplikasi; tabel CMS via Payload dan data user/entitlement via Supabase. Ownership dan migrasi harus dipisahkan jelas.  |
| Public-user auth        | Supabase Auth + @supabase/ssr              | Registrasi, login, session, token, dan identitas pengguna umum.                                                             |
| File storage            | Supabase Storage                           | Public bucket untuk cover/image publik; private bucket `publication-files` untuk semua file PDF publikasi, publik maupun terbatas (DECISIONS §2.14). |
| Search                  | Postgres FTS + pg_trgm                     | Pencarian judul, ringkasan, metadata dan, bila disetujui, hasil ekstraksi PDF.                                              |
| Localization            | Payload localization + next-intl           | Konten dan UI ID/EN; model relasi terjemahan wajib diputuskan.                                                              |
| Hosting                 | Vercel Pro + Supabase Pro (proposed)       | Deployment Next.js dan layanan backend managed; domain tetap di Hostinger.                                                  |
| Email & monitoring      | Resend/Brevo SMTP; Sentry + uptime monitor | Email auth/transaksional dan pemantauan error/availability.                                                                 |
| Payment (fase lanjutan) | Xendit atau Midtrans                       | Pembayaran dan webhook subscription; provider belum dipilih.                                                                |

> **STATUS ARSITEKTUR**
>
> Stack di atas adalah baseline rekomendasi dari diskusi, bukan hasil uji teknis yang telah terbukti. Lakukan technical spike untuk memvalidasi Payload + Supabase Postgres + Auth + Storage + satu dokumen gated sebelum mengunci implementasi.

## 2.3 Pembagian tanggung jawab data

- **Payload:** konten editorial dan identitas staf: publikasi, author, topic, halaman, event, Learning Hub, localization, workflow editorial, staff role.

- **Supabase:** akun publik, profil, entitlement, subscription (fase lanjutan), log unduhan, bookmark/riwayat bila disetujui, serta file privat.

- **Batas kontrol akses:** Payload access control melindungi data/aksi CMS; Supabase RLS melindungi data pengguna umum. Jangan menganggap tabel Payload otomatis terlindungi RLS hanya karena berada di Supabase Postgres.

- **File:** jangan menyimpan file upload permanen di filesystem aplikasi serverless; gunakan storage adapter ke Supabase Storage atau object storage yang disetujui.

# 3. Persyaratan fungsional

Prioritas: P0 = wajib untuk MVP; P1 = penting setelah inti MVP; P2 = opsional/ekspansi. Requirement harus diuji pada lingkungan staging sebelum dinyatakan selesai.

Catatan fase (DECISIONS §2.8, 2026-11-12): label lama "MVP+ (DEC-002)" pada FR-009–FR-012 menjadi pra-launch M5 untuk level `registered`; FR-013 dan bagian subscriber dari FR-009 menjadi Phase 2 M7. FR-018, FR-019, dan FR-029 wajib saat launch (DEC-014).

Catatan penerapan M8-01 (DECISIONS §2.27; branch `feat/prelaunch-ui-refresh`, di-merge lewat PR #35 (`afb0209`, 2026-12-16); MILESTONES M8 "Bukti merge dan deploy M8"): FR-002 homepage menampilkan publikasi per tab Publication Type (maksimal 5 per tab) dan menu yang langsung membuka halaman; FR-003 indeks punya tampilan daftar (default) dan grid `?view=grid` dengan cover dan ringkasan 2 baris, `view` bukan filter; FR-018 menu Learning Hub tampil selama CMS hidup dan katalog tanpa materi menampilkan state kosong `noindex` (menggantikan keputusan 11A §2.16 untuk menu dan katalog). Bukti: TEST-PLAN §12.2 "Hasil M8-01", TRACEABILITY-MATRIX.

Catatan penerapan M8-02 (DECISIONS §2.27; branch `feat/prelaunch-events`, di-merge lewat PR #36 (`6f6859d`, 2026-12-16), migrasi diterapkan Owner; MILESTONES M8 "Bukti merge dan deploy M8"): FR-021 diterapkan sebagai koleksi `events` dengan halaman `/{locale}/events` dan `/{locale}/events/{slug}`. Status mendatang atau lampau dihitung saat request dari `endsAt ?? startsAt`; zona waktu disimpan per acara (WIB/WITA/WIT) dan ditampilkan dengan labelnya; acara mendatang terdekat lebih dulu, acara lampau terbaru lebih dulu di bagian terpisah; kartu "Segera Hadir" (halaman ID) atau "Coming Soon" (halaman EN) melengkapi acara mendatang sampai empat, dalam bingkai potret 1080×1350 seperti gambar acara; tautan pendaftaran eksternal `https` hanya selama acara mendatang dan tanpa form di situs; field berlokalisasi ID/EN tanpa fallback, versi EN butuh "Versi EN siap tayang". Anonim hanya membaca acara published lewat Local API server; REST dan GraphQL anonim ditolak. Bukti: TEST-PLAN §12.2 "Hasil M8-02", TRACEABILITY-MATRIX FR-021. Migrasi `20261215_193815_prelaunch_events` diterapkan Owner ke `mahira-cms` (pending 0).

Catatan penerapan M8-03 (DECISIONS §2.27; branch `feat/prelaunch-join`, di-merge lewat PR #37 (`e2d164e`, 2026-12-16), migrasi diterapkan Owner; MILESTONES M8 "Bukti merge dan deploy M8"): FR-030 diterapkan sebagai koleksi `opportunities` dengan halaman `/{locale}/join` dan `/{locale}/join/{slug}/apply`, dan endpoint form `POST /api/join/applications` (full-document multipart POST → 303 → GET, tanpa login). Semua field divalidasi di server (`lib/join/application-input.ts`); CV hanya PDF 1 byte sampai 2 MB dengan header `%PDF-`; peluang berlokalisasi ID/EN tanpa fallback, versi EN butuh "Versi EN siap tayang"; tanpa peluang tampil teks "Belum ada posisi yang dibuka." / "No open positions yet."; pelamar hanya mendapat konfirmasi di layar. FR-031 diterapkan sebagai akses Admin saja untuk `applications` dan `application-cvs` (create hanya Local API server tanpa pengguna; REST dan GraphQL anonim ditolak), RLS di migrasi `20261215_224143_prelaunch_join`, CV di bucket privat `applications` dan dibuka staf lewat signed URL 60 detik, honeypot tanpa CAPTCHA; retensi: dihapus 12 bulan sesudah peluang ditutup, atau selama keterlibatan bagi pelamar yang diterima (DEC-020 Accepted untuk MVP, DECISIONS §2.29 keputusan 4). Form tertutup oleh sakelar CMS `join-settings.applicationsOpen` (bawaan mati, gagal tertutup) sampai M8-04. Matriks §12.1 mendapat baris "Read application or CV": hanya Admin yang diizinkan (JAU1, JAU2, JA8–JA12). Bukti: TEST-PLAN §12.2 "Hasil M8-03", TRACEABILITY-MATRIX FR-030 dan FR-031.

| **ID** | **Fitur**                    | **Prioritas** | **Requirement**                                                                                                          | **Kriteria verifikasi**                                                                                       |
|--------|------------------------------|---------------|--------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------|
| FR-001 | Locale routing               | P0            | Sistem harus menyediakan route locale untuk ID dan EN, misalnya /id dan /en.                                             | Pengguna dapat berpindah bahasa; URL menunjukkan locale aktif.                                                |
| FR-002 | Homepage publik              | P0            | Sistem harus menampilkan identitas organisasi, navigasi, publikasi unggulan/terbaru, dan entry point Learning Hub/About. | Setiap blok utama menavigasi ke halaman yang benar; konten berasal dari CMS atau konfigurasi yang disepakati. (M3-04, DECISIONS §2.7: blok statis = konfigurasi yang disepakati; entry point Learning Hub menunggu M3-12) |
| FR-003 | Publication listing          | P0            | Sistem harus menampilkan daftar publikasi dengan metadata minimum dan status akses.                                      | Daftar memuat judul, ringkasan singkat, tanggal, penulis/topik sesuai data, dan dapat dipaginasi. Tampilan daftar (default) dan grid `?view=grid` (M8-01, DECISIONS §2.27).             |
| FR-004 | Publication detail           | P0            | Sistem harus menyediakan halaman detail dengan slug stabil, metadata, ringkasan, dan kontrol file/akses.                 | URL publik dapat dibagikan; halaman mempunyai title/description dan konten yang sesuai.                       |
| FR-005 | Taxonomy navigation          | P0            | Sistem harus mengelompokkan publikasi berdasarkan tipe dan topik/desk yang disetujui.                                    | Pengguna dapat menelusuri topik; kategori kosong tidak ditampilkan sebagai navigasi aktif.                    |
| FR-006 | Search                       | P0            | Sistem harus mencari publikasi berdasarkan kata kunci pada field yang ditentukan.                                        | Hasil relevan ditampilkan; query kosong/invalid dan no-results memiliki state yang jelas.                     |
| FR-007 | SEO metadata                 | P0            | Setiap halaman publikasi harus menyediakan metadata unik dan social preview.                                             | HTML response memiliki title, description, canonical dan Open Graph yang tepat.                               |
| FR-008 | Public file download         | P0            | Sistem harus mengizinkan unduhan file publik tanpa login.                                                                | File public diunduh tanpa login lewat `GET /api/files/{fileId}/download`: server memeriksa publikasi tayang + `public` dan akses efektif file `public`, lalu memberi signed URL 60 detik ke private bucket `publication-files`; tidak ada URL bucket publik untuk file publikasi (amandemen M3-08, DECISIONS §2.14). |
| FR-009 | Access-level enforcement     | Pra-launch M5 (`registered`); subscriber: Phase 2 M7 | Sistem harus memeriksa access_level dan entitlement pada server sebelum mengeluarkan akses file.                         | Anonim/registered tanpa hak tidak memperoleh signed URL file subscriber.                                      |
| FR-010 | Public account registration  | Pra-launch M5 (DECISIONS §2.8 Q1 A) | Sistem harus mendukung registrasi pengguna umum melalui Supabase Auth.                                                   | Akun dibuat, validasi/verifikasi sesuai konfigurasi, dan session tersedia setelah flow selesai.               |
| FR-011 | Public user sign-in/out      | Pra-launch M5 (DECISIONS §2.8 Q1 A) | Sistem harus mendukung login, logout, dan reset password.                                                                | Session dibuat/dihapus dengan aman; route akun memerlukan session valid.                                      |
| FR-012 | Account area                 | Pra-launch M5 (DECISIONS §2.8 Q1 A) | Sistem harus menyediakan area akun dasar bagi pengguna terdaftar.                                                        | Pengguna dapat melihat profil dan status akses; halaman tidak diindeks mesin pencari.                         |
| FR-013 | Entitlement administration   | Phase 2 M7 (DECISIONS §2.8 Q1 A) | Staf berwenang harus dapat memberikan/mencabut entitlement manual sebelum payment aktif.                                 | Perubahan dicatat dan berdampak pada keputusan akses berikutnya.                                              |
| FR-014 | Editorial content management | P0            | Editor harus dapat membuat, membaca, memperbarui, dan mengarsipkan konten publikasi (MVP: arsip dipenuhi unpublish, DECISIONS §2.6 P1). | CRUD mengikuti access control staf dan validasi field wajib.                                                  |
| FR-015 | Editorial workflow           | P0            | Sistem CMS harus mendukung draft, preview, dan publish; review/schedule dikonfirmasi pada proses editorial (preview: M3-05, DECISIONS §2.6 P2). | Konten draft tidak tampil di halaman publik; konten published tampil sesuai locale.                           |
| FR-016 | Author and topic management  | P0            | Staf harus dapat mengelola penulis dan topik (DEC-003) sebagai entitas terstruktur.                                           | Referensi dapat digunakan ulang pada beberapa publikasi.                                                      |
| FR-017 | Media and file upload        | P0            | Staf harus dapat mengunggah cover dan file publik/privat ke object storage.                                              | Upload memiliki validasi tipe/ukuran, status, dan lokasi penyimpanan sesuai klasifikasi.                      |
| FR-018 | Learning Hub catalog         | P0 — launch (DEC-014; DECISIONS §2.8 Q2 A) | Sistem harus menampilkan katalog materi pembelajaran per tema dengan metadata.                                       | Pengguna dapat membuka detail/resource dan mengikuti embed/tautan yang tersedia. Diterapkan di M3-12 (DECISIONS §2.16 keputusan 2, 4–7, 10, 11): `/{locale}/learning-hub` dengan seksi per tema (Topic), ada hanya bila ≥ 1 materi tampil; panduan punya halaman, video dan playlist diputar di katalog; toolkit menunggu M3-13. |
| FR-019 | Video embed                  | P0 — launch (DEC-014; DECISIONS §2.8 Q2 A) | Sistem harus mendukung video eksternal melalui embed, misalnya YouTube.                                                  | Embed responsive, memiliki title/accessibility, dan tidak mengunggah file video ke app server. Diterapkan di M3-12 (keputusan 8): facade klik-untuk-muat (tanpa iframe sebelum klik), iframe `youtube-nocookie.com` dengan `title`, tautan "Tonton di YouTube"; editor menempel URL, server menyimpan hanya ID dari host YouTube yang diizinkan; tanpa YouTube API. |
| FR-020 | Static content pages         | P1            | Staf harus dapat mengelola halaman About dan halaman informasi lain yang disepakati.                                     | Perubahan konten dapat diterbitkan tanpa deployment aplikasi.                                                 |
| FR-021 | Event content | P0 — pra-launch M8-02 (DECISIONS §2.27) | Sistem harus menyediakan konten acara dengan halaman daftar dan detail, tanpa pendaftaran di situs. | Status mendatang/lampau dihitung dari tanggal; zona waktu disimpan per acara dan ditampilkan dengan labelnya; acara mendatang lebih dulu, acara lampau di bagian terpisah; tautan pendaftaran eksternal; ID/EN per field. |
| FR-022 | Subscription lifecycle       | Phase 2 M7    | Sistem harus menyediakan model subscription dan entitlement saat fase pembayaran dimulai.                                | Status langganan diperbarui dari sumber pembayaran server-side, bukan redirect browser.                       |
| FR-023 | Payment webhook              | Phase 2 M7    | Sistem harus menerima dan memproses webhook gateway secara idempotent.                                                   | Webhook duplikat tidak menggandakan transaksi atau mengubah entitlement secara salah.                         |
| FR-024 | Subscription account view    | Phase 2 M7    | Pengguna harus dapat melihat status langganan dan informasi tagihan yang tersedia.                                       | Status, tanggal, dan tindakan sesuai kontrak provider dan policy organisasi.                                  |
| FR-025 | Email notifications          | Pra-launch M5-02 untuk verifikasi/reset (DEC-019); notifikasi transaksi Phase 2 | Sistem dapat mengirim email verifikasi, reset password, dan notifikasi transaksi sesuai fase.                            | Pengiriman melalui SMTP/provider transaksional; hasil gagal dicatat dan dapat diretry dengan aman.            |
| FR-026 | Download audit log           | P1            | Sistem dapat mencatat event unduhan file terbatas.                                                                       | Log memuat user, document, timestamp dan hasil sesuai kebijakan privasi.                                      |
| FR-027 | Bookmark / download history  | P2            | Sistem dapat menyediakan bookmark atau riwayat unduhan bila disetujui.                                                   | Data bersifat per-user dan dilindungi RLS.                                                                    |
| FR-028 | Newsletter integration       | P2 — pasca-launch M6 (§2.8 Q3 A) | Sistem dapat mengintegrasikan layanan newsletter eksternal.                                                              | Consent dan unsubscribe dikelola sesuai provider dan policy privasi.                                          |
| FR-029 | Learning Hub guide and toolkit | P0 — launch (DEC-014; DECISIONS §2.8 Q2 A) | Sistem harus menampilkan panduan Learning Hub dan menyediakan toolkit yang dapat diunduh publik tanpa login. | Panduan tampil dan toolkit dapat diunduh tanpa login; tidak ada file privat di jalur publik. Model diputuskan 2026-11-17 (DECISIONS §2.16 keputusan 3, 9): panduan = halaman teks terstruktur (model About) dan diterapkan di M3-12; toolkit diterapkan di M3-13 (DECISIONS §2.17; menunggu cek Owner di Preview): satu atau lebih file PDF berurutan di koleksi `toolkit-files` (bucket privat `publication-files`, prefix `toolkits/`, hanya PDF, tanpa access level), terbit hanya dengan minimal satu file ready, satu daftar untuk ID dan EN dengan label berlokalisasi, unduhan hanya di halaman detail lewat `GET /api/learning-hub/files/{id}/download?locale=` (307 ke signed URL attachment 60 detik; semua penolakan 404), file yang dipakai versi tayang tidak dapat diganti atau dihapus. |
| FR-030 | Join opportunities and application form | P0 — pra-launch M8-03 (DECISIONS §2.27) | Sistem harus menampilkan peluang bergabung yang dikelola di CMS dan menerima lamaran tanpa login lewat form per peluang. | Kartu peluang dalam grid; tanpa peluang tampil teks "Belum ada posisi yang dibuka"; semua field divalidasi di server (field wajib/opsional dan data yang tidak dikumpulkan: DECISIONS §2.27); CV hanya PDF maksimal 2 MB; pelamar hanya mendapat konfirmasi di layar; form di Production tertutup sampai sakelar CMS dibuka (M8-04). |
| FR-031 | Application data protection | P0 — pra-launch M8-03 (DECISIONS §2.27) | Sistem harus melindungi data lamaran dan CV. | Lamaran dan CV hanya dapat dibaca Admin (akses Payload + RLS di setiap migrasi); CV di bucket privat `applications` dan dibuka staf lewat signed URL 60 detik; honeypot + rate limit WAF, tanpa CAPTCHA; retensi dan penghapusan sesuai kebijakan privasi final (DEC-020 Accepted untuk MVP, DECISIONS §2.29). |

# 4. Persyaratan akses dan otorisasi

## 4.1 Matriks akses konten

| **Resource / tindakan**      | **Anonim** | **Registered** | **Subscriber**         | **Editor**                  | **Admin** |
|------------------------------|------------|----------------|------------------------|-----------------------------|-----------|
| Membaca metadata publik      | Ya         | Ya             | Ya                     | Ya                          | Ya        |
| Membaca ringkasan publik     | Ya         | Ya             | Ya                     | Ya                          | Ya        |
| Download level public        | Ya         | Ya             | Ya                     | Ya                          | Ya        |
| Download level registered    | Tidak      | Ya             | Ya                     | Tidak via endpoint publik (DEC-009) | Tidak via endpoint publik (DEC-009) |
| Download level subscriber    | Tidak      | Tidak          | Jika entitlement aktif | Tidak via endpoint publik (DEC-009) | Tidak via endpoint publik (DEC-009) |
| Membuat/mengubah konten CMS  | Tidak      | Tidak          | Tidak                  | Ya                          | Ya        |
| Mengelola user staf/role     | Tidak      | Tidak          | Tidak                  | Tidak                       | Ya        |
| Memberi/mencabut entitlement | Tidak      | Tidak          | Tidak                  | Sesuai permission eksplisit | Ya        |

DEC-009 (Accepted 2026-11-09): role hanya Public user, Editor, Admin. Sesi Editor/Admin di CMS tidak memberi akses ke file eksklusif lewat endpoint publik; endpoint itu hanya memeriksa entitlement akun publik. Editor/Admin mengelola file di dalam CMS sesuai Payload access control.

## 4.2 Aturan otorisasi wajib

- Setiap route handler, server action, dan operasi sensitif harus memverifikasi sesi dan role di server; middleware dan conditional rendering hanya lapisan UX.

- Service role key hanya berada di server dan hanya digunakan setelah authorization check berhasil.

- Supabase RLS aktif untuk data pengguna umum seperti profile, entitlement yang dibaca user, bookmark, serta riwayat unduhan.

- Payload access control menjadi kontrol utama untuk koleksi CMS dan akun staf; jangan bergantung pada RLS Supabase untuk tabel yang diakses melalui koneksi Payload.

- Tidak boleh ada jalur self-service yang mengubah role akun publik menjadi Admin/Editor.

- Admin/staff perlu MFA bila tersedia dan area internal diberi noindex.

- Perubahan entitlement, role, dan file sensitif harus dapat ditelusuri melalui log yang sesuai kebijakan retensi.

## 4.3 Alur akses file privat

1.  Pengguna menekan aksi download pada halaman publikasi.

2.  Client memanggil endpoint server dengan identitas publikasi/file; client tidak mengirim keputusan akses yang dipercaya.

3.  Server membaca session Supabase yang valid (bila konten memerlukan login).

4.  Server mengambil access_level publikasi dari sumber konten yang terpercaya.

5.  Server mengecek entitlement pengguna dan status subscription/grant bila diperlukan.

6.  Jika memenuhi syarat, server menghasilkan signed URL dengan masa berlaku pendek dari private bucket.

7.  Jika tidak memenuhi syarat, server mengembalikan respons akses-terbatas yang konsisten dan UI menjelaskan langkah berikutnya.

8.  Keputusan akses dan event unduhan dicatat sesuai policy audit/privacy.

> **INVARIANT KEAMANAN**
>
> Tidak ada file subscriber yang boleh disajikan dari public bucket atau folder statis yang dapat ditebak. URL privat harus berumur pendek, dan endpoint tetap memverifikasi entitlement sebelum menerbitkannya.

# 5. Persyaratan data

## 5.1 Entitas konseptual

| **Entitas**           | **Atribut penting (konseptual)**                                                                                                                            | **Owner yang disarankan**   |
|-----------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------|
| Publication           | title, slug, summary/abstract, type, language, author relation, topic relation, published_at, access_level, status, cover, file reference, locale relation. | Payload                     |
| Author                | name, biography, photo (opsional), affiliation (jika perlu), locale/translation policy.                                                                     | Payload                     |
| Topic / Desk          | name, slug, description, ordering, locale/translation policy.                                                                                               | Payload                     |
| LearningResource      | title, description, type, topic, embed/external URL, thumbnail, publication relation (opsional). Cakupan launch (DEC-014): video/playlist YouTube, panduan, toolkit unduhan publik. Field, jenis materi, relasi ke Topic, model bilingual, dan storage toolkit diputuskan 2026-11-17 (DECISIONS §2.16; DATA-MODEL §4.5): empat jenis, satu Topic, field berlokalisasi, tanpa relasi publikasi di M3. | Payload                     |
| Event                 | title, slug, description, image (potret 1080x1350), start/end, timezone (WIB/WITA/WIT), location, registration URL, field ID/EN, status. Pra-launch M8-02 (DECISIONS §2.27); diterapkan sebagai koleksi `events` (DATA-MODEL §4.9), di-merge lewat PR #36 (`6f6859d`, 2026-12-16), migrasi diterapkan Owner (MILESTONES M8 "Bukti merge dan deploy M8"). | Payload                     |
| Opportunity           | title, slug, description, requirements, field ID/EN, status. Pra-launch M8-03 (DECISIONS §2.27); diterapkan sebagai koleksi `opportunities` (DATA-MODEL §4.10), di-merge lewat PR #37 (`e2d164e`, 2026-12-16), migrasi diterapkan Owner (MILESTONES M8 "Bukti merge dan deploy M8"). | Payload                     |
| Application           | opportunity, data pelamar (DECISIONS §2.27), CV (bucket privat `applications`), status (baru, ditinjau, diterima, ditolak). Hanya Admin; retensi: dihapus 12 bulan sesudah peluang ditutup, atau selama keterlibatan bagi pelamar yang diterima (DEC-020 Accepted untuk MVP, DECISIONS §2.29). Pra-launch M8-03; diterapkan sebagai koleksi `applications` dan `application-cvs` (DATA-MODEL §4.11), di-merge lewat PR #37 (`e2d164e`, 2026-12-16), migrasi diterapkan Owner. | Payload                     |
| Page                  | title, slug, body/blocks, locale, publication status, SEO fields.                                                                                           | Payload                     |
| StaffUser             | email, role, status, MFA policy.                                                                                                                            | Payload Auth                |
| PublicUser            | auth identity, profile fields, created_at, updated_at.                                                                                                      | Supabase Auth + app profile |
| Entitlement           | user_id, scope/publication_id or plan, source, valid_from, valid_until, status.                                                                             | Supabase                    |
| Subscription (fase 2) | user_id, provider, provider_reference, plan, status, current_period, cancellation/renewal metadata.                                                         | Supabase                    |
| DownloadLog           | user_id, publication/file_id, timestamp, result, request correlation.                                                                                       | Supabase                    |

Daftar di atas adalah model konseptual, bukan skema final. Field wajib, cardinality, translation relation, slug uniqueness, retention, dan migration ownership harus ditetapkan saat data design/ADR.

## 5.2 Kepemilikan skema dan migrasi

- Tetapkan boundary yang eksplisit antara tabel Payload dan tabel aplikasi Supabase agar tidak terjadi benturan nama atau migrasi silang.

- Jangan mengubah schema produksi secara manual melalui dashboard sebagai workflow normal; gunakan migration yang tersimpan di repository.

- Gunakan koneksi pooler untuk runtime bila sesuai dengan kebutuhan serverless dan koneksi direct untuk operasi migrasi yang membutuhkannya; validasi pada technical spike.

- Buat Supabase project terpisah untuk development, staging, dan production.

- Backup database dan uji restore harus menjadi bagian dari release readiness.

# 6. Persyaratan localization dan URL

- Bahasa target minimum adalah Indonesia (id) dan Inggris (en).

- URL publik harus memiliki locale prefix yang konsisten; struktur final slug diputuskan pada ADR routing.

- Halaman dengan versi terjemahan setara harus saling mereferensikan dan mengirim hreflang yang sesuai.

- Jika terjemahan belum tersedia, sistem tidak boleh menampilkan versi bahasa berbeda tanpa penanda atau aturan fallback yang jelas.

- Konten, navigasi, status, error, tanggal, dan angka mengikuti locale aktif.

- Pencarian harus jelas apakah hanya mencari locale aktif atau mencakup semua bahasa; pilihan awal disarankan locale aktif dan perlu diuji.

> **KEPUTUSAN WAJIB SEBELUM SCHEMA FINAL**
>
> Linked translation records vs field-level localization belum diputuskan pada sumber. Putuskan model tersebut sebelum implementasi koleksi Publication, Author, Topic, slug, dan search index.

# 7. Persyaratan pencarian dan pengindeksan

| **Area**           | **Persyaratan**                                                                                                                     |
|--------------------|-------------------------------------------------------------------------------------------------------------------------------------|
| Search source      | Minimum: title, summary/abstract, author, topic, type, dan locale. PDF full-text menjadi opsi setelah ekstraksi diuji.              |
| Search engine awal | PostgreSQL full-text search; pg_trgm untuk pencocokan parsial/fuzzy seperlunya.                                                     |
| Ranking            | Prioritaskan kecocokan judul dan istilah penting; strategi ranking final ditetapkan melalui pengujian dataset aktual.               |
| UX search          | Debounce input, dukung Enter, clear button, loading, no-result, error dan pencegahan stale response.                                |
| SEO                | Halaman publik menghasilkan HTML yang dapat dirender crawler; gunakan SSG/ISR bila sesuai, SSR untuk data yang memerlukan dinamika. |
| Social sharing     | Open Graph title, description, image, dan canonical disediakan per publikasi.                                                       |
| Indexing policy    | Area account/admin diberi noindex; metadata publikasi yang digate tetap dapat diindeks sesuai policy.                               |

# 8. Persyaratan file dan media

- Cover dan image publik disimpan pada lokasi storage yang memang dapat diakses publik. File unduhan publikasi (PDF), termasuk yang ber-Access Level `public`, disimpan pada private bucket `publication-files`; tautan unduhan menuju route aplikasi yang memeriksa akses di server lalu menjawab 307 ke signed URL berumur 60 detik (amandemen M3-08, DECISIONS §2.14 butir 2; API-SPECIFICATION §5).

- PDF eksklusif disimpan pada private bucket; jangan pernah mengandalkan route tersembunyi atau nama file sulit ditebak sebagai kontrol akses.

- Upload memvalidasi MIME type, ekstensi, ukuran, status upload, dan metadata publikasi. Batas ukuran harus dikonfirmasi organisasi dan provider. Untuk file publikasi (M3-08): hanya PDF, isi file ikut diperiksa (bukan hanya MIME), batas 50 MB sesuai bucket `publication-files` yang dibuat Owner (DECISIONS §2.14 butir 4).

- Upload menggunakan storage adapter atau integrasi server-side sehingga file tidak ditulis ke filesystem ephemeral aplikasi.

- Video Learning Hub menggunakan embed/URL eksternal pada fase awal; tidak ada kebutuhan self-host video yang telah disahkan.

- File dapat dihapus/diarsip sesuai lifecycle konten dan kebijakan retensi, dengan perlindungan dari penghapusan tidak sengaja.

# 9. Persyaratan subscription dan pembayaran (fase lanjutan)

Subscription bukan prasyarat peluncuran MVP. Namun model entitlement harus cukup generik agar fase pembayaran tidak memerlukan perubahan besar pada aturan akses publikasi.

- Payment provider belum dipilih; Xendit dan Midtrans merupakan kandidat dalam diskusi, bukan keputusan final.

- Pemilihan gateway mempertimbangkan metode pembayaran yang relevan bagi pengguna Indonesia, recurring support, webhook, biaya, settlement, dokumentasi, dan persyaratan onboarding/legal.

- Webhook diverifikasi sesuai mekanisme provider, diproses idempotent, dan tidak mempercayai redirect browser sebagai bukti pembayaran.

- Perubahan status payment/subscription memutakhirkan entitlement secara server-side.

- Skenario uji mencakup sukses, gagal, pending, webhook duplikat, webhook terlambat, pembatalan, kedaluwarsa, perpanjangan, dan refund bila didukung policy.

- Aturan grace period, pembatalan, refund, perubahan plan, pajak, dan invoice merupakan keputusan bisnis/legal yang belum ditetapkan.

# 10. Persyaratan nonfungsional

| **ID**  | **Kategori**        | **Persyaratan**                                                                                                                                         |
|---------|---------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------|
| NFR-001 | SEO & rendering     | Halaman publik harus menghasilkan metadata spesifik dan HTML awal yang dapat diindeks; pilih SSG/ISR/SSR sesuai sifat data.                             |
| NFR-002 | Performance         | Optimalkan Core Web Vitals, ukuran gambar, font loading, cache, pagination, dan query; target angka ditentukan setelah baseline dan pengukuran staging. |
| NFR-003 | Security            | Authorization server-side, secret server-only, RLS untuk data pengguna, access control CMS, storage private untuk file eksklusif.                       |
| NFR-004 | Availability        | Gunakan managed services dan monitoring; definisikan SLO/uptime target sebelum production SLA disepakati.                                               |
| NFR-005 | Scalability         | Desain query/index, cache, asset storage, dan search dapat ditingkatkan tanpa memindahkan seluruh aplikasi.                                             |
| NFR-006 | Accessibility       | Target WCAG 2.2 AA sebagai baseline desain dan implementasi; keyboard, focus, semantic HTML, contrast, dan form errors.                                 |
| NFR-007 | Responsive          | Mendukung mobile, tablet, dan desktop tanpa overflow tak disengaja; uji minimal viewport kecil dan desktop laptop.                                      |
| NFR-008 | Localization        | UI dan content schema mendukung ID/EN; layout tidak mengasumsikan panjang teks tetap.                                                                   |
| NFR-009 | Maintainability     | TypeScript, lint, test, migrations in version control, dokumentasi konfigurasi, dan boundary data yang eksplisit.                                       |
| NFR-010 | Observability       | Error monitoring, uptime monitoring, log yang aman, correlation untuk webhook/unduhan, dan alert sesuai risiko.                                         |
| NFR-011 | Backup & recovery   | Backup terjadwal sesuai tier layanan dan uji restore berkala; tetapkan RPO/RTO setelah kebutuhan bisnis diketahui.                                      |
| NFR-012 | Privacy             | Minimalkan data personal, dokumentasikan tujuan/consent/retention, dan siapkan mekanisme akses/penghapusan sesuai legal review.                         |
| NFR-013 | Content reliability | Draft tidak bocor ke publik; perubahan publish, localization, dan file reference harus konsisten.                                                       |
| NFR-014 | Session safety      | Tangani session expiry, unauthorized, forbidden, retry, dan redirect kembali ke tujuan secara aman.                                                     |

# 11. Deployment dan lingkungan

| **Lingkungan** | **Tujuan**                                                 | **Konfigurasi minimum**                                                                                                                    |
|----------------|------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------|
| Development    | Pengembangan lokal dan integrasi awal.                     | Next.js lokal; Supabase dev; data uji; secret terpisah; migration terbaru.                                                                 |
| Staging        | Validasi vertical slice, QA, editor trial, dan regression. | Deployment preview/staging yang menyerupai production; Supabase staging; dataset uji realistis; tidak memakai data sensitif tanpa kontrol. |
| Production     | Layanan publik.                                            | Vercel production + Supabase production; backup, monitoring, SMTP, domain/DNS, secrets, access roles, dan storage policy final.            |

- Gunakan GitHub sebagai source control dan CI; setiap perubahan melalui pull request/preview deployment bila workflow tim mendukung.

- Environment variable dibedakan tiap environment; secret tidak masuk repository atau client bundle.

- Konfigurasi domain tetap pada registrar/Hostinger; DNS diarahkan ke hosting aplikasi sesuai deployment setup.

- Vercel Pro + Supabase Pro menjadi rekomendasi diskusi untuk produksi komersial; biaya final dan batas penggunaan harus diverifikasi sebelum aktivasi.

- Hostinger shared/Web App Hosting atau VPS tidak dijadikan baseline produksi pada dokumen ini; dapat dievaluasi ulang melalui benchmark jika biaya mengharuskan.

# 12. Strategi pengujian

| **Jenis tes**     | **Cakupan minimum**                                                               | **Contoh verifikasi**                                                                                  |
|-------------------|-----------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------|
| Unit              | Policy access, entitlement evaluator, utility locale/slug, schema validation.     | Anonymous cannot receive subscriber entitlement; expired entitlement returns deny.                     |
| Integration       | Payload + Postgres, Supabase Auth, Storage adapter, server route.                 | Create publication; upload private PDF; request download; server produces signed URL only after allow. |
| E2E               | Jalur publikasi, akun, gated download, dashboard.                                 | Editor publish; visitor reads summary; registered user is denied subscriber file; subscriber allowed.  |
| Security          | RLS, role boundary, secret exposure, object storage access, authorization bypass. | Direct private bucket URL denied; client cannot change role; service role key absent from client JS.   |
| SEO               | HTML metadata, sitemap, canonical, Open Graph, hreflang.                          | View source/metadata per locale and publication; crawlability check.                                   |
| Responsive & a11y | Keyboard, focus, contrast, form error, small viewport, zoom.                      | Navigable without mouse; focus visible; no clipped controls; content remains readable.                 |
| Recovery          | Backup restore, failed webhook retry, upload failure, session expiry.             | Restore to staging and verify data; duplicate webhook does not duplicate state transition.             |

## 12.1 Matriks pengujian akses minimum

| **Skenario**                            | **Visitor** | **Registered** | **Subscriber** | **Editor**   | **Admin** |
|-----------------------------------------|-------------|----------------|----------------|--------------|-----------|
| Public publication metadata             | Allow       | Allow          | Allow          | Allow        | Allow     |
| Public PDF download                     | Allow       | Allow          | Allow          | Allow        | Allow     |
| Registered-only PDF                     | Deny        | Allow          | Allow          | Deny (DEC-009) | Deny (DEC-009) |
| Subscriber PDF with active entitlement  | Deny        | Deny           | Allow          | Deny (DEC-009) | Deny (DEC-009) |
| Subscriber PDF with expired entitlement | Deny        | Deny           | Deny           | Deny (DEC-009) | Deny (DEC-009) |
| Open CMS editor                         | Deny        | Deny           | Deny           | Allow        | Allow     |
| Change staff role                       | Deny        | Deny           | Deny           | Deny         | Allow     |
| Read application or CV (M8-03)          | Deny        | Deny           | Deny           | Deny         | Allow     |

# 13. Technical spike dan urutan implementasi

Implementasi tidak disarankan menggunakan pola backend-first sampai seluruh backend dianggap matang. Gunakan fondasi tipis lalu vertical slice yang menguji setiap aliran dari database sampai UI.

| **Tahap**                               | **Eksperimen / pekerjaan**                                                                         | **Exit criteria**                                                              |
|-----------------------------------------|----------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------|
| Spike 1 — CMS + DB                      | Next.js + Payload + Supabase Postgres; buat satu koleksi Publication sederhana.                    | Build berhasil; create/read/update; migration dan runtime connection terbukti. |
| Spike 2 — Auth + role                   | Supabase Auth untuk akun publik; Payload auth untuk staf; test boundary.                           | User publik tidak dapat masuk admin; staff role terverifikasi di server.       |
| Spike 3 — Storage + gating              | Upload PDF ke private bucket; access level public/registered/subscriber; signed URL.               | Semua kasus allow/deny pada matriks akses berhasil.                            |
| Foundation                              | Repo, TypeScript, lint, test, CI, environment dev/staging/prod, locale route, logging, migrations. | Tim dapat membuat dan mengirim perubahan ke staging secara repeatable.         |
| Vertical slice 1: Publication           | CMS entry → list/detail SSR/SSG/ISR → SEO → search → public download.                              | Editor mencoba konten nyata; pengunjung dapat menemukan dan membaca publikasi. |
| Vertical slice 2: Account & entitlement | Registrasi/login → account view → manual grant → gated download.                                   | E2E access test lengkap dan security review awal lulus. Fase (DECISIONS §2.8): registrasi/login + unduhan `registered` pra-launch (M5); manual grant subscriber Phase 2 (M7). |
| Vertical slice 3: Learning Hub          | Model konten → admin → catalog → detail/embed.                                                     | Konten pembelajaran dikelola editor dan bekerja di mobile. Fase: pra-launch, M3-11–M3-13 (DEC-014; DECISIONS §2.8). |
| Phase 2: Subscription                   | Sandbox payment → verified webhook → subscription state → entitlement → user account.              | Payment lifecycle, duplicate/late webhook, dan expiry diuji.                   |
| Release hardening                       | SEO, performance, a11y, backup/restore, monitoring, legal/privacy, migration/redirect.             | Checklist launch disetujui dan pemulihan terbukti.                             |

# 14. Kriteria penerimaan sistem MVP

Catatan fase (DECISIONS §2.8, 2026-11-12): butir akun dan akses (13–17) berlaku saat launch untuk level `registered` (M5); bagian subscriber dari butir 14–15 berlaku di Phase 2 (M7). Butir 19 (Learning Hub) berlaku saat launch.

9.  Next.js dapat dibuild dan dideploy ke staging dengan koneksi database yang stabil.

10. Payload dapat mengelola publikasi, penulis, topik, file, dan konten yang disepakati tanpa menyimpan upload permanen di filesystem aplikasi.

11. Halaman publik mendukung ID/EN sesuai model localization final, metadata SEO, dan social preview.

12. Pencarian publikasi berfungsi pada field minimum yang ditetapkan.

13. Supabase Auth mengelola akun umum; Payload mengelola akun staf dan role editorial.

14. Aturan access level public/registered/subscriber terimplementasi di server.

15. File private tidak dapat diakses langsung tanpa authorization; signed URL hanya dibuat setelah policy check.

16. RLS untuk data publik user aktif dan diuji; access control Payload untuk staff content aktif dan diuji.

17. Area akun dan admin memiliki noindex dan perlindungan route/operation di server.

18. Automated tests meliputi matriks akses; backup restore staging dan monitoring dasar telah diverifikasi.

19. Learning Hub (DEC-014) menampilkan katalog per tema, embed video/playlist YouTube, panduan, dan toolkit yang dapat diunduh publik tanpa login (FR-018, FR-019, FR-029).

20. Acara (FR-021) dan Bergabung (FR-030, FR-031) pra-launch (M8; PRD §13 AC 11 dan 12) tampil dan berfungsi sesuai DECISIONS §2.27; lamaran dan CV tidak dapat dibaca selain oleh Admin.
# 15. Keputusan teknis yang masih terbuka

| **ID** | **Isu**                        | **Keputusan yang dibutuhkan**                                                                           |
|--------|--------------------------------|---------------------------------------------------------------------------------------------------------|
| T-01   | Payload + Supabase integration | Validasi versi Payload, adapter Postgres, connection pooling, migration workflow, dan schema ownership. |
| T-02   | Localization model             | Linked records atau field localization; slug dan fallback.                                              |
| T-03   | Storage adapter                | Pilih adapter/integrasi Supabase Storage dan strategi upload dari Payload.                              |
| T-04   | Search scope                   | Apakah PDF text extraction masuk MVP; definisi relevansi dan filter.                                    |
| T-05   | Subscription model             | Plan, status, period, grace period, cancel/refund, renewal, payment provider.                           |
| T-06   | Staff and public user identity | Diputuskan DEC-009 (2026-11-09): staf = Editor/Admin di Payload; file eksklusif di situs publik hanya lewat akun publik dengan entitlement.    |
| T-07   | Operational admin features     | Manajemen user, grant entitlement, analytics, finance; custom view Payload atau route internal.         |
| T-08   | Hosting and region             | Konfirmasi Vercel/Supabase plan, database region, egress, backup, dan total cost.                       |
| T-09   | Email and deliverability       | Provider SMTP, domain authentication, transactional templates, dan notification policy.                 |
| T-10   | Privacy/legal                  | Data fields, retention, user deletion, consent, publication rights, dan terms subscription.             |

# Glosarium

| **Istilah**        | **Definisi dalam konteks project**                                                                  |
|--------------------|-----------------------------------------------------------------------------------------------------|
| RLS                | Row Level Security pada PostgreSQL/Supabase untuk membatasi baris berdasarkan identitas dan policy. |
| SSR                | Server-Side Rendering; HTML dihasilkan pada request.                                                |
| SSG                | Static Site Generation; halaman dibuat saat build.                                                  |
| ISR                | Incremental Static Regeneration; halaman statis dapat diregenerasi.                                 |
| Webhook idempotent | Pemrosesan event yang aman terhadap pengiriman event yang sama lebih dari sekali.                   |
| MFA                | Multi-Factor Authentication untuk lapisan autentikasi tambahan.                                     |
| Noindex            | Instruksi agar halaman tertentu tidak dimasukkan ke indeks mesin pencari.                           |
