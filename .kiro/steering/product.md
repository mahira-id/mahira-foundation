---
inclusion: always
---

# Mahira — Product Context

## Identity

- Mahira is a research, publication, and learning platform.
- Public brand: "Mahira Indonesia Development"; canonical host `https://mahira.id` (DEC-001). The brand appears in page titles and `og:site_name`.
- The legal organization name is TBD. Do not infer it, or any brand change, from the repository slug `mahira-foundation`.

## Product thesis

Publication is the primary product value: help the public discover, understand, and access the organization's research. The Learning Hub broadens the knowledge offering. Public accounts, and later subscriptions, deepen the reader relationship, while publication metadata stays discoverable under the approved access policy.

## Product domains

1. **Public publication experience**: home, publication index and detail, search, topics, About, SEO and social sharing. Taxonomy has two axes (DEC-003): exactly one Publication Type and one or more ordered Topics, the first being primary. The public Indonesian label for Topic is "Bidang kerja". Desk, Tag, and Category are not in MVP; each needs its own decision. Taxonomy values stay Open.
2. **Editorial management** (Payload, `/admin`): staff manage content, metadata, authors, taxonomy, assets, and translations through the minimum draft → publish/unpublish workflow (DEC-015). Staff roles are Editor and Admin only, and both may publish (DEC-009, DEC-016).
3. **Public accounts and access** (M5, pre-launch): registration, login, logout, password reset, email verification, a minimal account area, and `registered` file downloads after a server-side session check. Subscriber entitlement and payment are post-launch (M7, DECISIONS §2.8).
4. **Learning Hub** (required at launch, DEC-014): a catalog grouped by theme, YouTube video/playlist embeds, guides, and toolkits anyone can download. No login, progress tracking, quizzes, or certificates. The details (resource types `video`/`playlist`/`guide`/`toolkit`, Topic as theme, field-localized ID/EN, routes, toolkit storage) were decided 2026-11-17 in DECISIONS §2.16; see PAGE-SPECIFICATIONS §9 and DATA-MODEL §4.5.
5. **Events and Join** (M8, pre-launch, DECISIONS §2.27): `/{locale}/events` (portrait 1080×1350 image cards; "Segera Hadir" / "Coming Soon" skeletons) and `/{locale}/join` with a no-login application form and CV upload. Events and Opportunities are CMS collections; Applications and CVs are Admin-only and never public. The Join form stays closed in Production until the legal reviewer approves the privacy text (M8-04, DEC-020). Both are linked from the footer, not the header.

## Delivery order

- Execution order (DECISIONS §2.8, §2.27): M3 (publications + Learning Hub) → M5 (public accounts, `registered` level) → M8 (pre-launch UI refresh, Events, Join) → M4 (launch hardening, release 1.0.0) → M6 (expansion) / M7 (subscription and payment).
- Launch = M3 + M5 + M8 + M4 (M8-04, opening the Join form, waits for DEC-020). Milestone and task IDs are never renumbered.
- Read `docs/MILESTONES.md` for the current status instead of assuming it.

## Access principles

Full rules: PRD §8, SRS access matrix, `docs/architecture/ACCESS-POLICY.md`.

- Access levels are `public`, `registered`, and `subscriber`. Each publication and each publication file has its own required `accessLevel`; effective file access is the stricter of the two (DEC-011).
- Metadata visibility and file access are separate decisions. Title, abstract/summary, authors, date, topics, and the access description stay public for SEO and discovery.
- Anonymous visitors can discover public metadata and content.
- Registration is not subscription, and a successful login does not grant unrestricted access. Subscriber access requires a valid, applicable entitlement.
- Every download is authorized on the server. Hiding a button is not access control, and browser-supplied parameters are not trusted.
- Staff identity (Payload) and public identity (Supabase Auth) are separate (DEC-008). Public registration never grants Editor or Admin rights (DEC-009, PRD AC 7). Only an accepted ADR may change this boundary.
- Since M5 (DONE 2026-11-25; DECISIONS §2.18 decision 11, §2.21): `registered` publications and files are shown locked, with the same HTML for every visitor ("Terdaftar" badge, "Unduh PDF (perlu akun)"); the download route decides access on the server (DEC-010, DEC-012). `subscriber` publications and files stay fully hidden until M7.

## Design and content principles

- Publication-first: research content (covers, titles, abstracts, topics, authors, dates) is the primary visual evidence of value.
- The public site uses an editorial/institutional register; account and internal screens use a task-oriented product register (PDD §1.1).
- Bilingual Indonesian/English is a baseline requirement. Follow the accepted localization model (DEC-004) and URL policy (DEC-005). Never show content in the wrong language without a marker, and do not force translations that do not exist.
- Do not invent organizational statistics, publications, authors, affiliations, or claims. Show numbers only when they come from CMS data or a verified source.
- Use the existing Mahira identity and assets. CIPS and CELIOS are structural references only; do not copy their brand assets or visual identity.

## Source of truth

Read the core context before proposing product behavior:
`docs/CORE/PRD.md`
`docs/CORE/PDD.md`
`docs/CORE/SRS.md`

- `docs/MILESTONES.md`: current phase, status, and blockers.
- `docs/CHANGELOG.md`: finished work and its evidence.
- `docs/decisions/DECISIONS.md`: decision status and recorded Owner answers (§2.x). Treat `Proposed` and `Open` decisions as unresolved.
- Other `docs/` files (architecture, specifications, engineering): detailed architecture and implementation specs, when present.
- AI chat exports, brainstorming boards, and external references are context, not approved requirements.
- When sources conflict, report the conflict and its impact before changing code; do not silently pick one.

## Scope discipline

- Do not silently decide MVP boundaries, subscription terms, taxonomy, review workflow, localization model, or staff access policy.
- Mark unknowns as `OPEN` or `TBD`, and propose options with the decisions they affect.
- Keep subscriber entitlement and payment out of launch scope (M7) unless the Product Owner explicitly changes scope and PRD/SRS are updated.
- A feature is complete only when it meets the approved acceptance criteria (PRD §13, SRS) and its tests pass. Code that compiles is not enough.
