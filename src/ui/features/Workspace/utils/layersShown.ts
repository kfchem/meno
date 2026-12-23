/**
 * What is drawn of a molecule in 3D now, on its way to what it is to be: how
 * much of each atom, and of each run's ribbon, as an atom or a ribbon is
 * shown or hidden (docs/WORKSPACE.md, *Ribbons*) - each look's apart, so
 * that going over from one look to the other mixes the two. Pure.
 */
import type { ChainRun } from "../../../../lib/chem/biopolymer";
import type { Look, Solid } from "./molecule3d";

type Amounts = Record<Look, Float32Array>;

export type LayersShown = {
  /** How much each look leaves out of each atom: 0, all of it drawn, to 1, none (`Solid.hidden`). */
  left: Amounts;
  /** How much of each atom nothing in each look shows, its ribbon counted (`Solid.unseen`). */
  unseen: Amounts;
  /** How large each run's ribbon is, by the run: 1, its full size, to 0, none. */
  runs: Amounts;
  /** How much each run's ribbon goes through each residue's own atom, by the residue. */
  through: Amounts;
  /** How far the molecule reaches from its centre. */
  reach: Record<Look, number>;
};

const LOOKS = ["primary", "secondary"] as const;
const PARTS = ["left", "unseen", "runs", "through"] as const;

const both = <T>(of: (look: Look) => T): Record<Look, T> => ({ primary: of("primary"), secondary: of("secondary") });

/** What a molecule's looks draw of it at rest: `runs`, all it has, and how many residues. */
export function layersAtRest(solid: Solid, runs: readonly ChainRun[], residues: number): LayersShown {
  return {
    left: both((look) => Float32Array.from(solid.hidden[look])),
    unseen: both((look) => Float32Array.from(solid.unseen[look])),
    runs: both((look) => {
      // (each run by its first residue: the same runs, worked out for another copy of the entry, are others)
      const drawn = new Set(solid.bands[look].runs.map((r) => r.residues[0]));
      return Float32Array.from(runs, (r) => (drawn.has(r.residues[0]) ? 1 : 0));
    }),
    through: both((look) => Float32Array.from(solid.bands[look].through ?? new Uint8Array(residues))),
    reach: { ...solid.reach },
  };
}

/** How near an amount is to where it goes for it to be there. */
const THERE = 0.002;

/**
 * What is drawn a moment later, a share `k` of the way on from `now` to
 * `to`: `to` itself, once it is there - and at once, where the two are not
 * of the same atoms and chains.
 */
export function layersTowards(now: LayersShown, to: LayersShown, k: number): LayersShown {
  if (now === to || LOOKS.some((look) => PARTS.some((part) => now[part][look].length !== to[part][look].length))) return to;
  let there = true;
  const on = (v: number, t: number): number => {
    const next = v + (t - v) * k;
    if (Math.abs(next - t) < THERE) return t;
    there = false;
    return next;
  };
  const next = (part: (typeof PARTS)[number]) => both((look) => now[part][look].map((v, i) => (v === to[part][look][i] ? v : on(v, to[part][look][i]))));
  const out = { left: next("left"), unseen: next("unseen"), runs: next("runs"), through: next("through"), reach: both((look) => on(now.reach[look], to.reach[look])) };
  return there ? to : out;
}

/**
 * The ribbons as drawn `fill` of the way over from the primary look to the
 * secondary: how large each run's is, and how much it goes through each of
 * its residues' own atoms - as the look that draws it has it, each by how
 * much of the run it draws.
 */
export function bandsDrawn(at: LayersShown, runs: readonly ChainRun[], fill: number): { sizes: Float32Array; through: Float32Array | null } {
  const sizes = Float32Array.from(runs, (_, i) => at.runs.primary[i] + (at.runs.secondary[i] - at.runs.primary[i]) * fill);
  const anyIn = (a: Float32Array) => a.some((v) => v > 0);
  if (!anyIn(at.through.primary) && !anyIn(at.through.secondary)) return { sizes, through: null };
  const through = new Float32Array(at.through.primary.length);
  runs.forEach((run, i) => {
    const p = at.runs.primary[i] * (1 - fill);
    const s = at.runs.secondary[i] * fill;
    if (p + s <= 0) return;
    for (const r of run.residues) through[r] = (at.through.primary[r] * p + at.through.secondary[r] * s) / (p + s);
  });
  return { sizes, through };
}
