import { describe, expect, it } from "vitest";
import { identity } from "../../../../lib/chem/identity";
import { pageTextFrom, type PageText } from "../../../../lib/pdf/text";
import type { Model } from "../store/types";
import { structureInputOf } from "../workflow/entries";
import { readMarks } from "./readMarks";
import { drawnFromSmiles } from "./smilesDrawn";
import { statedAfter, statedInCaption, statedOn, valueRead, withGroupsStated } from "./statedGroups";

/**
 * What a PDF says a number's R groups are, and a family's drawing with them
 * filled in (docs/PDF.md, *A family's generic drawing*). Every line and
 * table here is invented.
 */
const groups = (after: string) => Object.fromEntries(statedAfter(after));

describe("a group as it is printed", () => {
  it("reads as the one group or element it names, in the letters it is printed in", () => {
    for (const [printed, read] of [
      ["Me", "Me"],
      ["H", "H"],
      ["OH", "OH"],
      ["NH2", "NH2"],
      ["t-Bu", "t-Bu"],
      ["CF 3", "CF3"],
      ["CO 2 Me", "CO2Me"],
      ["4\u2010MeOC6H4", "4-MeOC6H4"],
      ["Ph.", "Ph"],
    ])
      expect([printed, valueRead(printed)]).toEqual([printed, read]);
  });
  it("reads as nothing where it is no one group", () => {
    for (const printed of ["alkyl", "aryl", "Me or Et", "Me/Et", "see text", "R'", "Ar", "as above", "", "H2O", "me", "no", "--"]) expect([printed, valueRead(printed)]).toEqual([printed, null]);
  });
});

describe("the groups stated after a number", () => {
  it("are read by their names, however the line sets them", () => {
    expect(groups(", R = Me")).toEqual({ R: "Me" });
    expect(groups(" (R = Me), 4b (R = Cl)")).toEqual({ R: "Me" });
    expect(groups(": R1 = OMe, R2 = H, 85%")).toEqual({ R1: "OMe", R2: "H" });
    expect(groups(" R\u00b9 = R\u00b2 = Me; 72%")).toEqual({ R1: "Me", R2: "Me" });
    expect(groups(", n = 1, R\u2032 = Ph")).toEqual({ "R'": "Ph" });
    expect(groups(", 85%, Ar = 2,4-Cl2C6H3")).toEqual({ Ar: "2,4-Cl2C6H3" });
    expect(groups(", R = CH(CH3)2, X = O")).toEqual({ R: "CH(CH3)2", X: "O" });
    expect(groups(", R = Me 85%")).toEqual({ R: "Me" });
    expect(groups(", R = Me (85%)")).toEqual({ R: "Me" });
  });
  it("are none where the line lists several, or says something else", () => {
    // (which of the two is this number's is not said)
    expect(groups(", R = Me, Et")).toEqual({});
    expect(groups(", R = alkyl")).toEqual({});
    expect(groups(", R1 = Me, R2 = alkyl")).toEqual({ R1: "Me" });
    expect(groups(" was made from 3 (R = Me)")).toEqual({});
    expect(groups(",b (R = Me)")).toEqual({});
    expect(groups("")).toEqual({});
  });
  it("are a caption's only for the number the caption is of", () => {
    expect(Object.fromEntries(statedInCaption("4a, R = Me", "4a"))).toEqual({ R: "Me" });
    expect(Object.fromEntries(statedInCaption("4a (R = Me)", "4a"))).toEqual({ R: "Me" });
    expect(Object.fromEntries(statedInCaption("4a, R = Me", "4b"))).toEqual({});
  });
});

/** A page of words, each at its left edge and its line: letters 5 points wide and 8 high, 14 points a line. */
function page(lines: readonly (readonly [number, string][])[]): PageText {
  let text = "";
  const boxes: ([number, number, number, number] | null)[] = [];
  lines.forEach((cells, k) => {
    cells.forEach(([x, words], j) => {
      if (j) {
        text += " ";
        boxes.push(null);
      }
      [...words].forEach((c, i) => {
        text += c;
        boxes.push(c === " " ? null : [x + 5 * i, 100 + 14 * k, x + 5 * i + 4.5, 108 + 14 * k]);
      });
    });
    text += "\r\n";
    boxes.push(null, null);
  });
  return pageTextFrom(text, boxes);
}
const table = (t: PageText) => statedOn(t).map((s) => [s.label, Object.fromEntries(s.groups)]);

describe("the groups a page states", () => {
  it("are read down a table's columns, each number's from its own row", () => {
    const t = page([
      [[50, "Entry"], [100, "Product"], [160, "R1"], [200, "R2"], [260, "Yield (%)"]],
      [[50, "1"], [100, "6a"], [160, "Me"], [200, "H"], [260, "85"]],
      [[50, "2"], [100, "6b"], [160, "OMe"], [200, "Cl"], [260, "71"]],
      [[50, "3"], [100, "7"], [160, "H"], [200, "alkyl"], [260, "64"]],
    ]);
    // (an entry's number is no compound's; a cell that is no one group left out of its row)
    expect(table(t)).toEqual([
      ["6a", { R1: "Me", R2: "H" }],
      ["6b", { R1: "OMe", R2: "Cl" }],
      ["7", { R1: "H" }],
    ]);
  });
  it("are none in a table whose number's column is not the compounds', whose row is empty there, or that is set in two halves", () => {
    // (an entry's own number, lettered as a member's is)
    expect(table(page([[[50, "Entry"], [100, "Product"], [160, "R"]], [[50, "1a"], [100, "6a"], [160, "Me"]]]))).toEqual([["6a", { R: "Me" }]]);
    // (a plain number under a heading that names no compound)
    expect(table(page([[[50, "Run"], [100, "Time"], [160, "R"]], [[50, "1"], [100, "12"], [160, "Me"]]]))).toEqual([]);
    expect(table(page([[[50, "Product"], [160, "R"], [220, "Yield"]], [[50, "6a"], [220, "85"]]]))).toEqual([]);
    expect(table(page([[[50, "Product"], [110, "R"], [160, "Product"], [220, "R"]], [[50, "6a"], [110, "Me"], [160, "6b"], [220, "Et"]]]))).toEqual([]);
    // (a line far under the table is none of its rows)
    expect(table(page([[[50, "Product"], [160, "R"]], [[50, "6a"], [160, "Me"]], [], [], [], [], [[50, "6b"], [160, "Et"]]]))).toEqual([["6a", { R: "Me" }]]);
  });
  it("are read in the text just after a member's number", () => {
    expect(table(page([[[50, "Esters 8a (R = Me) and 8b (R = Et) were made; 8c was not."]]]))).toEqual([
      ["8a", { R: "Me" }],
      ["8b", { R: "Et" }],
    ]);
    expect(table(page([[[50, "The rate k = 3 of 8a and T = 25 of 8b."]]]))).toEqual([]);
  });
});

/** A drawing whose every atom marked `*` is labelled in turn as `labels` say. */
function family(smiles: string, ...labels: string[]): Model {
  const m = drawnFromSmiles(smiles);
  let k = 0;
  return { ...m, atoms: m.atoms.map((a) => (a.el === "*" ? { ...a, el: labels[k++] } : a)) };
}
const made = (m: Model, stated: Record<string, string>) => {
  const out = withGroupsStated(m, new Map(Object.entries(stated)), 3);
  return out && structure(out);
};
/** The structure a drawing is, its groups written out: Meno's identity of it. */
const structure = (m: Model) => identity(structureInputOf(m).input).text;
const same = (smiles: string) => structure(drawnFromSmiles(smiles));

describe("a family's drawing with a number's groups filled in", () => {
  it("is that number's structure, by known answers", () => {
    const anisole = "*c1ccc(C=O)cc1";
    expect(made(family(anisole, "R"), { R: "Me" })).toBe(same("Cc1ccc(C=O)cc1"));
    expect(made(family(anisole, "R"), { R: "H" })).toBe(same("[H]c1ccc(C=O)cc1"));
    expect(made(family(anisole, "R"), { R: "OH" })).toBe(same("Oc1ccc(C=O)cc1"));
    expect(made(family(anisole, "R1"), { R1: "NO2" })).toBe(same("O=[N+]([O-])c1ccc(C=O)cc1"));
    // (a place within a label)
    expect(made(family(anisole, "OR"), { R: "Me" })).toBe(same("COc1ccc(C=O)cc1"));
    expect(made(family(anisole, "OR"), { R: "H" })).toBe(same("Oc1ccc(C=O)cc1"));
    expect(made(family(anisole, "CO2R"), { R: "Et" })).toBe(same("CCOC(=O)c1ccc(C=O)cc1"));
    expect(made(family(anisole, "NHR"), { R: "H" })).toBe(same("Nc1ccc(C=O)cc1"));
    // (propyl, not praseodymium)
    expect(made(family(anisole, "R"), { R: "Pr" })).toBe(same("CCCc1ccc(C=O)cc1"));
    // (two places, each its own; one name at two)
    expect(made(family("*c1ccc(*)cc1", "R1", "R2"), { R1: "Me", R2: "Cl" })).toBe(same("Cc1ccc(Cl)cc1"));
    expect(made(family("*c1ccc(*)cc1", "R", "R"), { R: "Me" })).toBe(same("Cc1ccc(C)cc1"));
    // (an X in a ring, by the bonds it has there)
    expect(made(family("*1CCNCC1", "X"), { X: "O" })).toBe(same("O1CCNCC1"));
    expect(made(family("*1CCOCC1", "X"), { X: "NH" })).toBe(same("N1CCOCC1"));
  });
  it("has each group filled in marked, by its name, what it is and the page that says so, and nothing else", () => {
    const m = family("*c1ccc(*)cc1", "R1", "OR2");
    const read: Model = { ...m, atoms: m.atoms.map((a) => (a.el === "R1" ? { ...a, unsure: { said: ["was not read as an element or a group"], as: "R1" } } : a)) };
    const out = withGroupsStated(read, new Map([["R1", "Cl"], ["R2", "Me"]]), 3)!;
    expect(out.atoms.flatMap((a) => (a.unsure ? [[a.el, a.unsure.said]] : []))).toEqual([
      ["Cl", ["Filled in: R1 = Cl (p. 3)"]],
      ["OMe", ["Filled in: R2 = Me (p. 3)"]],
    ]);
    // (each stands until its atom is changed)
    expect([...readMarks(out).atoms.keys()]).toEqual(out.atoms.filter((a) => a.unsure).map((a) => a.id));
    // (where every atom stands, and every bond, as drawn)
    expect(out.atoms.map((a) => [a.id, a.x, a.y])).toEqual(m.atoms.map((a) => [a.id, a.x, a.y]));
    expect(out.bonds).toEqual(m.bonds);
  });
  it("keeps the configuration drawn", () => {
    const m = family("*O[C@@H](C)c1ccccc1", "R");
    expect(made(m, { R: "Me" })).toBe(same("CO[C@@H](C)c1ccccc1"));
    expect(made(m, { R: "Me" })).not.toBe(same("CO[C@H](C)c1ccccc1"));
    // (the group on the centre itself)
    expect(made(family("*[C@@H](O)c1ccccc1", "R"), { R: "Me" })).toBe(same("C[C@@H](O)c1ccccc1"));
  });
  it("is none where a place has no group stated, or one that cannot stand there", () => {
    const ring = "*c1ccc(C=O)cc1";
    expect(made(family(ring, "R"), {})).toBeNull();
    expect(made(family("*c1ccc(*)cc1", "R1", "R2"), { R1: "Me" })).toBeNull();
    // (an O with one bond is an OH the PDF did not say)
    expect(made(family(ring, "X"), { X: "O" })).toBeNull();
    expect(made(family("*1CCNCC1", "X"), { X: "N" })).toBeNull();
    expect(made(family("*1CCNCC1", "X"), { X: "Me" })).toBeNull();
    // (an NR2: two R, or the one named R2)
    expect(made(family(ring, "NR2"), { R: "Me", R2: "Me" })).toBeNull();
    // (S and i-propyl run together are no silicon)
    expect(made(family(ring, "SR"), { R: "iPr" })).toBeNull();
  });

  it("puts a group stated in place of a number's R though a hydrogen bond is drawn to it", () => {
    // (ROH read as phenol, its label OR held to a water)
    const ring = drawnFromSmiles("Cc1ccccc1");
    const m: Model = { atoms: [...ring.atoms.map((a, i) => (i ? a : { ...a, el: "OR" })), { id: 900, el: "O", x: ring.atoms[0].x + 3, y: ring.atoms[0].y, r: 0.3 }], bonds: ring.bonds };
    const held: Model = { ...m, bonds: [...m.bonds, { id: 901, a: ring.atoms[0].id, b: 900, order: 1, hydrogen: true }] };
    const labelOf = (x: Model) => withGroupsStated(x, new Map([["R", "H"]]), 1)?.atoms[0].el;
    expect(labelOf(m)).toBe("O");
    expect(labelOf(held)).toBe("O");
  });
});
