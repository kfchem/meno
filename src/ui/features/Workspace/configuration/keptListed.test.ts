import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { readStructures } from "../../../../lib/io/structures";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "../chem/cipMarks";
import { drawnWritten } from "../chem/drawnSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { appendModel, createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { signatureOf } from "../utils/drawnLink";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readingOf } from "./changes";
import { keptFrom, keptReading, marksOnly, withKept, type KeptBond } from "./kept";
import { watchConfiguration } from "./watch";

// A structure is the same whichever way round a file lists its bonds, and in whatever order its atoms: E and Z, R and S, the SMILES
// written and the link of a molecule in 3D read from what the drawing keeps (configuration/kept) as from its marks. Known answers:
// compounds with the letters a textbook gives them, each as MOL files with every plain bond written from its lower atom, then from its
// higher, its atoms in several orders.

type FileAtom = { el: string; x: number; y: number; charge?: number };
type FileBond = { a: number; b: number; order: number; mark: number };
type Listed = { atoms: FileAtom[]; bonds: FileBond[] };

function molfile({ atoms, bonds }: Listed): string {
  const n = (v: number) => String(v).padStart(3);
  const x = (v: number) => v.toFixed(4).padStart(10);
  return [
    ...["", "  hand", ""],
    `${n(atoms.length)}${n(bonds.length)}  0  0  1  0  0  0  0  0999 V2000`,
    ...atoms.map((a) => `${x(a.x)}${x(a.y)}${x(0)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map((b) => `${n(b.a + 1)}${n(b.b + 1)}${n(b.order)}${n(b.mark)}`),
    ...atoms.flatMap((a, i) => (a.charge ? [`M  CHG  1 ${n(i + 1)} ${n(a.charge)}`] : [])),
    ...["M  END", ""],
  ].join("\n");
}

/** A SMILES drawn, as a file lists it: a wedge from its narrow end. */
function listed(smiles: string): Listed {
  const m = drawnFromSmiles(smiles);
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  return {
    atoms: m.atoms.map((a) => ({ el: a.el, x: (a.x / L) * 1.5, y: (a.y / L) * 1.5, ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: m.bonds.map((b) => {
      const mark = b.stereo === "up" ? 1 : b.stereo === "down" ? 6 : 0;
      const [p, q] = mark && b.narrow === b.b ? [b.b, b.a] : [b.a, b.b];
      return { a: at.get(p)!, b: at.get(q)!, order: b.order, mark };
    }),
  };
}

/** Numbers that look random and are the same each run. */
function numbers(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
}
function shuffled<T>(given: readonly T[], next: () => number): T[] {
  const out = [...given];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** `s` with its atoms and bonds in another order, each bond with no wedge written from its lower atom or its higher (a wedge from its narrow end). */
function relisted(s: Listed, from: "lower" | "higher", next: () => number): Listed {
  const order = shuffled(s.atoms.map((_, i) => i), next);
  const to = new Map(order.map((i, k) => [i, k]));
  const bonds = shuffled(s.bonds, next).map((b) => {
    const [a, z] = [to.get(b.a)!, to.get(b.b)!];
    return !b.mark && a < z !== (from === "lower") ? { ...b, a: z, b: a } : { ...b, a, b: z };
  });
  return { atoms: order.map((i) => s.atoms[i]), bonds };
}

const read = (s: Listed): Model => readStructures("mol", "x.mol", molfile(s)).model;

/** Every letter the CIP gives a drawing, R and S, E and Z and the axes', sorted. */
function letters(m: Model): string {
  const jobs = cipJobsOf(m, { atoms: m.atoms.map((a) => a.id), bonds: m.bonds.map((b) => b.id) });
  const marks = cipMarksFrom(jobs, jobs.map(cipAnswersOf));
  return [...marks.centres.values(), ...marks.doubleBonds.values()].sort().join(" ");
}

/** `m` opened or pasted on a page, what it states kept as the page keeps it. */
function onPage(m: Model, how: "opened" | "pasted"): Model {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const stop = watchConfiguration(store, doc);
  if (how === "opened") store.getState().replaceModel(m);
  else store.getState().pasteModel(m);
  vi.runAllTimers();
  stop();
  return store.getState().model;
}

/** Each way of listing `s` tried - each bond from either end, three orders of its atoms, opened and pasted - as the page then keeps it. */
function everyWay(s: Listed): { way: string; page: Model }[] {
  const next = numbers(20);
  return (["lower", "higher"] as const).flatMap((from) =>
    [1, 2, 3].flatMap((k) => (["opened", "pasted"] as const).map((how) => ({ way: `${from} first, order ${k}, ${how}`, page: onPage(read(relisted(s, from, next)), how) }))),
  );
}

/** What is said of a drawing, that no way of listing it may change. */
function said(m: Model) {
  const written = drawnWritten(m);
  const ids = m.atoms.map((a) => a.id);
  return {
    letters: letters(m),
    identity: identityOfDrawn(m).text,
    // (all it states written in its SMILES, which read again is the same structure)
    left: written.left,
    readAgain: written.left ? null : identityOfDrawn(drawnFromSmiles(written.smiles)).text,
    linkAsMarks: signatureOf(m, ids) === signatureOf(marksOnly(m), ids),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a structure read from a file is the same whichever way round its bonds are listed", () => {
  it.each([
    ["(E)-but-2-ene", "C/C=C/C", "E"],
    ["(Z)-but-2-ene", "C/C=C\\C", "Z"],
    ["fumaric acid", "OC(=O)/C=C/C(=O)O", "E"],
    ["maleic acid", "OC(=O)/C=C\\C(=O)O", "Z"],
    ["tiglic acid", "C/C=C(\\C)/C(=O)O", "E"],
    ["angelic acid", "C/C=C(/C)\\C(=O)O", "Z"],
    ["oleic acid", "CCCCCCCC/C=C\\CCCCCCCC(=O)O", "Z"],
    ["sorbic acid", "C/C=C/C=C/C(=O)O", "E E"],
    ["cinnamic acid", "OC(=O)/C=C/c1ccccc1", "E"],
    ["(E)-stilbene", "c1ccccc1/C=C/c1ccccc1", "E"],
    ["(Z)-stilbene", "c1ccccc1/C=C\\c1ccccc1", "Z"],
    ["tamoxifen", "CC/C(=C(\\c1ccccc1)/c1ccc(OCCN(C)C)cc1)/c1ccccc1", "Z"],
    ["(E)-acetophenone oxime", "C/C(=N\\O)/c1ccccc1", "E"],
    ["(Z)-acetophenone oxime", "C/C(=N/O)/c1ccccc1", "Z"],
    ["(E)-acetophenone hydrazone", "C/C(=N\\N)/c1ccccc1", "E"],
    ["(Z)-acetophenone hydrazone", "C/C(=N/N)/c1ccccc1", "Z"],
  ])("%s", (_name, smiles, letter) => {
    const s = listed(smiles);
    const identity = identityOfDrawn(read(s)).text;
    for (const { way, page } of everyWay(s)) {
      expect(page.bonds.some((b) => b.config != null), way).toBe(true);
      expect(said(page), way).toEqual({ letters: letter, identity, left: false, readAgain: identity, linkAsMarks: true });
    }
  });

  // (3,5-dimethylhepta-2,5-dien-4-ol, one double bond E and one Z: its C4 has four different groups by them alone. By hand, for the first:
  //  the OH, then the (Z)- before the (E)-alkenyl by rule 3, then H; from its SMILES, seen from the (E)-alkenyl H, OH, (Z)-alkenyl turn
  //  anticlockwise, so with the H away OH, (Z), (E) do: S)
  it.each([
    ["C/C=C(C)/[C@H](O)/C(C)=C\\C", "E S Z"],
    ["C/C=C(C)/[C@@H](O)/C(C)=C\\C", "E R Z"],
  ])("a centre whose groups differ by E and Z alone keeps its R or S: %s", (smiles, all) => {
    const s = listed(smiles);
    const identity = identityOfDrawn(read(s)).text;
    for (const { way, page } of everyWay(s)) expect(said(page), way).toEqual({ letters: all, identity, left: false, readAgain: identity, linkAsMarks: true });
  });

  it.each([
    ["(S)-alanine", "C[C@H](N)C(=O)O", "S"],
    ["(2S,3R)-threonine", "C[C@H]([C@@H](C(=O)O)N)O", "R S"],
    ["beta-D-glucopyranose", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O", "R R R S S"],
    ["(S)-methyl phenyl sulfoxide", "C[S@](=O)c1ccccc1", "S"],
  ])("centres: %s", (_name, smiles, all) => {
    const s = listed(smiles);
    const identity = identityOfDrawn(read(s)).text;
    for (const { way, page } of everyWay(s)) expect(said(page), way).toEqual({ letters: all, identity, left: false, readAgain: identity, linkAsMarks: true });
  });

  /** Two forms of one compound, `one` and `other`, told apart, and each the same in every way of listing it. */
  function toldApart(one: Listed, other: Listed) {
    const of = (m: Model) => ({ letters: letters(m), identity: identityOfDrawn(m).text });
    const [first, second] = [of(read(one)), of(read(other))];
    expect(first.identity).not.toBe(second.identity);
    for (const { way, page } of everyWay(one)) expect(of(page), way).toEqual(first);
    for (const { way, page } of everyWay(other)) expect(of(page), way).toEqual(second);
  }

  it.each([
    ["an allene", "CC=[C@]=C(C)CC", "CC=[C@@]=C(C)CC"],
    ["a butatriene", "CC/C(C)=C=C=C/C", "CC/C(C)=C=C=C\\C"],
  ])("%s, in either form", (_name, one, other) => toldApart(listed(one), listed(other)));

  it("a square-planar metal: cisplatin and transplatin, drawn on an X", () => {
    const onX = (els: readonly string[]): Listed => ({
      atoms: [{ el: "Pt", x: 0, y: 0 }, ...els.map((el, k) => ({ el, x: 1.5 * Math.cos(Math.PI * (0.25 + k / 2)), y: 1.5 * Math.sin(Math.PI * (0.25 + k / 2)), ...(el === "N" ? { charge: 1 } : {}) }))].map((a) =>
        a.el === "Pt" ? { ...a, charge: -2 } : a,
      ),
      bonds: els.map((_, k) => ({ a: 0, b: k + 1, order: 1, mark: 0 })),
    });
    toldApart(onX(["Cl", "Cl", "N", "N"]), onX(["Cl", "N", "Cl", "N"]));
  });

  it("an atropisomer's axis, either hand", () => {
    // (6,6'-dichloro-2,2'-dimethylbiphenyl flat, one ring's bond at the axis a wedge or hashes)
    const at: [string, number, number][] = [
      ...([["C", 0, 0], ["C", -0.5, 0.866], ["C", -1.5, 0.866], ["C", -2, 0], ["C", -1.5, -0.866], ["C", -0.5, -0.866]] as [string, number, number][]),
      ...([["C", 1, 0], ["C", 1.5, 0.866], ["C", 2.5, 0.866], ["C", 3, 0], ["C", 2.5, -0.866], ["C", 1.5, -0.866]] as [string, number, number][]),
      ...([["C", 0, 1.732], ["Cl", 0, -1.732], ["C", 1, 1.732], ["Cl", 1, -1.732]] as [string, number, number][]),
    ];
    const ring = (o: number) => [1, 2, 3, 4, 5].map((k) => [o + k, o + ((k + 1) % 6), k % 2 ? 2 : 1]);
    const biaryl = (mark: number): Listed => ({
      atoms: at.map(([el, x, y]) => ({ el, x, y })),
      bonds: [
        { a: 0, b: 1, order: 1, mark },
        ...[...ring(0), [6, 7, 1], ...ring(6), [0, 6, 1], [1, 12, 1], [5, 13, 1], [7, 14, 1], [11, 15, 1]].map(([a, b, order]) => ({ a, b, order, mark: 0 })),
      ],
    });
    const hands = [1, 6].map((mark) => letters(read(biaryl(mark))));
    expect(new Set(hands)).toEqual(new Set(["Ra", "Sa"]));
    [1, 6].forEach((mark, k) => {
      const identity = identityOfDrawn(read(biaryl(mark))).text;
      for (const { way, page } of everyWay(biaryl(mark))) expect({ letters: letters(page), identity: identityOfDrawn(page).text }, way).toEqual({ letters: hands[k], identity });
    });
  });
});

describe("a double bond's two groups are each read at the end it is bonded to", () => {
  /** (E)-tiglic acid drawn by hand: C2 (id 2) with its CH3 (1) and its COOH (5), C3 (3) with its CH3 (4); its C=C, bond 12, from `a` to `b`. */
  const tiglic = (a: number, b: number, config?: KeptBond): Model => {
    const at = (id: number, el: string, x: number, y: number) => ({ id, el, x: x * L, y: y * L, r: 0.9 });
    const [c, s] = [0.5, Math.sqrt(3) / 2];
    return {
      atoms: [at(1, "C", -c, -s), at(2, "C", 0, 0), at(3, "C", 1, 0), at(4, "C", 1 + c, -s), at(5, "C", -c, s), at(6, "O", -1 - c, s), at(7, "O", 0, 2 * s)],
      bonds: [
        { id: 11, a: 1, b: 2, order: 1 },
        { id: 12, a, b, order: 2, ...(config ? { config } : {}) },
        { id: 13, a: 3, b: 4, order: 1 },
        { id: 14, a: 2, b: 5, order: 1 },
        { id: 15, a: 5, b: 6, order: 2 },
        { id: 16, a: 5, b: 7, order: 1 },
      ] as Bond[],
    };
  };
  const kept = (m: Model) => withKept(m, new Set(m.atoms.map((x) => x.id)), keptFrom(m, readingOf(m)));

  it("in a drawing saved with either of them first, its bond listed from either atom", () => {
    // (COOH and CH3 across from each other: E. A saved pair lists the group at the lower atom first, or, numbered anew since, second)
    const [across, beside] = [{ refs: [5, 4], cis: false }, { refs: [1, 4], cis: true }] as { refs: [number, number]; cis: boolean }[];
    for (const [a, b] of [[2, 3], [3, 2]])
      for (const { refs, cis } of [across, beside])
        for (const pair of [refs, [refs[1], refs[0]]] as [number, number][]) {
          const m = tiglic(a, b, { set: { refs: pair, cis } });
          expect([...keptReading(m, readingOf(m).said).said.doubles]).toEqual([["2,3", { refs, cis }]]);
          expect(letters(m)).toBe("E");
          expect(drawnWritten(m).left).toBe(false);
        }
  });

  it("and what is kept of a drawing reads as the drawing does, numbered anew in any order", () => {
    const next = numbers(7);
    for (const [a, b] of [[2, 3], [3, 2]])
      for (let k = 0; k < 12; k++) {
        const m = kept(tiglic(a, b));
        const pasted = appendModel(emptyWorkspaceDocument(), { atoms: shuffled(m.atoms, next), bonds: shuffled(m.bonds, next) }).model;
        expect(pasted.bonds.filter((x) => x.config != null)).toHaveLength(1);
        const ids = pasted.atoms.map((x) => x.id);
        expect(signatureOf(pasted, ids)).toBe(signatureOf(marksOnly(pasted), ids));
        expect(letters(pasted)).toBe("E");
        expect(drawnWritten(pasted).left).toBe(false);
      }
  });
});
