/**
 * An allene's hand and a longer cumulene's, written as SMILES (OpenSMILES, *Tetrahedral Allene-like Systems* and *Cis/Trans Configuration
 * of Double Bonds*): each answer by hand from what the specification says of its own examples - @: from the first of the four groups at
 * the run's ends, the other three go round anticlockwise - never from what Meno writes.
 */
import { describe, expect, it } from "vitest";
import { readSmiles, smilesWritten, type Smiles } from "./smiles";

/** `s` with what it says of its atoms' places, written from atom `start`, its atoms and bonds in the opposite order where `over`. */
function written(smiles: string, start = 0, over = false, change: (s: Smiles) => Partial<Smiles> = () => ({})) {
  const read = readSmiles(smiles);
  const n = read.atoms.length;
  const to = (i: number) => (i < 0 ? i : over ? n - 1 - i : i);
  const pair = <T extends { atoms: readonly [number, number]; refs: readonly [number, number] }>(x: T): T => ({ ...x, atoms: [to(x.atoms[0]), to(x.atoms[1])], refs: [to(x.refs[0]), to(x.refs[1])] });
  const atoms = read.atoms.map((a, i) => ({ el: a.el, hs: read.hydrogens[i], ...(a.tetra ? { tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : {}) }));
  const bonds = read.bonds.map((b) => ({ ...b, a1: to(b.a1), a2: to(b.a2), ...(b.cisTrans ? { cisTrans: { ...b.cisTrans, refs: [to(b.cisTrans.refs[0]), to(b.cisTrans.refs[1])] as [number, number] } } : {}) }));
  const { axes, cumulated } = { ...read, ...change(read) };
  return smilesWritten(over ? atoms.reverse() : atoms, over ? bonds.reverse() : bonds, to(start), { axes: axes?.map(pair), cumulated: cumulated?.map(pair) });
}
const other = (text: string) => (text.includes("@@") ? text.replace("@@", "@") : text.replace("@", "@@"));
const NONE = { centres: [], bonds: [] };

describe("an allene's hand written", () => {
  // (the specification's NC(Br)=[C@]=C(O)C: from N, the Br, the O and the C go round anticlockwise. Written from another atom the four
  //  groups come in another order, and each two that change places turn the mark)
  const FROM: [number, string][] = [
    [0, "NC(Br)=[C@]=C(O)C"],
    [1, "C(N)(Br)=[C@]=C(O)C"],
    [2, "BrC(N)=[C@@]=C(O)C"],
    [3, "[C@](=C(N)Br)=C(O)C"],
    [4, "C(=[C@]=C(N)Br)(O)C"],
    [5, "OC(=[C@]=C(N)Br)C"],
    [6, "CC(=[C@@]=C(N)Br)O"],
  ];
  it("the specification's own example, from each of its atoms, and its mirror image", () => {
    for (const [start, text] of FROM) {
      expect(written("NC(Br)=[C@]=C(O)C", start), text).toMatchObject({ text, unwritten: { ...NONE, axes: [] } });
      expect(written("NC(Br)=[C@@]=C(O)C", start).text).toBe(other(text));
    }
  });

  it("an end's own hydrogen counts after the atom before it", () => {
    // (from the first CH3: its H, then of the far end the H - its C is before it - and the CH3)
    for (const text of ["CC=[C@]=CC", "CC=[C@@]=CC", "FC=[C@]=C(Cl)C", "C(F)=[C@]=CC", "CC=[C@@]=C1CCCC(C)C1"]) expect(written(text)).toMatchObject({ text, unwritten: { ...NONE, axes: [] } });
    // (FC=[C@]=C(Cl)C is F, H, Cl, C. From its Cl: Cl, C, H, F - an odd change of places, five pairs the other way round - and from its
    //  CH3: C, Cl, H, F, all six pairs, an even one)
    expect(written("FC=[C@]=C(Cl)C", 4).text).toBe("ClC(=[C@@]=CF)C");
    expect(written("FC=[C@]=C(Cl)C", 5).text).toBe("CC(=[C@]=CF)Cl");
  });

  it("renumbered, on its middle atom in a run of four, in a ring, and beside a centre", () => {
    // (bonds and atoms in the opposite order: N, Br, then the CH3 before the O - one change of places)
    expect(written("NC(Br)=[C@]=C(O)C", 0, true).text).toBe("NC(=[C@@]=C(C)O)Br");
    for (const text of ["CC=C=[C@]=C=CC", "CC=C=[C@@]=C=CC", "C1C=[C@]=CCCCCC1", "C[C@H](F)C=[C@@]=CC"]) expect(written(text)).toMatchObject({ text, unwritten: { ...NONE, axes: [] } });
  });

  it("no hand given, none written; one at an end that holds two hydrogens, said and not written", () => {
    expect(written("CC=[C@]=CC", 0, false, () => ({ axes: undefined })).text).toBe("CC=C=CC");
    for (const axis of [{ atoms: [0, 2], refs: [1, 3], sense: 1 }, { atoms: [2, 3], refs: [1, 3], sense: 1 }] as const)
      expect(written("C=C=CC", 0, false, () => ({ axes: [axis] }))).toMatchObject({ text: "C=C=CC", unwritten: { ...NONE, axes: [0] } });
  });
});

describe("cis and trans across a run of three double bonds written", () => {
  it("the specification's own examples, and one beside a double bond and a centre", () => {
    for (const text of ["F/C=C=C=C/F", "F/C=C=C=C\\F", "C/C=C=C=C/C", "C/C=C/C=C=C=C/C", "C/C=C/C=C=C=C\\C", "C/C=C\\C=C=C=C\\C", "C[C@H](F)/C=C=C=C/C", "C/C(=C=C=C(/C)F)F"]) {
      for (const over of [false, true]) {
        const out = written(text, 0, over);
        expect(out.unwritten, text).toEqual({ ...NONE, cumulated: [] });
        if (!over) expect(out.text).toBe(text);
      }
    }
    // (F/C=C=C=C/F read from its other end is trans still; and cis cis)
    expect(written("F/C=C=C=C/F", 0, true).text).toBe("F/C=C=C=C/F");
    expect(written("F/C=C=C=C\\F", 5).text).toBe("F/C=C=C=C\\F");
  });

  it("none given, none written, and the double bond beside it keeps its own", () => {
    expect(written("C/C=C/C=C=C=C/C", 0, false, () => ({ cumulated: undefined }))).toMatchObject({ text: "C/C=C/C=C=C=CC", unwritten: NONE });
    // (a double bond at each end of the run, each with one bond to carry its mark: both written would say the run's too)
    const both = written("C/C=C/C=C=C=C/C=C/C", 0, false, () => ({ cumulated: undefined }));
    expect(readSmiles(both.text).cumulated).toBeUndefined();
    expect(both.unwritten.bonds.length).toBeGreaterThan(0);
  });
});
