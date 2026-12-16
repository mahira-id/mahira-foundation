import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { LOCALES } from "../../lib/i18n/locales";
import { getPrivacyContent, PROCESSOR_NAMES, PROCESSOR_REGIONS, privacyPath, type PrivacyContent } from "../../lib/privacy/privacy-content";

/**
 * Draft privacy page (M4-02, DECISIONS §2.22 decision 9; Owner answers 1 to 3
 * to the PR-1 plan): both locales, the draft label, every processor with its
 * region, the 14-day deletion, and no invented contact or retention period.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");

function fullText(content: PrivacyContent): string {
  return [
    content.title,
    content.intro,
    content.draftLabel,
    ...content.sections.flatMap((section) => [section.heading, ...section.paragraphs, ...(section.items ?? []).flatMap((item) => [item.title, item.text])]),
  ].join("\n");
}

describe("privacy page content (M4-02 decision 9)", () => {
  test("PRU1 both locales have the same sections in the same order, each with a heading and text", () => {
    const ids = getPrivacyContent("id").sections.map((section) => section.id);
    assert.deepEqual(ids, ["data", "purposes", "applications", "deletion", "processors", "retention", "contact"]);
    for (const locale of LOCALES) {
      const content = getPrivacyContent(locale);
      assert.deepEqual(content.sections.map((section) => section.id), ids, `${locale}: section order`);
      for (const section of content.sections) {
        assert.ok(section.heading.length > 0 && section.paragraphs.length > 0, `${locale}/${section.id}`);
      }
    }
  });

  test("PRU2 the draft label says that legal review has not approved the text", () => {
    assert.equal(getPrivacyContent("id").draftLabel, "Draf — belum disetujui reviewer hukum");
    assert.equal(getPrivacyContent("en").draftLabel, "Draft — not yet approved by legal review");
  });

  test("PRU3 every processor, region and the data they hold appear in both locales", () => {
    for (const locale of LOCALES) {
      const text = fullText(getPrivacyContent(locale));
      for (const name of PROCESSOR_NAMES) assert.equal(text.includes(name), true, `${locale}: ${name}`);
      for (const region of PROCESSOR_REGIONS) assert.equal(text.includes(region), true, `${locale}: ${region}`);
      for (const word of ["mahira-cms", "mahira.id", "Vercel Web Analytics", "Vercel Speed Insights", "youtube-nocookie.com"]) {
        assert.equal(text.includes(word), true, `${locale}: ${word}`);
      }
      const processors = getPrivacyContent(locale).sections.find((section) => section.id === "processors");
      assert.equal(processors?.items?.length, 5, `${locale}: five processors listed`);
    }
    assert.match(fullText(getPrivacyContent("id")), /di luar Indonesia/);
    assert.match(fullText(getPrivacyContent("en")), /outside Indonesia/);
  });

  test("PRU4 data collected and the deletion period: email, verification status, server logs; 14 days on request", () => {
    const id = fullText(getPrivacyContent("id"));
    const en = fullText(getPrivacyContent("en"));
    assert.match(id, /email dan status verifikasi/i);
    assert.match(id, /Log server/);
    assert.match(id, /14 hari/);
    assert.match(en, /email address and its verification status/i);
    assert.match(en, /Server logs/);
    assert.match(en, /within 14 days/);
  });

  test("PRU5 contact is privacy@mahira.id only; reviewer and retention stay OPEN: no invented period", () => {
    for (const locale of LOCALES) {
      const text = fullText(getPrivacyContent(locale));
      const addresses = [...new Set((text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? []).map((address) => address.replace(/\.+$/, "")))];
      assert.deepEqual(addresses, ["privacy@mahira.id"], `${locale}: privacy@mahira.id is the only address in the text`);
      assert.equal(/\b\d+\s*(hari|bulan|tahun|days|months|years)\b/i.test(text.replace(/14 (hari|days)/g, "")), false, `${locale}: no period besides the 14 days`);
    }
    assert.match(fullText(getPrivacyContent("id")), /Alamat kontak privasi: privacy@mahira\.id\. Reviewer hukum belum ditetapkan\./);
    assert.match(fullText(getPrivacyContent("en")), /Privacy contact address: privacy@mahira\.id\. The legal reviewer is not yet named\./);
    assert.match(fullText(getPrivacyContent("id")), /Lama penyimpanan log server dan data statistik belum ditetapkan/);
    assert.match(fullText(getPrivacyContent("en")), /How long server logs and statistics are kept is not yet decided/);
  });

  test("PRU7 the draft Join applications section exists in ID and EN: fields, never-collected data, storage, Admin only, no email, retention not decided", () => {
    for (const locale of LOCALES) {
      const content = getPrivacyContent(locale);
      const section = content.sections.find((entry) => entry.id === "applications");
      assert.ok(section, `${locale}: applications section`);
      assert.match(section.heading, locale === "id" ? /draf/i : /draft/i, `${locale}: the section heading says draft`);
      const text = [section.heading, ...section.paragraphs, ...(section.items ?? []).flatMap((item) => [item.title, item.text])].join("\n");
      for (const word of ["applications", "mahira-cms", "mahira.id", "eu-west-1", "eu-central-1", "privacy@mahira.id", "LinkedIn", "NIK"]) {
        assert.equal(text.includes(word), true, `${locale}: ${word}`);
      }
      assert.match(text, locale === "id" ? /belum ditetapkan/ : /not yet decided/, `${locale}: retention is not decided`);
      assert.match(text, locale === "id" ? /Hanya Admin/ : /Only Mahira Admins/, `${locale}: Admin only`);
      assert.match(text, locale === "id" ? /tidak mengirim email/ : /sends no email/, `${locale}: no email`);
    }
  });

  test("PRU6 the page is noindex and static; the sitemap does not list it; the register form and the homepage footer link to it", () => {
    assert.equal(privacyPath("id"), "/id/privacy");
    assert.equal(privacyPath("en"), "/en/privacy");
    const page = readFileSync(path.join(ROOT, "app", "[locale]", "privacy", "page.tsx"), "utf8");
    assert.match(page, /robots: \{ index: false, follow: true \}/);
    assert.equal(/connection\(\)|getPayload|cookies\(\)/.test(page), false, "no request-time read");
    const sitemap = readFileSync(path.join(ROOT, "lib", "seo", "metadata.ts"), "utf8");
    assert.equal(/privacy/i.test(sitemap), false, "lib/seo/metadata.ts does not mention the privacy page");
    assert.match(readFileSync(path.join(ROOT, "app", "[locale]", "register", "page.tsx"), "utf8"), /privacyPath\(locale\)/);
    assert.match(readFileSync(path.join(ROOT, "components", "site", "footer.tsx"), "utf8"), /data-footer-privacy/);
  });
});
