// Compounds typed one after another at one height have their rings level (docs/EDITOR-2D.md, *Quick Add*): across, the middle of a compound's box
// is at the point asked for; in height, the middle of its ring or rings is. One with no ring, and a drawing with more in it than compounds: its box's.
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Atom, Drawn, Model } from "../store/types";
import { cycleThings } from "./cycles";
import { centredAt, levelAt } from "./copyPaste";
import { putDownFound, putDownGroup, putDownSmiles } from "./quickAddSmiles";
import { groupRead } from "./grow";
import { ringsOf } from "./rings";
import { drawnFromSmiles } from "./smilesDrawn";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  /** What `put` puts down for a Quick Add opened at `at`. */
  const came = (at: { x: number; y: number }, put: (asked: NonNullable<ReturnType<typeof st>["quickAdd"]>) => unknown): Model => {
    const had = new Set(st().model.atoms.map((a) => a.id));
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 } });
    put(st().quickAdd!);
    const atoms = st().model.atoms.filter((a) => !had.has(a.id));
    const ids = new Set(atoms.map((a) => a.id));
    return { atoms, bonds: st().model.bonds.filter((b) => ids.has(b.a)) };
  };
  return { store, st, came, typed: (smiles: string, at: { x: number; y: number }) => came(at, (asked) => putDownSmiles(store, asked, drawnFromSmiles(smiles))) };
}
const middleOf = (atoms: readonly Atom[]) => {
  const [xs, ys] = [atoms.map((a) => a.x), atoms.map((a) => a.y)];
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
};
const ringAtoms = (m: Model) => {
  const ids = new Set(ringsOf(m).flatMap((r) => r.ids));
  return m.atoms.filter((a) => ids.has(a.id));
};
const O_CRESOL = "Cc1ccccc1O";
const METHYL_SALICYLATE = "COC(=O)c1ccccc1O";
const ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O";

describe("compounds typed at one height", () => {
  it("have their rings level there, each one's box about the point across: o-cresol, methyl salicylate, aspirin", () => {
    const { typed } = page();
    const off: number[] = [];
    [O_CRESOL, METHYL_SALICYLATE, ASPIRIN].forEach((smiles, i) => {
      const at = { x: i * 20 * B, y: 3 };
      const m = typed(smiles, at);
      expect(middleOf(ringAtoms(m)).y, smiles).toBeCloseTo(at.y, 9);
      expect(middleOf(m.atoms).x, smiles).toBeCloseTo(at.x, 9);
      off.push(Math.abs(middleOf(m.atoms).y - at.y) / B);
    });
    // (and that is not where the middles of their boxes would have put them)
    expect(Math.max(...off)).toBeGreaterThan(0.25);
  });

  it("of several rings, the box round all their atoms is there", () => {
    const m = page().typed("CCCC(c1ccccc1)c1ccc2ccccc2c1", { x: 0, y: 0 });
    expect(ringsOf(m)).toHaveLength(3);
    expect(middleOf(ringAtoms(m)).y).toBeCloseTo(0, 9);
    expect(middleOf(m.atoms).x).toBeCloseTo(0, 9);
  });

  it("with no ring stand as they did, the middle of the box at the point", () => {
    const m = page().typed("CC(O)CC(=O)OC", { x: 2, y: 5 });
    expect(middleOf(m.atoms).x).toBeCloseTo(2, 9);
    expect(middleOf(m.atoms).y).toBeCloseTo(5, 9);
  });

  it("a compound looked up by its name, and a group typed at a point, go the same way", () => {
    const { store, came } = page();
    const found = came({ x: 0, y: 1 }, (asked) => putDownFound(store, asked, drawnFromSmiles(METHYL_SALICYLATE), "add compound", () => false));
    expect(middleOf(ringAtoms(found)).y).toBeCloseTo(1, 9);
    const group = came({ x: 30 * B, y: 1 }, (asked) => putDownGroup(store, asked, groupRead("Bn", "point", false, () => false) as never));
    expect(ringsOf(group)).toHaveLength(1);
    expect(middleOf(ringAtoms(group)).y).toBeCloseTo(1, 9);
  });

  it("are the same drawing: only the whole of it moved, up or down", () => {
    const drawn = drawnFromSmiles(ASPIRIN);
    const m = page().typed(ASPIRIN, { x: 0, y: 0 });
    const [dx, dy] = [m.atoms[0].x - drawn.atoms[0].x, m.atoms[0].y - drawn.atoms[0].y];
    m.atoms.forEach((a, i) => {
      expect(a.x - drawn.atoms[i].x).toBeCloseTo(dx, 9);
      expect(a.y - drawn.atoms[i].y).toBeCloseTo(dy, 9);
      expect([a.el, a.charge, a.valence]).toEqual([drawn.atoms[i].el, drawn.atoms[i].charge, drawn.atoms[i].valence]);
    });
    expect(m.bonds.map((b) => [b.order, b.stereo])).toEqual(drawn.bonds.map((b) => [b.order, b.stereo]));
  });

  it("still go on a catalytic cycle's line by the middle of the box, as one let go there does", () => {
    const { st, typed } = page();
    const r = 6 * B;
    st().addCycle({ x: 0, y: 0, r });
    const m = typed(METHYL_SALICYLATE, { x: r - B / 4, y: 0 });
    const [thing] = cycleThings(m, [], styleOf(st().docStyle));
    expect(Math.hypot((thing.box.x0 + thing.box.x1) / 2, (thing.box.y0 + thing.box.y1) / 2)).toBeCloseTo(r, 6);
  });
});

describe("what is put at a point by its box", () => {
  it("is a drawing with more in it than compounds: a reaction's row, words beside a structure", () => {
    const m = drawnFromSmiles(METHYL_SALICYLATE);
    const at = { x: 1, y: 2 };
    expect(levelAt(m, at)).not.toEqual(at);
    const more: Partial<Drawn>[] = [{ arrows: [{ id: 90, x: 30, y: 0 }] as Drawn["arrows"] }, { pluses: [{ id: 90, x: 30, y: 0 }] }, { captions: [{ id: 90, x: 30, y: 0, text: "A" }] as Drawn["captions"] }];
    for (const extra of more) expect(levelAt({ ...m, ...extra }, at)).toEqual(at);
    expect(levelAt({ atoms: [], bonds: [] }, at)).toEqual(at);
    // (and `centredAt` itself, which rows, sets and pastes go by, puts the box's middle there)
    expect(middleOf(centredAt(m, at).atoms).y).toBeCloseTo(2, 9);
  });
});
