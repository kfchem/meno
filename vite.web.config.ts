import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { build, defineConfig, type Plugin, type Rolldown } from "vite";
import { filesOfThePage, workersOfThesePages } from "./vite.workers.ts";

/** The parts built apart from those that show: how `element.ts` asks for each, its file, and the folder it is built into. */
const APART = [
  { written: 'import("./editor")', name: "editor", from: "src/web/workspace/editor.tsx", folder: "editing", groups: filesOfThePage("/web/workspace/editor.tsx") },
  { written: 'import("./copying")', name: "copying", from: "src/web/workspace/copying.ts", folder: "copying", groups: [] },
];

/**
 * The part that edits, the app's page, and the part that copies what is only looked at, each built by itself into a folder of its own, its
 * workers with it, and fetched by the element from there. Built with the parts that show, they would share their modules, and each would
 * carry what only the other calls of them: a page that shows a structure would fetch a quarter more for an editor nobody opened.
 *
 * A plugin added to this build that has something to do in those too brings it by `api.inApart`, told the folder (scripts/licenses/notices.mjs,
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
    filter: { id: /\/web\/workspace\/element\.ts$/ },
    async handler(code) {
      for (const { written, name, from, folder, groups } of APART) {
        if (!code.includes(written)) this.error(`element.ts no longer asks for a part built apart as ${written}`);
        const names = { entryFileNames: `${folder}/[name]-[hash].js`, chunkFileNames: `${folder}/[name]-[hash].js`, assetFileNames: `${folder}/[name]-[hash][extname]` };
        const { output } = (await build({
          configFile: false,
          root: fileURLToPath(new URL(".", import.meta.url)),
          base: "./",
          publicDir: false,
          logLevel: "error",
          plugins: [react(), tailwindcss(), workersOfThesePages(), ...addedApart.flatMap((added) => added(folder))],
          build: {
            write: false,
            assetsInlineLimit: 0,
            modulePreload: false,
            reportCompressedSize: false,
            chunkSizeWarningLimit: 100_000,
            rolldownOptions: { input: { [name]: from }, preserveEntrySignatures: "exports-only", output: { ...names, codeSplitting: groups.length ? { groups } : true } },
          },
        })) as Rolldown.RolldownOutput;
        for (const file of output) this.emitFile({ type: "asset", fileName: file.fileName, source: file.type === "chunk" ? file.code : file.source });
        // (the element's own file is in `parts/`; the workers are entries of the same build)
        const asked = output.find((file) => file.type === "chunk" && file.isEntry && file.name === name)!;
        code = code.replace(written, `import(/* @vite-ignore */ new URL("../${asked.fileName}", import.meta.url).href)`);
      }
      return { code, map: null };
    },
  },
};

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

/**
 * The elements a page that is not Meno's shows structures by, built apart from the app (docs/ARCHITECTURE.md, *A structure shown in any
 * page*): ES modules with one entry, a chunk for each part fetched when it is needed, the typefaces beside them under their own names,
 * each found from where the module is.
 */
export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [workersOfThesePages(APART.map(({ folder }) => folder)), builtApart, licencesBeside],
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
