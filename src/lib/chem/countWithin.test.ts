import { describe, expect, it } from "vitest";
import { unplacedAbbreviation, type WayOut } from "./abbreviationPlace";

// Whose a 2 is in a label that writes NCO2 or NCS2: the CO2's where what is left after the N is a group (CO2Me), the NCO's in brackets, or
// where no CO2 could end so. Each read on its bonds and told as its heavy atoms, each with its element's neighbours; null, words.

const ONE: WayOut = { x: -1, y: 0 };
const DOUBLE: WayOut = { x: -1, y: 0, order: 2 };
const TWO: WayOut[] = [{ x: -1, y: 0, order: 1 }, { x: 1, y: 0, order: 1 }];

/** The bonds of a label's first atom, and the atoms each N is on: "P: N N C; N: C P" - or null where it reads as nothing. */
function reads(label: string, ways: WayOut | WayOut[] | null): string | null {
  const s = unplacedAbbreviation(label, ways);
  if (!s) return null;
  const on = (i: number) => s.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])).map((j) => s.atoms[j].el).sort().join(" ");
  const first = s.attach[0] ?? 0;
  return [first, ...s.atoms.flatMap((a, i) => (a.el === "N" && i !== first ? [i] : []))].map((i) => `${s.atoms[i].el}: ${on(i)}`).join("; ");
}

describe("the 2 of a label that writes NCO2", () => {
  it("is the CO2's where a CO2 that goes on is written, and the label words where its chain leaves the N a bond short", () => {
    for (const label of ["PNCO2Me", "PNCO2Et", "PNCO2Ph", "PNCO2H", "SiNCO2Me", "BNCO2Me", "NNCO2Me", "PNCS2Me", "CH2NCO2Me"])
      for (const ways of [null, ONE, DOUBLE, TWO]) expect(reads(label, ways), label).toBeNull();
  });

  it("is read by the chain where every atom of it has its bonds", () => {
    const table: [string, WayOut | WayOut[] | null, string][] = [
      ["PNHCO2Me", DOUBLE, "P: N; N: C P"],
      ["PN(Me)CO2Me", TWO, "P: N; N: C C P"],
      ["PN(CO2Me)2", TWO, "P: N; N: C C P"],
      ["CH2NHCO2Me", ONE, "C: N; N: C C"],
      ["Me2NCO2H", null, "N: C C C"],
    ];
    for (const [label, ways, as] of table) expect(reads(label, ways), label).toBe(as);
  });

  it("is the NCO's in brackets, and where no CO2 ends so, as before", () => {
    const table: [string, WayOut | WayOut[] | null, string][] = [
      ["P(NCO)2Me", null, "P: C N N; N: C P; N: C P"],
      ["PNCO2", ONE, "P: N N; N: C P; N: C P"],
      ["PNCO2Cl", null, "P: Cl N N; N: C P; N: C P"],
      ["SiNCO2Me2", null, "Si: C C N N; N: C Si; N: C Si"],
      ["SiNCO4", null, "Si: N N N N; N: C Si; N: C Si; N: C Si; N: C Si"],
      ["PSCN2", ONE, "P: S S; N: C; N: C"],
      ["PCN2", ONE, "P: C C; N: C; N: C"],
      ["NCO", ONE, "N: C"],
      ["CO2Me", ONE, "C: O O"],
      ["NCO2Me", TWO, "N: C"],
      ["NCS2Me", TWO, "N: C"],
      ["N(CO2Me)2", ONE, "N: C C"],
    ];
    for (const [label, ways, as] of table) expect(reads(label, ways), label).toBe(as);
  });
});
