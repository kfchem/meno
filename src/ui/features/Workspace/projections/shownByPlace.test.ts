import { describe, expect, it } from "vitest";
import { cipInput, cipOf } from "../../../../lib/chem/cip/testdata/cipFrom";
import { identity } from "../../../../lib/chem/identity";
import { readStereo, sameConfiguration } from "../../../../lib/layout/drawn";
import { cleanUp } from "../chem/cleanUp";
import { drawnSmiles } from "../chem/drawnSmiles";
import { drawingOf, unsureOf } from "../chem/drawing";
import { addStroke, createWorkspaceDocument, deleteParts, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { measured } from "../../../../testing/timeouts";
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

  it("norbornane: exo on the side of the one-carbon bridge, endo on the other", () => {
    const cage = drawnFromSmiles(NORBORNANE);
    const [exo, endo] = sidesOf(cage, 0, 6).map((end) => methylTo(cage, 0, end));
    expect(isOneOf(exo, "C[C@H]1C[C@@H]2CC[C@H]1C2")).toBe(true);
    expect(isOneOf(endo, "C[C@@H]1C[C@@H]2CC[C@H]1C2")).toBe(true);
  });

  it("bicyclo[2.2.2]octane: a second methyl on the first's side of their ring is the cis, meso compound, on the other the trans", () => {
    const one = drawnFromSmiles("C[C@H]1CC2CCC1CC2");
    const [cis, trans] = sidesOf(one, 2, 0).map((end) => methylTo(one, 2, end));
    expect(letters(cis)).toBe("RS");
    expect(["RR", "SS"]).toContain(letters(trans));
    for (const m of [cis, trans]) expect(changed(one, m)).toBe(0);
  });

  it.each([
    ["2-methylbicyclo[3.2.1]octane's C4", METHYLOCTANE, 3],
    ["tropane's C3", TROPANE, 7],
    ["norbornane's C2", NORBORNANE, 0],
    ["2-methylbicyclo[2.2.2]octane's C3", "C[C@H]1CC2CCC1CC2", 2],
  ] as const)("led round %s, goes from one configuration to the other only through none, which is marked", (_, smiles, i) => {
    const cage = drawnFromSmiles(smiles);
    const c = cage.atoms[i];
    const first = centresOf(methylTo(cage, i, sidesOf(cage, i, (i + 3) % cage.atoms.length)[0])).get(i)!;
    // (by three degrees: the stretch where it is not said is four wide)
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
  }, measured(1500));

  it("leaves a centre that was open before, and mattered, open", () => {
    const open = drawnFromSmiles("CC1CCC2CCC1C2");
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
        expect([centresOf(m).has(i), unsureOf(m).said.get(c.id)]).toEqual([false, "No R or S: a plain bond at it does not show which of its two free positions it takes."]);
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
      // (drawn anew it is Meno's drawing, which says what it states with its wedges: the plain one open, with no mark)
      expect(await cleaned(out)).toEqual({ unsaid: 0, marks: 0, text: textOf(drawnSmiles(out)) });
      expect(await cleaned(marked[0])).toEqual({ unsaid: 0, marks: 0, text: textOf(drawnSmiles(marked[0])) });
    }
  }, measured(1500));

  it("says nothing of an atom between two cages, whose depth is only the drawing's", () => {
    const two = drawnFromSmiles("OC(C12CCC(CC1)CC2)C34CCC(CC3)CC4");
    expect(two.atoms[1].z).toBeDefined();
    expect(shownIn(methylTo(two, 3, sidesOf(two, 3, 1)[0]))).toEqual([3]);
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
