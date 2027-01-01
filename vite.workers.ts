/**
 * How the workers of the app's page are built where that page is not Meno's (vite.web.config.ts): the large ones as entries of the page's
 * own build, each importing the files the page has, so that a visitor fetches nothing twice; the rest whole, by themselves, as in the app
 * (docs/ARCHITECTURE.md, *A structure edited in any page*). Each is a thread of its own either way. The app reads its files off the disk,
 * where a second copy costs nothing and a worker sooner there is all there is to gain: its build has no part in this.
 */
import type { Plugin, Rolldown } from "vite";

/** How a module writes the address of a worker: the one way there is. A build takes that, left as it is, for a worker to be bundled whole, by itself. */
const WORKER_WRITTEN = /new URL\("(\.[\w./-]*?(\w+)Worker\.ts)", import\.meta\.url\)/g;

/**
 * The workers that import the page's files. A file two of them share holds all that either calls of it, so each takes in more than it did
 * whole and answers its first question later: by 4 to 22 ms, for 385 to 505 kB gzipped that are not fetched for it.
 */
export const SHARING: readonly string[] = ["builtin", "layout", "pattern", "rewrite", "structures"];

/**
 * The workers built whole, for one of five reasons. `little`: what it holds is under 31 kB gzipped, 5 ms of a line of 50 Mbit/s, and a
 * worker is not made later for that. `page`: every page would fetch two to five files more, cut where this worker too imports them, for 39
 * to 93 kB spared to the few that come to need it. `column`: what it shares is the column's, which most pages never fetch. `late`: it
 * imports modules that call for much it never runs, and would answer later by as long as its own file takes to come over that line, or longer. `own`: three
 * fifths of it are tables of numbers that nothing else on a page reads (some 200 of 327 kB, 111 kB gzipped in all), fetched as the first is asked.
 * With one field of its two in it, 99 kB, it would have fetched 54 kB of its own sharing the page's files, and every page that shows a molfile
 * 4 kB more in one file more, whether it minimises or not.
 */
export const WHOLE: Readonly<Record<string, "little" | "page" | "column" | "late" | "own">> = {
  atomMap: "little",
  atomsShared: "late",
  cageTip: "page",
  cip: "late",
  copies: "little",
  deciding: "page",
  decode: "little",
  formulaRead: "page",
  grammar: "column",
  growing: "late",
  hydrogens: "little",
  identity: "page",
  menoFile: "little",
  minimise: "own",
  occlusion: "little",
  pageConformers: "little",
  picture: "late",
  productsMap: "little",
  rounds: "little",
  stereo: "page",
  superpose: "page",
  surface: "little",
};

/**
 * The file a worker built whole is put in, under `folder`. One of SHARING comes out whole too where a worker built whole names it (`cip` and
 * `picture` hold the code that starts the layout's, and never run it): told by its name from the one the page starts, and fetched by nobody.
 */
export const wholeFile =
  (folder: string) =>
  ({ name }: { name: string }) =>
    `${folder}/[name]${SHARING.some((worker) => name === `${worker}Worker`) ? "Whole" : ""}-[hash].js`;

/**
 * The workers of SHARING built as entries of these modules. The build ends where a worker is in neither list, so that a new one is decided
 * on; where one's address is written another way, which this does not see; and where one imports the page itself, which runs in no worker.
 * `apart`: the folders of what is built apart and put beside these files, held to this there.
 */
export const workersOfThesePages = (apart: readonly string[] = []): Plugin => ({
  name: "meno:workers-of-these-pages",
  apply: "build",
  enforce: "pre",
  transform: {
    filter: { id: { include: /\.tsx?(\?first)?$/, exclude: /\/node_modules\// }, code: /Worker\.ts/ },
    handler(code, importer) {
      const written = code.replace(WORKER_WRITTEN, (whole, id: string, name: string) => {
        if (SHARING.includes(name)) return `new URL(import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: "chunk", id, importer, name: `${name}Worker`, preserveSignature: false })})`;
        if (!(name in WHOLE)) this.error(`${name}Worker is not named in vite.workers.ts: put it in SHARING, to import the page's files, or in WHOLE, to be built by itself`);
        return whole;
      });
      return written === code ? null : { code: written, map: null };
    },
  },
  generateBundle(_options, bundle) {
    const files = Object.values(bundle);
    const begun = files.flatMap((file) => (file.type === "chunk" && file.isEntry && file.facadeModuleId ? [file.facadeModuleId] : []));
    for (const file of files) {
      if (file.type === "asset") {
        if (!/\.[cm]?[jt]sx?$/.test(file.fileName) || apart.some((folder) => file.fileName.startsWith(`${folder}/`))) continue;
        const worker = /(\w+?)Worker(?:Whole)?-[\w-]{8}\.js$/.exec(file.fileName)?.[1] ?? "";
        const named = () => files.some((by) => by.type === "chunk" && by.code.includes(file.fileName.split("/").pop()!));
        if (!(worker in WHOLE) && !(SHARING.includes(worker) && !named()))
          this.error(`${file.fileName} was built whole, beside the page's files: a worker's address is written new URL("./someWorker.ts", import.meta.url)`);
      } else if (/Worker\.ts$/.test(file.facadeModuleId ?? "")) {
        const taken = new Set([file.fileName]);
        // (a set gone through gives what is added to it meanwhile)
        for (const name of taken) {
          const next = bundle[name];
          if (next?.type !== "chunk") continue;
          // (not so of the element's own first file, which holds what all its parts take and which its workers read in; `?first`: vite.shared.ts)
          const other = begun.find((id) => id !== file.facadeModuleId && !/\/meno-workspace\.ts$/.test(id) && next.moduleIds.some((held) => held.replace(/\?first$/, "") === id));
          if (other) this.error(`${file.name} imports ${other}, which a page or another worker begins at`);
          for (const imported of next.imports) taken.add(imported);
        }
      }
    }
  },
});

/** Each worker of a build that makes all of them whole is in one of the two lists, so that a new one is decided on there too. */
export const workersNamed: Plugin = {
  name: "meno:workers-named",
  enforce: "pre",
  transform: {
    filter: { id: { include: /\.tsx?$/, exclude: /\/node_modules\// }, code: /Worker\.ts/ },
    handler(code) {
      for (const [, , name] of code.matchAll(WORKER_WRITTEN)) if (!SHARING.includes(name) && !(name in WHOLE)) this.error(`${name}Worker is not named in vite.workers.ts`);
    },
  },
};

const scriptOf = (file: Rolldown.OutputAsset | Rolldown.OutputChunk): string => (file.type === "chunk" ? file.code : typeof file.source === "string" ? file.source : new TextDecoder().decode(file.source));

/** An address as Vite writes it in what it builds: of a file beside the module, and of a worker, which it wraps once more. */
const PLAIN = /new URL\(([`"'])([\w./-]+)\1,\s*import\.meta\.url\)/.source;
const ADDRESS = new RegExp(`new URL\\((?:\`\`\\s*\\+\\s*)?${PLAIN}\\.href(?:,\\s*\`\`\\s*\\+\\s*import\\.meta\\.url)?\\)|${PLAIN.replace("\\1", "\\3")}`, "g");

/** Every address in the one form that the builds of other sites know: `new URL("x.js", import.meta.url)`. */
export const addressesWritten: Plugin = {
  name: "meno:addresses-written",
  enforce: "post",
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (!file.fileName.endsWith(".js")) continue;
      const code = scriptOf(file).replace(ADDRESS, (_, _q, wrapped?: string, _r?: string, plain?: string) => `new URL("${wrapped ?? plain}",import.meta.url)`);
      if (file.type === "chunk") file.code = code;
      else file.source = code;
    }
  },
};

/** `Worker` in a file that starts one: from another site than the page's, a browser starts none, so there it is a line made in the page that imports it (src/lib/work/workerWays.ts). */
const FROM_ANYWHERE =
  "const Worker=globalThis.Worker&&class extends globalThis.Worker{constructor(u,o){const{href,origin}=new URL(u);super(origin===self.origin?u:URL.createObjectURL(new Blob([`import ${JSON.stringify(href)}`],{type:`text/javascript`})),o)}};\n";

/** The workers of these pages started wherever their files stand, another site than the page's too (docs/ARCHITECTURE.md, *A structure shown in any page*). Only the element's build has this, and not in the folder `bundled`, whose files another build takes: one knows a worker by the browser's own `Worker`. */
export const workersFromAnywhere = (bundled: string): Plugin => ({
  name: "meno:workers-from-anywhere",
  enforce: "post",
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (!file.fileName.endsWith(".js") || file.fileName.startsWith(`${bundled}/`)) continue;
      const code = scriptOf(file);
      if (!code.includes("new Worker(new URL(")) continue;
      if (file.type === "chunk") file.code = FROM_ANYWHERE + code;
      else file.source = FROM_ANYWHERE + code;
    }
  },
});
