import { describe, expect, it } from "vitest";
import { layout2D, layout2DWithoutForms, type Layout2D } from "./engine";
import { groupDepths, readStereo, sameConfiguration, wedgesForFlat, type DrawnAtom, type DrawnBond } from "./drawn";
import { misreadCentres } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled } from "./testdata/shuffled";
import { perceive } from "./perceive";
import { markFaults } from "./marksRead";
import { smilesWritten } from "../chem/smiles";
import heldOut from "../../../scripts/layout/heldout.json";
import molecules from "../../../scripts/layout/molecules.json";

// A bridged ring system with a chair in it drawn ring by ring in clean forms (cageForms): aconitine and mesaconitine as a chemist
// draws them - ring A a lying chair, the rings on it each in a form a reader knows - and a molecule the rule does not take as before.

const named = (name: string) =>
  [...(heldOut as { molecules: { name: string; smiles: string }[] }).molecules, ...(molecules as { molecules: { name: string; smiles: string }[] }).molecules].find(
    (m) => m.name.toLowerCase() === name.toLowerCase(),
  )!.smiles;

const ACONITINE = named("Aconitine");
// (aconitine with an N-methyl for its N-ethyl: every atom after the N's group one place earlier in the SMILES)
const MESACONITINE =
  "CN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H](C31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";

// (hypaconitine: mesaconitine without C3's OH; jesaconitine: aconitine with an anisoyl for its benzoyl - each written from those by hand)
const HYPACONITINE = MESACONITINE.replace("[C@@]2([C@@H](C[C@@H](", "[C@@]2(C(C[C@@H](").replace(/OC\)O\)COC$/, "OC))COC");
const JESACONITINE = ACONITINE.replace("C7=CC=CC=C7", "C7=CC=C(OC)C=C7");

/**
 * Aconitine's atoms by the SMILES's order, worked out by hand from it: the skeleton's carbons by their numbers (C1 ... C19, N), and the
 * first atom of each group a mark is on.
 */
const A = { N: 2, C19: 3, C4: 4, C3: 5, C2: 6, C1: 7, C11: 8, C5: 9, C6: 10, C7: 11, C17: 12, C8: 13, C9: 14, C10: 15, C12: 16, C13: 17, C14: 18, C16: 28, C15: 29 };
const GROUP = { C14: 19, C15: 30, C16: 31, C13: 33, C6: 38, C1: 40, C3: 42 };

/** The same atoms of mesaconitine: one place earlier. */
const shifted = <T extends Record<string, number>>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v - 1])) as T;

const RINGS = (a: typeof A) => ({
  "ring A": [a.C1, a.C2, a.C3, a.C4, a.C5, a.C11],
  "C5-C6-C7-C17-C11": [a.C5, a.C6, a.C7, a.C17, a.C11],
  "C7-C8-C9-C10-C11-C17": [a.C7, a.C8, a.C9, a.C10, a.C11, a.C17],
  "ring D": [a.C8, a.C9, a.C14, a.C13, a.C16, a.C15],
  "ring C": [a.C9, a.C10, a.C12, a.C13, a.C14],
  "ring E": [a.N, a.C19, a.C4, a.C5, a.C11, a.C17],
});

/** The direction from atom `a` to atom `b` in the drawing, in degrees, y up, 0 to 360. */
const deg = (out: Layout2D, a: number, b: number) => ((((Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI) % 360) + 360) % 360;

/** A ring's form, named from its sides as drawn - each on a chair's direction (15, 60, 90, 120, 165 degrees, or level in a five-ring). */
function formOf(out: Layout2D, ring: readonly number[]): string {
  const sides = ring.map((a, k) => {
    const b = ring[(k + 1) % ring.length];
    return { x: out.x[b] - out.x[a], y: out.y[b] - out.y[a] };
  });
  const lines = sides.map((v) => Math.round((((Math.atan2(v.y, v.x) * 180) / Math.PI) % 180 + 180) % 180));
  if (!lines.every((d) => [0, 15, 60, 90, 120, 165, 180].includes(d))) return `off the chair's directions (${lines.join(", ")})`;
  const turns = sides.map((v, k) => Math.sign(v.x * sides[(k + 1) % sides.length].y - v.y * sides[(k + 1) % sides.length].x));
  const convex = turns.every((t) => t === turns[0]);
  const upright = lines.filter((d) => d === 90).length;
  const level = lines.filter((d) => d === 0 || d === 180).length;
  if (ring.length === 6) return convex ? "flat six-ring" : upright ? "upright chair" : "lying chair";
  if (upright >= 2) return "envelope from the side";
  if (level === 1) return "envelope from the front";
  return "a five-ring of no form";
}

/** The bonds within the ring system as drawn: every bond between two of its atoms. */
const systemAtoms = (a: typeof A) => Object.values(a);

for (const [name, smiles, a, g] of [
  ["aconitine", ACONITINE, A, GROUP],
  ["mesaconitine", MESACONITINE, shifted(A), shifted(GROUP)],
] as const) {
  describe(`${name} put down from its SMILES`, () => {
    const input = fromSmiles(smiles);
    const out = layout2D(input);

    it("is drawn ring by ring in its forms: ring A a lying chair, an envelope from the side, an upright chair, two flat six-rings, an envelope from the front", { timeout: 60_000 }, () => {
      const forms = Object.fromEntries(Object.entries(RINGS(a)).map(([k, ring]) => [k, formOf(out, ring)]));
      expect(forms).toEqual({
        "ring A": "lying chair",
        "C5-C6-C7-C17-C11": "envelope from the side",
        "C7-C8-C9-C10-C11-C17": "upright chair",
        "ring D": "flat six-ring",
        "ring C": "envelope from the front",
        "ring E": "flat six-ring",
      });
      // (and differs from the drawing without that rule)
      const without = layout2DWithoutForms(input);
      expect(Object.values(RINGS(a)).map((r) => formOf(without, r))).not.toEqual(Object.values(RINGS(a)).map((r) => formOf(out, r)));
    });

    it("marks the four centres on rings laid flat or on the envelope seen from the front - C13, C14, C16 hashes, C15 a wedge - and nothing else", () => {
      const marks = out.wedges.map((w) => `${w.from}>${w.to}:${w.stereo}`).sort();
      expect(marks).toEqual([`${a.C13}>${g.C13}:down`, `${a.C14}>${g.C14}:down`, `${a.C16}>${g.C16}:down`, `${a.C15}>${g.C15}:up`].sort());
      expect(out.hydrogens).toEqual([]);
      // (C14's ester O straight down, below ring C; C13's OH, C16's OMe hashed to the right; C15's OH up on a wedge)
      expect(deg(out, a.C14, g.C14)).toBeCloseTo(270, 3);
      expect(out.y[g.C14]).toBeLessThan(Math.min(...RINGS(a)["ring C"].map((i) => out.y[i])));
      expect(deg(out, a.C13, g.C13)).toBeCloseTo(345, 3);
      expect(deg(out, a.C15, g.C15)).toBeCloseTo(90, 3);
      expect(deg(out, a.C16, g.C16)).toBeCloseTo(15, 3);
    });

    it("shows C6, on the envelope seen from the side, as a chair's centre is: its OMe plain toward the lower left, read by the drawing's depth", () => {
      // (no wedge, no hashes and no H at C6; its O at C6's depth, the methyl too)
      expect(out.wedges.filter((w) => w.from === a.C6 || w.to === a.C6)).toEqual([]);
      expect(out.bold.concat(out.toward).filter(([p, q]) => p === g.C6 || q === g.C6)).toEqual([]);
      expect(deg(out, a.C6, g.C6)).toBeCloseTo(195, 3);
      expect(out.depth[g.C6]).toBeCloseTo(out.depth[a.C6]!, 9);
      // (and in the drawing as written for a reader of wedges alone, the writer's own mark at C6: hashes on its OMe, the OMe lying behind)
      const atoms: DrawnAtom[] = input.atoms.map((at, i) => ({ x: out.x[i], y: out.y[i], el: at.el, hs: at.hs ?? 0, ...(out.depth[i] != null ? { z: out.depth[i]! } : {}), ...(out.solid[i] && at.tetra ? { centre: true } : {}) }));
      const bonds: DrawnBond[] = input.bonds.map(({ a: p, b: q, order }) => {
        const w = out.wedges.find((x) => (x.from === p && x.to === q) || (x.from === q && x.to === p));
        return { a: p, b: q, order, ...(w ? { wedge: { narrow: w.from, stereo: w.stereo } } : {}) };
      });
      const given = new Map(input.atoms.flatMap((at, i) => (at.tetra ? [[i, at.tetra] as const] : [])));
      expect(wedgesForFlat(atoms, bonds, given).wedges.filter((w) => w.from === a.C6)).toEqual([{ from: a.C6, to: g.C6, stereo: "down" }]);
    });

    it("draws the skeleton plain - no wedge, bold or hashed bond on it - and the groups on ring A's chair plain, axial or equatorial", () => {
      const inSys = new Set(systemAtoms(a));
      expect(out.wedges.filter((w) => inSys.has(w.to))).toEqual([]);
      expect(out.bold).toEqual([]);
      expect(out.toward).toEqual([]);
      expect(systemAtoms(a).every((i) => out.solid[i])).toBe(true);
      // (C1's OMe and C3's OH on the chair's own directions: vertical, or parallel to a ring bond of the chair)
      const chair = RINGS(a)["ring A"];
      const ringLines = chair.map((p, k) => Math.round(deg(out, p, chair[(k + 1) % 6]) % 180));
      for (const [c, o] of [
        [a.C1, g.C1],
        [a.C3, g.C3],
      ]) {
        const line = Math.round(deg(out, c, o) % 180);
        expect(line === 90 || ringLines.includes(line), `${c}-${o} at ${line}`).toBe(true);
      }
    });

    it("reads back as given at every one of the centres its SMILES states, as Meno reads it with its depth and as a reader of the page reads it flat", () => {
      expect(misreadCentres(input, out)).toEqual([]);
      // (flat: the drawing as written for a reader of wedges alone - a wedge, or an H wedged, at each centre its depth shows - its depth
      //  dropped, every mark read flat)
      const atoms: DrawnAtom[] = input.atoms.map((at, i) => ({
        x: out.x[i],
        y: out.y[i],
        el: at.el,
        hs: at.hs ?? 0,
        ...(out.depth[i] != null ? { z: out.depth[i]! } : {}),
        ...(out.solid[i] && at.tetra ? { centre: true } : {}),
      }));
      const bonds: DrawnBond[] = input.bonds.map(({ a: p, b: q, order }) => {
        const w = out.wedges.find((x) => (x.from === p && x.to === q) || (x.from === q && x.to === p));
        return { a: p, b: q, order, ...(w ? { wedge: { narrow: w.from, stereo: w.stereo } } : {}) };
      });
      const given = new Map(input.atoms.flatMap((at, i) => (at.tetra ? [[i, at.tetra] as const] : [])));
      expect(given.size).toBe(name === "aconitine" ? 15 : 14);
      const added = wedgesForFlat(atoms, bonds, given);
      const flat: DrawnAtom[] = atoms.map(({ z: _z, centre: _centre, ...at }) => at);
      const hOf = new Map<number, number>();
      for (const h of added.hydrogens) {
        flat.push({ ...h.at, el: "H", hs: 0 });
        flat[h.on] = { ...flat[h.on], hs: flat[h.on].hs - 1 };
        bonds.push({ a: h.on, b: flat.length - 1, order: 1 });
        hOf.set(h.on, flat.length - 1);
      }
      for (const w of added.wedges) {
        const to = w.to === -1 ? hOf.get(w.from) : w.to;
        bonds.find((x) => (x.a === w.from && x.b === to) || (x.b === w.from && x.a === to))!.wedge = { narrow: w.from, stereo: w.stereo };
      }
      const read = readStereo(flat, bonds).tetra;
      for (const [i, t] of given) expect(read.get(i) && sameConfiguration(t, read.get(i)!, (n) => (n === hOf.get(i) ? -1 : n)), `centre ${i}`).toBe(true);
    });

    it("draws each mark so that it reads: three hash marks or more by the label, the bond lengthened where it passes behind a ring bond", () => {
      const len = (p: number, q: number) => Math.hypot(out.x[q] - out.x[p], out.y[q] - out.y[p]);
      const L = len(a.C1, a.C2);
      // (C14's ester O 1.45 bonds down, ring C's bond crossing its upper part; C6's OMe plain, 0.85, its methyl behind C4-C19 in two pieces
      //  long enough to see; C13's and C16's 1.1 - at 1, a hashed bond to a label shows two marks)
      expect(len(a.C14, g.C14) / L).toBeCloseTo(1.45, 2);
      expect(len(a.C6, g.C6) / L).toBeCloseTo(0.85, 2);
      expect(len(a.C13, g.C13) / L).toBeCloseTo(1.1, 2);
      expect(len(a.C16, g.C16) / L).toBeCloseTo(1.1, 2);
      const pos = new Map(out.x.map((x, i) => [i, { x: x / L, y: out.y[i] / L }]));
      const marked = out.wedges.map((w) => ({ from: w.from, to: w.to, stereo: w.stereo as "up" | "down" }));
      expect(markFaults(perceive(input), pos, (i) => out.depth[i] ?? null, marked)).toEqual([]);
    });

    it("has no label on a bond or a label, and no group's bond over another group's", () => {
      // (the labels: a box round each heteroatom's letters, at bond length 1, against every bond not its own and every other label)
      const labelled = input.atoms.flatMap((at, i) => (at.el !== "C" ? [i] : []));
      const box = (i: number) => ({ x0: out.x[i] - 0.25, x1: out.x[i] + 0.25, y0: out.y[i] - 0.28, y1: out.y[i] + 0.28 });
      const meets = (p: number, q: number, b: ReturnType<typeof box>) => {
        for (let t = 0.02; t < 1; t += 0.02) {
          const x = out.x[p] + (out.x[q] - out.x[p]) * t;
          const y = out.y[p] + (out.y[q] - out.y[p]) * t;
          if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
        }
        return false;
      };
      for (const i of labelled) {
        for (const { a: p, b: q } of input.bonds) if (p !== i && q !== i) expect(meets(p, q, box(i)), `label ${i} on bond ${p}-${q}`).toBe(false);
        for (const j of labelled) if (j > i) expect(Math.abs(out.x[i] - out.x[j]) < 0.5 && Math.abs(out.y[i] - out.y[j]) < 0.56, `labels ${i}, ${j}`).toBe(false);
      }
    });
  });
}

describe("a bridged ring system the forms do not draw, or draw with a fault", () => {
  // (tetrodotoxin: its drawing by forms puts a label on a bond, so it keeps the drawing it has always had; gelsemine has a planar ring and
  //  is never drawn by forms; a tropane and camphor are lone cages)
  for (const name of ["Tetrodotoxin", "Gelsemine", "Cocaine", "Camphor"]) {
    it(`is laid out exactly as with that rule left out: ${name}`, { timeout: 60_000 }, () => {
      const input = fromSmiles(named(name));
      expect(layout2D(input)).toEqual(layout2DWithoutForms(input));
    });
  }
});

describe("scopolamine: a three-ring on a cage drawn as a triangle on the side the solid gives", () => {
  // (atoms by the SMILES's order, worked out by hand from it: the tropane's N 1, C1 2, C2 3, C3 4, C4 5, C5 6, C6 7, C7 8, the epoxide's
  //  O 9; the ester's O on C3 10. The epoxide stands on the two-carbon bridge exo - on the face away from the three-carbon bridge, as
  //  the SMILES gives it)
  const S = { N: 1, C1: 2, C2: 3, C3: 4, C4: 5, C5: 6, C6: 7, C7: 8, O: 9 };
  const input = fromSmiles(named("Scopolamine"));
  const out = layout2D(input);

  it("is drawn by its forms - the six-ring a lying chair, the five-ring an envelope seen from the side - the epoxide a small triangle on it", { timeout: 60_000 }, () => {
    expect(out).not.toEqual(layout2DWithoutForms(input));
    expect(formOf(out, [S.N, S.C1, S.C2, S.C3, S.C4, S.C5])).toBe("lying chair");
    expect(formOf(out, [S.N, S.C1, S.C7, S.C6, S.C5])).toBe("envelope from the side");
    const len = (p: number, q: number) => Math.hypot(out.x[q] - out.x[p], out.y[q] - out.y[p]);
    for (const [p, q] of [[S.C6, S.C7], [S.C7, S.O], [S.O, S.C6]]) {
      expect(len(p, q)).toBeGreaterThan(0.8);
      expect(len(p, q)).toBeLessThan(1.05);
    }
  });

  it("puts the epoxide's O on the face away from the three-carbon bridge, as the solid has it, in the drawing with its depth", () => {
    const at = (i: number) => [out.x[i], out.y[i], out.depth[i]!];
    const mid = [0, 1, 2].map((k) => (at(S.C6)[k] + at(S.C7)[k]) / 2);
    const toO = [0, 1, 2].map((k) => at(S.O)[k] - mid[k]);
    const toC3 = [0, 1, 2].map((k) => at(S.C3)[k] - mid[k]);
    expect(toO.reduce((t, v, k) => t + v * toC3[k], 0)).toBeLessThan(-0.5);
  });

  it("marks nothing on the cage, and reads back as given at every centre", () => {
    const cage = new Set(Object.values(S));
    expect(out.wedges.filter((w) => cage.has(w.from))).toEqual([]);
    expect(misreadCentres(input, out)).toEqual([]);
  });

  it("is the same whatever order its atoms come in", { timeout: 60_000 }, () => {
    const seen = asSeen(input, out);
    for (const seed of [104846, 209575, 314304]) {
      const other = shuffled(input, seed);
      expect(asSeen(other, layout2D(other)), `order ${seed}`).toBe(seen);
    }
  });
});

describe("aconitine the same whatever order its atoms come in", () => {
  it("in three other orders of its atoms, and from SMILES written from two other atoms", { timeout: 120_000 }, () => {
    const g = fromSmiles(ACONITINE);
    const seen = asSeen(g, layout2D(g));
    for (const seed of [104846, 209575, 314304]) {
      const other = shuffled(g, seed);
      expect(asSeen(other, layout2D(other)), `order ${seed}`).toBe(seen);
    }
    const atoms = g.atoms.map((at) => ({ el: at.el, hs: at.hs ?? 0, charge: at.charge, tetra: at.tetra }));
    const bonds = g.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order }));
    for (const start of [13, 33]) {
      const h = fromSmiles(smilesWritten(atoms as never, bonds, start).text);
      expect(asSeen(h, layout2D(h)), `from atom ${start}`).toBe(seen);
    }
  });
});

describe("aconitine's kin", () => {
  for (const [name, smiles] of [
    ["hypaconitine", HYPACONITINE],
    ["jesaconitine", JESACONITINE],
  ] as const) {
    it(`draws ${name} by its forms, every centre read back as given`, { timeout: 60_000 }, () => {
      const input = fromSmiles(smiles);
      const out = layout2D(input);
      expect(out).not.toEqual(layout2DWithoutForms(input));
      expect(out.wedges.map((w) => w.stereo).sort()).toEqual(["down", "down", "down", "up"]);
      expect(misreadCentres(input, out)).toEqual([]);
    });
  }

  it("draws aconitine with an acetate for its benzoate by its forms too: the system's solid is the same whatever hangs from it", { timeout: 60_000 }, () => {
    const input = fromSmiles(ACONITINE.replace("OC(=O)C7=CC=CC=C7", "OC(=O)C"));
    const out = layout2D(input);
    expect(out).not.toEqual(layout2DWithoutForms(input));
    expect(misreadCentres(input, out)).toEqual([]);
  });
});

describe("a hashed bond drawn as the page draws it (marksRead)", () => {
  // (C1 a centre, its O on hashes straight up; the app's default style: at 1 bond long the bond shows two hash marks by the O's label
  //  - the first, at the narrow end, a dot - and at 1.15, three)
  const mol = perceive(fromSmiles("C[C@@H](O)C"));
  const at = (up: number) =>
    new Map([
      [0, { x: -0.87, y: -0.5 }],
      [1, { x: 0, y: 0 }],
      [2, { x: 0, y: up }],
      [3, { x: 0.87, y: -0.5 }],
    ]);
  const faults = (up: number) => markFaults(mol, at(up), () => null, [{ from: 1, to: 2, stereo: "down" }]);
  it("is a fault with fewer than three marks by its label, and none with three", () => {
    expect(faults(1).map((f) => f.kind)).toEqual(["hashes that do not read: 2 marks by its label"]);
    expect(faults(1.15)).toEqual([]);
  });
});

describe("a wedge or hashes added by hand to a drawing in perspective", () => {
  // (a chair, a tropane and aconitine's cage as the layout draws them in perspective without forms; on each centre drawn with depth, a mark
  //  added by hand on its bond out of the ring - hashes where the group lies behind its ring atom, a wedge where it lies before it, as the
  //  drawing's depth says - and the drawing read as Meno reads a page: the configuration the SMILES gives, at every centre. The reader is
  //  left as it is, reading such a centre by its depth; a drawing by forms is what must read so, both with its depth and flat)
  const cases = [
    // (methyl beta-D-glucopyranoside, written by hand: C1 to C5 all centres of the chair, every group on it a heavy atom)
    ["methyl beta-D-glucopyranoside", "CO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", 5, true],
    // (cocaine: C2's ester and C3's benzoate on the tropane's ring)
    ["cocaine", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC", 2, false],
    // (aconitine: its centres in the solid that carry a group and no mark of the layout's own - how many, the drawing says)
    ["aconitine", ACONITINE, null, true],
  ] as const;
  for (const [name, smiles, marked, hashed] of cases) {
    it(`reads as given: ${name}`, { timeout: 60_000 }, () => {
      const input = fromSmiles(smiles);
      const out = layout2DWithoutForms(input);
      const atoms: DrawnAtom[] = input.atoms.map((at, i) => ({ x: out.x[i], y: out.y[i], el: at.el, hs: at.hs ?? 0, ...(out.depth[i] != null && out.solid[i] ? { z: out.depth[i]! } : {}), ...(out.solid[i] && at.tetra ? { centre: true } : {}) }));
      const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
      const behind = groupDepths(atoms, bonds);
      const wedges = input.atoms.flatMap((at, c) => {
        if (!at.tetra || out.depth[c] == null || out.wedges.some((w) => w.from === c)) return [];
        const g = input.bonds.flatMap(({ a, b, order }) => (order === 1 && (a === c || b === c) ? [a === c ? b : a] : [])).find((n) => out.depth[n] == null || !out.solid[n]);
        const z = g == null ? undefined : behind.get(g);
        return g == null || z == null || Math.abs(z - out.depth[c]!) < 1e-6 ? [] : [{ from: c, to: g, stereo: (z > out.depth[c]! ? "up" : "down") as "up" | "down" }];
      });
      if (marked != null) expect(wedges.length).toBe(marked);
      else expect(wedges.length).toBeGreaterThan(0);
      // (hashes among them: the chair's C4 OH and C5 CH2OH lie behind the ring as it is drawn)
      if (hashed) expect(wedges.some((w) => w.stereo === "down")).toBe(true);
      expect(misreadCentres(input, { ...out, wedges: [...out.wedges, ...wedges] })).toEqual([]);
    });
  }
});
