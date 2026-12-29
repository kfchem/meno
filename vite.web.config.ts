import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { build, defineConfig, type Plugin, type Rolldown } from "vite";

/** How `chem/layOut.ts` writes the address of its worker: what the app's build takes for a worker to be bundled whole, by itself. */
const WORKER_WRITTEN = 'new URL("./layoutWorker.ts", import.meta.url)';

/**
 * The layout's worker built as one more entry of these modules rather than apart from them, so that it imports the files the page has
 * fetched, and the engine is one file for both.
 */
const workerOfTheseModules: Plugin = {
  name: "meno:worker-of-these-modules",
  enforce: "pre",
  transform: {
    filter: { id: /\/chem\/layOut\.ts$/ },
    handler(code) {
      if (!code.includes(WORKER_WRITTEN)) this.error(`layOut.ts no longer writes its worker's address as ${WORKER_WRITTEN}`);
      const id = fileURLToPath(new URL("src/ui/features/Workspace/chem/layoutWorker.ts", import.meta.url));
      const worker = this.emitFile({ type: "chunk", id, name: "layoutWorker", preserveSignature: false });
      return { code: code.replace(WORKER_WRITTEN, `new URL(import.meta.ROLLUP_FILE_URL_${worker})`), map: null };
    },
  },
};

/** The parts built apart from those that show: how `element.ts` asks for each, its file, and the folder it is built into. */
const APART = [
  { written: 'import("./editor")', input: { editor: "src/web/workspace/editor.tsx" }, folder: "editing" },
  { written: 'import("./copying")', input: { copying: "src/web/workspace/copying.ts" }, folder: "copying" },
];

/**
 * The part that edits, the app's page, and the part that copies what is only looked at, each built by itself into a folder of its own as the
 * app builds its own (its workers whole, beside it), and fetched by the element from there. Built with the parts that show, they would share
 * their modules, and each would carry what only the other calls of them: a page that shows a structure would fetch a quarter more for an
 * editor nobody opened.
 */
const builtApart: Plugin = {
  name: "meno:built-apart",
  enforce: "pre",
  transform: {
    filter: { id: /\/web\/workspace\/element\.ts$/ },
    async handler(code) {
      for (const { written, input, folder } of APART) {
        if (!code.includes(written)) this.error(`element.ts no longer asks for a part built apart as ${written}`);
        const names = { entryFileNames: `${folder}/[name]-[hash].js`, chunkFileNames: `${folder}/[name]-[hash].js`, assetFileNames: `${folder}/[name]-[hash][extname]` };
        const { output } = (await build({
          configFile: false,
          root: fileURLToPath(new URL(".", import.meta.url)),
          base: "./",
          publicDir: false,
          logLevel: "error",
          plugins: [react(), tailwindcss()],
          worker: { rolldownOptions: { output: names } },
          build: {
            write: false,
            assetsInlineLimit: 0,
            modulePreload: false,
            reportCompressedSize: false,
            chunkSizeWarningLimit: 100_000,
            rolldownOptions: { input, preserveEntrySignatures: "exports-only", output: names },
          },
        })) as Rolldown.RolldownOutput;
        for (const file of output) this.emitFile({ type: "asset", fileName: file.fileName, source: file.type === "chunk" ? file.code : file.source });
        // (the element's own file is in `parts/`)
        code = code.replace(written, `import(/* @vite-ignore */ new URL("../${output[0].fileName}", import.meta.url).href)`);
      }
      return { code, map: null };
    },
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
  plugins: [workerOfTheseModules, builtApart],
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
        entryFileNames: (chunk) => (chunk.name === "meno-workspace" ? "[name].js" : "parts/[name]-[hash].js"),
        // (one part for each tier: what the element takes itself, what draws, what lays out - and of that the engine, which the worker takes too)
        codeSplitting: {
          groups: [
            { name: "element", test: /src\/web\/workspace\/meno-workspace\.ts$|vite\/(preload-helper|modulepreload)/, priority: 3 },
            // (with what the reader and the layout both take, so that neither fetches the other for it)
            { name: "picture", test: /src\/web\/workspace\/picture\.ts$|Workspace\/utils\/(renumbered|arrangementInFiles)\.ts$|lib\/chem\/(tableMass|frontEdgeSgroup|quadrupleSgroup)\.ts$/, priority: 2 },
            { name: "engine", test: /src\/lib\/layout\/(engine|many|around|foldToward)\.ts$/, priority: 1 },
          ],
        },
        chunkFileNames: "parts/[name]-[hash].js",
        assetFileNames: (file) => (/\.(woff2|ttf)$/.test(file.names[0] ?? "") ? "fonts/[name][extname]" : "parts/[name]-[hash][extname]"),
      },
    },
  },
});
