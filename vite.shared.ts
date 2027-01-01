/**
 * How the picture an element shows first and the page that takes its place come to share their files where the page is not Meno's
 * (vite.web.config.ts; docs/ARCHITECTURE.md, *A structure edited in any page*). A bundler puts a module in one file, with all that anyone
 * calls of it: a page that shows a picture would fetch what only the page calls of the modules both use, a third more, and be seen later.
 * So each module the picture's parts use is cut in two here, between its statements: `first`, what they call and all that calls, and the
 * rest, which imports that and gives all the module gives. Each statement is there once, in one of the two, as it was written: nothing is
 * done in another way, and what a module keeps is kept once, for the picture and for the page. A module that would do as it loads what it does
 * in another order that matters is not cut: the build stops and says which (`outOfOrder`). The app is built from the modules as they are.
 */
import { readFileSync } from "node:fs";
import { normalizePath, parseAst, transformWithOxc, type Plugin } from "vite";

type Node = { type: string; start: number; end: number; [field: string]: unknown };
/** A top statement of a module: its text without `export`, what it declares, the names it says, and those it gives a new value; as the module loads, the names it reads, and those of what it may change. */
type Statement = { text: string; declares: string[]; says: Set<string>; sets: Set<string>; acts: boolean; reads: Set<string>; changes: Set<string> };
/** Where a name of a module comes from: another module's `name`, all of it where that is "*". */
type From = { source: string; name: string };
export type Read = { statements: Statement[]; imports: Map<string, From>; exports: Map<string, string | From>; stars: string[]; bare: string[] };

const isNode = (v: unknown): v is Node => !!v && typeof v === "object" && typeof (v as Node).type === "string";

function childrenOf(node: Node): Node[] {
  const named = !node.computed && (node.type === "MemberExpression" ? "property" : /^(Property|MethodDefinition|PropertyDefinition|AccessorProperty)$/.test(node.type) ? "key" : "");
  return Object.entries(node).flatMap(([field, v]) => (field === named ? [] : Array.isArray(v) ? v.filter(isNode) : isNode(v) ? [v] : []));
}

const FUNCTION = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;
const SCOPE = /^(BlockStatement|ForStatement|ForInStatement|ForOfStatement|SwitchStatement|CatchClause|ClassExpression|StaticBlock)$/;

/** The names `node`, where it is a scope of its own, declares in it: those of its blocks not among them, but for a `var`, which is the function's. */
function declaredIn(node: Node): string[] {
  const vars = (n: Node): string[] => childrenOf(n).flatMap((c) => (FUNCTION.test(c.type) ? [] : [...(c.type === "VariableDeclaration" && c.kind === "var" ? (c.declarations as Node[]).flatMap((d) => boundIn(d.id as Node)) : []), ...vars(c)]));
  if (FUNCTION.test(node.type)) return [...(node.type === "FunctionExpression" && node.id ? boundIn(node.id as Node) : []), ...(node.params as Node[]).flatMap(boundIn), ...vars(node)];
  if (node.type === "ClassExpression") return node.id ? boundIn(node.id as Node) : [];
  if (node.type === "CatchClause") return node.param ? boundIn(node.param as Node) : [];
  const said = node.type === "SwitchStatement" ? (node.cases as Node[]).flatMap((c) => c.consequent as Node[]) : /^For/.test(node.type) ? [node.init ?? node.left].filter(isNode) : (node.body as Node[]);
  return said.flatMap((d) => (d.type === "VariableDeclaration" ? (d.declarations as Node[]).flatMap((v) => boundIn(v.id as Node)) : /^(Function|Class)Declaration$/.test(d.type) ? boundIn(d.id as Node) : []));
}

/** `seen` told each node from `node` on, with the names that are declared nearer to it than the module's own. */
function walk(node: Node, seen: (n: Node, nearer: ReadonlySet<string>) => void, nearer: ReadonlySet<string> = new Set()): void {
  if (FUNCTION.test(node.type) || SCOPE.test(node.type)) nearer = new Set([...nearer, ...declaredIn(node)]);
  seen(node, nearer);
  for (const child of childrenOf(node)) walk(child, seen, nearer);
}

/** What a list, a map or a set is asked for that changes it. */
const CHANGES = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin", "set", "add", "delete", "clear"]);

/** The functions in `node` that are not run as it is: all but those called there and then, or given to what is called. */
function notRun(node: Node, by?: Node): Node[] {
  if (FUNCTION.test(node.type) && !/^(Call|New)Expression$/.test(by?.type ?? "")) return [node];
  return childrenOf(node).flatMap((child) => notRun(child, node));
}

/** The name a thing is reached by: `a` of `a.b` and of `a[0].c`; none of what a call gives, which is another thing. */
function rootOf(node: unknown): string | null {
  if (!isNode(node)) return null;
  return node.type === "Identifier" ? (node.name as string) : rootOf(node.type === "MemberExpression" ? node.object : node.type === "ChainExpression" ? node.expression : null);
}

/** The names a pattern binds, or gives a value. */
function boundIn(pattern: Node): string[] {
  if (pattern.type === "Identifier") return [pattern.name as string];
  if (pattern.type === "MemberExpression") return [];
  if (pattern.type === "VariableDeclaration") return (pattern.declarations as Node[]).flatMap((d) => boundIn(d.id as Node));
  if (pattern.type === "AssignmentPattern") return boundIn(pattern.left as Node);
  if (pattern.type === "Property") return boundIn(pattern.value as Node);
  return childrenOf(pattern).flatMap(boundIn);
}

/** The module `code`, of plain script, read statement by statement; null where it is written in a way that is not followed here. */
export function readModule(code: string): Read | null {
  const read: Read = { statements: [], imports: new Map(), exports: new Map(), stars: [], bare: [] };
  const nameOf = (n: Node) => (n.name ?? n.value) as string;
  let from = 0;
  for (const node of (parseAst(code) as unknown as { body: Node[] }).body) {
    const before = code.slice(from, node.start);
    from = node.end;
    const source = (node.source as Node | null)?.value as string | undefined;
    const specifiers = (node.specifiers ?? []) as Node[];
    if (node.type === "ImportDeclaration") {
      if (!specifiers.length) read.bare.push(source!);
      for (const s of specifiers) read.imports.set(nameOf(s.local as Node), { source: source!, name: s.type === "ImportDefaultSpecifier" ? "default" : s.type === "ImportNamespaceSpecifier" ? "*" : nameOf(s.imported as Node) });
      continue;
    }
    if (node.type === "ExportDefaultDeclaration") return null;
    if (node.type === "ExportAllDeclaration") {
      if (node.exported) read.exports.set(nameOf(node.exported as Node), { source: source!, name: "*" });
      else read.stars.push(source!);
      continue;
    }
    const declared = node.type === "ExportNamedDeclaration" ? (node.declaration as Node | null) : node;
    if (!declared) {
      for (const s of specifiers) read.exports.set(nameOf(s.exported as Node), source ? { source, name: nameOf(s.local as Node) } : nameOf(s.local as Node));
      continue;
    }
    const declares = declared.type === "VariableDeclaration" ? (declared.declarations as Node[]).flatMap((d) => boundIn(d.id as Node)) : /^(Function|Class)Declaration$/.test(declared.type) ? [nameOf(declared.id as Node)] : [];
    const says = new Set<string>(), sets = new Set<string>(), reads = new Set<string>(), changes = new Set<string>();
    const later = notRun(declared);
    walk(declared, (n, nearer) => {
      const now = !later.some((f) => f.start <= n.start && n.end <= f.end);
      if (n.type === "Identifier" && !nearer.has(n.name as string)) {
        says.add(n.name as string);
        if (now) reads.add(n.name as string);
      }
      // (what a value is given in, or is changed by a call of its own)
      const at = n.type === "AssignmentExpression" ? n.left : n.type === "UpdateExpression" || (n.type === "UnaryExpression" && n.operator === "delete") ? n.argument : n.type === "CallExpression" && CHANGES.has(((n.callee as Node).property as Node | undefined)?.name as string) ? n.callee : null;
      const root = now ? rootOf(at) : null;
      if (root !== null && !nearer.has(root)) changes.add(root);
      const to = n.type === "AssignmentExpression" ? n.left : n.type === "UpdateExpression" ? n.argument : /^For(In|Of)Statement$/.test(n.type) ? n.left : null;
      if (isNode(to)) for (const name of to.type === "VariableDeclaration" ? [] : boundIn(to)) if (!nearer.has(name)) sets.add(name);
    });
    read.statements.push({ text: before.trim() + (before.trim() ? "\n" : "") + code.slice(declared.start, declared.end), declares, says, sets, acts: !declares.length, reads, changes: declares.length ? changes : reads });
    if (declared !== node) for (const name of declares) read.exports.set(name, name);
  }
  return read;
}

/** The mark of a module's first part, after its path. */
const FIRST = "?first";
const plain = (id: string) => id.replace(/\?.*$/, "");

type Module = Read & { id: string; needed: Set<string>; first: Set<Statement>; to: Map<string, string> };

export type Cuts = Map<string, Module>;

/**
 * What of a module cut would be done in another order that matters: of a statement of the rest and a later one that now goes before it, the
 * names one reads as the module loads and the other may change then. By the names said there alone: what a function called reads or changes
 * is not followed. The names every module has, and those of functions the module declares, are none.
 */
export function outOfOrder(m: Pick<Module, "statements" | "imports" | "first">): string[] {
  const own = new Set([...m.imports.keys(), ...m.statements.flatMap((s) => (s.reads.size ? s.declares : []))]);
  const found = new Set<string>();
  m.statements.forEach((rest, k) => {
    if (m.first.has(rest)) return;
    for (const first of m.statements.slice(k + 1)) {
      if (!m.first.has(first)) continue;
      for (const name of own) if ((rest.reads.has(name) && first.changes.has(name)) || (rest.changes.has(name) && first.reads.has(name))) found.add(`${rest.declares.join(", ")} (by ${name})`);
    }
  });
  return [...found];
}

/** `begins`, each taken whole, and all they call: every module read, and which of its statements they need. */
export async function cutsFrom(begins: readonly string[], resolve: (source: string, importer: string) => Promise<string | null>, load: (id: string) => Promise<string | null>): Promise<Cuts> {
  const cuts: Cuts = new Map();
  const whole = new Set<string>();
  const module = async (id: string): Promise<Module | null> => {
    const had = cuts.get(id);
    if (had || whole.has(id)) return had ?? null;
    const code = await load(id);
    const read = code === null ? null : readModule(code);
    if (!read) return void whole.add(id), null;
    const made: Module = { ...read, id, needed: new Set(), first: new Set(), to: new Map() };
    cuts.set(id, made);
    for (const source of new Set([...made.bare, ...made.stars, ...[...made.imports.values(), ...made.exports.values()].flatMap((f) => (typeof f === "string" ? [] : [f.source]))])) made.to.set(source, (await resolve(source, id)) ?? source);
    for (const s of made.statements) if (s.acts) await take(made, s);
    for (const source of made.bare) await module(made.to.get(source)!);
    return made;
  };
  const follow = async (m: Module, { source, name }: From) => {
    const to = m.to.get(source)!;
    const other = await module(to);
    if (other) await need(other, name);
  };
  const need = async (m: Module, name: string): Promise<boolean> => {
    if (name === "*") {
      for (const each of m.exports.keys()) await need(m, each);
      for (const star of m.stars) await follow(m, { source: star, name: "*" });
      m.needed.add("*");
      return true;
    }
    if (m.needed.has(name)) return true;
    const at = m.exports.get(name);
    if (at === undefined) {
      for (const star of m.stars) {
        const other = await module(m.to.get(star)!);
        if (other && (await need(other, name))) {
          m.exports.set(name, { source: star, name });
          m.needed.add(name);
          return true;
        }
      }
      return false;
    }
    m.needed.add(name);
    if (typeof at === "string") await takeName(m, at);
    else await follow(m, at);
    return true;
  };
  const takeName = async (m: Module, name: string) => {
    const from = m.imports.get(name);
    if (from) return await follow(m, from);
    for (const s of m.statements) if (s.declares.includes(name)) await take(m, s);
  };
  const take = async (m: Module, s: Statement): Promise<void> => {
    if (m.first.has(s)) return;
    m.first.add(s);
    for (const name of s.says) await takeName(m, name);
    // (a name is given a new value only in the module that declares it: what does so goes with it)
    for (const by of m.statements) if (s.declares.some((name) => by.sets.has(name))) await take(m, by);
  };
  for (const id of begins) {
    const m = await module(id);
    if (!m) throw new Error(`${id}, which a part of the picture begins at, is no module that can be cut`);
    await need(m, "*");
  }
  for (const m of cuts.values()) {
    const names = outOfOrder(m);
    if (names.length) throw new Error(`${m.id}: cut in two, it would work out after what now comes before it, as the module loads: ${names.join("; ")}. Say it below what changes it, or in a function`);
  }
  return cuts;
}

const quoted = JSON.stringify;

function importLines(m: Module, taken: readonly Statement[], at: (source: string) => string): string[] {
  const said = new Set(taken.flatMap((s) => [...s.says]));
  return [...m.imports].flatMap(([local, { source, name }]) => (!said.has(local) ? [] : name === "*" ? [`import * as ${local} from ${quoted(at(source))};`] : [`import { ${name} as ${local} } from ${quoted(at(source))};`]));
}

/** Of a module cut, what is needed first; and the rest, which imports that and gives all the module gives. */
export function firstOf(m: Module, cuts: Cuts): string {
  const at = (source: string) => m.to.get(source)! + (cuts.has(m.to.get(source)!) ? FIRST : "");
  const taken = m.statements.filter((s) => m.first.has(s));
  const rest = m.statements.filter((s) => !m.first.has(s));
  const lines = [...m.bare.map((source) => `import ${quoted(at(source))};`), ...importLines(m, taken, at), ...taken.map((s) => s.text)];
  for (const [name, from] of m.exports) {
    if (!m.needed.has(name) && !(typeof from === "string" && taken.some((s) => s.declares.includes(from)))) continue;
    if (typeof from !== "string") lines.push(from.name === "*" ? `export * as ${name} from ${quoted(at(from.source))};` : `export { ${from.name} as ${name} } from ${quoted(at(from.source))};`);
    else if (m.imports.has(from)) {
      const { source, name: theirs } = m.imports.get(from)!;
      lines.push(`export { ${theirs} as ${name} } from ${quoted(at(source))};`);
    } else lines.push(`export { ${from} as ${name} };`);
  }
  const said = new Set(rest.flatMap((s) => [...s.says]));
  for (const name of new Set(taken.flatMap((s) => s.declares))) if (said.has(name)) lines.push(`export { ${name} as $${name} };`);
  if (m.needed.has("*")) for (const star of m.stars) lines.push(`export * from ${quoted(at(star))};`);
  return lines.join("\n");
}

export function restOf(m: Module): string {
  const at = (source: string) => m.to.get(source)!;
  const taken = m.statements.filter((s) => m.first.has(s));
  const rest = m.statements.filter((s) => !m.first.has(s));
  const said = new Set(rest.flatMap((s) => [...s.says]));
  const had = new Set(taken.flatMap((s) => s.declares));
  const lines = [`import ${quoted(m.id + FIRST)};`, ...importLines(m, rest, at)];
  for (const name of had) if (said.has(name)) lines.push(`import { $${name} as ${name} } from ${quoted(m.id + FIRST)};`);
  lines.push(...rest.map((s) => s.text));
  for (const [name, from] of m.exports) {
    if (m.needed.has(name) || (typeof from === "string" && had.has(from))) lines.push(`export { ${name} } from ${quoted(m.id + FIRST)};`);
    else if (typeof from !== "string") lines.push(from.name === "*" ? `export * as ${name} from ${quoted(at(from.source))};` : `export { ${from.name} as ${name} } from ${quoted(at(from.source))};`);
    else if (m.imports.has(from)) lines.push(`export { ${m.imports.get(from)!.name} as ${name} } from ${quoted(at(m.imports.get(from)!.source))};`);
    else lines.push(`export { ${from} as ${name} };`);
  }
  for (const star of m.stars) lines.push(`export * from ${quoted(at(star))};`);
  return lines.join("\n");
}

/** What makes the object `import()` gives of a module that shares its file, as the bundler calls its own; and how a file takes that alone from the file that holds the bundler's helpers, one of their own or another's they were put in. */
const NAMESPACE = "(all, untold) => { const given = {}; for (const name in all) Object.defineProperty(given, name, { get: all[name], enumerable: true }); return untold ? given : Object.defineProperty(given, Symbol.toStringTag, { value: \"Module\" }); }";
const HELPER_TAKEN = /import\s*\{\s*\w+ as (__exportAll[$\w]*)\s*\}\s*from\s*"[^"]+";/;

/** One of the files the picture's parts come in: what it begins at; `within`, what others begin at brings it, and it asks for nothing more; `there`, the file of what in it the page has from the first. */
export type FirstPart = { name: string; begins: readonly string[]; within?: true; there?: string };

/** The modules, of those cut, that the first parts of `ids` import, each with those it imports in turn. */
function reachedFrom(ids: readonly string[], cuts: Cuts): Set<string> {
  const reached = new Set(ids.filter((id) => cuts.has(id)));
  // (a set gone through gives what is added to it meanwhile)
  for (const id of reached) for (const [, source] of firstOf(cuts.get(id)!, cuts).matchAll(/^(?:import|export) .*?"([^"]+)\?first";$/gm)) reached.add(source);
  return reached;
}

/**
 * The parts `parts` name, in the order in which a module more than one takes goes to the first of them - but one that `apart` takes beside
 * another goes to `both`, so that neither fetches the other for it - and the plugin that cuts what they begin at. `page`: where the page begins. `partOf`: the part a
 * module is built into, once the build has begun; null of what is in none, the rest of each module cut among them.
 */
export function sharedFirst(parts: readonly FirstPart[], { apart, both, page }: { apart: string; both: string; page: string }): { plugin: Plugin[]; partOf: (id: string) => string | null } {
  let cuts: Cuts = new Map();
  const partOf = new Map<string, string>();
  const begun = new Set<string>();
  // (a module of a package, and one that is no script of Meno's own, is left as it is)
  const load = async (id: string) => (/\/src\/.*\.ts$/.test(id) && !id.includes("/node_modules/") ? (await transformWithOxc(readFileSync(id, "utf8"), id)).code : null);
  const plugin: Plugin = {
    name: "meno:shared-first",
    apply: "build",
    enforce: "pre",
    async buildStart() {
      const resolve = async (source: string, importer?: string) => (await this.resolve(source, importer, { skipSelf: true }))?.id ?? null;
      const idsOf = async ({ begins }: FirstPart) => Promise.all(begins.map(async (b) => (await resolve(b)) ?? this.error(`${b}, which a part of the picture begins at, is not there`)));
      const all = await Promise.all(parts.map(async (part) => ({ ...part, ids: await idsOf(part) })));
      cuts = await cutsFrom(all.flatMap(({ ids, within }) => (within ? [] : ids)), resolve, load);
      partOf.clear();
      const reached = all.map(({ name, ids, within }) => {
        for (const id of within ? [] : ids) begun.add(id);
        return { name, ids: reachedFrom(ids, cuts) };
      });
      for (const id of cuts.keys()) {
        const by = [...new Set(reached.filter(({ ids }) => ids.has(id)).map(({ name }) => name))];
        if (by.length) partOf.set(id + FIRST, by.includes(apart) && by.length > 1 && parts.findIndex((p) => p.name === by[0]) > parts.findIndex((p) => p.name === both) ? both : by[0]);
      }
    },
    buildEnd() {
      // (as the bundler writes a path, on Windows too)
      const onPage = new Set([normalizePath(page)]);
      for (const id of onPage) for (const next of this.getModuleInfo(id)?.importedIds ?? []) onPage.add(next);
      for (const { name, there } of parts) if (there) for (const [id, part] of partOf) if (part === name && onPage.has(id)) partOf.set(id, there);
    },
    async resolveId(source, importer) {
      if (source.endsWith(FIRST)) return source;
      if (!importer?.endsWith(FIRST)) return null;
      const to = await this.resolve(source, plain(importer), { skipSelf: true });
      // (what the picture's parts ask for later: one of them, not the module with its rest)
      return to && begun.has(to.id) ? to.id + FIRST : to;
    },
    load(id) {
      const m = cuts.get(plain(id));
      return m && (id === m.id || id === m.id + FIRST) ? { code: id === m.id ? restOf(m) : firstOf(m, cuts), moduleType: "js" } : null;
    },
  };
  const own: Plugin = {
    name: "meno:shared-first-by-itself",
    apply: "build",
    // (the bundler keeps its helpers in a file of their own once the page takes one: a picture would wait for that after its part has come. The one these parts call keeps nothing, and is written into each)
    renderChunk(code, chunk, _options, { chunks }) {
      // (by what is in it: the bundler names a file of the page's after a module of it, which may be called as a part is)
      const isPart = (file: { name: string; moduleIds: string[] } | undefined) => !!file?.moduleIds.some((id) => partOf.get(id) === file.name);
      if (!isPart(chunk)) return null;
      const alone = code.replace(HELPER_TAKEN, (_, as: string) => `var ${as} = ${NAMESPACE};`);
      const waited = chunk.imports.find((file) => !isPart(chunks[file]) && alone.includes(file.split("/").pop()!));
      if (waited) this.error(`${chunk.name} takes what ${waited} holds, no part of a picture's, which a picture would wait for`);
      return alone === code ? null : { code: alone, map: null };
    },
  };
  return { plugin: [plugin, own], partOf: (id) => partOf.get(id) ?? null };
}
