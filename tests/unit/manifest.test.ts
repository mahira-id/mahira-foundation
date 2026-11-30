import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import manifest from "../../app/manifest";
import { COLOR, THEME_COLOR } from "../../lib/design/tokens";
import { SITE_NAME } from "../../lib/seo/site";

/**
 * Favicon and web app manifest (Owner 2026-11-30): one SVG icon, the
 * manifest built from the design tokens (DEC-024) and the public brand
 * (DEC-001), and every manifest icon present in public/ at its declared size.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");

/** Width and height from a PNG IHDR chunk. */
function pngSize(file: string): string {
  const bytes = readFileSync(file);
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG", `${file} is not a PNG`);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

test("MFU1 the manifest uses the brand name and the colour tokens", () => {
  const value = manifest();
  assert.equal(value.name, SITE_NAME);
  assert.equal(value.short_name, "Mahira ID");
  assert.equal(value.start_url, "/");
  assert.equal(value.lang, "id");
  assert.equal(value.theme_color, THEME_COLOR);
  assert.equal(value.background_color, COLOR.white);
});

test("MFU2 every manifest icon exists in public/ with its declared size", () => {
  const icons = manifest().icons ?? [];
  assert.equal(icons.length, 2);
  for (const icon of icons) {
    const file = path.join(ROOT, "public", icon.src.replace(/^\//, ""));
    assert.equal(existsSync(file), true, `${icon.src} missing in public/`);
    assert.equal(pngSize(file), icon.sizes, `${icon.src} size`);
    assert.equal(icon.type, "image/png");
  }
});

test("MFU3 one source per icon kind: icon.svg only, manifest.ts only", () => {
  for (const name of ["icon.svg", "icon1.png", "apple-icon.png", "favicon.ico", "manifest.ts"]) {
    assert.equal(existsSync(path.join(ROOT, "app", name)), true, `app/${name} missing`);
  }
  for (const name of ["icon0.svg", "icon.png", "manifest.json", "manifest.webmanifest"]) {
    assert.equal(existsSync(path.join(ROOT, "app", name)), false, `app/${name} would add a second icon or manifest`);
  }
  assert.equal(pngSize(path.join(ROOT, "app", "apple-icon.png")), "180x180");
  const svg = readFileSync(path.join(ROOT, "app", "icon.svg"), "utf8");
  assert.equal(svg.includes("data:image"), false, "app/icon.svg must be a vector, not an embedded raster");
});
