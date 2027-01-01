// How the modules a picture and the app's page both use are cut in two for a page that is not Meno's (vite.shared.ts): each statement once, what a module keeps kept once.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, normalizePath, type Rolldown } from "vite";
import { expect, it } from "vitest";
import { cutsFrom, firstOf, readModule, restOf, sharedFirst } from "../../vite.shared";
import { measured } from "../../src/testing/timeouts";

/** Modules by their paths, cut from what `begins`: each one's first part, and the rest. */
async function cut(files: Record<string, string>, begins: string) {
  const cuts = await cutsFrom([begins], async (source, by) => posix.join(posix.dirname(by), source), async (id) => files[id] ?? null);
  return Object.fromEntries([...cuts].map(([id, m]) => [id, { first: firstOf(m, cuts), rest: restOf(m) }]));
}

it("takes what is called and all that calls, and leaves the rest, which imports it and gives all the module gives", async () => {
  const { "/b": b } = await cut({ "/a": 'import { used } from "/b"; export const shown = () => used();', "/b": "const deep = 1;\nexport function used() { return deep; }\nexport function never() { return used() + deep + other; }\nconst other = 2;" }, "/a");
  expect(b.first).toBe("const deep = 1;\nfunction used() { return deep; }\nexport { used as used };\nexport { deep as $deep };\nexport { used as $used };");
  expect(b.rest).toContain('import { $deep as deep } from "/b?first";');
  expect(b.rest).toContain("function never() { return used() + deep + other; }\nconst other = 2;");
  expect(b.rest).toContain('export { used } from "/b?first";');
  expect(b.rest).toContain("export { never as never };");
  expect(b.rest).not.toContain("const deep = 1");
});

it("keeps what gives a name a new value with the name, and what is done as a module loads with what is first", async () => {
  const { "/b": b } = await cut({ "/a": 'import { read } from "/b"; export const shown = read;', "/b": "let n = 0;\nexport const read = () => n;\nexport const up = () => { n += 1; };\nexport const by = { all: 1 };\nconst seen = new Map();\nseen.set(1, by);\nexport const idle = () => seen;" }, "/a");
  for (const said of ["let n = 0;", "const up = () => { n += 1; };", "seen.set(1, by);", "const seen = new Map();", "const by = { all: 1 };"]) expect(b.first).toContain(said);
  expect(b.rest).toContain("const idle = () => seen;");
});

it("takes a name for the module's own only where none nearer has it", () => {
  const said = (code: string) => [...readModule(code)!.statements[0].says].filter((n) => /^[a-z]$/.test(n)).sort().join("");
  expect(said("const f = (a, { b, c: d }) => { const e = a + b + d; return e.x + { y: 1 }.y; };")).toBe("f");
  expect(said("const f = () => { if (g) { const x = 1; h(x); } return x; };")).toBe("fghx");
  expect(said("const f = () => { for (const i of l) k(i); try { m(); } catch (e) { n(e); } return i; };")).toBe("fiklmn");
  expect(said("const f = { a, b: c, [d]: 1 };")).toBe("acdf");
});

it("follows a name given on, by its own name, another or all of them, and a module taken whole", async () => {
  const files = { "/a": 'import { p, q } from "/b"; import * as all from "/d"; export const shown = () => p + q + all.r;', "/b": 'export * from "/c"; export { one as p } from "/d"; export const own = 1;', "/c": "export const q = 1; export const unasked = 2;", "/d": "export const one = 1; export const r = 2;" };
  const { "/b": b, "/c": c, "/d": d } = await cut(files, "/a");
  expect(b.first.split("\n").sort()).toEqual(['export { one as p } from "/d?first";', 'export { q as q } from "/c?first";']);
  expect(b.rest).toContain('export * from "/c";');
  expect(c.first).not.toContain("unasked");
  expect(d.first).toContain("const r = 2;");
});

it("every module a picture uses, cut, holds each of its statements once", async () => {
  const src = fileURLToPath(new URL("../../src/", import.meta.url));
  const { existsSync, readFileSync } = await import("node:fs");
  const { transformWithOxc } = await import("vite");
  const at = (source: string, by: string) => [".ts", ".tsx", "/index.ts", ""].map((end) => normalizePath(resolve(dirname(by), source)) + end).find((f) => source.startsWith(".") && /\.tsx?$/.test(f) && existsSync(f)) ?? null;
  const cuts = await cutsFrom([normalizePath(join(src, "web/workspace/picture.ts"))], async (s, by) => at(s, by), async (id) => (/\/src\/.*\.ts$/.test(id) ? (await transformWithOxc(readFileSync(id, "utf8"), id)).code : null));
  expect(cuts.size).toBeGreaterThan(100);
  for (const m of cuts.values()) {
    const texts = (code: string) => readModule(code)!.statements.map((s) => s.text);
    expect([...texts(firstOf(m, cuts)), ...texts(restOf(m))].sort(), m.id).toEqual(m.statements.map((s) => s.text).sort());
  }
}, measured(3_000));

it("a module that would do as it loads what it does in another order that matters stops the build, which names it; one where it does not matter is cut", async () => {
  const of = (code: string) => cut({ "/a": 'import { asked } from "/b"; export const shown = () => asked();', "/b": code }, "/a");
  const lines = (...said: string[]) => ["export const asked = () => all.length + n;", "let n = 1;", "const all = [];", ...said].join("\n");
  // (a name given a new value; what it names changed; by a function called at once; changed first and read after)
  await expect(of(lines("export const was = n;", "n = 2;"))).rejects.toThrow('/b: cut in two, it would work out after what now comes before it, as the module loads: was (by n)');
  await expect(of(lines("export const before = all.length;", "all.push(1);"))).rejects.toThrow("before (by all)");
  await expect(of(lines("export const before = [1].map((k) => k + all.length);", "for (const k of [1]) all[k] = k;"))).rejects.toThrow("before (by all)");
  await expect(of(lines("export const added = all.push(1);", "if (all.length) n = 3;"))).rejects.toThrow("added (by all)");
  await expect(of("export const asked = () => size;\nconst all = [];\nexport const added = all.push(1);\nconst size = all.length;")).rejects.toThrow("added (by all)");
  // (read after it; in a function, as it is called; or nothing of it changed later)
  for (const said of [["all.push(1);", "export const after = all.length;"], ["export const counts = () => all.length;", "all.push(1);"], ["export const by = { all: 1, count: () => n };", "n = 2;"], ["export const before = all.length;", "n = 2;"]]) expect((await of(lines(...said)))["/b"].rest).toContain(said.find((s) => s.startsWith("export"))!.slice(7));
});

it("built, the picture's file has none of what only the page calls, and what a module keeps is one for both", async () => {
  const root = mkdtempSync(join(tmpdir(), "meno-shared-"));
  try {
    mkdirSync(join(root, "src"));
    const files = {
      begin: 'export const picture = () => import("./picture"); export const page = () => import("./page");',
      picture: 'import { up } from "./kept"; export const shown = () => up("FROM_THE_PICTURE");',
      page: 'import { up, told } from "./kept"; import { shown } from "./picture"; export const all = () => { shown(); up("FROM_THE_PAGE"); return told(); };',
      kept: 'let n: string[] = []; export const up = (by: string): number => n.push(by); export const told = () => ["ONLY_TOLD_ON_THE_PAGE", ...n];',
    };
    for (const [name, code] of Object.entries(files)) writeFileSync(join(root, "src", `${name}.ts`), code);
    const { plugin, partOf } = sharedFirst([{ name: "begin", begins: [join(root, "src/begin.ts")] }, { name: "picture", begins: [join(root, "src/picture.ts")] }], { apart: "none", both: "picture", page: join(root, "src/page.ts") });
    const { output } = (await build({
      configFile: false, root, logLevel: "silent", plugins: [plugin],
      build: { modulePreload: false, outDir: "out", rolldownOptions: { input: join(root, "src/begin.ts"), preserveEntrySignatures: "exports-only", output: { entryFileNames: "[name].js", chunkFileNames: "[name].js", codeSplitting: { groups: ["begin", "picture"].map((name, at) => ({ name, test: (id: string) => partOf(id) === name, priority: 2 - at })) } } } },
    })) as Rolldown.RolldownOutput;
    const codeOf = (name: string) => output.flatMap((o) => (o.type === "chunk" && o.fileName === `${name}.js` ? [o.code] : [])).join("");
    expect(codeOf("picture")).toContain("FROM_THE_PICTURE");
    expect(codeOf("picture")).not.toMatch(/ONLY_TOLD_ON_THE_PAGE|rolldown-runtime/);
    expect(codeOf("page")).toContain("ONLY_TOLD_ON_THE_PAGE");
    const begun = (await import(/* @vite-ignore */ pathToFileURL(join(root, "out/begin.js")).href)) as { picture: () => Promise<{ shown: () => number }>; page: () => Promise<{ all: () => string[] }> };
    expect((await begun.picture()).shown()).toBe(1);
    expect((await begun.page()).all()).toEqual(["ONLY_TOLD_ON_THE_PAGE", "FROM_THE_PICTURE", "FROM_THE_PICTURE", "FROM_THE_PAGE"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, measured(3_000));

it("built where the page has a file that holds the bundler's helpers with more, the picture's file takes none but its own", async () => {
  const root = mkdtempSync(join(tmpdir(), "meno-shared-"));
  try {
    mkdirSync(join(root, "src"));
    const files = {
      begin: 'export const picture = () => import("./picture"); export const page = () => import("./page"); export const other = () => import("./other");',
      picture: 'export const shown = () => "FROM_THE_PICTURE";',
      page: 'import { shown } from "./picture"; import { all } from "./both"; export const said = () => [shown(), ...Object.keys(all)];',
      other: 'import { all } from "./both"; export const said = () => Object.keys(all);',
      both: 'import * as all from "./named"; export { all };',
      named: "export const one = 1; export const two = 2;",
    };
    for (const [name, code] of Object.entries(files)) writeFileSync(join(root, "src", `${name}.ts`), code);
    const { plugin, partOf } = sharedFirst([{ name: "begin", begins: [join(root, "src/begin.ts")] }, { name: "picture", begins: [join(root, "src/picture.ts")] }], { apart: "none", both: "picture", page: join(root, "src/page.ts") });
    const { output } = (await build({
      configFile: false, root, logLevel: "silent", plugins: [plugin],
      build: { modulePreload: false, outDir: "out", rolldownOptions: { input: join(root, "src/begin.ts"), preserveEntrySignatures: "exports-only", output: { entryFileNames: "[name].js", chunkFileNames: "[name].js", codeSplitting: { groups: ["begin", "picture"].map((name, at) => ({ name, test: (id: string) => partOf(id) === name, priority: 2 - at })) } } } },
    })) as Rolldown.RolldownOutput;
    const fileOf = (name: string) => output.find((o) => o.type === "chunk" && o.fileName === `${name}.js`) as Rolldown.OutputChunk;
    // (what the two of the page's share, the helpers put in it)
    expect(fileOf("named").moduleIds.map((id) => id.split("/").pop())).toEqual(["runtime.js", "named.ts"]);
    const picture = fileOf("picture");
    expect(picture.code).toContain("FROM_THE_PICTURE");
    expect(picture.code).not.toMatch(/from\s*"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, measured(3_000));
