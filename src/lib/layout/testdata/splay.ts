import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "../engine";
import { perceive, type LayoutInput } from "../perceive";
import { fromSmiles } from "./fromSmiles";
import { outOfRoom, roomOut } from "./roomOut";
import { measured } from "../../../testing/timeouts";

/** How far apart two bonds of an atom are drawn before it counts as opened (`splayed`), in degrees. */
export const SPLAY = 151;

/** How near the sum of two rings' angles a pair of ring bonds is drawn to be counted apart (`countedApart`), in degrees. */
export const APART_WITHIN = 3;

/**
 * Whether atom `i`'s two ring bonds to `p` and `q`, drawn `apart` degrees apart, are counted apart from the atoms a drawing
 * opens (`splayed`): their angle the sum of two rings' angles at `i`, the rings abutting on its bond to a third ring neighbour,
 * within `APART_WITHIN` - each ring drawn as it must be, so that no drawing of it opens the pair less. Two such:
 * - two rings of eight or fewer sharing that bond alone, each a regular polygon (IUPAC 2008 GR-3.3.1, GR-3.3.3), the sum of
 *   their regular angles read the shorter way round: a three-membered ring on a six-membered one 60 + 120 = 180, on a seven 60 +
 *   128.6, read 171.4, on a five 168; a four-membered on a five-membered one 90 + 108, read 162;
 * - two six-membered rings sharing two bonds drawn flat, the bridge between them at the middle of one's outline (GR-3.3.4: the
 *   most six-membered rings drawn regular): 120 in the regular one, 60 in the other where the bridge's bond halves its angle,
 *   180 in all.
 * By the drawing and the rings alone, never by molecule: a molecule not yet drawn is judged the same.
 */
export function countedApart(input: LayoutInput, rings: readonly (readonly number[])[], out: Pick<Layout2D, "x" | "y">, i: number, p: number, q: number, apart: number): boolean {
  const way = (j: number) => Math.atan2(out.y[j] - out.y[i], out.x[j] - out.x[i]);
  const angle = (u: number, v: number) => Math.abs((Math.atan2(Math.sin(way(u) - way(v)), Math.cos(way(u) - way(v))) * 180) / Math.PI);
  // (each ring through i, with its two neighbours of i round it)
  const through = rings.flatMap((r) => {
    const k = r.indexOf(i);
    return k < 0 ? [] : [{ r, by: [r[(k + 1) % r.length], r[(k + r.length - 1) % r.length]] }];
  });
  const ringOf = (u: number, v: number) => through.find((t) => t.by.includes(u) && t.by.includes(v));
  const regular = (n: number) => 180 - 360 / n;
  const shorter = (t: number) => (t > 180 ? 360 - t : t);
  for (const m of input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []))) {
    if (m === p || m === q) continue;
    const [one, two] = [ringOf(p, m), ringOf(q, m)];
    if (!one || !two || one === two) continue;
    const shared = one.r.filter((a) => two.r.includes(a)).length;
    const [n1, n2] = [one.r.length, two.r.length];
    if (shared === 2 && n1 <= 8 && n2 <= 8 && Math.abs(apart - shorter(regular(n1) + regular(n2))) <= APART_WITHIN) return true;
    if (shared === 3 && n1 === 6 && n2 === 6 && Math.abs(apart - 180) <= APART_WITHIN) {
      const [a1, a2] = [angle(p, m), angle(q, m)].sort((s, t) => s - t);
      if (Math.abs(a1 - 60) <= APART_WITHIN && Math.abs(a2 - 120) <= APART_WITHIN) return true;
    }
  }
  return false;
}

/**
 * The atoms a drawing opens: each atom with single bonds only and three or more heavy neighbours, two of whose bonds to them are
 * drawn more than 151 degrees apart (the shorter way round) - with four, only where the other two lie on one side of that pair: a
 * quaternary carbon drawn as a cross is its own drawing - by its element and index as given ("C9"), with its widest such angle in
 * whole degrees. A chain atom's three bonds are drawn about 120 degrees apart (IUPAC 2008 GR-4.1.2); a ring atom's bond out on
 * its ring bonds' outward bisector (GR-4.2.1, GR-4.2.2). Opened further, two of them run nearly straight on and read as one line.
 * A pair of ring bonds whose angle is the sum of two rings' angles drawn as they must be does not open it (`countedApart`); nor
 * does a ring atom's OH standing out of 150 degrees where every place within crowds it, as it may there (`outOfRoom`).
 */
export function splayed(input: LayoutInput, out: Pick<Layout2D, "x" | "y" | "hydrogens">): Map<string, number> {
  const heavy = (i: number) => input.atoms[i].el !== "H";
  const around = input.atoms.map(() => [] as number[]);
  const plain = input.atoms.map(() => true);
  for (const { a, b, order } of input.bonds) {
    around[a].push(b);
    around[b].push(a);
    if (order !== 1) plain[a] = plain[b] = false;
  }
  const found = new Map<string, number>();
  let rings: number[][] | null = null;
  for (const [i, atom] of input.atoms.entries()) {
    const round = around[i].filter(heavy);
    if (!heavy(i) || !plain[i] || round.length < 3) continue;
    const way = new Map(round.map((j) => [j, Math.atan2(out.y[j] - out.y[i], out.x[j] - out.x[i])]));
    let widest = 0;
    for (const [k, p] of round.entries()) {
      for (const q of round.slice(k + 1)) {
        const apart = Math.abs(Math.atan2(Math.sin(way.get(p)! - way.get(q)!), Math.cos(way.get(p)! - way.get(q)!)));
        if ((apart * 180) / Math.PI <= SPLAY) continue;
        // (with four or more: the others on one side of the pair's line)
        const ux = Math.cos(way.get(p)!) - Math.cos(way.get(q)!);
        const uy = Math.sin(way.get(p)!) - Math.sin(way.get(q)!);
        const sides = round.filter((w) => w !== p && w !== q).map((w) => Math.sign(ux * Math.sin(way.get(w)!) - uy * Math.cos(way.get(w)!)));
        if (round.length > 3 && !sides.every((s) => s === sides[0])) continue;
        if (countedApart(input, (rings ??= perceive(input).rings), out, i, p, q, (apart * 180) / Math.PI)) continue;
        widest = Math.max(widest, apart);
      }
    }
    if (!widest) continue;
    const room = roomOut(input, out, i, (rings ??= perceive(input).rings));
    if (room && outOfRoom(room)) continue;
    found.set(`${atom.el}${i}`, Math.round((widest * 180) / Math.PI));
  }
  return found;
}

/**
 * Why an atom is drawn opened (`splayed`). Accepted, the drawing's own: a sugar drawn as a chair, whose ring atoms' bonds the
 * chair sets; a cage drawn in perspective, whose atom's bonds are seen foreshortened. Known, to be drawn otherwise: a ring atom's
 * group off its ring bonds' outward bisector; a junction where a large ring or many rings meet; an atom of a ring of nine or
 * more. (Regular small rings fused, and two six-membered rings sharing two bonds drawn flat, open no atom: `countedApart`.)
 */
export type Why = "chair" | "perspective" | "bisector" | "junction" | "large ring";

/**
 * Every atom the engine draws opened (`splayed`) on the molecules of the benchmark and the held-out lists, by molecule, with the
 * widest angle it was measured at and why it is so. The accepted ones stay; the known ones leave the list as the drawing is put
 * right - and a molecule with an atom not listed here, or opened wider than listed, fails.
 */
export const SPLAYED: Readonly<Record<string, Readonly<Record<string, readonly [number, Why]>>>> = {
  // accepted: a sugar as a chair
  "D-Glucose": { C2: [161, "chair"], C3: [161, "chair"] },
  Lactose: { C2: [160, "chair"], C13: [171, "chair"] },
  Cellobiose: { C2: [161, "chair"], C3: [161, "chair"], C13: [171, "chair"] },
  Salicin: { C11: [161, "chair"], C12: [161, "chair"] },
  // accepted: a cage in perspective
  Cocaine: { N1: [158, "perspective"] },
  Scopolamine: { N1: [158, "perspective"], C4: [158, "perspective"] },
  Ibogaine: { N8: [174, "perspective"] },
  Aconitine: { C15: [165, "perspective"] },
  Picrotoxinin: { C4: [159, "perspective"] },
  Paeoniflorin: { C4: [151, "perspective"] },
  // known: a group off its ring atom's bisector (bilobalide's C9 opened to clear a crossing; ginkgolide B's C16 leaned out of a
  // narrow gap as placed - its C22's OH, so too, now set within by the room made within: ../roomWithin)
  Bilobalide: { C9: [175, "bisector"] },
  "Ginkgolide B": { C16: [166, "bisector"] },
  // known: where a large ring or many rings meet
  Ingenol: { C8: [154, "junction"] },
  Strychnine: { N2: [172, "junction"] },
  Vinblastine: { C4: [178, "junction"], N11: [180, "junction"] },
  "Cytochalasin D": { C27: [162, "junction"] },
  // known: an atom of a ring of nine or more
  Sirolimus: { C4: [179, "large ring"] },
  "Epothilone B": { C6: [180, "large ring"] },
  Natamycin: { C23: [180, "large ring"] },
  "Bryostatin 1": { C27: [180, "large ring"] },
  "Halichondrin B": {
    C14: [160, "large ring"],
    C22: [160, "large ring"],
    C29: [180, "large ring"],
    C36: [168, "junction"],
    C37: [168, "junction"],
    C38: [168, "junction"],
  },
};

/**
 * Every molecule of the list is drawn with no atom opened (`splayed`) but those listed for it (`SPLAYED`), none wider than listed.
 * (A list to a test file, the lists side by side; each with the time its slowest molecule was measured to take, which sets their
 * timeout: testing/timeouts.)
 */
export function splaysAsKnown(list: string, molecules: readonly { name: string; smiles?: string }[], slowestMs: number): void {
  describe(`no atom drawn with two bonds past ${SPLAY} degrees apart but those listed, on ${list}`, () => {
    for (const { name, smiles } of molecules) {
      if (!smiles) continue;
      it(
        `${name}: ${Object.keys(SPLAYED[name] ?? {}).join(", ") || "none"}`,
        () => {
          const input = fromSmiles(smiles);
          const found = splayed(input, layout2D(input));
          const known = SPLAYED[name] ?? {};
          expect([...found.keys()].sort()).toEqual(Object.keys(known).sort());
          for (const [atom, angle] of found) expect(angle).toBeLessThanOrEqual(known[atom][0]);
        },
        measured(slowestMs),
      );
    }
  });
}
