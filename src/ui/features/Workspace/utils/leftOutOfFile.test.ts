import { describe, expect, it } from "vitest";
import { WRITERS, type WriterId } from "../../../../lib/io/writers";
import type { Drawn } from "../store/types";
import { apartFromArrowSaid, leftOutOfFileSaid, saidOnCard } from "./leftOutOfFile";
import { drawnFromSmiles } from "./smilesDrawn";

/** Benzoic acid drawn, and caffeine in 3D beside it (its atoms no matter here). */
const acid = drawnFromSmiles("OC(=O)c1ccccc1");
const solid = { atoms: [{ el: "C", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 9, y: 0 } };
const both = { ...acid, molecules3d: [solid] } as unknown as Drawn;
const said = (id: WriterId, part: Drawn) => leftOutOfFileSaid(WRITERS[id], part);

describe("what a kind of file has no room for of what is chosen", () => {
  it("is said of a drawing chosen with a molecule in 3D, by the kinds that hold the one, or both", () => {
    expect(said("pdb", both)).toEqual(["Not in the PDB file: a structure drawn."]);
    expect(said("xyz", both)).toEqual(["Not in the XYZ file: a structure drawn."]);
    expect(said("mol", both)).toEqual(["Not in the MOL file: a molecule in 3D."]);
    for (const id of ["sdf", "svg", "png", "pdf"] as const) expect(said(id, both), id).toEqual([]);
    // (a plugin's writer is given the molecules in 3D alone)
    expect(leftOutOfFileSaid({ id: "cif", by: "somebody", name: "mmCIF file" }, both)).toEqual(["Not in the mmCIF file: a structure drawn."]);
  });

  it("counts a salt's ions as one structure, and names each other thing: arrows, plus signs, words, shapes, pictures, PDFs", () => {
    const salt = drawnFromSmiles("CC(=O)[O-].[Na+]");
    const part = {
      ...salt,
      arrows: [{ id: 90, x: 40, y: 0, angle: 0, length: 3 }],
      pluses: [{ id: 91, x: 60, y: 0 }, { id: 92, x: 70, y: 0 }],
      captions: [{ id: 93, x: 0, y: -9, text: "80 C" }],
      shapes: [{}],
      inks: [{}],
      pictures: [{ media: "image/png" }, { media: "video/mp4" }],
      pdfs: [{}],
      undrawn: ["a table"],
      molecules3d: [solid],
    } as unknown as Drawn;
    const rest = "a shape, words, handwriting, a picture, a film, a PDF and a table.";
    expect(said("pdb", part)).toEqual([`Not in the PDB file: a structure drawn, an arrow, 2 plus signs, ${rest}`]);
    expect(said("sdf", part)).toEqual([`Not in the SD file: an arrow, 2 plus signs, ${rest}`]);
    // (the arrow and the plus signs are the reaction an RXN file says)
    expect(said("rxn", part)).toEqual([`Not in the RXN file: a molecule in 3D, ${rest}`]);
    expect(said("svg", part)).toEqual(["Not in the SVG picture: a PDF and a table."]);
    expect(said("pdf", part)).toEqual(["Not in the PDF: a table."]);
  });

  it("is nothing for an SD file of a structure's own words, which are its record's, nor of a set whose structures it writes", () => {
    const own = { ...acid, captions: [{ id: 93, x: 0, y: -9, text: "1a", of: { atom: acid.atoms[0].id } }] } as unknown as Drawn;
    expect([said("sdf", own), said("mol", own)]).toEqual([[], ["Not in the MOL file: words."]]);
    const held = { atoms: [], bonds: [], undrawn: ["2 sets"], flow: { sets: [{ id: 1, x0: 0, y0: 0, x1: 9, y1: 9, drawnCollection: [acid] }, { id: 2, x0: 20, y0: 0, x1: 29, y1: 9 }], steps: [], wires: [] } } as unknown as Drawn;
    expect([said("sdf", held), said("mol", held)]).toEqual([["Not in the SD file: a set."], ["Not in the MOL file: 2 sets."]]);
  });

  it("names the structures apart from the arrow, which an RXN file has no room for, before it is written; none where all are in the reaction", () => {
    const pair = (id: number, x: number, el: string) => [{ id, x, y: 0, el: "C" }, { id: id + 1, x: x + 1.8, y: 0, el }];
    const page = (far: number) => ({ atoms: [...pair(1, 0, "O"), ...pair(3, 12, "Cl"), ...pair(5, 13.8 + far, "N")], bonds: [1, 3, 5].map((a, i) => ({ id: 100 + i, a, b: a + 1, order: 1 })), arrows: [{ id: 200, x: 6.9, y: 0, angle: 0, length: 7 }] }) as unknown as Drawn;
    const far = page(12);
    let asked = 0;
    const said = () => apartFromArrowSaid(far, () => (asked++, far));
    expect(said()).toEqual([{ named: "CH5N", then: " stands apart from the arrow and what is beside it, so it is not written. To take it in, draw a plus sign between it and the structure beside it, or move it nearer." }]);
    // (worked out once for each part chosen)
    expect([said(), asked]).toEqual([said(), 1]);
    const alone = { ...far, atoms: far.atoms.slice(0, 4), bonds: far.bonds.slice(0, 2) } as Drawn;
    expect(apartFromArrowSaid(alone, () => alone)).toEqual([]);
  });

  it("is said once: a picture is made of the part without what its card said, any other file of the part as it is", () => {
    const part = { ...acid, pdfs: [{}], undrawn: ["a table"] } as unknown as Drawn;
    expect(saidOnCard(WRITERS.svg, part)).toMatchObject({ pdfs: undefined, undrawn: undefined });
    // (a PDF draws the PDFs on the page)
    expect(saidOnCard(WRITERS.pdf, part)).toMatchObject({ pdfs: [{}], undrawn: undefined });
    expect(saidOnCard(WRITERS.mol, part)).toBe(part);
    // (a journal's column says its own as it is written)
    const column = { ...part, column: {} } as unknown as Drawn;
    expect([said("svg", column), saidOnCard(WRITERS.svg, column)]).toEqual([[], column]);
  });
});
