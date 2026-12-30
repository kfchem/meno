import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cipMarksOf } from "../chem/cipMarks";
import { cleanUp } from "../chem/cleanUp";
import { DRAWN_FLAT } from "../chem/cleanUpSaid";
import { identityOfDrawn } from "../chem/identityOf";
import { centredAt } from "../utils/copyPaste";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { measured } from "../../../../testing/timeouts";
import { chairFromFlat } from "./fromFlat";
import { flipOf } from "./flip";
import { fusableBonds, fusedOn, FUSE_WAYS } from "./fuse";
import { newmanDrawing } from "./newman";

// R and S, E and Z are shown only where the chemist asks (docs/EDITOR-2D.md, *R and S*): no projection tool shows them by itself - a chair,
// a Haworth ring, a Newman pair, a chair fused on, a flat ring drawn as a chair - and what the chemist asked for stays asked for through
// Flip chair, Fuse, Draw flat and Clean-up. Each drawing is made as the page makes it, through the store.

/** A page, its store and document; the flat drawing of `smiles` on it, if given. */
function page(smiles?: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  if (smiles) store.getState().pasteModel(drawnFromSmiles(smiles));
  return { doc, store, st: () => store.getState(), model: () => doc.getState().model };
}

/** The ids of the atoms showing their R or S, and the bonds their E or Z. */
const shown = (m: Model) => [...m.atoms.filter((a) => a.stereoShown), ...m.bonds.filter((b) => b.stereoShown)].map((x) => x.id);

/** The R or S on each atom given, as the page draws it: none where it is not asked for. */
const letters = (m: Model, ids: readonly number[]) => {
  const marks = cipMarksOf(m).centres;
  return ids.map((id) => marks.get(id) ?? null);
};

/** *Draw as chair* on the flat ring through the page's atom `ringAtom`, as its menu item runs it. */
function drawAsChair(p: ReturnType<typeof page>, ringAtom: number) {
  const made = chairFromFlat(p.model(), ringAtom);
  if (!made || "refused" in made) throw new Error(made ? made.refused : "not offered");
  expect(p.st().drawAsChair(made)).toBeNull();
}

describe("no projection tool shows R or S by itself", () => {
  it("Draw as chair on a flat beta-D-glucopyranose with its wedges: the chair states its five centres and shows none of their R and S", () => {
    // OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O, atoms in its order: C-5 is the 3rd, the ring O the 4th, C-1 the 5th, C-2 the 7th,
    // C-3 the 9th, C-4 the 11th
    const p = page("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O");
    const id = (n: number) => p.model().atoms[n - 1].id;
    expect(p.model().atoms.map((a) => a.el).join("")).toBe("OCCOCOCOCOCO");
    const was = identityOfDrawn(p.model()).text;
    drawAsChair(p, id(3));
    expect(p.model().atoms.filter((a) => a.z != null)).toHaveLength(6);
    expect(identityOfDrawn(p.model()).text).toBe(was);
    expect(p.model().atoms.filter((a) => a.stereoCentre).map((a) => a.id).sort((x, y) => x - y)).toEqual([3, 5, 7, 9, 11].map(id));
    expect(shown(p.model())).toEqual([]);
    expect(cipMarksOf(p.model()).centres.size).toBe(0);
    // (asked for - Show R/S on the five - the letters are beta-D-glucopyranose's own: C-1 R, C-2 R, C-3 S, C-4 S, C-5 R)
    const centres = [5, 7, 9, 11, 3].map(id);
    p.st().setStereoShown({ atoms: centres }, true);
    expect(letters(p.model(), centres)).toEqual(["R", "R", "S", "S", "R"]);
  }, measured(3000));

  it("the chair tool: six atoms, none showing R or S; nor once groups make two centres on it", () => {
    const p = page();
    p.st().putChair({ x: 0, y: 0 });
    expect(p.model().atoms).toHaveLength(6);
    expect(shown(p.model())).toEqual([]);
    // (a methyl led out of two neighbouring ring atoms by a double-click each, as the how-to page does: 1,2-dimethylcyclohexane)
    const { a, b } = p.model().bonds[0];
    expect(p.st().bondOut(a, { x: 0, y: 0 })).not.toBeNull();
    expect(p.st().bondOut(b, { x: 0, y: 0 })).not.toBeNull();
    expect(p.model().atoms).toHaveLength(8);
    expect(shown(p.model())).toEqual([]);
    expect(cipMarksOf(p.model()).centres.size).toBe(0);
    // (asked for, each shows one: both methyls equatorial, the trans compound - R and R, or S and S)
    p.st().setStereoShown({ atoms: [a, b] }, true);
    const [x, y] = letters(p.model(), [a, b]);
    expect(x).toMatch(/^[RS]$/);
    expect(y).toBe(x);
  });

  it("the Haworth tool, a ring of six and the ring of five in its place: none showing R or S", () => {
    const p = page();
    p.st().putHaworth({ x: 0, y: 0 });
    expect(p.model().atoms).toHaveLength(6);
    expect(shown(p.model())).toEqual([]);
    // (Quick Add opened on it again: the ring of five in its place)
    p.st().putHaworth({ x: 0, y: 0 });
    expect(p.model().atoms).toHaveLength(5);
    expect(shown(p.model())).toEqual([]);
  });

  it("the Newman tool, put down as Quick Add puts it: none showing R or S", () => {
    const p = page();
    const at = { x: 3, y: 4 };
    p.st().pasteModel(centredAt(newmanDrawing({ at, firstId: 1, firstBondId: 1 }), at));
    expect(p.model().atoms).toHaveLength(2);
    expect(shown(p.model())).toEqual([]);
  });

  it("Fuse a chair, each of the three ways on each bond of a chair the tool put down: none of the ten atoms showing R or S", () => {
    let fused = 0;
    for (const { how, name } of FUSE_WAYS) {
      const p = page();
      p.st().putChair({ x: 0, y: 0 });
      const all = () => new Set(p.model().atoms.map((a) => a.id));
      for (const bond of fusableBonds(p.model(), all())) {
        const made = fusedOn(p.model(), all(), bond, how);
        if (!made || "refused" in made) throw new Error(`${name} on ${bond}: ${made ? made.refused : "none"}`);
        p.st().addSolid(made.atoms, made.bonds, "fuse chair");
        expect(p.model().atoms, `${name} on ${bond}`).toHaveLength(10);
        expect(shown(p.model()), `${name} on ${bond}`).toEqual([]);
        fused++;
        p.doc.undo();
      }
    }
    expect(fused).toBe(18);
  });
});

describe("R and S the chemist asked for on a chair stay asked for", () => {
  // trans-1,2-dimethylcyclohexane, C[C@@H]1CCCC[C@H]1C: (1R,2R) by hand - at each ring CH the other ring CH > the ring CH2 > CH3 > H
  const SMILES = "C[C@@H]1CCCC[C@H]1C";

  /** The flat drawing drawn as a chair, both centres' R and S shown by the chemist; the two ring CH atoms' ids. */
  function asked() {
    const p = page(SMILES);
    const centres = [p.model().atoms[1].id, p.model().atoms[6].id];
    drawAsChair(p, centres[0]);
    expect(shown(p.model())).toEqual([]);
    p.st().setStereoShown({ atoms: centres }, true);
    expect(shown(p.model())).toEqual(centres);
    expect(letters(p.model(), centres)).toEqual(["R", "R"]);
    return { p, centres };
  }

  it("through Draw as chair: asked for on the flat drawing, shown on the chair", () => {
    const p = page(SMILES);
    const centres = [p.model().atoms[1].id, p.model().atoms[6].id];
    p.st().setStereoShown({ atoms: centres }, true);
    expect(letters(p.model(), centres)).toEqual(["R", "R"]);
    drawAsChair(p, centres[0]);
    expect(p.model().atoms.filter((a) => a.z != null)).toHaveLength(6);
    expect(shown(p.model())).toEqual(centres);
    expect(letters(p.model(), centres)).toEqual(["R", "R"]);
  }, measured(3000));

  it("through Flip chair, and Flip chair again", () => {
    const { p, centres } = asked();
    for (let k = 0; k < 2; k++) {
      const flip = flipOf(p.model(), new Set(p.model().atoms.map((a) => a.id)));
      if (!flip || !("moves" in flip)) throw new Error("not flipped");
      p.st().placeSolid(flip.moves, "flip chair");
      expect(shown(p.model()), `flip ${k + 1}`).toEqual(centres);
      expect(letters(p.model(), centres), `flip ${k + 1}`).toEqual(["R", "R"]);
    }
  }, measured(3000));

  it("through Fuse a chair trans: the first ring's two keep theirs, the four new atoms show none", () => {
    const { p, centres } = asked();
    const all = () => new Set(p.model().atoms.map((a) => a.id));
    // (a ring bond whose places the methyls leave free: the first the tool fuses on)
    const made = fusableBonds(p.model(), all())
      .map((bond) => fusedOn(p.model(), all(), bond, "trans"))
      .find((f) => f && !("refused" in f));
    if (!made || "refused" in made) throw new Error("not fused");
    p.st().addSolid(made.atoms, made.bonds, "fuse chair");
    expect(p.model().atoms).toHaveLength(12);
    expect(shown(p.model())).toEqual(centres);
  }, measured(3000));

  it("through Draw flat, and through Clean-up of the chair", async () => {
    const { p, centres } = asked();
    await cleanUp(p.store, null, DRAWN_FLAT);
    expect(p.model().atoms.every((a) => a.z == null)).toBe(true);
    expect(shown(p.model())).toEqual(centres);
    expect(letters(p.model(), centres)).toEqual(["R", "R"]);
    p.doc.undo();
    expect(p.model().atoms.filter((a) => a.z != null)).toHaveLength(6);
    await cleanUp(p.store, null);
    expect(p.model().atoms.filter((a) => a.z != null)).toHaveLength(6);
    expect(shown(p.model())).toEqual(centres);
    expect(letters(p.model(), centres)).toEqual(["R", "R"]);
  }, measured(5000));
});
