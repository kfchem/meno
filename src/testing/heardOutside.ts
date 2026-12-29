/**
 * What listens on the window or the document and asks an event for its target, read from the source: for the test that holds a page in an
 * element's own root to asking the right way (src/web/workspace/heardInside.test). An event out of such a root is told to a listener
 * outside it as begun on the element; what was pressed is `heardAt(e)` (lib/page/heardAt).
 *
 * Followed: a listener written in place or named, in the file or in another of Meno's it is imported from, and from it each function the
 * event itself is handed on to. Not followed: an event handed to a method of something (`page.down(e)`), or kept and asked later.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { SRC } from "./importsReached";

type Fn = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration;
const isFn = (n: ts.Node | undefined): n is Fn => !!n && (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n));

const named = (file: string) => relative(SRC, file).split("\\").join("/");
const files = new Map<string, ts.SourceFile>();
const parsed = (path: string, text: string) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const fileAt = (path: string): ts.SourceFile => {
  let file = files.get(path);
  if (!file) files.set(path, (file = parsed(path, readFileSync(path, "utf8"))));
  return file;
};

/** An expression without what only the types need. */
const bare = (n: ts.Expression): ts.Expression => (ts.isAsExpression(n) || ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isSatisfiesExpression(n) ? bare(n.expression) : n);

type Declared = ts.ParameterDeclaration | ts.VariableDeclaration | ts.FunctionDeclaration | ts.BindingElement | ts.ImportSpecifier;

/** What declares `name` where `at` stands: the nearest scope's. */
function declared(at: ts.Node, name: string): Declared | null {
  const inPattern = (p: ts.BindingName, of: Declared): Declared | null => {
    if (ts.isIdentifier(p)) return p.text === name ? of : null;
    for (const el of p.elements) {
      const found = ts.isBindingElement(el) ? inPattern(el.name, el) : null;
      if (found) return found;
    }
    return null;
  };
  const inList = (list: ts.VariableDeclarationList): Declared | null => {
    for (const d of list.declarations) {
      const found = inPattern(d.name, d);
      if (found) return found;
    }
    return null;
  };
  for (let scope: ts.Node | undefined = at.parent; scope; scope = scope.parent) {
    let found: Declared | null = null;
    if (isFn(scope) || ts.isMethodDeclaration(scope)) for (const p of scope.parameters) found ??= inPattern(p.name, p);
    if ((ts.isForOfStatement(scope) || ts.isForStatement(scope)) && scope.initializer && ts.isVariableDeclarationList(scope.initializer)) found ??= inList(scope.initializer);
    if (ts.isBlock(scope) || ts.isSourceFile(scope))
      for (const s of scope.statements) {
        if (ts.isVariableStatement(s)) found ??= inList(s.declarationList);
        else if (ts.isFunctionDeclaration(s) && s.name?.text === name) found ??= s;
        else if (ts.isImportDeclaration(s) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings)) found ??= s.importClause.namedBindings.elements.find((e) => e.name.text === name) ?? null;
      }
    if (found) return found;
  }
  return null;
}

/** The functions an expression names: itself, the one declared by its name here or where it is imported from, or - its name one of a list gone through - each in the list. */
function functions(e: ts.Expression): Fn[] {
  const n = bare(e);
  if (isFn(n)) return [n];
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "useCallback") return functions(n.arguments[0]);
  if (!ts.isIdentifier(n)) return [];
  const d = declared(n, n.text);
  if (!d) return [];
  if (isFn(d)) return [d];
  if (ts.isVariableDeclaration(d) || ts.isBindingElement(d) || ts.isParameter(d)) {
    if (d.initializer) return functions(d.initializer);
    // (`for (const [type, heard] of on)`: any function written or named in `on`)
    let of: ts.Node = d;
    while (of.parent && !ts.isForOfStatement(of) && !isFn(of)) of = of.parent;
    if (!ts.isForOfStatement(of)) return [];
    const list = bare(of.expression);
    const from = ts.isIdentifier(list) ? declared(list, list.text) : null;
    const rows = ts.isArrayLiteralExpression(list) ? list : from && ts.isVariableDeclaration(from) && from.initializer ? bare(from.initializer) : null;
    if (!rows || !ts.isArrayLiteralExpression(rows)) return [];
    return rows.elements.flatMap((row) => (ts.isArrayLiteralExpression(row) ? row.elements.flatMap((x) => functions(x)) : functions(row)));
  }
  if (!ts.isImportSpecifier(d)) return [];
  const from = d.parent.parent.parent.moduleSpecifier as ts.StringLiteral;
  if (!from.text.startsWith(".")) return [];
  const base = resolve(dirname(n.getSourceFile().fileName), from.text);
  const path = [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => existsSync(p) && statSync(p).isFile());
  const name = (d.propertyName ?? d.name).text;
  for (const s of path ? fileAt(path).statements : []) {
    if (ts.isFunctionDeclaration(s) && s.name?.text === name) return [s];
    if (ts.isVariableStatement(s)) for (const v of s.declarationList.declarations) if (ts.isIdentifier(v.name) && v.name.text === name && v.initializer) return functions(v.initializer);
  }
  return [];
}

const ASKS = new Set(["target", "srcElement", "relatedTarget"]);
/** The one way of asking that is told right. */
const RIGHT = "heardAt";

/** Where `fn` asks what it is given as its `nth` for its target, or hands it on to what does. */
function asked(fn: Fn, nth: number, been = new Set<Fn>()): ts.Node[] {
  const p = fn.parameters[nth];
  if (!p || !fn.body || been.has(fn)) return [];
  been.add(fn);
  if (ts.isObjectBindingPattern(p.name)) return p.name.elements.filter((e) => ASKS.has(((e.propertyName ?? e.name) as ts.Identifier).text));
  const names = new Set([p.name.getText()]);
  const isIt = (e: ts.Expression): boolean => {
    const n = bare(e);
    return ts.isIdentifier(n) && names.has(n.text);
  };
  const out: ts.Node[] = [];
  const visit = (n: ts.Node): void => {
    // (`const e = ev as PointerEvent`: the same by another name)
    if (ts.isVariableDeclaration(n) && n.initializer && isIt(n.initializer)) {
      if (ts.isIdentifier(n.name)) names.add(n.name.text);
      else if (ts.isObjectBindingPattern(n.name)) out.push(...n.name.elements.filter((e) => ASKS.has(((e.propertyName ?? e.name) as ts.Identifier).getText())));
    }
    if (ts.isPropertyAccessExpression(n) && ASKS.has(n.name.text) && isIt(n.expression)) out.push(n);
    if (ts.isCallExpression(n) && !(ts.isIdentifier(n.expression) && n.expression.text === RIGHT))
      n.arguments.forEach((a, i) => {
        if (isIt(a)) for (const f of functions(n.expression)) out.push(...asked(f, i, been));
      });
    ts.forEachChild(n, visit);
  };
  visit(fn.body);
  return out;
}

/** Whether a listener is put on what is, or may be, the window or the document: they themselves, or what is given as one. */
function outside(on: ts.Expression): boolean {
  const n = bare(on);
  if (ts.isPropertyAccessExpression(n)) return outside(n.expression) && /^(documentElement|body)$/.test(n.name.text);
  if (!ts.isIdentifier(n)) return false;
  if (n.text === "window" || n.text === "document" || n.text === "win") return true;
  const d = declared(n, n.text);
  if (!d || ts.isFunctionDeclaration(d) || ts.isImportSpecifier(d)) return false;
  const said = `${ts.isParameter(d) || ts.isVariableDeclaration(d) ? (d.type?.getText() ?? "") : ""} ${d.initializer?.getText() ?? ""}`;
  return /\b(window|document|Window|Document|EventTarget)\b/.test(said);
}

/** Each place in `file`, by its path under src, that a listener put on the window or the document asks an event for its target; and the listeners put there that could not be read. `text`: what it holds, where it is not to be read. */
export function askedOutside(file: string, text?: string): { asks: string[]; unread: string[] } {
  const source = text == null ? fileAt(join(SRC, file)) : parsed(join(SRC, file), text);
  const asks = new Set<string>();
  const unread: string[] = [];
  const says = (n: ts.Node) => `${named(n.getSourceFile().fileName)}: ${n.parent.getText().split("\n")[0].trim().slice(0, 100)}`;
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "addEventListener" && n.arguments[1] && outside(n.expression.expression)) {
      const heard = functions(n.arguments[1]);
      if (!heard.length) unread.push(`${file}: ${n.getText().split("\n")[0]}`);
      for (const f of heard) for (const at of asked(f, 0)) asks.add(says(at));
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return { asks: [...asks], unread };
}
