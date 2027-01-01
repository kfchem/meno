import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { ACS_1996 } from "../../../lib/chem/style";
import { createWorkspaceDocument } from "./document";
import { drawingLayout } from "./fileActions";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "./layoutOptions";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Model } from "./store/types";
import { circlesToGive, ringKeyOf, ringsOf } from "./utils/rings";
import { drawnFromSmiles } from "./utils/smilesDrawn";

/** Which rings are offered a circle, one ring's drawn or taken off, and a ring kept its own when an atom of it is dropped on another (docs/EDITOR-2D.md, *Aromatic circles*). */
function page(...models: Model[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  for (const m of models) st().pasteModel(m);
  return { doc, st };
}
type Page = ReturnType<typeof page>;
const rings = (m: Model) => ringsOf(m).map((r) => r.key);
const offered = (m: Model) => circlesToGive(m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i]))), editorLayoutOptions(ACS_1996)).map((c) => c.key);
/** The rings drawn with a circle on the page, by key. */
const drawn = (p: Page) => (drawingLayout(p.st().model, p.st(), ACS_1996).layout.circles ?? []).flatMap((c) => c.key ?? []).sort();

/** `ring` with a metal bound to the middle of the ring `key` of it, the bond naming that ring's atoms. */
function bound(ring: Model, key: string): Model {
  const endpoints = key.split("-").map(Number);
  const of = ring.atoms.filter((a) => endpoints.includes(a.id));
  const middle = { x: of.reduce((t, a) => t + a.x, 0) / of.length, y: of.reduce((t, a) => t + a.y, 0) / of.length };
  return {
    atoms: [...ring.atoms, { id: 901, el: "*", r: 0.9, ...middle }, { id: 902, el: "Cr", r: 0.9, x: middle.x, y: middle.y - 3 }],
    bonds: [...ring.bonds, { id: 903, a: 902, b: 901, order: 1, coordination: true, endpoints, attach: "all", stereo: "none" }],
  };
}

describe("the rings offered a circle", () => {
  it("each aromatic ring of six: benzene's, pyridine's, biphenyl's two, cyclohexane's none", () => {
    for (const smiles of ["c1ccccc1", "c1ccncc1", "c1ccc(cc1)-c1ccccc1"]) {
      const m = drawnFromSmiles(smiles);
      expect(offered(m).sort(), smiles).toEqual(rings(m).sort());
    }
    expect(offered(drawnFromSmiles("C1CCCCC1"))).toEqual([]);
  });

  it("not one bound to a metal, which always has its own: none of a bound benzene, the free one of biphenyl's two", () => {
    const benzene = drawnFromSmiles("c1ccccc1");
    expect(offered(bound(benzene, rings(benzene)[0]))).toEqual([]);
    const biphenyl = drawnFromSmiles("c1ccc(cc1)-c1ccccc1");
    const [one, other] = rings(biphenyl);
    expect(offered(bound(biphenyl, one))).toEqual([other]);
    expect(offered(bound(biphenyl, other))).toEqual([one]);
  });
});

describe("one ring's circle, on a page saved with a circle in every aromatic ring", () => {
  it("is taken off alone, in one step, and drawn again alone; the page's other rings keep theirs", () => {
    const p = page(drawnFromSmiles("c1ccc(cc1)-c1ccccc1"));
    p.st().setAromaticEnabled(true);
    const [one, other] = rings(p.st().model);
    expect(drawn(p)).toEqual([one, other].sort());
    p.st().toggleRing(one);
    expect(drawn(p)).toEqual([other]);
    p.st().toggleRing(other);
    expect(drawn(p)).toEqual([]);
    p.st().toggleRing(one);
    expect(drawn(p)).toEqual([one]);
    for (let k = 0; k < 3; k++) p.doc.undo();
    expect(drawn(p)).toEqual([one, other].sort());
  });

  it("with one ring named beside the switch, as such a page could be saved, draws that one's alone: the other's is drawn beside it", () => {
    const p = page(drawnFromSmiles("c1ccc(cc1)-c1ccccc1"));
    const [one, other] = rings(p.st().model);
    p.doc.edit("open", (d) => ({ ...d, aromaticEnabled: true, aromaticRings: { [one]: true } }));
    expect(drawn(p)).toEqual([one]);
    p.st().toggleRing(other);
    expect(drawn(p)).toEqual([one, other].sort());
    p.st().toggleRing(one);
    expect(drawn(p)).toEqual([other]);
  });
});

describe("an atom of a ring dropped on another atom", () => {
  /** Benzene with a circle and a fill, and an ethane beside it; its first ring atom and the ethane's first. */
  function dropped() {
    const p = page(drawnFromSmiles("c1ccccc1"), drawnFromSmiles("CC"));
    const [key] = rings(p.st().model);
    p.st().toggleRing(key);
    p.st().fillRings([key], "#ffcc00");
    const ids = key.split("-").map(Number);
    return { p, key, ids, onto: p.st().model.atoms.find((a) => !ids.includes(a.id))!.id };
  }

  it("leaves the ring its circle and its fill, the atom dropped on in its place; undone and redone with the drop", () => {
    const { p, key, ids, onto } = dropped();
    p.st().replaceDraggedAtomWith(ids[0], onto);
    const now = ringKeyOf([...ids.slice(1), onto]);
    expect(rings(p.st().model)).toEqual([now]);
    expect([drawn(p), p.st().ringFills]).toEqual([[now], { [now]: "#ffcc00" }]);
    p.doc.undo();
    expect([drawn(p), p.st().ringFills]).toEqual([[key], { [key]: "#ffcc00" }]);
    p.doc.redo();
    expect([drawn(p), p.st().ringFills]).toEqual([[now], { [now]: "#ffcc00" }]);
  });

  it("an ethane's dropped on the ring leaves the ring as it was; a ring's own on the atom across it, no ring of six and none of its circle", () => {
    const { p, key, ids, onto } = dropped();
    p.st().replaceDraggedAtomWith(onto, ids[0]);
    expect([drawn(p), p.st().ringFills]).toEqual([[key], { [key]: "#ffcc00" }]);
    // (the atom across: the one no neighbour of the first)
    const near = (id: number) => p.st().model.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    const across = ids.find((id) => id !== ids[0] && !near(ids[0]).some((n) => n === id || near(n).includes(id)))!;
    p.st().replaceDraggedAtomWith(ids[0], across);
    expect(p.st().model.atoms.some((a) => a.id === ids[0])).toBe(false);
    expect([Object.keys(p.st().aromaticRings), p.st().ringFills]).toEqual([[], {}]);
  });
});
