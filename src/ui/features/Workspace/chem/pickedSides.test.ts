/**
 * The side a chemist picked for a double bond's second line, through *Turn over* (docs/EDITOR-2D.md; docs/LAYOUT-2D.md, *A double
 * bond's second line*): beside the same groups after it, whichever way the bond was drawn and whichever way it is turned over.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { doubleSideAuto } from "../utils/bondKinds";

const S = Math.sqrt(3) / 2;
const L = 1.8;
type Side = NonNullable<Bond["doubleMode"]>;

/** A model of atoms at (x, y) - in bonds - and bonds: atom k has id k + 1, bond k id 100 + k. */
const modelOf = (atoms: [number, number, string?][], bonds: [number, number, number?, Partial<Bond>?][]): Model => ({
  atoms: atoms.map(([x, y, el], k) => ({ id: k + 1, x: x * L, y: y * L, r: 0.9, el: el ?? "C" })),
  bonds: bonds.map(([a, b, order, more], k) => ({ id: 100 + k, a: a + 1, b: b + 1, order: (order ?? 1) as Bond["order"], ...more })),
});

function editor(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const select = (ids: Iterable<number>) => {
    const atoms = new Set(ids);
    st().setSel({ atoms, bonds: new Set(st().model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id)) });
  };
  return { doc, st, select };
}

/** Where the second line of bond `k` lies on the page: how far right of the bond's middle, and how far above it, as signs; null, centred. */
function lineAt(m: Model, k: number): { x: number; y: number } | null {
  const bond = m.bonds[k];
  const picked = bond.doubleMode ?? "auto";
  const side = picked === "auto" ? doubleSideAuto(bond, m.atoms, m.bonds) : picked;
  if (side === "center") return null;
  const [p, q] = [bond.a, bond.b].map((id) => m.atoms.find((a) => a.id === id)!);
  const s = side === "left" ? 1 : -1;
  return { x: -(q.y - p.y) * s, y: (q.x - p.x) * s };
}
/** Whether bond `k`'s second line lies on the side of the bond atom `id` is on. */
function beside(m: Model, k: number, id: number): boolean {
  const n = lineAt(m, k)!;
  const [p, r] = [m.bonds[k].a, id].map((x) => m.atoms.find((a) => a.id === x)!);
  return n.x * (r.x - p.x) + n.y * (r.y - p.y) > 0;
}

/** Cyclohexene, its double bond C1=C2, atom 4 across the ring. */
const RING = Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)] as [number, number]);
const ringBonds = (mode: Side, back: boolean): [number, number, number?, Partial<Bond>?][] => [
  back ? [1, 0, 2, { doubleMode: mode }] : [0, 1, 2, { doubleMode: mode }],
  ...([1, 2, 3, 4].map((i) => [i, i + 1]) as [number, number][]),
  [5, 0],
];
/** (E)-Pent-2-ene, the zigzag of five carbons, C2=C3: the methyl atom 1 and the ethyl atom 4 on its two sides. */
const PENTENE = Array.from({ length: 5 }, (_, i) => [i * S, i % 2 ? 0.5 : 0] as [number, number]);
const penteneBonds = (mode: Side, back: boolean): [number, number, number?, Partial<Bond>?][] => [[0, 1], back ? [2, 1, 2, { doubleMode: mode }] : [1, 2, 2, { doubleMode: mode }], [2, 3], [3, 4]];

describe("a side picked for a double bond's second line, turned over", () => {
  for (const axis of ["vertical", "horizontal"] as const)
    for (const back of [false, true])
      for (const mode of ["left", "right"] as const) {
        const how = `${axis === "vertical" ? "left to right" : "top to bottom"}, "${mode}" of a bond drawn ${back ? "from its second atom" : "from its first atom"}`;
        it(`stays beside the same groups, and is as it was turned over again: ${how}`, () => {
          for (const [atoms, bonds, k, group] of [
            [RING, ringBonds(mode, back), 0, 4],
            [PENTENE, penteneBonds(mode, back), 1, 4],
          ] as const) {
            const { doc, st, select } = editor(modelOf([...atoms], bonds));
            const was = beside(st().model, k, group);
            const drawn = st().model;
            select(drawn.atoms.map((a) => a.id));
            st().turnSelectionOver(axis);
            expect(doc.history().undoDepth).toBe(1);
            expect(st().model.bonds[k].doubleMode).toBe(mode === "left" ? "right" : "left");
            expect(beside(st().model, k, group)).toBe(was);
            st().turnSelectionOver(axis);
            expect(st().model.bonds).toEqual(drawn.bonds);
            expect(beside(st().model, k, group)).toBe(was);
            doc.undo();
            doc.undo();
            expect(st().model).toEqual(drawn);
          }
        });
      }

  it("a bond with no group beside it (ethylene) has its line where the mirror puts it", () => {
    for (const mode of ["left", "right"] as const) {
      const { st, select } = editor(modelOf([[0, 0], [S, 0.5]], [[0, 1, 2, { doubleMode: mode }]]));
      const n = lineAt(st().model, 0)!;
      select([1, 2]);
      st().turnSelectionOver("vertical");
      const m = lineAt(st().model, 0)!;
      expect([Math.sign(m.x), Math.sign(m.y)]).toEqual([-Math.sign(n.x), Math.sign(n.y)]);
    }
  });

  it("a middle picked stays the middle, and a bond whose side Meno chooses is given none", () => {
    for (const mode of ["center", "auto", undefined] as const) {
      const { st, select } = editor(modelOf(PENTENE, [[0, 1], [1, 2, 2, mode ? { doubleMode: mode } : {}], [2, 3], [3, 4]]));
      select([1, 2, 3, 4, 5]);
      st().turnSelectionOver("horizontal");
      expect(st().model.bonds[1].doubleMode).toBe(mode);
    }
  });

  it("part of a structure: the bond turned with its groups has it beside them; turned alone among groups that stay, on the side it was on; a bond not turned, as it is", () => {
    // (hexa-2,4-diene: C2=C3 turned with C1 and C4, C4=C5 with one end turned only)
    const six = Array.from({ length: 6 }, (_, i) => [i * S, i % 2 ? 0.5 : 0] as [number, number]);
    const bonds: [number, number, number?, Partial<Bond>?][] = [[0, 1], [1, 2, 2, { doubleMode: "left" }], [2, 3], [3, 4, 2, { doubleMode: "left" }], [4, 5]];
    const a = editor(modelOf(six, bonds));
    const was = beside(a.st().model, 1, 1);
    a.select([1, 2, 3, 4]);
    a.st().turnSelectionOver("horizontal");
    expect(beside(a.st().model, 1, 1)).toBe(was);
    expect(a.st().model.bonds[1].doubleMode).toBe("right");
    expect(a.st().model.bonds[3].doubleMode).toBe("left");
    // (2,3-dimethylbut-2-ene's double bond and nothing else, mirrored end for end: every methyl is on the side of it, as drawn, it was on)
    const four = editor(modelOf([[0, 0], [1, 0], [-0.5, S], [-0.5, -S], [1.5, S], [1.5, -S]], [[0, 1, 2, { doubleMode: "left" }], [0, 2], [0, 3], [1, 4], [1, 5]]));
    const line = lineAt(four.st().model, 0)!;
    four.st().turnOver(new Set([1, 2]), "vertical");
    expect(Math.sign(lineAt(four.st().model, 0)!.y)).toBe(Math.sign(line.y));
    // (mirrored along its own line, it does not move: nothing changed)
    const drawn = four.st().model;
    four.st().turnOver(new Set([1, 2]), "horizontal");
    expect(four.st().model).toEqual(drawn);
  });

  it("goes with the wedges turned over beside it: cyclohex-2-enol's OH a hash, the line outside the ring still outside", () => {
    const { st, select } = editor(modelOf([...RING, [1, -Math.sqrt(3), "O"]], [...ringBonds("right", false), [5, 6, 1, { stereo: "up" }]]));
    expect(beside(st().model, 0, 4)).toBe(false);
    select([1, 2, 3, 4, 5, 6, 7]);
    st().turnSelectionOver("vertical");
    expect(beside(st().model, 0, 4)).toBe(false);
    expect(st().model.bonds[6].stereo).toBe("down");
  });
});
