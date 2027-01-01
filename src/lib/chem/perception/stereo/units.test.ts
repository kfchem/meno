/**
 * Identity's fill in the core (./units, part 13's move): the same answers as before it moved; and, since U2, the end chalcogens on
 * P, As, Sb, S, Se and Te written as one form whichever is drawn double or charged (../chalcogenEnds), by the chemistry check's known
 * answers.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../../layout/smilesInput";
import { filledIn as filledInIdentity, identity } from "../../identity";
import { CHELATE_RING as fromChelateRing } from "../../chelateRing";
import { blanksOf, CHELATE_RING, filledIn } from "./units";

const id = (smiles: string) => identity(smilesInput(smiles) as unknown as Parameters<typeof identity>[0]).text;
/** All written one identity, or each its own (the review's pins at the file's end). */
const one = (...smiles: string[]) => expect(new Set(smiles.map(id)).size).toBe(1);
const apart = (...smiles: string[]) => expect(new Set(smiles.map(id)).size).toBe(smiles.length);

describe("identity's fill, moved into the core", () => {
  it("is the one identity imports and the one the chelate ring's number comes from", () => {
    expect(filledInIdentity).toBe(filledIn);
    expect(fromChelateRing).toBe(CHELATE_RING);
  });

  it("fills what sets nothing as before: propan-2-ol written with its CH either way, and not, is one", () => {
    expect(new Set([id("C[C@H](O)C"), id("C[C@@H](O)C"), id("CC(O)C")]).size).toBe(1);
  });

  it("settles a main-group atom of six bonds, five of whose groups are alike as wholes, with no search, its arrangement given or not", () => {
    // (SF5Cl, SF(OMe)5, and a benzene with three SF5: one compound each, whatever lies across)
    for (const smiles of ["FS(F)(F)(F)(F)Cl", "FS(OC)(OC)(OC)(OC)OC", "c1c(S(F)(F)(F)(F)F)cc(S(F)(F)(F)(F)F)cc1S(F)(F)(F)(F)F"]) {
      const g = smilesInput(smiles);
      const metals = g.atoms.flatMap((a, i) => (a.el === "S" ? [i] : []));
      const arrangements = metals.map((m) => {
        const d = g.bonds.flatMap((b) => (b.a === m ? [b.b] : b.b === m ? [b.a] : []));
        return { metal: m, pairs: [[d[0], d[3]], [d[1], d[4]], [d[2], d[5]]] as [number, number][] };
      });
      const none = filledIn(g);
      const given = filledIn({ ...g, arrangements });
      expect([smiles, none.searches, given.searches, none.settledMetals, given.settledMetals, given.input.arrangements ?? []]).toEqual([smiles, 0, 0, metals, metals, []]);
    }
  });

  it("takes two groups alike whose SF4Cl's arrangement nobody gave as alike: the carbon between them is no centre", () => {
    const smiles = (c: string) => `O${c}(S(F)(F)(F)(F)Cl)S(F)(F)(F)(F)Cl`;
    one(smiles("[C@H]"), smiles("[C@@H]"), smiles("C"));
    for (const c of ["[C@H]", "[C@@H]", "C"]) expect(filledIn(smilesInput(smiles(c))).input.atoms.filter((a) => a.tetra)).toEqual([]);
  });

  it("takes a ring's double bond as able to carry cis or trans from eight atoms: cyclooctene's (trans-cyclooctene is made), not cycloheptene's", () => {
    const bonds = (smiles: string) => blanksOf(smilesInput(smiles) as unknown as Parameters<typeof blanksOf>[0]).filter((b) => b.kind === "bond").length;
    expect([bonds("C1=CCCCCC1"), bonds("C1=CCCCCCC1")]).toEqual([0, 1]);
  });
});

describe("end chalcogens on P, As, Sb, S, Se, Te: one form whichever is drawn double or charged (U2; perception/chalcogenEnds)", () => {
  const one = (...smiles: string[]) => expect(new Set(smiles.map(id)).size).toBe(1);
  const apart = (...smiles: string[]) => expect(new Set(smiles.map(id)).size).toBe(smiles.length);

  it("a phosphate diester anion's P is no centre: written either way, not written, its charge on either oxygen or drawn P+ with two O-, one identity", () => {
    one("CCO[P@](=O)([O-])OC", "CCO[P@@](=O)([O-])OC", "CCOP(=O)([O-])OC", "CCOP([O-])(=O)OC", "CCO[P+]([O-])([O-])OC", "[O-]P(=O)(OC)OCC");
  });

  it("the neutral triester with three unlike groups is a centre: two identities", () => {
    apart("CCO[P@](=O)(OC)OC(C)C", "CCO[P@@](=O)(OC)OC(C)C");
  });

  it("a phosphinic acid's P, its O-H against its =O, is no centre: one identity - not its anion's", () => {
    one("C[P@](=O)(O)c1ccccc1", "C[P@@](=O)(O)c1ccccc1", "CP(=O)(O)c1ccccc1");
    apart("CP(=O)(O)c1ccccc1", "CP(=O)([O-])c1ccccc1");
  });

  it("a phosphinate ester and a phosphonate with two unlike esters stay centres", () => {
    apart("C[P@](=O)(OC)c1ccccc1", "C[P@@](=O)(OC)c1ccccc1");
    apart("C[P@](=O)(OC)OCC", "C[P@@](=O)(OC)OCC");
  });

  it("a thio acid drawn P(=S)(O-H) and drawn P(=O)(S-H) stays two tautomers, each a centre: no hydrogen shared across elements", () => {
    apart("CP(=S)(O)c1ccccc1", "CP(=O)(S)c1ccccc1");
    apart("C[P@](=S)(O)c1ccccc1", "C[P@@](=S)(O)c1ccccc1");
  });

  it("a phosphorothioate anion with its charge on O or on S is one identity, its P still a centre: O and S two elements", () => {
    // (the same neighbours in the same turn: S then O in the first, O then S in the second - so @ against @@)
    one("CCO[P@](=S)([O-])OC", "CCO[P@@](=O)([S-])OC");
    apart("CCO[P@](=S)([O-])OC", "CCO[P@@](=S)([O-])OC");
  });

  it("an 18O keeps the two oxygens apart - its P a centre - and its charge on either is one identity", () => {
    // (the SMILES reader keeps no mass number: the 18O given as identity reads one, atom 4)
    const labelled = (smiles: string) => {
      const g = smilesInput(smiles) as unknown as Parameters<typeof identity>[0];
      return identity({ ...g, atoms: g.atoms.map((a, i) => (i === 4 ? { ...a, isotope: 18 } : a)) }).text;
    };
    expect(labelled("CCO[P@](=O)([O-])OC")).not.toBe(labelled("CCO[P@@](=O)([O-])OC"));
    // (atom 4 the 18O in both, drawn =O in the first and O- in the second: the same neighbours in the same turn)
    expect(labelled("CCO[P@](=O)([O-])OC")).toBe(labelled("CCO[P@]([O-])(=O)OC"));
  });

  it("a phosphine oxide drawn R3P=O and R3P+-O- is one identity; a sulfoxide drawn S=O and S+-O- too", () => {
    one("O=P(c1ccccc1)(c1ccccc1)c1ccccc1", "[O-][P+](c1ccccc1)(c1ccccc1)c1ccccc1");
    one("CS(C)=O", "C[S+](C)[O-]");
  });

  it("a P-chiral phosphine oxide keeps its configuration in the uncharged form: each drawing of one hand one identity, the hands two", () => {
    one("C[P@](=O)(CCC)c1ccccc1", "C[P@+]([O-])(CCC)c1ccccc1");
    one("C[P@@](=O)(CCC)c1ccccc1", "C[P@@+]([O-])(CCC)c1ccccc1");
    apart("C[P@](=O)(CCC)c1ccccc1", "C[P@@](=O)(CCC)c1ccccc1");
  });

  it("a sulfoxide is a unit, drawn either way; a sulfinate ester a unit; a sulfinate anion and a sulfinic acid none", () => {
    one("C[S@](=O)CC", "C[S@+]([O-])CC");
    apart("C[S@](=O)CC", "C[S@@](=O)CC");
    apart("C[S@](=O)OC", "C[S@@](=O)OC");
    one("C[S@](=O)[O-]", "C[S@@](=O)[O-]", "CS(=O)[O-]");
    one("C[S@](=O)O", "C[S@@](=O)O", "CS(=O)O");
  });

  it("never at N: an amine N-oxide and a nitro group keep their charges, told from a drawing with N=O", () => {
    // (a drawing with N=O, its N of five bonds: made from the charged form, its charges taken off and its N-O made double - a SMILES
    //  written CN(=O)=O or CN(C)(C)=O is read charge-separated, the same compound as the charged form, so it draws none)
    const withNO = (smiles: string) => {
      const g = smilesInput(smiles);
      const [n, o] = [g.atoms.findIndex((a) => a.el === "N" && a.charge === 1), g.atoms.findIndex((a) => a.el === "O" && a.charge === -1)];
      const drawn = {
        ...g,
        atoms: g.atoms.map((a, i) => (i === n || i === o ? { ...a, charge: 0 } : a)),
        bonds: g.bonds.map((b) => ((b.a === n && b.b === o) || (b.a === o && b.b === n) ? { ...b, order: 2 } : b)),
      };
      return identity(drawn as unknown as Parameters<typeof identity>[0]).text;
    };
    for (const smiles of ["C[N+](C)(C)[O-]", "C[N+](=O)[O-]"]) expect(withNO(smiles), smiles).not.toBe(id(smiles));
    one("C[N+](C)(C)[O-]", "CN(C)(C)=O");
    one("C[N+](=O)[O-]", "CN(=O)=O");
  });

  it("an iminophosphorane drawn P=N-R and drawn P+-N(-)-R is one identity", () => {
    one("CN=P(c1ccccc1)(c1ccccc1)c1ccccc1", "C[N-][P+](c1ccccc1)(c1ccccc1)c1ccccc1");
  });

  it("a phosphorus ylide drawn P=C and drawn P+-C- is one identity (Wittig's reagents), both ways", () => {
    one("C=P(c1ccccc1)(c1ccccc1)c1ccccc1", "[CH2-][P+](c1ccccc1)(c1ccccc1)c1ccccc1");
    one("CCOC(=O)C=P(c1ccccc1)(c1ccccc1)c1ccccc1", "CCOC(=O)[CH-][P+](c1ccccc1)(c1ccccc1)c1ccccc1");
    // (a cyclopentadienylide's: the ring's carbanion, three single bonds)
    one("P(c1ccccc1)(c1ccccc1)(c1ccccc1)=C1C=CC=C1", "[P+](c1ccccc1)(c1ccccc1)(c1ccccc1)[C-]1C=CC=C1");
    // (and two ylides apart still)
    apart("C=P(c1ccccc1)(c1ccccc1)c1ccccc1", "CC=P(c1ccccc1)(c1ccccc1)c1ccccc1");
  });

  it("a P-chiral ylide keeps its configuration: its two hands two, each one identity drawn either way", () => {
    one("C[P@+](CC)(c1ccccc1)[CH2-]", "C[P@](CC)(c1ccccc1)=C");
    one("C[P@@+](CC)(c1ccccc1)[CH2-]", "C[P@@](CC)(c1ccccc1)=C");
    apart("C[P@+](CC)(c1ccccc1)[CH2-]", "C[P@@+](CC)(c1ccccc1)[CH2-]");
  });

  it("a vinyl ylide is one identity too; only at P: a sulfonium ylide keeps its charges", () => {
    one("C=C[CH-][P+](C)(C)C", "C=CC=P(C)(C)C");
    apart("C[S+](C)[CH2-]", "CS(C)=C");
    // (a carbanion with a double bond of its own is no ylide's: left as drawn)
    apart("C=[C-][P+](C)(C)C", "C=C=P(C)(C)C");
    // (nor one of two groups and no H)
    apart("C[C-][P+](C)(C)C", "C[C]=P(C)(C)C");
  });

  it("a P+ with an O- and an N(-)-R on it is left as drawn, whichever atom comes first: the choice would follow their order", () => {
    one("C[P+](C)([O-])[N-]C", "C[N-][P+](C)(C)[O-]", "[O-][P+](C)(C)[N-]C");
  });

  it("the same whatever order the atoms come in", () => {
    one("CCOP(=O)([O-])OC", "COP([O-])(=O)OCC", "[O-]P(OCC)(OC)=O");
    one("CS(=O)(=O)[O-]", "[O-]S(C)(=O)=O", "O=S(=O)([O-])C");
  });
});

// (found in review)
describe("a P+ with an end chalcogen or an N(-)-R and a carbanion on it: the end is taken, as before the ylide rule (found in review)", () => {
  it("a phosphine oxide's carbanion drawn P=O and drawn P+-O-, with its C- either side", () => {
    one("O=P(C)(C)[CH2-]", "[O-][P+](C)(C)[CH2-]", "[CH2-][P+](C)(C)[O-]");
  });

  it("a phosphonate's carbanion (a Horner-Wadsworth-Emmons reagent's), drawn P=O and drawn P+-O-", () => {
    one("CCOC(=O)[CH-]P(=O)(OCC)OCC", "CCOC(=O)[CH-][P+]([O-])(OCC)OCC");
  });

  it("the same with S- and with N(-)-R", () => {
    one("S=P(C)(C)[CH2-]", "[S-][P+](C)(C)[CH2-]");
    one("CN=P(C)(C)[CH2-]", "C[N-][P+](C)(C)[CH2-]");
  });

  it("two O- and a carbanion, and one O- and two carbanions, on one P+", () => {
    one("[O-][P+]([O-])([CH2-])c1ccccc1", "O=P([O-])([CH2-])c1ccccc1");
    one("[O-][P+]([CH2-])([CH2-])C", "O=P([CH2-])([CH2-])C");
  });
});

// (found in review)
describe("a phosphorus ylide only: an arsonium and a stibonium ylide keep their charges (found in review)", () => {
  it("As+-C- and As=C are two structures; so are Sb's, Se's and Te's", () => {
    apart("C[As+](C)(C)[CH2-]", "C[As](C)(C)=C");
    apart("C[Sb+](C)(C)[CH2-]", "C[Sb](C)(C)=C");
    apart("C[Se+](C)[CH2-]", "C[Se](C)=C");
    apart("C[Te+](C)[CH2-]", "C[Te](C)=C");
  });
});

describe("a secondary phosphine's P: a centre with its H among its three, as without one (the maintainer's ruling, 2026-11-06)", () => {
  type Input = Parameters<typeof identity>[0];
  /** Methyl(R)phosphine with its H carried, not an atom (as a drawing of two bonds has it): P's neighbours C1, then R, its H last. */
  const carried = (r: "methyl" | "ethyl", volume?: 1 | -1): Input => ({
    atoms: [
      { el: "C", hs: 3 },
      { el: "P", hs: 1, ...(volume ? { tetra: { neighbours: [0, 2, -1], volume } } : {}) },
      { el: "C", hs: r === "methyl" ? 3 : 2 },
      ...(r === "ethyl" ? [{ el: "C", hs: 3 }] : []),
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 1 },
      ...(r === "ethyl" ? [{ a: 2, b: 3, order: 1 }] : []),
    ],
  }) as unknown as Input;
  const text = (g: Input) => identity(g).text;

  it("its H carried: its two hands two identities, neither the one with none given; two alike groups on it, it sets nothing", () => {
    expect(new Set([text(carried("ethyl", 1)), text(carried("ethyl", -1)), text(carried("ethyl"))]).size).toBe(3);
    expect(new Set([text(carried("methyl", 1)), text(carried("methyl", -1)), text(carried("methyl"))]).size).toBe(1);
  });

  it("its H drawn as an atom: its hands two, each one of the carried ones; two alike groups, one with none given", () => {
    const drawn = [id("C[P@]([H])CC"), id("C[P@@]([H])CC")];
    expect(new Set(drawn).size).toBe(2);
    expect(new Set([...drawn, text(carried("ethyl", 1)), text(carried("ethyl", -1))]).size).toBe(2);
    expect(id("C[P@]([H])C")).toBe(id("CPC"));
    expect(id("C[P@@]([H])C")).toBe(id("CPC"));
  });
});

describe("a metal with four groups on it, rings and alkenes bound by their centres among them: a group compared with its ring", () => {
  type Input = Parameters<typeof identity>[0];
  /** A metal with a chlorine for each of `chlorines` and a ring bound by its centre for each of `rings`: C5H5, or C5H4Me. */
  const bound = (el: string, rings: readonly ("Cp" | "MeCp")[], chlorines: number, from = 0): Input => {
    const atoms: Input["atoms"][number][] = [{ el, hs: 0 }];
    const bonds: Input["bonds"][number][] = [];
    const add = (a: Input["atoms"][number]) => atoms.push(a) - 1;
    for (let k = 0; k < chlorines; k++) bonds.push({ a: 0, b: add({ el: "Cl", hs: 0 }), order: 1 });
    rings.forEach((ring) => {
      const at = Array.from({ length: 5 }, (_, i) => add({ el: "C", hs: ring === "MeCp" && i === from ? 0 : 1 }));
      at.forEach((a, i) => bonds.push({ a, b: at[(i + 1) % 5], order: 1.5 }));
      if (ring === "MeCp") bonds.push({ a: at[from], b: add({ el: "C", hs: 3 }), order: 1 });
      bonds.push({ a: 0, b: add({ el: "*", hs: 0, pi: at }), order: 1 });
    });
    return { atoms, bonds } as Input;
  };
  /** The same structure with its atoms listed the other way round. */
  const turned = (g: Input): Input => {
    const at = (i: number) => g.atoms.length - 1 - i;
    return { atoms: [...g.atoms].reverse().map((a) => (a.pi ? { ...a, pi: a.pi.map(at) } : a)), bonds: g.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b) })) };
  };

  it.each<[string, Input]>([
    ["(C5H5)3UCl", bound("U", ["Cp", "Cp", "Cp"], 1)],
    ["(C5H5)4U", bound("U", ["Cp", "Cp", "Cp", "Cp"], 0)],
    ["(C5H5)2TiCl2", bound("Ti", ["Cp", "Cp"], 2)],
    ["(C5H5)(C5H4Me)ZrCl2", bound("Zr", ["Cp", "MeCp"], 2)],
  ])("%s has one identity, whichever way its atoms are listed", (_name, g) => {
    expect(identity(turned(g)).text).toBe(identity(g).text);
  });

  it("a ring with a methyl on it is another group than one without, at whichever carbon it is listed", () => {
    const [plain, one, two] = [bound("U", ["Cp", "Cp", "Cp"], 1), bound("U", ["Cp", "Cp", "MeCp"], 1), bound("U", ["Cp", "MeCp", "MeCp"], 1)].map((g) => identity(g).text);
    expect(new Set([plain, one, two]).size).toBe(3);
    expect(identity(bound("U", ["Cp", "MeCp", "Cp"], 1, 3)).text).toBe(one);
  });
});
