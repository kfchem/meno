import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { readMolfile } from "../../../lib/chem/ctfile";
import { ACS_1996 } from "../../../lib/chem/style";
import { drawnSmiles } from "./chem/drawnSmiles";
import { createWorkspaceDocument, schemeOf } from "./document";
import { drawingLayout, drawingSvg, drawnOf } from "./fileActions";
import { pictureItems, structurePicture } from "./picture";
import { structureInPicture } from "./structureInPicture";
import "../../../testing/exportingThere";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Drawn, Model } from "./store/types";
import { clipItems, readRecord, recordText } from "./utils/copyPaste";
import { partTaken } from "./utils/partTaken";
import { ringsOf } from "./utils/rings";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { readWorkspace, workspaceText } from "./utils/workspace";

/**
 * The circle of an aromatic ring (docs/EDITOR-2D.md, *Aromatic circles*) goes wherever its ring is copied whole: benzene with its circle,
 * naphthalene with one of its two, pyridine - through copy and paste, a copy dragged, undo and redo, another page, a saved workspace,
 * pictures and the record they carry - and is nothing a MOL file or a SMILES says, which hold the double bonds as they are.
 */
const NONE = { aromaticEnabled: false, aromaticRings: {} };

function page(smiles?: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  if (smiles) {
    st().pasteModel(drawnFromSmiles(smiles));
    st().clearSel();
  }
  return { doc, store, st };
}
type Page = ReturnType<typeof page>;

/** The keys of the page's rings, as they were drawn. */
const rings = (p: Page) => ringsOf(p.st().model).map((r) => r.key);
/** The rings the page has a circle in. */
const circled = (p: Page) => Object.entries(p.st().aromaticRings).flatMap(([k, on]) => (on ? [k] : []));
/** How many circles a picture of `drawn` shows, the page's own state beside it as given. */
const shown = (drawn: Drawn, state = NONE as Parameters<typeof drawingLayout>[1]) => drawingLayout(drawn, state, ACS_1996).layout.circles?.length ?? 0;
const copied = (p: Page, atoms?: Iterable<number>) => {
  if (atoms) p.store.setState((s) => ({ ...s, sel: { atoms: new Set(atoms), bonds: new Set<number>() } }));
  else p.st().selectAll();
  return partTaken(p.st())!.part;
};
/** As the clipboard hands it over. */
const throughRecord = (part: Drawn) => readRecord(recordText(part))!;
const orders = (m: Model) => m.bonds.map((b) => b.order).sort();
/** The middle of a ring, to a thousandth. */
const middle = (m: Model, key: string) => {
  const of = key.split("-").map((id) => m.atoms.find((a) => a.id === Number(id))!);
  return { x: of.reduce((t, a) => t + a.x, 0) / of.length, y: of.reduce((t, a) => t + a.y, 0) / of.length };
};

describe("a ring's circle, copied and pasted", () => {
  it("benzene's: on the ring pasted, by its own atoms, in the paste's one step - undone and redone with it - its double bonds as they were", () => {
    const p = page("c1ccccc1");
    const [first] = rings(p);
    p.st().toggleRing(first);
    // (drawn from what the page has a circle in, too, where the drawing given names none: its model alone)
    expect(shown(p.st().model, p.st())).toBe(1);
    const before = orders(p.st().model);
    expect(before).toEqual([1, 1, 1, 2, 2, 2]);
    p.st().pasteModel(throughRecord(copied(p)));
    const second = rings(p).find((k) => k !== first)!;
    expect(circled(p).sort()).toEqual([first, second].sort());
    expect(shown(drawnOf(p.st()))).toBe(2);
    expect(orders(p.st().model)).toEqual([...before, ...before].sort());
    p.doc.undo();
    expect(circled(p)).toEqual([first]);
    p.doc.redo();
    expect(circled(p).sort()).toEqual([first, second].sort());
  });

  it("naphthalene's one of two: on that ring of the copy and not on the other, on another page too", () => {
    const p = page("c1ccc2ccccc2c1");
    const [one, other] = rings(p);
    p.st().toggleRing(one);
    const q = page("CCO");
    q.st().pasteModel(throughRecord(copied(p)));
    expect(circled(q)).toHaveLength(1);
    expect(shown(drawnOf(q.st()))).toBe(1);
    // (the ring with it to the same side of the one without)
    const away = (m: Model, a: string, b: string) => [middle(m, a).x - middle(m, b).x, middle(m, a).y - middle(m, b).y];
    const [on] = circled(q);
    const off = rings(q).find((k) => k !== on)!;
    const [x, y] = away(q.st().model, on, off);
    const [x0, y0] = away(p.st().model, one, other);
    expect(x).toBeCloseTo(x0, 6);
    expect(y).toBeCloseTo(y0, 6);
  });

  it("pyridine's, a copy dragged - put down with no record between - as well", () => {
    const p = page("c1ccncc1");
    p.st().toggleRing(rings(p)[0]);
    p.st().pasteModel(copied(p), undefined, "copy-1");
    expect(circled(p)).toHaveLength(2);
    expect(shown(drawnOf(p.st()))).toBe(2);
  });

  it("a ring copied in part has none, nor the part of naphthalene whose own ring has none", () => {
    const p = page("c1ccc2ccccc2c1");
    const [one, other] = rings(p);
    p.st().toggleRing(one);
    const ids = one.split("-").map(Number);
    expect(copied(p, ids).aromaticRings).toEqual({ [one]: true });
    expect(copied(p, ids.slice(1)).aromaticRings).toBeUndefined();
    expect(copied(p, other.split("-").map(Number)).aromaticRings).toBeUndefined();
  });

  it("one turned off again is not copied", () => {
    const p = page("c1ccccc1");
    p.st().toggleRing(rings(p)[0]);
    p.st().toggleRing(rings(p)[0]);
    expect(copied(p).aromaticRings).toBeUndefined();
  });

  it("leaves the rings of the page it is pasted on as they were", () => {
    const p = page("c1ccccc1");
    p.st().toggleRing(rings(p)[0]);
    const part = throughRecord(copied(p));
    const q = page("c1ccc(cc1)-c1ccccc1");
    const [with1, without] = rings(q);
    q.st().toggleRing(with1);
    q.st().pasteModel(part);
    expect(circled(q)).toHaveLength(2);
    expect(circled(q)).toContain(with1);
    expect(circled(q)).not.toContain(without);
  });
});

describe("on a page that gives every aromatic ring its circle", () => {
  it("each ring copied has its own, wherever it is pasted; one pasted there names none, which would take the others' off", () => {
    const p = page("c1ccc(cc1)-c1ccccc1");
    p.st().toggleAromatic();
    const part = throughRecord(copied(p));
    expect(Object.keys(part.aromaticRings!).sort()).toEqual(rings(p).sort());
    const q = page("c1ccccc1");
    q.st().pasteModel(part);
    expect(circled(q)).toHaveLength(2);
    expect(shown(drawnOf(q.st()))).toBe(2);
    p.st().pasteModel(part);
    expect(circled(p)).toEqual([]);
    expect(shown(drawnOf(p.st()), p.st())).toBe(4);
  });
});

describe("a ring's circle, saved, opened and drawn", () => {
  it("is in the workspace saved and opened, and goes on with a copy made there", () => {
    const p = page("c1ccc2ccccc2c1");
    const [one] = rings(p);
    p.st().toggleRing(one);
    const q = page();
    q.st().openWorkspace(readWorkspace(workspaceText(p.st()))!);
    expect(circled(q)).toEqual([one]);
    q.st().pasteModel(throughRecord(copied(q)));
    expect(circled(q)).toHaveLength(2);
  });

  it("is in the structure opened again from a document that holds it", () => {
    const p = page("c1ccncc1");
    p.st().toggleRing(rings(p)[0]);
    const record = throughRecord(drawnOf(p.st()));
    const q = page();
    q.st().openModel(record, schemeOf(record));
    expect(circled(q)).toEqual(rings(q));
    expect(shown(drawnOf(q.st()))).toBe(1);
  });

  it("is drawn in a picture of the copy, whatever page it is drawn from, and is in the record the picture carries", async () => {
    const p = page("c1ccccc1");
    const plain = drawingSvg(copied(p), NONE, ACS_1996);
    p.st().toggleRing(rings(p)[0]);
    const part = throughRecord(copied(p));
    const svg = drawingSvg(part, NONE, ACS_1996);
    expect(svg).not.toBe(plain);
    expect(svg).toBe(drawingSvg(part, p.st(), ACS_1996));
    // (the picture a document keeps, and the one a copy puts on the clipboard for slides)
    const { record, layout } = await structurePicture(part, NONE, ACS_1996);
    expect(layout.circles).toHaveLength(1);
    expect(readRecord(record)!.aromaticRings).toEqual(part.aromaticRings);
    const [item] = await pictureItems(part, NONE, ACS_1996, new Set(["gvml"] as const));
    expect((await structureInPicture(item))!.aromaticRings).toEqual(part.aromaticRings);
  });
});

describe("a ring's circle, in what other programs read", () => {
  it("is nothing a MOL file or a SMILES says: the same text with it and without, its double bonds as drawn, none of them aromatic", () => {
    for (const [smiles, doubles] of [["c1ccccc1", 3], ["c1ccc2ccccc2c1", 5], ["c1ccncc1", 3]] as const) {
      const p = page(smiles);
      const mol = (part: Drawn) => clipItems(part).find((i) => i.flavor === "mol")!.text!;
      const [plain, written] = [mol(copied(p)), drawnSmiles(copied(p))];
      p.st().toggleRing(rings(p)[0]);
      const part = copied(p);
      expect(mol(part), smiles).toBe(plain);
      expect(drawnSmiles(part), smiles).toBe(written);
      const { bonds } = readMolfile(mol(part))!;
      expect(bonds.filter((b) => b.type === 2), smiles).toHaveLength(doubles);
      expect(bonds.every((b) => b.type === 1 || b.type === 2), smiles).toBe(true);
    }
  });
});

describe("a ring's circle in a record, as it reads", () => {
  it("only true, and only of a ring of its atoms", () => {
    const p = page("c1ccccc1");
    const [key] = rings(p);
    const data = JSON.parse(recordText(copied(p))) as Record<string, unknown>;
    const read = (aromaticRings: unknown) => readRecord(JSON.stringify({ ...data, aromaticRings }))!.aromaticRings;
    expect(read({ [key]: true })).toEqual({ [key]: true });
    for (const wrong of [{ [key]: false }, { [key]: "yes" }, { "901-902-903": true }, { "1": true }, { "": true }, null, 3, "x", [true]]) expect(read(wrong), JSON.stringify(wrong)).toBeUndefined();
  });
});
