/** What of a drawing says nothing that can be read, or stands for more than itself: wedges that state no configuration, and the stars of haptic bonds. */
import type { DrawnStereo } from "../../../../lib/layout/drawn";
import { lonePairCentres } from "../../../../lib/chem/lonePairCentres";
import type { Model } from "../store/types";
import { drawingOf } from "./drawing";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";

/**
 * What the engine is given for `part`: its atoms (but for the H of its
 * stereocentres), their H, bonds and charges - none, as the editor has
 * none yet - and the stereochemistry the drawing shows.
 */
/** Each atom's bonds, by their places in `bonds`. */
export function bondsAt(bonds: readonly { a: number; b: number }[]): Map<number, number[]> {
  const bondsOf = new Map<number, number[]>();
  bonds.forEach((b, k) => {
    bondsOf.set(b.a, [...(bondsOf.get(b.a) ?? []), k]);
    bondsOf.set(b.b, [...(bondsOf.get(b.b) ?? []), k]);
  });
  return bondsOf;
}

/**
 * The atoms, by their places in the drawing, with a wedge that could make
 * them a stereocentre but says nothing that can be read: wedge and hashes
 * drawn opposite each other, or an atom of three bonds at which a wedge
 * states no configuration - an amine's N, a plain N-alkyl aziridine's, a B:
 * none whose lone pair
 * keeps one (lib/chem/lonePairCentres; a sulfoxide's S, a phosphine's P,
 * an aziridine's N are read, lib/layout/drawn); or an allene's end whose
 * wedge states no axis, its CH's as its CMe2's (lib/layout/drawn
 * `unreadWhy` says why).
 */
export function unreadWedges(drawing: ReturnType<typeof drawingOf>, stereo: DrawnStereo): number[] {
  // (the structure's bonds only, as the reader takes them: a hydrogen bond takes no place round an atom)
  const structure = drawing.bonds.filter(ofTheStructure);
  const bondsOf = bondsAt(structure);
  const out = new Set<number>();
  // (a centre by its lone pair drawn with two bonds, its H carried - a secondary phosphine's P: a centre its wedge cannot state)
  const keepsPyramid = lonePairCentres(drawing.atoms, structure);
  // (an allene's end: a double bond from it to an atom of two double bonds, the run's middle)
  const doubles = (x: number) => (bondsOf.get(x) ?? []).filter((k) => structure[k].order === 2);
  const otherEnd = (k: number, x: number) => (structure[k].a === x ? structure[k].b : structure[k].a);
  const endsARun = (x: number) => doubles(x).some((k) => doubles(otherEnd(k, x)).length === 2);
  for (const b of drawing.bonds) {
    const c = b.wedge?.narrow;
    // (an axis of chirality's end, either: its wedge says how the axis turns)
    if (c == null || stereo.tetra.has(c) || stereo.axes.some((ax) => ax.atoms.includes(c))) continue;
    // (an allene's end whose wedge states no axis - its other end of fewer than two different groups, an end of two alike
    //  groups, wedges at its two ends that disagree: unread whatever its count of bonds, its CH's as its CMe2's - nothing silent)
    if (endsARun(c)) {
      out.add(c);
      continue;
    }
    const n = bondsOf.get(c)?.length ?? 0;
    if ((n >= 3 && drawing.atoms[c].hs <= 1) || (n === 2 && drawing.atoms[c].hs === 1 && keepsPyramid(c))) out.add(c);
  }
  return [...out];
}

/**
 * Each star at a haptic bond's end, by its place in `part`: the pi system
 * it stands for, its atoms by their places - which the engine draws round
 * it (a ring face-on to its metal), as it does a written-out label's.
 */
export function piSystems(part: Model, drawing: ReturnType<typeof drawingOf>): Map<number, number[]> {
  const pi = new Map<number, number[]>();
  for (const b of part.bonds) {
    if (!b.endpoints?.length || b.attach === "any") continue;
    const star = [b.a, b.b].map((id) => drawing.index.get(id)!).find((i) => i != null && part.atoms[i].el === "*");
    const atoms = b.endpoints.map((id) => drawing.index.get(id)).filter((i): i is number => i != null);
    if (star != null && atoms.length === b.endpoints.length) pi.set(star, atoms);
  }
  return pi;
}
