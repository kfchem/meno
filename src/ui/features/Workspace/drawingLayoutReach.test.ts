// A drawing is laid out and written as a picture with no file, no store and nothing of the desktop shell reached (./drawingLayout;
// docs/ARCHITECTURE.md, *Meno in a browser page*): what only shows a structure takes that file, and all it runs on, and no more.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { measured } from "../../../testing/timeouts";

const SRC = resolve(__dirname, "../../..");
const named = (file: string) => relative(SRC, file).split("\\").join("/");

/** The modules a file runs on, as it writes them: its imports, re-exports and dynamic imports, those of types only left out. */
function runsOn(text: string): string[] {
  const out: string[] = [];
  const typesOnly = (names: readonly { isTypeOnly: boolean }[]) => names.length > 0 && names.every((n) => n.isTypeOnly);
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const named = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : [];
      if (!c?.isTypeOnly && !(!c?.name && typesOnly(named))) out.push(n.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      if (!n.isTypeOnly && !(n.exportClause && ts.isNamedExports(n.exportClause) && typesOnly(n.exportClause.elements))) out.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteralLike(n.arguments[0])) out.push(n.arguments[0].text);
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile("a.tsx", text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX));
  return out;
}

/** The file a relative import names, or null. */
function fileOf(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec.replace(/\?.*$/, ""));
  return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

/** What a picture's layout never reaches: the desktop shell, with it every file and dialog; a store; the document; Save and Export. */
const APART = (module: string) => /^(@tauri-apps\/|zustand(\/|$))/.test(module) || ["lib/doc/index.ts", "lib/settings/appSettings.ts", "ui/features/Workspace/document.ts", "ui/features/Workspace/fileActions.ts", "ui/features/Workspace/store/index.tsx"].includes(module);

/** Each of those `file` reaches, by the way it first does, and every module it runs on. */
function reached(file: string): { apart: string[]; modules: string[]; lost: string[] } {
  const way = new Map<string, string[]>([[named(file), [named(file)]]]);
  const queue = [file];
  const lost: string[] = [];
  for (let at = queue.shift(); at; at = queue.shift()) {
    if (!/\.tsx?$/.test(at)) continue;
    for (const spec of runsOn(readFileSync(at, "utf8"))) {
      const next = spec.startsWith(".") ? fileOf(at, spec) : null;
      if (spec.startsWith(".") && !next) lost.push(`${named(at)}: ${spec}`);
      const module = next ? named(next) : spec;
      if (way.has(module)) continue;
      way.set(module, [...way.get(named(at))!, module]);
      if (next) queue.push(next);
    }
  }
  return { apart: [...way].filter(([m]) => APART(m)).map(([, w]) => w.join(" > ")), modules: [...way.keys()], lost };
}

describe("a drawing laid out and written as a picture", () => {
  it(
    "reaches no file, no store and nothing of the desktop shell",
    () => {
      const { apart, modules, lost } = reached(resolve(__dirname, "drawingLayout.ts"));
      expect(apart).toEqual([]);
      // (what it does run on is followed, every file of it found)
      expect(lost).toEqual([]);
      expect(modules).toEqual(expect.arrayContaining(["lib/layout/engine.ts", "lib/chem/layout2d.ts", "lib/settings/drawnBy.ts"]));
    },
    measured(1_000),
  );

  it("is told from what does reach them, in each way of writing an import, those of types only aside", () => {
    expect(runsOn('import a from "a"; import { type B } from "b"; import type { C } from "c"; import "d"; export { e } from "e"; export type { F } from "f"; export * from "g"; const h = () => import("h"); import i, { type I } from "i";')).toEqual(["a", "d", "e", "g", "h", "i"]);
    const { apart } = reached(resolve(__dirname, "../../../lib/settings/appSettings.ts"));
    // (the store alone: how the settings are kept, and so what else that file reaches, is not this test's to pin)
    expect(apart).toEqual(expect.arrayContaining(["lib/settings/appSettings.ts", "lib/settings/appSettings.ts > zustand"]));
  }, measured(300));
});
