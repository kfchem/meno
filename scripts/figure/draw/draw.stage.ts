/**
 * Draws the figures of a manifest (README.md): the manifest's path is in the
 * environment variable MENO_DRAW_MANIFEST; each figure is written as
 * `<name>.svg` in the manifest's "out" folder, and under its name what each
 * of its arrows between atoms ties.
 *
 *   MENO_DRAW_MANIFEST=figures.json npm run draw-figures
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { it } from "vitest";
import { registerShippedFaces } from "../../fonts/embeddableFaces";
import { manifestIn } from "../manifest";
import { drawFigures, type Manifest } from "./figures";

it("draws the manifest's figures", async () => {
  const path = process.env.MENO_DRAW_MANIFEST;
  if (!path) throw new Error("Set MENO_DRAW_MANIFEST to the manifest's path (see scripts/figure/draw/README.md).");
  const file = resolve(process.cwd(), path);
  const folder = dirname(file);
  registerShippedFaces();
  const manifest = manifestIn(file) as Manifest;
  const figures = await drawFigures(manifest, (p) => readFileSync(resolve(folder, p), "utf8"), (line) => console.warn(line));
  const out = resolve(folder, manifest.out ?? ".");
  mkdirSync(out, { recursive: true });
  for (const [i, f] of figures.entries()) {
    writeFileSync(resolve(out, `${f.name}.svg`), f.svg);
    console.log(`${f.name}.svg -> ${out}`);
    // (what each arrow between atoms ties, as the page's tip says it: item 2 ("1b"): pro-R H on C1 - O3)
    for (const t of f.ties) {
      const id = manifest.figures[i].items[t.item - 1]?.id;
      console.log(`  item ${t.item}${id ? ` (${JSON.stringify(id)})` : ""}: ${t.words}`);
    }
  }
});
