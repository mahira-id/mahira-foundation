# Data Privacy Inventory & Governance Register

**ID:** LEGAL-PRIV-001 · **Status:** Initial inventory / requires legal review · **Version:** 0.1.0

> Dokumen ini adalah inventaris teknis dan operasional awal, bukan pendapat hukum atau pernyataan kepatuhan. Organisasi harus meminta tinjauan penasihat hukum/privasi yang memahami hukum Indonesia, termasuk UU Pelindungan Data Pribadi, peraturan pelaksana, kontrak provider, serta konteks organisasi.

## 1. Purpose

Mencatat data pribadi yang mungkin diproses, tujuan, dasar pemrosesan yang perlu dikonfirmasi, akses, retensi, penghapusan, vendor, dan kontrol. Isi tabel berdasarkan implementasi nyata; jangan menganggap semua field sudah disetujui untuk dikumpulkan.

## 2. Data inventory (proposed, validate before collection)

| Data category | Potential fields | Purpose | System/owner | Access | Retention decision |
|---|---|---|---|---|---|
| Public account identity | Auth UUID, email, verification status | Login/account identity | Supabase Auth | User and authorized server operations | TBD with legal/business need. |
| Profile | Display name, optional organization/role/preferences | Personalize account and attribution | Supabase app profile | Own user; authorized staff only if justified | TBD; minimize fields. |
| Authentication/security events | Login timestamps, failed attempts, session metadata | Account security and abuse prevention | Auth/provider/security logs | Restricted ops | Provider limits and legal review. |
| Entitlement | User reference, scope, source, validity, status | Enforce document access | Supabase app-owned data | User may read sanitized own status; staff permission for grants | Keep while needed to prove access rights; exact period TBD. |
| Download audit | User/asset reference, time, decision, request correlation | Security, abuse investigation, usage reporting if approved | Supabase app-owned data | Restricted; minimize exposure | TBD; do not collect unnecessary device fingerprint. |
| Staff account | Email, role, status, MFA/security events | CMS operation and accountability | Payload | Admin and authorized staff | Employment/contract lifecycle policy TBD. |
| Editorial attribution | Author name, biography, affiliation, portrait | Publication metadata | Payload | Public when published; editor manages | Publication/archive policy; image consent/rights required. |
| Join application (M8-03, draf) | Nama lengkap, email, telepon/WhatsApp, kota domisili, status saat ini, institusi atau organisasi, bidang studi atau keahlian, motivasi, ketersediaan (tanggal mulai dan durasi), URL LinkedIn/portofolio, pengalaman relevan, sumber tahu Mahira, waktu persetujuan, locale halaman, peluang yang dilamar, status lamaran | Meninjau lamaran bergabung ke Mahira | Payload `applications` di DB `mahira-cms` (Supabase `eu-west-1`) | Admin saja (bukan Editor); tidak ada pembaca publik; pelamar hanya melihat konfirmasi di layar | **TBD (DEC-020)**: menunggu reviewer hukum; penghapusan atas permintaan lewat `privacy@mahira.id`. Form tertutup di Production sampai M8-04. Salinan ikut set `ops:backup` (§5). |
| Join application CV (M8-03, draf) | Berkas PDF CV (paling besar 2 MB; isinya dikendalikan pelamar dan dapat memuat data pribadi lain) | Meninjau lamaran | Payload `application-cvs`, objek di bucket privat `applications` (Supabase project `mahira.id`, `eu-central-1`) | Admin saja lewat signed URL 60 detik | **TBD (DEC-020)**; sama dengan baris di atas. Sejak jawaban Owner 5 (DECISIONS §2.27) `ops:backup` juga menyalin file CV bucket `applications` (§5). |
| Contact/newsletter | Email, message, consent/unsubscribe state | Reply or newsletter delivery | Provider TBD | Limited editorial/communications role | Purpose-specific retention and unsubscribe rules. |
| Payment (Phase 2) | Provider reference, transaction status, invoice/receipt data | Billing and entitlement | Payment provider + Supabase reference data | Finance/authorized admin | Legal/accounting requirements to be confirmed. |

## 3. Data minimization

- Collect only fields required for a defined product purpose.
- Avoid collecting date of birth, identity number, home address, phone, sensitive traits, or precise location unless a documented necessity and legal approval exist.
- Form Bergabung (M8-03): tidak pernah dikumpulkan NIK/KTP, tanggal lahir, foto, agama, status perkawinan, dan alamat lengkap (DECISIONS §2.27); tidak ada field untuk itu. Nomor telepon/WhatsApp dikumpulkan dengan kebutuhan terdokumentasi (menghubungi pelamar) dan menunggu persetujuan reviewer hukum (§10.2). CV dapat memuat data lain yang dipilih pelamar sendiri; aplikasi tidak memprosesnya.
- Do not store payment card data; use provider-hosted/tokenized flow where selected and validated.
- Separate public author profile data from private account profile data.
- Never expose internal entitlement notes, security logs, staff details, or billing metadata publicly.

## 4. Purpose and lawful basis register

For each actual processing activity, stakeholder/legal reviewer must document purpose, applicable lawful basis/consent requirement, data subject notice, controller/processor roles, and any cross-border transfer implications. Do not use a generic consent checkbox for unrelated purposes. Newsletter consent should be separate from account registration unless counsel approves another lawful basis.

## 5. Data subject requests and lifecycle

Define and test workflows for:
- access/copy request;
- correction/update;
- deletion/erasure where applicable;
- consent withdrawal where consent is the basis;
- account closure;
- retention exception and legal hold;
- complaint/contact escalation.

Account deletion must account for dependent records, publication authorship, audit integrity, billing references, and provider retention. Decide whether to delete, anonymize, or retain restricted records under approved legal obligations. Do not cascade-delete records blindly.
Lamaran Bergabung (M8-03): penghapusan atas permintaan lewat `privacy@mahira.id`, dilakukan Admin di `/admin` (hapus lamaran, lalu CV-nya). Jadwal hapus dan retensi lamaran **TBD** sampai reviewer hukum menetapkannya (DEC-020, §10.2); sejak jawaban Owner 5 (DECISIONS §2.27, 2026-12-16) setiap set `bun run ops:backup` memuat baris lamaran (`pg_dump` tabel `applications` dan `application_cvs`) dan file CV (salinan bucket `applications`, SHA-256 per file di `manifest.json`), disimpan Owner di drive eksternal terenkripsi (BitLocker To Go, empat set mingguan terakhir; ENVIRONMENTS §7). Penghapusan dan retensi salinan backup itu **TBD** untuk reviewer hukum: lamaran yang dihapus di `/admin` tetap ada di set lama sampai set itu dihapus.

## 6. Security and vendor register

For each vendor (hosting, database, storage, email, analytics, monitoring, payment), record service, data categories, region/location, subprocessor information, contract/DPA status, retention/deletion behavior, incident notification path, and access owner. Provider features and region claims must be verified from current contracts/settings, not copied from old AI chat.
Bucket `applications` (M8-03): privat, project APP `mahira.id` (Supabase Storage, `eu-central-1`), hanya untuk CV lamaran; data lamaran di DB `mahira-cms` (`eu-west-1`). Keduanya di luar Indonesia dan dinilai bersama penyedia lain di §10.2 dan §10.3. Status: draf, menunggu reviewer; lokasi diverifikasi dari pengaturan penyedia, bukan dari repo.

## 7. Access and logging

- Apply least privilege to staff and vendors.
- Log privileged access and sensitive changes, but do not log passwords, auth tokens, signed URLs, full private document contents, or payment secrets.
- Review staff access periodically and remove access promptly when no longer required.
- Define audit log retention based on purpose and legal review.

## 8. Data breach and incident readiness

Identify incident owner, legal/privacy contact, technical responder, provider escalation routes, evidence preservation process, communication decision owner, and applicable notification timelines. The exact statutory requirements and timing must be confirmed by qualified legal counsel against current law and facts. Test the response process before production launch.

## 9. Required approvals

| Item | Owner | Status |
|---|---|---|
| Data controller identity and contact | Organization/legal | TBD |
| Privacy notice | Legal/product | TBD |
| Data processing purposes/lawful basis | Legal | TBD |
| Retention schedule | Legal/operations | TBD |
| User deletion/request workflow | Engineering/legal | TBD |
| Vendor and cross-border review | Legal/operations | TBD |
| Incident response plan | Legal/security | TBD |
| Phase 2 payment data review | Legal/finance | Future |

Peran yang mengisi kolom "Legal" di tabel ini didefinisikan di §10. Nama pemegang peran: **TBD (Owner)**.

## 10. Peran reviewer hukum (DEC-020)

Ditambahkan 2026-12-15 atas permintaan Owner ("siapa yang jadi reviewer hukum, tugas, maksud dan tujuannya"; DECISIONS §2.26). Bagian ini mendefinisikan peran. Ia tidak menunjuk orang atau firma, tidak menyebut kredensial siapa pun, dan bukan pendapat hukum. Penafsiran hukum sepenuhnya milik reviewer. Status bagian ini: **usulan agen yang menunggu persetujuan Owner**; belum ada keputusan Owner atas isinya selain bahwa peran ini diminta.

### 10.1 Tujuan

- Akun publik (alamat email) hidup di Production sejak go-live 2026-11-30, sedangkan `/{id,en}/privacy` masih berlabel draf. Agen dapat mencatat data apa yang diproses dan oleh siapa (§2, §6), tetapi tidak dapat menyatakan bahwa pemrosesan itu sah. Itu syarat DEC-020, SRS NFR-012, dan catatan di atas dokumen ini.
- Reviewer hukum adalah satu pihak berkualifikasi yang menilai fakta yang disiapkan agen terhadap hukum yang berlaku, lalu menyetujui atau mengoreksi teks dan aturannya secara tertulis. Persetujuan itu membuka rilis `1.0.0` (§10.8).
- Pemegang peran: **TBD (Owner menetapkan).** Entitas pengendali data (nama legal organisasi) juga TBD dan tidak boleh disimpulkan dari nama repositori (butir 1 daftar periksa About, MILESTONES M4-05).

### 10.2 Lingkup

Setiap baris memuat keputusan yang diminta dari reviewer. Fakta teknisnya sudah ada di dokumen yang dirujuk; jangan menyalinnya ke sini.

| Bidang | Fakta di repo | Keputusan reviewer |
|---|---|---|
| Kebijakan privasi | Teks ID/EN di `lib/privacy/privacy-content.ts` (draf, `noindex`, di luar sitemap); catatan singkat berlabel draf di form registrasi | Menyetujui atau mengoreksi kedua bahasa dan catatan di form |
| Pengendali dan prosesor | Entitas legal belum ada (TBD); penyedia di §10.3 | Menetapkan siapa pengendali, siapa prosesor, dan isi pemberitahuan |
| Dasar pemrosesan | Draf menyebut tujuan, belum menyebut dasar hukum per aktivitas (SECURITY-REVIEW-M4 baris Privasi) | Dasar per aktivitas: akun, log server, statistik, thumbnail YouTube, email ke `privacy@mahira.id`, data penulis publikasi |
| Retensi | Akun: sampai dihapus. Log server, statistik, log Auth, backup: belum ditetapkan (DECISIONS §2.22 keputusan 9 dan butir OPEN 3) | Nilai per kategori, dan apakah akun tidak aktif perlu batas waktu |
| Aturan hapus akun | Manual lewat `privacy@mahira.id`, Admin menghapus di dashboard Supabase paling lambat 14 hari (§2.22 keputusan 10) | Apakah 14 hari dan cara verifikasi pemohon cukup; perlakuan salinan backup dan pemberitahuan penghapusan |
| Hak subjek data | Akun hanya menyimpan email dan status verifikasi (§2.18 keputusan 8); belum ada prosedur tertulis untuk akses, koreksi, dan tarik persetujuan | Prosedur dan tenggatnya |
| Transfer lintas batas | Supabase `eu-central-1` (`mahira.id`) dan `eu-west-1` (`mahira-cms`), Resend `ap-northeast-1`, function Vercel `dub1` (DEC-017, §2.22 keputusan 4) | Penilaian pengiriman data ke luar Indonesia dan dasar yang dipakai |
| Insiden data | Kontak `incident@mahira.id` dan runbook di ENVIRONMENTS §8 (butir 6 menunggu reviewer) | Isi dan penerima pemberitahuan, siapa memutuskan, templat |
| Petugas pelindungan data | Belum ada | Apakah penunjukan petugas diperlukan, dan apakah reviewer atau pihak lain yang menjalankannya |
| Data penulis dan staf | Penulis: nama, bio, afiliasi, foto (§2 baris Editorial attribution); staf: email dan peran | Dasar, izin tampil, dan retensi |
| Lamaran Bergabung (M8-03, draf) | Field dan CV di §2 (dua baris "Join application"); hanya Admin; teks draf bagian "applications" di `lib/privacy/privacy-content.ts` (ID dan EN, berlabel draf; menyebut field, data yang tidak dikumpulkan, hanya Admin, tanpa email, wilayah penyimpanan, retensi "belum ditetapkan", penghapusan lewat `privacy@mahira.id`); form tertutup di Production lewat sakelar CMS (M8-04) | Dasar pemrosesan, retensi lamaran dan CV, aturan hapus (termasuk salinan backup), lama simpan sesudah keputusan, kelayakan mengumpulkan telepon/WhatsApp, transfer lintas batas, dan persetujuan teks "applications" sebelum sakelar dibuka |
| Opsional (Owner memutuskan) | Syarat penggunaan, hak cipta publikasi dan potret (FEATURE-AND-PAGE-INVENTORY menandai "legal review required") | Masuk lingkup atau ditunda |

Di luar lingkup sampai Owner membukanya: buletin/kontak (§2 baris Contact/newsletter, M6) dan pembayaran (M7). Keduanya perlu tinjauan sendiri sebelum dibangun.

### 10.3 Pihak ketiga yang dinilai

Kolom "Di draf" menunjukkan apakah teks privasi saat ini menyebut penyedia itu. Lokasi data dan isi kontrak yang tidak tercatat di repo diverifikasi dari kontrak atau pengaturan penyedia (§6), bukan dari ingatan atau chat AI.

| Penyedia | Peran di Mahira | Di draf | Catatan untuk reviewer |
|---|---|---|---|
| Supabase | Auth dan Storage (`mahira.id`), DB CMS (`mahira-cms`); email, kredensial, sesi, file, konten, akun staf | Ya | Plan Free tanpa backup otomatis; DPA dan retensi log Auth belum dikumpulkan |
| Vercel | Hosting, log request, Web Analytics, Speed Insights, Cron | Ya | Plan Hobby dibatasi untuk penggunaan non-komersial dan risikonya diterima Owner (§2.22 keputusan 5); isi dan masa simpan log platform tidak tercatat di repo |
| Resend | Mengirim email verifikasi dan reset lewat SMTP Supabase (DEC-019) | Ya | Alamat penerima diproses di `ap-northeast-1` |
| YouTube / Google | Thumbnail dari server gambar YouTube (IP terlihat); pemutar `youtube-nocookie.com` sesudah tombol putar | Ya | Google Search Console juga terverifikasi (M4-04) dan tidak disebut |
| UptimeRobot | Monitor HTTP ke `https://mahira.id` dan `https://mahira.id/admin` tiap 300 detik; peringatan email | **Tidak** | Tidak ada data pengunjung dari aplikasi; menyimpan email pemilik akun monitor. Reviewer menilai apakah perlu disebut |
| Cloudflare | DNS; Email Routing untuk `privacy@mahira.id` dan `incident@mahira.id` (MX ke Cloudflare, §2.23 butir 4) | Hanya DNS | Email dari pengguna ke alamat privasi lewat Cloudflare; Email Routing belum disebut |

### 10.4 Tugas

1. Membaca paket tinjauan dari agen (§10.6) dan memeriksa fakta yang dicatat terhadap kondisi Production dengan akses baca yang diberikan Owner.
2. Menetapkan pengendali, prosesor, dan dasar pemrosesan per aktivitas (baris Lingkup).
3. Menetapkan jadwal retensi per kategori data dan aturan hapus akun, termasuk salinan backup.
4. Menilai transfer lintas batas dan tiap penyedia di §10.3, lalu menyebut kontrak atau DPA yang perlu ditandatangani Owner.
5. Menulis atau mengoreksi teks kebijakan privasi (ID dan EN) dan catatan di form registrasi; mendefinisikan prosedur hak subjek data.
6. Menentukan isi dan alur pemberitahuan insiden data, lalu memberi isian untuk ENVIRONMENTS §8 butir 6.
7. Menetapkan kapan peninjauan ulang diperlukan (§10.7) dan memberi tahu Owner bila hukum atau fakta berubah.
8. Menjawab pertanyaan agen dan Owner secara tertulis. Agen tidak menafsirkan hukum; bila jawaban belum ada, butir itu tetap OPEN.

### 10.5 Profil yang dibutuhkan

Owner menentukan bentuknya (penasihat perorangan, firma, atau konsultan privasi). Syarat profil:

- Praktik di bidang pelindungan data pribadi dan hukum teknologi informasi di Indonesia, dan memahami UU Pelindungan Data Pribadi beserta peraturan pelaksananya yang berlaku.
- Pernah menilai kontrak atau DPA penyedia SaaS dan transfer data lintas batas; dapat membaca syarat penyedia dalam bahasa Inggris.
- Dapat menulis teks pemberitahuan dalam bahasa Indonesia dan memeriksa padanan bahasa Inggrisnya.
- Independen dari penulis kode dan agen, dan bersedia menandatangani persetujuannya secara tertulis atas namanya (atau nama firmanya).
- Bila reviewer juga akan menjalankan fungsi petugas pelindungan data, UU PDP mensyaratkan penunjukan berdasarkan profesionalitas, pengetahuan hukum, praktik pelindungan data, dan kemampuan menjalankan tugas (Pasal 53 ayat (2)), dan petugas boleh berasal dari luar pengendali (ayat (3)).

### 10.6 Masukan dari agen

Agen menyiapkan, tanpa menafsirkan hukum:

- Teks privasi saat ini (ID/EN) dan teks catatan di form registrasi, dengan hash commit.
- Tabel aliran data: §2 dan §10.3, dengan sumber untuk setiap lokasi dan peran.
- Daftar pertanyaan terbuka yang agen temukan:
  1. UptimeRobot dan Cloudflare Email Routing belum ada di draf (§10.3).
  2. `ops:backup` menyalin `auth.users` dan `auth.identities` (email) dan menyimpan empat set terakhir di drive terenkripsi Owner (MILESTONES M4-03). Aturan hapus 14 hari belum menyebut salinan itu. Sejak M8-03 (jawaban Owner 5, DECISIONS §2.27) set yang sama juga memuat data pelamar dan file CV (bucket `applications`); retensi dan penghapusan salinan itu TBD, dan teks privasi draf belum menyebut salinan backup sama sekali.
  3. Isi dan masa simpan log platform Vercel dan log Auth Supabase tidak tercatat di repo. Draf hanya menyatakan bahwa baris log unduhan tidak memuat identitas atau IP.
  4. Form registrasi tidak membatasi usia dan tidak memakai CAPTCHA (§2.22 keputusan 11).
  5. Penghapusan akun dilakukan Admin di dashboard Supabase atas email ke `privacy@mahira.id`; cara memastikan pemohon adalah pemilik akun belum tertulis.
  6. Dasar hukum per aktivitas tidak disebut di draf.
  7. Belum ada prosedur tertulis untuk akses salinan, koreksi, dan tarik persetujuan.
- Tautan syarat dan DPA publik tiap penyedia di §10.3, dikumpulkan dari situs penyedia. Penandatanganan dan akses dashboard tetap langkah Owner.
- Perubahan teks dan kode sesudah reviewer menjawab (mengganti teks halaman, menghapus label draf dan `noindex`, menambah ke sitemap, mengubah tes `tests/unit/privacy.test.ts`).

### 10.7 Keluaran dan persetujuan

Keluaran tertulis reviewer: (a) teks privasi ID/EN dan catatan form yang disetujui; (b) jadwal retensi; (c) aturan hapus akun dan prosedur hak subjek data; (d) penilaian penyedia dan transfer, dengan daftar kontrak yang perlu ditandatangani; (e) pedoman pemberitahuan insiden; (f) syarat dan batasan persetujuan.

Persetujuan dicatat oleh Owner, bukan oleh agen, dengan: nama reviewer, tanggal, commit teks yang disetujui, lingkup, dan syarat. Tempat pencatatan: DECISIONS (DEC-020), RELEASE-CHECKLIST §7 baris Privacy/legal reviewer, dan baris tabel §9 di atas.

Persetujuan berlaku untuk versi teks dan daftar penyedia yang ditinjau. Tinjau ulang bila: penyedia baru atau berganti, region atau plan berubah (termasuk upgrade dari Hobby/Free), kolom data baru dikumpulkan, CAPTCHA atau analitik baru dipasang, buletin (M6) atau pembayaran/subscriber (M7) dibangun, atau terjadi insiden data.

### 10.8 Yang tetap tertahan sampai persetujuan

- Rilis `1.0.0`: baris privasi RELEASE-CHECKLIST §3, baris Privacy/legal reviewer di §7, PR-3 (versi dan tag).
- DEC-020 menjadi Accepted; M4-02 dan M4-05 ditutup di MILESTONES.
- Menghapus label draf dan `noindex` halaman privasi, menambahkannya ke sitemap, dan mengisi nilai retensi nyata.
- Peluncuran publik yang sebenarnya. Owner menyatakan peluncuran belum terjadi (DECISIONS §2.26 butir 2).
- Membuka form Bergabung di Production (M8-04): menunggu persetujuan teks "applications" dan nilai retensi lamaran dari reviewer. Form dibangun dan diuji, tetapi sakelar `join-settings.applicationsOpen` tetap mati (DECISIONS §2.27 jawaban 18).

Tidak tertahan: pengisian taksonomi dan konten, daftar periksa About selain butir nama legal, serta pekerjaan kode lain.

Risiko yang dicatat, tanpa perubahan: akun publik tetap menerima pendaftaran di Production dengan halaman privasi berlabel draf sampai ada persetujuan. Mengubahnya (misalnya mematikan gerbang akun dengan melepas `APP_SUPABASE_PUBLISHABLE_KEY` di Vercel, langkah dashboard Owner) adalah keputusan Owner.

### 10.9 Batas peran

Reviewer tidak menulis kode, tidak memegang secret, dan hanya mendapat akses baca ke dashboard bila Owner memberikannya. Agen tidak mengisi nama reviewer, tidak mengubah status DEC-020, dan tidak menandai butir privasi di RELEASE-CHECKLIST sebelum Owner mencatat persetujuan.

### 10.10 Rujukan hukum (dibaca agen 2026-12-15)

- Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP), ditetapkan, diundangkan, dan berlaku 17 Oktober 2022; status "Berlaku" di JDIH BPK: <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022>. Teks yang dibaca: <https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf>.
- Pasal yang dibaca dan relevan untuk peran ini (bukan tafsir): Pasal 5 sampai 9 (hak subjek data: informasi, perbaikan, akses dan salinan, mengakhiri/menghapus/memusnahkan, menarik persetujuan); Pasal 20 ayat (2) (enam dasar pemrosesan); Pasal 21 (informasi yang disampaikan bila dasarnya persetujuan, termasuk jangka waktu retensi); Pasal 43 sampai 45 (penghapusan dan pemusnahan, pemberitahuan kepada subjek); Pasal 46 (pemberitahuan tertulis kegagalan pelindungan paling lambat 3 x 24 jam kepada subjek dan lembaga); Pasal 47 (pertanggungjawaban pengendali); Pasal 53 (petugas pelindungan data); Pasal 56 (transfer ke luar wilayah hukum Indonesia; ayat (5) menunjuk peraturan pemerintah); Pasal 74 (penyesuaian paling lama 2 tahun sejak diundangkan, yaitu sampai 17 Oktober 2024).
- Halaman JDIH BPK yang sama mencatat uji materi: Putusan Mahkamah Konstitusi Nomor 151/PUU-XXII/2024 atas kata "dan" di Pasal 53 ayat (1) huruf b (dimaknai "dan/atau"). Agen hanya membaca ringkasan di halaman itu, bukan putusan lengkap (<https://peraturan.bpk.go.id/DownloadUjiMateri/218/putusan_mkri_151_PUU-XXII_2024.pdf>).
- Tidak diverifikasi agen, dan menjadi pemeriksaan reviewer: peraturan pelaksana UU PDP (termasuk peraturan pemerintah untuk transfer, Pasal 56 ayat (5)), status lembaga pengawas ("lembaga" di Pasal 46), dan peraturan lain (misalnya UU ITE dan PP 71 Tahun 2019).
