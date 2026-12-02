// How long Clean-up takes on a canvas, as the command runs (cleanUp), not the engine alone: run by
// `npm run layout-timing-command` (scripts/layout/vitest.timing.config.ts), never by the whole test run, whose
// files end in .test.ts. Written as JSON to .layout/cleanup-timing.json, or where LAYOUT_TIMING_OUT says;
// LAYOUT_TIMING_ONLY=Name,Name times just those molecules.
//   - each molecule of the bench (scripts/layout/molecules.json) alone on a canvas of its own: one call untimed,
//     then five timed, each on a fresh canvas, the median kept;
//   - all of them on one canvas, cleaned up in one call;
//   - a polyalanine of sixty residues, written here as its SMILES.
// A structure Clean-up refuses (leaves as drawn) is named in the JSON; its time is still the command's.
// What the engine keeps of its last drawings is forgotten before every call, as `layout-timing` does by default:
// each structure on the canvas was laid out by the engine to put it there.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { forgetLaidOut } from "../../../../lib/layout/engine";
import { listTimes, median, TIMED_CALLS } from "../../../../lib/layout/testdata/measure";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp, CleanUpRefused } from "./cleanUp";

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const out = process.env.LAYOUT_TIMING_OUT ? resolve(process.env.LAYOUT_TIMING_OUT) : resolve(root, ".layout/cleanup-timing.json");
// (LAYOUT_TIMING_ONLY=Name,Name: just those molecules, names as they start, as --only= has them in the scripts)
const only = process.env.LAYOUT_TIMING_ONLY?.split(",");
const molecules = (JSON.parse(readFileSync(resolve(root, "scripts/layout/molecules.json"), "utf8")).molecules as { name: string; smiles: string }[]).filter(
  (m) => m.smiles && (!only || only.some((o) => m.name.startsWith(o))),
);

/** A canvas holding `m`, the way a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 1_000_000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/**
 * The time of one Clean-up of every structure on a canvas holding `m`, in milliseconds, what the engine keeps forgotten
 * first - and what it left as drawn, where it refused some: the command's time all the same, as the chemist waits for it.
 */
async function cleanedUp(m: Model): Promise<{ ms: number; refused?: string }> {
  const store = canvas(m);
  forgetLaidOut();
  const t = performance.now();
  try {
    await cleanUp(store, null, false);
  } catch (e) {
    if (!(e instanceof CleanUpRefused)) throw e;
    return { ms: performance.now() - t, refused: e.message };
  }
  return { ms: performance.now() - t };
}

/** Drawings side by side on one canvas: each one's atoms and bonds numbered on from the last's, each set to the right of it. */
function sideBySide(models: readonly Model[]): Model {
  const atoms: Model["atoms"] = [];
  const bonds: Model["bonds"] = [];
  let id = 1;
  let left = 0;
  for (const m of models) {
    const to = new Map<number, number>();
    const xs = m.atoms.map((a) => a.x);
    const shift = left - Math.min(...xs);
    for (const a of m.atoms) {
      to.set(a.id, id);
      atoms.push({ ...a, id: id++, x: a.x + shift });
    }
    for (const b of m.bonds) bonds.push({ ...b, id: id++, a: to.get(b.a)!, b: to.get(b.b)! });
    left = Math.max(...xs) + shift + 5;
  }
  return { atoms, bonds };
}

/** Alanine's residue, N to C, its centre L as in protein; sixty of them and the acid's OH: 60 x 5 + 1 atoms, none an H. */
const POLYALANINE = `${"N[C@@H](C)C(=O)".repeat(60)}O`;

describe("Clean-up's time on a canvas", () => {
  it("is measured on each molecule alone, on all of them at once, and on a polyalanine", async () => {
    const load = { start: loadavg()[0], end: 0 };
    const alone: Record<string, number> = {};
    const failed: Record<string, string> = {};
    const refused: Record<string, string> = {};
    const drawn: Model[] = [];
    for (const m of molecules) {
      try {
        const model = drawnFromSmiles(m.smiles);
        drawn.push(model);
        // (one untimed, then as many timed as layout-timing takes, each on a fresh canvas)
        await cleanedUp(model);
        const times: number[] = [];
        for (let k = 0; k < TIMED_CALLS; k++) {
          const r = await cleanedUp(model);
          times.push(r.ms);
          if (r.refused) refused[m.name] = r.refused;
        }
        alone[m.name] = median(times);
      } catch (e) {
        failed[m.name] = String(e);
      }
    }
    const together = await cleanedUp(sideBySide(drawn));
    const chain = drawnFromSmiles(POLYALANINE);
    expect(chain.atoms.filter((a) => a.el !== "H").length).toBe(301);
    const polyalanine = await cleanedUp(chain);
    const ms = (r: { ms: number }) => r.ms.toFixed(1);
    load.end = loadavg()[0];
    const each = listTimes(Object.values(alone));
    const result = { load, alone: { ...each, molecules: alone }, failed, refused, together: { molecules: drawn.length, ...together }, polyalanine: { atoms: 301, ...polyalanine } };
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(result, null, 1));
    // (written straight out: the test run shows no console of a test that passed)
    process.stdout.write(
      [
        `each alone (${each.n}): median ${each.median.toFixed(1)} ms, 90th percentile ${each.p90.toFixed(1)} ms; refused, some left as drawn: ${Object.keys(refused).join(", ") || "none"}`,
        `all ${drawn.length} on one canvas, one call: ${ms(together)} ms${together.refused ? " (some left as drawn)" : ""}`,
        `polyalanine, 301 atoms: ${ms(polyalanine)} ms${polyalanine.refused ? " (left as drawn)" : ""}`,
        `load ${load.start.toFixed(2)} -> ${load.end.toFixed(2)}; -> ${out}`,
      ].join("\n") + "\n",
    );
    expect(failed).toEqual({});
  });
});
