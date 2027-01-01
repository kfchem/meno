/**
 * Whether a ring of six that carries its depth is drawn as a chair - the one definition the tools ask (docs/EDITOR-2D.md, *Projections*): the
 * chair tool's own drawing, a ring of a cage that Clean-up draws in perspective, any ring whose places lie on one of the chair's pictures.
 *
 * A ring is drawn as a chair where (i) every atom of it has a depth; (ii) its places lie on one of the chair's level pictures - the chair or its
 * ring flip (./solids `chair`, `flipped`), drawn in either form (./views `drawn`) - the ring set on the picture from any of its atoms and either
 * way round, after a shift (the middles together) and one even scale (the drawn length of the ring's first bond): no turn in the plane and no
 * further mirror; each place within `CHAIR_PLACE_TOLERANCE` of a bond of where the picture has it; and (iii) of every two of its atoms whose
 * depths differ in the picture, the nearer in the picture is the nearer in the drawing (a larger depth is nearer). The numbers of the depths
 * are not compared, only their order: a picture is seen from above (ST-3.1), and how deep a drawing makes it is its own.
 *
 * The pictures are tried in one order - form 0 then 1, the chair then its flip, the ring from each of its atoms, each way round - and the
 * first that fits is the answer. Pure.
 */
import { chair, flipped } from "./solids";
import { drawn, type Seen } from "./views";
import * as ownMath from "../../../ownMath";

/** How far a ring's place may lie from where the picture has it, in bonds (the ring's first bond as drawn). */
export const CHAIR_PLACE_TOLERANCE = 1e-4;

/** Two depths of a picture closer than this (in bonds) are one depth: neither atom is the nearer. */
const SAME_DEPTH = 1e-9;

/** A ring atom as drawn: its place, and its depth where it has one (nearer larger). */
export type ChairPoint = { readonly x: number; readonly y: number; readonly z?: number | null };

/**
 * The picture a ring is drawn as: the form (`drawn`), whether it is the ring flip, the picture's atom the ring's first atom stands on
 * (`turn`) and the way round (`way`: ring atom i stands on picture atom (turn + way * i) mod 6), the drawn length of a bond, and the ring's middle.
 */
export type ChairPicture = { form: 0 | 1; flip: boolean; turn: number; way: 1 | -1; scale: number; at: { x: number; y: number } };

/** The four pictures, by form and flip, a bond long and each about its own middle: made once. */
let pictures: { form: 0 | 1; flip: boolean; atoms: Seen[] }[] | undefined;

function picturesOf(): { form: 0 | 1; flip: boolean; atoms: Seen[] }[] {
  if (pictures) return pictures;
  const out: { form: 0 | 1; flip: boolean; atoms: Seen[] }[] = [];
  for (const form of [0, 1] as const) {
    for (const flip of [false, true]) {
      const atoms = drawn(flip ? flipped(chair()) : chair(), form)!.atoms.slice(0, 6);
      const m = { x: atoms.reduce((s, p) => s + p.x, 0) / 6, y: atoms.reduce((s, p) => s + p.y, 0) / 6 };
      out.push({ form, flip, atoms: atoms.map((p) => ({ x: p.x - m.x, y: p.y - m.y, z: p.z })) });
    }
  }
  return (pictures = out);
}

/** The picture a ring of six, its atoms in order round it, is drawn as - or none (a ring drawn flat, by hand in another view, a boat). */
export function chairPictureOf(ring: readonly ChairPoint[]): ChairPicture | null {
  if (ring.length !== 6 || ring.some((p) => p.z == null)) return null;
  const at = { x: ring.reduce((s, p) => s + p.x, 0) / 6, y: ring.reduce((s, p) => s + p.y, 0) / 6 };
  const scale = ownMath.hypot(ring[0].x - ring[1].x, ring[0].y - ring[1].y);
  if (!(scale > 0)) return null;
  for (const { form, flip, atoms } of picturesOf()) {
    for (let turn = 0; turn < 6; turn++) {
      for (const way of [1, -1] as const) {
        const on = (i: number) => atoms[(turn + way * i + 6) % 6];
        if (!ring.every((p, i) => ownMath.hypot(p.x - at.x - on(i).x * scale, p.y - at.y - on(i).y * scale) < CHAIR_PLACE_TOLERANCE * scale)) continue;
        if (!nearInOrder(ring, on)) continue;
        return { form, flip, turn, way, scale, at };
      }
    }
  }
  return null;
}

/** Whether, of every two ring atoms whose depths differ in the picture, the nearer in the picture is the nearer in the drawing. */
function nearInOrder(ring: readonly ChairPoint[], on: (i: number) => Seen): boolean {
  for (let i = 0; i < 6; i++) {
    for (let j = i + 1; j < 6; j++) {
      const seen = on(i).z - on(j).z;
      if (Math.abs(seen) <= SAME_DEPTH) continue;
      const drawnDepth = ring[i].z! - ring[j].z!;
      if (Math.sign(drawnDepth) !== Math.sign(seen)) return false;
    }
  }
  return true;
}
