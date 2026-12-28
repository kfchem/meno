import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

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

/**
 * The elements a page that is not Meno's shows structures by, built apart from the app (docs/ARCHITECTURE.md, *A structure shown in any
 * page*): ES modules with one entry, a chunk for each part fetched when it is needed, the typefaces beside them under their own names,
 * each found from where the module is.
 */
export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [workerOfTheseModules],
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: false,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 100_000,
    rolldownOptions: {
      input: { "meno-structure": "src/web/structure/meno-structure.ts" },
      preserveEntrySignatures: "exports-only",
      output: {
        entryFileNames: (chunk) => (chunk.name === "meno-structure" ? "[name].js" : "parts/[name]-[hash].js"),
        // (one part for each tier: what the element takes itself, what draws, what lays out - and of that the engine, which the worker takes too)
        codeSplitting: {
          groups: [
            { name: "element", test: /src\/web\/structure\/meno-structure\.ts$|vite\/(preload-helper|modulepreload)/, priority: 3 },
            // (with what the reader and the layout both take, so that neither fetches the other for it)
            { name: "picture", test: /src\/web\/structure\/picture\.ts$|Workspace\/utils\/(renumbered|arrangementInFiles)\.ts$|lib\/chem\/(tableMass|frontEdgeSgroup|quadrupleSgroup)\.ts$/, priority: 2 },
            { name: "engine", test: /src\/lib\/layout\/(engine|many|around|foldToward)\.ts$/, priority: 1 },
          ],
        },
        chunkFileNames: "parts/[name]-[hash].js",
        assetFileNames: (file) => (/\.(woff2|ttf)$/.test(file.names[0] ?? "") ? "fonts/[name][extname]" : "parts/[name]-[hash][extname]"),
      },
    },
  },
});
