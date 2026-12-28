/**
 * The drawing is the same to the last bit in every engine (docs/LAYOUT-2D.md, *The same drawing in every engine*): no code it runs
 * takes a Math function each engine rounds as it will, or `**`; each takes Meno's own (src/lib/ownMath) instead. eslint holds the
 * files it lists (eslint.config.js, sameEverywhere); this holds every file the layout reaches, so that a file newly reached is held
 * too. `npm run layout-engines` compares whole drawings in the two engines, on a Mac.
 */
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../..");
const slash = (p: string) => p.split("\\").join("/");

/** Where the drawing is worked out: the layout's doors in src/lib, and what the interface does on its way through them. */
const ENTRIES = [
  "lib/layout/engine.ts",
  "lib/layout/many.ts",
  "lib/layout/around.ts",
  "lib/chem/abbreviationPlace.ts",
  "lib/chem/labelRead.ts",
  "lib/chem/arrangement.ts",
  "lib/chem/perception/projection/chairDrawn.ts",
  // what the interface takes from src/lib besides on its way: a structure read from coordinates (3D to 2D), regularised, morphed
  "lib/io/coordinates.ts",
  "lib/layout/regularise.ts",
  "lib/layout/morph.ts",
];
/** The interface's own files on the way to and from those doors (each held itself; what they import from src/lib is reached above). */
const INTERFACE = [
  "ui/features/Workspace/chem/cleanUp.ts",
  "ui/features/Workspace/chem/drawing.ts",
  "ui/features/Workspace/chem/engineLayout.ts",
  "ui/features/Workspace/chem/identityOf.ts",
  "ui/features/Workspace/chem/labelsWritten.ts",
  "ui/features/Workspace/chem/relayout.ts",
  "ui/features/Workspace/chem/smilesLaidOut.ts",
  "ui/features/Workspace/conversation/rewriteDraft.ts",
  "ui/features/Workspace/document.ts",
  "ui/features/Workspace/projections/haworth.ts",
  "ui/features/Workspace/projections/newman.ts",
  "ui/features/Workspace/utils/expandPlace.ts",
  "ui/features/Workspace/utils/ringBySize.ts",
  "utils/importers.ts",
];

const ENGINE_ROUNDED = [
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "atan2",
  "sinh",
  "cosh",
  "tanh",
  "asinh",
  "acosh",
  "atanh",
  "exp",
  "expm1",
  "log",
  "log1p",
  "log2",
  "log10",
  "pow",
  "hypot",
  "cbrt",
];

const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** A file's code with its comments and its strings' contents taken out. */
const codeOnly = (text: string) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(["'`])(?:\\.|(?!\1)[^\n])*\1/g, '""')
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

/** The modules a file's code needs at run time: its imports but those of types only. */
function valueImports(code: string): string[] {
  const found: string[] = [];
  for (const m of code.matchAll(/\b(?:import|export)\s+(type\s+)?([^;'"`]*?)\bfrom\s*["']([^"']+)["']/g)) {
    if (m[1]) continue;
    const braces = m[2].match(/\{([^}]*)\}/);
    const onlyTypes =
      braces &&
      !m[2].replace(/\{[^}]*\}/, "").replace(/[\s,]/g, "") &&
      braces[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .every((s) => s.startsWith("type "));
    if (!onlyTypes) found.push(m[3]);
  }
  for (const m of code.matchAll(/\bimport\s*["']([^"']+)["']/g)) found.push(m[1]);
  for (const m of code.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)) found.push(m[1]);
  return found;
}

function resolved(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, join(base, "index.ts")]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

/** Every file of src/lib the entries reach at run time, and the entries. */
function reached(): string[] {
  const seen = new Set<string>();
  const stack = ENTRIES.map((e) => join(SRC, e));
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const spec of valueImports(stripComments(readFileSync(f, "utf8")))) {
      const r = spec.startsWith(".") ? resolved(f, spec) : null;
      if (r && slash(relative(SRC, r)).startsWith("lib/")) stack.push(r);
    }
  }
  return [...seen].map((f) => slash(relative(SRC, f))).sort();
}

/** What in a file's code each engine rounds as it will. */
export function engineRounded(text: string): string[] {
  const code = codeOnly(text);
  const found: string[] = [];
  for (const m of code.matchAll(/\bMath\s*(?:\.\s*([A-Za-z0-9_$]+)|\[\s*""\s*\])/g))
    if (m[1] === undefined || ENGINE_ROUNDED.includes(m[1])) found.push(m[0].replace(/\s+/g, ""));
  for (const m of code.matchAll(/\*\*=?/g)) found.push(m[0]);
  return found;
}

describe("the same drawing in every engine", () => {
  const files = [...reached(), ...INTERFACE];

  it("reaches what it should: the layout, and the module of Meno's own functions", () => {
    expect(files).toContain("lib/layout/geometry.ts");
    expect(files).toContain("lib/chem/layout2d.ts");
    expect(files).toContain("lib/ownMath.ts");
    expect(files.length).toBeGreaterThan(60);
  });

  it("takes no Math function each engine rounds as it will, nor **, in any file it runs", () => {
    const problems = files.flatMap((f) => engineRounded(readFileSync(join(SRC, f), "utf8")).map((what) => `${f}: ${what}`));
    expect(problems).toEqual([]);
  });

  it("finds them where they are", () => {
    expect(engineRounded("const a = Math.sin(t) + Math . atan2(y, x);")).toEqual(["Math.sin", "Math.atan2"]);
    expect(engineRounded('const f = Math["cos"];')).toEqual(['Math[""]']);
    expect(engineRounded("let d = x ** 2; d **= 3;")).toEqual(["**", "**="]);
    expect(engineRounded("const a = Math.sqrt(Math.abs(x)) + Math.floor(Math.min(a, b)); /** Math.sin ** */ // Math.cos")).toEqual([]);
    expect(engineRounded('const s = "Math.sin(x) ** 2";')).toEqual([]);
  });
});
