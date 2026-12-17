import assert from "node:assert/strict";

import { dictionaries } from "../../lib/i18n/dictionaries";
import { otherLocale, type Locale } from "../../lib/i18n/locales";
import { getPage, pageFact, type PageResult } from "./http";

/**
 * HTML readers of the public publication pages (M3-05). The index renders a
 * container with `data-index-state`, `data-index-total`, `data-index-page`,
 * `data-index-pages` and optional `data-index-unknown`, and one title link
 * per row: `<a … data-publication-slug="<slug>" …><title></a>`.
 */
export type IndexStateAttributes = {
  state: string | null;
  total: number | null;
  page: number | null;
  pages: number | null;
  unknown: string | null;
};

function attribute(html: string, name: string): string | null {
  const match = new RegExp(`\\s${name}="([^"]*)"`).exec(html);
  return match ? (match[1] as string) : null;
}

function numberAttribute(html: string, name: string): number | null {
  const value = attribute(html, name);
  return value === null ? null : Number(value);
}

export function indexState(html: string): IndexStateAttributes {
  return {
    state: attribute(html, "data-index-state"),
    total: numberAttribute(html, "data-index-total"),
    page: numberAttribute(html, "data-index-page"),
    pages: numberAttribute(html, "data-index-pages"),
    unknown: attribute(html, "data-index-unknown"),
  };
}

/** Row slugs in page order. */
export function rowSlugs(html: string): string[] {
  return [...html.matchAll(/data-publication-slug="([^"]+)"/g)].map((match) => match[1] as string);
}

/** Row titles by slug (the text of the title link; HTML entities left as they are). */
export function rowTitles(html: string): Map<string, string> {
  const titles = new Map<string, string>();
  for (const match of html.matchAll(/data-publication-slug="([^"]+)"[^>]*>([^<]*)</g)) {
    titles.set(match[1] as string, match[2] as string);
  }
  return titles;
}

/** `content` of the robots meta tag wherever it is in the HTML (streamed metadata included), or null. */
export function robotsContent(html: string): string | null {
  for (const match of html.matchAll(/<meta\s[^>]*>/g)) {
    const tag = match[0];
    if (/\sname="robots"/.test(tag)) return attribute(tag, "content");
  }
  return null;
}

export function decodeAmp(value: string): string {
  return value.replace(/&amp;/g, "&");
}

/**
 * The HTML with React's streamed segments put back in place, for structural
 * checks. While streaming, React can leave `<template id="P:n"></template>`
 * inside an element and send its content later as
 * `<div hidden id="S:n">…</div><script>…$RS("S:n","P:n")</script>`; the
 * browser moves it in. Here each such segment is cut out and replaces its
 * placeholder (repeated for nested placeholders). Suspense boundaries
 * (`$RC`) are left as they are.
 */
export function inlineSegments(html: string): string {
  const segments = new Map<string, string>();
  const ranges: [number, number][] = [];
  for (const match of html.matchAll(/<div hidden id="S:(\d+)">/g)) {
    const id = match[1] as string;
    const call = html.indexOf(`$RS("S:${id}","P:${id}")`, match.index);
    const end = call === -1 ? -1 : html.lastIndexOf("</div><script>", call);
    if (end === -1 || end < match.index) continue;
    segments.set(id, html.slice(match.index + match[0].length, end));
    ranges.push([match.index, end + "</div>".length]);
  }
  let result = "";
  let cursor = 0;
  for (const [start, end] of ranges) {
    result += html.slice(cursor, start);
    cursor = end;
  }
  result += html.slice(cursor);
  for (let pass = 0; pass < 10; pass++) {
    let replaced = false;
    result = result.replace(/<template id="P:(\d+)"><\/template>/g, (placeholder, id: string) => {
      const content = segments.get(id);
      if (content === undefined) return placeholder;
      replaced = true;
      return content;
    });
    if (!replaced) break;
  }
  return result;
}

/**
 * Digest of notFound() in the streamed RSC data (Next 16.4.4). The visible
 * text of the default not-found page is in the payload of every page, so it
 * proves nothing; this digest is only there when notFound() was thrown.
 */
export const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

/** The RSC payload of a page: the strings of `self.__next_f.push([1,"…"])`, decoded and joined. */
export function flightData(html: string): string {
  let data = "";
  for (const match of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    data += JSON.parse(match[1] as string) as string;
  }
  return data;
}

/**
 * What is wrong with the Mahira not-found page of `locale` in a response
 * (app/[locale]/not-found.tsx, M3-05b); empty when nothing is. For a
 * notFound() after the static shell, Next 16.4.4 sends its error shell
 * (`<html id="__next_error__">`) and the RSC payload, and the browser renders
 * the not-found page from the payload, so the checks read the payload: the
 * `<main data-not-found="<locale>">` element with the dictionary title and
 * text and a link to `/<locale>/publications`, and no not-found element of
 * the other locale. The element is in the payload of every page under
 * [locale] (it is the not-found boundary), so this only proves which page
 * renders when the notFound() digest is there too.
 */
export function notFoundPageProblems(html: string, locale: Locale): string[] {
  const flight = flightData(html);
  const text = dictionaries[locale].notFound;
  const marker = `"data-not-found":"${locale}"`;
  const start = flight.indexOf(marker);
  if (start === -1) return [`no ${marker} element in the RSC payload`];
  const end = flight.indexOf(`"data-not-found"`, start + marker.length);
  const element = flight.slice(start, end === -1 ? start + 2000 : end);
  const problems: string[] = [];
  const expected: [string, string][] = [
    ["title", `"children":${JSON.stringify(text.title)}`],
    ["body", `"children":${JSON.stringify(text.body)}`],
    ["index link", `"href":"/${locale}/publications","children":${JSON.stringify(text.indexLink)}`],
  ];
  for (const [name, fragment] of expected) {
    if (!element.includes(fragment)) problems.push(`not-found ${name} missing (${fragment})`);
  }
  const other = `"data-not-found":"${otherLocale(locale)}"`;
  if (flight.includes(other)) problems.push(`${other} element in the payload`);
  return problems;
}

/** Opening tags of the links in `html` with this href, lower-cased (React writes `hrefLang`). */
function linkTags(html: string, href: string): string[] {
  return (html.match(/<a\s[^>]*>/g) ?? []).filter((tag) => tag.includes(`href="${href}"`)).map((tag) => tag.toLowerCase());
}

/**
 * What is wrong with the global 404 page (app/global-not-found.tsx, M3-07
 * item 9) in a response; empty when nothing is. Next renders it as a full
 * HTML document (no RSC error shell): `<html lang="id">`, the title,
 * `<main data-global-not-found>` with the Indonesian not-found title as H1
 * and its text, then a `lang="en"` section with the English title as H2 and
 * its text. Each part links to the homepage of its language (`/`, `/en`
 * since Owner 2026-12-17 request 5), without hreflang;
 * the links to `/id/publications` and `/en/publications` are there only when
 * `withIndex` (CMS on).
 */
export function globalNotFoundProblems(html: string, withIndex: boolean): string[] {
  const id = dictionaries.id.notFound;
  const en = dictionaries.en.notFound;
  const problems: string[] = [];
  if (!html.includes('<html lang="id"')) problems.push('<html lang="id"> missing');
  if (!html.includes(`<title>${id.title} — Mahira Indonesia Development</title>`)) problems.push("<title> missing");
  // M8 (Owner 2026-12-16 item 9): the page has the Indonesian site footer, after `main`.
  if (!/<\/main><footer\s[^>]*data-site-footer="id"/.test(html)) problems.push('Indonesian site footer (data-site-footer="id") after main missing');
  const main = /<main[^>]*\sdata-global-not-found=""[^>]*>([\s\S]*?)<\/main>/.exec(html);
  if (!main) return [...problems, "no <main data-global-not-found> element"];
  const content = main[1] as string;
  const english = /<section[^>]*\slang="en"[^>]*>([\s\S]*?)<\/section>/.exec(content);
  if (!english) return [...problems, 'no lang="en" section'];
  const englishPart = english[1] as string;
  const indonesianPart = content.slice(0, english.index);
  const parts: [string, string, "h1" | "h2", typeof id, Locale][] = [
    ["ID", indonesianPart, "h1", id, "id"],
    ["EN", englishPart, "h2", en, "en"],
  ];
  for (const [name, part, heading, text, locale] of parts) {
    if (!new RegExp(`<${heading}[^>]*>${text.title}</${heading}>`).test(part)) problems.push(`${name} ${heading} "${text.title}" missing`);
    if (!part.includes(`>${text.body}</p>`)) problems.push(`${name} text missing`);
    const homeHref = locale === "id" ? "/" : "/en";
    const home = linkTags(part, homeHref);
    if (home.length !== 1 || !part.includes(`>${text.homeLink}</a>`)) problems.push(`${name} link to ${homeHref} missing`);
    if (home.some((tag) => tag.includes("hreflang"))) problems.push(`${name} link to ${homeHref} with hreflang`);
    const index = linkTags(part, `/${locale}/publications`);
    if (withIndex && (index.length !== 1 || !part.includes(`>${text.indexLink}</a>`))) problems.push(`${name} link to /${locale}/publications missing`);
    if (!withIndex && index.length !== 0) problems.push(`${name} link to /${locale}/publications with the CMS off`);
  }
  if (!withIndex && /href="\/(id|en)\/publications/.test(html)) problems.push("a publication link with the CMS off");
  return problems;
}

/**
 * A publication URL without a public page (M3-05, DECISIONS §2.11 P7 A as
 * amended 2026-11-13): notFound() with robots noindex and no detail. Next
 * 16.4.4 sends the static shell of the detail route first, so the status is
 * 200; 404 is accepted too. Since M3-05b the page is the Mahira not-found
 * page of `locale` (notFoundPageProblems). Returns the status for a diagnostic.
 */
export function assertNotFoundPage(result: PageResult, label: string, locale: Locale): number {
  assert.ok(result.status === 200 || result.status === 404, `${label}: ${pageFact(result)}`);
  const robots = robotsContent(result.body);
  assert.ok(robots !== null && robots.includes("noindex"), `${label}: robots ${robots ?? "missing"}`);
  assert.ok(result.body.includes(NOT_FOUND_DIGEST), `${label}: no notFound() digest`);
  assert.equal(result.body.includes("data-publication-detail"), false, `${label}: data-publication-detail present`);
  assert.deepEqual(notFoundPageProblems(result.body, locale), [], `${label}: Mahira not-found page (${locale})`);
  return result.status;
}

export type IndexPages = { slugs: string[]; titles: Map<string, string>; bodies: string[]; pages: number };

/**
 * Every page of one index URL: page 1, then `page=2..data-index-pages`.
 * Asserts HTTP 200 and a list or empty state on each page. `headers` (e.g.
 * preview cookies) go with every request and are never printed.
 */
export async function fetchAllIndexPages(
  locale: "id" | "en",
  query = "",
  headers: Record<string, string> = {},
): Promise<IndexPages> {
  const url = (page: number) => {
    const params = [query, page > 1 ? `page=${page}` : ""].filter(Boolean).join("&");
    return `/${locale}/publications${params ? `?${params}` : ""}`;
  };
  const slugs: string[] = [];
  const titles = new Map<string, string>();
  const bodies: string[] = [];
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const path = url(page);
    const result = await getPage(path, headers);
    assert.equal(result.status, 200, `GET ${path} ${pageFact(result)}`);
    const state = indexState(result.body);
    assert.ok(state.state === "list" || state.state === "empty", `GET ${path}: data-index-state=${state.state}`);
    if (page === 1) pages = state.pages ?? 1;
    slugs.push(...rowSlugs(result.body));
    for (const [slug, title] of rowTitles(result.body)) titles.set(slug, title);
    bodies.push(result.body);
  }
  return { slugs, titles, bodies, pages };
}
