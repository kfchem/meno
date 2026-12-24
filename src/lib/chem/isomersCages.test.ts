/**
 * Beside isomers.test.ts (its `count` style): a ring system of two cages, counted cage by cage, and the centres side by side that
 * the small rings through their bond hold one way round to each other (`bondTies`) - each count worked out by hand in the comments,
 * from the rings alone. The structures are real molecules as the layout's held-out set writes them; a centre is turned by its
 * chirality mark in the SMILES, counted from the left.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { measured } from "../../testing/timeouts";
import { identityText, type IdentityInput } from "./identity";
import { isomersOf, NOT_COUNTED_TIED } from "./isomers";

const answer = (smiles: string): number | string => {
  const r = isomersOf(smilesInput(smiles) as unknown as IdentityInput);
  if ("tooMany" in r) return `tooMany ${r.tooMany}`;
  if ("notCounted" in r) return r.notCounted;
  return r.isomers.length;
};
/** `smiles` with its chirality marks `ks` (counted from 0) turned over. */
const turned = (smiles: string, ...ks: number[]) => {
  let i = -1;
  return smiles.replace(/@@?/g, (m) => (ks.includes(++i) ? (m === "@" ? "@@" : "@") : m));
};
const open = (smiles: string) => smiles.replace(/@/g, "");

// (its marks in order: C4 C3 C1 C11 C5 C6 C7 C17 C8 C9 C10 C13 C14 C16 C15, numbered as the alkaloids' skeleton is)
const ACONITINE =
  "CCN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H]([C@H]31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";
// (C20, C14, C16, C21)
const IBOGAINE = "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC";
// (C20, C16, C14, C7, C5, C21, C15 - its spiro carbon, C7, the fourth)
const GELSEMINE = "CN1C[C@]2([C@@H]3C[C@@H]4[C@]5([C@H]2[C@H]1[C@H]3CO4)C6=CC=CC=C6NC5=O)C=C";
// (C4, C3, C10, C5, C6, C8, C9, C13)
const GIBBERELLIC_ACID = "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O";

/**
 * The rings of `smiles` built in space from its configurations alone: single bonds of 1.53, atoms two bonds apart 2.50 (a tetrahedral
 * angle), atoms further apart no nearer than 2.90 where they can help it, and each centre's three ring neighbours on the side its mark
 * says - springs, let go from a few places at random and settled, the least strained kept. Its widest and narrowest bond angles.
 * None of the app's own geometry has a part in it.
 */
function ringsBuilt(smiles: string): { widest: number; narrowest: number } {
  type V = [number, number, number];
  const less = (p: V, q: V): V => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const across = (p: V, q: V): V => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const times = (p: V, q: V) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const XYZ = [0, 1, 2] as const;
  const g = smilesInput(smiles);
  // (the atoms left when every end is taken off, and its end, and so on)
  const inRings = new Set(g.atoms.keys());
  const near = (i: number) => g.bonds.flatMap((b) => (b.a === i && inRings.has(b.b) ? [b.b] : b.b === i && inRings.has(b.a) ? [b.a] : []));
  for (let ends = [0]; ends.length; ) {
    ends = [...inRings].filter((i) => near(i).length < 2);
    for (const i of ends) inRings.delete(i);
  }
  const atoms = [...inRings];
  const beside = new Map(atoms.map((i) => [i, near(i)]));
  const pairs = atoms.flatMap((i, x) =>
    atoms.slice(0, x).map((j) => {
      if (beside.get(i)!.includes(j)) return { i, j, long: 1.53, stiff: 4, far: false };
      if (beside.get(i)!.some((k) => beside.get(k)!.includes(j))) return { i, j, long: 2.5, stiff: 1, far: false };
      return { i, j, long: 2.9, stiff: 0.15, far: true };
    }),
  );
  // (a centre's first three neighbours in its rings, and the way round they stand: one moved past the others to the end turns it each time)
  const centres = atoms.flatMap((i) => {
    const t = g.atoms[i].tetra;
    if (!t) return [];
    const out = t.neighbours.findIndex((n) => !inRings.has(n));
    const three = t.neighbours.filter((n) => inRings.has(n)).slice(0, 3);
    return three.length < 3 ? [] : [{ i, three, way: out >= 0 && (3 - out) % 2 ? -t.volume : t.volume }];
  });
  let seed = 1;
  const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
  let least = Infinity;
  let settled = new Map<number, V>();
  for (let start = 0; start < 3; start++) {
    const at = new Map(atoms.map((i): [number, V] => [i, [4 * random() - 2, 4 * random() - 2, 4 * random() - 2]]));
    const speed = new Map(atoms.map((i): [number, V] => [i, [0, 0, 0]]));
    let strain = 0;
    for (let step = 0; step < 1500; step++) {
      const pull = new Map(atoms.map((i): [number, V] => [i, [0, 0, 0]]));
      strain = 0;
      for (const { i, j, long, stiff, far } of pairs) {
        const d = less(at.get(i)!, at.get(j)!);
        const l = Math.hypot(...d) || 1e-6;
        if (far && l > long) continue;
        const k = far ? stiff * Math.min(1, step / 700) : stiff;
        strain += k * (l - long) ** 2;
        for (const c of XYZ) {
          const f = (-2 * k * (l - long) * d[c]) / l;
          pull.get(i)![c] += f;
          pull.get(j)![c] -= f;
        }
      }
      for (const { i, three, way } of centres) {
        const [p, q, r] = three.map((n) => less(at.get(n)!, at.get(i)!));
        // (the volume the three span, 2 or more on the side the mark says)
        const short = 2 - way * times(p, across(q, r));
        if (short <= 0) continue;
        strain += 0.2 * short ** 2;
        [across(q, r), across(r, p), across(p, q)].forEach((slope, k) => {
          for (const c of XYZ) {
            const f = Math.max(-20, Math.min(20, 0.4 * short * way * slope[c]));
            pull.get(three[k])![c] += f;
            pull.get(i)![c] -= f;
          }
        });
      }
      for (const i of atoms)
        for (const c of XYZ) {
          const v = Math.max(-0.3, Math.min(0.3, 0.9 * speed.get(i)![c] + 0.03 * pull.get(i)![c]));
          speed.get(i)![c] = v;
          at.get(i)![c] += v;
        }
    }
    if (strain < least) [least, settled] = [strain, at];
  }
  const angles = atoms.flatMap((i) =>
    beside.get(i)!.flatMap((a, x) =>
      beside.get(i)!.slice(0, x).map((b) => {
        const [p, q] = [less(settled.get(a)!, settled.get(i)!), less(settled.get(b)!, settled.get(i)!)];
        return (Math.acos(times(p, q) / Math.hypot(...p) / Math.hypot(...q)) * 180) / Math.PI;
      }),
    ),
  );
  return { widest: Math.max(...angles), narrowest: Math.min(...angles) };
}

describe("a ring system of two cages, counted cage by cage", () => {
  it("aconitine drawn with no configuration: 256, eight places of two ways and no symmetry", { timeout: 30_000 }, () => {
    // (its fifteen centres. The upper cage - rings A, E, F with B - ties C4 to C11 and C11 to C7 across its bridges, and C5 to C17;
    //  the bond C5-C11 lies in rings A, F and E, which leave only one way of pairing C5's groups with C11's, so the two sets are one:
    //  C4, C5, C7, C11, C17, one place. The lower cage, the C/D bicyclo[3.2.1], ties C9 to C13; C8 and C10 sit beside its bridgehead
    //  C9, and the seven-ring C8-C9-C10-C12-C13-C16-C15 with rings B, C and D holds both to it: C8, C9, C10, C13, one place. The two
    //  cages share no ring of three common atoms - only ring B, fused on a side - and no bond's rings tie C7 to C8 or C10 to C11: two
    //  places. C1, C3, C6, C14, C15 and C16 each bear a methoxy, a hydroxy, a benzoate or a hydrogen on a ring carbon whose other
    //  ring bonds stay as they are either way: six places. 2^8 = 256, each way a different compound)
    expect(answer(open(ACONITINE))).toBe(256);
  });

  it("aconitine as given is one; turned at a free centre (C1, C3, C6, C14, C15, C16), another compound, one", () => {
    expect(answer(ACONITINE)).toBe(1);
    for (const k of [1, 2, 5, 12, 13, 14]) expect(answer(turned(ACONITINE, k)), `mark ${k}`).toBe(1);
  });

  it("aconitine turned at any centre of either cage alone, or its C5 and C17 together, is a form the cages cannot take: no count, said", () => {
    // (C4, C11, C5, C7, C17, C8, C9, C10, C13 each alone: a bridge in,out, or a small ring through a bond that could not close)
    for (const k of [0, 3, 4, 6, 7, 8, 9, 10, 11]) expect(answer(turned(ACONITINE, k)), `mark ${k}`).toBe(NOT_COUNTED_TIED);
    // (the C5-C17 bridge turned as a whole, its own bridgeheads still out,out: the bond C5-C11 would need ring A, F or E to set the
    //  two atoms beside it across from each other, which no ring of five or six atoms can)
    expect(answer(turned(ACONITINE, 4, 7))).toBe(NOT_COUNTED_TIED);
    // (and the C4-C11-C7 set turned as a whole, against C5 and C17, the same)
    expect(answer(turned(ACONITINE, 0, 3, 6))).toBe(NOT_COUNTED_TIED);
  });

  // (Which of the cages' nine centres can turn alone: none. Which can turn together: the lower cage's four, or the upper's five, or all
  //  nine. By hand, from the rings: C8 bears C7 and C10 bears C11, side by side with the bridgehead C9 between them, and ring B -
  //  C7, C8, C9, C10, C11, C17 - closes through both, so C7 and C11 stand on one side of the lower cage; which side fixes C9 and C13,
  //  the cage's bridgeheads, against them. So C8, C9, C10 and C13 turn only as one. In the upper cage C7 and C11 are the bridgeheads
  //  of three bridges, C17, C5-C6 and C8-C9-C10; C4 on C5 is held on the side of C17 by the ring through N, C4-C19-N-C17-C11-C5. So
  //  C4, C5, C7, C11 and C17 turn only as one. The two sets meet in ring B alone. On it the lower cage's bridge, C15 on C8 and C12 on
  //  C10, stands across from the upper's, C6 on C7 and C5 on C11, in aconitine, ring B a chair; turned, the two bridges stand on one
  //  side, ring B a boat. A ring of six takes either, as the ring two bicycles share does, so the sets do not hold each other: two
  //  places, not one, and with the six free centres 2^8 = 256, not 2^7 = 128. Each form is built below from bond lengths and angles)
  const LOWER = [8, 9, 10, 11];
  const UPPER = [0, 3, 4, 6, 7];
  it("of all the ways to turn aconitine's nine cage centres, four can be: as given, either cage as a whole, or both", { timeout: measured(5_000) }, () => {
    const cage = [...UPPER, ...LOWER].sort((p, q) => p - q);
    const can: number[][] = [];
    for (let bits = 0; bits < 2 ** cage.length; bits++) {
      const ks = cage.filter((_, i) => bits & (1 << i));
      const said = answer(turned(ACONITINE, ...ks));
      if (said === 1) can.push(ks);
      else expect(typeof said, `${ks}`).toBe("string");
    }
    expect(can.map((ks) => ks.join()).sort()).toEqual(["", LOWER.join(), UPPER.join(), cage.join()].sort());
  });

  it("aconitine with one cage turned as a whole is another compound, neither aconitine nor its mirror image", () => {
    const same = (smiles: string) => identityText(smilesInput(smiles) as unknown as IdentityInput);
    const every = Array.from({ length: 15 }, (_, k) => k);
    const four = [ACONITINE, turned(ACONITINE, ...LOWER), turned(ACONITINE, ...UPPER), turned(ACONITINE, ...every)];
    expect(new Set(four.map(same)).size).toBe(4);
  });

  it("aconitine's cages build with ordinary bond angles in those four ways, and with one centre turned alone in none", { timeout: measured(3_000) }, () => {
    // (aconitine with its benzoate cut to its O: its rings are its cages')
    const caged = ACONITINE.replace("OC(=O)C7=CC=CC=C7", "O");
    // (a five-ring's 100 degrees to a bridge's 116; every form with one centre turned has an angle of 125 or more, wider than a cage of
    //  single bonds has)
    for (const ks of [[], LOWER, UPPER, [...LOWER, ...UPPER]]) {
      const { widest, narrowest } = ringsBuilt(turned(caged, ...ks));
      expect(widest, `${ks}`).toBeLessThan(118);
      expect(narrowest, `${ks}`).toBeGreaterThan(98);
    }
    for (const k of [...LOWER, ...UPPER]) expect(ringsBuilt(turned(caged, k)).widest, `mark ${k}`).toBeGreaterThan(125);
  });

  it("aconitine's cages alone, no group on them: four, two places of two ways", () => {
    expect(answer("C1CCC2CNC3C4CC2C13C5CC6CC5C4CC6")).toBe(4);
  });

  it("gibberellic acid drawn with no configuration: 64, its two cages a place each and four free centres", () => {
    // (eight centres. The lactone across ring A makes a bicyclo[3.2.1]: C4 and C10 tied, one place. Rings C and D, another: C8 and
    //  C13 tied, one place. The five-ring B joins the two on a side; the rings through C5-C10 and C8-C9 leave pairings of both kinds,
    //  so C5 and C9 are free, as are C3 and C6: four places. 2^6 = 64)
    expect(answer(open(GIBBERELLIC_ACID))).toBe(64);
    expect(answer(GIBBERELLIC_ACID)).toBe(1);
  });
});

describe("centres side by side held one way round by the small rings through their bond", () => {
  it("ibogaine: four, its C16 held to its bridgehead C21 by the seven-ring through N; turned there, no count, said", () => {
    // (C14 and C21 tied across the isoquinuclidine. Along C16-C21, the indole carbon on C16 cannot stand across from N4, or the
    //  seven-ring through both could not close, and the two six-rings of the bicycle rule out two more pairings: one way left, C16
    //  tied to C21. C20, the ethyl's carbon, is free: ibogaine and its 20-epimer, each with its mirror image, 2^2 = 4)
    expect(answer(open(IBOGAINE))).toBe(4);
    expect(answer(IBOGAINE)).toBe(1);
    expect(answer(turned(IBOGAINE, 0))).toBe(1);
    expect(answer(turned(IBOGAINE, 2))).toBe(NOT_COUNTED_TIED);
  });

  it("gelsemine: four, its cage of six centres one place and its spiro carbon C7 free (the oxindole either way round)", () => {
    // (ties across its bridges make two sets, C20-C21 and C14-C5-C15-C16; the bond C20-C15 lies in a five-ring and two six-rings
    //  that leave one pairing, so the six are one place. At C7 the rings through C7-C6 leave both kinds: the oxindole's aryl and
    //  carbonyl may change places. 2^2 = 4)
    expect(answer(open(GELSEMINE))).toBe(4);
    expect(answer(GELSEMINE)).toBe(1);
    expect(answer(turned(GELSEMINE, 3))).toBe(1);
    for (const k of [0, 1, 2, 4, 5, 6]) expect(answer(turned(GELSEMINE, k)), `mark ${k}`).toBe(NOT_COUNTED_TIED);
  });

  it("leaves a bond whose rings rule out less free: norbornane-2,3-diol's exo and endo hydroxy groups, cis- and trans-decalin", () => {
    // (C2-C3 of norbornane lies in its five-ring and its six-ring, which rule out the same pairing - C1 across from C4 - so pairings
    //  of both kinds are left: exo,exo and endo,endo, each its own mirror image, and exo,endo with its mirror image: four)
    expect(answer("OC1C2CCC(C2)C1O")).toBe(4);
    // (a ring-fusion bond lies in two rings, which leave both kinds as well)
    expect(answer("C1CC[C@H]2CCCC[C@@H]2C1")).toBe(1);
    expect(answer("C1CC[C@H]2CCCC[C@H]2C1")).toBe(1);
  });
});
