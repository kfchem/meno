import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp, CleanUpSuperseded, PART_NOT_ALONE, PART_IN_PERSPECTIVE } from "./cleanUp";
import { partSelected } from "./partSelected";
import { stereoOf } from "./stereoOf";
import { sameStereo } from "./sameStereo";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import benchmark from "../../../../../scripts/layout/molecules.json";
import { chair } from "../../../../lib/layout/testdata/projections";
import { identityOfDrawn } from "./identityOf";
import { measured } from "../../../../testing/timeouts";

const k = NOMINAL_BOND_LENGTH;
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });

/** `input` drawn as the engine draws it, at the style's bond length: each atom's id its index and 1, each H it draws an atom of its own. */
function drawn(input: LayoutInput, at = { x: 0, y: 0 }, first = 1): Model {
  const out = layout2D(input);
  const atoms = input.atoms.map((a, i) => ({ ...atom(first + i, at.x + out.x[i] * k, at.y + out.y[i] * k, a.el), ...(a.charge ? { charge: a.charge } : {}) }));
  const bonds: Bond[] = input.bonds.map((b, i) => ({ id: first + 1000 + i, a: first + b.a, b: first + b.b, order: b.order as 1 | 2 | 3 }));
  const hOf = new Map<number, number>();
  for (const h of out.hydrogens) {
    const id = first + 500 + h.on;
    atoms.push(atom(id, at.x + h.at.x * k, at.y + h.at.y * k, "H"));
    bonds.push({ id: first + 2000 + h.on, a: first + h.on, b: id, order: 1 });
    hOf.set(h.on, id);
  }
  for (const w of out.wedges) {
    const to = w.to === -1 ? hOf.get(w.from)! : first + w.to;
    const i = bonds.findIndex((b) => (b.a === first + w.from && b.b === to) || (b.a === to && b.b === first + w.from));
    bonds[i] = { ...bonds[i], stereo: w.stereo, narrow: first + w.from };
  }
  return { atoms, bonds };
}

/** `m` with each of the atoms `ids` moved off its place, each its own way: drawn out of shape. */
function tangled(m: Model, ids: readonly number[]): Model {
  const off = new Set(ids);
  return { ...m, atoms: m.atoms.map((a, i) => (off.has(a.id) ? { ...a, x: a.x + 0.35 * k * Math.cos(2.1 * i), y: a.y + 0.3 * k * Math.sin(1.7 * i + 1) } : a)) };
}

/** `m` with the atom `id` moved half a bond to the right. */
const moved = (m: Model, id: number): Model => ({ ...m, atoms: m.atoms.map((a) => (a.id === id ? { ...a, x: a.x + 0.5 * k } : a)) });

/** A canvas holding `m`, the way a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 9000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

const place = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const length = (m: Model, a: number, b: number) => Math.hypot(place(m, a).x - place(m, b).x, place(m, a).y - place(m, b).y);
const angle = (m: Model, from: number, to: number) => Math.atan2(place(m, to).y - place(m, from).y, place(m, to).x - place(m, from).x);
const wedgesOf = (m: Model) => new Map(m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => [b.id, `${b.stereo}@${b.narrow}`]));

/** A drawing as a reader sees it, to the order test's rounding: each element where it is, each bond by its two places. */
function seen(m: Model): string[] {
  const at = (id: number) => `${(place(m, id).x / k).toFixed(4)},${(place(m, id).y / k).toFixed(4)}`;
  return [...m.atoms.map((a) => `${a.el}@${at(a.id)}`), ...m.bonds.map((b) => [at(b.a), at(b.b)].sort().join("-") + `:${b.order}:${b.stereo ?? ""}`)].sort();
}

/**
 * After Clean-up of `part` (ids, widened as Clean-up widens it): every atom outside it exactly where it was - an H on an atom of the
 * part goes with it - every bond outside it drawn exactly as it was, and the structure read back the same, centre for centre.
 */
function expectRestHeld(before: Model, after: Model, part: readonly number[]) {
  const widened = new Set(partSelected(before, new Set(before.atoms.map((a) => a.id)), part, []) ?? part);
  const onPart = (id: number) => before.bonds.some((b) => (b.a === id && widened.has(b.b)) || (b.b === id && widened.has(b.a)));
  const outside = (id: number) => !widened.has(id) && !(place(before, id).el === "H" && onPart(id));
  for (const a of before.atoms) if (outside(a.id)) expect([a.id, place(after, a.id).x, place(after, a.id).y, place(after, a.id).z]).toEqual([a.id, a.x, a.y, a.z]);
  for (const b of before.bonds) if (outside(b.a) && outside(b.b)) expect(after.bonds.find((x) => x.id === b.id)).toEqual(b);
  expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
}

/** Each part asked by its atoms (ids), cleaned up alone. */
async function cleanedPart(m: Model, ids: readonly number[], bonds: readonly number[] = []) {
  const c = canvas(m);
  await cleanUp(c.store, ids, CLEAN_UP_DEFAULTS, { part: { atoms: ids, bonds } });
  return { ...c, after: c.store.getState().model };
}

// cholesterol; its side chain C20 to C27 the SMILES's first eight atoms, the ring atom it hangs from the ninth
const CHOLESTEROL = "CC(C)CCC[C@@H](C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";

describe("Clean-up of a selected part", () => {
  it("draws a side chain tangled by hand to the standard, hanging from the rings, which do not move", async () => {
    const input = fromSmiles(CHOLESTEROL);
    const before = tangled(drawn(input), [1, 2, 3, 4, 5, 6, 7, 8].filter((id) => id !== 7));
    const chain = [1, 2, 3, 4, 5, 6, 7, 8];
    const { doc, after } = await cleanedPart(before, chain);
    expect(doc.history().undoDepth).toBe(1);
    const facts = factsOf(input);
    const ringAtoms = input.atoms.flatMap((_, i) => (facts.ringsAt[i].length ? [i + 1] : []));
    // every ring atom exactly where it was; each wedge of the rest away from the chain as it was
    for (const id of ringAtoms) expect([id, place(after, id).x, place(after, id).y]).toEqual([id, place(before, id).x, place(before, id).y]);
    const [w0, w1] = [wedgesOf(before), wedgesOf(after)];
    const join = 9;
    for (const [id, w] of w0) {
      const b = before.bonds.find((x) => x.id === id)!;
      if (b.narrow !== join && !chain.includes(b.narrow!)) expect(w1.get(id)).toBe(w);
    }
    // the chain at the standard length, each angle of its zigzag 120 degrees
    for (const b of after.bonds) if (chain.includes(b.a) && (chain.includes(b.b) || b.b === join)) expect(length(after, b.a, b.b)).toBeCloseTo(k, 6);
    for (const c of [2, 4, 5, 6, 7]) {
      const around = after.bonds.flatMap((b) => (b.a === c && place(after, b.b).el !== "H" ? [b.b] : b.b === c && place(after, b.a).el !== "H" ? [b.a] : []));
      const turns = around.map((o) => angle(after, c, o)).sort((p, q) => p - q);
      const gaps = turns.map((t, i) => (i + 1 < turns.length ? turns[i + 1] - t : turns[0] + 2 * Math.PI - t));
      for (const g of gaps) if (around.length === 3) expect(g).toBeCloseTo((2 * Math.PI) / 3, 6);
      if (around.length === 2) expect(Math.min(...gaps)).toBeCloseTo((2 * Math.PI) / 3, 6);
    }
    // the bond to the rings into the widest gap the rings leave at their atom
    const others = after.bonds.flatMap((b) => (b.a === join && b.b !== 7 && place(after, b.b).el !== "H" ? [b.b] : b.b === join && b.a !== 7 && place(after, b.a).el !== "H" ? [b.a] : []));
    const ts = others.map((o) => angle(before, join, o)).sort((p, q) => p - q);
    let widest = -1;
    let middle = 0;
    ts.forEach((t, i) => {
      const next = i + 1 < ts.length ? ts[i + 1] : ts[0] + 2 * Math.PI;
      if (next - t > widest) [widest, middle] = [next - t, t + (next - t) / 2];
    });
    const off = Math.abs(Math.atan2(Math.sin(angle(after, join, 7) - middle), Math.cos(angle(after, join, 7) - middle)));
    expect(off).toBeLessThan(1e-6);
    // the same compound
    expect(sameStereo(before, after)).toBe(true);
  });

  it("puts back every atom with one undo", async () => {
    const before = tangled(drawn(fromSmiles(CHOLESTEROL)), [1, 2, 3, 4, 5, 6]);
    const { doc, store, after } = await cleanedPart(before, [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(after).not.toEqual(before);
    doc.undo();
    expect(store.getState().model).toEqual(before);
  });

  it("moves nothing where the structure is changed while the part is laid out", async () => {
    const before = tangled(drawn(fromSmiles(CHOLESTEROL)), [1, 2, 3]);
    const { store } = canvas(before);
    const asked = cleanUp(store, [1, 2, 3, 4], CLEAN_UP_DEFAULTS, { part: { atoms: [1, 2, 3, 4], bonds: [] } });
    store.getState().deleteAtom(20);
    const edited = store.getState().model;
    expect(edited).not.toBe(before);
    await expect(asked).rejects.toBeInstanceOf(CleanUpSuperseded);
    expect(store.getState().model).toBe(edited);
  });

  for (const [what, smiles, ring, branches] of [
    ["1,4-dipropylbenzene", "CCCc1ccc(CCC)cc1", [4, 5, 6, 7, 11, 12], [[1, 2, 3], [8, 9, 10]]],
    ["a 1,4-disubstituted cyclohexane", "CCCC1CCC(CC)CC1", [4, 5, 6, 7, 10, 11], [[1, 2, 3], [8, 9]]],
  ] as const) {
    it(`redraws the ring of ${what} drawn out of shape between its chains, which do not move`, async () => {
      const before = tangled(drawn(fromSmiles(smiles)), ring);
      const { after } = await cleanedPart(before, [...ring]);
      // the ring regular
      const own = after.bonds.filter((b) => ring.includes(b.a as never) && ring.includes(b.b as never));
      for (const b of own) expect(length(after, b.a, b.b)).toBeCloseTo(k, 6);
      // each chain exactly where it was, its bond to the ring within a bond of the standard length
      expect(branches.flat().length).toBeGreaterThan(0);
      expectRestHeld(before, after, ring);
      for (const b of after.bonds) if (ring.includes(b.a as never) !== ring.includes(b.b as never) && place(after, b.a).el !== "H" && place(after, b.b).el !== "H") expect(Math.abs(length(after, b.a, b.b) - k)).toBeLessThanOrEqual(k);
    });
  }

  it("cleans the whole structure where the part widens to all of it, coordinate for coordinate as the whole Clean-up", async () => {
    const before = tangled(drawn(fromSmiles("c1ccc2ccccc2c1")), [1, 2]);
    expect(partSelected(before, new Set(before.atoms.map((a) => a.id)), [1, 2], [])).toBeNull();
    const { after } = await cleanedPart(before, [1, 2]);
    const whole = canvas(before);
    await cleanUp(whole.store, [1]);
    expect(after).toEqual(whole.store.getState().model);
  });

  it("cleans the whole structure, as before, where one atom or one bond of it is selected", async () => {
    const before = tangled(drawn(fromSmiles("CCCc1ccc(CCC)cc1")), [1, 2]);
    const whole = canvas(before);
    await cleanUp(whole.store, [1]);
    const bond = before.bonds.find((b) => b.a === 1 && b.b === 2)!;
    for (const [atoms, bonds] of [[[1], []], [[1, 2], [bond.id]], [[], [bond.id]]] as const) {
      const c = canvas(before);
      await cleanUp(c.store, atoms.length ? atoms : [1], CLEAN_UP_DEFAULTS, { part: { atoms, bonds } });
      expect(c.store.getState().model).toEqual(whole.store.getState().model);
    }
  });

  it("cleans a structure wholly selected whole and one partly selected by its part, in one step", async () => {
    const first = tangled(drawn(fromSmiles("CCCc1ccccc1")), [1, 2]);
    const second = tangled(drawn(fromSmiles("CCCc1ccc(CCC)cc1"), { x: 20 * k, y: 0 }, 101), [104, 105, 106]);
    const both: Model = { atoms: [...first.atoms, ...second.atoms], bonds: [...first.bonds, ...second.bonds] };
    const ring = [104, 105, 106, 107, 111, 112];
    const selected = [...first.atoms.map((a) => a.id), ...ring];
    const c = canvas(both);
    await cleanUp(c.store, selected, CLEAN_UP_DEFAULTS, { part: { atoms: selected, bonds: [] } });
    expect(c.doc.history().undoDepth).toBe(1);
    const after = c.store.getState().model;
    const alone = canvas(first);
    await cleanUp(alone.store, [1]);
    for (const a of alone.store.getState().model.atoms) expect(place(after, a.id)).toEqual(a);
    const part = await cleanedPart(both, ring);
    for (const a of second.atoms) expect(place(after, a.id)).toEqual(place(part.after, a.id));
  });

  it("keeps a chair put down in perspective as it lies and lays the chain on it onto it; the chair alone moves nothing, and says so", async () => {
    const d = chair({ 0: { place: "equatorial", el: "O", hs: 1 }, 1: { place: "equatorial", hs: 1, branches: 2 }, 4: "equatorial" });
    const model: Model = {
      atoms: d.atoms.map((a, i) => ({ ...atom(i + 1, a.x * k, a.y * k, a.el ?? "C"), ...(a.z != null ? { z: a.z * k } : {}), ...(a.centre ? { stereoCentre: true as const } : {}) })),
      bonds: d.bonds.map((b, i) => ({ id: 100 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
    };
    const ring = [1, 2, 3, 4, 5, 6];
    // (the isopropyl on the ring's second atom: what is reached from it away from the ring, its H's left out)
    const reach = new Set<number>([2]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const b of model.bonds)
        for (const [p, q] of [[b.a, b.b], [b.b, b.a]])
          if (reach.has(p) && !reach.has(q) && !ring.includes(q) && place(model, q).el === "C") {
            reach.add(q);
            grew = true;
          }
    }
    const chain = [...reach].filter((id) => id !== 2);
    expect(chain.length).toBe(3);
    const before = tangled(model, chain.slice(1));
    const { after } = await cleanedPart(before, [...ring, ...chain]);
    for (const id of ring) {
      const [was, now] = [place(before, id), place(after, id)];
      expect([now.x, now.y, now.z, !!now.stereoCentre]).toEqual([was.x, was.y, was.z, !!was.stereoCentre]);
    }
    for (const b of after.bonds) if (chain.includes(b.a) && chain.includes(b.b)) expect(length(after, b.a, b.b)).toBeCloseTo(k, 6);
    expect(identityOfDrawn(after).text).toBe(identityOfDrawn(before).text);
    // the chair alone
    const { store } = canvas(before);
    await expect(cleanUp(store, ring, CLEAN_UP_DEFAULTS, { part: { atoms: ring, bonds: [] } })).rejects.toThrow(`${PART_IN_PERSPECTIVE}.`);
    expect(store.getState().model).toEqual(before);
  });

  describe("moves nothing outside the part, and keeps the look of every bond outside it: the structure reads back the same", () => {
    const smilesOf = (name: string) => benchmark.molecules.find((m) => m.name === name)!.smiles!;
    // (the part: a ring system, by a test of its atoms and their neighbours)
    const ringWhere = (input: LayoutInput, test: (atoms: number[], around: (a: number) => number[]) => boolean) => {
      const facts = factsOf(input);
      const sys = facts.ringSystems.find((s) => test(s.atoms, (a) => [...facts.around[a]]))!;
      return sys.atoms.map((a) => a + 1);
    };
    const cases: [string, LayoutInput, (input: LayoutInput) => number[]][] = [
      // a sugar ring of erythromycin: the one carrying the dimethylamino group, the macrocycle and the other sugar on it
      ["erythromycin's desosamine", fromSmiles(smilesOf("Erythromycin")), (g) => ringWhere(g, (atoms, around) => atoms.length === 6 && atoms.some((a) => around(a).some((n) => g.atoms[n].el === "N")))],
      // the phenyl of paclitaxel's side chain on the carbon that bears the NH, a centre drawn with a wedge
      ["paclitaxel's side-chain phenyl", fromSmiles(smilesOf("Paclitaxel")), (g) => ringWhere(g, (atoms, around) => atoms.length === 6 && atoms.some((a) => around(a).some((c) => !atoms.includes(c) && around(c).some((n) => g.atoms[n].el === "N"))))],
      // a ring hanging by one bond
      ["a phenyl on a chain", fromSmiles("OCCCCc1ccccc1"), (g) => ringWhere(g, () => true)],
      // a ring of a fused system: the system is the part, the chain on it held
      ["a ring of cholesterol", fromSmiles(CHOLESTEROL), () => [10, 11, 12]],
      // a chain between two rings
      ["a chain between two rings", fromSmiles("c1ccccc1CC(C)CCc1ccccc1"), () => [7, 8, 9, 10, 11]],
    ];
    // (each structure a test of its own: one layout and one part cleaned per test)
    it.each(cases)("%s", async (_what, input, pick) => {
      const part = pick(input);
      // (one atom of the part moved by half a bond, so that the part is drawn afresh: a clean one is left as drawn - the first whose
      //  move leaves every configuration reading as drawn: a centre moved so that two of its bonds lie in line states none, and
      //  Clean-up leaves that structure as drawn)
      const clean = drawn(input);
      const before = part.map((id) => moved(clean, id)).find((m) => compared(stereoOf(clean), stereoOf(m)).length === 0)!;
      const { after } = await cleanedPart(before, part);
      expect(after).not.toEqual(before);
      expectRestHeld(before, after, part);
    }, measured(1_150));
  });

  it("puts back a part that is already clean: every atom of it where it was, every bond of it and to the rest as it looked", async () => {
    const smilesOf = (name: string) => benchmark.molecules.find((m) => m.name === name)!.smiles!;
    const sixRing = (g: LayoutInput, test: (atoms: number[], around: (a: number) => number[]) => boolean) => {
      const facts = factsOf(g);
      return facts.ringSystems.find((s) => s.atoms.length === 6 && test(s.atoms, (a) => [...facts.around[a]]))!.atoms.map((a) => a + 1);
    };
    const ery = fromSmiles(smilesOf("Erythromycin"));
    const tax = fromSmiles(smilesOf("Paclitaxel"));
    const desosamine = sixRing(ery, (atoms, around) => atoms.some((a) => around(a).some((n) => ery.atoms[n].el === "N")));
    const cases: [string, LayoutInput, number[]][] = [
      ["erythromycin's desosamine", ery, desosamine],
      ["erythromycin's cladinose", ery, sixRing(ery, (atoms, around) => atoms.some((a) => ery.atoms[a - 0].el === "O") && !atoms.some((a) => around(a).some((n) => ery.atoms[n].el === "N")))],
      ["a ring of cholesterol", fromSmiles(CHOLESTEROL), [10, 11, 12]],
      ["a phenyl on a chain", fromSmiles("OCCCCc1ccccc1"), [6, 7, 8, 9, 10, 11]],
      ["paclitaxel's side-chain phenyl", tax, sixRing(tax, (atoms, around) => atoms.some((a) => around(a).some((c) => !atoms.includes(c) && around(c).some((n) => tax.atoms[n].el === "N"))))],
    ];
    for (const [what, input, part] of cases) {
      const before = drawn(input);
      const { after } = await cleanedPart(before, part);
      const widened = new Set(partSelected(before, new Set(before.atoms.map((a) => a.id)), part, []) ?? part);
      for (const id of widened) {
        const [p, q] = [place(before, id), place(after, id)];
        expect([what, id, Math.abs(p.x - q.x) / k < 1e-6 && Math.abs(p.y - q.y) / k < 1e-6]).toEqual([what, id, true]);
      }
      for (const b of before.bonds) {
        if (!widened.has(b.a) && !widened.has(b.b)) continue;
        const now = after.bonds.find((x) => x.id === b.id);
        // (a bond to an H, or a wedge: their looks are held to the drawing as it was by the tests of a clean part left exactly as drawn)
        if (place(before, b.a).el === "H" || place(before, b.b).el === "H" || (b.stereo ?? "none") !== (now?.stereo ?? "none")) continue;
        expect([what, b.id, now?.order, now?.display]).toEqual([what, b.id, b.order, b.display]);
      }
      expectRestHeld(before, after, part);
    }
  });

  it("puts a ring spoiled by one atom moved back where the engine drew it", async () => {
    const ery = fromSmiles(benchmark.molecules.find((m) => m.name === "Erythromycin")!.smiles!);
    const facts = factsOf(ery);
    const ring = facts.ringSystems.find((s) => s.atoms.length === 6 && s.atoms.some((a) => facts.around[a].some((n) => ery.atoms[n].el === "N")))!.atoms.map((a) => a + 1);
    const clean = drawn(ery);
    const spoiled: Model = { ...clean, atoms: clean.atoms.map((a) => (a.id === ring[2] ? { ...a, x: a.x + 0.5 * k } : a)) };
    const { after } = await cleanedPart(spoiled, ring);
    for (const id of ring) {
      const [p, q] = [place(clean, id), place(after, id)];
      expect([id, Math.abs(p.x - q.x) / k < 1e-6 && Math.abs(p.y - q.y) / k < 1e-6]).toEqual([id, true]);
    }
    expectRestHeld(spoiled, after, ring);
  });

  it("draws a chain tangled between two rings as a zigzag, the rings unmoved", async () => {
    const before = tangled(drawn(fromSmiles("c1ccccc1CC(C)CCc1ccccc1")), [8, 9, 10]);
    const chain = [7, 8, 9, 10, 11];
    const { after } = await cleanedPart(before, chain);
    for (const b of after.bonds) if (chain.includes(b.a) && chain.includes(b.b)) expect(length(after, b.a, b.b)).toBeCloseTo(k, 6);
    expectRestHeld(before, after, chain);
  });

  // (each wedge from its narrow end - to an atom, or "H" to a drawn H - and each drawn H by the atom it is on: a drawing's stereo as a
  //  reader sees it, whatever ids its H's were given)
  const looks = (m: Model) => {
    const isH = (id: number) => place(m, id).el === "H";
    const wedges = m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => {
      const other = b.narrow === b.a ? b.b : b.a;
      return `${b.narrow}>${isH(other) ? "H" : other}:${b.stereo}`;
    });
    const hs = m.bonds.flatMap((b) => (isH(b.b) ? [b.a] : isH(b.a) ? [b.b] : []));
    return { wedges: wedges.sort(), hydrogensOn: hs.sort((p, q) => p - q) };
  };
  // (every atom but the H's where `clean` has it, and the same wedges and drawn H's)
  const expectDrawnAs = (after: Model, clean: Model) => {
    for (const a of clean.atoms) {
      if (a.el === "H") continue;
      const q = place(after, a.id);
      expect([a.id, Math.abs(a.x - q.x) / k < 1e-6 && Math.abs(a.y - q.y) / k < 1e-6]).toEqual([a.id, true]);
    }
    expect(looks(after)).toEqual(looks(clean));
  };
  // cholesterol's ring B (C5 to C10), the ring a chemist selects; the part widens to the whole ring system, C17 on its edge bonded to
  // C20 of the side chain, itself a centre with its own hashed methyl
  const RING_B = [16, 17, 18, 19, 20, 21];
  const [C17, C20] = [9, 7];

  it("leaves a clean ring system exactly as drawn: C17 keeps its hashed H and its bond to C20, a centre of the rest, stays plain", async () => {
    const before = drawn(fromSmiles(CHOLESTEROL));
    const bond = before.bonds.find((b) => (b.a === C17 && b.b === C20) || (b.a === C20 && b.b === C17))!;
    expect(bond.stereo).toBeUndefined();
    expect(looks(before).wedges).toContain(`${C17}>H:down`);
    const { after } = await cleanedPart(before, RING_B);
    // (put back where it was, the part is the drawing it was: every atom, every bond's look, every drawn H)
    expect(after).toEqual(before);
  });

  it("draws a ring system spoiled by one atom as the whole structure is laid out: every atom's place, every wedge and drawn H", async () => {
    const clean = drawn(fromSmiles(CHOLESTEROL));
    const spoiled = moved(clean, 18);
    const { after } = await cleanedPart(spoiled, RING_B);
    // (C17's H drawn, as the whole structure has it, not a wedge from C17 to C20: a bond between two centres stays plain)
    expectDrawnAs(after, clean);
    expectRestHeld(spoiled, after, RING_B);
  });

  // a cyclohexanol whose ring carbon beside the OH carries a butan-2-yl, a centre of its own outside the ring
  const BUTYL_CYCLOHEXANOL = "O[C@@H]1CCCC[C@H]1[C@@H](C)CC";
  const RING = [2, 3, 4, 5, 6, 7];
  // the side chain's centre, bonded to the ring
  const SIDE_CENTRE = 8;
  const wideAt = (m: Model, c: number) => looks(m).wedges.filter((w) => w.split(">")[1].startsWith(`${c}:`));

  it("gives a ring's centre beside a centre of the rest its wedges as the whole structure's layout does, never a wedge wide at that centre", async () => {
    const clean = drawn(fromSmiles(BUTYL_CYCLOHEXANOL));
    expect(wideAt(clean, SIDE_CENTRE)).toEqual([]);
    // clean: left exactly as drawn
    const put = await cleanedPart(clean, RING);
    expect(put.after).toEqual(clean);
    // one ring atom moved by half a bond: drawn back as the whole structure is drawn, the ring's centre showing its H
    const spoiled = moved(clean, 4);
    const { after } = await cleanedPart(spoiled, RING);
    expect(wideAt(after, SIDE_CENTRE)).toEqual([]);
    expectDrawnAs(after, clean);
    expectRestHeld(spoiled, after, RING);
  });

  for (const [what, smiles, part, words] of [
    ["joined to the rest by a double bond", "CC=C1CCCCC1", [3, 4, 5, 6, 7, 8], "it is joined to the rest by a double bond"],
    ["holding a metal", "CC[Zn]CC", [2, 3], "it holds a metal, whose surroundings are drawn as a whole"],
  ] as const) {
    it(`moves nothing where the part is ${what}, and says why`, async () => {
      const before = tangled(drawn(fromSmiles(smiles)), [...part]);
      const { store } = canvas(before);
      await expect(cleanUp(store, [...part], CLEAN_UP_DEFAULTS, { part: { atoms: part, bonds: [] } })).rejects.toThrow(`${PART_NOT_ALONE}${words}.`);
      expect(store.getState().model).toEqual(before);
    });
  }

  it("cleans two groups of a structure selected at once, in one step, nothing between them moved", async () => {
    // (4-tert-butylbenzotrifluoride: both groups fans, as in the whole structure's drawing)
    const input = fromSmiles("CC(C)(C)c1ccc(C(F)(F)F)cc1");
    const groups = [1, 2, 3, 4, 9, 10, 11, 12];
    const before = tangled(drawn(input), groups);
    const { doc, after } = await cleanedPart(before, groups);
    expect(doc.history().undoDepth).toBe(1);
    expectRestHeld(before, after, groups);
    for (const [centre, ends] of [[2, [1, 3, 4, 5]], [9, [8, 10, 11, 12]]] as const) {
      const ways = ends.map((e) => (angle(after, centre, e) * 180) / Math.PI).sort((p, q) => p - q);
      expect(ways.map((t, i) => Math.round((((ways[(i + 1) % 4] - t) % 360) + 360) % 360)).sort((p, q) => p - q)).toEqual([60, 60, 120, 120]);
    }
  });

  it("cleans a chain on a centre whose two phenyls are drawn in perspective, which stay as they lie", async () => {
    const input = fromSmiles("CCC(=O)C(CC(C)N(C)C)(c1ccccc1)c1ccccc1");
    const store = canvas(drawn(input)).store;
    await cleanUp(store, null);
    const model = store.getState().model;
    const deep = model.atoms.filter((a) => a.z != null).map((a) => a.id);
    expect(deep).toHaveLength(12);
    const chain = [6, 7, 8, 9, 10, 11];
    const before = tangled(model, chain);
    const { after } = await cleanedPart(before, chain);
    expectRestHeld(before, after, chain);
    for (const b of after.bonds) if (chain.includes(b.a) || chain.includes(b.b)) expect(length(after, b.a, b.b)).toBeCloseTo(k, 6);
  });

  it("draws the same part the same whatever order its atoms come in", async () => {
    const input = fromSmiles("CCCc1ccc(CCC)cc1");
    const before = tangled(drawn(input), [4, 5, 6, 7, 11, 12]);
    const ring = [4, 5, 6, 7, 11, 12];
    const { after: first } = await cleanedPart(before, ring);
    const n = before.atoms.length;
    for (let seed = 1; seed <= 30; seed++) {
      // (the atoms in another order, each with another id)
      let r = seed * 7919;
      const random = () => ((r = (r * 48271) % 2147483647) / 2147483647);
      const order = before.atoms.map((_, i) => i).sort(() => random() - 0.5);
      const idOf = new Map(order.map((i, j) => [before.atoms[i].id, 3000 + j * 7]));
      const m: Model = {
        atoms: order.map((i) => ({ ...before.atoms[i], id: idOf.get(before.atoms[i].id)! })),
        bonds: [...before.bonds].reverse().map((b) => ({ ...b, a: idOf.get(b.a)!, b: idOf.get(b.b)!, ...(b.narrow != null ? { narrow: idOf.get(b.narrow)! } : {}) })),
      };
      expect(m.atoms).toHaveLength(n);
      const { after } = await cleanedPart(m, ring.map((id) => idOf.get(id)!));
      // (as a reader sees it: each element where it is, each bond between two places, whatever its atoms are numbered)
      const [p, q] = [seen(after), seen(first)];
      expect([seed, p.filter((x) => !q.includes(x)), q.filter((x) => !p.includes(x))]).toEqual([seed, [], []]);
    }
  });
});
