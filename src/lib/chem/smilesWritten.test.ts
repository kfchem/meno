import { describe, expect, it } from "vitest";
import { readSmiles, smilesWritten, writeSmiles, type Smiles, type SmilesAtomOut } from "./smiles";
import { markStating } from "./smilesStereo";
import { implicitHydrogens } from "./molecule";
import { smallestRings } from "./perception/rings";
import { identityText } from "./identity";
import { cipInput, cipSaid } from "./cip/testdata/cipFrom";

/** A structure read from a SMILES written in Kekulé form, as the writer takes it: each atom's H counted, its configuration kept. */
function out(s: Smiles): SmilesAtomOut[] {
  const sum = s.atoms.map(() => 0);
  for (const b of s.bonds) {
    sum[b.a1] += b.order;
    sum[b.a2] += b.order;
  }
  return s.atoms.map((a, i) => ({
    el: a.el,
    hs: a.hs ?? implicitHydrogens(a.el, sum[i], a.charge ?? 0),
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.isotope ? { isotope: a.isotope } : {}),
    ...(a.tetra ? { tetra: a.tetra } : {}),
  }));
}
const written = (smiles: string, start = 0) => {
  const s = readSmiles(smiles);
  return writeSmiles(out(s), s.bonds, start);
};
const same = (p: string, q: string) => identityText(cipInput(p)) === identityText(cipInput(q));

describe("a tetrahedral centre written with its @ or @@ (OpenSMILES)", () => {
  // (L-alanine, N[C@@H](C)C(=O)O: from its N, the order is N, H, CH3, COOH as read)
  it("writes a centre as it was read, where the walk takes its neighbours in the same order", () => {
    expect(written("N[C@@H](C)C(=O)O")).toBe("N[C@@H](C)C(=O)O");
  });
  it("turns the mark for each swap of the order its neighbours are written in: its methyl written before it", () => {
    // (from the methyl: CH3, H, N, COOH - one swap of N and CH3 from the order read, so @: C[C@H](N)C(=O)O, L-alanine as it is often written)
    expect(written("N[C@@H](C)C(=O)O", 2)).toBe("C[C@H](N)C(=O)O");
  });
  it("writes a centre written first with its H the atom looked from", () => {
    // (H, N, CH3, COOH: N and H swapped from the order read, so @)
    expect(written("N[C@@H](C)C(=O)O", 1)).toBe("[C@H](N)(C)C(=O)O");
  });
  it("counts a ring-closure digit at a centre where the digit comes", () => {
    // (read: C4, H, O (its digit), CH3 with @@; written from the methyl: CH3, H, O (its digit), C4 - one swap, so @)
    expect(written("O1CCCC[C@@H]1C", 6)).toBe("C[C@H]1CCCCO1");
  });
  it("writes a sulfoxide's S, its lone pair where the reader puts it, and never first", () => {
    // (read: C, lone pair, O, CH2 with @; written from the ethyl's end: CH2, lone pair, CH3, O - an even permutation, so @)
    expect(written("C[S@](=O)CC", 4)).toBe("CC[S@](C)=O");
    const first = written("C[S@](=O)CC", 1);
    expect(first.startsWith("[S")).toBe(false);
    expect(same(first, "C[S@](=O)CC")).toBe(true);
  });
  it("leaves unmarked a centre given no configuration, and one whose neighbours are not the atom's own", () => {
    expect(written("NC(C)C(=O)O")).toBe("NC(C)C(=O)O");
    const s = readSmiles("N[C@@H](C)C(=O)O");
    const atoms = out(s).map((a, i) => (i === 1 ? { ...a, tetra: { neighbours: [0, 2, 4, -1], volume: 1 as const } } : a));
    expect(smilesWritten(atoms, s.bonds, 0)).toMatchObject({ text: "NC(C)C(=O)O", unwritten: { centres: [1], bonds: [] } });
  });
});

describe("the atoms in the order the text writes them (smilesWritten `order`)", () => {
  it("gives each atom once, by index, as the text comes to it: a branch's where the branch is written, a ring's last atom before its closing digit", () => {
    // (L-alanine read N, C2, CH3, C, O, O - written from its methyl: CH3, C2, then the branch N, then the carboxyl)
    const ala = readSmiles("N[C@@H](C)C(=O)O");
    expect(smilesWritten(out(ala), ala.bonds, 2)).toMatchObject({ text: "C[C@H](N)C(=O)O", order: [2, 1, 0, 3, 4, 5] });
    // (2-methyloxane read O1, C, C, C, C, C2, CH3 - written from its methyl, round the ring from C2 to the O that closes it)
    const oxane = readSmiles("O1CCCC[C@@H]1C");
    expect(smilesWritten(out(oxane), oxane.bonds, 6)).toMatchObject({ text: "C[C@H]1CCCCO1", order: [6, 5, 4, 3, 2, 1, 0] });
  });
});

describe("a double bond's cis or trans written with / and \\ (OpenSMILES)", () => {
  it("writes trans and cis from either end", () => {
    expect(written("F/C=C/F")).toBe("F/C=C/F");
    expect(written("F/C=C\\F")).toBe("F/C=C\\F");
    expect(written("F/C=C/F", 3)).toBe("F/C=C/F");
    expect(written("F/C=C\\F", 3)).toBe("F/C=C\\F");
  });
  it("marks the single bond between two double bonds of a chain once, for both", () => {
    // ((2E,4E)- and (2Z,4E)-hexa-2,4-diene: the C3-C4 bond's one mark serves both)
    expect(written("C/C=C/C=C/C")).toBe("C/C=C/C=C/C");
    expect(written("C/C=C\\C=C\\C")).toBe("C/C=C\\C=C\\C");
  });
  it("writes a ring's double bond with its mark, where a ring of eight states it", () => {
    expect(written("C1CCC/C=C/CC1")).toBe("C1CCC/C=C/CC1");
    expect(written("C1CCC/C=C\\CC1")).toBe("C1CCC/C=C\\CC1");
  });
  it("leaves an open double bond unmarked, and never states one through a neighbour's marks", () => {
    expect(written("C/C=C/C=CC")).toBe("C/C=C/C=CC");
    // (octa-2,4,6-triene with its middle double bond open: both its ends' single bonds would be marked for the other two,
    //  which would state it - so the second given is not written, and said)
    const s = readSmiles("C/C=C/C=C/C=C/C");
    const bonds = s.bonds.map((b) => (b.a1 === 3 && b.a2 === 4 ? { ...b, cisTrans: undefined } : b));
    const w = smilesWritten(out(s), bonds, 0);
    const back = readSmiles(w.text);
    expect(back.bonds.find((b) => b.a1 === 3 && b.a2 === 4)?.cisTrans).toBeUndefined();
    expect(w.unwritten.bonds).toEqual([bonds.findIndex((b) => b.a1 === 5 && b.a2 === 6)]);
  });
});

describe("double bonds beside a small ring's own (P-93.5.1.4.1: in a ring of seven atoms or fewer it has no cis or trans to give)", () => {
  // Each from every start: nothing left unwritten, and the text read back the structure given. The two groups on a ring's double bond are
  // cis to each other, as its two ring bonds are, and marks at both its ends may say only that.
  const BESIDE: [string, string][] = [
    ["1-[(1E)-prop-1-enyl]-2-[(1Z)-prop-1-enyl]benzene", "C/C=C/C1=C(C=CC=C1)\\C=C/C"],
    ["3-[(1E)-prop-1-enyl]-4-[(1Z)-prop-1-enyl]-1H-pyrrole-2,5-dione", "C/C=C/C1=C(\\C=C/C)C(=O)NC1=O"],
    ["3,4-bis[(1E)-prop-1-enyl]cyclobut-3-ene-1,2-dione", "C/C=C/C1=C(\\C=C\\C)C(=O)C1=O"],
    ["2,3-bis[(1E)-prop-1-enyl]cyclopent-2-en-1-one", "C/C=C/C1=C(\\C=C\\C)CCC1=O"],
    ["2,3-bis[(1Z)-prop-1-enyl]cyclohex-2-en-1-one", "C/C=C\\C1=C(/C=C\\C)CCCC1=O"],
  ];
  for (const [name, smiles] of BESIDE)
    it(name, () => {
      const s = readSmiles(smiles);
      // (the ring's own bond given nothing, as a structure built from its name or drawn has it)
      const inRing = smallestRings(s.atoms.length, s.bonds.map((b) => [b.a1, b.a2] as const));
      const bonds = s.bonds.map((b) => (inRing.some((r) => r.includes(b.a1) && r.includes(b.a2)) ? { ...b, cisTrans: undefined } : b));
      for (let start = 0; start < s.atoms.length; start++) {
        const w = smilesWritten(out(s), bonds, start);
        expect(w.unwritten, w.text).toEqual({ centres: [], bonds: [] });
        expect(same(w.text, smiles), w.text).toBe(true);
        expect((w.text.match(/[\\/]/g) ?? []).length, w.text).toBe(4);
        // (and whatever the text says of the ring's own bond, it says its two ring neighbours cis)
        const back = readSmiles(w.text);
        const rings = smallestRings(back.atoms.length, back.bonds.map((b) => [b.a1, b.a2] as const));
        for (const b of back.bonds) {
          const ring = rings.find((r) => r.includes(b.a1) && r.includes(b.a2));
          if (ring && b.cisTrans) expect(b.cisTrans.cis, w.text).toBe(ring.includes(b.cisTrans.refs[0]) === ring.includes(b.cisTrans.refs[1]));
        }
      }
    });
  it("writes no mark for a small ring's double bond alone, and leaves none as unwritten; a ring of eight keeps its own", () => {
    const ring = (smiles: string) => smilesWritten(out(readSmiles(smiles)), readSmiles(smiles).bonds, 0);
    expect(ring("C1C/C=C\\CC1")).toMatchObject({ text: "C1CC=CCC1", unwritten: { bonds: [] } });
    expect(ring("C1CC/C=C\\CC1")).toMatchObject({ text: "C1CCC=CCC1", unwritten: { bonds: [] } });
    expect(ring("C1CCC/C=C\\CC1").text).toBe("C1CCC/C=C\\CC1");
  });
});

describe("a double bond that cannot be stated costs the others as little as it can", () => {
  it("marks the bond that is at no open double bond's end, where an end has two", () => {
    // ((2E)-3-methylocta-2,4,6-triene, its C4=C5 open and its C6=C7 E: a mark on C3-C4 and one on C5-C6 would state C4=C5; on the methyl none does)
    const s = readSmiles("C/C=C(C)/C=C/C=C/C");
    const bonds = s.bonds.map((b) => (b.a1 === 4 && b.a2 === 5 ? { ...b, cisTrans: undefined } : b));
    const w = smilesWritten(out(s), bonds, 0);
    expect(w.unwritten.bonds).toEqual([]);
    expect(readSmiles(w.text).bonds.filter((b) => b.cisTrans).map((b) => [w.order[b.a1], w.order[b.a2]])).toEqual([[1, 2], [6, 7]]);
  });
});

// Made-up structures with every kind of case: a centre first, with its H, with ring-closure digits (two at one atom), with a
// neighbour written before it; a lone pair's centre; double bonds alone, in chains, in rings, with two groups on an end, and
// beside a centre.
const MADE_UP = [
  "N[C@@H](C)C(=O)O",
  "C[C@@H](O)[C@H](F)CC",
  "O1CCCC[C@@H]1C",
  "[C@@H]1(F)CCCC[C@H]1Cl",
  "F[C@]12CCC[C@@]1(Cl)CCC2",
  "C[S@](=O)CC",
  "C[S@@](=O)C1=CC=CC=C1",
  "C[P@](CC)C1=CC=CC=C1",
  "C[C@H]1[N@](Cl)C1",
  "O[C@@H]1CC[C@H](CC1)N",
  "F/C=C/F",
  "C/C=C\\C=C\\C",
  "C/C(Cl)=C(/F)Br",
  "C1CCC/C=C/CC1",
  "C/1=C/CCCCCC1",
  "C/C=C/[C@@H](O)CC",
  "OC/C=C(/C)\\C=C\\[C@H](N)C",
];

describe("the round trip: read(write(m)) is m, from every start", () => {
  for (const smiles of MADE_UP) {
    it(smiles, () => {
      const s = readSmiles(smiles);
      for (let start = 0; start < s.atoms.length; start++) {
        const w = smilesWritten(out(s), s.bonds, start);
        expect(w.unwritten, `${smiles} from ${start}: ${w.text}`).toEqual({ centres: [], bonds: [] });
        expect(same(w.text, smiles), `${smiles} from ${start}: ${w.text}`).toBe(true);
      }
    });
  }
});

describe("each configuration turned over is written apart", () => {
  for (const smiles of MADE_UP) {
    it(smiles, () => {
      const s = readSmiles(smiles);
      const base = writeSmiles(out(s), s.bonds, 0);
      const turns = [
        ...s.atoms.flatMap((a, i) => (a.tetra ? [{ ...s, atoms: s.atoms.map((b, j) => (j === i ? { ...b, tetra: { ...a.tetra!, volume: -a.tetra!.volume as 1 | -1 } } : b)) }] : [])),
        ...s.bonds.flatMap((b, k) => (b.cisTrans ? [{ ...s, bonds: s.bonds.map((c, j) => (j === k ? { ...c, cisTrans: { ...b.cisTrans!, cis: !b.cisTrans!.cis } } : c)) }] : [])),
      ];
      expect(turns.length).toBeGreaterThan(0);
      for (const t of turns) {
        const other = writeSmiles(out(t), t.bonds, 0);
        expect(other).not.toBe(base);
        expect(same(other, base), `${smiles}: ${other}`).toBe(false);
        // (and reads back as the structure turned: written again, the same text)
        const again = readSmiles(other);
        expect(writeSmiles(out(again), again.bonds, 0)).toBe(other);
      }
    });
  }
});

describe("centres drawn in an AND or OR group", () => {
  // (a centre in a group stands for both its hands - a racemate or a mixture, or one hand not known which: a plain SMILES can
  //  state neither, so it gets no mark and is said; a centre beside it drawn absolute is the same in every member, and keeps its)
  it("writes a grouped centre with no mark, and says so", () => {
    const s = readSmiles("N[C@@H](C)C(=O)O");
    expect(smilesWritten(out(s), s.bonds, 0, { groups: [{ atoms: [1] }] })).toMatchObject({ text: "NC(C)C(=O)O", unwritten: { centres: [1], bonds: [] } });
  });
  it("keeps an absolute centre's mark beside a grouped one, and leaves a group of two unmarked", () => {
    const s = readSmiles("C[C@@H](O)[C@H](F)CC");
    expect(smilesWritten(out(s), s.bonds, 0, { groups: [{ atoms: [3] }] })).toMatchObject({ text: "C[C@@H](O)C(F)CC", unwritten: { centres: [3], bonds: [] } });
    expect(smilesWritten(out(s), s.bonds, 0, { groups: [{ atoms: [1, 3] }] })).toMatchObject({ text: "CC(O)C(F)CC", unwritten: { centres: [1, 3], bonds: [] } });
  });
  it("leaves double bonds as they are: they are not grouped", () => {
    const s = readSmiles("C/C=C/[C@@H](O)CC");
    expect(smilesWritten(out(s), s.bonds, 0, { groups: [{ atoms: [3] }] }).text).toBe("C/C=C/C(O)CC");
  });
});

describe("a centre written by how its donors stand", () => {
  // (OpenSMILES's tables: the U round as written, the 4 its second and third side by side, the Z its first two; an octahedron's first and last across, the four between anticlockwise from the first)
  it("has the number that puts its neighbours so, in the order they are written", () => {
    const square = (pairs: [number, number][]) => markStating({ metal: 0, pairs }, [1, 2, 3, 4]);
    expect([square([[1, 3], [2, 4]]), square([[1, 2], [3, 4]]), square([[4, 1], [2, 3]])]).toEqual(["@SP1", "@SP2", "@SP3"]);
    const octahedron = (sites: number[], order = [1, 2, 3, 4, 5, 6]) => markStating({ metal: 0, shape: "OC-6", sites }, order);
    expect([octahedron([1, 6, 2, 3, 4, 5]), octahedron([1, 6, 5, 4, 3, 2]), octahedron([6, 1, 5, 4, 3, 2]), octahedron([1, 6, 2, 3, 4, 5], [6, 2, 3, 4, 5, 1])]).toEqual(["@OH1", "@OH2", "@OH1", "@OH2"]);
    const bipyramid = (sites: number[]) => markStating({ metal: 0, shape: "TBPY-5", sites }, [1, 2, 3, 4, 5]);
    expect([bipyramid([1, 5, 2, 3, 4]), bipyramid([3, 5, 1, 2, 4]), bipyramid([3, 5, 4, 2, 1])]).toEqual(["@TB1", "@TB15", "@TB20"]);
  });
  it("has none for a square pyramid, nor for neighbours that are not its donors", () => {
    expect(markStating({ metal: 0, shape: "SPY-5", sites: [1, 2, 3, 4, 5] }, [1, 2, 3, 4, 5])).toBeNull();
    expect(markStating({ metal: 0, pairs: [[1, 2], [3, 4]] }, [1, 2, 3, 5])).toBeNull();
    expect(markStating({ metal: 0, pairs: [[1, 2], [3, 4]] }, [1, 2, 3, 4, 5])).toBeNull();
  });
  it("is left without the mark the reader refuses, and said, every other mark kept: a chelate's two ends across", () => {
    // (PtCl2(H2N-CHF-CH2-NH2), its two N across; the carbon a centre)
    const s = readSmiles("Cl[Pt]1(Cl)[NH2][C@H](F)C[NH2]1");
    const pt = s.atoms.findIndex((a) => a.el === "Pt");
    const [cl, , n, , , , m] = [0, 1, 3, 4, 5, 6, 7];
    const across = smilesWritten(out(s).map((a, i) => (i === pt ? { ...a, stands: { metal: pt, pairs: [[cl, 2], [n, m]] as const } } : a)), s.bonds);
    expect(across).toMatchObject({ text: "Cl[Pt]1(Cl)[NH2][C@H](F)C[NH2]1", unwritten: { centres: [pt], bonds: [] } });
    const beside = smilesWritten(out(s).map((a, i) => (i === pt ? { ...a, stands: { metal: pt, pairs: [[cl, n], [2, m]] as const } } : a)), s.bonds);
    expect(beside.unwritten.centres).toEqual([]);
    // (beside another platinum, whose mark is kept)
    const both = readSmiles("Cl[Pt]1(Cl)[NH2]CC[NH2]1.F[Pt](Cl)(Br)I");
    const [refused, kept] = both.atoms.flatMap((a, i) => (a.el === "Pt" ? [i] : []));
    const two = out(both).map((a, i) => (i === refused ? { ...a, stands: { metal: i, pairs: [[0, 2], [3, 6]] as const } } : i === kept ? { ...a, stands: { metal: i, pairs: [[7, 10], [9, 11]] as const } } : a));
    expect(smilesWritten(two, both.bonds)).toMatchObject({ text: "Cl[Pt]1(Cl)[NH2]CC[NH2]1.F[Pt@SP1](Cl)(Br)I", unwritten: { centres: [refused] } });
    expect(beside.text).toMatch(/^Cl\[Pt@SP[1-3]\]1/);
  });
  it("is left without a mark that reads back otherwise, and said", () => {
    const s = readSmiles("F[Pt](Cl)(Br)I");
    const atoms = out(s).map((a, i) => (i === 1 ? { ...a, stands: { metal: 1, pairs: [[0, 3], [2, 4]] as const } } : a));
    expect(smilesWritten(atoms, s.bonds).text).toBe("F[Pt@SP1](Cl)(Br)I");
    const other = (text: string) => readSmiles(text.replace("@SP1", "@SP2"));
    expect(smilesWritten(atoms, s.bonds, 0, { readBack: other })).toMatchObject({ text: "F[Pt](Cl)(Br)I", unwritten: { centres: [1] } });
  });
});

describe("the read-back takes out a mark that does not read as given", () => {
  // (a stand-in for the reader that reads every centre turned over, or every double bond the other way: no text may carry
  //  a mark that did not read back as given - written again without it, and said)
  const turned = (text: string): Smiles => {
    const s = readSmiles(text);
    return {
      ...s,
      atoms: s.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)),
      bonds: s.bonds.map((b) => (b.cisTrans ? { ...b, cisTrans: { ...b.cisTrans, cis: !b.cisTrans.cis } } : b)),
    };
  };
  it("writes a centre that reads back otherwise with no mark", () => {
    const s = readSmiles("N[C@@H](C)C(=O)O");
    expect(smilesWritten(out(s), s.bonds, 0, { readBack: turned })).toMatchObject({ text: "NC(C)C(=O)O", unwritten: { centres: [1], bonds: [] } });
  });
  it("writes a double bond that reads back otherwise with no mark, and ends", () => {
    const s = readSmiles("F/C=C/[C@@H](O)C");
    expect(smilesWritten(out(s), s.bonds, 0, { readBack: turned })).toMatchObject({ text: "FC=CC(O)C", unwritten: { centres: [3], bonds: [1] } });
  });
});

describe("the hand anchored on known compounds, typed", () => {
  // (by the CIP rules on paper: L-alanine S; (R)-glyceraldehyde, from its CH2OH: H, OH, CHO clockwise, R; (S)-lactic acid;
  //  L-tartaric acid 2R,3R; meso-tartaric acid R,S, the same compound as its mirror image)
  const labels = (smiles: string) => cipSaid(cipInput(smiles)).map((x) => x.split(":")[1]).sort();
  const anchors: [string, string[]][] = [
    ["N[C@@H](C)C(=O)O", ["S"]],
    ["OC[C@@H](O)C=O", ["R"]],
    ["C[C@H](O)C(=O)O", ["S"]],
    ["[C@@H]([C@H](C(=O)O)O)(C(=O)O)O", ["R", "R"]],
    ["[C@@H]([C@@H](C(=O)O)O)(C(=O)O)O", ["R", "S"]],
  ];
  for (const [smiles, said] of anchors) {
    it(`${smiles}: ${said.join(",")}, written from every start`, () => {
      expect(labels(smiles)).toEqual(said);
      const n = readSmiles(smiles).atoms.length;
      for (let start = 0; start < n; start++) expect(labels(written(smiles, start))).toEqual(said);
    });
  }
  it("writes meso-tartaric acid and its mirror image as one compound, and L- and D-tartaric acid apart", () => {
    const [meso, mirror] = [written("[C@@H]([C@@H](C(=O)O)O)(C(=O)O)O"), written("[C@H]([C@H](C(=O)O)O)(C(=O)O)O")];
    expect(same(meso, mirror)).toBe(true);
    expect(same(written("[C@@H]([C@H](C(=O)O)O)(C(=O)O)O"), written("[C@H]([C@@H](C(=O)O)O)(C(=O)O)O"))).toBe(false);
  });
});
