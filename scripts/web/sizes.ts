/**
 * The elements for a page that is not Meno's built (vite.web.config.ts), and the size of each part as a page fetches it, gzipped, held
 * under its ceiling in src/web/sizes.json (docs/ARCHITECTURE.md, *A structure shown in any page*). Ends with status 0 only where every
 * part is under its own and none is there without one.
 *
 *   npm run web-sizes
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import { overCeilings, partOf } from "./parts";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const OUT = join(ROOT, "dist-web");

await build({ configFile: join(ROOT, "vite.web.config.ts"), root: ROOT, logLevel: "error" });
const sizes: Record<string, number> = {};
for (const file of readdirSync(OUT, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".js")) continue;
  const part = partOf(file);
  sizes[part] = (sizes[part] ?? 0) + gzipSync(readFileSync(join(OUT, file)), { level: 9 }).length;
}
const ceilings = JSON.parse(readFileSync(join(ROOT, "src/web/sizes.json"), "utf8")) as Record<string, number>;
for (const [part, size] of Object.entries(sizes)) console.log(`${part}: ${size} bytes gzipped, ceiling ${ceilings[part] ?? "none"}`);
const over = overCeilings(sizes, ceilings);
for (const said of over) console.error(said);
process.exit(over.length ? 1 : 0);
