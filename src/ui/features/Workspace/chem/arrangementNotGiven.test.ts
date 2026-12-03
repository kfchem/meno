import { describe, expect, it } from "vitest";
import { forgetLaidOut } from "../../../../lib/layout/engine";
import type { Model } from "../store/types";
import { readMarks } from "../utils/figures";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { MENO } from "../../../../lib/chem/style";
import { laidOut } from "./cleanUp";
import { arrangementsMarked } from "./arrangementsMarked";
import { layoutJob, relayoutFrom } from "./engineLayout";
import type { Layout2D } from "../../../../lib/layout/engine";
import { drawingOf, metalPairsIn } from "./fromSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { editorModelOf, processFileContent } from "../utils/io";

// A drawing nobody made - a plugin's of a typed SMILES or a step's structure - says nothing of which donors of a square-planar centre
// lie next to each other, wherever it puts them (docs/LAYOUT-2D.md, *A metal with four bonds*). Laid out, it is the engine's own;
// kept as it came, where it cannot be laid out, it is marked as a layout would mark it.

/** A square-planar centre of charge `charge` and four donors round it at `angles` (degrees), `els` in that order; other lines (MOL V2000) after. */
function molblock(metal: string, charge: number, els: string[], angles: number[], more: { atoms: string[]; bonds: string[] } = { atoms: [], bonds: [] }): string {
  const f = (v: number) => v.toFixed(4).padStart(10);
  const line = (x: number, y: number, el: string) => `${f(x)}${f(y)}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`;
  const atoms = [line(0, 0, metal), ...els.map((el, k) => line(1.5 * Math.cos((angles[k] * Math.PI) / 180), 1.5 * Math.sin((angles[k] * Math.PI) / 180), el)), ...more.atoms];
  const bonds = [...els.map((_, k) => `  1${String(k + 2).padStart(3)}  1  0`), ...more.bonds];
  return ["", "  test", "", `${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`, ...atoms, ...bonds, ...(charge ? [`M  CHG  1   1${String(charge).padStart(4)}`] : []), "M  END", ""].join("\n");
}

/** The metal's donors round it, by element, read from the one the alphabet puts first: Br,Br,Cl,Cl is cis; Br,Cl,Br,Cl trans. */
function round(m: Model, metal: string): string {
  const c = m.atoms.find((a) => a.el === metal)!;
  const els = m.bonds
    .filter((b) => b.a === c.id || b.b === c.id)
    .map((b) => m.atoms.find((a) => a.id === (b.a === c.id ? b.b : b.a))!)
    .sort((p, q) => Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x))
    .map((a) => a.el);
  const turns = els.map((_, k) => [...els.slice(k), ...els.slice(0, k)].join(","));
  return [...turns, ...turns.map((t) => t.split(",").reverse().join(","))].sort()[0];
}

const metalMarked = (m: Model, metal: string) => readMarks(m).atoms.get(m.atoms.find((a) => a.el === metal)!.id);

describe("a square-planar centre nobody gave the arrangement of", () => {
  it("is laid out the engine's own way, marked, whichever way the plugin drew its donors - cis or trans", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const cis = await drawingOf(molblock("Pt", -2, ["Br", "Br", "Cl", "Cl"], [45, 135, 225, 315]));
    const trans = await drawingOf(molblock("Pt", -2, ["Br", "Cl", "Br", "Cl"], [45, 135, 225, 315]));
    expect([cis.asCame, trans.asCame]).toEqual([undefined, undefined]);
    expect(round(cis, "Pt")).toBe(round(trans, "Pt"));
    expect([metalMarked(cis, "Pt"), metalMarked(trans, "Pt")]).toEqual([ARRANGEMENT_SAID, ARRANGEMENT_SAID]);
  });

  it("where the chemist drew it, is laid out keeping their arrangement - cis and trans each its own", { timeout: 120000 }, async () => {
    forgetLaidOut();
    // (the same drawings, read as a file a chemist opens: their donors opposite each other kept)
    const read = async (els: string[]) => {
      return laidOut(editorModelOf((await processFileContent("drawn.mol", molblock("Pt", -2, els, [45, 135, 225, 315]))).model), MENO);
    };
    expect(round(await read(["Br", "Br", "Cl", "Cl"]), "Pt")).toBe("Br,Br,Cl,Cl");
    expect(round(await read(["Br", "Cl", "Br", "Cl"]), "Pt")).toBe("Br,Cl,Br,Cl");
  });

  it("is marked where the drawing is kept as it came - whatever kept it - as a layout would mark it", { timeout: 120000 }, async () => {
    forgetLaidOut();
    // ([PtCl2Br2]2-, and beside it an amine wedged at its N, whose wedge states nothing: the whole cannot be laid out)
    const amine = {
      atoms: [
        "    5.0000    0.0000    0.0000 N   0  0  0  0  0  0  0  0  0  0  0  0",
        "    5.0000    1.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    6.2990   -0.7500    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    3.7010   -0.7500    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
        "    2.4019    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0",
      ],
      bonds: ["  6  7  1  0", "  6  8  1  1", "  6  9  1  0", "  9 10  1  0"],
    };
    const kept = await drawingOf(molblock("Pt", -2, ["Br", "Br", "Cl", "Cl"], [30, 110, 200, 290], amine));
    expect(kept.asCame).toBeDefined();
    expect(metalMarked(kept, "Pt")).toBe(ARRANGEMENT_SAID);
    // (two donors next to each other swapped by the chemist - a Br and a Cl, cis made trans: the arrangement theirs, the mark gone)
    const pt = kept.atoms.find((a) => a.el === "Pt")!;
    const [, br, cl] = kept.bonds.filter((b) => b.a === pt.id || b.b === pt.id).map((b) => kept.atoms.find((a) => a.id === (b.a === pt.id ? b.b : b.a))!);
    const swapped: Model = { ...kept, atoms: kept.atoms.map((a) => (a.id === br.id ? { ...a, x: cl.x, y: cl.y } : a.id === cl.id ? { ...a, x: br.x, y: br.y } : a)) };
    expect(readMarks(swapped).atoms.has(pt.id)).toBe(false);
    // (the same, from a SMILES that gives its arrangement - its atoms in the block's order: kept as it came, and not marked. The Pt is
    //  written first, so its neighbours are Br1, Br2, Cl3, Cl4 as written; @SP1, a U round the square: Br1 across Cl3, Br2 across Cl4 -
    //  cis, as drawn: an X, Br at 45 degrees across Cl at 225, Br at 135 across Cl at 315)
    const block = molblock("Pt", -2, ["Br", "Br", "Cl", "Cl"], [45, 135, 225, 315], amine);
    const said = metalPairsIn("[Pt@SP1-2](Br)(Br)(Cl)Cl.N(C)(C)CC", block);
    expect(said).toEqual([{ metal: 0, pairs: [[1, 3], [2, 4]] }]);
    const keptGiven = await drawingOf(block, MENO, undefined, undefined, said.map((m) => m.metal), said);
    expect(keptGiven.asCame).toBeDefined();
    expect(metalMarked(keptGiven, "Pt")).toBeUndefined();
  });

  it("is marked only where surely square planar and its donors can lie more ways than one", () => {
    const at = (el: string, x: number, y: number, id: number, charge?: number) => ({ id, x, y, r: 0.9, el, ...(charge ? { charge } : {}) });
    const centre = (metal: string, els: string[], charge?: number): Model => ({
      atoms: [at(metal, 0, 0, 1, charge), ...els.map((el, k) => at(el, Math.cos(k + 0.3), Math.sin(k + 0.3), k + 2))],
      bonds: els.map((_, k) => ({ id: 10 + k, a: 1, b: k + 2, order: 1 as const })),
    });
    const marked = (m: Model) => readMarks(arrangementsMarked(m)).atoms.has(1);
    expect(marked(centre("Pt", ["Br", "Br", "Cl", "Cl"], -2))).toBe(true);
    expect(marked(centre("Pt", ["Cl", "Cl", "Cl", "Cl"], -2))).toBe(false);
    expect(marked(centre("Ni", ["Br", "Br", "Cl", "Cl"], -2))).toBe(false);
    const none = centre("Zn", ["Br", "Br", "Cl", "Cl"], -2);
    expect(arrangementsMarked(none)).toBe(none);
  });

  it("is drawn as the SMILES gives it where the SMILES marks it at the metal (@SP, @OH) - the plugin's places kept, no mark", { timeout: 120000 }, async () => {
    forgetLaidOut();
    // (trans-[PtCl2Br2]2- written Cl[Pt@SP1-2](Br)(Cl)Br: its block's atoms in the SMILES's order - Cl, Pt, Br, Cl, Br - the X
    // as the plugin draws it, Cl across Cl. The Pt's neighbours as written: Cl0, Br2, Cl3, Br4; @SP1, a U: Cl0 across Cl3, Br2
    // across Br4 - trans)
    const f = (v: number) => v.toFixed(4).padStart(10);
    const line = (deg: number | null, el: string) => (deg == null ? `${f(0)}${f(0)}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0` : `${f(1.5 * Math.cos((deg * Math.PI) / 180))}${f(1.5 * Math.sin((deg * Math.PI) / 180))}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    const block = ["", "  test", "", "  5  4  0  0  0  0  0  0  0  0999 V2000", line(45, "Cl"), line(null, "Pt"), line(135, "Br"), line(225, "Cl"), line(315, "Br"), "  2  1  1  0", "  2  3  1  0", "  2  4  1  0", "  2  5  1  0", "M  CHG  1   2  -2", "M  END", ""].join("\n");
    const marks = metalPairsIn("Cl[Pt@SP1-2](Br)(Cl)Br", block);
    expect(marks).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
    expect(metalPairsIn("Cl[Pt-2](Br)(Cl)Br", block)).toEqual([]);
    // (a block whose atoms are not the SMILES's, element by element: nothing taken as given)
    expect(metalPairsIn("Br[Pt@SP1-2](Cl)(Cl)Br", block)).toEqual([]);
    const given = await drawingOf(block, MENO, undefined, undefined, marks.map((m) => m.metal), marks);
    expect(round(given, "Pt")).toBe("Br,Cl,Br,Cl");
    expect(metalMarked(given, "Pt")).toBeUndefined();
    // (the X it came as, kept: the bonds on the diagonals)
    const pt = given.atoms.find((a) => a.el === "Pt")!;
    for (const b of given.bonds) {
      const o = given.atoms.find((a) => a.id === (b.a === pt.id ? b.b : b.a))!;
      const t = (Math.atan2(o.y - pt.y, o.x - pt.x) * 180) / Math.PI;
      expect(Math.abs(((t % 90) + 90) % 90 - 45)).toBeLessThan(1);
    }
    // (the same block from a SMILES with no mark: the engine's own way, marked)
    const open = await drawingOf(block, MENO, undefined, undefined, metalPairsIn("Cl[Pt-2](Br)(Cl)Br", block).map((m) => m.metal));
    expect(metalMarked(open, "Pt")).toBe(ARRANGEMENT_SAID);
  });
});

describe("a metal of six donors nobody gave the arrangement of", () => {
  /** A metal and six donors on spokes 60 degrees apart, `els` in that order (each N its valence four: an amine, its pair lent); `chelates` joining two by two C's. */
  function six(els: string[], chelates: [number, number][] = [], metal = "Co"): Model {
    const atoms: Model["atoms"] = [{ id: 1, x: 0, y: 0, r: 0.9, el: metal }];
    const bonds: Model["bonds"] = [];
    els.forEach((el, k) => {
      atoms.push({ id: k + 2, x: 1.5 * Math.cos((k * Math.PI) / 3), y: 1.5 * Math.sin((k * Math.PI) / 3), r: 0.9, el, ...(el === "N" ? { valence: 4 } : {}) });
      bonds.push({ id: 100 + k, a: 1, b: k + 2, order: 1 });
    });
    for (const [p, q] of chelates) {
      const [a, b] = [atoms[1 + p], atoms[1 + q]];
      const c1 = atoms.length + 1;
      atoms.push({ id: c1, x: a.x * 1.8, y: a.y * 1.8, r: 0.9, el: "C" }, { id: c1 + 1, x: b.x * 1.8, y: b.y * 1.8, r: 0.9, el: "C" });
      bonds.push({ id: 200 + c1, a: a.id, b: c1, order: 1 }, { id: 201 + c1, a: c1, b: c1 + 1, order: 1 }, { id: 202 + c1, a: c1 + 1, b: b.id, order: 1 });
    }
    return { atoms, bonds } as Model;
  }
  const open = (m: Model) => readMarks(arrangementsMarked(m)).atoms.has(1);

  it("is marked where its donors could be set round it with other pairs across: cis or trans, fac or mer, a chelate's", () => {
    // (the chemistry check's five)
    expect(open(six(["Cl", "Cl", "N", "N", "N", "N"]))).toBe(true);
    expect(open(six(["Cl", "Cl", "Cl", "N", "N", "N"]))).toBe(true);
    expect(open(six(["Cl", "Cl", "Br", "Br", "N", "N"]))).toBe(true);
    expect(open(six(["Cl", "Cl", "N", "N", "N", "N"], [[2, 3], [4, 5]]))).toBe(true);
    expect(open(six(["N", "O", "N", "O", "N", "O"], [[0, 1], [2, 3], [4, 5]]))).toBe(true);
  });

  it("tells its donors apart as ligands, not by the atom on the metal alone: [Co(NH2Me)4(NH2Et)2]3+ is MA4B2, marked", () => {
    const m = six(["N", "N", "N", "N", "N", "N"]);
    // (a methyl on each of the first four N, an ethyl on the last two)
    let id = 50;
    m.atoms.slice(1).forEach((n, k) => {
      const c = ++id;
      m.atoms.push({ id: c, x: n.x * 1.8, y: n.y * 1.8, r: 0.9, el: "C" });
      m.bonds.push({ id: 300 + c, a: n.id, b: c, order: 1 });
      if (k < 4) return;
      const c2 = ++id;
      m.atoms.push({ id: c2, x: n.x * 2.6, y: n.y * 2.6, r: 0.9, el: "C" });
      m.bonds.push({ id: 300 + c2, a: c, b: c2, order: 1 });
    });
    expect(open(m)).toBe(true);
  });

  it("is not marked where every way sets the same pairs across: six alike, five and one, three like chelates, a chelate and four alike", () => {
    expect(open(six(["N", "N", "N", "N", "N", "N"]))).toBe(false);
    expect(open(six(["Cl", "N", "N", "N", "N", "N"]))).toBe(false);
    expect(open(six(["N", "N", "N", "N", "N", "N"], [[0, 1], [2, 3], [4, 5]]))).toBe(false);
    expect(open(six(["N", "N", "Cl", "Cl", "Cl", "Cl"], [[0, 1]]))).toBe(false);
  });

  it("from a plugin's drawing, laid out, is marked; with its arrangement given, or drawn by the chemist, it is not", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const m = six(["Cl", "Cl", "N", "N", "N", "N"]);
    const block = ["", "  test", "", `${String(m.atoms.length).padStart(3)}${String(m.bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
      ...m.atoms.map((a) => `${a.x.toFixed(4).padStart(10)}${a.y.toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
      ...m.bonds.map((b) => `${String(b.a).padStart(3)}${String(b.b).padStart(3)}  1  0`), "M  CHG  1   1   1", "M  END", ""].join("\n");
    expect(metalMarked(await drawingOf(block, MENO), "Co")).toBe(ARRANGEMENT_SAID);
    expect(metalMarked(await drawingOf(block, MENO, undefined, undefined, [0]), "Co")).toBeUndefined();
    const chemist = await laidOut(editorModelOf((await processFileContent("drawn.mol", block)).model), MENO);
    expect(metalMarked(chemist, "Co")).toBeUndefined();
  });
});

describe("a metal its SMILES marks, with a chelate", () => {
  /** A MOL block of `els` in the SMILES's order, round a circle, and `bonds` between them (0-based; order 1 unless given). */
  function block(els: string[], bonds: [number, number, number?][]): string {
    const f = (v: number) => v.toFixed(4).padStart(10);
    const atoms = els.map((el, k) => `${f(Math.cos((2 * Math.PI * k) / els.length))}${f(Math.sin((2 * Math.PI * k) / els.length))}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    const lines = bonds.map(([a, b, o]) => `${String(a + 1).padStart(3)}${String(b + 1).padStart(3)}${String(o ?? 1).padStart(3)}  0`);
    return ["", "  test", "", `${String(atoms.length).padStart(3)}${String(lines.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`, ...atoms, ...lines, "M  END", ""].join("\n");
  }
  // ([Co(en)2Cl2]+ with its atoms in the SMILES's order - Co, Cl, en, en, Cl or Co, Cl, Cl, en, en - and Co(gly)3, each ring N-C-C(=O)-O)
  const en = (n: number): [number, number][] => [[n, n + 1], [n + 1, n + 2], [n + 2, n + 3]];
  const enCl = (cl: number[], ens: number[]) => block(["Co", ...Array.from({ length: 10 }, (_, k) => (cl.includes(k + 1) ? "Cl" : ens.some((e) => k + 1 === e + 1 || k + 1 === e + 2) ? "C" : "N"))], [
    ...cl.map((c): [number, number] => [0, c]),
    ...ens.flatMap((e) => [[0, e] as [number, number], ...en(e), [e + 3, 0] as [number, number]]),
  ]);
  const gly = (rings: ("NO" | "ON")[]) => {
    const els = ["Co"];
    const bonds: [number, number, number?][] = [];
    for (const r of rings) {
      const at = els.length;
      // (N-CH2-C(=O)-O written from the N, or O-C(=O)-CH2-N from the O)
      if (r === "NO") els.push("N", "C", "C", "O", "O");
      else els.push("O", "C", "O", "C", "N");
      bonds.push([0, at], [0, at + 4]);
      if (r === "NO") bonds.push([at, at + 1], [at + 1, at + 2], [at + 2, at + 3, 2], [at + 2, at + 4]);
      else bonds.push([at, at + 1], [at + 1, at + 2, 2], [at + 1, at + 3], [at + 3, at + 4]);
    }
    return block(els, bonds);
  };

  // (OpenSMILES: an octahedral mark's six neighbours, in the order written - here the ring-closure digits as they come at the metal -
  //  a to f; @OH1 puts a across f, and the four between, b to e, round a U: b across d, c across e)

  it("is read by the pairs its mark states, a chelate's two ends never across: trans and cis [Co(en)2Cl2]+, fac and mer Co(gly)3", () => {
    const rows: [string, string, [number, number][]][] = [
      // (Co0 Cl1 N2 C3 C4 N5 N6 C7 C8 N9 Cl10; a-f Cl1 N2 N5 N6 N9 Cl10: Cl1 across Cl10, N2 across N6, N5 across N9 - trans, each en's
      //  two N side by side)
      ["[Co@OH1+]123456.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6", enCl([1, 10], [2, 6]), [[1, 10], [2, 6], [5, 9]]],
      // (Co0 Cl1 Cl2 N3 C4 C5 N6 N7 C8 C9 N10; a-f Cl1 Cl2 N3 N6 N7 N10: Cl1 across N10, Cl2 across N6, N3 across N7 - cis)
      ["[Co@OH1+]123456.Cl1.Cl2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6", enCl([1, 2], [3, 7]), [[1, 10], [2, 6], [3, 7]]],
      // (rings N1-O5, O6-N10, N11-O15; a-f N1 O5 O6 N10 N11 O15: N1 across O15, O5 across N10, O6 across N11 - each N across an O, fac)
      ["[Co@OH1]123456.[NH2]1CC(=O)O2.O3C(=O)C[NH2]4.[NH2]5CC(=O)O6", gly(["NO", "ON", "NO"]), [[1, 15], [5, 10], [6, 11]]],
      // (rings N1-O5, O6-N10, O11-N15; digits 1 2 3 6 4 5 at the metal, so a-f N1 O5 O6 O11 N15 N10: N1 across N10, O5 across O11, O6
      //  across N15 - an N across an N and an O across an O, mer)
      ["[Co@OH1]123456.[NH2]1CC(=O)O2.O3C(=O)C[NH2]6.O4C(=O)C[NH2]5", gly(["NO", "ON", "ON"]), [[1, 10], [5, 11], [6, 15]]],
    ];
    for (const [smiles, b, pairs] of rows) expect([smiles, metalPairsIn(smiles, b)]).toEqual([smiles, [{ metal: 0, pairs }]]);
    // (single donors: Cl0 Co1 N2 N3 Cl4 N5 N6; a-f Cl0 N2 N3 Cl4 N5 N6: Cl0 across N6, N2 across Cl4, N3 across N5 - cis)
    const single = block(["Cl", "Co", "N", "N", "Cl", "N", "N"], [[1, 0], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6]]);
    expect(metalPairsIn("Cl[Co@OH1+](N)(N)(Cl)(N)N", single)).toEqual([{ metal: 1, pairs: [[0, 6], [2, 4], [3, 5]] }]);
    // (a donor's own ring away from the metal is no chelate: [Co(py)2Cl4]-, two pyridines. a-f Cl1 Cl2 Cl3 Cl4 N5 N11: Cl1 across N11,
    //  Cl2 across Cl4, Cl3 across N5 - the pyridines cis)
    const py = (at: number): [number, number, number?][] => [[at, at + 1, 2], [at + 1, at + 2], [at + 2, at + 3, 2], [at + 3, at + 4], [at + 4, at + 5, 2], [at + 5, at]];
    const pys = block(["Co", "Cl", "Cl", "Cl", "Cl", "N", "C", "C", "C", "C", "C", "N", "C", "C", "C", "C", "C"], [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 11], ...py(5), ...py(11)]);
    expect(metalPairsIn("[Co@OH1-](Cl)(Cl)(Cl)(Cl)(n1ccccc1)n1ccccc1", pys)).toEqual([{ metal: 0, pairs: [[1, 11], [2, 4], [3, 5]] }]);
  });

  it("is given by a square-planar mark on four neighbours, an octahedral one - or a bare @, its first - on six: a tetrahedral one, one on the wrong count, none", () => {
    // ([CoCl2(NH3)4]+ and [Co(NH3)(OH2)FClBrI]3-, six neighbours; transplatin, four - each block's atoms in its SMILES's order)
    const spokes = (els: string[], metal: number) => block(els, els.flatMap((_, k): [number, number][] => (k === metal ? [] : [[metal, k]])));
    const co = spokes(["Cl", "Co", "N", "N", "N", "N", "Cl"], 1);
    const six = spokes(["F", "Co", "Cl", "Br", "I", "N", "O"], 1);
    const pt = spokes(["N", "Pt", "Cl", "N", "Cl"], 1);
    // (a-f Cl0 N2 N3 N4 N5 Cl6: Cl0 across Cl6, N2 across N4, N3 across N5 - trans; a bare @ on six read as @OH1, the same)
    expect(metalPairsIn("Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", co)).toEqual([{ metal: 1, pairs: [[0, 6], [2, 4], [3, 5]] }]);
    expect(metalPairsIn("Cl[Co@+]([NH3])([NH3])([NH3])([NH3])Cl", co)).toEqual([{ metal: 1, pairs: [[0, 6], [2, 4], [3, 5]] }]);
    // (a-f F0 Cl2 Br3 I4 N5 O6: F across O, Cl across I, Br across N)
    expect(metalPairsIn("F[Co@-3](Cl)(Br)(I)([NH3])[OH2]", six)).toEqual([{ metal: 1, pairs: [[0, 6], [2, 4], [3, 5]] }]);
    // (N0, Cl2, N3, Cl4 as written; @SP1, a U: N0 across N3, Cl2 across Cl4 - trans)
    expect(metalPairsIn("[NH3][Pt@SP1](Cl)([NH3])Cl", pt)).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
    for (const [smiles, b] of [
      ["Cl[Co@TB1+]([NH3])([NH3])([NH3])([NH3])Cl", co],
      ["Cl[Co@SP1+]([NH3])([NH3])([NH3])([NH3])Cl", co],
      ["Cl[Co@OH31+]([NH3])([NH3])([NH3])([NH3])Cl", co],
      ["[NH3][Pt@](Cl)([NH3])Cl", pt],
      ["[NH3][Pt@TH1](Cl)([NH3])Cl", pt],
      ["[NH3][Pt@SP4](Cl)([NH3])Cl", pt],
      ["[NH3][Pt@OH1](Cl)([NH3])Cl", pt],
    ] as const)
      expect([smiles, metalPairsIn(smiles, b)]).toEqual([smiles, []]);
  });

  it("is laid out and marked as one nobody gave the arrangement of, where the picture has other pairs than its mark's", { timeout: 120000 }, async () => {
    forgetLaidOut();
    // (trans-[Co(en)2Cl2]+ on a picture of its atoms round a circle, the Co among them: no Cl across the other there)
    const smiles = "[Co@OH1+]123456.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6";
    const b = enCl([1, 10], [2, 6]);
    const marks = metalPairsIn(smiles, b);
    expect(metalMarked(await drawingOf(b, MENO, undefined, undefined, marks.map((m) => m.metal), marks), "Co")).toBe(ARRANGEMENT_SAID);
  });
});

describe("a metal whose SMILES's mark states its pairs", () => {
  /** A MOL block of `spokes` round a metal at the origin - each an element at an angle, in degrees - in the SMILES's order; the metal at `metal`. */
  function spokeBlock(spokes: ([string, number] | "metal")[], metal: string, charge = 0): string {
    const f = (v: number) => v.toFixed(4).padStart(10);
    const at = spokes.findIndex((s) => s === "metal");
    const atoms = spokes.map((s) => (s === "metal" ? `${f(0)}${f(0)}${f(0)} ${metal.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0` : `${f(1.5 * Math.cos((s[1] * Math.PI) / 180))}${f(1.5 * Math.sin((s[1] * Math.PI) / 180))}${f(0)} ${s[0].padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`));
    const bonds = spokes.flatMap((s, k) => (s === "metal" ? [] : [`${String(at + 1).padStart(3)}${String(k + 1).padStart(3)}  1  0`]));
    return ["", "  test", "", `${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`, ...atoms, ...bonds, ...(charge ? [`M  CHG  1 ${String(at + 1).padStart(3)}${String(charge).padStart(4)}`] : []), "M  END", ""].join("\n");
  }

  it("reads the pairs by the block's atoms, where the block is the SMILES's own atoms and bonds", () => {
    const b = spokeBlock([["Cl", 180], "metal", ["N", 60], ["N", 120], ["N", 240], ["N", 300], ["Cl", 0]], "Co", 1);
    expect(metalPairsIn("Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", b)).toEqual([{ metal: 1, pairs: [[0, 6], [2, 4], [3, 5]] }]);
    // (a mark it does not read, or a block of other atoms: none)
    expect(metalPairsIn("Cl[Co@TB1+]([NH3])([NH3])([NH3])([NH3])Cl", b)).toEqual([]);
    // (a bare @ on six neighbours: OH1)
    expect(metalPairsIn("Cl[Co@+]([NH3])([NH3])([NH3])([NH3])Cl", b)).toEqual([{ metal: 1, pairs: [[0, 6], [2, 4], [3, 5]] }]);
    expect(metalPairsIn("Br[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", b)).toEqual([]);
  });

  it("is kept unmarked where the drawing has the mark's pairs, and marked not given where it has others", { timeout: 120000 }, async () => {
    forgetLaidOut();
    // (trans-[CoCl2(NH3)4]+ drawn trans: the Cl at 0 and 180 degrees)
    const trans = "Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl";
    const transBlock = spokeBlock([["Cl", 180], "metal", ["N", 60], ["N", 120], ["N", 240], ["N", 300], ["Cl", 0]], "Co", 1);
    const kept = await drawingOf(transBlock, MENO, undefined, undefined, [1], metalPairsIn(trans, transBlock));
    expect(metalMarked(kept, "Co")).toBeUndefined();
    // (a SMILES marked cis - its first Cl across an N - on a picture with the Cl across each other)
    const cis = "Cl[Co@OH1+](Cl)([NH3])([NH3])([NH3])[NH3]";
    const cisBlock = spokeBlock([["Cl", 180], "metal", ["Cl", 0], ["N", 60], ["N", 120], ["N", 240], ["N", 300]], "Co", 1);
    expect(metalPairsIn(cis, cisBlock)).toHaveLength(1);
    const wrong = await drawingOf(cisBlock, MENO, undefined, undefined, [1], metalPairsIn(cis, cisBlock));
    expect(metalMarked(wrong, "Co")).toBe(ARRANGEMENT_SAID);
  });

  it("is kept where the drawing is the earlier picture of the isomer the mark states: cis-[Co(en)2Cl2]+, the N an X and the Cl side by side", { timeout: 120000 }, async () => {
    forgetLaidOut();
    // (atoms in the SMILES's order - Co, Cl, Cl, N C C N, N C C N - each en on two corners of the X next to each other)
    const cis = "[Co@OH1+]123456.Cl1.Cl2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6";
    const f = (v: number) => v.toFixed(4).padStart(10);
    const at = (deg: number, r = 1.5) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
    const places = [[0, 0], at(75), at(105), at(45), at(25, 2.6), at(335, 2.6), at(315), at(135), at(155, 2.6), at(205, 2.6), at(225)];
    const els = ["Co", "Cl", "Cl", "N", "C", "C", "N", "N", "C", "C", "N"];
    const bonds = [[0, 1], [0, 2], [0, 3], [3, 4], [4, 5], [5, 6], [0, 6], [0, 7], [7, 8], [8, 9], [9, 10], [0, 10]];
    const block = ["", "  test", "", `${String(els.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
      ...els.map((el, k) => `${f(places[k][0])}${f(places[k][1])}${f(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
      ...bonds.map(([a, b]) => `${String(a + 1).padStart(3)}${String(b + 1).padStart(3)}  1  0`), "M  CHG  1   1   1", "M  END", ""].join("\n");
    const marks = metalPairsIn(cis, block);
    expect(marks).toHaveLength(1);
    // (kept as it came - the picture is not laid out anew here - and read as the cis the mark states)
    const kept = await drawingOf(block, MENO, undefined, undefined, [0], marks);
    expect(metalMarked(kept, "Co")).toBeUndefined();
  });
});

describe("two square-planar metals held by two bridges", () => {
  it("are each surely Pt(II) or Pd(II), a bridge's charge shared, and marked where their dimers could be cis or trans", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const marks = (m: Model) => [...readMarks(m).atoms.values()].filter((said) => said === ARRANGEMENT_SAID).length;
    // (kept as they came: [Pt2Cl4(NH3)2] and [Pd2Cl4(PMe3)2] marked at both metals; [Pt2Cl6]2- and [(NH3)2Pt(Cl)2PtCl2] at neither)
    for (const [smiles, n] of [
      ["[NH3][Pt]1(Cl)[Cl][Pt]([NH3])(Cl)[Cl]1", 2],
      ["C[P](C)(C)[Pd]1(Cl)[Cl][Pd]([P](C)(C)C)(Cl)[Cl]1", 2],
      ["Cl[Pt-]1(Cl)[Cl][Pt-](Cl)(Cl)[Cl]1", 0],
      ["[NH3][Pt+]1([NH3])[Cl][Pt-](Cl)(Cl)[Cl]1", 0],
    ] as const)
      expect([smiles, marks(arrangementsMarked(drawnFromSmiles(smiles)))]).toEqual([smiles, n]);
    // (laid out as new, as a typed SMILES's drawing is: the Pd dimer marked at both)
    const pd = drawnFromSmiles("C[P](C)(C)[Pd]1(Cl)[Cl][Pd]([P](C)(C)C)(Cl)[Cl]1");
    const f = (v: number) => v.toFixed(4).padStart(10);
    const index = new Map(pd.atoms.map((a, i) => [a.id, i + 1]));
    const block = ["", "  test", "", `${String(pd.atoms.length).padStart(3)}${String(pd.bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
      ...pd.atoms.map((a) => `${f(a.x)}${f(-a.y)}${f(0)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
      ...pd.bonds.map((b) => `${String(index.get(b.a)).padStart(3)}${String(index.get(b.b)).padStart(3)}${String(b.order).padStart(3)}  0`), "M  END", ""].join("\n");
    expect(marks(await drawingOf(block, MENO))).toBe(2);
  });
});

describe("a four-bond metal drawn as an X, its donors going on", () => {
  it("is cleaned up as the X, its pairs across kept - nickel with phosphines, cis or trans, turned or not; platinum", { timeout: 120000 }, async () => {
    for (const [metal, els, turn] of [["Ni", ["Cl", "P", "Cl", "P"], 0], ["Ni", ["Cl", "Cl", "P", "P"], 0], ["Ni", ["Br", "P", "Br", "P"], 10], ["Pt", ["Cl", "Cl", "P", "P"], 0]] as const) {
    forgetLaidOut();
    const atoms: Model["atoms"] = [{ id: 1, x: 0, y: 0, r: 0.9, el: metal }];
    const bonds: Model["bonds"] = [];
    els.forEach((el, k) => {
      const t = ((45 + 90 * k + turn) * Math.PI) / 180;
      const d = atoms.length + 1;
      atoms.push({ id: d, x: 1.5 * Math.cos(t), y: 1.5 * Math.sin(t), r: 0.9, el });
      bonds.push({ id: 100 + bonds.length, a: 1, b: d, order: 1 });
      if (el !== "P") return;
      for (const s of [-1, 0, 1]) {
        const u = t + (s * Math.PI) / 3;
        atoms.push({ id: atoms.length + 1, x: 1.5 * Math.cos(t) + 1.5 * Math.cos(u), y: 1.5 * Math.sin(t) + 1.5 * Math.sin(u), r: 0.9, el: "C" });
        bonds.push({ id: 100 + bonds.length, a: d, b: atoms.length, order: 1 });
      }
    });
    const drawnModel = { atoms, bonds } as Model;
    const after = await laidOut(drawnModel, MENO);
    const m = after.atoms.find((a) => a.id === 1)!;
    for (const b of after.bonds.filter((x) => x.a === 1 || x.b === 1)) {
      const o = after.atoms.find((a) => a.id === (b.a === 1 ? b.b : b.a))!;
      const t = (Math.atan2(o.y - m.y, o.x - m.x) * 180) / Math.PI;
      expect(Math.abs((((t % 90) + 90) % 90) - 45), `${metal} ${els.join(",")}`).toBeLessThan(1);
    }
    expect(round(after, metal), `${metal} ${els.join(",")}`).toBe(round(drawnModel, metal));
    }
  });
});

describe("a square-planar centre whose donors differ only further out", () => {
  it("is open: [Pt(NH2Me)2(NH2Et)2]2+ is two and two, marked, not four alike", () => {
    const atoms: Model["atoms"] = [{ id: 1, x: 0, y: 0, r: 0.9, el: "Pt", charge: 2 }];
    const bonds: Model["bonds"] = [];
    ["Me", "Me", "Et", "Et"].forEach((g, k) => {
      const t = (k * Math.PI) / 2 + 0.3;
      const n = k + 2;
      atoms.push({ id: n, x: 1.5 * Math.cos(t), y: 1.5 * Math.sin(t), r: 0.9, el: "N", valence: 4 });
      bonds.push({ id: 100 + k, a: 1, b: n, order: 1 });
      atoms.push({ id: 10 + k, x: 2.7 * Math.cos(t), y: 2.7 * Math.sin(t), r: 0.9, el: "C" });
      bonds.push({ id: 200 + k, a: n, b: 10 + k, order: 1 });
      if (g === "Et") {
        atoms.push({ id: 20 + k, x: 3.9 * Math.cos(t), y: 3.9 * Math.sin(t), r: 0.9, el: "C" });
        bonds.push({ id: 300 + k, a: 10 + k, b: 20 + k, order: 1 });
      }
    });
    expect(readMarks(arrangementsMarked({ atoms, bonds } as Model)).atoms.get(1)).toBe(ARRANGEMENT_SAID);
  });
});

describe("a four-bond metal drawn as an upright cross, where the layout would make it the X", () => {
  it("is refused, saying so: the form drawn is kept either way", () => {
    const at = (deg: number) => ({ x: 1.5 * Math.cos((deg * Math.PI) / 180), y: 1.5 * Math.sin((deg * Math.PI) / 180) });
    const pts = [{ x: 0, y: 0 }, at(0), at(90), at(180), at(270)];
    const m = { atoms: pts.map((p, i) => ({ id: i + 1, ...p, r: 0.9, el: i ? "Cl" : "Pt", ...(i ? {} : { charge: -2 }) })), bonds: [2, 3, 4, 5].map((b, k) => ({ id: 10 + k, a: 1, b, order: 1 })) } as Model;
    const job = layoutJob(m);
    const xs = [{ x: 0, y: 0 }, at(45), at(135), at(225), at(315)].map((p) => ({ x: p.x / 1.5, y: p.y / 1.5 }));
    const laid = { x: xs.map((p) => p.x), y: xs.map((p) => p.y), depth: xs.map(() => null), solid: xs.map(() => false), bold: [], toward: [], dashed: [], wedges: [], hydrogens: [] } as unknown as Layout2D;
    expect(() => relayoutFrom(m, m, job, laid)).toThrow(/Pt drawn as an upright cross could not be laid out as one/);
  });
});

describe("the metals a SMILES gives the arrangement of (`metalPairsIn`)", () => {
  /** A MOL block (V2000) of `els` in that order, its atoms on a line, joined by `bonds` (1-based, single). */
  const block = (els: string[], bonds: [number, number][]) =>
    ["", "  test", "", `${String(els.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
      ...els.map((el, k) => `${(1.5 * k).toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
      ...bonds.map(([a, b]) => `${String(a).padStart(3)}${String(b).padStart(3)}  1  0`), "M  END", ""].join("\n");
  // (Cl, M, Cl, N, N: a metal with two chlorides and two ammines, atoms 1 to 5 from `at`)
  const four = (at: number): [number, number][] => [[at + 1, at], [at + 1, at + 2], [at + 1, at + 3], [at + 1, at + 4]];

  it("are only the metals marked at their own atom: of two metals, the one with @SP1, not the other", () => {
    const b = block(["Cl", "Pt", "Cl", "N", "N", "Cl", "Pd", "Cl", "N", "N"], [...four(1), ...four(6)]);
    // (each metal's neighbours as written - the Cl before it, then Cl, N, N; @SP1, a U: the first Cl across the first N - cis)
    expect(metalPairsIn("Cl[Pt@SP1](Cl)(N)N.Cl[Pd](Cl)(N)N", b)).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
    expect(metalPairsIn("Cl[Pt](Cl)(N)N.Cl[Pd@SP1](Cl)(N)N", b)).toEqual([{ metal: 6, pairs: [[5, 8], [7, 9]] }]);
  });

  it("are none where only an organic centre is marked: a [C@H] beside a metal gives the metal nothing", () => {
    const b = block(["Cl", "Pt", "Cl", "N", "N", "C", "C", "F", "Cl"], [...four(1), [6, 7], [7, 8], [7, 9]]);
    expect(metalPairsIn("Cl[Pt](Cl)(N)N.C[C@H](F)Cl", b)).toEqual([]);
  });

  it("are the metal alone where both a metal and an organic centre are marked", () => {
    const b = block(["C", "C", "F", "Cl", "Cl", "Pt", "Cl", "N", "N"], [[1, 2], [2, 3], [2, 4], ...four(5)]);
    // (the Pt's neighbours Cl4, Cl6, N7, N8; @SP1: Cl4 across N7, Cl6 across N8)
    expect(metalPairsIn("C[C@H](F)Cl.Cl[Pt@SP1](Cl)(N)N", b)).toEqual([{ metal: 5, pairs: [[4, 7], [6, 8]] }]);
  });

  it("are none where the block has atoms the SMILES has not, though the SMILES's atoms come first in it", () => {
    const b = block(["Cl", "Pt", "Cl", "N", "N", "Na"], four(1));
    expect(metalPairsIn("Cl[Pt@SP1](Cl)(N)N", b)).toEqual([]);
    expect(metalPairsIn("Cl[Pt@SP1](Cl)(N)N", block(["Cl", "Pt", "Cl", "N", "N"], four(1)))).toEqual([{ metal: 1, pairs: [[0, 3], [2, 4]] }]);
  });
});
