// A complex put down: only those of its groups that drawn out would lie on another part of it, or keep the cis or trans given from
// showing, are written by name; every other is drawn out. One rule for a SMILES typed and for a name of the dictionary.
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument, type WrittenAsLabel } from "../document";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { namedDrawn } from "../utils/quickAddSmiles";
import { complexPlaced } from "./cleanUp";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { fewestNamed, liesOnItself, type NamedOf } from "./namedWhereCrossed";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const PPh3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
const PCy3 = "P(C1CCCCC1)(C1CCCCC1)C1CCCCC1";
const XPHOS = "CC(C)c1cc(C(C)C)cc(C(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)";
const style = styleOf(createWorkspaceDocument().getState().style);
const typed = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, style));
const identity = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
/** The groups written by name, each with how many. */
const names = (m: Model): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const a of m.atoms) if (/^(PPh3|PCy3|Cy|Ph|OMs|Me|iPr|Tipp|NHMe)$/.test(a.el)) out[a.el] = (out[a.el] ?? 0) + 1;
  return out;
};
const notGiven = (m: Model) => m.atoms.some((a) => a.unsure?.said.some((s) => s.includes(ARRANGEMENT_SAID)));

describe("a complex put down from a SMILES", () => {
  const out: [string, string, Record<string, number>][] = [
    ["trans-PdCl2(PPh3)2", `Cl[Pd@SP2](Cl)(<-${PPh3})<-${PPh3}`, {}],
    ["cis-PdCl2(PPh3)2", `Cl[Pd@SP1](Cl)(<-${PPh3})<-${PPh3}`, { PPh3: 2 }],
    ["cis-PtCl2(PCy3)2", `Cl[Pt@SP1](Cl)(<-${PCy3})<-${PCy3}`, { PCy3: 2 }],
    ["Pd(PPh3)4", `[Pd](<-${PPh3})(<-${PPh3})(<-${PPh3})<-${PPh3}`, {}],
    ["RhCl(PPh3)3", `Cl[Rh](<-${PPh3})(<-${PPh3})<-${PPh3}`, {}],
    ["the first Grubbs catalyst", `Cl[Ru](Cl)(=Cc1ccccc1)(<-${PCy3})<-${PCy3}`, {}],
    ["XPhos Pd G1", `${XPHOS}->[Pd]%11(Cl)c%12ccccc%12CC[NH2]->%11`, { Cy: 2 }],
    ["XPhos Pd G2", `${XPHOS}->[Pd]%11(Cl)c%12ccccc%12-c%13ccccc%13[NH2]->%11`, { Cy: 2 }],
    ["XPhos Pd G3", `${XPHOS}->[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH2]->%11`, {}],
    ["(cinnamyl)PdCl(PPh3)", "c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(c4ccccc4)(c5ccccc5)c6ccccc6", { PPh3: 1 }],
  ];
  it.each(out)("%s", async (_, smiles, want) => {
    const m = await typed(smiles);
    expect(names(m)).toEqual(want);
    expect(liesOnItself(m)).toEqual([]);
  });
  it("a given cis and trans are both shown, and are two compounds", async () => {
    const [cis, trans] = [await typed(out[1][1]), await typed(out[0][1])];
    expect([notGiven(cis), notGiven(trans)]).toEqual([false, false]);
    expect(identity(cis)).not.toBe(identity(trans));
  });
});

describe("a complex put down by its name in the dictionary", () => {
  it("with its cyclohexyls by name where they lie on something, and nothing else", async () => {
    const drawn = namedDrawn("BrettPhos Pd G3");
    expect(liesOnItself(drawn).length).toBeGreaterThan(0);
    const m = await complexPlaced(drawn, style);
    expect(names(m)).toEqual({ Cy: 2 });
    expect(liesOnItself(m)).toEqual([]);
    expect(identity(m)).toBe(identity(drawn));
  }, 60000);
  it("as the dictionary draws it where that shows well, and where nothing written by name helps", async () => {
    for (const name of ["Pd(PPh3)4", "XPhos Pd G3", "Grubbs II", "Pd(dppf)2"]) {
      const drawn = namedDrawn(name);
      expect(await complexPlaced(drawn, style)).toBe(drawn);
    }
  }, 60000);
});

it("a dictionary's drawing no name makes better stays as it lies", async () => {
  const drawn = namedDrawn("Pd(dppf)2");
  const turned = { ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, x: a.x * 0.8 - a.y * 0.6, y: a.x * 0.6 + a.y * 0.8 })) };
  expect(liesOnItself(turned).length).toBeGreaterThan(0);
  expect(await complexPlaced(turned, style)).toBe(turned);
}, 60000);

/** A made-up complex: a palladium at the middle, `at` its other atoms by element and place, `bonds` between them. */
const made = (at: [string, number, number][], bonds: [number, number][]): Model => ({
  atoms: at.map(([el, x, y], id) => ({ id, el, x, y, r: 0.9 })) as Model["atoms"],
  bonds: bonds.map(([a, b], id) => ({ id, a, b, order: 1 as const })) as Model["bonds"],
});

describe("where a drawing lies on itself", () => {
  const cross: [string, number, number][] = [["Pd", 0, 0], ["C", 6, 0], ["C", 3, -3], ["C", 3, 3]];
  it("two bonds that cross count, but not of metals and the atoms bound to them alone", () => {
    expect(liesOnItself(made(cross, [[0, 1], [2, 3]]))).toEqual([[0, 1, 2, 3]]);
    expect(liesOnItself(made(cross, [[0, 1], [2, 3], [0, 2], [0, 3]]))).toEqual([]);
  });
  it("a label's letters on a bond count, its atom clear of the bond's line", () => {
    const by = (off: number) => made([["Pd", 0, 0], ["C", 10 * L, 0], ["C", 11 * L, 0], ["N", 10.5 * L, off * L]], [[1, 2]]);
    expect(liesOnItself(by(0.2))).toEqual([[3, 1, 2]]);
    expect(liesOnItself(by(1))).toEqual([]);
  });
});

describe("the fewest names", () => {
  // (a palladium 0; on it P 1 and P 2, each with a group of three carbons; a nitrogen 9 with one; an aryl carbon 13 with one)
  const model = made(
    [["Pd", 0, 0], ["P", 3, 0], ["P", -3, 0], ...Array.from({ length: 6 }, (_, i): [string, number, number] => ["C", 9 + i * 3, 9]), ["N", 0, 3], ...Array.from({ length: 3 }, (_, i): [string, number, number] => ["C", 9 + i * 3, 20]), ["C", 0, -3], ...Array.from({ length: 3 }, (_, i): [string, number, number] => ["C", 9 + i * 3, -20]), ["C", 40, 0]],
    [[0, 1], [0, 2], [0, 9], [0, 13], [1, 3], [3, 4], [4, 5], [2, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [9, 17]],
  );
  const groups: WrittenAsLabel[] = [
    { atoms: [3, 4, 5], at: 3, label: "Cy" },
    { atoms: [6, 7, 8], at: 6, label: "Cy" },
    { atoms: [10, 11, 12], at: 10, label: "Ts" },
    { atoms: [14, 15, 16], at: 14, label: "iPr" },
    { atoms: [17], at: 17, label: "Me" },
  ];
  /** A layout that lies on itself but where `enough` of what is named; and what it was asked, in turn. */
  const lay = (enough: (labels: string[]) => boolean) => {
    const asked: string[][] = [];
    const drawn = async (named: NamedOf) => {
      const labels = (named(model, groups) ?? []).map((g) => g.label);
      asked.push(labels);
      return enough(labels) ? made([["Pd", 0, 0]], []) : made([["Pd", 0, 0], ["C", 6, 0], ["C", 3, -3], ["C", 3, 3]], [[0, 1], [2, 3]]);
    };
    return { asked, drawn };
  };
  const never = () => false;
  it("drawn out where that shows well", async () => {
    const { asked, drawn } = lay(() => true);
    await fewestNamed(drawn, () => true, never);
    expect(asked).toEqual([[]]);
  });
  it("one name before two, like groups together, none on a carbon nor of one atom", async () => {
    const { asked, drawn } = lay((l) => l.includes("Cy") && l.includes("Ts"));
    await fewestNamed(drawn, () => false, never);
    expect(asked.map((l) => l.join(" "))).toEqual(["", "Ts", "Cy Cy", "Cy Cy Ts"]);
  });
  it("what cannot be laid out drawn out is, with names; what cannot at all says why it could not be drawn out", async () => {
    const m = made([["Pd", 0, 0]], []);
    const refusing = (always: boolean) => async (named: NamedOf) => {
      const n = named(model, groups)?.length ?? 0;
      if (always || !n) throw new Error(`refused with ${n}`);
      return m;
    };
    expect(await fewestNamed(refusing(false), () => true, never)).toBe(m);
    await expect(fewestNamed(refusing(true), () => true, never)).rejects.toThrow("refused with 0");
    await expect(fewestNamed(refusing(false), () => true, () => true)).rejects.toThrow("refused with 0");
  });
});
