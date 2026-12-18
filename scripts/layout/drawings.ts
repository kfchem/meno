/**
 * Every molecule's drawing, as the engine makes it, written down to 1e-6 of
 * a bond - and two such files compared: whether two checkouts draw every
 * molecule the same, and where not, how far an atom moved.
 *
 *   npm run layout-drawings                                   # all three lists -> .layout/drawings.json
 *   npm run layout-drawings -- --list=heldout --only=Menthol  # one list; names as they start
 *   npm run layout-drawings -- --root=<another checkout>      # that checkout's engine
 *   npm run layout-drawings -- --out=<file>                   # written there
 *   npm run layout-drawings -- --against=<a drawings.json>    # and compared with it: exits 1 where any differ
 *   npm run layout-drawings -- --check-near                   # and every label read near its moved atoms read whole too: exits 1 where any differ
 *
 * Each drawing is written with its labels' readings and with every bond
 * that runs through a label as the page draws it (lib/layout/labelsRead
 * `labelsCrossed`), measured by this checkout's page code; every drawing
 * with one is listed, and a change in them is a difference.
 *
 * A molecule is entered as `layout-order` enters it (its SMILES read by
 * fromSmiles, laid out by layout2D); a complex as the bench draws it, its
 * label placed by placedAbbreviation at a bond length of 1. Each drawing
 * lists its atoms in the order given, so two are compared atom by atom.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { drawingDifferences, drawingRecord, drawingsCrossed, placedRecord, saidDifference, type DrawingRecord, type Drawings } from "../../src/lib/layout/testdata/measure";
import { pathToFileURL } from "node:url";
import { arg, commitOf, flag, listsAsked, measuredIn, measuredRoot, ownRoot } from "./checkout";

const root = measuredRoot();
const { engine, smiles, placed } = await measuredIn(root);
const asked = listsAsked();
// (the check run: each label read from the part of the drawing round it - lib/layout/labelsRead `labelsLandingNear` - read from the
// whole drawing as well, and the two compared)
const near = flag("check-near")
  ? ((await import(pathToFileURL(resolve(root, "src/lib/layout/labelsRead.ts")).href)) as { nearChecked: { on: boolean; calls: number; differ: number; first: string[] } }).nearChecked
  : null;
if (near) near.on = true;

const drawings: Drawings = {};
for (const { list, entries } of asked) {
  const drawn: Record<string, DrawingRecord> = {};
  for (const m of entries) {
    try {
      if (m.smiles) {
        const g = smiles.fromSmiles(m.smiles);
        drawn[m.name] = drawingRecord(g, engine.layout2D(g));
      } else {
        const s = placed.placedAbbreviation(m.label!, null, 1);
        drawn[m.name] = s ? placedRecord(s) : { error: "label not read" };
      }
    } catch (e) {
      drawn[m.name] = { error: String(e) };
    }
  }
  drawings[list] = drawn;
}

const out = resolve(arg("out") ?? resolve(ownRoot, ".layout", "drawings.json"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ commit: commitOf(root), root, drawings }, null, 1));
const count = Object.values(drawings).reduce((n, d) => n + Object.keys(d).length, 0);
console.log(`${count} drawings of ${root} -> ${out}`);
const crossed = drawingsCrossed(drawings);
for (const c of crossed) console.log(`bond through a label: ${c.name} (${c.list}) ${c.crossed.join(" ")}`);
console.log(`${crossed.length} of ${count} drawings with a bond through a label`);

if (near) {
  for (const f of near.first) console.log(`read near, not as whole: ${f}`);
  console.log(`labels read near their moved atoms: ${near.calls} calls, ${near.differ} differ from the whole drawing read`);
  if (near.differ) process.exitCode = 1;
}
const against = arg("against");
if (against) {
  const other = JSON.parse(readFileSync(resolve(against), "utf8")) as { commit?: string; drawings: Drawings };
  // (only the lists and molecules drawn here: a run of one list, or of some names, is compared on those)
  const only = arg("only")?.split(",");
  const theirs: Drawings = {};
  for (const { list } of asked) {
    theirs[list] = Object.fromEntries(Object.entries(other.drawings[list] ?? {}).filter(([name]) => !only || only.some((o) => name.startsWith(o))));
  }
  const differ = drawingDifferences(drawings, theirs);
  for (const d of differ) console.log(saidDifference(d));
  console.log(`${differ.length} of ${count} differ from ${against}${other.commit ? ` (${other.commit})` : ""}`);
  process.exit(differ.length || near?.differ ? 1 : 0);
}
