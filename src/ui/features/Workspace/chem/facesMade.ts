/**
 * Conformers made of a structure whose drawing shows which face of a ring its metal is on (chem/facesDrawn): a toolkit that embeds one has no
 * word for it, and gives both. Each is read from its places in space, and only those with the drawn faces go on
 * (docs/WORKSPACE.md, *Which face of a ring in 3D*). Asked of each answer as it comes, before anything counts, ranks or compares it.
 */
import type { IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import type { Conformers } from "../../../../lib/roles/client";
import { senseInSpace } from "../../../../lib/chem/perception/faceHands";
import type { Model } from "../store/types";
import { facesShown } from "./facesDrawn";
import { identityInputOf } from "./identityOf";

/** None of what came back has its metal on the face drawn: in words for the screen, to follow "No 3D structure could be made: ". */
export class FaceNotMade extends Error {}

type Made = Pick<Conformers, "frames" | "energies" | "modelEnergies" | "how">;

/** The row of how a structure was made that says which of its conformers came with the drawn faces. */
export const FACE_ROW = "Ring face";

export type FacesMade = {
  /** Whether the drawing shows any such face. */
  any: boolean;
  /**
   * Those of `c` with every drawn face, each with its energies, and how many came otherwise said. One that is the mirror image in all of
   * them is reflected where nothing else in the structure has a hand - it is then the drawn compound, as low in energy, and a search is
   * not half thrown away - and set aside, as any other, where something has: a centre given or chosen (`isomer`), an axis. `c` itself
   * where no face is drawn.
   */
  kept: <C extends Made>(c: C, isomer: IsomerConfiguration) => C;
  /** `c`, where it holds any conformer; else a `FaceNotMade`, where a face is drawn. */
  found: <C extends Made>(c: C) => C;
};

/** What is asked of each answer to a request to make `part` in 3D, its atoms in the answer's order (a star of its own in its place). */
export function facesMade(part: Model): FacesMade {
  const place = new Map(part.atoms.map((a, i) => [a.id, i]));
  const faces = facesShown(part).map((f) => ({ metal: place.get(f.metal)!, ring: f.ring.map((id) => place.get(id)!), sense: f.sense }));
  if (!faces.length) return { any: false, kept: (c) => c, found: (c) => c };
  const { input } = identityInputOf(part);
  const handed = input.atoms.some((a) => a.tetra) || !!input.axes?.length;
  /** 1 where a frame has every drawn face, -1 where it has the other of each, 0 where neither. */
  const handOf = (f: readonly number[]) => {
    const as = faces.map(({ metal, ring, sense }) => (senseInSpace(ring, metal, (i) => ({ x: f[3 * i], y: f[3 * i + 1], z: f[3 * i + 2] })) ?? 0) * sense);
    return as.every((s) => s === 1) ? 1 : as.every((s) => s === -1) ? -1 : 0;
  };
  return {
    any: true,
    kept: (c, isomer) => {
      const turns = !handed && !isomer.centres.length && !isomer.axes?.length;
      const hands = c.frames.map(handOf);
      const stays = (_: unknown, k: number) => hands[k] === 1 || (turns && hands[k] === -1);
      const [n, right, kept] = [hands.length, hands.filter((h) => h === 1).length, hands.filter(stays).length];
      const said = [
        `${right} of ${n} made with the metal on the face drawn`,
        ...(kept > right ? [`${kept - right} as the mirror image: reflected`] : []),
        ...(n > kept ? [`${n - kept} on another face: set aside`] : []),
      ].join("; ");
      return {
        ...c,
        frames: c.frames.map((f, k) => (hands[k] === -1 ? f.map((v, i) => (i % 3 === 0 ? -v : v)) : f)).filter(stays),
        ...(c.energies ? { energies: c.energies.filter(stays) } : {}),
        ...(c.modelEnergies ? { modelEnergies: c.modelEnergies.filter(stays) } : {}),
        how: [...(c.how ?? []), { label: FACE_ROW, text: said }],
      };
    },
    found: (c) => {
      if (!c.frames.length) throw new FaceNotMade("none of the conformers made has the metal on the face of the ring it is drawn on");
      return c;
    },
  };
}
