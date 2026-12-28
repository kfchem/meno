/**
 * The style sheets each of the app's two pages is given - its window's
 * (src/main.tsx) and the presenter's (src/presenter.tsx) - followed from the
 * page's own modules: Meno's look, and what holds of the window alone.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../..", import.meta.url));

/** The sheets a module of src and the modules beside it that it takes in ask for, as written, in no order. */
function sheetsOf(entry: string): string[] {
  const sheets = new Set<string>();
  const seen = new Set<string>();
  const read = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, from] of readFileSync(file, "utf8").matchAll(/^import\s+(?:[\w\s{},*]+\sfrom\s+)?"(\.[^"]+)"/gm)) {
      const path = resolve(dirname(file), from);
      if (path.endsWith(".css")) sheets.add(path);
      // (the page's own modules only: a sheet is asked for by them)
      else if (dirname(path) === resolve(SRC) && existsSync(`${path}.tsx`)) read(`${path}.tsx`);
    }
  };
  read(resolve(SRC, entry));
  return [...sheets];
}

/** A sheet's rules outside any at-rule but `@layer`, the words about them taken out: each selector, and what it sets. */
function rules(css: string): { selector: string; sets: string[] }[] {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;/g, "");
  return [...plain.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.replace(/\s+/g, " ").trim(),
    sets: body.split(";").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean),
  }));
}

describe.each(["main.tsx", "presenter.tsx"])("the page %s starts", (entry) => {
  const all = sheetsOf(entry).map((path) => readFileSync(path, "utf8"));
  const given = all.flatMap(rules);

  it("never scrolls, bounces nor is pinched: said once, of the whole page", () => {
    const page = given.filter(({ selector }) => /^(html|body)\b/.test(selector));
    expect(page).toEqual([{ selector: "html, body", sets: ["height: 100%", "overflow: hidden", "overscroll-behavior: none", "touch-action: pan-x pan-y"] }]);
  });

  it("has Meno's look: the framework once, and the carried thing's shadow on the page's root", () => {
    expect(all.join("\n").match(/@import "tailwindcss"/g)).toHaveLength(1);
    const lift = given.filter(({ sets }) => sets.some((s) => s.startsWith("--meno-lift:")));
    expect(lift).toHaveLength(1);
    expect(lift[0].selector.split(", ")).toContain(":root");
    expect(lift[0].sets).toEqual(["--meno-lift: 0 6px 10px rgb(0 0 0 / 0.18)"]);
  });
});

describe("Meno's look and the window's rules", () => {
  const read = (file: string) => rules(readFileSync(resolve(SRC, file), "utf8"));
  /** Written on the whole page, or on the app's own place in it. */
  const ofThePage = /(^|[\s,>+~(])(html|body|#root)\b/;

  it("stand apart: App.css says nothing of the page it is on, and window.css nothing else", () => {
    expect(read("App.css").filter(({ selector }) => ofThePage.test(selector))).toEqual([]);
    expect(read("window.css").map(({ selector }) => selector)).toEqual(["html, body"]);
  });

  it("the look holds on a root that is not the page's: what it writes on :root it writes on :host", () => {
    const onRoot = read("App.css").filter(({ selector }) => selector.includes(":root"));
    expect(onRoot.map(({ selector }) => selector)).toEqual([":root, :host"]);
  });

  it("the window's are asked for by the entries of the app's two pages, and by no part of Meno", () => {
    for (const entry of ["main.tsx", "presenter.tsx"]) expect(readFileSync(resolve(SRC, entry), "utf8")).toContain('import "./window.css";');
    expect(readFileSync(resolve(SRC, "App.tsx"), "utf8")).not.toContain("window.css");
  });
});
