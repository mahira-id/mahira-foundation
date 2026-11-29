# Release Readiness Checklist

**ID:** ENG-RELEASE-001 · **Status:** Proposed checklist · **Version:** 0.1.0

Gunakan checklist ini untuk setiap release candidate. Tandai N/A dengan alasan, bukan membiarkannya ambigu.

## 1. Product and content

- [ ] MVP/release scope and acceptance criteria approved.
- [ ] Content owner, editorial owner, and escalation contact identified.
- [ ] Production publication metadata reviewed.
- [ ] Author names, dates, taxonomy, language, rights, and disclaimers verified.
- [ ] PDF/asset opens, matches metadata, and is approved for distribution.
- [ ] No placeholder statistics, fake testimonials, or unverified organization claims.
- [ ] Translation status is explicit; no silent wrong-language fallback.
- [ ] Learning Hub launch scope verified (DEC-014; PRD §13 AC 9): catalog by theme, embedded YouTube videos/playlists, guides, and publicly downloadable toolkits, all without login.
- [ ] Public account flow for the `registered` level verified (DECISIONS §2.8 Q1 A; PRD §13 AC 5, 6, 10): registration, login, password reset, email verification, minimal account area, and `registered` file download authorized on the server through private delivery.

## 2. Architecture and data

- [ ] All relevant ADRs are Accepted/Rejected/Superseded, not accidentally Proposed.
- [ ] Database ownership and migration authority documented.
- [ ] Production migrations reviewed and rehearsed in staging.
- [ ] Seed scripts do not include personal/sensitive production data.
- [ ] Backup completed and restore procedure has recent evidence.
- [ ] Storage object lifecycle and orphan cleanup understood.

## 3. Security and privacy

- [ ] No secret in repository, logs, source maps, client bundle, or public response.
- [ ] Service-role key server-only and narrowly used.
- [ ] RLS and Payload access control tests pass.
- [ ] All sensitive endpoints perform server-side authorization.
- [ ] Private bucket/object access denied without authorization.
- [ ] No private file URL/body appears in HTML, hydration payload, sitemap, or OG metadata.
- [ ] Staff roles and staff MFA policy reviewed.
- [ ] Rate limiting and abuse protections configured where required.
- [ ] Privacy notice, purpose, lawful basis/consent, retention, deletion, and contact process reviewed with qualified advisor.
- [ ] Incident response contacts and reporting process known.

Status M4 PR-1 (2026-11-28; bukti di `docs/engineering/SECURITY-REVIEW-M4.md`): baris secret, service-role, RLS/access control, otorisasi endpoint, bucket privat, dan URL privat sudah punya hasil OK per baris tetapi tetap dicentang saat rilis 1.0.0 (sesudah PR-2). Terbuka: staf MFA (keputusan Owner: tanpa MFA, kompensasi lockout + WAF), rate limiting (Jalur I-B, ENVIRONMENTS §3.1), privasi (draf ada; kontak, reviewer hukum, retensi OPEN), kontak respons insiden (OPEN, O9).

## 4. UX, accessibility, and content presentation

- [ ] Mobile/tablet/desktop layouts reviewed in both ID and EN.
- [ ] Keyboard-only journey works; focus indicators visible.
- [ ] Forms have labels, understandable errors, and success feedback.
- [ ] Empty, loading, no-result, error, locked, disabled, and unauthorized states reviewed.
- [ ] Color contrast and reduced-motion behavior checked.
- [ ] Images have appropriate alt treatment and dimensions.
- [ ] Long publication titles and author lists do not break layouts.

## 5. SEO and distribution

- [ ] Metadata, canonical, hreflang, OG, and sitemap verified on rendered HTML.
- [ ] Account/admin/preview pages noindex and excluded from sitemap.
- [ ] Redirects tested; no loops/chains for changed slugs.
- [ ] Structured data matches visible facts and current search guidance.
- [ ] Social preview tested for representative publication pages.
- [ ] `robots.ts` behavior verified; no assumption that it protects private content.

## 6. Reliability and operations

- [ ] Production environment variables checked and isolated from staging.
- [ ] DNS/domain and TLS verified.
- [ ] Email authentication and delivery smoke test performed if email is in scope.
- [ ] Error monitoring and uptime check are active.
- [ ] Alert routing and runbook owner identified.
- [ ] Cache invalidation/revalidation verified on publish/unpublish.
- [ ] Rollback procedure and previous known-good release identified.
- [ ] Smoke tests pass after deployment.
- [ ] Known issues and support contact documented. Known issues yang diterima Owner (DECISIONS §2.22 keputusan 16; tidak diperbaiki di M4; tulis ulang di catatan rilis 1.0.0):
  - Redirect slug publikasi lama untuk pengunjung tanpa JavaScript (batas yang diketahui dari M3-07; DECISIONS §2.13 butir 8 dan §2.14 keputusan 16).
  - `/xx/publications` (locale tidak dikenal) dijawab 404 bawaan Next tanpa atribut `lang` (axe `html-has-lang`; tes E2E A4 mengizinkan tepat temuan ini; M3-07, §2.14 keputusan 16).
  - Batas pencarian ADR-0007 (Postgres full-text tanpa toleransi salah ketik atau pencarian isi PDF).
  - Objek yatim di bucket upload bila unggahan dibatalkan sebelum disimpan (§2.14 L6).
  - Kontak dukungan dan kontak privasi: belum ditetapkan (OPEN, lihat §3 dan §7).

## 7. Release approval

| Role | Name | Decision | Date | Notes |
|---|---|---|---|---|
| Product owner | TBD | Pending | — | — |
| Technical owner | TBD | Pending | — | — |
| Editorial owner | TBD | Pending | — | — |
| Privacy/legal reviewer | TBD | Pending / N/A with reason | — | OPEN (2026-11-28): reviewer hukum belum ditunjuk; draf `/{locale}/privacy` (M4 PR-1) berlabel draf sampai disetujui. Kontak privasi dan retensi log/statistik juga OPEN; ketiganya menahan rilis 1.0.0 (DECISIONS §2.22 keputusan 9) |

A release is not approved while a critical security issue, private-file exposure, data corruption risk, or unreviewed destructive migration remains unresolved.
