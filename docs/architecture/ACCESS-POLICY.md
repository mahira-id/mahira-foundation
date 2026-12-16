# Access Policy Specification

**Status:** Proposed security contract; requires Security Owner and Product Owner approval  
**Related:** PRD §8; SRS §4.1–4.3, §8, §12.1; DEC-008–DEC-012; ADR-0003, ADR-0006  
**Fase (DECISIONS §2.8 Q1 A, 2026-11-12):** baris Registered berlaku pra-launch (M5); baris Subscriber dan semua aturan entitlement berlaku di Phase 2 (M7).

## 1. Purpose

Dokumen ini menetapkan bagaimana identitas, role, access level, entitlement, dan storage digabungkan untuk menghasilkan keputusan akses. Ini adalah sumber normatif policy setelah disetujui; implementasi harus mengikuti evaluator dan test matrix di sini.

## 2. Security invariants

1. Tidak ada restricted file di public bucket, `public/` directory, static export, atau URL yang dapat diakses tanpa policy check.
2. Client tidak menentukan role, entitlement, access level, bucket, object key, atau keputusan allow/deny.
3. Semua operasi sensitif memeriksa session dan permission di server.
4. Public registration tidak dapat membuat staff, role, atau entitlement.
5. Service-role/privileged key server-only; tidak pernah masuk client bundle/log/HTML.
6. Entitlement divalidasi terhadap status, scope, dan waktu `valid_from`/`valid_until` pada saat keputusan dibuat.
7. Missing/invalid data menghasilkan deny (fail closed).
8. Payload access control melindungi koleksi/global/admin. Supabase RLS melindungi tabel aplikasi user. Satu tidak menggantikan yang lain.
9. Signed URL adalah bearer credential dan tidak boleh disimpan atau dipublikasikan.
10. Setiap grant/revoke dan keputusan akses sensitif dapat diaudit secara proporsional terhadap privacy/retention policy.

## 3. Principal types

| Principal | Identity source | Default capabilities |
|---|---|---|
| Anonymous | No authenticated session | Public metadata and public assets only. |
| Registered | Verified/valid Supabase Auth session | Anonymous capabilities + registered-level assets if account state/policy allows. |
| Subscriber | Supabase Auth + applicable active entitlement | Registered capabilities + subscriber-level assets within entitlement scope and validity. |
| Editor | Payload staff session + Editor permission | Editorial tasks explicitly granted; no automatic public entitlement. |
| Admin | Payload staff session + Admin permission | Staff administration within explicit admin policy; no automatic user subscription unless decision says so. |
| Reviewer / Finance | Optional Payload staff roles | Only approved review/finance capabilities; do not create until needed. |

Staff is not a public-user entitlement class. DEC-009 decides whether staff use a separate public account or receive a specific audited operational grant.

### 3.1 Implementasi batas identitas (M5-01/M5-02, DECISIONS §2.18; SPIKE-002)
- Identitas publik = sesi Supabase Auth (cookie `sb-<ref>-auth-token`, `HttpOnly`, `SameSite=Lax`, host-only); identitas staf = `payload-token`. Keduanya tidak saling dibaca: sesi staf saja di `/{locale}/account` dialihkan ke login, dan sesi publik di `/admin` tidak lolos (AB1–AB4).
- Pada PR-1 satu-satunya status akses publik adalah "Terdaftar" (akun dengan email terverifikasi, ditampilkan di halaman akun). Evaluator akses, file `registered`, dan perubahan visibilitas ada di PR-2 (M5-03/M5-04); aturan §6–§9 untuk unduhan belum diimplementasikan di PR-1.
- Server memverifikasi identitas per operasi: halaman akun dan ganti password memakai `getUser()` (ke server Auth), reset password memakai klaim terverifikasi dengan `amr` tautan email tidak lebih tua dari 3600 detik, `proxy.ts` hanya gerbang kasar dan refresh (`getClaims()`).
- Pendaftaran tidak pernah mengirim `options.data` ke `signUp`, sehingga metadata dari klien tidak ada; role JWT tetap `authenticated` dan tidak memberi akses Payload (invarian 4).
- Secret key APP (`APP_SUPABASE_SECRET_KEY`) hanya di helper tes lokal; tidak ada di app, Vercel, atau CI (invarian 5).

## 4. Resource model

Protected resource is a Publication Asset, not just a page button. Each asset resolves to parent publication and publication-state, asset processing-state, publication default access level, optional asset access override, storage visibility and opaque object reference, locale and rights metadata.

### 4.1 Proposed effective access rule

Ordered levels: `public < registered < subscriber`.

For safe default, effective access is the stricter of Publication `access_level` and Asset `access_override`, where null means inherit. An explicit override to less restrictive access is not allowed in the initial model unless an approved policy supports it. This prevents a subscriber publication from accidentally having a public full file.

Example: publication `registered`, asset `subscriber` → subscriber required. Publication `subscriber`, asset `public` → effective remains subscriber under strict inheritance. If organization wants public cover/excerpt on subscriber publication, classify that asset as a separate public promotional asset or explicitly revise the rule through an approved decision.

### 4.2 Implementasi M3-08 (DEC-011 Accepted, DECISIONS §2.14 butir 1–3)

- **Resource:** record koleksi Payload `publication-files` (file PDF), milik tepat satu record publikasi (satu bahasa); publikasi mencantumkan file-nya berurutan di field `files`.
- **Level file wajib, tanpa default, tanpa "inherit":** `accessLevel` di setiap file menyimpan `public`/`registered`/`subscriber` sejak awal. Akses efektif = level yang lebih ketat antara publikasi dan file (`lib/publications/file-access.ts` `stricterAccess`); file yang diset lebih longgar tidak berpengaruh. Nilai yang tidak dikenal atau hilang dianggap `subscriber` (fail closed).
- **Syarat unduhan (M3-08, diperluas M5-03):** publikasi tayang (`published`), file `ready`, PDF, dan akses efektif yang dihitung `requiredLevel` (`lib/access/evaluator.ts`; `isPublicDownload` dihapus). Level `public` boleh untuk semua pemanggil; level `registered` hanya bila akun publik hidup dan pemanggil punya sesi publik valid dengan email terverifikasi (§7, §8). Diperiksa ulang di server pada setiap request unduhan (API-SPECIFICATION §5.1).
- **File `registered` (M5-03/M5-04, DECISIONS §2.18 keputusan 11, 12 dan §2.19 keputusan 4; mencabut §2.11 P7 A dan §2.14 3b(ii) untuk level ini, §2.20):** tampil terkunci di panel file dengan badge "Terdaftar"/"Registered" dan label "Unduh PDF (perlu akun)" / "Download PDF (account required)". HTML sama untuk semua pengunjung; tidak ada URL, nama file, atau object key di HTML. Keputusan akses ada di route unduhan. Publikasi `registered` tampil di detail, indeks, pencarian, sitemap, dan homepage dengan badge. Bila akun publik mati (tanpa `APP_SUPABASE_PUBLISHABLE_KEY` atau Production), `registered` tetap tersembunyi dan route menjawab 404.
- **File dan publikasi `subscriber` (sampai M7):** boleh diunggah ke private bucket tetapi tidak tampil di situs publik sama sekali (HTML, pencarian, sitemap, homepage, REST/GraphQL anonim), dan route unduhan menjawab 404. Unduhannya M7 (`subscriber`).
- **Staf:** membuka semua file di `/admin` di bawah access control Payload (`/api/publication-files/file/<nama>`, signed 302). Di route unduhan publik sesi staf Payload tidak dibaca dan diperlakukan anonim, jadi tidak memberi akses file `registered` (DEC-009); staf yang perlu file itu mendaftar akun publik biasa (§2.18 keputusan 14b).

### 4.3 Toolkit Learning Hub (M3-13, DECISIONS §2.17 keputusan 1–5)

- **Resource:** record koleksi Payload `toolkit-files` (file PDF) di private bucket `publication-files`, prefix `toolkits/`. Satu file milik tepat satu materi `toolkit` (hook `refuseFileOfAnotherToolkit`); materi mencantumkan file-nya berurutan di field `files`, satu daftar untuk ID dan EN.
- **Tanpa access level:** semua materi Learning Hub publik (DEC-014), jadi tidak ada level per file. Syarat unduhan publik: toolkit tayang (`published`, tabel utama, `draft: false`) di locale yang diminta, Topic aktif dan bernama di locale itu, EN juga "Versi EN siap tayang", file `ready`, PDF, dan file ada di daftar toolkit itu dengan label di locale itu. Diperiksa ulang di server pada setiap request (`getPublicToolkitFileDownload`, API-SPECIFICATION §5.3).
- **Gagal tertutup:** toolkit tanpa file ready tidak tampil dan tidak dapat diterbitkan; file yang tidak ready, draf, atau milik toolkit yang tidak tampil menjawab 404 tanpa URL.
- **Staf:** membuka semua file di `/admin` lewat `/api/toolkit-files/file/<nama>` (302 bertanda tangan) di bawah access control Payload. Route publik tidak membaca sesi, jadi sesi staf tidak memberi akses di sana (DEC-009). REST dan GraphQL anonim ke `toolkit-files` ditolak.
- **File tayang dilindungi:** mengganti isi atau menghapus file yang dipakai versi tayang sebuah toolkit ditolak untuk semua pemanggil, termasuk Admin (keputusan 4A).
- **Yang tidak dicakup:** level `registered`/`subscriber` untuk toolkit (tidak ada; M5/M7 hanya untuk file publikasi), audit unduhan, dan rate limit (butir M4, DECISIONS §2.14).

### 4.4 Lamaran Bergabung (M8-03, DECISIONS §2.27 jawaban 13–18)

- **Resource:** record koleksi Payload `applications` (data pribadi pelamar) dan `application-cvs` (file PDF) di private bucket `applications` (project APP `mahira.id`). Tanpa access level: tidak ada pembaca publik.
- **Admin saja:** `read`, `update`, `delete` hanya Admin; Editor ditolak (jawaban 15). `create` hanya Local API server tanpa pengguna (`isAnonymousLocalWrite`): REST anonim, GraphQL anonim, dan setiap pengguna staf ditolak. Satu-satunya jalur tulis publik adalah `POST /api/join/applications` (API-SPECIFICATION §4.2), yang memvalidasi di server.
- **CV:** staf membukanya di `/admin` lewat `/api/application-cvs/file/<nama>` (302 bertanda tangan 60 detik) di bawah access control Payload. Kunci objek tidak ada di HTML publik. Satu `overrideAccess: true` dipakai fitur ini: menghapus CV yatim bila lamaran gagal tersimpan.
- **Sakelar:** `join-settings.applicationsOpen` (bawaan mati). Mati atau tidak terbaca → endpoint menjawab `closed` dan halaman apply tanpa form (gagal tertutup).
- **RLS:** `enableRlsOnPayloadTables` di migrasi `20261215_224143_prelaunch_join`; `db-invariants` I2 gagal bila tabel baru tanpa RLS.
- **Tes:** JAU1–JAU6, JA8–JA12, I2.

## 5. Entitlement semantics

An entitlement is valid only if:

- it belongs to the verified authenticated public user;
- its status is `active`;
- current server time is greater than or equal to `valid_from`;
- `valid_until` is null only where policy explicitly permits no expiry, otherwise current time is earlier than `valid_until`;
- its scope matches the target asset/publication/plan according to defined matching rules;
- it has not been revoked and no contradictory state exists.

A subscriber label in UI, user metadata, JWT custom claim, or client cache is not authoritative proof by itself. The access evaluator reads the canonical entitlement source.

### 5.1 Scope resolution

Proposed precedence must be approved: explicit asset/publication grant, collection/plan grant, then any global grant if the organization permits global entitlement. Deny wins when data is contradictory or the content is unavailable. Define whether a narrower grant overrides a broader deny; safest initial behavior is no deny overrides except explicit revocation of the matching grant.

## 6. Access decision matrix

| Resource | Anonymous | Registered | Subscriber with valid scope | Editor | Admin |
|---|---|---|---|---|---|
| Public metadata | Allow | Allow | Allow | Allow | Allow |
| Published summary | Allow | Allow | Allow | Allow | Allow |
| Public asset | Allow | Allow | Allow | Staff policy | Staff policy |
| Registered asset | Deny/login | Allow | Allow | Deny by default | Deny by default |
| Subscriber asset | Deny/login | Deny/upsell | Allow | Deny by default | Deny by default |
| Draft metadata/content | Deny | Deny | Deny | Payload permission | Payload permission |
| CMS write | Deny | Deny | Deny | Granted collection/action | Granted collection/action |
| Staff role management | Deny | Deny | Deny | Deny | Admin only |
| Entitlement grant/revoke | Deny | Deny | Deny | Explicit permission only | Admin/explicit permission |

The staff column is deliberately deny-by-default for restricted files; DEC-009 must settle operational exception.

M3-08 (DECISIONS §2.14): baris "Public asset" berlaku untuk file `publication-files` dengan akses efektif `public` pada publikasi tayang + `public` (§4.2). "Staff policy" untuk aset publik = staf membuka file di `/admin` di bawah access control Payload; route unduhan publik sama untuk semua pemanggil. Baris Subscriber asset belum dibangun: file itu disembunyikan dan route menjawab 404 sampai M7.

M5-04 (DECISIONS §2.18 keputusan 12, §2.20): baris "Registered asset" dibangun untuk kolom Anonymous, Registered, Editor, dan Admin. Anonymous (termasuk sesi staf Payload saja) → 303 ke login; Registered dengan sesi publik valid dan email terverifikasi → Allow (307 signed URL 60 detik); sesi valid tetapi email belum terverifikasi → 404; Editor/Admin → diperlakukan anonim (Deny by default, DEC-009) kecuali mereka juga punya akun publik terverifikasi. Kolom "Subscriber with valid scope" menunggu M7.

## 7. Evaluator interface

Proposed application contract:

```ts
export type Principal =
  | { kind: "anonymous" }
  | { kind: "public_user"; userId: string; sessionId?: string }
  | { kind: "staff_user"; staffId: string; roles: string[] };

export type AccessLevel = "public" | "registered" | "subscriber";

export type AccessReason =
  | "public_access"
  | "authenticated_access"
  | "active_entitlement"
  | "authentication_required"
  | "entitlement_required"
  | "entitlement_expired"
  | "entitlement_revoked"
  | "scope_mismatch"
  | "resource_unavailable"
  | "staff_policy_denied"
  | "policy_data_invalid";

export type AccessDecision = {
  allowed: boolean;
  reason: AccessReason;
  requiredAction?: "login" | "request_access" | "subscribe" | "retry";
};
```

Implementasi M5-03 (`lib/access/evaluator.ts`, fungsi murni): `Principal = { kind: "anonymous" } | { kind: "public_user"; emailVerified: boolean }`; tidak ada `staff_user` karena staf = anonim (DEC-009). `requiredLevel(publicationAccess, file, { accountsEnabled })` mengembalikan `public`, `registered`, atau `null` (null untuk file bukan `ready`/bukan PDF, `subscriber`, nilai tidak dikenal, atau `registered` saat akun mati). `evaluateFileAccess(level, principal)`: `public` → allowed `public_access`; `registered` + terverifikasi → allowed `authenticated_access`; `registered` + anonim → denied `authentication_required` (`requiredAction: "login"`); `registered` + belum terverifikasi → denied `resource_unavailable`. Alasan `entitlement_*`, `scope_mismatch`, dan `staff_policy_denied` belum dibangun (M7).

Kontrak di atas adalah gambaran umum, bukan tipe aplikasi yang diekspor sampai diterima. Avoid returning details that enable entitlement enumeration. Internal audit reason can be more detailed than public response.

Evaluator requirements:

- Pure decision function where possible; dependencies (time, entitlement query) supplied explicitly.
- Server time only; injectable clock for tests.
- No trust in client-supplied `accessLevel` or `userId`.
- Fail closed for unknown enum, missing publication, unpublished asset, or unavailable storage.
- Unit tests cover boundaries exactly at `valid_from` and `valid_until`.

## 8. Download endpoint flow

1. Receive opaque `assetId`; validate format and request method.
2. Resolve asset and parent publication from trusted server-side content layer.
3. Confirm publication is published in requested locale and asset processing status is `ready`.
4. Resolve principal from verified session; do not accept principal identity from request body.
5. Compute effective access level.
6. Query applicable entitlement if required.
7. Evaluate policy.
8. If denied, return stable locked/unauthorized response without object key.
9. If allowed, generate short-lived signed URL from private bucket or return public URL for public asset as appropriate.
10. Record access decision/event without storing signed URL or credentials.
11. Return a minimal response; do not cache personalized response.

Implementasi M3-08 untuk file `public` (API-SPECIFICATION §5.1): langkah 1–3, 5, 7, 9 dan 11 dibangun di `GET /api/files/{fileId}/download`; langkah 4 dan 6 tidak ada (tanpa sesi, tanpa entitlement); langkah 10 tidak ada untuk unduhan publik (butir 9: tanpa audit, hitungan, atau rate limit; log hanya nama galat). Langkah 9 selalu menerbitkan signed URL 60 detik dari private bucket, juga untuk file `public`; tidak ada URL bucket publik. Setiap penolakan menjawab 404 yang sama; galat database atau storage 503.

Implementasi M5-04 untuk file `registered` (`lib/access/file-download.ts` `decideFileDownload`, `lib/auth/download-session.ts`): langkah 4 dibangun. Sesi publik dibaca hanya untuk file `registered` (tanpa cookie `sb-*-auth-token` atau akun mati → anonim tanpa panggilan Supabase; selain itu `getUser()` di route, bukan `getClaims()`); cookie Payload dan header `Authorization` tidak pernah dibaca. Langkah 5 dan 7 memakai `requiredLevel` + `evaluateFileAccess` (§7); signed URL baru dibuat sesudah keputusan allow (langkah 9). Langkah 6 tetap tidak ada (entitlement = M7). Langkah 10 (audit) tidak ada: FR-026 pindah ke M4 (DECISIONS §2.18 keputusan 10); log hanya nama galat. Langkah 11: jawaban sesudah sesi dibaca memakai `Cache-Control: private, no-store` plus `X-Robots-Tag: noindex`, dan cookie hasil refresh Supabase ditulis ke jawaban itu.

## 9. HTTP and UX contract

| Condition | Suggested HTTP behavior | User experience |
|---|---|---|
| Missing/invalid session for registered asset | 401 or login redirect depending endpoint | Prompt login and preserve return destination safely. |
| Authenticated but no entitlement | 403 | Explain requirement and available next action. |
| Resource not found | 404 | Not found; avoid leaking existence when policy requires concealment. |
| Draft/unpublished asset | 404/403 internal policy | Never expose draft through public endpoint. |
| Storage provider error | 503/502 depending failure | Retry message with correlation ID. |
| Invalid request | 400/422 | Correct input; no internal details. |

Implementasi M5-04 untuk `GET /api/files/{fileId}/download` (DECISIONS §2.18 keputusan 12, §2.20): tanpa sesi publik valid (anonim, sesi kedaluwarsa/tidak valid, atau hanya sesi staf) → **303** ke `/{locale publikasi}/login?next=<path detail publikasi>` (`next` hanya boleh `/{id|en}/publications/<slug>`; setelah login pengguna kembali ke halaman detail, bukan langsung ke unduhan); sesi valid + email terverifikasi → **307** ke signed URL 60 detik (attachment); sesi valid + email belum terverifikasi, file `subscriber`, tidak layak, atau akun mati → **404** yang sama seperti sebelumnya; galat database/storage → 503. Tabel di atas adalah saran umum; baris "Missing/invalid session" dipenuhi dengan 303, dan baris 403 belum dipakai sampai M7.

No generic `200` with a secret-bearing URL on denial. Never include object key, bucket credentials, entitlement internals, or private storage path in public errors.

## 10. Storage policy

- Public bucket is reserved for assets explicitly classified public and safe for anonymous access. Sejak M3-08 ini hanya cover/image `media` (bucket `spike-m2-public`, prefix `spike-m2`, sampai M4; DECISIONS §2.14 butir 5); masalah §2.6 P8 kini hanya berlaku untuk cover.
- Private bucket is required for registered/subscriber restricted assets. Sejak M3-08 semua file PDF publikasi, termasuk `public`, ada di private bucket `publication-files` (Owner: tidak publik, 50 MB, `application/pdf` saja; dipakai bersama Preview, lokal, dan tes dengan objek tes `fixture-test-*`).
- **Bucket `applications` (M8-03, DECISIONS §2.27 jawaban 14):** privat, project APP `mahira.id`, hanya untuk CV lamaran (`application/pdf`, batas 2 MB); dibuat Owner di dashboard Supabase. Pasangan kunci S3 proyek yang sama dipakai (tanpa kunci baru). Cek lokal: `ListObjectsV2` dengan kunci lokal berhasil dan URL objek publik anonim menjawab HTTP 400. Objek tes berawalan `fixture-test-applications-`. TTL signed URL staf 60 detik.
- Keep bucket separation and object key prefixes as defense in depth, not as sole authorization.
- Disable public listing for private buckets.
- Use random opaque keys; sanitize display filename separately.
- Signed URL TTL: TBD. Choose from file size, mobile reliability, expected download duration, revocation semantics, and threat model; record exact setting in an accepted ADR/config. File `public` (M3-08): 60 detik (`SIGNED_DOWNLOAD_TTL_SECONDS`, payload/payload.config.ts; DECISIONS §2.14 butir 2). Unduhan yang sudah berjalan tidak diputus saat TTL lewat; request baru dengan URL kedaluwarsa ditolak (API-SPECIFICATION §5.1). TTL file `registered` (M5-04): 60 detik, nilai yang sama (`SIGNED_DOWNLOAD_TTL_SECONDS`, DECISIONS §2.18 keputusan 12). TTL file `subscriber` ditetapkan di M7.
- Verify that generated URL is not included in application logs, analytics events, referrer headers, or cached rendered HTML.
- Define deletion lifecycle and backup retention for removed objects.

## 11. RLS policy catalogue

At minimum, define and test RLS for each app-owned table:

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| public_user_profiles | Owner reads approved columns; staff access only if explicitly approved. | Trusted signup/profile bootstrap only. | Owner updates allowlisted fields. | Controlled deletion/anonymization workflow. |
| entitlements | User may read a safe projection of own entitlements; never raw staff/provider metadata if sensitive. | Server/staff operation only. | Server/staff operation only. | Prefer revoke/status change; no unrestricted user delete. |
| download_events | User may read own history only if feature approved; staff analytics only with permission. | Server-side insert only. | Immutable to clients. | Retention job/admin policy only. |
| subscriptions (future) | User reads own safe projection. | Provider webhook/server only. | Provider webhook/server only. | Retention/legal policy. |
| payment_events (future) | No public access. | Verified server webhook only. | Server processing state only. | Retention/legal policy. |

This table is a policy design guide. Actual SQL policies must use verified auth context and must be tested with anon/authenticated/service-role contexts. A table with RLS enabled but no appropriate policies may be inaccessible; that is preferable to inadvertent public access but still requires correct application behavior.

## 12. Payload access-control catalogue

For each collection/global/action document anonymous read policy (normally false for CMS API unless a public projection is explicitly required), staff read policy, create/update/delete policy by role, field-level restrictions for protected fields, draft/version read policy, publish/schedule/unpublish permission, relationship visibility/query leakage, and admin-only user management.

Do not assume hiding a navigation item enforces the action. Test API calls directly.

**Katalog yang sudah diterapkan: `events` (M8-02, DATA-MODEL §4.9; belum di-merge).** Anonim: tanpa REST/GraphQL; Local API server-side membaca hanya acara published lewat `PUBLIC_EVENT_READ`. Staf (Editor dan Admin): membaca semua, termasuk draf dan versi; membuat, mengubah, dan menerbitkan. Hapus: hanya Admin. Tanpa field yang dibatasi; tanpa relasi yang membocorkan data privat (hanya `image` → `media`, bucket publik). Tes: ETU3, ETU3b, ET1, ET11.

**Katalog yang sudah diterapkan: `opportunities`, `applications`, `application-cvs`, `join-settings` (M8-03, DATA-MODEL §4.10–§4.12; belum di-merge).** `opportunities`: seperti `events` (anonim hanya Local API published lewat `PUBLIC_OPPORTUNITY_READ`; REST/GraphQL anonim ditolak; staf membaca semua; Editor dan Admin membuat dan mengubah; hapus hanya Admin). `applications` dan `application-cvs`: hanya Admin membaca, mengubah, dan menghapus; create hanya Local API tanpa pengguna; Editor ditolak; field `applications` memuat data pribadi (§4.4). `join-settings`: baca staf dan Local API anonim, ubah hanya Admin. Tes: JAU1–JAU6, JA8–JA12.

## 13. Audit events

Minimum audit-worthy actions:

- staff login/security event when available;
- staff role creation/change/deactivation;
- publication publish/unpublish/archive and access-level change;
- asset upload/classification/replacement/deletion;
- entitlement grant/revoke/expiry correction;
- privileged download authorization result if audit scope requires;
- payment webhook state change in Phase 2.

Each event should contain event ID, timestamp, actor type/ID, action, target type/ID, outcome, reason code, correlation/request ID, and minimal before/after metadata. Avoid recording raw secrets, signed URLs, full document contents, or unnecessary personal data. Define immutable storage/retention and access controls.

## 14. Mandatory security tests

- Anonymous cannot download registered/subscriber assets.
- Registered user without entitlement cannot download subscriber asset.
- Active scoped entitlement grants only its scope.
- Expired/revoked/wrong-scope entitlement denies.
- Client cannot override access level, user ID, or object key.
- Direct private bucket access/listing denied.
- Signed URL is short-lived and not included in public HTML/cache/logs.
- Public signup cannot create staff identity/role.
- Staff session cannot be confused with public subscriber session.
- Editor cannot change staff role or grant entitlement unless explicitly permitted.
- Unpublished/draft content never appears in public query/search/sitemap.
- Cached pages cannot leak personalized locked/unlocked decisions.

Status M5 PR-1 (2026-11-20): butir "Public signup cannot create staff identity/role" dan "Staff session cannot be confused with public subscriber session" tercakup oleh `auth-boundary` AB1–AB4, `account-pages` AP4, dan unit AUU3, AUU7 (TEST-PLAN §12.2). Butir lain di daftar ini menunggu PR-2 (M5-03/M5-04) atau M7.

Status M5 PR-2 (2026-11-24): "Anonymous cannot download registered/subscriber assets" tercakup RF2 dan RF3; "Client cannot override access level, user ID, or object key" oleh RDU1, RDU2, RDU5; "Signed URL is short-lived and not included in public HTML/cache/logs" oleh RF2 (Range 200 attachment, URL tidak dicetak), RF7 (HTML tanpa kunci objek, host storage, `X-Amz-`), dan RF9 (`no-store`); "Staff session cannot be confused with public subscriber session" oleh RF2 (Editor/Admin saja → 303) dan RDU5/RDU6; "Cached pages cannot leak personalized locked/unlocked decisions" oleh RF7 (`<main>` sama untuk anonim, pengguna terverifikasi, dan cookie staf); "Unpublished/draft ... never appears" oleh RF8 (subscriber tidak muncul di detail, indeks, pencarian, sitemap, homepage, REST/GraphQL anonim). Butir entitlement dan subscriber menunggu M7 (TEST-PLAN §12.5).

## 15. Open policy decisions

DEC-009 staff asset access; DEC-011 asset override/inheritance (Accepted 2026-11-16: level lebih ketat, file wajib punya level sendiri, §4.2); TTL and revocation behavior (file `public`: 60 detik, §10; file `registered`: 60 detik, §10; file `subscriber`: M7); user verification (`registered` mensyaratkan email terverifikasi, §2.18 keputusan 12) requirement; entitlement grant scope; no-account download logging; account deletion and log retention; response concealment policy; MFA enforcement mechanism. Do not implement ambiguous exception by intuition.
