import { describe, expect, it } from "vitest";
import { hydrogenSaidOf, pairedOn, RAISED_TO } from "./hydrogenSaid";
import type { IdentityInput } from "./identity";

/** Ethanol read with one H of its CH2 raised: C1 (0) with its methyl C (1), its O (2), the raised H (3) and `twin` - drawn (4) or not. */
const ethanol = (twin: "drawn" | "undrawn" | "none", raised: Partial<IdentityInput["atoms"][number]> = {}): IdentityInput => ({
  atoms: [
    { el: "C", hs: twin === "undrawn" ? 1 : 0 },
    { el: "C", hs: 3 },
    { el: "O", hs: 1 },
    { el: "H", hs: 0, isotope: RAISED_TO, ...raised },
    ...(twin === "drawn" ? [{ el: "H", hs: 0 }] : []),
  ],
  bonds: [
    { a: 0, b: 1, order: 1 },
    { a: 0, b: 2, order: 1 },
    { a: 0, b: 3, order: 1 },
    ...(twin === "drawn" ? [{ a: 0, b: 4, order: 1 as const }] : []),
  ],
});

describe("which of two H's: the H that can be said", () => {
  it("is one of two plain H's on its atom, the other drawn or not", () => {
    expect(pairedOn(ethanol("drawn"), 3)).toBe(0);
    expect(pairedOn(ethanol("undrawn"), 3)).toBe(0);
  });

  it("is none where the atom holds no other H, or more than one", () => {
    expect(pairedOn(ethanol("none"), 3)).toBeNull();
    const methyl: IdentityInput = { atoms: [{ el: "C", hs: 2 }, { el: "C", hs: 3 }, { el: "H", hs: 0, isotope: RAISED_TO }], bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }] };
    expect(pairedOn(methyl, 2)).toBeNull();
  });

  it("is none where the H asked about is not raised, is charged, or is not on one single bond to another element", () => {
    expect(pairedOn(ethanol("drawn", { isotope: undefined }), 3)).toBeNull();
    expect(pairedOn(ethanol("drawn", { isotope: 3 }), 3)).toBeNull();
    expect(pairedOn(ethanol("drawn", { charge: 1 }), 3)).toBeNull();
    expect(pairedOn(ethanol("drawn"), 0)).toBeNull();
    const dihydrogen: IdentityInput = { atoms: [{ el: "H", hs: 0 }, { el: "H", hs: 0, isotope: RAISED_TO }], bonds: [{ a: 0, b: 1, order: 1 }] };
    expect(pairedOn(dihydrogen, 1)).toBeNull();
  });

  it("is none where the other H on its atom is no plain H: a deuterium drawn", () => {
    expect(pairedOn({ ...ethanol("drawn"), atoms: ethanol("drawn").atoms.map((a, i) => (i === 4 ? { ...a, isotope: RAISED_TO } : a)) }, 3)).toBeNull();
  });
});

describe("which of two H's: what the centre made says", () => {
  it("says pro-R of R, pro-S of S, pro-r of r and pro-s of s", () => {
    expect(hydrogenSaidOf({ label: "R" })).toBe("pro-R");
    expect(hydrogenSaidOf({ label: "S" })).toBe("pro-S");
    expect(hydrogenSaidOf({ label: "r" })).toBe("pro-r");
    expect(hydrogenSaidOf({ label: "s" })).toBe("pro-s");
  });

  it("says nothing where no centre is made, or the drawing does not say it", () => {
    expect(hydrogenSaidOf(undefined)).toBeNull();
    expect(hydrogenSaidOf({ why: "alike" })).toBeNull();
    expect(hydrogenSaidOf({ why: "unsure" })).toBeNull();
    expect(hydrogenSaidOf({ label: "E" })).toBeNull();
  });
});
