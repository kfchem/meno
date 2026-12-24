import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Bond, Model, Molecule3D } from "./store/types";
import { readRecord, recordText } from "./utils/copyPaste";
import { linkOf, signatureOf } from "./utils/drawnLink";
import { partTaken } from "./utils/partTaken";
import { drawnFromSmiles } from "./utils/smilesDrawn";

/** A page holding `model` and a molecule in 3D made from it, as it stands. */
function page(model: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().pasteModel(model);
  const drawn = st().model.atoms.filter((a) => a.el !== "*");
  const drawnFrom = drawn.map((a) => a.id);
  const made = { id: 1, at: { x: 9, y: 0 }, atoms: drawn.map((a) => ({ el: a.el, x: a.x, y: a.y, z: 0 })), bonds: [], frames: [], look: "secondary", drawnFrom, drawnAs: signatureOf(st().model, drawnFrom) };
  doc.edit("3D structure", (d) => ({ ...d, molecules3d: [made as unknown as Molecule3D], nextMolecule3dId: 2 }));
  return { doc, st };
}
const links = (p: ReturnType<typeof page>) => p.st().molecules3d.map((m) => linkOf(m, p.st().model));
/** All of the page, as the clipboard hands it over. */
const copied = (p: ReturnType<typeof page>) => {
  p.st().selectAll();
  return readRecord(recordText(partTaken(p.st())!.part))!;
};

/** Bis(benzene)chromium: the metal bound to the middle of each ring, each bond naming its ring's six atoms. */
function sandwich(): Model {
  const ring = drawnFromSmiles("c1ccccc1");
  const at = (first: number, dy: number) => ({
    atoms: ring.atoms.map((a) => ({ ...a, id: first + a.id, y: a.y + dy })),
    bonds: ring.bonds.map((b) => ({ ...b, id: first + b.id, a: first + b.a, b: first + b.b })),
  });
  const [over, under] = [at(100, 4), at(200, -4)];
  const metal = { id: 1, el: "Cr", x: 0, y: 0, r: 0.9 };
  const bound = (id: number, of: Model): Bond => ({ id: id + 1, a: 1, b: id, order: 1, coordination: true, endpoints: of.atoms.map((a) => a.id), attach: "all", stereo: "none" });
  const stars = [over, under].map((of, k) => ({ id: 300 + 10 * k, el: "*", r: 0.9, x: of.atoms.reduce((t, a) => t + a.x, 0) / 6, y: of.atoms.reduce((t, a) => t + a.y, 0) / 6 }));
  return { atoms: [metal, ...over.atoms, ...under.atoms, ...stars], bonds: [...over.bonds, ...under.bonds, bound(300, over), bound(310, under)] };
}

describe("a molecule in 3D, pasted with its drawing", () => {
  it.each([
    ["a metal bound to rings: bis(benzene)chromium", sandwich],
    ["a stereocentre: L-alanine", () => drawnFromSmiles("C[C@H](N)C(=O)O")],
    ["ethanol", () => drawnFromSmiles("CCO")],
  ])("is the pasted drawing's, unchanged - %s", (_said, model) => {
    const p = page(model());
    p.st().pasteModel(copied(p));
    expect(links(p)).toEqual(["live", "live"]);
    const [a, b] = p.st().molecules3d;
    expect(b.drawnFrom!.some((id) => a.drawnFrom!.includes(id))).toBe(false);
    expect(b.drawnFrom).toHaveLength(a.drawnFrom!.length);
  });

  it("one whose drawing had changed is still said to have", () => {
    const p = page(drawnFromSmiles("CCO"));
    p.doc.edit("change atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.el === "O" ? { ...a, el: "S" } : a)) } }));
    p.st().pasteModel(copied(p));
    expect(links(p)).toEqual(["changed", "changed"]);
  });
});
