/**
 * What a change to the engine did to the sheet: Meno's scores in two runs
 * of the benchmark, molecule by molecule, and the measures that moved.
 * Keep a copy of .layout/scores.json from before the change, then:
 *
 *   npm run layout-compare -- before.json                 # against .layout/scores.json
 *   npm run layout-compare -- before.json after.json
 *
 * And the two angles read but not scored - the largest bend at a trigonal
 * atom, the largest miss of a ring's bisector (metrics.ts): a molecule on
 * which either is larger after than before, by more than half a degree, is
 * listed, and the run exits 1. So is one with more faults after than before:
 * atoms on atoms, crossings, atoms on bonds, a label's H in the way
 * (`hydrogensInTheWay`) and a ring of five or six out of shape
 * (`misshapenRings`), each one.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scoreParts, type LayoutMetrics } from "../../src/lib/layout/metrics";

const here = dirname(fileURLToPath(import.meta.url));
const [beforePath, afterPath = resolve(here, "../../.layout/scores.json")] = process.argv.slice(2);
if (!beforePath) {
  console.error("Usage: npm run layout-compare -- before.json [after.json]");
  process.exit(1);
}
type Scores = Record<string, Record<string, LayoutMetrics | undefined>>;
const before: Scores = JSON.parse(readFileSync(beforePath, "utf8"));
const after: Scores = JSON.parse(readFileSync(afterPath, "utf8"));

let better = 0;
let worse = 0;
for (const [name, engines] of Object.entries(after)) {
  const a = before[name]?.Meno;
  const b = engines.Meno;
  if (!a || !b || Math.abs(a.score - b.score) < 0.01) continue;
  if (b.score < a.score) better++;
  else worse++;
  const pa = scoreParts(a);
  const pb = scoreParts(b);
  const moved = (Object.keys(pb) as (keyof typeof pb)[])
    .map((k) => [k, pb[k] - (pa[k] ?? 0)] as const)
    .filter(([, d]) => Math.abs(d) >= 0.05)
    .sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))
    .map(([k, d]) => `${k} ${d > 0 ? "+" : ""}${d.toFixed(2)}`);
  console.log(`${name.padEnd(24)} ${a.score.toFixed(2).padStart(6)} -> ${b.score.toFixed(2).padStart(6)}   ${moved.join(", ")}`);
}
const mean = (s: Scores) => {
  const v = Object.values(s)
    .map((e) => e.Meno?.score)
    .filter((x): x is number => x != null);
  return v.reduce((p, q) => p + q, 0) / Math.max(v.length, 1);
};
console.log(`${better} better, ${worse} worse; mean ${mean(before).toFixed(2)} -> ${mean(after).toFixed(2)}`);

// The angles read, not scored: never larger than before, by more than BENT_BY
const BENT_BY = 0.5;
const angles = [
  ["trigonalBend", "bend at a trigonal atom"],
  ["bisectorMiss", "off a ring's bisector"],
] as const;
// (a sheet written before they were read has none)
const read = (m: LayoutMetrics | undefined, k: (typeof angles)[number][0]): number | undefined => (m as Partial<LayoutMetrics> | undefined)?.[k];
let larger = 0;
let unread = 0;
for (const [name, engines] of Object.entries(after)) {
  if (angles.some(([k]) => read(before[name]?.Meno, k) == null || read(engines.Meno, k) == null)) {
    unread++;
    continue;
  }
  for (const [k, said] of angles) {
    const a = read(before[name]?.Meno, k)!;
    const b = read(engines.Meno, k)!;
    if (b <= a + BENT_BY) continue;
    larger++;
    console.log(`${name.padEnd(24)} ${said} ${a.toFixed(1)} -> ${b.toFixed(1)}`);
  }
}
const bent = (s: Scores, k: (typeof angles)[number][0]) => Object.values(s).filter((e) => (read(e.Meno, k) ?? 0) > BENT_BY).length;
console.log(
  `angles not scored: ${larger} larger than before${unread ? ` (${unread} molecules not read on one side)` : ""}; ` +
    angles.map(([k, said]) => `${said} over ${BENT_BY}° on ${bent(before, k)} -> ${bent(after, k)} molecules`).join(", "),
);

// The faults, a label's H in the way and a ring out of shape among them: never more than before (a sheet written before those were counted, without them)
const faultsOf = (m: LayoutMetrics, h: boolean) => m.overlaps + m.crossings + m.clashes + (m.misshapenRings ?? 0) + (h ? m.hydrogensInTheWay : 0);
let more = 0;
let uncounted = 0;
for (const [name, engines] of Object.entries(after)) {
  const a = before[name]?.Meno;
  const b = engines.Meno;
  if (!a || !b) continue;
  const h = (a as Partial<LayoutMetrics>).hydrogensInTheWay != null && (b as Partial<LayoutMetrics>).hydrogensInTheWay != null;
  if (!h) uncounted++;
  if (faultsOf(b, h) <= faultsOf(a, h)) continue;
  more++;
  console.log(`${name.padEnd(24)} faults ${faultsOf(a, h)} -> ${faultsOf(b, h)}`);
}
console.log(`faults: ${more} molecules with more than before${uncounted ? ` (${uncounted} without a label's H counted on one side)` : ""}`);
if (larger || more) process.exitCode = 1;
