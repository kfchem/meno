/**
 * What an orbital carried over the page catches on (docs/EDITOR-2D.md, *Orbital lobes*): the atom or the bond the pointer is near, by
 * the reach a bond being drawn closes onto an atom from (./stroke `JOIN_REACH`). Pure.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import { laidWayNear, onBond, orbitalCatches, type OrbitalForm, type OrbitalPage } from "../../../../lib/chem/orbitals";
import type { Ref } from "../../../../lib/chem/reference";
import type { Relation } from "../../../../lib/chem/relation";
import type { Model } from "../store/types";
import type { TurnStops } from "./selection";
import { JOIN_REACH } from "./stroke";

type P = { x: number; y: number };

/** A size by hand goes in steps of this share of the regular one, until a pause lets it go. */
export const SIZE_STEP = 0.05;

/** How far `p` is from the stretch between `a` and `b`. */
function farFromLine(p: P, a: P, b: P): number {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const long = d.x * d.x + d.y * d.y;
  const t = long > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / long)) : 0;
  return Math.hypot(p.x - a.x - d.x * t, p.y - a.y - d.y * t);
}

/**
 * What an orbital of the form `form` goes on with the pointer at `p`: an atom's - s, p, a hybrid - on the nearest atom within reach,
 * and near a bond away from both its atoms on the nearer of them; a bond's - sigma, pi - on the nearest bond within reach, over an atom
 * on the one of its bonds that lies nearest. Null, nothing within reach: it is free there.
 */
export function orbitalCatch(model: Pick<Model, "atoms" | "bonds">, form: OrbitalForm, p: P): Ref | null {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const reach = (a: Model["atoms"][number]) => JOIN_REACH * NOMINAL_BOND_LENGTH * magnifiedOfAtom(a);
  if (!onBond(form)) {
    let best: { atom: number; far: number } | null = null;
    for (const a of model.atoms) {
      const far = Math.hypot(a.x - p.x, a.y - p.y);
      if (far < (best?.far ?? Infinity) && far < reach(a)) best = { atom: a.id, far };
    }
    if (best) return { atom: best.atom };
  }
  let near: { bond: number; atom: number; far: number; middle: number } | null = null;
  for (const b of model.bonds) {
    const [a, z] = [at.get(b.a), at.get(b.b)];
    if (!a || !z) continue;
    const far = farFromLine(p, a, z);
    if (far >= reach(a)) continue;
    const middle = Math.hypot(p.x - (a.x + z.x) / 2, p.y - (a.y + z.y) / 2);
    // (over an atom its bonds are as near as each other: the one whose middle is nearest)
    if (near && (far > near.far + 1e-6 || (far > near.far - 1e-6 && middle >= near.middle))) continue;
    near = { bond: b.id, atom: Math.hypot(p.x - a.x, p.y - a.y) <= Math.hypot(p.x - z.x, p.y - z.y) ? a.id : z.id, far, middle };
  }
  return near && (onBond(form) ? { bond: near.bond } : { atom: near.atom });
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * What a turn by hand of `orbital` stops at, counted from the way it points (./selection `turnSnapped`): the steps from the way Meno
 * lays it; and that way, along and across each bond of its atom, the ways the orbitals beside it point, and level and upright
 * (lib/chem/orbitals `orbitalCatches`) - but for those `turned` with it.
 */
export function orbitalTurnStops(orbital: Relation, relations: readonly Relation[], page: OrbitalPage, turned: ReadonlySet<number> = new Set()): TurnStops {
  const way = orbital.shape?.way ?? 0;
  const laid = laidWayNear(orbital, relations, page);
  const beside = relations.filter((r) => !turned.has(r.id));
  return { from: rad(way - laid), upright: [laid, ...orbitalCatches(orbital, beside, page).ways].map((w) => rad(way - w)) };
}

/** The size a sizing by hand gives for `size`: the regular one or one of an orbital beside it (`sizes`) near it, else to a step; as it is, once let go of them. */
export function orbitalSizeSnapped(size: number, sizes: readonly number[], free: boolean): number {
  if (free) return size;
  const near = sizes.filter((s) => Math.abs(s - size) <= SIZE_STEP + 1e-9).sort((a, b) => Math.abs(a - size) - Math.abs(b - size))[0];
  return near ?? Math.round(size / SIZE_STEP) * SIZE_STEP;
}

/** The way an orbital's first lobe points `toward` a direction (degrees), and back: a pi's lies across its way, on the left. */
export const wayToward = (form: OrbitalForm, toward: number) => (form === "pi" ? toward - 90 : toward);
