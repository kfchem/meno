import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { readRecord, recordText } from "./copyPaste";
import { readWorkspace, workspaceText } from "./workspace";
import { numbersItemsFor } from "./atomNumbersShown";
import { numbersShownOn } from "./atomNumbers";
import { menuOn3d } from "./menuOn3d";
import { menuScope } from "./menuScope";
import { drawnFromSmiles } from "./smilesDrawn";

// (a molecule in 3D of three atoms, the first mapped)
function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const m3d: Omit<Molecule3D, "id"> = {
    atoms: [
      { el: "C", x: 0, y: 0, z: 0, map: 1 },
      { el: "C", x: 1.5, y: 0, z: 0 },
      { el: "O", x: 2.2, y: 1.2, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
    ],
    at: { x: 30, y: 0 },
  };
  st().pasteModel({ atoms: [], bonds: [], molecules3d: [m3d] });
  return { doc, store, st, id: st().molecules3d[0].id };
}
const on = (m: Molecule3D) => [...numbersShownOn(m)];

describe("atom numbers on a molecule in 3D", () => {
  it("are shown on all of it, one undo step, and then offered to be hidden", () => {
    const { doc, st, id } = editor();
    const at = { kind: "molecule3d", id, selection: "none" as const };
    const got = numbersItemsFor(st(), at)!;
    expect(got.items.map((i) => i.name)).toEqual(["Show atom numbers"]);
    st().setAtomNumbers(got.items[0].of, true);
    expect(st().molecules3d[0].atomNumbers).toEqual({ kind: "order" });
    expect(doc.history().undoLabel).toBe("show atom numbers");
    expect(numbersItemsFor(st(), at)!.items[0].name).toBe("Hide atom numbers");
    doc.undo();
    expect(st().molecules3d[0].atomNumbers).toBeUndefined();
  });

  it("right-clicked on an atom, as the page does: on that atom alone, or on the atoms selected in the molecule", () => {
    const { store, st, id } = editor();
    /** A right press on atom `atom` of it, and the menu it opens: utils/menuOn3d. */
    const rightClick = (atom: number) => {
      st().setPressed3d({ id, atom, bond: null });
      const menu = menuOn3d(store, id);
      return numbersItemsFor(st(), menu);
    };
    // (pasted, it came in selected: let go)
    st().clearSel();
    // (one atom, not selected: it alone selected, the molecule not - and its own number)
    const one = rightClick(2)!;
    expect(st().chosen3d).toEqual({ id, atoms: [2], bonds: [] });
    expect(st().sel3d.size).toBe(0);
    expect(one.items.map((i) => i.name)).toEqual(["Show this atom's number"]);
    st().setAtomNumbers(one.items[0].of, true);
    expect(on(st().molecules3d[0])).toEqual([0, 0, 1]);
    // (three selected, right-clicked on one of them: those three)
    st().clearSel();
    for (const atom of [0, 1, 2]) st().chooseAtom3d(id, atom);
    const three = rightClick(1)!;
    expect(st().chosen3d).toEqual({ id, atoms: [0, 1, 2], bonds: [] });
    expect(three.items).toEqual([{ name: "Show these atoms' numbers", show: true, of: [{ id, atoms: [0, 1, 2] }], drawn: [] }]);
    st().setAtomNumbers(three.items[0].of, true);
    expect(st().molecules3d[0].atomNumbers).toEqual({ kind: "order" });
    // (some shown, one not: hidden as each is set)
    st().setAtomNumbers([{ id, atoms: [1] }], false);
    expect(st().molecules3d[0].atomNumbers).toEqual({ kind: "order", atoms: [0, 2] });
    // (the molecule right-clicked off its atoms: it selected, and all of it)
    st().setPressed3d({ id, atom: null, bond: null });
    const menu = menuOn3d(store, id);
    const whole = numbersItemsFor(st(), menu)!;
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toBeNull();
    expect(whole.items.map((i) => i.name)).toEqual(["Show atom numbers"]);
  });

  it("offer the atom map where the molecule has one, and keep the kind chosen", () => {
    const { st, id } = editor();
    const at = { kind: "molecule3d", id, selection: "none" as const };
    expect(numbersItemsFor(st(), at)!.kinds).toEqual([]);
    st().setAtomNumbers([{ id }], true);
    const kinds = numbersItemsFor(st(), at)!.kinds;
    expect(kinds.map((k) => [k.name, k.checked])).toEqual([
      ["Atom order", true],
      ["Atom map", false],
    ]);
    st().setAtomNumberKind(kinds[1].molecules, "map");
    expect(st().molecules3d[0].atomNumbers).toEqual({ kind: "map" });
  });

  it("are kept by the workspace's file and carried by a copy; a kind not known is not read", () => {
    const { st, id } = editor();
    st().setAtomNumbers([{ id, atoms: [2, 0] }], true);
    const ws = readWorkspace(workspaceText(st()))!;
    expect(ws.drawn.molecules3d?.[0].atomNumbers).toEqual({ kind: "order", atoms: [0, 2] });
    const ms = st().molecules3d.map(({ id: _id, ...m }) => m);
    expect(readRecord(recordText({ atoms: [], bonds: [], molecules3d: ms } as never))!.molecules3d?.[0].atomNumbers).toEqual({ kind: "order", atoms: [0, 2] });
    const odd = ms.map((m) => ({ ...m, atomNumbers: { kind: "roman" } }));
    expect(readRecord(recordText({ atoms: [], bonds: [], molecules3d: odd } as never))!.molecules3d?.[0].atomNumbers).toBeUndefined();
  });
});

describe("atom numbers on a drawing (docs/WORKSPACE.md, *Atom numbers*)", () => {
  // (ethanol drawn and pasted: selected whole, as pasted)
  function drawn() {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    st().pasteModel(drawnFromSmiles("CCO"));
    return { doc, st, ids: st().model.atoms.map((a) => a.id) };
  }
  const menuAt = (st: ReturnType<typeof drawn>["st"], id: number, selection: "none" | "here") => {
    const reach = selection === "here" ? menuScope(st(), "atom", id).menu : undefined;
    return numbersItemsFor(st(), { kind: "atom", id, selection, ...(reach ? { reach } : {}) });
  };

  it("are shown on a structure from its menu - all its atoms, its own order, the same numbers as 3D - in one undo step", () => {
    const { doc, st, ids } = drawn();
    expect(menuScope(st(), "atom", ids[0]).menu).toBe("structure");
    const got = menuAt(st, ids[0], "here")!;
    expect(got.items.map((i) => [i.name, i.drawn])).toEqual([["Show atom numbers", ids]]);
    expect(got.kinds).toEqual([]);
    st().setAtomNumbers(got.items[0].of, true, got.items[0].drawn);
    expect(st().model.atoms.map((a) => [a.numberShown, a.numberText?.base])).toEqual([["order", "1"], ["order", "2"], ["order", "3"]]);
    expect(doc.history().undoLabel).toBe("show atom numbers");
    // (and then offered hidden; the kinds it has - its own order, the locants of its name - in the row, the one shown checked)
    const now = menuAt(st, ids[0], "here")!;
    expect(now.items.map((i) => i.name)).toEqual(["Hide atom numbers"]);
    expect(now.kinds.map((k) => [k.name, k.checked])).toEqual([["Atom order", true], ["Locants", false]]);
    st().setAtomNumberKind(now.kinds[1].molecules, now.kinds[1].kind, now.kinds[1].drawn);
    expect(st().model.atoms.map((a) => a.numberText?.base ?? "")).toEqual(["2", "1", ""]);
    doc.undo();
    expect(st().model.atoms.map((a) => a.numberText?.base)).toEqual(["1", "2", "3"]);
  });

  it("right-clicked on one atom: on it alone, in its own words - and no row of kinds", () => {
    const { st, ids } = drawn();
    st().clearSel();
    const one = menuAt(st, ids[2], "none")!;
    expect(one.items.map((i) => [i.name, i.drawn])).toEqual([["Show this atom's number", [ids[2]]]]);
    st().setAtomNumbers(one.items[0].of, true, one.items[0].drawn);
    expect(st().model.atoms.map((a) => a.numberText?.base ?? "")).toEqual(["", "", "3"]);
    expect(menuAt(st, ids[2], "none")!.items.map((i) => i.name)).toEqual(["Hide this atom's number"]);
    expect(menuAt(st, ids[2], "none")!.kinds).toEqual([]);
  });

  it("are kept by the workspace's file as the kind each atom shows, written again as it opens; a kind not known is not read", () => {
    const { st, ids } = drawn();
    st().setAtomNumbers([], true, ids);
    const text = workspaceText(st());
    expect(JSON.parse(text).atoms.map((a: { numberShown?: string; numberText?: unknown }) => [a.numberShown, a.numberText ?? null])).toEqual([["order", null], ["order", null], ["order", null]]);
    const ws = readWorkspace(text)!;
    expect(ws.drawn.atoms.map((a) => a.numberShown)).toEqual(["order", "order", "order"]);
    const odd = readRecord(recordText({ atoms: st().model.atoms.map((a) => ({ ...a, numberShown: "roman" })), bonds: st().model.bonds } as never))!;
    expect(odd.atoms.map((a) => a.numberShown ?? null)).toEqual([null, null, null]);
  });
});
