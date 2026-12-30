import { describe, expect, it } from "vitest";
import { groupsAlike, identity, identityBefore, identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { partsOf } from "../../../../lib/chem/perception/parts";
import { acrossIn, arrangementsIn, mirrored, type Polyhedral, type Shape } from "../../../../lib/chem/perception/polyhedral";
import { readSmiles, SmilesError } from "../../../../lib/chem/smiles";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { measured } from "../../../../testing/timeouts";

// How many compounds a complex of six or five donors is, donors only (a ligand's own centres aside), counted over every mark its SMILES can
// carry: the isomers of octahedral and trigonal-bipyramidal complexes as the textbooks count them.

const input = (smiles: string): IdentityInput => smilesUnplaced(smiles).input;
const text = (smiles: string) => identityText(input(smiles));
const without = ({ shaped: _shaped, ...rest }: IdentityInput): IdentityInput => rest;
/** The identities of `smiles` with its `@` as each mark of a class: those a chelate cannot span, which the reader refuses, left out. */
const marked = (smiles: string, cls: "SP" | "TB" | "OH") => {
  const texts = Array.from({ length: { SP: 3, TB: 20, OH: 30 }[cls] }, (_, k) => {
    try {
      return text(smiles.replace("@", `@${cls}${k + 1}`));
    } catch (e) {
      if (!(e instanceof SmilesError) || !e.message.includes("chelate")) throw e;
      return null;
    }
  });
  return new Set(texts.filter((t) => t != null));
};
const en = (n: number) => `[NH2]${n}CC[NH2]${n + 1}`;
const gly = (n: number) => `[NH2]${n}CC(=O)O${n + 1}`;
const dien = (n: number) => `[NH2]${n}CC[NH]${n + 1}CC[NH2]${n + 2}`;

describe("a complex and its mirror image, and the isomers of five donors, are told apart", () => {
  it("donors all different: thirty octahedral compounds, twenty trigonal-bipyramidal, three square-planar, however the donors are written", () => {
    const six = ["F[Co@](Cl)(Br)(I)([NH3])[OH2]", "I[Co@]([OH2])(F)([NH3])(Br)Cl", "[NH3][Co@](Br)([OH2])(Cl)(F)I"].map((s) => marked(s, "OH"));
    expect(six.map((s) => s.size)).toEqual([30, 30, 30]);
    expect(new Set(six.flatMap((s) => [...s])).size).toBe(30);
    const five = ["S[As@](F)(Cl)(Br)N", "Br[As@](N)(S)(Cl)F"].map((s) => marked(s, "TB"));
    expect(five.map((s) => s.size)).toEqual([20, 20]);
    expect(new Set(five.flatMap((s) => [...s])).size).toBe(20);
    expect(marked("F[Pt@](Cl)(Br)I", "SP").size).toBe(3);
  });

  it.each([
    ["[CoCl2(NH3)4]+: cis, trans", "Cl[Co@+](Cl)([NH3])([NH3])([NH3])[NH3]", 2],
    ["CoCl3(NH3)3: fac, mer", "Cl[Co@](Cl)(Cl)([NH3])([NH3])[NH3]", 2],
    ["two each of three: five and the mirror image of the all-cis one", "Cl[Co@](Cl)(Br)(Br)([NH3])[NH3]", 6],
    ["[CoCl(NH3)5]2+", "Cl[Co@+2]([NH3])([NH3])([NH3])([NH3])[NH3]", 1],
    ["[Co(en)3]3+: Lambda, Delta", `[Co@+3]123456.${en(1)}.${en(3)}.${en(5)}`, 2],
    ["[Co(en)2Cl2]+: trans, and cis of either hand", `[Co@+]1234(Cl)Cl.${en(1)}.${en(3)}`, 3],
    ["Co(gly)3: fac and mer, each of either hand", `[Co@]123456.${gly(1)}.${gly(3)}.${gly(5)}`, 4],
    ["[Co(dien)2]3+: mer, the symmetric fac, and the other fac of either hand", `[Co@+3]123456.${dien(1)}.${dien(4)}`, 4],
    ["SF4Cl2: cis, trans", "Cl[S@](Cl)(F)(F)(F)F", 2],
  ])("octahedral %s", (_name, smiles, count) => {
    expect(marked(smiles, "OH").size).toBe(count);
  });

  it.each([
    ["Fe(CO)5", "O#C[Fe@](C#O)(C#O)(C#O)C#O", 1],
    ["Fe(CO)4(PMe3): axial, equatorial", "CP(C)(C)[Fe@](C#O)(C#O)(C#O)C#O", 2],
    ["PF3Cl2: both Cl axial, both equatorial, one of each", "Cl[P@](Cl)(F)(F)F", 3],
    ["PF3H2, its H drawn: the same three", "[H][P@]([H])(F)(F)F", 3],
  ])("trigonal-bipyramidal %s", (_name, smiles, count) => {
    expect(marked(smiles, "TB").size).toBe(count);
  });

  it("a square pyramid tells its apex from its base, and next to from across in the base", () => {
    const of = (smiles: string, shape: Shape) => {
      const given = input(smiles);
      const metal = given.atoms.findIndex((a) => ["V", "Fe"].includes(a.el));
      const sites = given.bonds.flatMap((b) => (b.a === metal ? [b.b] : b.b === metal ? [b.a] : []));
      return new Set(arrangementsIn({ metal, shape, sites }).map((x) => identityText({ ...given, shaped: [x] })));
    };
    expect(of("O=[V-2](Cl)(Cl)(Cl)Cl", "SPY-5").size).toBe(2);
    expect(of("F[V](F)(Cl)(Cl)Cl", "SPY-5").size).toBe(3);
    expect(of("F[V](Cl)(Br)(I)O", "SPY-5").size).toBe(30);
    // (one compound in either shape, and the one given none)
    const iron = "O#C[Fe](C#O)(C#O)(C#O)C#O";
    expect(new Set([...of(iron, "SPY-5"), ...of(iron, "TBPY-5"), text(iron)]).size).toBe(1);
    // (and the two shapes are two where the places in them say anything)
    expect(new Set([...of("O=[V-2](Cl)(Cl)(Cl)Cl", "SPY-5"), ...of("O=[V-2](Cl)(Cl)(Cl)Cl", "TBPY-5")]).size).toBe(4);
  });

  it("two octahedra that share an edge: each hand beside the other's", () => {
    // (every way both metals' donors can stand that `keeps` allows, none across that a chelate or the two bridges join)
    const both = (smiles: string, metal: string, keeps: (x: Polyhedral, of: IdentityInput) => boolean) => {
      const given = input(smiles);
      const ways = given.atoms.flatMap((a, m) => {
        if (a.el !== metal) return [];
        const sites = given.bonds.flatMap((b) => (b.a === m ? [b.b] : b.b === m ? [b.a] : []));
        return [arrangementsIn({ metal: m, shape: "OC-6", sites }).filter((x) => keeps(x, given))];
      });
      expect(ways).toHaveLength(2);
      return new Set(ways[0].flatMap((x) => ways[1].map((y) => identityText({ ...given, shaped: [x, y] }))));
    };
    // (Mo2(mu-Cl)2 with Br in the plane, O and N on each axis: the two O on one side of the plane, or on opposite sides)
    const across = (el: string, other: string) => (x: Polyhedral, g: IdentityInput) => acrossIn(x).some((p) => p.map((d) => g.atoms[d].el).sort().join() === [el, other].sort().join());
    const plane = both("O[Mo]1(N)(Br)(Br)Cl[Mo](O)(N)(Br)(Br)Cl1", "Mo", (x, g) => across("O", "N")(x, g) && acrossIn(x).filter((p) => p.map((d) => g.atoms[d].el).sort().join() === "Br,Cl").length === 2);
    expect(plane.size).toBe(2);
    // ([(en)2Co(mu-OH)2Co(en)2]4+: both Lambda, both Delta, and one of each)
    const near = (g: IdentityInput, m: number, p: number, q: number) => {
      const from = (a: number) => g.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((x) => x !== m);
      return from(p).some((x) => from(q).includes(x) || from(q).some((y) => from(x).includes(y)));
    };
    const bridged = "[OH]1[Co+2]2345[OH][Co+2]1678[NH2]CC[NH2]6.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.[NH2]7CC[NH2]8";
    expect(both(bridged, "Co", (x, g) => !acrossIn(x).some(([p, q]) => near(g, x.metal, p, q))).size).toBe(3);
  }, measured(1_300));

  it("a hand that sets nothing leaves the identity it has with only its donors across given", () => {
    for (const smiles of [
      `Cl[Co@OH1+]1234Cl.${en(1)}.${en(3)}`,
      "Cl[Co@OH1](Cl)(Cl)([NH3])([NH3])[NH3]",
      "Cl[Co@OH1](Cl)([NH3])(Cl)([NH3])[NH3]",
      "Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl",
      "Cl[Co@OH1+2]([NH3])([NH3])([NH3])([NH3])[NH3]",
      "Cl[S@OH1](Cl)(F)(F)(F)F",
      // (its groups alike as wholes, larger ones)
      "Cl[Ru@OH1](Cl)([P](C)(C)C)([P](C)(C)C)([P](C)(C)C)[P](C)(C)C",
    ]) {
      const given = input(smiles);
      expect(given.shaped, smiles).toHaveLength(1);
      expect(identityText(given), smiles).toBe(identityText(without(given)));
      expect(identityText({ ...given, shaped: given.shaped!.map(mirrored) }), smiles).toBe(identityText(without(given)));
    }
  });

  it("a hand that is not stated is neither, and what an older file says of one stated is still read", () => {
    const [lambda, delta] = ["@OH1", "@OH2"].map((m) => input(`[Co${m}+3]123456.${en(1)}.${en(3)}.${en(5)}`));
    const open = identityText(without(lambda));
    expect(new Set([identityText(lambda), identityText(delta), open]).size).toBe(3);
    expect(identityText(without(delta))).toBe(open);
    expect(text(`[Co+3]123456.${en(1)}.${en(3)}.${en(5)}`)).toBe(open);
    expect(identityBefore(lambda)).toEqual(identityBefore(without(delta)));
    // (as is a bipyramid's)
    const [axial, equatorial] = [input("CP(C)(C)[Fe@TB1](C#O)(C#O)(C#O)C#O"), input("O#C[Fe@TB1](P(C)(C)C)(C#O)(C#O)C#O")];
    expect(identityText(without(axial))).toBe(identityText(without(equatorial)));
    expect(new Set([axial, equatorial, without(axial)].map(identityText)).size).toBe(3);
    expect(identityBefore(axial).text).toBe(identityBefore(equatorial).text);
  });

  it("a structure of several parts, and one beside its own mirror image, holds each hand", () => {
    const ion = (m: string, n = 0) => `[Co${m}+3]%${10 + n}%${11 + n}%${12 + n}%${13 + n}%${14 + n}%${15 + n}.[NH2]%${10 + n}CC[NH2]%${11 + n}.[NH2]%${12 + n}CC[NH2]%${13 + n}.[NH2]%${14 + n}CC[NH2]%${15 + n}`;
    const pair = (a: string, b: string) => text(`${ion(a)}.${ion(b, 10)}`);
    expect(pair("@OH1", "@OH2")).toBe(pair("@OH2", "@OH1"));
    expect(new Set([pair("@OH1", "@OH1"), pair("@OH1", "@OH2"), pair("@OH2", "@OH2")]).size).toBe(3);
    expect(identity(input(`${ion("@OH1")}.${ion("@OH2", 10)}`)).complete).toBe(true);
    // (and each part alone is the ion alone, its hand with it)
    expect(partsOf(input(`${ion("@OH1")}.${ion("@OH2", 10)}`)).map((p) => identityText(p.own))).toEqual(["@OH1", "@OH2"].map((m) => text(ion(m))));
  });

  it("two groups alike but for how the donors of a phosphorus in each stand are two groups", () => {
    // (CHCl with two OPF4: the O on the axis of its phosphorus, or round the middle)
    const of = (turn: string, p: string, q: string): IdentityInput => {
      const smiles = `Cl[C${turn}H](O[P@${p}](F)(F)(F)F)O[P@${q}](F)(F)(F)F`;
      // (the carbon's own mark put back: a SMILES's drawing, which shows neither phosphorus's donors, has no use of it)
      const { tetra } = readSmiles(smiles).atoms[1];
      const given = input(smiles);
      return { ...given, atoms: given.atoms.map((a, i) => (i === 1 ? { ...a, tetra } : a)) };
    };
    const texts = (p: string, q: string) => new Set(["@", "@@"].map((t) => identityText(of(t, p, q)))).size;
    expect([texts("TB1", "TB9"), texts("TB9", "TB1"), texts("TB1", "TB1"), texts("TB9", "TB9")]).toEqual([2, 2, 1, 1]);
    expect([groupsAlike(of("@", "TB1", "TB9"))(1), groupsAlike(of("@", "TB1", "TB3"))(1)]).toEqual([false, true]);
  });

  it("donors that are not a centre's own, or not all of them, say nothing", () => {
    const given = input(`[Co@OH1+3]123456.${en(1)}.${en(3)}.${en(5)}`);
    const [x] = given.shaped!;
    const open = identityText(without({ ...given, arrangements: undefined }));
    for (const sites of [x.sites.slice(0, 5), [...x.sites.slice(0, 5), x.metal], [...x.sites.slice(0, 5), x.sites[0]]]) expect(identityText({ ...given, arrangements: undefined, shaped: [{ ...x, sites }] })).toBe(open);
    // (a shape of five, of five of the six)
    expect(identityText({ ...given, arrangements: undefined, shaped: [{ ...x, shape: "TBPY-5", sites: x.sites.slice(0, 5) }] })).toBe(open);
    expect(readSmiles("F[Co@OH1](Cl)(Br)(I)([NH3])[OH2]").shaped).toHaveLength(1);
  });
});
