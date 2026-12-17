import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { LOCALES } from "../../lib/i18n/locales";
import { getPrivacyContent, PRIVACY_LAST_UPDATED, PROCESSOR_NAMES, PROCESSOR_REGIONS, privacyPath, type PrivacyContent } from "../../lib/privacy/privacy-content";
import { privacyMetadata, privacySitemapEntries } from "../../lib/seo/metadata";

/**
 * Privacy policy, final for the MVP (DEC-020 Accepted for MVP, DECISIONS
 * §2.29): both locales with the same sections, no draft label, the
 * controller and its one contact address, the retention periods the Owner
 * decided and the provider defaults read from their docs (no other period),
 * the 14-working-day deletion, the rights of UU 27/2022 Pasal 5 to 13, every
 * processor with its documented region, and an indexable page in the sitemap.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");

function sectionText(content: PrivacyContent, id: string): string {
  const section = content.sections.find((entry) => entry.id === id);
  assert.ok(section, `section ${id}`);
  return [section.heading, ...section.paragraphs, ...(section.items ?? []).flatMap((item) => [item.title, item.text])].join("\n");
}

function fullText(content: PrivacyContent): string {
  return [content.title, content.updated, content.intro, ...content.sections.map((section) => sectionText(content, section.id))].join("\n");
}

describe("privacy policy content (DECISIONS §2.29)", () => {
  test("PRU1 both locales have the same sections in the same order, each with a heading and text; the same item count per section", () => {
    const ids = getPrivacyContent("id").sections.map((section) => section.id);
    assert.deepEqual(ids, ["controller", "data", "purposes", "applications", "retention", "deletion", "rights", "processors", "changes"]);
    for (const locale of LOCALES) {
      const content = getPrivacyContent(locale);
      assert.deepEqual(content.sections.map((section) => section.id), ids, `${locale}: section order`);
      for (const section of content.sections) {
        assert.ok(section.heading.length > 0 && section.paragraphs.length > 0, `${locale}/${section.id}`);
      }
    }
    const count = (locale: "id" | "en") => getPrivacyContent(locale).sections.map((section) => [section.paragraphs.length, section.items?.length ?? 0]);
    assert.deepEqual(count("en"), count("id"), "same paragraphs and items in both locales");
  });

  test("PRU2 no draft label and no pending-review wording: the final titles and the date of the text", () => {
    assert.equal(getPrivacyContent("id").title, "Kebijakan privasi");
    assert.equal(getPrivacyContent("en").title, "Privacy policy");
    assert.equal(getPrivacyContent("id").updated, "Terakhir diperbarui: 16 Desember 2026");
    assert.equal(getPrivacyContent("en").updated, "Last updated: 16 December 2026");
    assert.equal(PRIVACY_LAST_UPDATED, "2026-12-16");
    for (const locale of LOCALES) {
      const text = fullText(getPrivacyContent(locale));
      assert.equal(/\bdraf(t)?\b|reviewer|legal review|ditinjau hukum|1\.0\.0|belum ditetapkan|not yet decided/i.test(text), false, `${locale}: no draft or pending wording`);
      assert.equal("draftLabel" in getPrivacyContent(locale), false, `${locale}: no draftLabel field`);
    }
  });

  test("PRU3 every processor and its documented region appear in both locales; data stored outside Indonesia", () => {
    for (const locale of LOCALES) {
      const text = fullText(getPrivacyContent(locale));
      for (const name of PROCESSOR_NAMES) assert.equal(text.includes(name), true, `${locale}: ${name}`);
      for (const region of PROCESSOR_REGIONS) assert.equal(text.includes(region), true, `${locale}: ${region}`);
      for (const word of ["mahira-cms", "mahira.id", "Vercel Web Analytics", "Vercel Speed Insights", "youtube-nocookie.com", "Gmail"]) {
        assert.equal(text.includes(word), true, `${locale}: ${word}`);
      }
      const processors = getPrivacyContent(locale).sections.find((section) => section.id === "processors");
      assert.deepEqual(
        processors?.items?.map((item) => item.title),
        locale === "id" ? ["Supabase", "Vercel", "Resend", "YouTube dan Google", "Cloudflare", "UptimeRobot"] : ["Supabase", "Vercel", "Resend", "YouTube and Google", "Cloudflare", "UptimeRobot"],
        `${locale}: six processors`,
      );
      // Cloudflare Email Routing forwards privacy@mahira.id to Gmail (Owner answer 2026-12-16): Google is named as the mailbox provider.
      const google = processors?.items?.find((item) => item.title.startsWith("YouTube"))?.text ?? "";
      assert.match(google, /Gmail[\s\S]*privacy@mahira\.id/, `${locale}: Google provides the mailbox`);
      assert.match(processors?.items?.find((item) => item.title === "Cloudflare")?.text ?? "", /Gmail/, `${locale}: forwarding destination`);
    }
    assert.match(fullText(getPrivacyContent("id")), /di luar Indonesia/);
    assert.match(fullText(getPrivacyContent("en")), /outside Indonesia/);
  });

  test("PRU4 data collected: email, password hash, verification status, sign-in sessions and the Auth event log, session cookie, server logs, statistics, YouTube, email to us", () => {
    const id = sectionText(getPrivacyContent("id"), "data");
    const en = sectionText(getPrivacyContent("en"), "data");
    for (const pattern of [/email, password, dan status verifikasi/i, /dalam bentuk hash/, /sesi masuk, termasuk alamat IP/, /log peristiwa akun/, /cookie sesi/, /Log server/, /alamat IP/, /Vercel Web Analytics/, /youtube-nocookie\.com/, /privacy@mahira\.id/, /beserta alamat email akun dan jenis browser/, /disimpan oleh Google/]) assert.match(id, pattern);
    for (const pattern of [/email address, password, and email verification status/i, /as a hash/, /sign-in session, including the IP address/, /log of account events/, /session cookie/, /Server logs/, /IP address/, /Vercel Web Analytics/, /youtube-nocookie\.com/, /privacy@mahira\.id/, /with the account email address and the browser type/, /stored by Google/]) assert.match(en, pattern);
    // "Write audit logs to the database" is off again since 2026-12-16 (Owner answer, DECISIONS §2.29 item 11): no database audit log is claimed.
    for (const locale of LOCALES) {
      assert.equal(/audit_log_entries|disimpan di database proyek|stored in the database of/.test(fullText(getPrivacyContent(locale))), false, `${locale}: no database audit log`);
    }
  });

  test("PRU5 controller and contact: Mahira Indonesia Development and privacy@mahira.id only; no legal entity claimed", () => {
    for (const locale of LOCALES) {
      const content = getPrivacyContent(locale);
      const text = fullText(content);
      const addresses = [...new Set((text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []).map((address) => address.replace(/\.+$/, "")))];
      assert.deepEqual(addresses, ["privacy@mahira.id"], `${locale}: privacy@mahira.id is the only address in the text`);
      assert.match(sectionText(content, "controller"), /Mahira Indonesia Development/);
      assert.match(sectionText(content, "controller"), /privacy@mahira\.id/);
      assert.equal(/\b(PT|Yayasan|Perkumpulan|Ltd|Inc|Foundation)\b/.test(text), false, `${locale}: no legal entity form`);
    }
  });

  test("PRU6 retention: the Owner's periods and the provider defaults, and no other period", () => {
    const expected = {
      id: ["12 bulan", "12 bulan", "1 jam", "1 bulan", "24 jam", "24 jam", "1 hari", "14 hari kerja", "5 menit"],
      en: ["12 months", "12 months", "1 hour", "1 month", "24 hours", "24 hours", "1 day", "14 working days", "5 minutes"],
    } as const;
    for (const locale of LOCALES) {
      const content = getPrivacyContent(locale);
      const retention = sectionText(content, "retention");
      const periods = (fullText(content).replace("Nomor 27 Tahun 2022", "").match(/\b\d+\s*(jam|hari kerja|hari|bulan|tahun|menit|hours?|working days|days?|months?|years?|minutes?)\b/gi) ?? []).sort();
      assert.deepEqual(periods, [...expected[locale]].sort(), `${locale}: exactly these periods`);
      assert.match(retention, locale === "id" ? /sampai Anda meminta akun dihapus/ : /until you ask for the account to be deleted/);
      assert.match(retention, locale === "id" ? /12 bulan setelah peluang/ : /12 months after the opportunity/);
      assert.match(retention, locale === "id" ? /selama Anda terlibat/ : /for as long as you work with Mahira/);
      assert.match(retention, locale === "id" ? /empat set mingguan terakhir/ : /last four weekly sets/);
      assert.match(retention, /Hobby/);
      assert.match(retention, /Free/);
      // Owner answer 2026-12-16 (review finding F3): request emails 12 months after the request is closed.
      assert.match(retention, locale === "id" ? /privacy@mahira\.id dihapus dari kotak surat 12 bulan setelah permintaan/ : /privacy@mahira\.id are deleted from the mailbox 12 months after the request is closed/);
      // Auth Audit Logs: 24 hours on Free (supabase.com/pricing, read 2026-12-17), platform log storage only; no database copy.
      assert.match(retention, locale === "id" ? /Auth Audit Logs\) disimpan 24 jam pada paket Free; log peristiwa akun hanya disimpan di penyimpanan log Supabase/ : /Auth Audit Logs\) is kept for 24 hours on the Free plan; the account event log is stored only in the Supabase log storage/);
      assert.equal(/Salinan di database|copy in the database/.test(retention), false, `${locale}: no database copy`);
      // Review finding F4: a neutral lead, no promise that every kind of data is deleted.
      const lead = content.sections.find((section) => section.id === "retention")?.paragraphs[0];
      assert.equal(lead, locale === "id" ? "Setiap jenis data disimpan seperti berikut." : "Each kind of data is kept as follows.");
    }
  });

  test("PRU7 the Join applications section in ID and EN: fields, never-collected data, storage, Admin only, no email; consent is the purpose basis", () => {
    for (const locale of LOCALES) {
      const content = getPrivacyContent(locale);
      const text = sectionText(content, "applications");
      for (const word of ["applications", "mahira-cms", "mahira.id", "eu-west-1", "eu-central-1", "LinkedIn", "NIK"]) {
        assert.equal(text.includes(word), true, `${locale}: ${word}`);
      }
      assert.match(text, locale === "id" ? /Hanya Admin/ : /Only Mahira Admins/, `${locale}: Admin only`);
      assert.match(text, locale === "id" ? /tidak mengirim email/ : /sends no email/, `${locale}: no email`);
      assert.match(sectionText(content, "purposes"), locale === "id" ? /kotak persetujuan/ : /consent box/, `${locale}: consent`);
    }
  });

  test("PRU8 deletion by email to privacy@mahira.id within 14 working days, with a reply; the rights of UU 27/2022 Pasal 5 to 13, including Pasal 13 ayat (2)", () => {
    const id = getPrivacyContent("id");
    const en = getPrivacyContent("en");
    assert.match(sectionText(id, "deletion"), /privacy@mahira\.id[\s\S]*paling lambat 14 hari kerja[\s\S]*mengabari Anda lewat email/);
    assert.match(sectionText(en, "deletion"), /privacy@mahira\.id[\s\S]*within 14 working days[\s\S]*tells you by email/);
    assert.match(sectionText(id, "rights"), /Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi \(Pasal 5 sampai Pasal 13\)/);
    assert.match(sectionText(en, "rights"), /Law Number 27 of 2022 on Personal Data Protection \(Articles 5 to 13\)/);
    assert.equal(id.sections.find((section) => section.id === "rights")?.items?.length, 9, "nine rights");
    assert.match(sectionText(id, "rights"), /mengirimkan data itu ke pengendali data pribadi lain/, "Pasal 13 ayat (2)");
    assert.match(sectionText(en, "rights"), /send that data to another personal data controller/, "Article 13(2)");
  });

  test("PRU9 the page is indexable and static; canonical and hreflang; the sitemap lists both locales; register form and footer link to it", () => {
    assert.equal(privacyPath("id"), "/id/privacy");
    assert.equal(privacyPath("en"), "/en/privacy");
    const page = readFileSync(path.join(ROOT, "app", "[locale]", "privacy", "page.tsx"), "utf8");
    assert.equal(/robots|index: false/.test(page), false, "no robots override");
    assert.match(page, /privacyMetadata\(locale/);
    assert.equal(/connection\(\)|getPayload|cookies\(\)/.test(page), false, "no request-time read");
    for (const locale of LOCALES) {
      const meta = privacyMetadata(locale, getPrivacyContent(locale));
      assert.equal(meta.robots, undefined, `${locale}: indexable`);
      assert.deepEqual(meta.alternates, { canonical: `/${locale}/privacy`, languages: { id: "/id/privacy", en: "/en/privacy" } }, locale);
      assert.equal(meta.title, getPrivacyContent(locale).title);
      assert.equal((meta.openGraph as Record<string, unknown>).url, `/${locale}/privacy`);
    }
    assert.deepEqual(privacySitemapEntries(), [
      { url: "https://mahira.id/id/privacy", lastModified: "2026-12-16" },
      { url: "https://mahira.id/en/privacy", lastModified: "2026-12-16" },
    ]);
    const sitemap = readFileSync(path.join(ROOT, "app", "sitemap.ts"), "utf8");
    assert.equal((sitemap.match(/\.\.\.privacySitemapEntries\(\)/g) ?? []).length, 2, "both modes list the privacy page");
    assert.match(readFileSync(path.join(ROOT, "app", "[locale]", "register", "page.tsx"), "utf8"), /privacyPath\(locale\)/);
    assert.match(readFileSync(path.join(ROOT, "components", "site", "footer.tsx"), "utf8"), /data-footer-privacy/);
  });
});
