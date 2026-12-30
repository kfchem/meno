import { describe, expect, it } from "vitest";
import { cipInput, cipOf } from "../../../../lib/chem/cip/testdata/cipFrom";
import { identity } from "../../../../lib/chem/identity";
import { readStereo, sameConfiguration } from "../../../../lib/layout/drawn";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { cleanUp, laidOut } from "../chem/cleanUp";
import { drawnSmiles } from "../chem/drawnSmiles";
import { drawingOf, unsureOf } from "../chem/drawing";
import { addStroke, createWorkspaceDocument, deleteParts, emptyWorkspaceDocument, joinGroup, moveAtom, updateBond, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { startStroke, strokeTarget } from "../utils/stroke";
import { measured } from "../../../../testing/timeouts";
import { chairDrawing } from "./chair";
import { chairExtension } from "./extend";
import { chairFromFlat, withChair } from "./fromFlat";

// A methyl drawn by hand on a drawing with depth, and what the drawing then says: of the carbon it is put on, and of the centres it makes
// elsewhere. The known answers are the textbooks': two methyls equatorial are trans on neighbours of a cyclohexane and across it, cis one
// apart; tropane's axial methyl is where tropine's OH is, 3r, its equatorial one where pseudotropine's is, 3s; two methyls alike on
// bicyclo[3.2.1]octane's C2 and C4 are the meso compound; exo is the side of the one-carbon bridge.

type Point = { x: number; y: number };
const docOf = (model: Model): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), model, nextId: Math.max(...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) + 1 });
const centresOf = (m: Model) => {
  const d = drawingOf(m);
  return readStereo(d.atoms, d.bonds).tetra;
};
/** `m` with a methyl drawn from its atom `i` to `end`. */
const methylTo = (m: Model, i: number, end: Point): Model => addStroke(docOf(m), m.atoms[i].id, [end]).model;
/** Where a bond out of atom `i` goes at its place named `name`, as the pointer is led round the atom. */
function placeAt(m: Model, i: number, name: "axial" | "equatorial"): Point {
  const a = m.atoms[i];
  for (let deg = 0; deg < 360; deg += 5) {
    const to = chairExtension(m, a.id, { x: a.x + 3 * Math.cos((deg * Math.PI) / 180), y: a.y + 3 * Math.sin((deg * Math.PI) / 180) });
    if (to?.name === name) return to.end;
  }
  throw new Error(`no ${name} place at ${i}`);
}
const methyl = (m: Model, i: number, name: "axial" | "equatorial"): Model => methylTo(m, i, placeAt(m, i, name));
/** The two ends on the page of a bond out of the CH2 `i`, by its two bonds as they stand in space: the one on the side of atom `by` first. */
function sidesOf(m: Model, i: number, by: number): [Point, Point] {
  const at = (k: number) => [m.atoms[k].x, m.atoms[k].y, m.atoms[k].z ?? 0];
  const from = (p: number[], q: number[]) => p.map((v, k) => v - q[k]);
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
  const dot = (p: number[], q: number[]) => p.reduce((s, v, k) => s + v * q[k], 0);
  const c = at(i);
  const id = m.atoms[i].id;
  const [p, q] = m.bonds.filter((b) => b.a === id || b.b === id).map((b) => unit(from(at(m.atoms.findIndex((a) => a.id === (b.a === id ? b.b : b.a))), c)));
  const out = unit(p.map((v, k) => -v - q[k]));
  const across = unit([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]);
  const ends = [1, -1].map((s) => out.map((v, k) => 0.58 * v + 0.82 * s * across[k]));
  ends.sort((g, h) => dot(from(at(by), c), h) - dot(from(at(by), c), g));
  return ends.map((g) => ({ x: c[0] + 1.5 * g[0], y: c[1] + 1.5 * g[1] })) as [Point, Point];
}
/** The descriptors of the compound as Copy as SMILES writes it, in the alphabet's order. */
const letters = (m: Model) =>
  cipOf(drawnSmiles(m))
    .map((s) => s.split(":")[1])
    .sort()
    .join("");
const textOf = (smiles: string) => identity(cipInput(smiles)).text;
const mirrored = (smiles: string) => smiles.replace(/@@?/g, (c) => (c === "@" ? "@@" : "@"));
/** Whether the drawing is the compound of `smiles`, or its mirror image. */
const isOneOf = (m: Model, smiles: string) => [textOf(smiles), textOf(mirrored(smiles))].includes(textOf(drawnSmiles(m)));
/** How many centres `before` states that `after` states otherwise, or not at all. */
const changed = (before: Model, after: Model) => {
  const now = centresOf(after);
  return [...centresOf(before)].filter(([c, t]) => !now.has(c) || !sameConfiguration(now.get(c)!, t)).length;
};
/** The atom of `m` at the other end of bond `b` from `id`. */
const endOf = (m: Model, b: Model["bonds"][number], id: number) => m.atoms.find((a) => a.id === (b.a === id ? b.b : b.a))!;
/** The atoms said to show their configuration by their places. */
const shownIn = (m: Model) => m.atoms.flatMap((a, i) => (a.stereoCentre ? [i] : []));
/** What `m` is once cleaned up: how many atoms are still said to be shown by nothing, how many are marked, and the compound. */
async function cleaned(m: Model): Promise<{ unsaid: number; marks: number; text: string }> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("Open", (d) => ({ ...d, ...docOf(m) }));
  await cleanUp(store, null);
  const { model } = store.getState();
  return { unsaid: model.atoms.filter((a) => a.stereoCentre === false).length, marks: unsureOf(model).atoms.size, text: textOf(drawnSmiles(model)) };
}
const chairOf = (smiles: string, i: number): Model => {
  const flat = drawnFromSmiles(smiles);
  return withChair(flat, chairFromFlat(flat, flat.atoms[i].id) as Exclude<ReturnType<typeof chairFromFlat>, null | { refused: string }>);
};

const TROPANE = "CN1C2CCC1CCC2";
const OCTANE = "C1CC2CCC(C1)C2";
/** 2-Methylbicyclo[3.2.1]octane, its methyl equatorial. */
const METHYLOCTANE = "C[C@@H]1CC[C@@H]2CC[C@H]1C2";
const NORBORNANE = "C1CC2CCC1C2";
/** What the mark says of a centre whose group, drawn by hand, stands at a place with no word. */
const NO_PLACE = "No R or S: a plain bond at it does not show which of its two free positions it takes.";

describe("a methyl drawn by hand on a ring bound to a metal through all its atoms", () => {
  /** A ferrocene as Clean-up lays it, by its SMILES, each carbon of its rings stating the valence a file may give it, 4. */
  const laid = async (ring: string): Promise<Model> => {
    const m = await laidOut(drawnFromSmiles(`${ring}[Fe]23451678[CH]2[CH]1[CH]6[CH]7[CH]28`), styleOf(DEFAULT_STYLE_CHOICE));
    const held = new Set(m.bonds.flatMap((b) => b.endpoints ?? []));
    expect(held.size).toBe(10);
    return { ...m, atoms: m.atoms.map((a) => (held.has(a.id) ? { ...a, valence: 4 } : a)) };
  };

  it.each([
    ["ferrocene", "[CH]12[CH]3[CH]4[CH]5[CH]1", 0],
    // (two unlike groups: the ring's face has a hand, its carbons none)
    ["ferrocenecarbaldehyde, beside its CHO", "O=C[C]12[CH]3[CH]4[CH]5[CH]1", 3],
  ])("%s: its carbon is no tetrahedral centre, and has no mark, wherever the methyl is drawn", async (_, ring, i) => {
    const m = await laid(ring);
    for (let deg = 0; deg < 360; deg += 5) {
      const [x, y] = [m.atoms[i].x + 1.5 * Math.cos((deg * Math.PI) / 180), m.atoms[i].y + 1.5 * Math.sin((deg * Math.PI) / 180)];
      const w = methylTo(m, i, { x, y });
      expect([[...unsureOf(w).said.values()], centresOf(w).size], `${deg}`).toEqual([[], 0]);
    }
  });
});

describe("a methyl drawn by hand on a cage or a chair in space", () => {
  it.each([
    [2, "equatorial", ["RR", "SS"]],
    [2, "axial", ["RS"]],
    [3, "equatorial", ["RS"]],
    [3, "axial", ["RR", "SS"]],
    [4, "equatorial", ["rr"]],
    [4, "axial", ["ss"]],
  ] as const)("methylcyclohexane's chair, its methyl equatorial: on atom %i, %s", (i, place, said) => {
    const chair = chairOf("CC1CCCCC1", 1);
    expect(placeAt(chair, 1, "axial")).toBeDefined();
    expect(said).toContain(letters(methyl(chair, i, place)));
  });

  it.each([
    ["tropane", TROPANE],
    ["tropane, its bridgeheads given", "CN1[C@H]2CC[C@@H]1CCC2"],
  ])("%s: 3r where tropine's OH is, 3s where pseudotropine's is", (_, smiles) => {
    const cage = drawnFromSmiles(smiles);
    expect(letters(methyl(cage, 7, "axial"))).toBe("RSr");
    expect(letters(methyl(cage, 7, "equatorial"))).toBe("RSs");
    for (const place of ["axial", "equatorial"] as const) expect(changed(cage, methyl(cage, 7, place))).toBe(0);
  });

  it("bicyclo[3.2.1]octane: two methyls alike on C2 and C4 are the meso compound, one of each is not", () => {
    // (one methyl alone first: with it the bridgeheads matter, and are shown too)
    const bare = drawnFromSmiles(OCTANE);
    for (const place of ["axial", "equatorial"] as const) expect(letters(methyl(bare, 1, place))).toHaveLength(3);
    expect(textOf(drawnSmiles(methyl(bare, 1, "axial")))).not.toBe(textOf(drawnSmiles(methyl(bare, 1, "equatorial"))));
    expect(isOneOf(methyl(bare, 1, "equatorial"), METHYLOCTANE)).toBe(true);
    const cage = drawnFromSmiles(METHYLOCTANE);
    const [equatorial, axial] = [methyl(cage, 3, "equatorial"), methyl(cage, 3, "axial")];
    expect(letters(equatorial)).toBe("RRSS");
    expect(textOf(drawnSmiles(equatorial))).toBe(textOf(mirrored(drawnSmiles(equatorial))));
    expect(letters(axial)).toHaveLength(4);
    expect(textOf(drawnSmiles(axial))).not.toBe(textOf(mirrored(drawnSmiles(axial))));
    for (const m of [equatorial, axial]) expect([changed(cage, m), unsureOf(m).atoms.size]).toEqual([0, 0]);
  });

  it.each([
    ["norbornane's C2", NORBORNANE, 0, ["C[C@H]1C[C@@H]2CC[C@H]1C2", "C[C@@H]1C[C@@H]2CC[C@H]1C2"]],
    ["2-methylbicyclo[2.2.2]octane's C3", "C[C@H]1CC2CCC1CC2", 2, ["C[C@H]1[C@@H](C)C2CCC1CC2", "C[C@H]1[C@H](C)C2CCC1CC2"]],
  ] as const)("%s, whose places have no word: drawn at either of them it is open, and marked; so is one drawn again where Meno's own was; Meno's own drawing of either is read", (_, smiles, i, epimers) => {
    const cage = drawnFromSmiles(smiles);
    const places = sidesOf(cage, i, (i + 6) % cage.atoms.length);
    for (const end of places) {
      const m = methylTo(cage, i, end);
      expect([centresOf(m).has(i), [...unsureOf(m).said]]).toEqual([false, [[cage.atoms[i].id, NO_PLACE]]]);
      expect(changed(cage, m)).toBe(0);
    }
    const drawn = epimers.map((x) => drawnFromSmiles(x));
    expect(textOf(drawnSmiles(drawn[0]))).not.toBe(textOf(drawnSmiles(drawn[1])));
    drawn.forEach((m, k) => {
      expect([isOneOf(m, epimers[k]), unsureOf(m).atoms.size, m.atoms.filter((a) => a.stereoCentre === false).length]).toEqual([true, 0, 0]);
      const group = m.atoms.find((a) => m.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
      const c = endOf(m, m.bonds.find((b) => b.a === group.id || b.b === group.id)!, group.id);
      expect(c.stereoCentre).toBe(true);
      const again = addStroke(deleteParts(docOf(m), [group.id], []), c.id, [{ x: group.x, y: group.y }]).model;
      expect([again.atoms.find((a) => a.id === c.id)!.stereoCentre, unsureOf(again).said.get(c.id)]).toEqual([false, NO_PLACE]);
    });
  }, measured(600));

  it("is read where the pointer had a word, axial or equatorial, and nowhere else, all round every CH2 of cocaine, its mirror image, quinine, adamantane and tropane", () => {
    const seen = { read: 0, open: 0 };
    const COCAINE = "COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C";
    for (const smiles of [COCAINE, mirrored(COCAINE), "COc1ccc2nccc([C@@H](O)[C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)c2c1", "C1C2CC3CC1CC(C2)C3", TROPANE]) {
      const cage = drawnFromSmiles(smiles);
      drawingOf(cage).atoms.forEach((d, i) => {
        if (d.z == null || d.hs !== 2) return;
        const c = cage.atoms[i];
        for (let deg = 0; deg < 360; deg += 30) {
          const t = strokeTarget(cage, { ...startStroke("bond", c.id), free: true }, { x: c.x + 1.8 * Math.cos((deg * Math.PI) / 180), y: c.y + 1.8 * Math.sin((deg * Math.PI) / 180) }, 1.8);
          if (!t || t.atomId != null) continue;
          const m = methylTo(cage, i, t.end);
          if (m.atoms[i].stereoCentre == null) continue; // (adamantane's: no centre)
          const word = !!t.position;
          expect([centresOf(m).has(i), unsureOf(m).atoms.has(c.id)], `${smiles}, atom ${i}, ${deg}`).toEqual([word, !word]);
          seen[word ? "read" : "open"]++;
        }
      });
    }
    expect(seen.read).toBeGreaterThan(20);
    expect(seen.open).toBeGreaterThan(60);
  }, measured(2500));

  it("drawn half way between two places, open, and then dragged to one: read there, by its atom dragged or a selection moved; where there is no word, dragged as you like, open", () => {
    const cage = drawnFromSmiles(METHYLOCTANE);
    const c = cage.atoms[3];
    const [axial, equatorial] = (["axial", "equatorial"] as const).map((place) => placeAt(cage, 3, place));
    const way = (p: Point) => Math.atan2(p.y - c.y, p.x - c.x);
    const middle = Math.atan2(Math.sin(way(axial)) + Math.sin(way(equatorial)), Math.cos(way(axial)) + Math.cos(way(equatorial)));
    const between = methylTo(cage, 3, { x: c.x + 1.5 * Math.cos(middle + 0.1), y: c.y + 1.5 * Math.sin(middle + 0.1) });
    expect([centresOf(between).has(3), unsureOf(between).said.get(c.id)]).toEqual([false, NO_PLACE]);
    const group = between.atoms[between.atoms.length - 1];
    for (const [place, end] of [["axial", axial], ["equatorial", equatorial]] as const) {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      doc.edit("Open", (d) => ({ ...d, ...docOf(between) }));
      const [dragged, undone] = [() => store.getState().model, () => (doc.undo(), store.getState().model)];
      const same = (m: Model) => sameConfiguration(centresOf(m).get(3)!, centresOf(methyl(cage, 3, place)).get(3)!);
      store.getState().moveAtom(group.id, end.x, end.y);
      expect([same(dragged()), unsureOf(dragged()).atoms.size]).toEqual([true, 0]);
      expect(undone().atoms[3].stereoCentre).toBe(false);
      // (a selection's drag: as it goes, then let go - one step)
      store.getState().moveAtoms([{ id: group.id, x: end.x, y: end.y }], "drag");
      expect(dragged().atoms[3].stereoCentre).toBe(false);
      store.getState().settleMove("drag", [group.id]);
      expect([same(dragged()), unsureOf(dragged()).atoms.size]).toEqual([true, 0]);
      expect(undone().atoms[3].stereoCentre).toBe(false);
      // (the whole structure moved, its group at a place that has a word but not led there: nothing is asked)
      doc.edit("Open", (d) => ({ ...d, model: { ...methyl(cage, 3, place), atoms: methyl(cage, 3, place).atoms.map((a) => (a.id === c.id ? { ...a, stereoCentre: false } : a)) } }));
      const all = dragged().atoms.map((a) => a.id);
      store.getState().moveAtoms(dragged().atoms.map(({ id, x, y }) => ({ id, x: x + 5, y })), "all");
      store.getState().settleMove("all", all);
      expect(dragged().atoms[3].stereoCentre).toBe(false);
    }
    const open = methylTo(drawnFromSmiles(NORBORNANE), 0, { x: 9, y: 9 });
    const d = open.atoms[0];
    for (let deg = 0; deg < 360; deg += 45) expect(moveAtom(docOf(open), open.atoms[7].id, d.x + 1.5 * Math.cos((deg * Math.PI) / 180), d.y + 1.5 * Math.sin((deg * Math.PI) / 180)).model.atoms[0].stereoCentre).toBe(false);
  }, measured(600));

  it.each([
    ["2-methylbicyclo[3.2.1]octane's C4", METHYLOCTANE, 3],
    ["tropane's C3", TROPANE, 7],
  ] as const)("led round %s, goes from one configuration to the other only through none, which is marked", (_, smiles, i) => {
    const cage = drawnFromSmiles(smiles);
    const c = cage.atoms[i];
    const first = centresOf(methylTo(cage, i, sidesOf(cage, i, (i + 3) % cage.atoms.length)[0])).get(i)!;
    // (by three degrees: the two stretches where the pointer has no word are 24 wide or more)
    const read = Array.from({ length: 120 }, (_, k) => {
      const way = (k * Math.PI) / 60;
      const m = methylTo(cage, i, { x: c.x + 1.5 * Math.cos(way), y: c.y + 1.5 * Math.sin(way) });
      const own = centresOf(m).get(i);
      // (never open without the mark, nor marked where it is read; the cage's own centres as they were)
      expect([unsureOf(m).atoms.has(c.id), changed(cage, m)]).toEqual([!own, 0]);
      return !own ? "" : sameConfiguration(own, first) ? "one" : "other";
    });
    const runs = read.filter((x, k) => x !== read[(k + 119) % 120]);
    expect([...runs].sort()).toEqual(["", "", "one", "other"]);
    expect(read.filter((x) => !x).length).toBeGreaterThanOrEqual(16);
  }, measured(1500));

  it("leaves a centre that was open before, and mattered, open", () => {
    // (in space, as one drawn there by hand: its three centres left open)
    const given = drawnFromSmiles("C[C@H]1CC[C@@H]2CC[C@H]1C2");
    const open = { ...given, atoms: given.atoms.map((a, i) => ([1, 4, 7].includes(i) ? { ...a, stereoCentre: false } : a)) };
    const drawn = methyl(open, 3, "equatorial");
    expect([...centresOf(drawn).keys()]).toEqual([3]);
    expect(shownIn(drawn)).toEqual([3]);
    // (nor is one that a wedge says touched)
    const wedged = { ...open, bonds: open.bonds.map((b, k): Model["bonds"][number] => (k === 0 ? { ...b, stereo: "up", narrow: open.atoms[1].id } : b)) };
    expect(shownIn(methyl(wedged, 3, "equatorial"))).toEqual([3]);
    expect([...centresOf(methyl(wedged, 3, "equatorial")).keys()].sort()).toEqual([1, 3]);
  });

  it("2-methyladamantane's CH2s on the ring that looks flat: a second methyl on a plain bond is read nowhere, and marked; on a wedge or hashes it is", async () => {
    const cage = drawnFromSmiles("CC1C2CC3CC(C2)CC1C3");
    // (the two of them, by the rule Clean-up draws its wedges by; the others are on a lying chair or a boat)
    for (const i of [3, 7]) {
      const c = cage.atoms[i];
      const plain = Array.from({ length: 12 }, (_, k) => methylTo(cage, i, { x: c.x + 1.5 * Math.cos((k * Math.PI) / 6), y: c.y + 1.5 * Math.sin((k * Math.PI) / 6) }));
      for (const m of plain) {
        expect([centresOf(m).has(i), unsureOf(m).said.get(c.id)]).toEqual([false, NO_PLACE]);
        expect(changed(cage, m)).toBe(0);
      }
      // (the wedge out where there is most room, as Clean-up draws one)
      const ways = cage.bonds.flatMap((b) => (b.a === c.id ? [b.b] : b.b === c.id ? [b.a] : [])).map((id) => cage.atoms.find((a) => a.id === id)!).map((n) => Math.atan2(n.y - c.y, n.x - c.x));
      const room = Math.PI + Math.atan2(Math.sin(ways[0]) + Math.sin(ways[1]), Math.cos(ways[0]) + Math.cos(ways[1]));
      const out = methylTo(cage, i, { x: c.x + 1.5 * Math.cos(room), y: c.y + 1.5 * Math.sin(room) });
      const marked = (["up", "down"] as const).map((stereo) => ({ ...out, bonds: out.bonds.map((b, k, all) => (k === all.length - 1 ? { ...b, stereo, narrow: c.id } : b)) }));
      expect(sameConfiguration(...(marked.map((m) => centresOf(m).get(i)!) as [never, never]))).toBe(false);
      // (the first methyl's carbon, no centre till the second was there, on the same ring and as plain)
      for (const m of marked) expect([...unsureOf(m).atoms]).toEqual([cage.atoms[1].id]);
      // (drawn anew the plain ones are open still, and marked: the first methyl's carbon, and this one where no wedge says it)
      expect(await cleaned(out)).toEqual({ unsaid: 2, marks: 2, text: textOf(drawnSmiles(out)) });
      expect(await cleaned(marked[0])).toEqual({ unsaid: 1, marks: 1, text: textOf(drawnSmiles(marked[0])) });
    }
  }, measured(1500));

  it("an OH typed with an atom of a cage selected, and a C=O made C-OH by its bond's order, stand at no place: open, and marked; dragged to one, read there", () => {
    const [TROPINONE, NORCAMPHOR] = ["CN1[C@@H]2CC[C@H]1CC(=O)C2", "O=C1C[C@@H]2CC[C@H]1C2"];
    const typed = (smiles: string, i: number) => {
      const m = drawnFromSmiles(smiles);
      return [m, joinGroup(docOf(m), m.atoms[i].id, { atoms: [{ el: "O" }], bonds: [], attach: [0] }).model, i] as const;
    };
    const single = (smiles: string, i: number) => {
      const m = drawnFromSmiles(smiles);
      return [m, updateBond(docOf(m), m.bonds.find((b) => b.order === 2)!.id, { order: 1 }).model, i] as const;
    };
    const all = [typed(OCTANE, 1), typed(NORBORNANE, 0), typed(TROPANE, 7), single(TROPINONE, 7), single(NORCAMPHOR, 1), single("O=C1CN2CCC1CC2", 1)];
    for (const [before, m, i] of all) {
      expect([centresOf(m).has(i), [...unsureOf(m).said]], drawnSmiles(m)).toEqual([false, [[m.atoms[i].id, NO_PLACE]]]);
      expect(changed(before, m)).toBe(0);
    }
    // (typed on a bridgehead, which has one free place: read there)
    const head = typed(OCTANE, 2)[1];
    expect([head.atoms[2].stereoCentre, centresOf(head).has(2), unsureOf(head).atoms.size]).toEqual([true, true, 0]);
    // (made a C=O again, no centre, and nothing marked)
    const back = updateBond(docOf(all[3][1]), all[3][0].bonds.find((b) => b.order === 2)!.id, { order: 2 }).model;
    expect(unsureOf(back).atoms.size).toBe(0);
    const [cage, m] = all[2];
    for (const [place, said] of [["axial", "RSr"], ["equatorial", "RSs"]] as const) {
      const end = placeAt(cage, 7, place);
      const led = moveAtom(docOf(m), m.atoms[m.atoms.length - 1].id, end.x, end.y).model;
      expect([letters(led), unsureOf(led).atoms.size]).toEqual([said, 0]);
    }
  }, measured(400));

  it("a group typed on a cage's atom keeps what its own drawing says of its centres, and an atom of a chair the tool put down what the tool said", () => {
    const cage = drawnFromSmiles(NORBORNANE);
    // (norbornan-2-yl, its centres not given)
    const group = { atoms: cage.atoms.map(({ el }) => ({ el })), bonds: cage.bonds.map((b) => ({ a1: cage.atoms.findIndex((a) => a.id === b.a), a2: cage.atoms.findIndex((a) => a.id === b.b), order: b.order })), attach: [0] };
    const joined = joinGroup(docOf(cage), cage.atoms[0].id, group).model;
    expect(joined.atoms.filter((a) => a.z != null)).toHaveLength(14);
    expect(joined.atoms.filter((a) => a.stereoCentre === false).map((a) => a.id)).toEqual([cage.atoms[0].id]);
    const { atoms, bonds } = chairDrawing({ at: { x: 0, y: 0 }, form: 1, flip: false, firstId: 1, firstBondId: 100 });
    const one = methyl({ atoms, bonds }, 0, "equatorial");
    const two = joinGroup(docOf(one), one.atoms[3].id, { atoms: [{ el: "O" }], bonds: [], attach: [0] }).model;
    expect(two.atoms.filter((a) => a.stereoCentre != null).map((a) => a.stereoCentre)).toEqual(Array(6).fill(true));
  });

  it("says nothing of an atom between two cages, whose depth is only the drawing's", () => {
    const two = drawnFromSmiles("OC(C12CCC(CC1)CC2)C34CCC(CC3)CC4");
    expect(two.atoms[1].z).toBeDefined();
    const drawn = methylTo(two, 3, sidesOf(two, 3, 1)[0]);
    expect(drawn.atoms.flatMap((a, i) => (a.stereoCentre == null ? [] : [[i, a.stereoCentre]]))).toEqual([[3, false]]);
  });

  it("says nothing of a flat drawing, nor of a group that makes no centre", () => {
    const flat = drawnFromSmiles("CC1CCCCC1");
    expect(methylTo(flat, 3, { x: flat.atoms[3].x + 1.5, y: flat.atoms[3].y }).atoms.some((a) => a.stereoCentre)).toBe(false);
    // (methylcyclohexane from a bare chair: its carbon is no stereocentre)
    const bare = { ...chairOf("CC1CCCCC1", 1) };
    const ring = deleteParts(docOf(bare), [bare.atoms[0].id], []).model;
    expect(methyl({ ...ring, atoms: ring.atoms.map(({ stereoCentre: _, ...a }) => a) }, 3, "axial").atoms.some((a) => a.stereoCentre)).toBe(false);
  });

  it.each([
    ["axial", "axial", false],
    ["axial", "equatorial", true],
    ["equatorial", "axial", true],
    ["equatorial", "equatorial", true],
  ] as const)("a ring of four or five closed by hand over bicyclo[3.2.1]octane's C2 and C3, %s and %s: read %s", (first, second, read) => {
    const cage = drawnFromSmiles(OCTANE);
    const two = methyl(methyl(cage, 1, first), 0, second);
    const [p, q] = two.atoms.slice(-2);
    for (const between of [[], [{ x: (p.x + q.x) / 2 + 0.6, y: (p.y + q.y) / 2 + 0.9 }]]) {
      const closed = addStroke(docOf(two), p.id, [...between, { x: q.x, y: q.y, atomId: q.id }]).model;
      // (cis, or both equatorial: each end as it was. Both axial, half a turn apart, no such ring joins them: neither is read, and each is marked)
      expect([0, 1].map((c) => centresOf(closed).has(c))).toEqual([read, read]);
      expect([0, 1].map((c) => unsureOf(closed).atoms.has(closed.atoms[c].id))).toEqual([!read, !read]);
      expect(changed(two, closed)).toBe(read ? 0 : 2);
    }
  });

  it("is one step back, and deleted again leaves the atom no centre", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const cage = drawnFromSmiles(METHYLOCTANE);
    doc.edit("Open", (d) => ({ ...d, ...docOf(cage) }));
    const before = store.getState().model;
    const written = drawnSmiles(before);
    const got = store.getState().bondOut(cage.atoms[3].id, { x: 0, y: 0 })!;
    expect(centresOf(store.getState().model).has(3)).toBe(true);
    doc.undo();
    expect(store.getState().model).toEqual(before);
    doc.redo();
    doc.edit("Delete", (d) => deleteParts(d, [got], []));
    const after = store.getState().model;
    expect([centresOf(after).has(3), unsureOf(after).atoms.size, drawnSmiles(after)]).toEqual([false, 0, written]);
  });

  it("is kept by Clean-up", async () => {
    for (const place of ["axial", "equatorial"] as const) {
      const m = methyl(drawnFromSmiles(METHYLOCTANE), 3, place);
      expect((await cleaned(m)).text).toBe(textOf(drawnSmiles(m)));
    }
  });
});
