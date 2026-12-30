/**
 * The line between Meno and what shows it in a page, kept by a test (docs/ARCHITECTURE.md, *Meno in a browser page*).
 *
 * What stands in src/web only calls Meno's modules: it defines no chemistry and no drawing, so that a structure in a page is the app's
 * own drawing and nothing is put right in one place alone. Two things are held of its code (tests aside): it writes nothing of a
 * picture or of a structure itself - no element of an SVG, no path, no element's symbol, no angle or root - and it stays small.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

/** The most lines all of src/web may have, comments and blank lines aside: more is a decision, made in a review. */
const MOST_LINES = 1331;

const files = readdirSync(__dirname, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name))
  .map((f) => join(f.parentPath, f.name));

/** What of `text`, a file's code, is chemistry or drawing: each as it is written. */
function defined(text: string): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    // (an SVG's elements and a path's commands, a colour, an element's symbol, bonds of a SMILES)
    if ((ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) && !ts.isImportDeclaration(n.parent)) {
      if (/<\/?(svg|g|path|line|rect|circle|ellipse|text|tspan|image|use|defs)\b|^[MLCZ] ?-?\d|#[0-9a-f]{3,8}\b|^(H|C|N|O|S|P|F|Cl|Br|I|V[23]000|M {2}END)$/i.test(n.text)) out.push(n.text);
    }
    // (geometry worked out, and an atom, a bond or a path made or gone through)
    if (ts.isPropertyAccessExpression(n)) {
      if (n.expression.getText() === "Math" || n.expression.getText() === "ownMath" || ["atoms", "bonds", "order", "stereo", "lines", "polys"].includes(n.name.text)) out.push(n.getText());
    }
    if (ts.isPropertyAssignment(n) && ["atoms", "bonds", "order", "stereo", "el"].includes(n.name.getText())) out.push(n.getText());
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile("a.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return out;
}

/** The lines of `text` that hold code. */
const codeLines = (text: string): number =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => l.trim() && !l.trim().startsWith("//")).length;

it("defines no chemistry and no drawing", () => {
  expect(files.length).toBeGreaterThan(0);
  expect(files.flatMap((f) => defined(readFileSync(f, "utf8")).map((what) => `${relative(__dirname, f)}: ${what}`))).toEqual([]);
});

it("stays small", () => {
  expect(files.reduce((n, f) => n + codeLines(readFileSync(f, "utf8")), 0)).toBeLessThanOrEqual(MOST_LINES);
});

it("is told from code that does define either", () => {
  expect(defined('const a = `<path d="M0 0" />`; const b = model.atoms.length; const c = Math.cos(1); const d = { el: "x" }; const e = "Cl"; import "#abc";')).toHaveLength(5);
});
