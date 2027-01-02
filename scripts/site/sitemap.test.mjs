import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildManual, readManual, SITE_URL } from "./manual.mjs";
import { buildSitemap } from "./sitemap.mjs";

const SITE = fileURLToPath(new URL("../../site", import.meta.url));
const read = (name) => readFileSync(`${SITE}/${name}`, "utf8");

/** A manual of two languages and two pages. */
function manual() {
  const words = (language) => ({ language, title: `${language} manual`, manual: "Manual", contents: "Contents", languages: "Language", skip: "Skip", previous: "Previous", next: "Next", pager: "Pages", footer: "Free." });
  const page = (title) => `# ${title}\n\nWhat it is about.\n`;
  return {
    contents: { languages: ["en", "xx"], pages: ["one", "two"], words: { en: words("en"), xx: words("xx") } },
    sources: { en: { index: "# Manual\n\nAll.\n", one: page("One"), two: page("Two") }, xx: { index: "# Manuel\n\nTout.\n", one: page("Un"), two: page("Deux") } },
  };
}

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

describe("the sitemap", () => {
  it("lists the home page, the page for agents, the page of elements and each page of the manual in each language, naming the other language's page beside it", () => {
    const xml = buildSitemap(manual());
    expect(locs(xml)).toEqual([
      "https://kfchem.github.io/meno/",
      "https://kfchem.github.io/meno/agents/",
      "https://kfchem.github.io/meno/embed/",
      "https://kfchem.github.io/meno/manual/en/",
      "https://kfchem.github.io/meno/manual/xx/",
      "https://kfchem.github.io/meno/manual/en/one/",
      "https://kfchem.github.io/meno/manual/xx/one/",
      "https://kfchem.github.io/meno/manual/en/two/",
      "https://kfchem.github.io/meno/manual/xx/two/",
    ]);
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="xx" href="https://kfchem.github.io/meno/manual/xx/one/"/>');
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://kfchem.github.io/meno/manual/en/one/"/>');
  });

  it("is the one written in site/, with every page the manual builds: run `node scripts/site/sitemap.mjs` when a page is added", () => {
    const sources = readManual(`${SITE}/manual`);
    expect(read("sitemap.xml")).toBe(buildSitemap(sources));
    const listed = new Set(locs(read("sitemap.xml")));
    for (const file of buildManual(sources).keys()) {
      const m = file.match(/^([^/]+)\/(.*)index\.html$/);
      if (m) expect(listed.has(`${SITE_URL}manual/${m[1]}/${m[2]}`)).toBe(true);
    }
    expect(listed.has(SITE_URL)).toBe(true);
  });

});

describe("the home page's head", () => {
  const html = read("index.html");
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

  it("describes the software as schema.org's SoftwareApplication, with the page's own words and its own pictures", () => {
    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@type"]).toBe("SoftwareApplication");
    expect(data.name).toBe("Meno");
    expect(data.description).toBe(html.match(/<meta name="description" content="([^"]+)"/)[1]);
    expect(data.url).toBe(SITE_URL);
    for (const key of ["screenshot", "image"]) {
      expect(data[key].startsWith(SITE_URL)).toBe(true);
      expect(() => readFileSync(`${SITE}/${data[key].slice(SITE_URL.length)}`)).not.toThrow();
    }
    expect(data.downloadUrl).toBe("https://github.com/kfchem/meno/releases/latest");
    expect(data.license).toContain("apache.org/licenses/LICENSE-2.0");
    expect(read("../LICENSE")).toContain("Apache License");
    expect(data.offers.price).toBe("0");
    // (the version is the release's, written into the page by the build: not here)
    expect(data).not.toHaveProperty("softwareVersion");
  });

  it("names its own address as the canonical one", () => {
    expect(html).toContain(`<link rel="canonical" href="${SITE_URL}">`);
  });
});
