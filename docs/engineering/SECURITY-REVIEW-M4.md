# Security Review M4 (M4-02, bagian kode PR-1)

**ID:** ENG-SECREV-M4 · **Status:** Selesai untuk PR-1 `feat/m4-01-02-hardening`; butir Owner dan PR-2 masih terbuka · **Tanggal:** 2026-11-27 (UTC)

Dasar: TEST-PLAN §9 (daftar periksa keamanan), RELEASE-CHECKLIST §3, DECISIONS §2.22 (keputusan 6, 10, 11, 12, 16) dan jawaban Owner 2026-11-27 atas rencana PR-1 ("Setuju semua", jawaban 4, 5, 6, 9, 10). Kode yang diperiksa: HEAD `422217b` ditambah perubahan PR-1 di bawah. Tinjauan ini membaca kode dan menjalankan tes; tidak ada uji penetrasi terhadap Preview atau Production, dan setelan dashboard (Supabase, Vercel, Cloudflare, GitHub) tidak diperiksa dari repo.

Hasil per baris: **OK** (sudah benar, dengan bukti), **Diperbaiki** (diubah di PR-1), **Owner** (butuh setelan dashboard atau keputusan; tidak diubah di kode), **Keputusan** (risiko yang sudah diterima di DECISIONS). Sesuai jawaban Owner 10, temuan yang dapat dieksploitasi dan belum diperbaiki tidak ditulis rinci di sini; rinciannya disampaikan langsung ke Owner.

## 1. Perubahan kode PR-1 (Area S)

Commit: `137e2b6` (S2, S3, S7b, S7c), `db0903e` (S4), `581fc37` (S5, S7a), `ec94668` (S6).

| ID | Temuan | Perubahan | Bukti |
|---|---|---|---|
| S2 (5a) | Di Production nanti (sesudah PR-2 membuka gerbang CMS), halaman "create first user" Payload dan endpoint first-register akan bisa dijangkau. Payload sendiri menolak first-register bila sudah ada user, tetapi itu satu-satunya penghalang. | `proxy.ts` `firstUserGuard`: dengan `VERCEL_ENV=production`, `/admin/create-first-user` (prefix) dan `/api/users/first-register` (persis atau lebih dalam; huruf besar/kecil, garis miring akhir, dan escape `%` dinormalkan seperti pencocokan Payload) selalu 404 + `noindex` + `no-store`, untuk semua method, sebelum gerbang akun dan CMS (keputusan 6). Preview dan lokal tidak berubah. | PX11–PX13 (`tests/unit/proxy.test.ts`; PX13 juga memeriksa urutan pemanggilan di `proxy()`), G3.11/G3.12 (`tests/build/env-gate-http.test.ts`, mode off/prod) |
| S3 (5b) | `robots.txt` Production mengizinkan crawler membuka route unduhan. | `lib/seo/metadata.ts` `robotsFor(true)`: `Disallow: /api/files/` dan `Disallow: /api/learning-hub/files/` (keputusan 16, jawaban Owner 6). Non-Production tetap `Disallow: /`. Route tetap mengirim `X-Robots-Tag: noindex`. | SEU8, SEU9 (`tests/unit/seo.test.ts`), G9.4 (mode prod), SE6 (`seo`, lokal tidak berubah) |
| S4 (5c) | FR-026: tidak ada jejak unduhan sama sekali. | Kedua route unduhan menulis tepat satu baris `console.info` per request (sesudah cek CMS): JSON `{event, fileId, level, result}`; `fileId` null untuk segmen yang bukan id (input mentah tidak pernah ditulis); `result` ∈ `allowed`, `login`, `denied`, `not-found`, `unavailable`. Tanpa id pengguna, email, IP, URL, query, atau signed URL (keputusan 10; route toolkit dengan event `toolkit-download`, jawaban Owner 5). `decideFileDownload` kini membawa `level` di setiap keputusan. | FU12 (`tests/unit/publication-files.test.ts`), RDU1–RDU3 (`tests/unit/registered-downloads.test.ts`), DL14 (`downloads`), RF10 (`registered`, juga tanpa id/email pengguna, cookie, `X-Amz`, `supabase.co`), TK12 (`toolkits`) |
| S5 (5d) | Lockout login staf hanya default Payload yang implisit; upgrade bisa mengubahnya diam-diam. | `payload/collections/Users.ts`: `maxLoginAttempts: 5`, `lockTime: 600000` ditulis eksplisit (sama dengan default Payload 3.93.0; kolom `login_attempts`/`lock_until` sudah ada sejak migrasi awal, jadi tanpa migrasi). | RU1 (`tests/unit/roles.test.ts`), AD8 (`admin`: lima password salah mengunci Editor fixture; password benar lalu ditolak 401 "locked", tanpa token, `lockUntil` ±10 menit) |
| S6 (5e) | Tes `about` dan `learning-hub` bisa jalan di atas global yang tayang dengan teks fixture, lalu memulihkan keadaan kotor itu (pelajaran M5). | `tests/helpers/global-state.ts` `assertCleanPublishedGlobal`: `before()` menolak mulai bila tampilan published snapshot memuat `[FIXTURE]`, sebelum menulis apa pun dan sebelum snapshot disimpan (jadi `after()` tidak memulihkan apa pun). Pesan hanya menyebut slug. | LHU10 (`tests/unit/learning-hub.test.ts`), `before()` di `about` dan `learning-hub` |
| S7a | Cookie sesi staf `payload-token` tanpa atribut `Secure` (default Payload `secure: false`). | `Users.auth.cookies.secure` = `true` bila `VERCEL_ENV` `production` atau `preview` (keduanya https); lokal http tetap tanpa `Secure`. `SameSite=Lax` tetap default Payload. | RU1 |
| S7b | Tidak ada header keamanan; halaman (termasuk `/admin`) dapat di-frame situs lain (clickjacking). | `next.config.ts` `headers()` untuk `/:path*`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` (jawaban Owner 9; tanpa CSP penuh). Syarat iframe jawaban 9: `payload/` tidak memakai Live Preview, dan di `@payloadcms/ui` 3.93.0 iframe hanya dirender `IframeLoader`/`LivePreview` (Live Preview, tidak dikonfigurasi; tanpa `object`/`embed`); `PreviewButton` adalah tautan `target="_blank"`, jadi pratinjau staf membuka tab baru. Karena itu `DENY`/`'none'`. Dicek di browser dengan Editor fixture (konten locale `id`, UI admin bahasa Inggris): AM1 membuka halaman edit publikasi (responsnya membawa `X-Frame-Options: DENY` dan `frame-ancestors 'none'`), drawer upload field `files` ("Create New": kosong, lalu dengan satu PDF dipilih; tidak disimpan), dan halaman create `publication-files`, semuanya tanpa iframe; AM3 menekan tombol Preview: tab baru membuka draf (banner pratinjau, `data-preview="true"`), tanpa iframe di tab itu maupun di halaman edit. Iframe YouTube adalah situs ini yang mem-frame youtube-nocookie.com, jadi tidak terdampak; `allow` iframe itu tidak memakai kamera, mikrofon, atau lokasi. | SH1 (`tests/unit/security-headers.test.ts`), G13.1–G13.5 (`/`, `/robots.txt`, `/admin/login`, `/id/publications`, `/api/files/abc/download`), AM1 dan AM3 (`tests/e2e/admin.spec.ts`) |
| S7c | `withPayload` menambah `X-Powered-By: Next.js, Payload` di setiap respons (menyebut stack, tidak berguna bagi pengunjung). | `poweredByHeader: false` di `next.config.ts`. | SH2, G13 (tanpa `X-Powered-By`) |

Catatan pengamatan: header `next.config.ts` juga terpasang pada 404 tertutup dari `proxy.ts` (G13.3, OBSERVED di mode off/prod).

## 2. TEST-PLAN §9

| Cek | Bukti | Hasil |
|---|---|---|
| IDOR lintas id pengguna | Akun publik hanya membaca user dari sesi sendiri (`getUser()`, `lib/auth/`); tidak ada endpoint publik ber-id pengguna. User Payload: `isAdminOrSelf` (roles.test.ts; E2, E4 di `access`). | OK |
| IDOR lintas id file | `GET /api/files/{id}/download` dan `/api/learning-hub/files/{id}/download` membaca file dan publikasi/toolkit tayangnya sebagai anonim di setiap request; id tidak valid, draf, unpublish, `subscriber`, file milik route lain: 404 yang sama. Sesi staf bukan bypass (DEC-009). | OK — DL5, RF2, RF3, TK5, RDU1–RDU3 |
| Eskalasi hak lewat metadata signup atau update profil | `signUp` tanpa `options.data` (AUU, `tests/unit/auth-actions.test.ts`); metadata role palsu tidak memberi akses Payload (AB2 `auth-boundary`); Editor tidak bisa mengubah `role` sendiri (E3). | OK |
| CSRF / sesi | Form akun: cek `Origin` = host request (`lib/auth/validation.ts` `isSameOrigin`, AU1, G11.3). Server Functions Payload = Server Actions Next (cek Origin bawaan Next). REST Payload dengan cookie: `SameSite=Lax`. Allow-list `csrf` Payload masih kosong, sehingga cookie staf diterima dari Origin mana pun selama browser mengirimnya. | OK untuk launch; rekomendasi O1 |
| XSS (rich text, embed, judul, kata cari, konten CMS) | Tidak ada `richText`, `dangerouslySetInnerHTML`, atau `innerHTML` di `app/`, `components/`, `lib/`; React meng-escape semua teks. `q` dinormalkan dan di-escape (SR8). Sumber YouTube divalidasi saat simpan dan URL embed dibangun dari ID (LHU2, LHU2b). Tanpa CSP penuh (jawaban Owner 9). | OK; CSP penuh = rekomendasi O8 |
| SQL injection / penyalahgunaan filter | Pencarian lewat drizzle dengan parameter (SRU7); filter indeks hanya nilai yang dikenal (IXU8); REST anonim dengan `where` ditolak 403 (A1.x, RD8, AB6). | OK |
| Open redirect lewat return URL | `readReturnPath`: hanya `/{id,en}/publications/{slug}` dengan `SLUG_PATTERN`, maks. 200 karakter (RDU4, RF6, AUU); `/api/preview/exit` hanya path detail, `/`, atau `/admin/collections/publications/{id}` (PVU4, PVU10, PV9, PV11, PV12); `redirect` login admin dibangun `proxy.ts` dari path sendiri (PX2). | OK |
| Upload: MIME palsu, ukuran, nama file, PDF rusak | `publication-files` dan `toolkit-files`: hanya PDF, cek isi (header dan trailer), batas 50 MB, `status` diatur sistem (DL1–DL3, FU8, TK1); presign client upload hanya staf (DL12, TK9); nama file di `Content-Disposition` dibersihkan (FU10); PDF disajikan sebagai attachment dari domain Supabase. `media` (bucket publik, cover) menerima PNG/JPEG/WebP dan juga PDF. | OK; catatan O7 |
| Akses URL objek langsung dan bocornya signed URL | URL objek publik, objek tanpa auth, dan S3 tanpa tanda tangan ditolak (DL7, TK7); signed URL hanya di `Location` 307, TTL 60 s, `no-store` (DL4, DL11, FU6, RF9); tidak ada di HTML, payload RSC, sitemap, atau OG (DLU3, RF7, SE5, TKUI4); tidak ada di log (S4). URL yang sudah terbit tetap berlaku sampai kedaluwarsa (batas yang terdokumentasi). | OK |
| Rate limiting dan penyalahgunaan (unduhan, auth) | Lockout login staf per akun (S5); rate limit Supabase Auth (dashboard); rule WAF Vercel untuk `/api/files/*`, POST `/{locale}/auth/*`, `/api/users/login` (keputusan 11). Tanpa CAPTCHA (keputusan 11). | Owner — Jalur I-B (rule WAF); trade-off lockout disampaikan ke Owner |
| Secret scanning dan inspeksi bundle klien | `scripts/secret-scan.mjs` sebelum setiap commit; `test:build-matrix` memindai log build, `.next/static`, `.next/server`; ASU1 (tanpa `SECRET_KEY`, `SERVICE_ROLE`, `NEXT_PUBLIC_` di kode app; Supabase hanya di `lib/auth/`); source map browser produksi mati (default Next). | OK; GitHub secret scanning = Jalur I-D |
| MFA staf dan sesi kedaluwarsa | Tanpa MFA `/admin` (keputusan 12). Sesi Payload 2 jam (`tokenExpiration` 7200), sesi server-side (`useSessions`), logout mencabut sesi. Sesi publik: JWT dan refresh Supabase (setelan dashboard). | Keputusan (MFA); sesi publik = O4 |

## 3. RELEASE-CHECKLIST §3

| Butir | Bukti | Hasil |
|---|---|---|
| Tidak ada secret di repo, log, source map, bundle klien, respons publik | Lihat baris secret scanning di §2; log galat hanya nama galat (`readErrorLabel`, RDU6, H8); baris FR-026 tanpa data pengguna (RF10); `.env.example` hanya nama variabel. | OK |
| Service-role key server-only dan sempit | `APP_SUPABASE_SECRET_KEY` hanya di helper tes, tidak di kode app, Vercel, atau CI (ASU1, `.env.example`); kunci S3 hanya di `payload/storage.ts` dan `payload.config.ts` (server). | OK |
| Tes RLS dan access control Payload lulus | I2 RLS di setiap tabel `public` (`db-invariants`); `access`, `guards`, `registered`, `toolkits`; project APP tanpa tabel aplikasi (§2.18 keputusan 8). | OK — hasil run integrasi di commit PR-1 |
| Semua endpoint sensitif diotorisasi di server | Route unduhan (S4 dan §2), `/api/preview` (PV1–PV4), presign (DL12), REST Payload (access control, G4.2/G4.3), first-user di Production (S2). | OK |
| Akses bucket/objek privat ditolak tanpa otorisasi | DL7, TK7. | OK |
| URL/isi file privat tidak ada di HTML, payload hidrasi, sitemap, OG | DLU3, RF7, SE5, SE8, TKUI4. | OK |
| Role staf dan kebijakan MFA ditinjau | Editor/Admin (DEC-009, DEC-016; E1–E11, roles.test.ts); tanpa MFA (keputusan 12) dengan kompensasi lockout (S5), WAF, MFA di akun dashboard Owner. | Keputusan; MFA akun dashboard = Owner |
| Rate limiting dan perlindungan abuse | Lihat §2. | Owner — Jalur I-B |
| Privasi: pemberitahuan, tujuan, dasar hukum, retensi, hapus, kontak | Draf `/{locale}/privacy` dibuat di Area U; kontak privasi, reviewer hukum, dan retensi masih OPEN (DECISIONS §2.22 keputusan 9, jawaban Owner 2 dan 3). **2026-12-16:** kebijakan final tanpa reviewer hukum, retensi dan penghapusan ditetapkan (DEC-020 Accepted untuk MVP, DECISIONS §2.29). | Owner — selesai 2026-12-16 (tayang sesudah merge) |
| Kontak dan proses respons insiden | Belum ada di dokumen. | Owner — OPEN (O9) |

## 4. Audit dependency (`bun audit`, 2026-11-27)

14 advisory (9 moderate, 5 low); tidak ada yang diubah di PR-1 (pin Next 16.4.4 dan Payload 3.93.0 dijaga, aturan tech §1).

| Paket | Advisory | Relevansi bagi Mahira | Hasil |
|---|---|---|---|
| `next` 16.4.4 | 7 moderate, diperbaiki di 16.4.5 (rilis keamanan November 2026): `use cache`/`unstable_cache` lintas root param (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8, GHSA-rhh4-g77r-r9qj), shell cache poisoning self-hosted (GHSA-vvgp-ww4w-46vf), framing respons self-hosted (GHSA-pc58-hwjq-p385), cookie di header internal route Edge (GHSA-f3mh-rxg3-f5g2), SVG di Image Optimization (GHSA-7qx7-33qx-rqx2) | Kode tidak memakai `"use cache"` atau `unstable_cache`; deploy di Vercel (bukan `next start` self-hosted) dengan `partialPrefetching: true`; tidak ada route Edge; `next/image` hanya `unoptimized` tanpa `remotePatterns`. Tidak ada jalur terdampak yang ditemukan. | Owner — O5 (upgrade patch ke 16.4.5 dengan cek ulang DEC-006) |
| `dompurify` (lewat `@payloadcms/ui` → monaco-editor) | 5 low | Hanya di UI `/admin` (editor kode Monaco), tidak dipakai situs publik. | Owner — ikut upgrade Payload berikutnya |
| `minimatch` (eslint), `esbuild` (tsx, drizzle-kit) | moderate | Tooling dev/tes; tidak ada di runtime produksi. | Diterima; ikut upgrade tooling |

## 5. Butir untuk Owner dan PR-2 (tidak diubah di kode PR-1)

Huruf Jalur I mengikuti urutan di rencana PR-1: A region function `dub1`, B rule WAF, C DMARC, D secret scanning + push protection GitHub, E Web Analytics + Speed Insights. Langkah lengkapnya ditulis di ENVIRONMENTS §3.1 pada langkah dokumen PR-1.

| ID | Butir | Rekomendasi | Kapan |
|---|---|---|---|
| O1 | Allow-list `csrf` Payload kosong (cookie staf diterima dari Origin mana pun; `SameSite=Lax` satu-satunya penghalang). | PR-2, bersama pembukaan gerbang Production: `csrf` = origin produksi (`https://mahira.id`) dan origin Preview dari variabel sistem Vercel. Mengubah perilaku request staf, jadi butuh persetujuan Owner dan uji `/admin` di Preview. | PR-2 |
| O2 | Halaman `/admin` Payload tidak mengirim `noindex`; sesudah PR-2 membuka CMS di Production, `/admin/login` bisa diindeks (robots Production `Allow: /`). | PR-2: `X-Robots-Tag: noindex` untuk `/admin` di `proxy.ts` saat CMS hidup. | PR-2 |
| O3 | Rule WAF dan GitHub secret scanning belum aktif. | Jalur I-B (rule WAF, mode Log satu minggu lalu 429) dan Jalur I-D (secret scanning + push protection), ENVIRONMENTS §3.1. | Jalur I |
| O4 | Masa berlaku sesi publik (JWT, refresh token) diatur di dashboard Supabase, tidak di repo. | Cek setelan Auth project `mahira.id` bersama setelan Auth produksi (di luar PR-1). | PR-2 |
| O5 | Next 16.4.4 punya 7 advisory moderate yang diperbaiki di 16.4.5 (§4). | Setujui upgrade patch ke 16.4.5 (exact), lalu jalankan cek ulang DEC-006 (ENVIRONMENTS §3.1). | Sebelum rilis 1.0.0 |
| O6 | Trade-off lockout login staf (keputusan 12, jawaban Owner 4). | Rincian dan mitigasi disampaikan langsung ke Owner (jawaban Owner 10). | Sebelum PR-2 |
| O7 | Koleksi `media` (bucket publik) juga menerima PDF; staf bisa salah mengunggah PDF terbatas ke bucket publik. | Keputusan Owner: hapus `application/pdf` dari `media` (mengubah perilaku admin) atau cukup aturan editorial "PDF selalu lewat Publication Files". | Sebelum isi konten M4-05 |
| O8 | Tanpa Content-Security-Policy penuh (jawaban Owner 9). | Tinjau CSP penuh (script-src dengan nonce) sesudah launch. | Pasca-launch |
| O9 | Kontak dan proses respons insiden belum ditetapkan (RELEASE-CHECKLIST §3). | Owner menetapkan kontak dan langkah singkat (siapa dihubungi, rotasi kunci, pemberitahuan pengguna). | Sebelum rilis 1.0.0 |
| O10 | Kontak privasi, reviewer hukum, retensi log/analytics (DECISIONS §2.22 keputusan 9; jawaban Owner 2, 3). | Selesai 2026-12-16: kontak `privacy@mahira.id`, reviewer hukum opsional dengan pemicu (DATA-PRIVACY-INVENTORY §10.0), retensi log dan analytics = bawaan Vercel dan Supabase menurut dokumentasi resmi (DECISIONS §2.29). Sebelumnya OPEN dengan "belum ditetapkan" di draf. | Selesai |

**Status PR-2 (2026-11-29; DECISIONS §2.23 dan §2.24; bukti TEST-PLAN §12.2 "Hasil M4 PR-2").**
- **O1 (csrf) — dikerjakan, Owner setuju (jawaban A).** `payload/csrf.ts`: `https://mahira.id`, di Preview `https://${VERCEL_URL}` dan `https://${VERCEL_BRANCH_URL}`, lokal `localhost` 3000/3100/3200. Efek bagi Owner: `/admin` hanya lewat `https://mahira.id`; tautan `/admin` dari situs lain menampilkan login. Diuji AD9, AD10 dan uji rusak `csrf: []`; `/admin` di Preview dicek Owner di Cek Preview PR-2 B.
- **O2 (`noindex` untuk `/admin`) — dikerjakan.** Header `X-Robots-Tag: noindex` pada semua jawaban `/admin` dan `/admin/*` saat CMS hidup (PX14, G16, smoke S4); Owner mengecek di Cek Preview PR-2 C.
- **O4 (masa sesi) — terverifikasi, langkah Owner.** Docs Supabase "User sessions": plan Free hanya punya JWT expiry (bawaan 3600 detik) dan deteksi pemakaian ulang refresh token; time-box, timeout tidak aktif, dan satu sesi per pengguna khusus Pro. Dibiarkan bawaan; Owner mencatat nilai di dashboard (ENVIRONMENTS §3.1 go-live G).
- **O5 (Next 16.4.5) — dikerjakan.** Next dan `eslint-config-next` di-pin exact `16.4.5` (`059b8bc`); semua cek DEC-006 dijalankan dan lulus (TEST-PLAN §12.2); `.kiro/steering/tech.md` diperbarui.
- **O7 (`application/pdf` di `media`) — dikerjakan, Owner setuju.** Koleksi `media` hanya menerima `image/png`, `image/jpeg`, `image/webp` (MDU1); PDF hanya lewat Publication Files atau File toolkit.
- **O9 (kontak insiden) — dikerjakan.** `incident@mahira.id` dan runbook insiden (ENVIRONMENTS §8); kontak privasi `privacy@mahira.id` di halaman privasi draf (O10 sebagian: reviewer hukum dan retensi tetap OPEN).
- **O3** mengikuti Jalur I (selesai; WAF 429, go-live N, dilaporkan Owner berlaku per 2026-12-15, DECISIONS §2.26 butir 7); **O6** disampaikan langsung ke Owner; **O8** pasca-launch.

## 6. Verifikasi

Rincian ada di pesan commit di atas. Ringkasnya, pada pohon kode Area S gabungan (Node v26.13.0):

- `bun run lint` 0 error; `bunx tsc --noEmit` 0; `bun run test` 267/267.
- `bun run test:build-matrix` keenam mode PASS.
- Integrasi dengan build, `--only homepage,admin,seo,downloads,about,learning-hub,toolkits,registered,auth,account-pages,db-invariants`: run 1 lulus sampai `learning-hub`, lalu dihentikan batas waktu 30 menit tool agen saat `toolkits` (bukan kegagalan tes); run 2 dengan build yang sama (`--skip-build --only toolkits,registered,auth,account-pages,db-invariants`) PASS, dan cleanup awal `toolkits` membuang sisa run 1. Total 2 run.
- Deliberate break untuk S2–S7: setiap guard dirusak, tes unit, build-matrix, dan integrasinya gagal dengan alasan yang benar, lalu file dipulihkan byte-identik (hash dibandingkan).
- Sebelum setiap run integrasi dan sesudah run yang terhenti, cek read-only `mahira-cms`: staf hanya `admin` = 1; tidak ada `[FIXTURE]` di global About dan Learning Hub yang tayang.

- Cek iframe S7b di browser (review akhir pass 1, temuan S1): `bun run test:e2e --project desktop --grep "AM[0-9]"` lulus 3/3 (AM1–AM3). Deliberate break dengan satu build: `allowCreate: false` pada field `files` membuat AM1 gagal di tombol "Create New", dan URL Preview yang salah membuat AM3 gagal menunggu tab draf; AM2 tetap lulus; file dipulihkan byte-identik.

Run integrasi penuh satu kali tetap dijalankan di gerbang akhir PR-1.
