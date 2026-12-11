import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "../engine";
import type { LayoutInput } from "../perceive";
import { fromSmiles } from "./fromSmiles";
import { measured } from "../../../testing/timeouts";

/** How far apart two bonds of an atom are drawn before it counts as opened (`splayed`), in degrees. */
export const SPLAY = 151;

/**
 * The atoms a drawing opens: each atom with single bonds only and three or more heavy neighbours, two of whose bonds to them are
 * drawn more than 151 degrees apart (the shorter way round) - with four, only where the other two lie on one side of that pair: a
 * quaternary carbon drawn as a cross is its own drawing - by its element and index as given ("C9"), with its widest such angle in
 * whole degrees. A chain atom's three bonds are drawn about 120 degrees apart (IUPAC 2008 GR-4.1.2); a ring atom's bond out on
 * its ring bonds' outward bisector (GR-4.2.1, GR-4.2.2). Opened further, two of them run nearly straight on and read as one line.
 */
export function splayed(input: LayoutInput, out: Pick<Layout2D, "x" | "y">): Map<string, number> {
  const heavy = (i: number) => input.atoms[i].el !== "H";
  const around = input.atoms.map(() => [] as number[]);
  const plain = input.atoms.map(() => true);
  for (const { a, b, order } of input.bonds) {
    around[a].push(b);
    around[b].push(a);
    if (order !== 1) plain[a] = plain[b] = false;
  }
  const found = new Map<string, number>();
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
        widest = Math.max(widest, apart);
      }
    }
    if (widest) found.set(`${atom.el}${i}`, Math.round((widest * 180) / Math.PI));
  }
  return found;
}

/**
 * Why an atom is drawn opened (`splayed`). Accepted, the drawing's own: a sugar drawn as a chair, whose ring atoms' bonds the
 * chair sets; a cage drawn in perspective, whose atom's bonds are seen foreshortened. Known, to be drawn otherwise: a ring atom's
 * group off its ring bonds' outward bisector; regular small rings fused, the angle left outside them; a junction where a large
 * ring or many rings meet; two six-membered rings sharing two bonds, drawn flat; an atom of a ring of nine or more.
 */
export type Why = "chair" | "perspective" | "bisector" | "regular" | "junction" | "bridgehead" | "large ring";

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
  Picrotoxinin: { C4: [159, "perspective"], C13: [168, "perspective"] },
  Paeoniflorin: { C4: [151, "perspective"] },
  // known: a group off its ring atom's bisector (bilobalide's C9 opened to clear a crossing; ginkgolide B's leaned out of a
  // narrow gap as placed)
  Bilobalide: { C9: [175, "bisector"] },
  "Ginkgolide B": { C16: [166, "bisector"], C22: [166, "bisector"] },
  // known: regular small rings fused
  Benzylpenicillin: { N3: [162, "regular"], C4: [162, "regular"] },
  Ingenol: { C3: [171, "regular"], C4: [171, "regular"], C8: [154, "junction"] },
  Phorbol: { C4: [180, "regular"] },
  "Withaferin A": { C20: [180, "regular"] },
  // known: where a large ring or many rings meet
  // (strychnine's N2 kept as drawn: drawn in to a Y, its bond to its CH would be about 0.6 of a bond)
  Strychnine: { N2: [172, "junction"] },
  // (cytochalasin D's C27 left: its eleven-membered ring, placed first, crushes its lactam - the large ring's outline, not the junction)
  "Cytochalasin D": { C27: [162, "junction"] },
  // known: two six-membered rings sharing two bonds
  Sparteine: { C5: [180, "bridgehead"], C7: [180, "bridgehead"] },
  // known: an atom of a ring of nine or more
  Sirolimus: { C4: [179, "large ring"] },
  "Epothilone B": { C6: [180, "large ring"] },
  "alpha-Amanitin": { C12: [180, "large ring"], C19: [180, "large ring"] },
  Phalloidin: { C5: [180, "large ring"], N21: [168, "large ring"], C52: [170, "large ring"] },
  Romidepsin: { C10: [180, "large ring"] },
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
