/**
 * Which donors of a complex are stereocentres left open, each case worked out by hand: a centre counts only where exchanging two of its
 * groups gives another molecule, the metal and its other ligands taken with it. Told four ways, which must agree: the core's open
 * places (./open), those whose choice changes the compound told by symmetry (lib/chem/isomers `openDeciding`) and by writing every way
 * (`decidingOf`), and the count of stereoisomers.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../../layout/smilesInput";
import { placesOpen, type IdentityInput } from "../../identity";
import { decidingOf, isomersOf, NOT_COUNTED_TIED, openDeciding } from "../../isomers";
import { NOT_CANDIDATE, notCandidate } from "./candidates";
import { protonatedAmineHeld } from "./lonePairs";
import { tiesOf } from "./ties";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
/** `g` with its atoms in another order, a different one for each `seed`. */
function shuffled(g: IdentityInput, seed: number): IdentityInput {
  let x = seed * 7919;
  const order = g.atoms.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const j = Math.floor((x / 2147483648) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const at = new Map(order.map((old, now) => [old, now]));
  const to = (i: number) => (i < 0 ? i : at.get(i)!);
  return {
    atoms: order.map((old) => { const a = g.atoms[old]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a; }),
    bonds: g.bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })),
  };
}
/** The elements of the centres `g` leaves open, one letter each, sorted - the three answers held to one another. */
function openOf(g: IdentityInput): string {
  const said = (at: readonly number[]) => at.map((i) => g.atoms[i].el).sort().join(" ");
  const places = placesOpen(g);
  expect(places.complete).toBe(true);
  const open = said(places.open.flatMap((p) => (p.kind === "centre" ? [p.at] : [])));
  expect(said(openDeciding(g)!.atoms)).toBe(open);
  expect(said(decidingOf(g)!.atoms)).toBe(open);
  return open;
}
const count = (g: IdentityInput): number | string => {
  const r = isomersOf(g);
  return "isomers" in r ? r.isomers.length : "notCounted" in r ? r.notCounted : `tooMany ${r.tooMany}`;
};

const TACN = "[NH]14CC[NH]2CC[NH]3CC4";
const DOTA = "N19(CC(=O)O5)CCN2(CC(=O)O6)CCN3(CC(=O)O7)CCN4(CC(=O)O8)CC9";

describe("the donors of a complex that are no stereocentre", () => {
  it.each([
    // (three N of a ring of nine on one metal: every N-H on the far side of the ring from the metal, one form; its mirror image is the same
    //  ring seen the other way round)
    ["Mo(CO)3(tacn)", "[Mo]123456.[C-]4#[O+].[C-]5#[O+].[C-]6#[O+].[NH]17CC[NH]2CC[NH]3CC7"],
    ["[Co(tacn)2]3+", "[Co+3]123456.[NH]17CC[NH]2CC[NH]3CC7.[NH]48CC[NH]5CC[NH]6CC8"],
    ["[Co(tacn)2]3+, its bonds as arrows", "[Co+3]1234(<-[NH]5CC[NH]->1CC[NH]->2CC5)<-[NH]5CC[NH]->3CC[NH]->4CC5"],
    ["[Co(tacn)2]3+, its bonds with charges", "[Co-3]123456.[NH+]17CC[NH+]2CC[NH+]3CC7.[NH+]48CC[NH+]5CC[NH+]6CC8"],
    ["RuCl3(Me3tacn)", "Cl[Ru]123(Cl)Cl.CN14CCN2(C)CCN3(C)CC4"],
    ["one N of the three methylated", "Cl[Ru]123(Cl)Cl.[NH]14CC[NH]2CCN3(C)CC4"],
    ["RuCl3(ttcn), its S by their lone pairs", "Cl[Ru]123(Cl)Cl.S14CCS2CCS3CC4"],
    ["an O in the ring's third place", "Cl[Ru]123(Cl)Cl.[NH]14CC[NH]2CCO3CC4"],
    ["Ga(NOTA)", "[Ga]123456.N17(CC(=O)O4)CCN2(CC(=O)O5)CCN3(CC(=O)O6)CC7"],
    ["two such rings joined by a chain", "[Co+3]123456.[NH]17CC[NH]2CCN3(CC7)CCN48CC[NH]5CC[NH]6CC8"],
    // (four N of a ring of twelve, an arm of each on the metal: every arm on the metal's side of the ring)
    ["[Gd(DOTA)(H2O)]-", `[OH2][Gd-]12345678.${DOTA}`],
    ["[Gd(DOTA)(H2O)]-, its bonds with charges", `[OH2][Gd]12345678.${DOTA.replace(/N(\d+)/g, "[N+]$1")}`],
    ["an O in the ring's fourth place", "[Gd]1234567.O19CCN2(CC(=O)O5)CCN3(CC(=O)O6)CCN4(CC(=O)O7)CC9"],
    // (an N with two H, and an N of a flat ring, three bonds in one plane)
    ["[Co(en)3]3+", "[Co+3]123456.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6"],
    ["[Fe(phen)3]2+", "[Fe+2]123456.n17cccc8ccc9cccn2c9c78.n37cccc8ccc9cccn4c9c78.n57cccc8ccc9cccn6c9c78"],
    // (a middle N, its two arms alike; a P with two phenyls)
    ["[Co(dien)2]3+", "[Co+3]123456.[NH2]1CC[NH]2CC[NH2]3.[NH2]4CC[NH]5CC[NH2]6"],
    ["PdCl2(PMePh2)2", "Cl[Pd]12Cl.CP1(c1ccccc1)c1ccccc1.CP2(c1ccccc1)c1ccccc1"],
    // (an atom whose arms, two or three alike, all come back to the metal)
    ["[Co(tren)Cl2]+", "Cl[Co+]1234Cl.N1(CC[NH2]2)(CC[NH2]3)CC[NH2]4"],
    ["[Co(edta)]-", "[Co-]123456.N1(CC(=O)O2)(CC(=O)O3)CCN4(CC(=O)O5)CC(=O)O6"],
    ["a tris(pyrazolyl)borate's B", "[Mn]123456.[C-]4#[O+].[C-]5#[O+].[C-]6#[O+].[BH-](n4cccn41)(n4cccn42)n4cccn43"],
  ])("%s: none is open, one stereoisomer, whatever order its atoms come in", (_name, smiles) => {
    for (const g of [input(smiles), shuffled(input(smiles), 1), shuffled(input(smiles), 2)]) {
      expect(openOf(g)).toBe("");
      expect(count(g)).toBe(1);
    }
  });
});

describe("the donors of a complex that are stereocentres", () => {
  it.each([
    // (trans-I to trans-V: RSRS, RRSS and RSSR one each, RSRR and RRRR two, mirror images)
    ["[Ni(cyclam)]2+", "[Ni+2]1234.[NH]15CC[NH]2CCC[NH]3CC[NH]4CCC5", "N N N N", 7],
    ["[Ni(cyclam)]2+, its bonds with charges", "[Ni-2]1234.[NH+]15CC[NH+]2CCC[NH+]3CC[NH+]4CCC5", "N N N N", 7],
    // (four N-H on one side; one, or two beside or across, on the other)
    ["[Co(cyclen)Cl2]+", "Cl[Co+]1234Cl.[NH]15CC[NH]2CC[NH]3CC[NH]4CC5", "N N N N", 4],
    // (three arms on the metal's side, the N-H of the fourth N to that side or away)
    ["Gd(DO3A)", "[Gd]1234567.[NH]19CCN2(CC(=O)O5)CCN3(CC(=O)O6)CCN4(CC(=O)O7)CC9", "N N N N", 2],
    // (one N-H to the same side as the other two, or to the other)
    ["CoCl3 of the ring of twelve with three N", "Cl[Co]123(Cl)Cl.[NH]14CCC[NH]2CCC[NH]3CCC4", "N N N", 2],
    // (a ring of nine with three unlike N: the ring one way round on the metal or the other, mirror images)
    ["three unlike N", "Cl[Ru]123(Cl)Cl.[NH]14CCN2(C)CCN3(CC)CC4", "N N N", 2],
    // (a methyl on the ring, to the metal's side or away, each in two hands)
    ["a C-methyl on the ring of nine", "Cl[Ru]123(Cl)Cl.[NH]14C(C)C[NH]2CC[NH]3CC4", "C N N N", 4],
    // (a C on each of the four arms: RRRR and SSSS, RRRS and SSSR, RRSS, RSRS; the ring's own N add nothing)
    ["DOTA with a methyl on each arm", `[Gd]12345678.${DOTA.replace(/\(CC\(/g, "(C(C)C(")}`, "C C C C", 6],
    ["an N-methyl-1,2-diaminoethane on cobalt", "[NH3][Co+3]12([NH3])([NH3])[NH3].C[NH]1CC[NH2]2", "N", 2],
    ["the same, its bonds with charges", "[NH3+][Co-3]12([NH3+])([NH3+])[NH3+].C[NH+]1CC[NH2+]2", "N", 2],
    ["[Co(trien)Cl2]+, its two middle N", "Cl[Co+]1234Cl.[NH2]1CC[NH]2CC[NH]3CC[NH2]4", "N N", 3],
    ["PdCl2(PMeEtPh)2", "Cl[Pd]12Cl.CP1(CC)c1ccccc1.CP2(CC)c1ccccc1", "P P", 3],
    ["AuCl(PMeEtPh)", "Cl[Au]P(C)(CC)c1ccccc1", "P", 2],
    ["[Pd(tacn)2]2+, each ring held by two N", "[Pd+2]1234.[NH]15CC[NH]2CCNCC5.[NH]36CC[NH]4CCNCC6", "N N N N", 6],
  ])("%s", (_name, smiles, open, isomers) => {
    for (const g of [input(smiles), shuffled(input(smiles), 1)]) {
      expect(openOf(g)).toBe(open);
      expect(count(g)).toBe(isomers);
    }
  });
});

describe("a complex whose drawing says which donors are across from each other", () => {
  // (by the N's places in the text; the last: each middle N across from an end of the other ligand, which tells its own two arms apart)
  it.each([
    ["[Co(tacn)2]3+", "[Co+3]123456.[NH]17CC[NH]2CC[NH]3CC7.[NH]48CC[NH]5CC[NH]6CC8", [[0, 3], [1, 4], [2, 5]]],
    ["[Co(dien)2]3+, the two middle N across", "[Co+3]123456.[NH2]1CC[NH]2CC[NH2]3.[NH2]4CC[NH]5CC[NH2]6", [[1, 4], [0, 3], [2, 5]]],
    ["[Co(dien)2]3+, neither middle N across from the other", "[Co+3]123456.[NH2]1CC[NH]2CC[NH2]3.[NH2]4CC[NH]5CC[NH2]6", [[1, 3], [0, 4], [2, 5]]],
  ])("%s: no N is open, one stereoisomer, as with nothing said", (_name, smiles, across) => {
    const g = input(smiles);
    const n = g.atoms.flatMap((a, i) => (a.el === "N" ? [i] : []));
    const said = { ...g, arrangements: [{ metal: g.atoms.findIndex((a) => a.el === "Co"), pairs: across.map(([p, q]) => [n[p], n[q]] as [number, number]) }] };
    expect(openOf(said)).toBe("");
    expect(count(said)).toBe(1);
  });
});

describe("a donor whose arms come back to the metal, and that is a stereocentre", () => {
  // (two arms of cyclen's may stand one on each side of it; an N with three unlike arms is one hand or the other)
  it.each([
    ["two arms of cyclen's on the metal", "[Cu]123456.[NH]19CCN2(CC(=O)O5)CC[NH]3CCN4(CC(=O)O6)CC9", "N N N N", 5, true],
    ["three unlike arms on one N", "Cl[Co]1234Cl.N1(CC[NH2]2)(CC(=O)O3)CCS4", "N", 2, false],
  ])("%s: open, and counted - how several N of one ring stand on their metal said not to be known", (_name, smiles, open, stereoisomers, unsure) => {
    const g = input(smiles);
    expect(placesOpen(g).open.flatMap((p) => (p.kind === "centre" ? [g.atoms[p.at].el] : [])).join(" ")).toBe(open);
    expect(count(g)).toBe(stereoisomers);
    const found = isomersOf(g);
    expect("isomers" in found && found.isomers.map((i) => !!i.unsure)).toEqual(Array(stereoisomers).fill(unsure));
  });
});

describe("a ring on a metal with a second bridge between two of its donors", () => {
  const said = (g: IdentityInput) => placesOpen(g).open.flatMap((p) => (p.kind === "centre" ? [g.atoms[p.at].el] : [])).sort().join(" ");
  const orders = (smiles: string) => [input(smiles), ...Array.from({ length: 12 }, (_, k) => shuffled(input(smiles), k + 1))];

  // (two N joined by two bridges: which of the two bridges lies toward the third N is no matter, the two alike, and says nothing of how
  //  that third N stands. Its methyl stands to one side or the other, and so does the methyl on the carbon beside it)
  it.each([
    ["the third N methylated", "Cl[Cu]123Cl.N145CCN2(CC4)CCN3(C)C(C)C5"],
    ["the third N with its H", "Cl[Cu]123Cl.N145CCN2(CC4)CC[NH]3C(C)C5"],
  ])("a ring of nine, %s and a methyl beside it: that C and that N are open, four stereoisomers", (_name, smiles) => {
    for (const g of orders(smiles)) {
      expect(openOf(g)).toBe("C N");
      expect(count(g)).toBe(4);
    }
  });

  // (the second bridge longer than the ring's own: which of the two lies toward the third N makes two compounds, mirror images neither)
  it.each([
    ["of three atoms", "Cl[Cu]123Cl.N145CCN2(CCC4)CC[NH]3CC5"],
    ["of five", "Cl[Cu]123Cl.N145CCN2(CCOCC4)CC[NH]3CC5"],
  ])("a ring of nine, the second bridge %s: every N is open", (_name, smiles) => {
    for (const g of orders(smiles)) expect(said(g)).toBe("N N N");
    expect(count(input(smiles))).toBe(_name === "of three atoms" ? 2 : 4);
  });

  // (a ring of twelve, two N beside each other joined by a second bridge, the other two with two unlike arms on the metal: the bridge is
  //  no arm, and the two N that have one are open)
  it("a ring of twelve with two unlike arms on the metal: the two N of the arms are open", () => {
    for (const g of orders("[Gd]123456.N178CCN2(CC7)CCN3(CC(=O)O5)CCN4(CC(N)=O6)CC8")) expect(said(g)).toBe("N N");
  });

  // (the second bridge across the ring: the metal lies in the cleft, each arm bound beside it, one way only)
  it("a ring of twelve bridged across, an arm on each of the other two N: none is open, one stereoisomer, in every order", () => {
    for (const g of orders("[Cu]123456.N17(CC(=O)O5)CCN28CCN3(CC(=O)O6)CCN4(CC8)CC7")) {
      expect(openOf(g)).toBe("");
      expect(count(g)).toBe(1);
    }
  });

  it("takes the hands its N have in the folded shape, by the places of the atoms, and in every order", () => {
    const g = input("[Cu]123456.N17(CC(=O)O5)CCN28CCN3(CC(=O)O6)CCN4(CC8)CC7");
    // (the N along the axes from the metal, the two joined across at right angles; each N's carbons lean toward the N they lead to, an arm toward its O)
    const n = g.atoms.flatMap((a, i) => (a.el === "N" ? [i] : []));
    const way = new Map([[n[0], [0, 0, 1]], [n[1], [1, 0, 0]], [n[2], [0, 0, -1]], [n[3], [0, 1, 0]]]);
    const near = (i: number) => g.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
    const toward = (c: number, from: number) => way.get(near(c).flatMap((d) => near(d)).find((x) => x !== from && way.has(x) && x !== c) ?? -1) ?? (from === n[0] ? [-1, 0, 0] : [0, -1, 0]);
    const det = ([a, b, c]: number[][]) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    const atoms = g.atoms.map((a, i) => {
      if (!way.has(i)) return a;
      const own = near(i).filter((c) => c !== 0);
      return { ...a, tetra: { neighbours: [0, ...own], volume: (det(own.map((c) => toward(c, i).map((x, k) => x + way.get(i)![k] * 0.5))) > 0 ? 1 : -1) as 1 | -1 } };
    });
    for (let k = 0; k < 12; k++) expect(count(k ? shuffled({ ...g, atoms }, k) : { ...g, atoms })).toBe(1);
  });

  it("beside a second ligand whose own small ring ties two centres: each its own set, counted", () => {
    for (const g of orders("Cl[Co+2]12345.[NH]16CC[NH]2CC[NH]3CC6.[NH2]4C7CC7[NH2]5")) {
      expect(openOf(g)).toBe("");
      expect(count(g)).toBe(1);
    }
  });
});

describe("a ring on a metal given its nitrogens' hands", () => {
  it("takes them all one way round, and says so of the impossible way", () => {
    const given = (a: string, b: string, c: string) => count(input(`Cl[Co]123(Cl)Cl.[N${a}H]14CC[N${b}H]2CC[N${c}H]3CC4`));
    const ways = ["@", "@@"].flatMap((a) => ["@", "@@"].flatMap((b) => ["@", "@@"].map((c) => given(a, b, c))));
    // (two of the eight: all as they stand, and their mirror image)
    expect(ways.filter((n) => n === 1)).toHaveLength(2);
    expect(ways.filter((n) => n === NOT_COUNTED_TIED)).toHaveLength(6);
  });

  it("ties no donors of a ring round no metal, of a longer link, or bonded to one another", () => {
    const ties = (smiles: string) => tiesOf(input(smiles)).length;
    expect(ties(`Cl[Co]123(Cl)Cl.${TACN}`)).toBe(3);
    expect(ties("C1CNCCNCCN1")).toBe(0);
    // (perhydrotriquinacene: a carbon in the metal's place, whose rings are joined cis or trans)
    expect(ties("C1CC2CCC3CCC1C23")).toBe(0);
    expect(ties("Cl[Co]123(Cl)Cl.[NH]14CC[NH]2CC[NH]3CCC4")).toBe(0);
    expect(ties("[Ni+2]1234.[NH]15CC[NH]2CCC[NH]3CC[NH]4CCC5")).toBe(0);
  });
});

describe("an N+ with an H", () => {
  it("is a protonated amine's, and no centre, but where a metal is one of its groups", () => {
    const why = (smiles: string, at: number) => notCandidate(input(smiles), { kind: "centre", at });
    expect(why("C[NH+](CC)CCC", 1)).toBe(NOT_CANDIDATE.ammonium);
    expect(why("C[NH+]([Pt-](Cl)(Cl)[NH3+])CC", 1)).toBeNull();
    expect(why("C[NH2+][Pt-](Cl)(Cl)[NH3+]", 1)).toBe(NOT_CANDIDATE.hydrogens);
    // (nor asked whether its amine turns over: what says at a label that it loses its hand)
    const held = (smiles: string, at: number) => protonatedAmineHeld(input(smiles).atoms, input(smiles).bonds)(at);
    expect(held("C[NH+](CC)CCC", 1)).toBe(false);
    expect(held("C[NH+]([Pt-](Cl)(Cl)[NH3+])CC", 1)).toBeNull();
  });
});
