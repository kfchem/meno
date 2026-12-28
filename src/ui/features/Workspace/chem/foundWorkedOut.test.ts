// What is said of a compound found by its name whose service gave its structure alone, worked out by Meno from it (./foundWorkedOut):
// its formula and charge, its parts, its stereocentres and stereo double bonds defined and not. Every MOL block here is hand-written,
// its coordinates set by hand - no plugin run, nothing fetched.
import { describe, expect, it } from "vitest";
import { partsOf, stereoOfBlock, toldOfBlock, workedOut, type WorkOutSteps } from "./foundWorkedOut";
import type { NamedStructure } from "./nameLookup";

/** A V2000 MOL block of atoms (element, x, y, charge) and bonds (from, to - from 1 - order, and its stereo: 1 a wedge, 3 either). */
function block(atoms: [string, number, number, number?][], bonds: [number, number, number, number?][]): string {
  const n = (v: number, w: number) => String(v).padStart(w);
  const x = (v: number) => v.toFixed(4).padStart(10);
  const charged = atoms.flatMap(([, , , c], i) => (c ? [[i + 1, c]] : []));
  return [
    "",
    "  hand-written",
    "",
    `${n(atoms.length, 3)}${n(bonds.length, 3)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map(([el, ax, ay]) => `${x(ax)}${x(ay)}${x(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map(([a, b, order, stereo]) => `${n(a, 3)}${n(b, 3)}${n(order, 3)}${n(stereo ?? 0, 3)}`),
    ...(charged.length ? [`M  CHG${n(charged.length, 3)}${charged.map(([i, c]) => `${n(i, 4)}${n(c, 4)}`).join("")}`] : []),
    "M  END",
    "",
  ].join("\n");
}

// (2-butanol: C1 C2(O5) C3 C4 in a zigzag - its centre C2 wedged to O, or left plain)
const BUTANOL_ATOMS: [string, number, number][] = [
  ["C", 0, 0],
  ["C", 1.299, 0.75],
  ["C", 2.598, 0],
  ["C", 3.897, 0.75],
  ["O", 1.299, 2.25],
];
const butanol = (wedge: boolean) => block(BUTANOL_ATOMS, [[1, 2, 1], [2, 3, 1], [3, 4, 1], [2, 5, 1, wedge ? 1 : 0]]);
// (but-2-ene, in a zigzag - E as drawn - or its double bond drawn crossed, either)
const butene = (either: boolean) => block(BUTANOL_ATOMS.slice(0, 4), [[1, 2, 1], [2, 3, 2, either ? 3 : 0], [3, 4, 1]]);
// (penta-2,3-diene, an allene, and hexa-2,3,4-triene, a cumulene of three double bonds, their runs drawn straight: the allene
//  plain, or wedged at an end; the triene as drawn - its ends cis - or its first double bond crossed, or its end's bond wavy)
const RUN = (n: number, stereo: (i: number) => number = () => 0) =>
  block(
    Array.from({ length: n + 3 }, (_, i): [string, number, number] => ["C", i * 1.3, i === 0 || i === n + 2 ? 0 : 0.75]),
    Array.from({ length: n + 2 }, (_, i): [number, number, number, number] =>
      i === 0 ? [2, 1, 1, stereo(i)] : [i + 1, i + 2, i === n + 1 ? 1 : 2, stereo(i)],
    ),
  );
const ALLENE = RUN(2);
const ALLENE_WEDGED = RUN(2, (i) => (i === 0 ? 1 : 0));
const TRIENE = RUN(3);
const TRIENE_CROSSED = RUN(3, (i) => (i === 1 ? 3 : 0));
const TRIENE_WAVY = RUN(3, (i) => (i === 0 ? 4 : 0));
// (sodium acetate, its ions apart; acetate alone)
const SODIUM_ACETATE = block(
  [
    ["C", 0, 0],
    ["C", 1.299, 0.75],
    ["O", 1.299, 2.25],
    ["O", 2.598, 0, -1],
    ["Na", 5, 0, 1],
  ],
  [[1, 2, 1], [2, 3, 2], [2, 4, 1]],
);
const ACETATE = block(
  [
    ["C", 0, 0],
    ["C", 1.299, 0.75],
    ["O", 1.299, 2.25],
    ["O", 2.598, 0, -1],
  ],
  [[1, 2, 1], [2, 3, 2], [2, 4, 1]],
);
// (a cyclohexane ring, with a methyl on its first atom - and, for 1,4-dimethylcyclohexane, on its fourth)
const RING: [string, number, number][] = [
  ["C", 1.5, 0],
  ["C", 0.75, 1.299],
  ["C", -0.75, 1.299],
  ["C", -1.5, 0],
  ["C", -0.75, -1.299],
  ["C", 0.75, -1.299],
];
const RING_BONDS: [number, number, number][] = [[1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 6, 1], [6, 1, 1]];
const METHYLCYCLOHEXANE = block([...RING, ["C", 3, 0]], [...RING_BONDS, [1, 7, 1]]);
const DIMETHYLCYCLOHEXANE = block([...RING, ["C", 3, 0], ["C", -3, 0]], [...RING_BONDS, [1, 7, 1], [4, 8, 1]]);

/** A pause that gives nothing back to a page: there is none. */
const pause = () => Promise.resolve();

describe("a structure given alone, worked out by Meno", () => {
  it("has the formula and charge Meno reads in it - every hydrogen counted, charges summed - and its covalently bound parts", () => {
    expect(toldOfBlock(butanol(false))).toEqual({ formula: "C4H10O", charge: 0, parts: 1 });
    expect(toldOfBlock(butene(false))).toEqual({ formula: "C4H8", charge: 0, parts: 1 });
    expect(toldOfBlock(SODIUM_ACETATE)).toEqual({ formula: "C2H3NaO2", charge: 0, parts: 2 });
    expect(toldOfBlock(ACETATE)).toEqual({ formula: "C2H3O2-", charge: -1, parts: 1 });
    expect(toldOfBlock(METHYLCYCLOHEXANE)).toEqual({ formula: "C7H14", charge: 0, parts: 1 });
    expect(toldOfBlock("not a MOL block")).toEqual({});
    expect(partsOf({ atoms: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], bonds: [{ a: 1, b: 2 }, { a: 4, b: 3 }] } as never)).toBe(2);
  });

  it("has its stereocentres and stereo double bonds, defined where it gives them, not defined only where the choice changes the compound", async () => {
    expect(await stereoOfBlock(butanol(true), pause)).toEqual({ centres: { defined: 1, undefined: 0 }, doubleBonds: { defined: 0, undefined: 0 } });
    expect(await stereoOfBlock(butanol(false), pause)).toEqual({ centres: { defined: 0, undefined: 1 }, doubleBonds: { defined: 0, undefined: 0 } });
    expect(await stereoOfBlock(butene(false), pause)).toEqual({ centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 1, undefined: 0 } });
    expect(await stereoOfBlock(butene(true), pause)).toEqual({ centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 0, undefined: 1 } });
    // (methylcyclohexane's ring CH no stereocentre; both of 1,4-dimethylcyclohexane's, cis or trans)
    expect(await stereoOfBlock(METHYLCYCLOHEXANE, pause)).toEqual({ centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 0, undefined: 0 } });
    expect(await stereoOfBlock(DIMETHYLCYCLOHEXANE, pause)).toEqual({ centres: { defined: 0, undefined: 2 }, doubleBonds: { defined: 0, undefined: 0 } });
    // (a run counts once, as InChI counts it: an allene's axis with the stereocentres, a cumulene's cis or trans with the double bonds)
    expect(await stereoOfBlock(ALLENE, pause)).toEqual({ centres: { defined: 0, undefined: 1 }, doubleBonds: { defined: 0, undefined: 0 } });
    expect(await stereoOfBlock(ALLENE_WEDGED, pause)).toEqual({ centres: { defined: 1, undefined: 0 }, doubleBonds: { defined: 0, undefined: 0 } });
    expect(await stereoOfBlock(TRIENE, pause)).toEqual({ centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 1, undefined: 0 } });
    expect(await stereoOfBlock(TRIENE_CROSSED, pause)).toEqual({ centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 0, undefined: 1 } });
    expect(await stereoOfBlock(TRIENE_WAVY, pause)).toEqual({ centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 0, undefined: 1 } });
  });

  it("is worked out from its MOL block, or from its SMILES read where something at hand reads it - left as it came where nothing does", async () => {
    const found: NamedStructure = { id: "ID 1", page: "https://names.example.org/1", title: "2-butanol", smiles: "CCC(C)O", structureOnly: true };
    const read: string[] = [];
    const steps = (molblock: WorkOutSteps["molblock"]): WorkOutSteps => ({ molblock, pause, ms: 3000 });
    const reads = steps(async (s) => (read.push(s), butanol(false)));
    expect(await workedOut(found, reads)).toEqual({ ...found, formula: "C4H10O", charge: 0, parts: 1, centres: { defined: 0, undefined: 1 }, doubleBonds: { defined: 0, undefined: 0 } });
    expect(read).toEqual(["CCC(C)O"]);
    // (what the answer says of it besides is kept)
    expect(await workedOut({ ...found, configurationDiffers: true }, steps(async () => butanol(false)))).toMatchObject({ configurationDiffers: true, formula: "C4H10O" });
    const { smiles: _s, ...noSmiles } = found;
    expect(await workedOut({ ...noSmiles, molblock: SODIUM_ACETATE, title: "sodium acetate" }, steps(() => Promise.reject(new Error("never asked"))))).toMatchObject({ formula: "C2H3NaO2", parts: 2 });
    for (const none of [steps(async () => null), steps(() => Promise.reject(new Error("no plugin")))]) expect(await workedOut(found, none)).toEqual(found);
    // (a record the service told all of: as it came, nothing worked out)
    const { structureOnly: _o, ...plain } = noSmiles;
    const told: NamedStructure = { ...plain, smiles: "CCO", formula: "C2H6O", charge: 0, parts: 1, centres: { defined: 0, undefined: 0 }, doubleBonds: { defined: 0, undefined: 0 } };
    expect(await workedOut(told, reads)).toBe(told);
    expect(read).toEqual(["CCC(C)O"]);
  });
});
