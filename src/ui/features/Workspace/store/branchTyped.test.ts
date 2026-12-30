import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { layoutMolecule } from "../../../../lib/chem/layout2d";
import { layoutAtomOf, layoutBonds, editorLayoutOptions } from "../layoutOptions";
import { styleOf } from "../../../../lib/chem/style";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { formulaOfDrawn } from "../chem/nameLookup";
import type { Model } from "../store/types";

const SIN = Math.cos(Math.PI / 6);

/** A page with a chain of atoms at `at`, in bond lengths, bonded one to the next; `typed` writes a label on them as it is typed and kept. */
function page(at: readonly (readonly [number, number])[], orders: readonly (1 | 2)[] = []) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const ids = at.map(([x, y]) => st().addAtom(x * L, y * L, "C"));
  ids.slice(1).forEach((id, k) => st().addBond(ids[k], id, orders[k] ?? 1));
  const typed = (on: number | readonly number[], label: string, byEnter = true) => {
    const all = typeof on === "number" ? [on] : on;
    st().beginLabelEdit(all[0], label[0], all.length > 1 ? { atoms: all } : undefined);
    st().setLabelEditValue(label);
    st().commitLabelEdit(label, byEnter);
  };
  const atom = (id: number) => st().model.atoms.find((a) => a.id === id)!;
  /** What an atom is bonded to beside the chain: each one's letters, the bond's order, and the way it goes in degrees. */
  const branches = (id: number) =>
    st().model.bonds.flatMap((b) => {
      const to = b.a === id ? b.b : b.b === id ? b.a : null;
      if (to == null || ids.includes(to)) return [];
      const [p, q] = [atom(id), atom(to)];
      return [{ id: to, el: q.el, order: b.order, deg: Math.round((Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI), long: Math.hypot(q.x - p.x, q.y - p.y) / L }];
    });
  /** How an atom's label is set: a row, or its line over or under its symbol; null with no label. */
  const set = (id: number) => {
    const { atoms, bonds } = st().model;
    const index = new Map(atoms.map((a, i) => [a.id, i]));
    const l = layoutMolecule(atoms.map((a) => layoutAtomOf(a)), layoutBonds(bonds, index), editorLayoutOptions(styleOf(doc.getState().style)), 40);
    const t = l.texts.find((x) => x.atom === index.get(id));
    return t ? (t.stack ?? "row") : null;
  };
  return { doc, st, ids, typed, atom, branches, set };
}
const zigzag = (peak: boolean) => [-2, -1, 0, 1, 2].map((k) => [k * SIN, k % 2 ? (peak ? -0.5 : 0.5) : 0] as const);
/** The compound a drawing says, its labels read as the atoms they stand for: every atom with its bonds, charge, hydrogens and configuration, and the formula. */
const says = (m: Model) => {
  const out = labelsDrawnOut(m);
  const { counts, charge } = formulaOfDrawn(out)!;
  return { compound: identityOfDrawn(out).text, formula: [...counts].map(([el, n]) => `${el}${n}`).sort().join(" "), charge };
};

/** Each label typed, its branch as it is drawn: the atom's letters. */
const BRANCHES: readonly (readonly [string, string])[] = [
  ["CHOH", "O"], ["CHPh", "Ph"], ["CHOMe", "OMe"], ["CHCO2Me", "CO2Me"], ["CHMe", "Me"], ["CHNH2", "N"], ["CHCl", "Cl"], ["CHiPr", "iPr"],
  ["CHCN", "CN"], ["CHOTBS", "OTBS"], ["CHNMe2", "NMe2"], ["CHCH2OH", "CH2OH"], ["CHOCH3", "OCH3"], ["CH(OH)", "O"], ["CH(OMe)", "OMe"], ["CHAc", "Ac"], ["CHPr", "Pr"],
];

describe("a CH with what it carries, typed in the middle of a chain", () => {
  it.each(BRANCHES)("%s is drawn as a branch once kept: a plain corner, and %s on a bond of its own, up at a peak and down in a valley", (label, el) => {
    for (const peak of [true, false])
      for (const byEnter of [true, false]) {
        const p = page(zigzag(peak));
        p.typed(p.ids[2], label, byEnter);
        expect(p.atom(p.ids[2]).el).toBe("C");
        expect(p.set(p.ids[2])).toBeNull();
        const [b, ...more] = p.branches(p.ids[2]);
        expect(more).toEqual([]);
        expect({ el: b.el, order: b.order, deg: b.deg }).toEqual({ el, order: 1, deg: peak ? 90 : -90 });
        expect(b.long).toBeCloseTo(1, 2);
        expect(p.set(b.id)).toBe("row");
      }
  });

  it.each([...BRANCHES, ["SiHMe", "Me"], ["PH(O)", "O"], ["NHMe+", "Me"]] as const)("%s is the same compound drawn so: every atom, bond, charge, hydrogen and configuration", (label, el) => {
    // (in the middle of five, and of six: there a centre, whose configuration neither says)
    for (const at of [zigzag(true), [...zigzag(true), [3 * SIN, -0.5] as const]]) {
      const p = page(at);
      p.typed(p.ids[2], label);
      const out = says(p.st().model);
      expect(p.st().model.atoms.length).toBe(at.length + 1);
      expect(p.branches(p.ids[2]).map((b) => b.el)).toEqual([el]);
      p.doc.undo();
      expect(p.atom(p.ids[2]).el).toBe(label);
      expect(out).toEqual(says(p.st().model));
    }
  });

  it("is two steps: Undo gives the letters back, in one row, and they stay; another the atom as it was", () => {
    for (const label of ["CHOH", "CHPh", "CHCO2Me"]) {
      const p = page(zigzag(true));
      const before = p.st().model;
      p.typed(p.ids[2], label);
      const drawn = p.st().model;
      p.doc.undo();
      expect(p.st().model.atoms.map((a) => a.el)).toEqual(["C", "C", label, "C", "C"]);
      expect(p.set(p.ids[2])).toBe("row");
      // (opened again and left as it is: still the letters)
      p.st().beginLabelEdit(p.ids[2], undefined, { quiet: true });
      p.st().commitLabelEdit(undefined, true);
      expect(p.atom(p.ids[2]).el).toBe(label);
      p.doc.redo();
      expect(p.st().model).toEqual(drawn);
      p.doc.undo();
      p.doc.undo();
      expect(p.st().model).toEqual(before);
    }
  });

  it("Enter again draws the branch's own label out: Ph its ring, OH nothing more", () => {
    const p = page(zigzag(true));
    p.typed(p.ids[2], "CHPh");
    p.st().keyAfterLabel(true);
    expect(p.st().model.atoms.map((a) => a.el)).toEqual(Array(11).fill("C"));
    p.doc.undo();
    expect(p.branches(p.ids[2]).map((b) => b.el)).toEqual(["Ph"]);
    const q = page(zigzag(true));
    q.typed(q.ids[2], "CHOH");
    const drawn = q.st().model;
    q.st().keyAfterLabel(true);
    expect(q.st().model).toBe(drawn);
  });

  it("stays as typed, one row, at a chain's end, in an upright chain, where its row lies clear, and where the atom's bonds do not fit it", () => {
    const upright = zigzag(true).map(([x, y]) => [y, x] as const);
    const level = [[-1, 0], [0, 0], [SIN, -0.5]] as const;
    for (const [at, on, label] of [[zigzag(true), 4, "CHPh2"], [upright, 2, "CHOH"], [zigzag(true), 2, "CHPh2"], [zigzag(true), 2, "CH2OH"], [zigzag(true), 2, "CHR"], [level, 2, "CHO"]] as const) {
      const p = page(at);
      p.typed(p.ids[on], label);
      expect(p.st().model.atoms.map((a) => a.el), label).toEqual(at.map((_, i) => (i === on ? label : "C")));
      expect(p.set(p.ids[on]), label).toBe("row");
    }
    // (the bonds beside it run down and away from its row: nothing for it to lie on)
    const steep = [[-0.5, -SIN], [0, 0], [0.5, -SIN]] as const;
    const p = page(steep);
    p.typed(p.ids[1], "CHOH");
    expect(p.atom(p.ids[1]).el).toBe("CHOH");
  });

  it("a label whose atom has no H stays as it is: on two lines where its row would lie on the bond", () => {
    for (const [label, how] of [["CMe2", "above"], ["NBoc", "above"], ["SO2", "above"], ["CO", "row"], ["OCH2O", "row"]] as const) {
      const p = page(zigzag(true));
      p.typed(p.ids[2], label);
      expect(p.atom(p.ids[2]).el, label).toBe(label);
      expect(p.set(p.ids[2]), label).toBe(how);
    }
  });

  it("is written on several atoms at once: each in the chain drawn out, the one at its end as typed, in one step", () => {
    const p = page([-3, -2, -1, 0, 1, 2, 3].map((k) => [k * SIN, k % 2 ? -0.5 : 0] as const));
    p.typed([p.ids[2], p.ids[4]], "CHOH");
    expect([p.ids[2], p.ids[4]].map((id) => p.branches(id).map((b) => b.el))).toEqual([["O"], ["O"]]);
    p.doc.undo();
    expect(p.st().model.atoms.map((a) => a.el)).toEqual(["C", "C", "CHOH", "C", "CHOH", "C", "C"]);
  });

  it("keeps its label's weight, a wedge at it and a double bond beside it, and says the configuration the letters said", () => {
    for (const wedged of [0, 1]) {
      const p = page([...zigzag(true), [3 * SIN, -0.5]], [2, 1, 1, 1, 1]);
      const at = p.ids[2];
      const wedge = p.st().model.bonds.filter((b) => b.a === at || b.b === at)[wedged];
      p.st().setBondStereo(wedge.id, "up");
      p.typed(at, "CHOMe");
      p.doc.undo();
      p.st().setLabelWeight([at], "bold");
      const bonds = p.st().model.bonds;
      const written = says(p.st().model);
      p.st().drawBranchesOut([at]);
      expect(p.st().model.bonds.slice(0, 5)).toEqual(bonds);
      const [b] = p.branches(at);
      expect([b.el, p.atom(b.id).weight]).toEqual(["OMe", "bold"]);
      expect(says(p.st().model)).toEqual(written);
    }
  });

  it("written by a step's or a conversation's `writeLabel`, not typed, stays one row", () => {
    const p = page(zigzag(true));
    p.st().writeLabel([p.ids[2]], "CHOH");
    expect(p.atom(p.ids[2]).el).toBe("CHOH");
    expect(p.set(p.ids[2])).toBe("row");
  });
});
