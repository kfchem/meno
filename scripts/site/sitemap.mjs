// Writes the website's sitemap (site/sitemap.xml): every page of the website
// and of the manual, in each language, with the pages of the other languages
// named beside each one (hreflang) as the pages themselves name them. The
// manual's pages are those the manual's own build makes, so a new page is in
// the sitemap once this has been run; sitemap.test.mjs fails until it has.
//
//   node scripts/site/sitemap.mjs [site dir]     (default: site)

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildManual, readManual, SITE_URL } from "./manual.mjs";

const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The sitemap's text, for the website's own pages and the manual's pages as
 * `readManual` gives them. The manual's front door (/manual/) only sends a
 * reader on to a language, so it stands in the sitemap as the language-neutral
 * alternate of the contents pages, as it does in the pages.
 */
export function buildSitemap(manual) {
  const { languages } = manual.contents;
  const files = [...buildManual(manual).keys()];
  // the pages of each language, by their place below it: "installing/", "how-to/draw-3d/", "" for the contents
  const places = new Set();
  for (const file of files) {
    const m = file.match(/^([^/]+)\/(.*)index\.html$/);
    if (m && languages.includes(m[1])) places.add(m[2]);
  }
  // (the website's own pages: its home page, the page for agents, agentsSite.ts, and the page of elements, embedPage.mjs)
  const entries = ["", "agents/", "embed/"].map((page) => `  <url>\n    <loc>${escape(`${SITE_URL}${page}`)}</loc>\n  </url>`);
  for (const place of [...places].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0))) {
    for (const language of languages) {
      const links = languages.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${escape(`${SITE_URL}manual/${l}/${place}`)}"/>`);
      links.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${escape(`${SITE_URL}manual/${place === "" ? "" : `${languages[0]}/${place}`}`)}"/>`);
      entries.push(`  <url>\n    <loc>${escape(`${SITE_URL}manual/${language}/${place}`)}</loc>\n${links.join("\n")}\n  </url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`;
}

function main([siteDir = "site"]) {
  const out = join(siteDir, "sitemap.xml");
  writeFileSync(out, buildSitemap(readManual(join(siteDir, "manual"))));
  console.log(`${out}: written`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
