import { readFileSync } from "node:fs";
import type { Page, TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import type { E2eFacts } from "../helpers/e2e-fixtures";

/**
 * Shared helpers of the E2E specs (M4-01). Facts come from the JSON file the
 * runner writes (E2E_FACTS); the two fixture passwords from the environment
 * of this process only. Nothing is printed that is a password, a cookie or a
 * signed URL.
 */
export const SMOKE = process.env.E2E_SMOKE === "1";

export type Locale = "id" | "en";

export function facts(): E2eFacts {
  const file = process.env.E2E_FACTS;
  if (!file) throw new Error("E2E_FACTS is not set: run the suite with `bun run test:e2e` (it creates the fixtures).");
  return JSON.parse(readFileSync(file, "utf8")) as E2eFacts;
}

function secret(name: "E2E_EDITOR_PASSWORD" | "E2E_USER_PASSWORD"): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: run the suite with \`bun run test:e2e\`.`);
  return value;
}

export const editorPassword = () => secret("E2E_EDITOR_PASSWORD");
export const userPassword = () => secret("E2E_USER_PASSWORD");

/** Strings of the login form and a few pages, the same words as lib/i18n/dictionaries.ts. */
export const TEXT = {
  id: { email: "Email", password: "Password", login: "Masuk", search: "Cari publikasi", download: "Unduh PDF", downloadRegistered: "Unduh PDF (perlu akun)" },
  en: { email: "Email", password: "Password", login: "Sign in", search: "Search publications", download: "Download PDF", downloadRegistered: "Download PDF (account required)" },
} as const;

/** Fills the public login form and submits it (a native POST, 303 back to the page). */
export async function loginPublic(page: Page, locale: Locale, options: { next?: string } = {}): Promise<void> {
  const target = options.next ? `/${locale}/login?next=${encodeURIComponent(options.next)}` : `/${locale}/login`;
  await page.goto(target);
  await fillLogin(page, locale);
}

export async function fillLogin(page: Page, locale: Locale): Promise<void> {
  const text = TEXT[locale];
  await page.getByLabel(text.email).fill(facts().userEmail);
  await page.getByLabel(text.password, { exact: true }).fill(userPassword());
  await Promise.all([page.waitForURL((url) => !url.pathname.endsWith("/login")), page.getByRole("button", { name: text.login, exact: true }).click()]);
}

export type AxeSummary = { all: string[]; blocking: string[] };

/**
 * axe-core with the WCAG 2.2 AA rule tags (decision 13). `blocking` holds the
 * serious and critical violations (the gate); `all` also lists moderate and
 * minor ones, for the audit record.
 */
export async function runAxe(page: Page): Promise<AxeSummary> {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const line = (violation: (typeof result.violations)[number]) =>
    `${violation.id} (${violation.impact}) x${violation.nodes.length}: ${violation.nodes
      .slice(0, 3)
      .map((node) => node.target.join(" "))
      .join(" | ")}`;
  return {
    all: result.violations.map(line),
    blocking: result.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical").map(line),
  };
}

/** One audit line per page, printed by the list reporter (evidence for TEST-PLAN §12). */
export function auditLine(info: TestInfo, path: string, summary: AxeSummary): void {
  const notes = summary.all.length === 0 ? "0 violations" : `${summary.blocking.length} serious/critical; others: ${summary.all.length - summary.blocking.length}`;
  console.log(`[a11y] ${info.project.name} ${path}: ${notes}`);
  for (const line of summary.all) console.log(`[a11y]   ${line}`);
}

/** The download link of a file row by the file label. The accessible name reads "Unduh PDF : label" (sr-only text), so the link is found by its href and text. */
export function fileLink(page: Page, label: string) {
  return page.locator('a[href^="/api/files/"]', { hasText: label });
}

/** True when the element has a visible focus indicator (outline or box-shadow). */
export async function hasFocusIndicator(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return false;
    const style = getComputedStyle(element);
    const outline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 1;
    const shadow = style.boxShadow !== "none" && style.boxShadow !== "";
    return outline || shadow;
  });
}
