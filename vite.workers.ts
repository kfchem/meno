/**
 * How the workers of the app's page are built, wherever that page is: each as one more entry of the page's own build, so that it imports
 * the files the page has and nothing is there, or fetched, twice (docs/ARCHITECTURE.md, *A structure edited in any page*). One rule, for
 * whichever build takes it: `workersOfThesePages` among its plugins, `filesOfThePage` as its `codeSplitting.groups`.
 */
import type { Plugin } from "vite";

/** How a module writes the address of a worker: the one way there is. A build without this rule takes that for a worker to be bundled whole, by itself. */
const WORKER_WRITTEN = /new URL\("(\.[\w./-]*Worker\.ts)", import\.meta\.url\)/g;

/**
 * The files the workers import, the page's own, each by the workers it is for: all that these import and no file before it holds. So no file
 * imports a later one, and a worker, those of least being first, loads little it has no use for. A new worker is named here.
 */
const WORKERS_FILES: readonly (readonly [file: string, workers: readonly string[]])[] = [
  ["small", ["decode", "menoFile", "occlusion"]],
  ["atoms", ["atomMap", "cageTip", "copies", "deciding", "hydrogens", "identity", "pageConformers", "productsMap", "rounds", "superpose"]],
  ["structure", ["atomsShared", "formulaRead"]],
  ["layout", ["builtin", "layout"]],
  ["written", ["cip", "grammar", "rewrite"]],
  ["conformers", ["growing"]],
  // (what draws in 3D, which this imports and does not run, is in the file before)
  ["surface", ["surface"]],
  ["read", ["picture", "structures"]],
];
/** The rest of the page, after them all: what no worker may import, as it runs only in a page. */
const PAGE_FILE = "page";
/** What the page fetches later and is small, in one file. */
const LATER = { name: "later", test: /\/(conversation\/(look|written)|calc\/menoAlone)\.ts$/, priority: 0 };

type Graph = { getModuleInfo(id: string): { importers: readonly string[] } | null };
type Taken = (id: string, graph: Graph) => boolean;

/** What the modules that end as one of `begins` import themselves; the build puts all that needs in the same file. */
const importedBy = (begins: readonly string[]): Taken => (id, graph) => !!graph.getModuleInfo(id)?.importers.some((by) => begins.some((end) => by.endsWith(end)));

const workersOf = (workers: readonly string[]) => workers.map((w) => `/${w}Worker.ts`);

/** The files the page's modules are put in, few, each being asked for by itself: `page`, how the module the page begins at ends. */
export function filesOfThePage(page: string) {
  const files: { file: string; taken: Taken }[] = [...WORKERS_FILES.map(([file, workers]) => ({ file, taken: importedBy(workersOf(workers)) })), { file: PAGE_FILE, taken: importedBy([page]) }];
  return [...files.map(({ file, taken }, k) => ({ name: (id: string, graph: Graph) => (taken(id, graph) ? file : null), priority: files.length - k })), LATER];
}

/**
 * Every worker built as one more entry of these modules rather than apart from them. The build ends where one could not be: a worker's
 * address written another way, for which a script is built whole beside these files (`apart`: the folders of what is built apart, held to
 * this there); and a worker that imports the page itself.
 */
export const workersOfThesePages = (apart: readonly string[] = []): Plugin => ({
  name: "meno:workers-of-these-pages",
  apply: "build",
  enforce: "pre",
  transform: {
    filter: { id: { include: /\.tsx?$/, exclude: /\/node_modules\// }, code: /Worker\.ts/ },
    handler(code, importer) {
      return { code: code.replace(WORKER_WRITTEN, (_, id: string) => `new URL(import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: "chunk", id, importer, preserveSignature: false })})`), map: null };
    },
  },
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type === "asset") {
        if (/\.[cm]?[jt]sx?$/.test(file.fileName) && !apart.some((folder) => file.fileName.startsWith(`${folder}/`)))
          this.error(`${file.fileName} was built whole, beside the page's files: a worker's address is written new URL("./someWorker.ts", import.meta.url)`);
      } else if (/Worker\.ts$/.test(file.facadeModuleId ?? "")) {
        const files = new Set([file.fileName]);
        // (a set gone through gives what is added to it meanwhile)
        for (const name of files) {
          const next = bundle[name];
          if (next?.type !== "chunk") continue;
          if (next.name === PAGE_FILE) this.error(`${file.name} imports the page itself: name it in WORKERS_FILES (vite.workers.ts), with the workers that import what it does`);
          for (const imported of next.imports) files.add(imported);
        }
      }
    }
  },
});
