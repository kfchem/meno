import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { readRxnfile } from "../../../../lib/chem/ctfile";
import { writeRxnfile, type WriterModel } from "../../../../lib/chem/molWriter";
import { buildEditorModelFromRXN } from "../../../../utils/importers";
import sample from "../../../../samples/esterification.rxn?raw";
import { drawnOf } from "../utils/io";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { arrowsAsLaid } from "../utils/arrowWords";
import { notInReaction, notOneReaction, reactionArrows, reactionFileText, reactionForSmiles } from "./reactionFile";

const L = NOMINAL_BOND_LENGTH;
const chain = (els: string[]): WriterModel => ({
  atoms: els.map((el, i) => ({ id: i + 1, x: i * L, y: (i % 2) * L * 0.5, el })),
  bonds: els.slice(1).map((_, i) => ({ a: i + 1, b: i + 2, order: 1 as const })),
});

// acetic acid and ethanol to ethyl acetate and water, over sulfuric acid
// and a second reagent
const fischer = writeRxnfile({
  reactants: [chain(["C", "C", "O"]), chain(["C", "C", "O"])],
  products: [chain(["C", "C", "O", "C", "C"]), chain(["O"])],
  reagents: [chain(["O", "S", "O"]), chain(["Cl"])],
});

/** The file read and laid out as the editor opens it. */
const opened = (text: string) => {
  const laid = buildEditorModelFromRXN(text);
  return { laid, drawn: drawnOf({ model: laid.model, centroid: laid.centroid, arrow: laid.arrow ?? undefined, pluses: laid.pluses }) };
};

describe("a reaction from an RXN file, laid out", () => {
  it("has a plus between each two molecules on either side of the arrow, on its line", () => {
    const { laid } = opened(fischer);
    expect(laid.pluses).toHaveLength(2);
    const [left, right] = laid.pluses;
    expect(left.x).toBeLessThan(laid.arrow!.x1);
    expect(right.x).toBeGreaterThan(laid.arrow!.x2);
    expect(left.y).toBe(laid.arrow!.y1);
    // between the two reactants' atoms
    const reactants = laid.model.atoms.slice(0, 6);
    expect(left.x).toBeGreaterThan(Math.max(...reactants.slice(0, 3).map((a) => a.x)));
    expect(left.x).toBeLessThan(Math.min(...reactants.slice(3).map((a) => a.x)));
  });

  it("has its reagents above the arrow, which reaches half a bond past them either side", () => {
    const { laid } = opened(fischer);
    const reagents = laid.model.atoms.slice(-4);
    expect(reagents.map((a) => a.el)).toEqual(["O", "S", "O", "Cl"]);
    for (const a of reagents) expect(a.y).toBeGreaterThan(laid.arrow!.y1 + 0.3 * L);
    expect(laid.arrow!.x1).toBeLessThan(Math.min(...reagents.map((a) => a.x)) - L / 2);
    expect(laid.arrow!.x2).toBeGreaterThan(Math.max(...reagents.map((a) => a.x)) + L / 2);
  });

  it("is no longer than it was with no reagents", () => {
    const { laid } = opened(sample);
    expect(laid.arrow!.x2 - laid.arrow!.x1).toBeCloseTo((8 / 3) * L, 9);
    expect(laid.pluses).toHaveLength(2);
  });
});

describe("a drawn reaction, saved as an RXN file", () => {
  it("reads back as the reaction it was opened from: each molecule in its role, in order", () => {
    const { drawn } = opened(fischer);
    const back = readRxnfile(reactionFileText(drawn, "Fischer"));
    expect(back.name).toBe("Fischer");
    const symbols = (ms: typeof back.reactants) => ms.map((m) => m.atoms.map((a) => a.symbol).join(""));
    expect(symbols(back.reactants)).toEqual(["CCO", "CCO"]);
    expect(symbols(back.products)).toEqual(["CCOCC", "O"]);
    expect(symbols(back.reagents)).toEqual(["OSO", "Cl"]);
  });

  it("takes a plus away, and two molecules close together become one", () => {
    const { drawn } = opened(sample);
    // the reactants a bond apart, the plus between them gone
    const back = readRxnfile(reactionFileText({ ...drawn, pluses: drawn.pluses!.slice(1) }));
    expect(back.reactants.length).toBe(2);
    const near = {
      ...drawn,
      pluses: [],
      atoms: drawn.atoms.map((a, i) => (i < 4 ? { ...a, x: a.x + 0.5 * L } : a)),
    };
    expect(readRxnfile(reactionFileText(near)).reactants.length).toBe(1);
  });

  it("is written by the arrow that shows a reaction: an arrow alone, on a slide, shows none", () => {
    const { drawn } = opened(sample);
    const lone = { ...drawn.arrows![0], id: 9, x: drawn.arrows![0].x, y: drawn.arrows![0].y + 40 * L };
    const two = { ...drawn, arrows: [...drawn.arrows!, lone] };
    expect(reactionArrows(two).map((a) => a.id)).toEqual([drawn.arrows![0].id]);
    expect(notOneReaction(two)).toBeNull();
    // (an equilibrium is written as drawn, its tail side the reactants - two-headed or not)
    for (const arrow of [{ kind: "equilibrium" as const }, { kind: "equilibrium" as const, heads: 2 as const }]) {
      const kinded = { ...drawn, arrows: [{ ...drawn.arrows![0], ...arrow }] };
      expect(readRxnfile(reactionFileText(kinded)).reactants.length).toBe(readRxnfile(reactionFileText(drawn)).reactants.length);
    }
    expect(notOneReaction({ ...drawn, atoms: [], bonds: [], arrows: [lone] })).toMatch(/arrow/);
  });

  it("is refused for an arrow that means no reaction - crossed out, retrosynthetic, headless, two-headed - with the reason; the same arrow with a head is written", () => {
    const { drawn } = opened(sample);
    const arrow = drawn.arrows![0];
    const refused = (form: object) => notOneReaction({ ...drawn, arrows: [{ ...arrow, ...form }] });
    expect(refused({ kind: "noReaction" })).toBe("No RXN file for this arrow: a crossed-out arrow: no reaction.");
    expect(refused({ kind: "retrosynthetic" })).toBe("No RXN file for this arrow: a retrosynthetic arrow: draw the reaction forward to export it.");
    expect(refused({ heads: 2 })).toBe("No RXN file for this arrow: a two-headed arrow joins resonance forms, not a reaction.");
    expect(refused({ heads: 0 })).toBe("No RXN file for this arrow: a line with no head: draw its head to say which way the reaction goes.");
    expect(() => reactionFileText({ ...drawn, arrows: [{ ...arrow, kind: "noReaction" }] })).toThrow(/crossed-out arrow/);
    // (headed, it is the reaction it was)
    expect(refused({ heads: 1 })).toBeNull();
    expect(readRxnfile(reactionFileText({ ...drawn, arrows: [{ ...arrow, heads: undefined }] })).reactants.length).toBeGreaterThan(0);
  });

  it("passes over a dipole arrow by a molecule: the reaction is written as without it, and one alone is no reaction", () => {
    const { drawn } = opened(sample);
    const [arrow] = drawn.arrows!;
    const dipole = { ...arrow, id: 9, x: arrow.x, y: arrow.y + 6, length: 1.5, kind: "dipole" as const };
    const both = readRxnfile(reactionFileText({ ...drawn, arrows: [arrow, dipole] }));
    expect(both).toEqual(readRxnfile(reactionFileText(drawn)));
    expect(both.reactants.length).toBe(2);
    expect(reactionForSmiles({ ...drawn, arrows: [arrow, dipole] })).toEqual({ smiles: "CC(=O)O.OCC>>CC(=O)OCC.O" });
    // (by a molecule, with no reaction drawn: its structures' SMILES, as with no arrow at all)
    expect(reactionForSmiles({ ...drawn, arrows: [dipole] })).toBeNull();
    expect(notOneReaction({ ...drawn, arrows: [dipole] })).toBe(notOneReaction({ ...drawn, arrows: [] }));
  });

  it("writes an equilibrium the same whichever of its lines is the longer", () => {
    const { drawn } = opened(sample);
    const written = (longer?: "forward" | "backward") => readRxnfile(reactionFileText({ ...drawn, arrows: [{ ...drawn.arrows![0], kind: "equilibrium", longer }] }));
    expect(written("forward")).toEqual(written());
    expect(written("backward")).toEqual(written());
  });

  it("says why where the drawing is not one reaction", () => {
    const { drawn } = opened(sample);
    expect(notOneReaction(drawn)).toBeNull();
    expect(notOneReaction({ ...drawn, arrows: [] })).toMatch(/arrow/);
    expect(() => reactionFileText({ ...drawn, arrows: [...drawn.arrows!, { ...drawn.arrows![0], id: 2 }] })).toThrow(
      /one reaction, and the drawing has 2 arrows/,
    );
  });
});

describe("a drawn reaction, copied as SMILES (reactionForSmiles)", () => {
  it("is its molecules in the roles an RXN file gives them, each as Meno writes it, reactants>agents>products - never a mixture", () => {
    // (ethanol twice, as drawn - each a chain C-C-O, CH3 CH2 OH; the reagents an O-S-O chain, each O with an H and the S of two
    //  bonds with none, and a chloride; the products a C-C-O-C-C ether and water)
    expect(reactionForSmiles(opened(fischer).drawn)).toEqual({ smiles: "CCO.CCO>OSO.Cl>CCOCC.O" });
    // (the sample's esterification: acetic acid and ethanol to ethyl acetate and water, Kekule as Meno writes every text)
    expect(reactionForSmiles(opened(sample).drawn)).toEqual({ smiles: "CC(=O)O.OCC>>CC(=O)OCC.O" });
  });

  it("names the atoms at which a molecule states stereo the text does not write", () => {
    // (4-methylhexa-2,3-diene, an end of it wedged - a hand of its axis - before an arrow and ethane)
    const atom = (id: number, x: number, y: number) => ({ id, el: "C", x, y, r: 0.9 });
    const drawn = (of: object = {}) => ({
      atoms: [atom(1, 0, 0), atom(2, 1.3, 0.75), atom(3, 2.6, 0.75), { ...atom(4, 3.9, 0.75), ...of }, atom(5, 5.2, 0), atom(6, 5.2, 1.5), atom(7, 6.5, 2.25), atom(8, 14, 0), atom(9, 15.3, 0.75)],
      bonds: [
        { id: 10, a: 1, b: 2, order: 1 as const },
        { id: 11, a: 2, b: 3, order: 2 as const },
        { id: 12, a: 3, b: 4, order: 2 as const },
        { id: 13, a: 4, b: 5, order: 1 as const, stereo: "up" as const, narrow: 4 },
        { id: 14, a: 4, b: 6, order: 1 as const },
        { id: 15, a: 6, b: 7, order: 1 as const },
        { id: 16, a: 8, b: 9, order: 1 as const },
      ],
      arrows: [{ id: 1, x: 10, y: 0.75, angle: 0, length: 4 }],
    }) as never;
    // (y up: seen from the first methyl, the H above it, the methyl toward the eye and the ethyl away from it run clockwise, @@)
    expect(reactionForSmiles(drawn())).toEqual({ smiles: "CC=[C@@]=C(C)CC>>CC" });
    // (in an AND group it is both hands, which no SMILES of one compound writes: said at the axis's three carbons)
    expect(reactionForSmiles(drawn({ stereoGroup: { kind: "and", n: 1 } }))).toEqual({ smiles: "CC=C=C(C)CC>>CC", left: [2, 3, 4] });
  });

  it("holds H2 as a reactant of its own: its two hydrogens a molecule, not hydrogens of another", () => {
    // (ethane drawn as two carbons and H2 to ethane: H2's two H written as atoms, [H][H], one molecule after a dot)
    const hydrogenation = writeRxnfile({ reactants: [chain(["C", "C"]), chain(["H", "H"])], products: [chain(["C", "C"])], reagents: [] });
    expect(reactionForSmiles(opened(hydrogenation).drawn)).toEqual({ smiles: "CC.[H][H]>>CC" });
  });

  it("says why where its arrow means no reaction: crossed out", () => {
    const { drawn } = opened(fischer);
    expect(reactionForSmiles({ ...drawn, arrows: [{ ...drawn.arrows![0], kind: "noReaction" }] })).toEqual({ why: expect.stringMatching(/crossed-out arrow/) });
  });

  it("is a SMILES of the molecules where the drawing shows no reaction", () => {
    const { drawn } = opened(fischer);
    expect(reactionForSmiles({ ...drawn, arrows: [] })).toBeNull();
  });

  it("says why where it holds no one reaction to write: two arrows, or nothing on one side", () => {
    const { drawn } = opened(sample);
    expect(reactionForSmiles({ ...drawn, arrows: [...drawn.arrows!, { ...drawn.arrows![0], id: 2 }] })).toEqual({
      why: "a reaction SMILES holds one reaction, and the selection has 2 arrows: copy its steps one at a time",
    });
    // (the products taken away: the arrow has nothing after it)
    const tail = drawn.arrows![0].x;
    const before = drawn.atoms.filter((a) => a.x < tail);
    const ids = new Set(before.map((a) => a.id));
    const oneSided = { ...drawn, atoms: before, bonds: drawn.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)), pluses: [] };
    expect(reactionForSmiles(oneSided)).toEqual({ why: "the arrow has nothing after it - no product to write as a reaction" });
  });
});

describe("what stands apart from a drawn reaction's arrow", () => {
  /** The esterification with structures more, each a chain of its atoms from a place in bonds from the arrow's middle. */
  const withMore = (...more: { els: string[]; x: number; y: number; charge?: number }[]) => {
    const { drawn } = opened(sample);
    const [arrow] = drawn.arrows!;
    const atoms = more.flatMap(({ els, x, y, charge }, k) => els.map((el, i) => ({ ...drawn.atoms[0], id: 1000 + 10 * k + i, el, x: arrow.x + (x + i) * L, y: arrow.y + y * L, ...(charge ? { charge } : {}) })));
    const bonds = more.flatMap(({ els }, k) => els.slice(1).map((_, i) => ({ ...drawn.bonds[0], id: 1000 + 10 * k + i, a: 1000 + 10 * k + i, b: 1001 + 10 * k + i, order: 1 as const })));
    return { ...drawn, atoms: [...drawn.atoms, ...atoms], bonds: [...drawn.bonds, ...bonds] };
  };
  const right = () => {
    const { drawn } = opened(sample);
    return (Math.max(...drawn.atoms.map((a) => a.x)) - drawn.arrows![0].x) / L;
  };
  const counts = (text: string) => {
    const { reactants, reagents, products } = readRxnfile(text);
    return [reactants.length, reagents.length, products.length];
  };

  it("is not written as of the reaction, and is named; what is joined on by nearness is", () => {
    const { drawn } = opened(sample);
    const whole = counts(reactionFileText(drawn));
    expect(notInReaction(drawn)).toBeNull();
    const far = withMore({ els: ["C", "N"], x: right() + 6, y: 0 });
    expect(counts(reactionFileText(far))).toEqual(whole);
    expect(notInReaction(far)).toEqual({
      atoms: [1000, 1001],
      named: "CH5N",
      said: "CH5N stands apart from the arrow and what is beside it, so it was not written. To take it in, draw a plus sign between it and the structure beside it, or move it nearer.",
    });
    expect(reactionForSmiles(far)).toEqual(reactionForSmiles(drawn));
    const near = withMore({ els: ["C", "N"], x: right() + 3, y: 0 });
    expect(notInReaction(near)).toBeNull();
    expect(counts(reactionFileText(near))).toEqual([whole[0], whole[1], whole[2] + 1]);
  });

  it("is the same file and the same SMILES whichever way its arrow is taken: as it was made, or as the page draws it out for its words", () => {
    const { drawn } = opened(sample);
    const [made] = drawn.arrows!;
    const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
    const captions = [{ id: 1, text: "H2SO4, reflux", arrow: made.id, x: made.x, y: made.y + 0.8 * L }];
    // (its neighbours moved off, so that it has the room)
    const atoms = drawn.atoms.map((a) => ({ ...a, x: a.x + (a.x > made.x ? L : -L) }));
    const apart = { ...drawn, atoms, pluses: drawn.pluses!.map((p) => ({ ...p, x: p.x + (p.x > made.x ? L : -L) })) };
    const [seen] = arrowsAsLaid({ model: { atoms, bonds: drawn.bonds }, arrows: [made], pluses: apart.pluses, captions }, opts);
    expect(seen.length).toBeGreaterThan(made.length + 0.5 * L);
    // (which molecules are before it and after it, over it, and what the drawing has besides)
    expect(reactionFileText({ ...apart, arrows: [seen] })).toBe(reactionFileText(apart));
    expect(reactionForSmiles({ ...apart, arrows: [seen] })).toEqual(reactionForSmiles(apart));
    expect(notInReaction({ ...apart, arrows: [seen] })).toBeNull();
  });

  it("is a reagent over the arrow within five bonds of it, and none farther up", () => {
    const whole = counts(reactionFileText(opened(sample).drawn));
    const over = (y: number) => withMore({ els: ["N"], x: 0, y });
    expect([counts(reactionFileText(over(4.5))), notInReaction(over(4.5))]).toEqual([[whole[0], whole[1] + 1, whole[2]], null]);
    expect(counts(reactionFileText(over(7)))).toEqual(whole);
    expect(notInReaction(over(7))!.said).toMatch(/^NH3 stands apart/);
  });

  it("is counted, not named, where it is many; and is nothing where the drawing is no reaction", () => {
    const many = withMore(...[0, 1, 2, 3, 4].map((k) => ({ els: ["C", "N"], x: 0, y: 12 + 6 * k })));
    expect(notInReaction(many)!.said).toMatch(/^5 structures stand apart from the arrow and what is beside it, so they were not written\. To take one in/);
    expect(notInReaction({ ...many, arrows: [] })).toBeNull();
  });

  it("leaves a side with nothing near enough, said so", () => {
    const { drawn } = opened(sample);
    const x = drawn.arrows![0].x;
    const moved = { ...drawn, pluses: [], atoms: drawn.atoms.map((a) => (a.x > x ? { ...a, x: a.x + 8 * L } : a)) };
    expect(reactionForSmiles(moved)).toEqual({ why: "the arrow has nothing after it - no product near enough to write as a reaction" });
  });

  it("is no ion of a salt whose other ion stands two bonds off: one molecule", () => {
    const whole = counts(reactionFileText(opened(sample).drawn));
    const salt = withMore({ els: ["Na"], x: right() + 3, y: 0, charge: 1 }, { els: ["Cl"], x: right() + 5, y: 0, charge: -1 });
    expect(notInReaction(salt)).toBeNull();
    expect(counts(reactionFileText(salt))).toEqual([whole[0], whole[1], whole[2] + 1]);
  });
});
