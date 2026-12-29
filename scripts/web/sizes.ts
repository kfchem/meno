/**
 * The elements for a page that is not Meno's built (vite.web.config.ts), and the size of each part, and of all that a page fetches by
 * what is in it, gzipped, and how many files each part built apart is, held under their ceilings in src/web/sizes.json
 * (docs/ARCHITECTURE.md, *A structure shown in any page*). Ends with status 0 only where each is under its own and none is there
 * without one. That a page fetches these files, each once, is held in a browser (scripts/browser/element.ts).
 *
 *   npm run web-sizes
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { fetchedFor, filesApart, overCeilings, PAGES, partOf } from "./parts";
import { builtModules } from "./built";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const OUT = join(ROOT, "dist-web");

const built = await builtModules(ROOT, OUT);
const sizeOf = new Map(built.map(({ fileName }) => [fileName, gzipSync(readFileSync(join(OUT, fileName)), { level: 9 }).length]));
const summed = (files: readonly string[]) => files.reduce((sum, f) => sum + sizeOf.get(f)!, 0);
const parts: Record<string, number> = {};
for (const [file, size] of sizeOf) parts[partOf(file)] = (parts[partOf(file)] ?? 0) + size;
const pages = Object.fromEntries(Object.entries(PAGES).map(([page, asked]) => [page, summed(fetchedFor(asked, built))]));

const ceilings = JSON.parse(readFileSync(join(ROOT, "src/web/sizes.json"), "utf8")) as Record<string, Record<string, number>>;
const over: string[] = [];
for (const [kind, sizes, unit] of [["parts", parts, "bytes gzipped"], ["pages", pages, "bytes gzipped"], ["files", filesApart(built), "files"]] as const) {
  for (const [name, size] of Object.entries(sizes)) console.log(`${name}: ${size} ${unit}, ceiling ${ceilings[kind][name] ?? "none"}`);
  over.push(...overCeilings(sizes, ceilings[kind], unit));
}
for (const said of over) console.error(said);
process.exit(over.length ? 1 : 0);
