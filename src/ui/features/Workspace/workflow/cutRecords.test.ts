// A record of a structure whose identity is not worked out in full (lib/chem/identity `identity`): of it still where it is drawn afresh,
// its atoms listed in another order; of another once an atom of it is.
import { describe, expect, it } from "vitest";
import { cagesOnTwoSilicons } from "../../../../lib/chem/testdata/likeArms";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { identityOfStructure } from "../chem/identityOf";
import type { DrawnRecord, Model } from "../store/types";
import { drawnHash, placedRecord, recordNow } from "./entries";

/** The cage drawn with its atoms along rows of `wide`, their ids and their places in the list first to last or last to first. */
const cage = (wide: number, backwards = false): Model => {
  const { atoms, bonds } = cagesOnTwoSilicons();
  const id = (i: number) => (backwards ? atoms.length - i : i + 1);
  const drawn: Model = {
    atoms: atoms.map(({ el }, i) => ({ id: id(i), x: (i % wide) * 2, y: Math.floor(i / wide) * 2, r: 0.9, el })),
    bonds: bonds.map(({ a, b }, i) => ({ id: 1000 + i, a: id(a), b: id(b), order: 1, stereo: "none" })),
  };
  return backwards ? { atoms: [...drawn.atoms].reverse(), bonds: [...drawn.bonds].reverse() } : drawn;
};
const ids = (m: Model) => m.atoms.map((a) => a.id);

describe("a record of a structure whose identity is not worked out in full", () => {
  it("keeps its values where the structure is drawn afresh, and not where an atom of it is another", { timeout: 60_000 }, () => {
    const [drawn, afresh] = [cage(12), cage(7, true)];
    expect(identityOfStructure(drawn).complete).toBe(false);
    const record: DrawnRecord = { of: drawnHash(drawn, ids(drawn)), properties: { number: { value: 62, unit: "none", status: "computed" } } };
    expect(record.of).toBeTruthy();
    expect(recordNow(record, afresh, ids(afresh))).toBe(record);
    const edited: Model = { ...afresh, atoms: afresh.atoms.map((a) => (a.el === "U" && a.id === afresh.atoms.find((p) => p.el === "U")!.id ? { ...a, el: "W" } : a)) };
    const now = recordNow(record, edited, ids(edited));
    expect([now?.properties, now?.of]).toEqual([undefined, undefined]);
    expect(now?.stale).toBeTruthy();
  });

  it("keeps the values a version gave it whose search did not come to its end, where this one's does; not where an atom of it is another", () => {
    // (seven cages in a row, which 0.1.39 did not search to the end: the key its own code made of them)
    const { atoms, bonds } = fromSmiles("[U]6789%10%11%12(C12C36C47C38C29C5%10C4%11C51%12)".repeat(7));
    const then = "64jf07";
    const drawn: Model = {
      atoms: atoms.map(({ el }, i) => ({ id: i + 1, x: (i % 12) * 2, y: Math.floor(i / 12) * 2, r: 0.9, el })),
      bonds: bonds.map(({ a, b }, i) => ({ id: 1000 + i, a: a + 1, b: b + 1, order: 1, stereo: "none" })),
    };
    expect(identityOfStructure(drawn).complete).toBe(true);
    expect(drawnHash(drawn, ids(drawn))).not.toBe(then);
    const record: DrawnRecord = { id: "a", of: then, properties: { number: { value: 62, unit: "none", status: "computed" } } };
    expect(recordNow(record, drawn, ids(drawn))).toBe(record);
    expect(placedRecord(record, drawn, ids(drawn), () => "another").id).toBe("a");
    const edited: Model = { ...drawn, atoms: drawn.atoms.map((a) => (a.id === 2 ? { ...a, el: "N" } : a)) };
    expect(recordNow(record, edited, ids(edited))?.properties).toBeUndefined();
  });
});
