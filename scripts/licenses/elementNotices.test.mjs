import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { measured } from "../../src/testing/timeouts";
import { bundledElement, ELEMENT_MANIFEST, ELEMENT_NOTICES, LICENSES, ROOT } from "./notices.mjs";

// The notices of the element that shows a structure in any page
// (docs/RELEASING.md, *Third-party notices*) kept up with what its built
// files hold, as notices.test.mjs keeps the app's: each check fails while
// `npm run notices` has not been run since what they hold changed. The
// packages are read off a build of it, as the generator reads them.

const manifest = JSON.parse(readFileSync(ELEMENT_MANIFEST, "utf8"));
const notices = readFileSync(ELEMENT_NOTICES, "utf8");
const RULE = "=".repeat(80);
const STALE = "the element's notices are behind: run `npm run notices`";
/** The packages the notices themselves name, under each of their two parts. */
const [, ofShows, ofEdits] = notices.split(/^Part \d\. npm packages in the part that .*$/m);
const namedIn = (part) => [...part.matchAll(new RegExp(`^${RULE}\\n(\\S+) (\\S+)\\nLicense: (.+)$`, "gm"))].map(([, name, version, license]) => ({ name, version, license }));

describe("the notices of the element for any page", () => {
  let built;
  beforeAll(async () => {
    built = await bundledElement();
  }, measured(3_500));

  it.each([
    ["shows", ofShows],
    ["edits", ofEdits],
  ])("name every npm package the files of the part that %s hold, at the version built, and no other", (part, text) => {
    const held = built[part].npm.map((p) => ({ name: p.name, version: p.version, license: p.license ?? "(none given)" }));
    expect(namedIn(text), STALE).toEqual(held);
    expect(manifest[part].npm, STALE).toEqual(built[part].npm.map((p) => ({ name: p.name, version: p.version, license: p.license, lock: p.lock })));
    expect(manifest[part].beside, STALE).toEqual(built[part].beside);
  });

  it("name each npm package at the version package-lock.json installs", () => {
    const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8")).packages;
    for (const p of [...manifest.shows.npm, ...manifest.edits.npm]) expect(lock[p.lock]?.version, `${p.lock}: ${STALE}`).toBe(p.version);
  });

  it("give every package a licence text, in plain text with LF line ends", () => {
    expect(notices, "a package with no licence text: read its licence from its repository into upstream.json").not.toContain("Its package.json gives its licence as");
    expect(notices).not.toContain("\r");
    expect(notices.endsWith("\n") && !notices.endsWith("\n\n")).toBe(true);
  });

  it("are among the built files, with Meno's licence and those kept in files of their own, each as it is kept here", () => {
    const texts = [
      ["LICENSE", join(ROOT, "LICENSE")],
      ["THIRD-PARTY-NOTICES.txt", ELEMENT_NOTICES],
      ...[...new Set([...built.shows.beside, ...built.edits.beside])].map((name) => [name, join(LICENSES, name)]),
    ];
    const files = new Map(built.files.map((f) => [f.name, f.text]));
    for (const [name, kept] of texts) {
      expect(files.get(name), name).toBe(readFileSync(kept, "utf8"));
      if (name !== "LICENSE" && name !== "THIRD-PARTY-NOTICES.txt") expect(notices).toContain(`  ${name} `);
    }
  });

  it("are pointed to by the first line of every built file but the typefaces, the texts themselves and what makes the folder a package", () => {
    const rest = built.files.filter((f) => !/\.(woff2?|ttf|txt)$/.test(f.name) && !["LICENSE", "README.md", "package.json", "meno-workspace.d.ts"].includes(f.name));
    // (the entry, the parts fetched when needed, the part that edits and its workers among them)
    for (const kind of [/^meno-workspace\.js$/, /^parts\//, /^copying\//, /^editing\//, /^editing\/\w+Worker-/]) expect(rest.some((f) => kind.test(f.name)), String(kind)).toBe(true);
    expect(rest.filter((f) => !f.text?.startsWith("/*! Licences: THIRD-PARTY-NOTICES.txt */\n")).map((f) => f.name)).toEqual([]);
  });
});
