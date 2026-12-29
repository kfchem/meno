// The manual's page on Meno in one's own web page against the element it speaks of, and the website's page of elements against what it is made from.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { adamantane } from "./shownFiles";
import { embedPage, PAGE, scriptNamed, SHOWN } from "./embedPage.mjs";

const read = (path: string) => readFileSync(resolve(__dirname, "../..", path), "utf8");
const ELEMENT = read("src/web/workspace/element.ts");
const LANGUAGES = ["en", "ja"];
/** The names of each line of the list at the page's end, in their order. */
const named = (language: string) =>
  read(`site/manual/pages/${language}/web-pages.md`).split("{#names}")[1].trim().split("\n").map((line) => [...line.matchAll(/`([a-zA-Z.-]+)`/g)].map((m) => m[1]));
const sorted = (names: Iterable<string>) => [...new Set(names)].sort();

describe("the manual's page on Meno in one's own web page", () => {
  it.each(LANGUAGES)("names every attribute the element hears, and no other (%s)", (language) => {
    const list = (words: string) => [...words.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
    const heard = [...list(/const DRAWN_BY = \[(.*)\]/.exec(ELEMENT)![1]), ...list(/observedAttributes = \[\.\.\.DRAWN_BY, (.*)\]/.exec(ELEMENT)![1])];
    // (two it does not watch: one of the browser's for a form's field, one asked for as its page turns)
    expect(sorted(named(language)[0])).toEqual(sorted([...heard, "disabled", "turning"]));
  });

  it.each(LANGUAGES)("names every value and every call a page's script has, and no other (%s)", (language) => {
    const body = /export interface WorkspaceElement extends HTMLElement \{([\s\S]*?)\n\}/.exec(ELEMENT)![1].replace(/\/\*\*[\s\S]*?\*\//g, "");
    const [, values, calls] = named(language);
    expect(sorted(values)).toEqual(sorted([...body.matchAll(/^ {2}(?:readonly )?(\w+): /gm)].map((m) => m[1])));
    expect(sorted(calls)).toEqual(expect.arrayContaining(sorted([...body.matchAll(/^ {2}(\w+)\(/gm)].map((m) => m[1]))));
  });

  it.each(LANGUAGES)("names every event it tells (%s)", (language) => {
    const told = [...ELEMENT.matchAll(/new CustomEvent(?:<\w+>)?\("(\w+)"/g)].map((m) => m[1]);
    expect(named(language)[3]).toEqual(expect.arrayContaining(sorted(told)));
  });
});

describe("the website's page of elements", () => {
  it("is what `node scripts/site/embedPage.mjs` makes, byte for byte", () => {
    expect(read(PAGE)).toBe(embedPage(scriptNamed()));
  });

  it("shows only files that are there, adamantane's as it is made", () => {
    for (const { html } of SHOWN) for (const [, src] of html.matchAll(/src="([^"]+)"/g)) expect(read(`site/embed/${src}`).length).toBeGreaterThan(0);
    expect(read("site/embed/adamantane.sdf")).toBe(adamantane());
  });

  it("has adamantane's 26 atoms and 28 bonds, every C-C 1.53 and C-H 1.09 long", () => {
    const [counts, ...lines] = adamantane().split("\n").slice(3);
    expect(counts).toMatch(/^ 26 28 /);
    const atoms = lines.slice(0, 26).map((l) => ({ at: [0, 10, 20].map((k) => Number(l.slice(k, k + 10))), el: l.slice(31, 32) }));
    const lengths = lines.slice(26, 54).map((l) => {
      const [a, b] = [atoms[Number(l.slice(0, 3)) - 1], atoms[Number(l.slice(3, 6)) - 1]];
      return `${[a.el, b.el].sort().join("")} ${Math.hypot(...a.at.map((v, k) => v - b.at[k])).toFixed(2)}`;
    });
    expect(lengths.filter((l) => l === "CC 1.53")).toHaveLength(12);
    expect(lengths.filter((l) => l === "CH 1.09")).toHaveLength(16);
  });
});
