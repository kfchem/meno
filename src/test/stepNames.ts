/**
 * Every name an edit of the document is made with in Meno's own source, read
 * from the source itself: the first argument of `doc.edit(...)`,
 * `doc.actAs(...)` and `asOneStep(...)`, and the names the store's calls take
 * for theirs (`TAKES`). For the test that each is said rightly in the Edit
 * menu (store/menuSays.test.ts) - an edit given a new name is found here.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

/** The store's calls, and its edits' own helpers, that take a step's name, and which argument it is. */
const TAKES: Readonly<Record<string, number>> = { asOneStep: 0, updateCaptions: 1, wordsEach: 1, changeMolecule3d: 0, placeSolid: 1, addSolid: 2, pasteModel: 1, editBonds: 1 };

export type NamedStep = { /** The name, a template's holes as "...". */ name: string; at: string };
export type StepNames = {
  named: NamedStep[];
  /** Names worked out where the edit is made: what is written there, and where. */
  workedOut: { text: string; at: string }[];
  /** Drawings put down with no name given (`pasteModel`), which are said as pasted: where. */
  unnamed: string[];
};

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) && !/\.(test|stage)\./.test(f.name) ? [join(dir, f.name)] : []));

/** What a constant of the same file near `from` was given: a name kept in a variable first. */
function given(name: ts.Identifier): ts.Expression | undefined {
  for (let n: ts.Node = name; n; n = n.parent) {
    if (!ts.isBlock(n) && !ts.isSourceFile(n)) continue;
    for (const s of n.statements) {
      if (!ts.isVariableStatement(s)) continue;
      for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name.text) return d.initializer;
    }
  }
  return undefined;
}

/** What is written as a name: the words themselves, each way of a choice; none for what is worked out. */
function written(e: ts.Expression): (string | null)[] {
  if (ts.isStringLiteralLike(e)) return [e.text];
  if (ts.isTemplateExpression(e)) return [e.head.text + e.templateSpans.map((s) => `...${s.literal.text}`).join("")];
  if (ts.isParenthesizedExpression(e)) return written(e.expression);
  if (ts.isConditionalExpression(e)) return [...written(e.whenTrue), ...written(e.whenFalse)];
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) return [...written(e.left), ...written(e.right)];
  if (ts.isElementAccessExpression(e) && ts.isArrayLiteralExpression(e.expression)) return e.expression.elements.flatMap(written).filter((w) => w !== "");
  const kept = ts.isIdentifier(e) ? given(e) : undefined;
  return kept ? written(kept) : [null];
}

/** Every step's name under `root` (the repository's src). */
export function stepNames(root: string): StepNames {
  const out: StepNames = { named: [], workedOut: [], unnamed: [] };
  for (const path of files(root)) {
    const text = readFileSync(path, "utf8");
    if (!/_STEP\b|\.edit\(|\bactAs\(|asOneStep\(|updateCaptions\(|wordsEach\(|changeMolecule3d\(|placeSolid\(|addSolid\(|pasteModel\(/.test(text)) continue;
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const at = (n: ts.Node) => `${path.slice(root.length + 1).split("\\").join("/")}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const visit = (n: ts.Node): void => {
      ts.forEachChild(n, visit);
      // (a name kept for several places: GROUP_STEP)
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && /_STEP$/.test(n.name.text) && n.initializer && ts.isStringLiteralLike(n.initializer)) out.named.push({ name: n.initializer.text, at: at(n) });
      if (!ts.isCallExpression(n)) return;
      const f = n.expression;
      const called = ts.isPropertyAccessExpression(f) ? f.name.text : ts.isIdentifier(f) ? f.text : "";
      // (a document's own edits - not those of a text being typed, whose words are its own: `this.edit`, `this.ed.edit`)
      // (and an edit told that it brings structures into view, `edit`, a name for the document's own: store/slices/stepRuns, workflowSlice)
      const handedOn = called === "edit" && n.arguments.length === 1 && ts.isSpreadElement(n.arguments[0]);
      const own = !handedOn && (called === "edit" || called === "actAs") && (ts.isIdentifier(f) || !/^(this|super)\b/.test((f as ts.PropertyAccessExpression).expression.getText()));
      const k = own ? 0 : Object.prototype.hasOwnProperty.call(TAKES, called) ? TAKES[called] : -1;
      const arg = k < 0 ? undefined : n.arguments[k];
      if (called === "pasteModel" && (!arg || arg.getText() === "undefined")) out.unnamed.push(at(n).replace(/:\d+$/, ""));
      if (!arg) return;
      for (const name of written(arg)) {
        if (name != null) out.named.push({ name, at: at(n) });
        else if (own) out.workedOut.push({ text: arg.getText(), at: at(n) });
      }
    };
    visit(source);
  }
  return out;
}
