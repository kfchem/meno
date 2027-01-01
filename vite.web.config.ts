import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { build, defineConfig, type Plugin, type PluginOption, type Rolldown } from "vite";
import { BUNDLED, packageFiles } from "./scripts/web/packaged.ts";
import { sharedFirst } from "./vite.shared.ts";
import { addressesWritten, wholeFile, workersFromAnywhere, workersNamed, workersOfThesePages } from "./vite.workers.ts";

/** The parts built apart from those that show: how `element.ts` asks for each, its file, and the folder it is built into. */
const APART = [
  { written: 'import("./copying")', name: "copying", from: "src/web/workspace/copying.ts", folder: "copying" },
];

/** Where what is no script is put: one file for all that ask for it. */
const assetsNamed = (file: { names: string[] }) => (/\.(woff2|ttf)$/.test(file.names[0] ?? "") ? "fonts/[name][extname]" : "editing/[name]-[hash][extname]");

/** What `input` names, built by itself into `folder`, every address in it read from where its files are put. `own`: its first file under its own name, its typefaces those of the first set, its workers modules. */
async function builtInto(folder: string, input: Record<string, string>, plugins: PluginOption[], own = false): Promise<Rolldown.RolldownOutput["output"]> {
  const names = { entryFileNames: `${folder}/[name]${own ? "" : "-[hash]"}.js`, chunkFileNames: `${folder}/[name]-[hash].js`, assetFileNames: own ? assetsNamed : `${folder}/[name]-[hash][extname]` };
  const { output } = (await build({
    configFile: false,
    root: fileURLToPath(new URL(".", import.meta.url)),
    base: "./",
    publicDir: false,
    logLevel: "error",
    plugins: [react(), tailwindcss(), ...plugins],
    worker: { format: own ? "es" : "iife", rolldownOptions: { output: { ...names, entryFileNames: wholeFile(folder), codeSplitting: false } } },
    build: {
      write: false,
      assetsInlineLimit: 0,
      modulePreload: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 100_000,
      rolldownOptions: { input, preserveEntrySignatures: "exports-only", output: names },
    },
  })) as Rolldown.RolldownOutput;
  return output;
}

/**
 * The part that copies what is only looked at, built by itself into a folder of its own and fetched by the element from there: few ever
 * copy, and built with the rest it would have what it shares with the page cut into files of their own, one more to ask for in every page.
 *
 * A plugin added to this build that has something to do in it too brings it by `api.inApart`, told the folder (scripts/licenses/notices.mjs,
 * which notes what each holds).
 */
let addedApart: ((folder: string) => Plugin[])[] = [];
const builtApart: Plugin = {
  name: "meno:built-apart",
  enforce: "pre",
  configResolved(config) {
    addedApart = config.plugins.flatMap((p) => (p.api as { inApart?: (folder: string) => Plugin[] } | undefined)?.inApart ?? []);
  },
  transform: {
    filter: { id: /\/web\/workspace\/element\.ts\?first$/ },
    async handler(code) {
      for (const { written, name, from, folder } of APART) {
        if (!code.includes(written)) this.error(`element.ts no longer asks for a part built apart as ${written}`);
        const output = await builtInto(folder, { [name]: from }, [workersOfThesePages(), ...addedApart.flatMap((added) => added(folder))]);
        for (const file of output) this.emitFile({ type: "asset", fileName: file.fileName, source: file.type === "chunk" ? file.code : file.source });
        // (the element's own file is in `parts/`; the workers are entries of the same build)
        const asked = output.find((file) => file.type === "chunk" && file.isEntry && file.name === name)!;
        code = code.replace(written, `import(/* @vite-ignore */ new URL("../${asked.fileName}", import.meta.url).href)`);
      }
      return { code, map: null };
    },
  },
};

/**
 * The element once more, for a site whose own build takes it in (`import "@kfchem/meno"`; docs/ARCHITECTURE.md, *A structure shown in any
 * page*). Such a build cuts the modules anew, and takes a worker by its address for one file that stands by itself: so here each is whole.
 * The typefaces are those of the files a page asks for by a `<script>`. It holds the same modules as they do, which its notices are read off.
 */
const forBundlers: Plugin = {
  name: "meno:for-bundlers",
  async buildStart() {
    const output = await builtInto(BUNDLED, { "meno-workspace": "src/web/workspace/meno-workspace.ts" }, [workersNamed, addressesWritten], true);
    for (const file of output) if (file.fileName.startsWith(`${BUNDLED}/`)) this.emitFile({ type: "asset", fileName: file.fileName, source: file.type === "chunk" ? file.code : file.source });
  },
};

const from = (paths: readonly string[], folder: string) => paths.map((path) => fileURLToPath(new URL(`src/${folder}/${path}.ts`, import.meta.url)));
/**
 * The parts a picture is shown by (docs/ARCHITECTURE.md, *A structure shown in any page*), each a file: what the element takes itself, what
 * draws, the layout's engine, which its worker takes too, what reads a file, and of what lays out, what the app's page has from the first
 * and what it fetches for a Clean-up.
 */
const { plugin: picturesShared, partOf } = sharedFirst(
  [
    { name: "element", begins: from(["meno-workspace"], "web/workspace") },
    { name: "picture", begins: from(["picture"], "web/workspace") },
    { name: "engine", begins: from(["engine", "many", "around", "foldToward"], "lib/layout"), within: true },
    { name: "reader", begins: from(["reader"], "web/workspace") },
    { name: "layout", begins: from(["layout"], "web/workspace"), there: "layoutShared" },
    { name: "writer", begins: from(["writer"], "web/workspace") },
    { name: "layoutWorker", begins: from(["layoutWorker"], "ui/features/Workspace/chem") },
  ],
  { apart: "reader", both: "picture", page: fileURLToPath(new URL("src/web/workspace/editor.tsx", import.meta.url)) },
);
/** The files that show, by name: those in `parts/`, one before what imports it, which would take it in. The app's page, all that only it asks for, is in `editing/`. */
const SHOWS = ["element", "picture", "engine", "reader", "layoutShared", "layout", "writer", "layoutWorker", "complexesKept"];
const fileOf = ({ name, moduleIds }: { name: string; moduleIds: string[] }) => `${isShown(name, moduleIds) ? "parts" : "editing"}/[name]-[hash].js`;
/** Whether a file is the part it is named as, and no file of the page's the build named after a module called the same: of those `partOf` tells, by what is in it. */
const isShown = (name: string, ids: readonly string[]) => SHOWS.includes(name) && (SHOWS.indexOf(name) < 7 && name !== "element" ? ids.some((id) => partOf(id) === name) : ids.length > 0);

/** The line each built script opens with: `!` keeps it where a site's own build makes the script smaller again. */
const NOTICES_LINE = "/*! Licences: THIRD-PARTY-NOTICES.txt */\n";

const textAt = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/**
 * The licences beside the built files, for whoever serves them (docs/RELEASING.md, *Third-party notices*): Meno's own, the notices of the
 * packages these files hold, and those kept in files of their own that go with them; and in each script, the line that points there. It is
 * written once all is made smaller, in the workers and the parts built apart as in the rest.
 */
const licencesBeside: Plugin = {
  name: "meno:licences-beside",
  enforce: "post",
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (!file.fileName.endsWith(".js")) continue;
      if (file.type === "chunk") file.code = NOTICES_LINE + file.code;
      else file.source = NOTICES_LINE + (typeof file.source === "string" ? file.source : new TextDecoder().decode(file.source));
    }
    const { shows, edits } = JSON.parse(textAt("scripts/licenses/bundledElement.json")) as Record<"shows" | "edits", { beside: string[] }>;
    const beside = [...new Set([...shows.beside, ...edits.beside])].map((name) => [name, `src-tauri/resources/licenses/${name}`]);
    for (const [fileName, path] of [["LICENSE", "LICENSE"], ["THIRD-PARTY-NOTICES.txt", "src/web/THIRD-PARTY-NOTICES.txt"], ...beside]) this.emitFile({ type: "asset", fileName, source: textAt(path) });
  },
};

/** What makes the built folder a package (scripts/web/packaged.ts; docs/RELEASING.md, *The package for web pages*): its package.json, README and declarations. */
const packageBeside: Plugin = {
  name: "meno:package-beside",
  generateBundle() {
    for (const [fileName, source] of packageFiles()) this.emitFile({ type: "asset", fileName, source });
  },
};

/**
 * The elements a page that is not Meno's shows structures by, built apart from the app (docs/ARCHITECTURE.md, *A structure shown in any
 * page*): ES modules with one entry, a chunk for each part fetched when it is needed, the typefaces beside them under their own names,
 * each found from where the module is.
 */
export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [picturesShared, react(), tailwindcss(), workersOfThesePages([...APART.map(({ folder }) => folder), BUNDLED]), builtApart, forBundlers, workersFromAnywhere(BUNDLED), licencesBeside, packageBeside],
  worker: { rolldownOptions: { output: { entryFileNames: wholeFile("editing"), chunkFileNames: "editing/[name]-[hash].js", assetFileNames: "editing/[name]-[hash][extname]" } } },
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: false,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 100_000,
    rolldownOptions: {
      input: { "meno-workspace": "src/web/workspace/meno-workspace.ts" },
      preserveEntrySignatures: "exports-only",
      output: {
        entryFileNames: (chunk) => (chunk.name === "meno-workspace" ? "[name].js" : fileOf(chunk)),
        codeSplitting: {
          groups: [
            ...SHOWS.slice(0, 7).map((name, at) => ({ name, test: (id: string) => partOf(id) === name || (name === "element" && /vite\/(preload-helper|modulepreload)/.test(id)), priority: 8 - at })),
          ],
        },
        chunkFileNames: fileOf,
        assetFileNames: assetsNamed,
      },
    },
  },
});
