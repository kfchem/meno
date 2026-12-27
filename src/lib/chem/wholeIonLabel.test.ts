import { describe, expect, it } from "vitest";
import { acsWorldOptions } from "./acs";
import { buildTextLabels, type Atom, type Bond, type LayoutOptions, type TextRun } from "./layout2d";
import { labelRuns } from "./abbreviations";

const opts = (): LayoutOptions => acsWorldOptions([], [], { units: "world" });
const alone = (el: string) => buildTextLabels([{ id: 1, x: 0, y: 0, el } as Atom], opts(), [])[0];
/** A label on the end of one bond, the carbon to its left, or to its right and down, as a ring's: the bond off the sign that ends the label. */
const bonded = (el: string, side: "left" | "right") => {
  const atoms: Atom[] = [
    { id: 1, x: 0, y: 0, el } as Atom,
    { id: 2, x: side === "left" ? -40 : 40, y: side === "left" ? 0 : -23, el: "C" } as Atom,
  ];
  const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }];
  return buildTextLabels(atoms, opts(), bonds).find((l) => l.atom === 0)!;
};
const minus = "−";
/** A charge of one as it is drawn: the sign in its circle. */
const circled = (sign: string): TextRun => ({ text: sign, mark: "charge" });
const isCharge = (r: TextRun) => !!(r.sup || r.mark);

describe("a whole ion written as one label", () => {
  // (the centre is a run of its own: it sits on the atom)
  it.each([
    ["PF6-", "P", "F", "6"],
    ["BF4-", "B", "F", "4"],
    ["SbF6-", "Sb", "F", "6"],
    ["AlCl4-", "Al", "Cl", "4"],
  ])("%s sets its count subscript and its charge raised, in its circle", (el, centre, ligand, count) => {
    const l = alone(el);
    expect(l.runs).toEqual([{ text: centre }, { text: ligand }, { text: count, sub: true }, circled(minus)]);
    expect(l.text).toBe(centre + ligand + count + minus);
    expect(l.runs![l.anchorRun!].text).toBe(centre);
  });

  it("sets the figure of an ion's charge behind its square brackets raised with the sign, however typed: [Re2Cl8]2-", () => {
    const text = (runs: TextRun[]) => runs.map((r) => (r.sub ? "_" : r.sup ? "^" : "") + r.text).join("");
    for (const el of ["[Re2Cl8]2-", "[Re2Cl8]^2-", "[Re2Cl8]-2"]) expect(text(alone(el).runs!), el).toBe(`[Re_2Cl_8]^2${minus}`);
    expect(text(alone("[SiF6]2-").runs!)).toBe(`[SiF_6]^2${minus}`);
  });

  it("sets the charge once, its sign as the label's runs have it, a minus the minus sign U+2212", () => {
    for (const el of ["PF6-", "BF4-", "SbF6-", "AlCl4-", "NMe3+", "NH4+", "ClO4-", "OTf-"]) {
      const own = alone(el).runs!;
      const plain = labelRuns(el);
      expect(own[own.length - 1]).toEqual(circled(plain[plain.length - 1].text));
      expect(own.filter(isCharge)).toHaveLength(1);
    }
  });

  it("raises the charge on a bonded label too, after the label and not before it", () => {
    for (const side of ["left", "right"] as const) {
      const runs = bonded("NMe3+", side).runs as TextRun[];
      expect(runs.filter(isCharge).map((r) => r.text)).toEqual(["+"]);
      expect(runs[runs.length - 1]).toEqual(circled("+"));
    }
  });

  it("reads an ion that is a group outward from a bond on its right, the charge still last: Me3N+", () => {
    const l = bonded("NMe3+", "right");
    expect(l.runs).toEqual([{ text: "Me" }, { text: "3", sub: true }, { text: "N" }, circled("+")]);
    expect(l.runs![l.anchorRun!].text).toBe("N");
  });

  it("leaves a label with no charge as it was", () => {
    expect(alone("OAc").runs).toEqual([{ text: "O" }, { text: "Ac" }]);
    expect(alone("CO2Me").runs).toEqual([{ text: "C" }, { text: "O" }, { text: "2", sub: true }, { text: "Me" }]);
  });

  it("leaves a charged label that is read outward from a bond on its right as it was (the other path)", () => {
    expect(bonded("NH4+", "right").runs).toEqual([{ text: "N" }, { text: "H" }, { text: "4", sub: true }, circled("+")]);
    expect(bonded("Cl-", "right").runs).toEqual([{ text: "C" }, { text: "l" }, circled(minus)]);
    // (words, their last letter at the bond)
    expect(bonded("SO4 2-", "right").runs).toEqual([{ text: "S" }, { text: "O" }, { text: "4", sub: true }, { text: ` 2${minus}`, sup: true, part: true }]);
  });

  it("sets a charge of two raised, its figure with its sign, in no circle", () => {
    expect(alone("SO4 2-").runs).toEqual([{ text: "S" }, { text: "O" }, { text: "4", sub: true }, { text: ` 2${minus}`, sup: true, part: true }]);
    expect(alone("SO42-").runs).toEqual([{ text: "S" }, { text: "O" }, { text: "4", sub: true }, { text: `2${minus}`, sup: true, part: true }]);
  });

  it("turns a ion read from a bond on its right with its charge last, raised, the atom still on the bond", () => {
    const l = bonded("PF6-", "right");
    expect(l.runs).toEqual([{ text: "F" }, { text: "6", sub: true }, { text: "P" }, circled(minus)]);
    expect(l.runs![l.anchorRun!].text).toBe("P");
  });
});
