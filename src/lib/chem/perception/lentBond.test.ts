import { describe, expect, it } from "vitest";
import { lentBond, lender, lentForm } from "./lentBond";

const atoms = (...els: string[]) => els.map((el) => ({ el }));

describe("a lent bond's one form (lentForm)", () => {
  it("writes a lent bond between two main-group atoms with its charges: the donor one more, the taker one less", () => {
    // (Me3N->O: the N lends its pair, so it has four bonds' share and is N+, the O holds the pair and one bond, O-. The arrow is
    //  the charge-separated form drawn another way, so the charges are those of Me3N(+)-O(-))
    const oxide = lentForm(atoms("C", "C", "C", "N", "O"), [
      { a: 3, b: 0, order: 1 },
      { a: 3, b: 1, order: 1 },
      { a: 3, b: 2, order: 1 },
      { a: 3, b: 4, order: 1, dative: true },
    ]);
    expect(oxide.charges).toEqual([0, 0, 0, 1, -1]);
    expect(oxide.bonds).toEqual([null, null, null, { donor: 3, taker: 4, as: "charges" }]);
    // (H3N->BH3: N+ and B-, as H3N(+)-BH3(-). Boron takes the pair, but is no metal: still charges)
    expect(lentForm(atoms("N", "B"), [{ a: 0, b: 1, order: 1, dative: true }]).charges).toEqual([1, -1]);
  });

  it("adds the charges for each lent bond, and none where the drawing states them already", () => {
    // (Me2S with two arrows to O: each lends one of the S's pairs, S 2+, each O 1-: the sulfone's charge-separated form)
    const sulfone = lentForm(atoms("C", "S", "C", "O", "O"), [
      { a: 0, b: 1, order: 1 },
      { a: 1, b: 2, order: 1 },
      { a: 1, b: 3, order: 1, dative: true },
      { a: 1, b: 4, order: 1, dative: true },
    ]);
    expect(sulfone.charges).toEqual([0, 2, 0, -1, -1]);
    // (an arrow drawn with its donor already + and its taker already -: the arrow and the charges say one thing; none added again)
    expect(lentForm([{ el: "N", charge: 1 }, { el: "O", charge: -1 }], [{ a: 0, b: 1, order: 1, dative: true }]).charges).toEqual([1, -1]);
    // (a carboxylate's O- lending to a B: O 0, B 1-, the whole charge as drawn)
    expect(lentForm([{ el: "O", charge: -1 }, { el: "B" }], [{ a: 0, b: 1, order: 1, dative: true }]).charges).toEqual([0, -1]);
  });

  it("keeps a bond to a metal donors coordinate lent, with no charge: a metal's charges counted so would be wrong", () => {
    // (a carbonyl on a nickel, Ni<-C#O: lent, the C the donor; Me3N->AlCl3: Al takes it as a metal of group 13 does; Pt->Au, Pt->BH3:
    //  a metal lending)
    const carbonyl = lentForm(atoms("Ni", "C", "O"), [
      { a: 1, b: 0, order: 1, dative: true },
      { a: 1, b: 2, order: 3 },
    ]);
    expect(carbonyl).toEqual({ charges: [0, 0, 0], bonds: [{ donor: 1, taker: 0, as: "lent" }, null] });
    expect(lentForm(atoms("N", "Al"), [{ a: 0, b: 1, order: 1, dative: true }]).bonds[0]).toEqual({ donor: 0, taker: 1, as: "lent" });
    expect(lentForm(atoms("Pt", "Au"), [{ a: 0, b: 1, order: 1, dative: true }]).bonds[0]?.as).toBe("lent");
    expect(lentForm(atoms("Pt", "B"), [{ a: 0, b: 1, order: 1, dative: true }]).bonds[0]?.as).toBe("lent");
    // (tin, lead and bismuth take theirs as charges: their bonds to O, N and a halogen are drawn covalent)
    expect(lentForm(atoms("N", "Sn"), [{ a: 0, b: 1, order: 1, dative: true }]).bonds[0]?.as).toBe("charges");
  });

  it("keeps a bond with an end that is no element lent: no charge is invented for a label or a star", () => {
    expect(lentForm(atoms("*", "O"), [{ a: 0, b: 1, order: 1, dative: true }])).toEqual({ charges: [0, 0], bonds: [{ donor: 0, taker: 1, as: "lent" }] });
  });

  it("takes a plain coordination line's donor as the end that does not take a pair; an arrow's as where it starts", () => {
    // (a line from the platinum to a phosphine: the P lends, the Pt takes; a line between two that both or neither take: from its a)
    expect(lender({ a: 0, b: 1, order: 1, coordination: true }, atoms("Pt", "P"))).toBe(1);
    expect(lender({ a: 1, b: 0, order: 1, coordination: true }, atoms("Pt", "P"))).toBe(1);
    expect(lender({ a: 0, b: 1, order: 1, coordination: true }, atoms("Pt", "Au"))).toBe(0);
    expect(lender({ a: 0, b: 1, order: 1, dative: true }, atoms("Pt", "P"))).toBe(0);
  });

  it("is no bond to a whole ring, nor one of a higher order, nor a plain bond", () => {
    expect(lentBond({ a: 0, b: 1, order: 1, coordination: true, endpoints: [2, 3, 4, 5, 6] })).toBe(false);
    expect(lentBond({ a: 0, b: 1, order: 2, dative: true })).toBe(false);
    expect(lentBond({ a: 0, b: 1, order: 1 })).toBe(false);
    expect(lentBond({ a: 0, b: 1, order: 1, coordination: true })).toBe(true);
  });
});
