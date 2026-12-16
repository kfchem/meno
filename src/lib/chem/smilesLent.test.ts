import { describe, expect, it } from "vitest";
import { readSmiles, writeSmiles, type SmilesAtomOut, type SmilesBond } from "./smiles";

/** Each atom read: its element, charge (0 for none) and hydrogens stated (null where they are left to its valence). */
const atomsOf = (text: string) => readSmiles(text).atoms.map((a) => [a.el, a.charge ?? 0, a.hs ?? null]);
const lentOf = (text: string) => readSmiles(text).bonds.filter((b) => b.coordination).map((b) => [b.a1, b.a2]);

describe("a lent bond read from SMILES (-> and <-)", () => {
  it("reads -> as lent by the atom before it, <- as lent by the atom after it: to a metal, a coordination bond", () => {
    // (a phosphine on a platinum, written either way round: the P lends, the Pt takes - P is atom 0 in the first, 1 in the second)
    expect(lentOf("[PH3]->[Pt]")).toEqual([[0, 1]]);
    expect(lentOf("[Pt]<-[PH3]")).toEqual([[1, 0]]);
    expect(readSmiles("[Pt]<-[PH3]").bonds[0]).toEqual({ a1: 1, a2: 0, order: 1, coordination: true });
  });

  it("reads a lent bond at a ring's digit, from the atom whose digit carries it to the other", () => {
    // (ethylenediamine on a platinum: the second N closes the ring with the metal, its arrow at the opening digit - from the Pt -
    //  or at the closing one - from the N: either way the N lends)
    expect(lentOf("[Pt]1<-[NH2]CC[NH2]->1")).toEqual([[1, 0], [4, 0]]);
    // (the arrow at the Pt's own opening digit, its first N bonded plainly: the ring's bond to the second N is the lent one)
    expect(lentOf("[Pt]<-1[NH2]CC[NH2]1")).toEqual([[4, 0]]);
    expect(lentOf("[Pt]<-1.[NH2]1")).toEqual([[1, 0]]);
  });

  it("reads a lent bond between two main-group atoms as a single bond with its charges, as Meno writes it", () => {
    // (H3N->BH3 written elsewhere with an arrow: N+ and B-, a plain bond - the same atoms and hydrogens as [NH3+][BH3-])
    expect(atomsOf("[NH3]->[BH3]")).toEqual([["N", 1, 3], ["B", -1, 3]]);
    expect(readSmiles("[NH3]->[BH3]").bonds).toEqual([{ a1: 0, a2: 1, order: 1 }]);
    // (an amine oxide: the O takes the N's pair, O- with no H; the N four bonds and N+)
    expect(atomsOf("CN(C)(C)->O")).toEqual([["C", 0, null], ["N", 1, 0], ["C", 0, null], ["C", 0, null], ["O", -1, 0]]);
  });

  it("gives an atom written plainly at a lent bond the hydrogens it has there: the bond takes none of the donor's valence", () => {
    // (N->[Pt]: the N lends its pair and keeps three H, as ammonia does; a carbonyl's C lends its pair and has none - written with its
    //  charges: an O of three bonds written plainly has more than it takes, and is refused)
    expect(atomsOf("N->[Pt]")).toEqual([["N", 0, 3], ["Pt", 0, 0]]);
    expect(atomsOf("[Ni]<-[C-]#[O+]")).toEqual([["Ni", 0, 0], ["C", -1, 0], ["O", 1, 0]]);
    expect(() => readSmiles("[Ni]<-C#O")).toThrow("its 3rd atom, O, has 3 bonds, more than it can take");
  });
});

describe("a lent bond written as SMILES (writeSmiles)", () => {
  const at = (el: string, hs = 0, charge = 0): SmilesAtomOut => ({ el, hs, ...(charge ? { charge } : {}) });
  const lent = (a1: number, a2: number): SmilesBond => ({ a1, a2, order: 1, coordination: true });
  const plain = (a1: number, a2: number, order = 1): SmilesBond => ({ a1, a2, order });

  it("writes -> where the donor comes first and <- where the taker does: the arrow always at the taker", () => {
    expect(writeSmiles([at("P", 3), at("Pt")], [lent(0, 1)])).toBe("[PH3]->[Pt]");
    expect(writeSmiles([at("Pt"), at("P", 3)], [lent(1, 0)])).toBe("[Pt]<-[PH3]");
  });

  it("writes both atoms of a lent bond in brackets with their hydrogens, where the plain symbol would read otherwise", () => {
    // (Ni<-C#O: the C has none; written C plainly it would read as CH, a triple bond and one more)
    expect(writeSmiles([at("Ni"), at("C"), at("O")], [lent(1, 0), plain(1, 2, 3)])).toBe("[Ni]<-[C]#O");
  });

  it("takes an atom's lent bonds before its others, so that a chelate's ring closes on a bond of its own", () => {
    // (PtCl2(en), the Pt first: both N its children, the ring closing between the second N and its carbon)
    const atoms = [at("Pt"), at("Cl"), at("Cl"), at("N", 2), at("C", 2), at("C", 2), at("N", 2)];
    const bonds = [plain(0, 1), plain(0, 2), lent(3, 0), plain(3, 4), plain(4, 5), plain(5, 6), lent(6, 0)];
    const text = writeSmiles(atoms, bonds);
    expect(text).toBe("[Pt](<-[NH2]CC1)(<-[NH2]1)(Cl)Cl");
    expect(lentOf(text)).toEqual([[1, 0], [4, 0]]);
  });

  it("writes a lent bond that closes a ring by itself with its arrow at the opening digit, read back the same", () => {
    // (two platinums bridged by two chlorides, each Cl lending to both: one of the four lent bonds must close the ring)
    const atoms = [at("Pt"), at("Cl"), at("Pt"), at("Cl")];
    const bonds = [lent(1, 0), lent(1, 2), lent(3, 2), lent(3, 0)];
    const text = writeSmiles(atoms, bonds);
    const read = readSmiles(text);
    const pairs = (bs: readonly SmilesBond[], els: readonly string[]) => bs.map((b) => `${els[b.a1]}>${els[b.a2]}`).sort();
    expect(pairs(read.bonds, read.atoms.map((a) => a.el))).toEqual(["Cl>Pt", "Cl>Pt", "Cl>Pt", "Cl>Pt"]);
    expect(read.bonds.every((b) => b.coordination)).toBe(true);
  });
});
