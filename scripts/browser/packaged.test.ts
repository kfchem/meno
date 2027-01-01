/**
 * The element's built files as the package `@kfchem/meno` (scripts/web/packaged.ts; docs/RELEASING.md, *The package for web pages*): its
 * number is the app's, each file it names is one the build makes, no file asks for another package, and its declarations and its README say
 * what the element's source says. That the README's examples run is seen in a browser (scripts/browser/package.ts).
 */
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import ts from "typescript";
import { build, parseAst, type Rolldown } from "vite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { BUNDLED, declarations, ENTRY, EVENTS, packageJson, TYPES } from "../web/packaged";
import { measured } from "../../src/testing/timeouts";

const ROOT = join(__dirname, "../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const SOURCE = read("src/web/workspace/element.ts");
const README = read("scripts/web/package/README.md");

/** The letters of an `import` or an `export … from` of what is no file beside the one that asks. */
const ASKS_ELSEWHERE = /\b(?:import|from)\s*(["'`])(?!\.\.?\/)/;

describe("the package's files", () => {
  let files: Map<string, string>;
  beforeAll(async () => {
    // (as `npm run build-web` builds them: under the tests' own word React's parts would be those for development, which name source files)
    vi.stubEnv("NODE_ENV", "production");
    const { output } = (await build({ configFile: join(ROOT, "vite.web.config.ts"), root: ROOT, logLevel: "error", build: { write: false } })) as Rolldown.RolldownOutput;
    files = new Map(output.map((f) => [f.fileName, f.type === "chunk" ? f.code : typeof f.source === "string" ? f.source : new TextDecoder().decode(f.source)]));
    vi.unstubAllEnvs();
  }, measured(3_500));
  const made = () => JSON.parse(files.get("package.json")!) as Record<string, unknown> & { exports: Record<string, string | Record<string, string>>; files: string[] };

  it("say the app's own version and the repository's licence, and nothing of the app's own package", () => {
    expect(made().version).toBe((JSON.parse(read("package.json")) as { version: string }).version);
    expect(made().license).toBe("Apache-2.0");
    expect(files.get("LICENSE")).toMatch(/^\s*Apache License\n\s*Version 2\.0/);
    for (const of of ["private", "scripts", "dependencies", "devDependencies"]) expect(made()).not.toHaveProperty(of);
  });

  it("are there under each name the package gives", () => {
    const { exports, types, unpkg } = made();
    const named = [...Object.values(exports).flatMap((to) => (typeof to === "string" ? [to] : Object.values(to))), types as string, unpkg as string];
    expect(named).toContain(`./${ENTRY}`);
    for (const name of named) expect([...files.keys()], name).toContain(posix.normalize(name));
  });

  it("are all in what is packed, and each name there is of some", () => {
    const packed = (name: string) => made().files.some((f) => f === name || name.startsWith(`${f}/`) || (f === "*.txt" && /^[^/]+\.txt$/.test(name)));
    // (npm packs these three whatever `files` says)
    for (const name of files.keys()) expect(packed(name) || ["package.json", "README.md", "LICENSE"].includes(name), name).toBe(true);
    for (const f of made().files) expect([...files.keys()].some((name) => name === f || name.startsWith(`${f}/`) || (f === "*.txt" && name.endsWith(".txt"))), f).toBe(true);
    expect([...files.keys()].filter((name) => /\.map$|test/i.test(name))).toEqual([]);
  });

  it("start each worker from wherever they stand, another site than the page's too", () => {
    const starting = [...files].filter(([name, text]) => name.endsWith(".js") && !name.startsWith(`${BUNDLED}/`) && text.includes("new Worker(new URL("));
    expect(starting.length).toBeGreaterThan(0);
    for (const [name, text] of starting) expect(text.split("\n")[1], name).toMatch(/^const Worker=globalThis\.Worker&&class extends /);
  });

  it("are, for a site's own build, a set in which each worker is whole and each address one such a build follows", () => {
    expect(made().exports["."]).toMatchObject({ default: `./${BUNDLED}/${ENTRY}` });
    const set = [...files].filter(([name]) => name.startsWith(`${BUNDLED}/`));
    const workers = set.filter(([name]) => /Worker(Whole)?-[\w-]{8}\.js$/.test(name));
    expect(workers.length).toBeGreaterThan(20);
    for (const [name, text] of workers) expect(/\bimport\(["'`]\.\.?\//.test(text) || parseAst(text).body.some((said) => "source" in said && !!said.source), name).toBe(false);
    for (const [name, text] of set) {
      expect(name.endsWith(".js") && !text.includes("self.location"), name).toBe(true);
      const followed = [...text.matchAll(/new URL\("([^"]+)",import\.meta\.url\)/g)].map(([, path]) => posix.join(BUNDLED, path));
      for (const file of followed) expect([...files.keys()], `${name} asks for ${file}`).toContain(file);
      // (none is written another way)
      expect(text.match(/new URL\((?:new |["'`])[^)]{0,80}import\.meta\.url/g)?.length ?? 0, name).toBe(followed.length);
    }
  }, measured(1_500));

  it("ask for no other package, and hold no path of the machine they were built on", () => {
    for (const [name, text] of files) {
      expect(text.includes(ROOT), name).toBe(false);
      // (read as a program only where its letters could ask for one: all of them read so take half a minute)
      if (!name.endsWith(".js") || !ASKS_ELSEWHERE.test(text)) continue;
      for (const said of parseAst(text).body) if ("source" in said && said.source) expect(said.source.value, name).toMatch(/^\.\.?\//);
    }
  }, measured(1_500));
});

describe("the package's declarations", () => {
  const text = declarations();

  /** What the compiler says of `using`, a page's own code, strictly read beside the declarations. */
  function faults(using: string): string[] {
    const given: Record<string, string> = { [`/${TYPES}`]: text, "/using.ts": `import { WORKSPACE_ELEMENT, type WorkspaceFault } from "./meno-workspace";\nvoid WORKSPACE_ELEMENT;\n${using}` };
    const options: ts.CompilerOptions = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: [] };
    const host = ts.createCompilerHost(options);
    const { getSourceFile, fileExists, readFile } = host;
    host.getSourceFile = (name, ...more) => (name in given ? ts.createSourceFile(name, given[name], ts.ScriptTarget.ES2022, true) : getSourceFile(name, ...more));
    host.fileExists = (name) => name in given || fileExists(name);
    host.readFile = (name) => given[name] ?? readFile(name);
    return ts.getPreEmitDiagnostics(ts.createProgram(Object.keys(given), options, host)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
  }
  const EL = 'const el = document.querySelector("meno-workspace")!;\n';

  it("let a page's code use the element, strictly read", { timeout: measured(1_500) }, () => {
    expect(
      faults(`${EL}el.value = "CCO"; el.edit = "on"; el.smiles = null;
const svg: Promise<string | null> = el.get("svg"); void svg; void el.ready.then(() => el.cleanUp()); el.undo();
el.addEventListener("change", (e) => { const n: number = e.detail.structures; void n; });
el.addEventListener("error", (e) => { const f: WorkspaceFault = e.detail; void f.said; });
el.addEventListener("pointerdown", (e) => void e.pointerId); el.addEventListener("other", () => {});`),
    ).toEqual([]);
  });

  it("refuse what the element has not", { timeout: measured(1_500) }, () => {
    expect(faults(`${EL}void el.get("png");`)).toHaveLength(1);
    expect(faults(`${EL}el.edit = "yes";`)).toHaveLength(1);
    expect(faults(`${EL}el.molfile = "";`)).toHaveLength(1);
  });

  it("have every event the source tells, each with what it carries", () => {
    const told: Record<string, string[] | string> = {};
    const visit = (n: ts.Node): void => {
      if (ts.isNewExpression(n) && n.expression.getText() === "CustomEvent") {
        const [name, init] = n.arguments!;
        const detail = (init as ts.ObjectLiteralExpression).properties.find((p): p is ts.PropertyAssignment => p.name?.getText() === "detail")?.initializer;
        told[(name as ts.StringLiteral).text] = n.typeArguments?.[0].getText() ?? (detail && ts.isObjectLiteralExpression(detail) ? detail.properties.map((p) => p.name!.getText()) : "null");
      }
      ts.forEachChild(n, visit);
    };
    visit(ts.createSourceFile("element.ts", SOURCE, ts.ScriptTarget.Latest, true));
    const declared = Object.entries(EVENTS).map(([name, { detail }]) => [name, detail.startsWith("{") ? [...detail.matchAll(/(\w+):/g)].map((m) => m[1]) : detail]);
    expect(told).toEqual(Object.fromEntries(declared));
  });

  it("have every name the module gives out", () => {
    const given = /^export \{ (.+) \} from/m.exec(read("src/web/workspace/meno-workspace.ts"))![1].split(", ").map((n) => n.replace(/^type /, ""));
    for (const name of given) expect(text).toMatch(new RegExp(`^export (declare const|interface|type) ${name}\\b`, "m"));
  });
});

describe("the package's README", () => {
  it("writes attributes the element reads, and asks for its own file", () => {
    const attributes = new Set([...SOURCE.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]));
    const tags = [...README.matchAll(/<meno-workspace ([^>]*)>/g)];
    expect(tags.length).toBeGreaterThan(1);
    for (const [, tag] of tags) for (const [, name] of tag.matchAll(/([a-z-]+)="/g)) expect(["id", "style"].includes(name) || attributes.has(name), name).toBe(true);
    expect(README).toContain(`src="meno/${ENTRY}"`);
    expect(README).toContain(`node_modules/${packageJson().name as string}`);
  });

  it("says the sizes a page is held to (sizes.json), in megabytes", () => {
    const { pages } = JSON.parse(read("src/web/sizes.json")) as { pages: Record<string, number> };
    const inMB = (page: string) => `${(pages[page] / 1e6).toFixed(1)} MB`;
    expect(README).toContain(`as a picture: ${inMB("a SMILES")};`);
    expect(README).toContain(`look closer or edit: ${inMB("a drawing edited")} in all;`);
  });
});
