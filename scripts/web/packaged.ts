/**
 * What makes the element's built files (vite.web.config.ts) a package, `@kfchem/meno`: its package.json, with the app's own version, and
 * its declarations, taken from the element's source, so that neither says anything of its own (scripts/browser/packaged.test.ts).
 */
import { readFileSync } from "node:fs";
import ts from "typescript";

const textAt = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

export const PACKAGE = "@kfchem/meno";
/** The element's own file, and what declares it. */
export const ENTRY = "meno-workspace.js";
export const TYPES = "meno-workspace.d.ts";
/** The folder of what a site's own build takes the element from: every worker in it is whole (vite.web.config.ts). */
export const BUNDLED = "bundled";

/** The package's package.json. It needs no other package: each that the files hold is built into them. */
export function packageJson(): Record<string, unknown> {
  const { version } = JSON.parse(textAt("package.json")) as { version: string };
  return {
    name: PACKAGE,
    version,
    description: "Chemical structures, molecules in 3D and whole workspaces in any web page, to look at or to edit: one custom element, <meno-workspace>.",
    keywords: ["chemistry", "cheminformatics", "molecule", "chemical-structure", "structure-editor", "smiles", "molfile", "3d", "web-component", "custom-element"],
    homepage: "https://kfchem.github.io/meno/",
    repository: { type: "git", url: "git+https://github.com/kfchem/Meno.git" },
    bugs: "https://github.com/kfchem/Meno/issues",
    license: "Apache-2.0",
    type: "module",
    // (a build takes the first; the file's own name is what a page without one writes; package.json for a build that looks for the folder to copy)
    exports: {
      ".": { types: `./${TYPES}`, default: `./${BUNDLED}/${ENTRY}` },
      [`./${ENTRY}`]: { types: `./${TYPES}`, default: `./${ENTRY}` },
      "./package.json": "./package.json",
    },
    types: `./${TYPES}`,
    // (a server of packages that sends the bare name on to a file)
    unpkg: `./${ENTRY}`,
    // (to import it is to make the element known)
    sideEffects: true,
    files: [ENTRY, TYPES, BUNDLED, "parts", "editing", "copying", "fonts", "*.txt"],
    publishConfig: { access: "public" },
  };
}

/** What each event the element tells carries, by its name. */
export const EVENTS: Readonly<Record<string, { said: string; detail: string }>> = {
  ready: { said: "What was given first is shown. Told once.", detail: "null" },
  change: { said: "The drawing was changed, by the visitor or by the page's script: whether nothing is left, and how many structures there are.", detail: "{ empty: boolean; structures: number }" },
  editchange: { said: "The `edit` attribute was changed.", detail: '{ edit: "off" | "on" }' },
  error: { said: "What was given is not shown, or a part of Meno could not be loaded.", detail: "WorkspaceFault" },
};

const ELEMENT = "src/web/workspace/element.ts";
const KINDS = "src/ui/features/Workspace/chem/drawnText.ts";

/** The declaration of `name` in the source file `path`, as it is written there, its comment with it; exported only where `shown`. */
function written(path: string, name: string, shown = true): string {
  const source = ts.createSourceFile(path, textAt(path), ts.ScriptTarget.Latest, true);
  const found = source.statements.find((s): s is ts.InterfaceDeclaration | ts.TypeAliasDeclaration => (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) && s.name.text === name);
  if (!found) throw new Error(`${path} no longer declares ${name}`);
  const text = found.getFullText().trim();
  return shown ? text : text.replace(/^export /m, "");
}

/** The name the element is known by, as the source has it. */
function elementName(): string {
  const name = /^export const WORKSPACE_ELEMENT = "([a-z-]+)";$/m.exec(textAt(ELEMENT))?.[1];
  if (!name) throw new Error(`${ELEMENT} no longer names the element`);
  return name;
}

/** The package's declarations. */
export function declarations(): string {
  const listens = (way: "addEventListener" | "removeEventListener", options: string) =>
    [
      "<K extends keyof WorkspaceEventMap>(type: K, listener: (this: WorkspaceElement, event: WorkspaceEventMap[K]) => unknown",
      "<K extends keyof HTMLElementEventMap>(type: K, listener: (this: HTMLElement, event: HTMLElementEventMap[K]) => unknown",
      "(type: string, listener: EventListenerOrEventListenerObject",
    ].map((heard) => `  ${way}${heard}, options?: boolean | ${options}): void;`);
  return [
    "/** The name the element is known by. Importing this module makes it known to the page; where there is no page, it does nothing. */",
    `export declare const WORKSPACE_ELEMENT = "${elementName()}";`,
    "",
    "/** The kinds of text a structure is given as. */",
    written(KINDS, "DrawnTextKind", false).replace(/^\/\*\*.*\*\/\n/, ""),
    "",
    written(ELEMENT, "WorkspaceFault"),
    "",
    written(ELEMENT, "WorkspaceElement"),
    "",
    "/** The events the element tells, beside those of every element. Each bubbles. */",
    "export interface WorkspaceEventMap {",
    ...Object.entries(EVENTS).flatMap(([name, { said, detail }]) => [`  /** ${said} */`, `  ${name}: CustomEvent<${detail}>;`]),
    "}",
    "",
    "export interface WorkspaceElement {",
    ...listens("addEventListener", "AddEventListenerOptions"),
    ...listens("removeEventListener", "EventListenerOptions"),
    "}",
    "",
    "declare global {",
    "  interface HTMLElementTagNameMap {",
    `    "${elementName()}": WorkspaceElement;`,
    "  }",
    "}",
    "",
  ].join("\n");
}

/** What the build puts beside its own files, by name. */
export const packageFiles = (): [string, string][] => [
  ["package.json", `${JSON.stringify(packageJson(), null, 2)}\n`],
  ["README.md", textAt("scripts/web/package/README.md")],
  [TYPES, declarations()],
];
