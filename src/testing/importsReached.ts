/** What a file of Meno's runs on, followed through its imports as they are written: for the tests that hold a part of it apart from others. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

export const SRC = resolve(__dirname, "..");
const named = (file: string) => relative(SRC, file).split("\\").join("/");

/** The modules a file runs on, as it writes them: its imports, re-exports and dynamic imports - these not where only what loads `atOnce` is asked for - those of types only left out. */
export function runsOn(text: string, atOnce = false): string[] {
  const out: string[] = [];
  const typesOnly = (names: readonly { isTypeOnly: boolean }[]) => names.length > 0 && names.every((n) => n.isTypeOnly);
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const named = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : [];
      if (!c?.isTypeOnly && !(!c?.name && typesOnly(named))) out.push(n.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      if (!n.isTypeOnly && !(n.exportClause && ts.isNamedExports(n.exportClause) && typesOnly(n.exportClause.elements))) out.push(n.moduleSpecifier.text);
    } else if (!atOnce && ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteralLike(n.arguments[0])) out.push(n.arguments[0].text);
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

/** Each module `file`, by its path under src, reaches that `apart` names, by the way it first does; every module it runs on; and what it names that is not there. `atOnce`: only what loads with it, not what it loads later. */
export function reached(file: string, isApart: (module: string) => boolean, atOnce = false): { apart: string[]; modules: string[]; lost: string[] } {
  const start = join(SRC, file);
  const way = new Map<string, string[]>([[named(start), [named(start)]]]);
  const queue = [start];
  const lost: string[] = [];
  for (let at = queue.shift(); at; at = queue.shift()) {
    if (!/\.tsx?$/.test(at)) continue;
    for (const spec of runsOn(readFileSync(at, "utf8"), atOnce)) {
      const next = spec.startsWith(".") ? fileOf(at, spec) : null;
      if (spec.startsWith(".") && !next) lost.push(`${named(at)}: ${spec}`);
      const module = next ? named(next) : spec;
      if (way.has(module)) continue;
      way.set(module, [...way.get(named(at))!, module]);
      if (next) queue.push(next);
    }
  }
  return { apart: [...way].filter(([m]) => isApart(m)).map(([, w]) => w.join(" > ")), modules: [...way.keys()], lost };
}

/** What only shows a drawing never reaches: the desktop shell, with it every file and dialog; a store; the document; Save and Export. */
export const shellOrStore = (module: string): boolean =>
  /^(@tauri-apps\/|zustand(\/|$))/.test(module) || ["lib/doc/index.ts", "lib/settings/appSettings.ts", "ui/features/Workspace/document.ts", "ui/features/Workspace/fileActions.ts", "ui/features/Workspace/store/index.tsx"].includes(module);
