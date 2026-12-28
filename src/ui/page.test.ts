/**
 * What acts for a workspace says on which page (./page): in the files of a page, a store each page has its own of is had by the hook or by
 * `on`, never as the app's window's - which a page beside it would then share unseen.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { measured } from "../testing/timeouts";

const PAGES = ["src/ui/features/Workspace", "src/ui/features/TextEditor"];
/** Said on the app's window still: a PDF read once for whoever holds it, on whichever page. */
const WINDOWS = ["src/ui/features/Workspace/utils/pdfReadingNotice.ts"];
const HOOKS = "useNotices|usePageCorner|useTextMenu|useProtonationMark|useDropSaid";

const files = PAGES.flatMap((dir) =>
  readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf8" })
    .map((f) => `${dir}/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.tsx?$/.test(f) && !/\.(test|fixture)\.tsx?$/.test(f)),
);

/** The calls of `sayOfWorkspace` in `text` that name no page: each by its line. */
function pageless(text: string): number[] {
  const file = ts.createSourceFile("a.tsx", text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const out: number[] = [];
  const look = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "sayOfWorkspace" && n.arguments.length < 3) out.push(file.getLineAndCharacterOfPosition(n.getStart(file)).line + 1);
    ts.forEachChild(n, look);
  };
  look(file);
  return out;
}

describe("a page's own files", () => {
  it("name the page a store is of, or a notice is said on", { timeout: measured(160) }, () => {
    expect(files.length).toBeGreaterThan(300);
    const window = new RegExp(`(?<!typeof )\\b(${HOOKS})\\.(getState|setState|subscribe)\\b`);
    const found = files.flatMap((f) => {
      const text = readFileSync(join(process.cwd(), f), "utf8");
      return [...(window.test(text) ? [f] : []), ...(text.includes("sayOfWorkspace(") ? pageless(text).map((line) => `${f}:${line}`) : [])];
    });
    expect(found).toEqual(WINDOWS);
  });

  it("are told apart so: a call with no page is found, one with a page is not", () => {
    expect(pageless(`sayOfWorkspace({ id: "a" });\nsayOfWorkspace({ id: "a" }, tab);\nsayOfWorkspace({ id: "a" }, tab, store);`)).toEqual([1, 2]);
  });
});
