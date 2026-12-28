import { describe, expect, it } from "vitest";
import type { Molecule3D } from "../store/types";
import { offerOrders } from "../chem/ordersOffered";
import { moleculeHandlers, sameMoleculeProps, type MoleculeHandlers } from "./moleculeHandlers";

function fakeStore() {
  const calls: unknown[][] = [];
  const state = {
    sel3d: new Set<number>([7]),
    setFrame3d: (...a: unknown[]) => void calls.push(["frame", ...a]),
    setMagnified3d: (...a: unknown[]) => void calls.push(["magnified", ...a]),
    risen3d: (...a: unknown[]) => void calls.push(["risen", ...a]),
    setHoveredAtom3d: (...a: unknown[]) => void calls.push(["hovered", ...a]),
    editMeasure3d: (...a: unknown[]) => void calls.push(["edit", ...a]),
    setMeasure3d: (...a: unknown[]) => (calls.push(["measure", ...a]), null),
    askPdfMenu: (...a: unknown[]) => void calls.push(["menu", ...a]),
  };
  return { calls, store: { getState: () => state as never } };
}

describe("a molecule's handlers", () => {
  it("are the same functions every time the molecules are drawn again", () => {
    const { store } = fakeStore();
    const kept = new Map<number, MoleculeHandlers>();
    const first = moleculeHandlers(kept, 3, store);
    const again = moleculeHandlers(kept, 3, store);
    expect(again).toBe(first);
    expect(again.onFrame).toBe(first.onFrame);
    expect(moleculeHandlers(kept, 4, store)).not.toBe(first);
  });

  it("act on their own molecule, through the store as it is when called", () => {
    const { calls, store } = fakeStore();
    const on = moleculeHandlers(new Map(), 3, store);
    on.onFrame(2);
    on.onHoverAtom(5);
    on.onRisen();
    on.onSetMeasure(1, 1.5);
    on.onEditDone();
    expect(calls).toEqual([["frame", 3, 2], ["hovered", 3, 5], ["risen", 3], ["edit", null], ["measure", 3, 1, 1.5], ["edit", null]]);
  });

  it("magnify it, or those selected with it", () => {
    const { calls, store } = fakeStore();
    moleculeHandlers(new Map(), 3, store).onMagnify(2, "g");
    moleculeHandlers(new Map(), 7, store).onMagnify(2, "g");
    expect(calls).toEqual([["magnified", [3], 2, "g"], ["magnified", [7], 2, "g"]]);
  });

  it("ask for its own menu where its mark is right-clicked, there", () => {
    const { calls, store } = fakeStore();
    moleculeHandlers(new Map(), 3, store).onMenu({ clientX: 40, clientY: 50 } as MouseEvent);
    expect(calls).toEqual([["menu", { id: 3, clientX: 40, clientY: 50, kind: "molecule3d" }]]);
  });

  it("take the orders read with a charge its file does not give, where there are any: its own, as its mark is pressed", () => {
    const m = { id: 3, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 0, y: 0 }, bondOrders: "unknown" } as Molecule3D;
    const changed: unknown[] = [];
    const store = { getState: () => ({ molecules3d: [m], changeMolecule3d: (label: string, id: number, by: (m: Molecule3D) => Molecule3D) => void changed.push([label, id, by(m).bondOrders]) }) as never };
    moleculeHandlers(new Map(), 3, store).onOrders();
    expect(changed).toEqual([]);
    offerOrders(m, [{ atoms: [0], charge: { read: -2, given: 0, radical: false }, give: (x) => ({ ...x, atoms: [{ ...x.atoms[0], charge: -2 }] }) }], ["Read with charge -2."]);
    moleculeHandlers(new Map(), 4, store).onOrders();
    moleculeHandlers(new Map(), 3, store).onOrders();
    expect(changed).toEqual([["set bond orders", 3, "perceived"]]);
  });
});

describe("whether a molecule is drawn again", () => {
  it("not where every prop is the same - its handlers, kept, among them", () => {
    const on = moleculeHandlers(new Map(), 3, fakeStore().store);
    const m = { id: 3 };
    const turn = [0, 0, 0, 1];
    const a = { m, turn, frame: 0, lit: 0, onFrame: on.onFrame, onHoverAtom: on.onHoverAtom };
    expect(sameMoleculeProps(a, { ...a })).toBe(true);
  });

  it("where any prop has changed, or one has come or gone", () => {
    const m = { id: 3 };
    const a: Record<string, unknown> = { m, frame: 0, onFrame: () => {} };
    expect(sameMoleculeProps(a, { ...a, frame: 1 })).toBe(false);
    expect(sameMoleculeProps(a, { ...a, m: { id: 3 } })).toBe(false);
    // (a new function each time, as the molecules were given before: always drawn again)
    expect(sameMoleculeProps(a, { ...a, onFrame: () => {} })).toBe(false);
    expect(sameMoleculeProps(a, { ...a, onMenu: () => {} })).toBe(false);
  });
});
