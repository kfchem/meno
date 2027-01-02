import { describe, expect, it } from "vitest";
import { isotopeMass, standardWeight } from "./isotopes";
import { massesOf, mostAbundant, weightPrinted, written, type Composition } from "./masses";

/** A composition from counts: { C: 2, H: 3 }. */
const made = (counts: Record<string, number>, charge = 0): Composition => ({ atoms: Object.entries(counts).map(([el, n]) => ({ el, n })), charge });
const text = (q: { text: string } | { why: string }) => ("text" in q ? q.text : q.why);
const ions = (m: ReturnType<typeof massesOf>) => m.ions.map((r) => `${r.ion} ${r.mz}`);

describe("the tables", () => {
  it("has the mass of every element's most abundant isotope, and a weight for the same elements", () => {
    const all = [...mostAbundant()];
    expect(all.length).toBe(84);
    for (const [el, a] of all) {
      expect(isotopeMass(el, a), el).toBeDefined();
      // (a weight mistyped: each against the table a centre of mass is taken with, the middle of an interval or an older value)
      expect(Math.abs(Number(weightPrinted(el)) - standardWeight(el)!), el).toBeLessThan(0.03);
    }
  });
  it("takes the most abundant, not the lightest", () => {
    const a = mostAbundant();
    expect(["Li", "B", "Fe", "Se", "Pd", "Ag", "Cd", "Sn", "Te", "Xe", "Pt", "Hg"].map((el) => `${a.get(el)}${el}`).join(" ")).toBe("7Li 11B 56Fe 80Se 106Pd 107Ag 114Cd 120Sn 130Te 132Xe 195Pt 202Hg");
  });
  it("has each nuclide's mass in at most 11 decimals, as it is counted", () => {
    for (const [el, a] of mostAbundant()) expect(Number(isotopeMass(el, a)!.toFixed(11))).toBe(isotopeMass(el, a));
  });
});

describe("rounding", () => {
  const unit = BigInt(10) ** BigInt(15);
  it("is half away from zero, once, on the decimal value", () => {
    expect(written((BigInt(206285) * unit) / BigInt(1000), 2)).toBe("206.29");
    expect(written((BigInt(-206285) * unit) / BigInt(1000), 2)).toBe("-206.29");
    expect(written((BigInt(10049999) * unit) / BigInt(1000000), 2)).toBe("10.05");
    expect(written((BigInt(1004999) * unit) / BigInt(1000000), 2)).toBe("1.00");
    expect(written(BigInt(0), 4)).toBe("0.0000");
  });
});

describe("known compounds, by hand", () => {
  it("ibuprofen, C13H18O2", () => {
    const m = massesOf(made({ C: 13, H: 18, O: 2 }));
    // 13 x 12.011 + 18 x 1.0080 + 2 x 15.999 = 156.143 + 18.144 + 31.998 = 206.285
    expect(text(m.weight)).toBe("206.29");
    // 13 x 12 + 18 x 1.00782503223 + 2 x 15.99491461957 = 156 + 18.14085058014 + 31.98982923914 = 206.13067981928
    expect(text(m.exactMass)).toBe("206.1307");
    // 156.143/206.285, 18.144/206.285, 31.998/206.285
    expect(text(m.analysis)).toBe("C, 75.69; H, 8.80; O, 15.51");
    // + 1.00782503223 - 0.00054857991; + 22.9897692820 - 0.00054857991; - 1.00782503223 + 0.00054857991
    expect(ions(m)).toEqual(["[M+H]+ 207.1380", "[M+Na]+ 229.1199", "[M-H]- 205.1234"]);
  });
  it("caffeine, C8H10N4O2", () => {
    const m = massesOf(made({ C: 8, H: 10, N: 4, O: 2 }));
    // 96.088 + 10.080 + 4 x 14.007 + 31.998 = 194.194; 96 + 10.0782503223 + 4 x 14.00307400443 + 31.98982923914 = 194.08037557916
    expect([m.weight, m.exactMass, m.analysis].map(text)).toEqual(["194.19", "194.0804", "C, 49.48; H, 5.19; N, 28.85; O, 16.48"]);
    expect(ions(m)[0]).toBe("[M+H]+ 195.0877");
  });
  it("an ion's mass has its electrons counted: tetrabutylammonium, acetate, a dication", () => {
    // 192 + 36 x 1.00782503223 + 14.00307400443 = 242.28477516471, less 0.00054857991 = 242.28422658480
    const cation = massesOf(made({ C: 16, H: 36, N: 1 }, 1));
    expect([cation.formula, text(cation.exactMass), ...ions(cation)]).toEqual(["C16H36N+", "242.2842", "M+ 242.2842"]);
    // 24 + 3.02347509669 + 31.98982923914 = 59.01330433583, and 0.00054857991 more = 59.01385291574
    const anion = massesOf(made({ C: 2, H: 3, O: 2 }, -1));
    expect([anion.formula, text(anion.exactMass), ...ions(anion)]).toEqual(["C2H3O2-", "59.0139", "M- 59.0139"]);
    // 96 + 22.17215070906 + 28.00614800886 = 146.17829871792, less 2 x 0.00054857991 = 146.17720155810; over 2 = 73.08860077905
    const two = massesOf(made({ C: 8, H: 22, N: 2 }, 2));
    expect([two.formula, text(two.exactMass), ...ions(two)]).toEqual(["C8H22N2+2", "146.1772", "M2+ 73.0886"]);
  });
  it("an iodide to two decimals: iodoform", () => {
    // 12.011 + 1.0080 + 3 x 126.90447 = 393.73241
    expect(text(massesOf(made({ C: 1, H: 1, I: 3 })).weight)).toBe("393.73");
  });
  it("nuclides named count by their own mass: C6D6, 13C-urea, CDCl3", () => {
    // 72 + 6 x 2.01410177812 = 84.08461066872; 72.066 + 12.08461066872 = 84.15061066872
    const d = massesOf(made({ C: 6, D: 6 }));
    expect([d.formula, text(d.weight), text(d.exactMass), text(d.analysis), ...ions(d)]).toEqual(["C6D6", "84.15", "84.0846", "C, 85.64; D, 14.36", "[M+H]+ 85.0919", "[M+Na]+ 107.0738"]);
    // 13.00335483507 + 4.03130012892 + 28.00614800886 + 15.99491461957 = 61.03571759242
    const u = massesOf({ atoms: [{ el: "C", isotope: 13, n: 1 }, { el: "H", n: 4 }, { el: "N", n: 2 }, { el: "O", n: 1 }], charge: 0 });
    expect([u.formula, text(u.exactMass)]).toEqual(["[13C]H4N2O", "61.0357"]);
    expect(massesOf(made({ C: 1, D: 1, Cl: 3 })).formula).toBe("CDCl3");
  });
  it("says why an element without a weight has none", () => {
    const m = massesOf(made({ Na: 1, O: 4, Tc: 1 }));
    expect([text(m.weight), text(m.exactMass), text(m.analysis), m.ions.length]).toEqual(["Tc has no standard atomic weight", "Tc has no most abundant isotope", "Tc has no standard atomic weight", 0]);
  });
  it("is exact at 2,000 atoms", () => {
    // 1000 x 12 + 1000 x 1.00782503223 = 13007.82503223
    expect(text(massesOf(made({ C: 1000, H: 1000 })).exactMass)).toBe("13007.8250");
  });
});
