// A ring on a metal whose bold edge and whose kept depth say two things - on a page of version 0.1.37 that was turned over there, or its edge put
// on the ring's other side by hand - is the compound its page shows, and stays that one as it is turned over.
import { describe, expect, it, vi } from "vitest";
import { buildEditorModelFromRXN, moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { writeMolfile, writeRxnfile } from "../../../../lib/chem/molWriter";
import { depthAgainstEdge } from "../../../../lib/chem/perception/faceHands";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { readWorkspace } from "../utils/workspace";
import { cleanUp } from "./cleanUp";
import { forFlatReaders } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { sandwichPage } from "./testdata/olderSandwiches";
import { CASES, hands } from "./testdata/planarChiral";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const storeOf = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
};
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));
const over = (m: Model, axis: "vertical" | "horizontal") => {
  const store = storeOf(m);
  store.getState().turnOver(all(m), axis);
  return store.getState().model;
};
const round = (m: Model, degrees: number) => {
  const store = storeOf(m);
  store.getState().turnDrawn(all(m), (degrees * Math.PI) / 180);
  return store.getState().model;
};
const cleaned = async (m: Model) => {
  const store = storeOf(m);
  await cleanUp(store);
  return store.getState().model;
};
const filed = (m: Model) => moleculesToEditorModel(readMoleculesFromText(writeMolfile(forFlatReaders(m), { title: "x" }), "mol")).model as Model;
/** One of the page's two complexes: the atoms with these ids. */
const among = (m: Model, first: number, last: number): Model => ({ atoms: m.atoms.filter((a) => a.id >= first && a.id <= last), bonds: m.bonds.filter((b) => b.a >= first && b.a <= last) });
const FE = [1, 16] as const;
const CR = [32, 48] as const;
const opened = (as: "pasted" | "turned over", of: readonly [number, number]) => among(readWorkspace(sandwichPage(as))!.drawn as Model, ...of);
/** The edge drawn in front: the ring's bonds drawn bold and as wedges, each by its atoms, a wedge from its narrow end. */
const edge = (m: Model) =>
  m.bonds
    .flatMap((b) => (b.display === "bold" ? [`${Math.min(b.a, b.b)}=${Math.max(b.a, b.b)}`] : b.display === "wedge" ? [`${b.narrow}>${b.narrow === b.a ? b.b : b.a}`] : []))
    .sort()
    .join(" ");

/**
 * Worked out by hand, of each complex as it was pasted.
 * - The ferrocene: C3, at the back, seen from its CHO, from behind: the ring's C7 is to the left, the iron below, C4 to the right - against
 *   the clock: `O=C[C@]12`, its ring bond 1 to C7, 2 to the iron, the next atom C4.
 * - The arene: C34, at the right end, seen from its O, from the right: the ring's C39, further off, is to the right, the metal below, C35, in
 *   front, to the left - with the clock: `CO[C@@]12`.
 * Turned over in 0.1.37, each page shows the edge in front still, and so the other one of the two.
 * `front`, the edge as it is saved; `over`, as it is turned over: the ring's bonds behind before now bold, each wedge narrow at what is now
 * the further off.
 */
const KNOWN = [
  { name: "2-methylferrocenecarbaldehyde", of: FE, pasted: "O=C[C@]12", other: "O=C[C@@]12", front: "4>5 5=6 7>6 12>11 10=11 14>10", over: "5>4 3=4 3=7 6>7 11>12 12=13 13=14 10>14" },
  { name: "(o-methylanisole)Cr(CO)3", of: CR, pasted: "CO[C@@]12", other: "CO[C@]12", front: "34>35 35=36 37>36", over: "37>38 38=39 34>39" },
];
/** Bonds as `edge` lists them. */
const inOrder = (s: string) => s.split(" ").sort().join(" ");
const says = (m: Model, start: string) => expect(smilesToCopy(m).smiles.startsWith(start), `${smilesToCopy(m).smiles} starts with ${start}`).toBe(true);

describe("a complex on a page of version 0.1.37", () => {
  for (const { name, of, pasted, other, front, over: behind } of KNOWN)
    for (const as of ["pasted", "turned over"] as const)
      it(`is the compound its page shows, and is kept so: ${name}, ${as} there`, async () => {
        const m = opened(as, of);
        const start = as === "pasted" ? pasted : other;
        // (opened: every place, depth and edge as saved)
        const saved = JSON.parse(sandwichPage(as)) as Model;
        expect(m.atoms.map(({ id, x, y, z }) => ({ id, x, y, z }))).toEqual(among(saved, of[0], of[1]).atoms.map(({ id, x, y, z }) => ({ id, x, y, z })));
        expect(edge(m)).toBe(inOrder(front));
        says(m, start);
        for (const axis of ["vertical", "horizontal"] as const) {
          const once = over(m, axis);
          expect(edge(once)).toBe(inOrder(behind));
          says(once, start);
          const back = over(once, axis);
          expect(edge(back)).toBe(inOrder(front));
          says(back, start);
          says(await cleaned(once), start);
          says(filed(once), start);
          says(round(once, 180), start);
        }
        for (const p of [round(m, 180), round(m, 15), round(m, -90), await cleaned(m), filed(m)]) says(p, start);
      }, 60_000);

  it("and is written in a reaction's file as its page shows it", () => {
    for (const { of, other } of KNOWN) {
      const once = over(opened("turned over", of), "vertical");
      const text = writeRxnfile({ reactants: [forFlatReaders(once)], products: [forFlatReaders(once)], reagents: [] }, { title: "x" });
      const back = buildEditorModelFromRXN(text).model as Model;
      expect(smilesToCopy(back).smiles.split(".").filter((s) => s.startsWith(other))).toHaveLength(2);
    }
  });
});

describe("an edge put on the ring's other side by hand", () => {
  for (const { name, of, pasted, other } of KNOWN)
    for (const depth of ["its depth kept as it was pasted", "with no depth"])
      it(`is the edge in front, and the other one as it is turned over: ${name}, ${depth}`, async () => {
        const store = storeOf(opened("pasted", of));
        const kindOf = (kind: "single" | "bold", ids: number[]) => store.getState().setBondsKind(ids, kind);
        says(store.getState().model, pasted);
        // (the edge drawn plain by the bond menu, and one bond of the ring behind, or two of a five-ring, drawn bold)
        kindOf("single", of === FE ? [20, 21, 22] : [51, 52, 53]);
        kindOf("bold", of === FE ? [19, 23] : [55]);
        const now = store.getState().model;
        const m: Model = depth === "with no depth" ? { ...now, atoms: now.atoms.map(({ z: _z, ...a }) => a) } : now;
        says(m, other);
        for (const axis of ["vertical", "horizontal"] as const) {
          const once = over(m, axis);
          // (in front now what was in front as pasted)
          expect(once.bonds.find((b) => b.id === (of === FE ? 21 : 52))!.display).toBe("bold");
          expect(once.bonds.filter((b) => (of === FE ? [19, 23] : [55]).includes(b.id)).map((b) => b.display)).toEqual(of === FE ? [undefined, undefined] : [undefined]);
          says(once, other);
          says(over(once, axis), other);
          says(await cleaned(once), other);
        }
      }, 60_000);
});

describe("a ring whose depth says otherwise than its edge", () => {
  const style = styleOf(createWorkspaceDocument().getState().style);
  for (const [name, smiles] of CASES)
    it(`is turned over by its edge: ${name}`, async () => {
      const m = withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
      const against: Model = { ...m, atoms: m.atoms.map((a) => (a.z ? { ...a, z: -a.z } : a)) };
      expect(hands(against)).toBe(hands(m));
      for (const axis of ["vertical", "horizontal"] as const) {
        expect(edge(over(against, axis))).toBe(edge(over(m, axis)));
        expect(hands(over(against, axis))).toBe(hands(m));
      }
    }, 60_000);

  it("is told by the two together: neither with no edge drawn, no depth kept, or the edge at the ring's end", () => {
    // (a ring of six above its metal, atoms 0 to 5 round it, 0 and 1 its lower edge; 6 the metal)
    const flat = [[-0.5, 1.6], [0.5, 1.6], [1, 2], [0.5, 2.4], [-0.5, 2.4], [-1, 2], [0, 0]].map(([x, y]) => ({ x, y }));
    const deep = (way: number) => flat.map((p, i) => ({ ...p, z: way * [0.9, 0.9, 0, -0.9, -0.9, 0, 0][i] }));
    const ring = [0, 1, 2, 3, 4, 5];
    const front = [{ a: 0, b: 1, display: "bold" }];
    const told = (at: { x: number; y: number; z?: number }[], edges: { a: number; b: number; display: string }[]) => depthAgainstEdge(ring, 6, (i) => at[i], edges);
    expect(told(deep(1), front)).toBe(false);
    expect(told(deep(-1), front)).toBe(true);
    expect(told(deep(1), [{ a: 3, b: 4, display: "bold" }])).toBe(true);
    expect([told(deep(-1), []), told(flat, front)]).toEqual([false, false]);
    // (bold from one end of the ring to the other, along it: no face shown)
    expect(told(deep(-1), [{ a: 1, b: 2, display: "bold" }, { a: 2, b: 3, display: "bold" }])).toBe(false);
  });
});
