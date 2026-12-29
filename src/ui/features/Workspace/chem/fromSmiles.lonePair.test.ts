import { describe, expect, it, vi } from "vitest";
import { readSmiles } from "../../../../lib/chem/smiles";
import { MENO } from "../../../../lib/chem/style";
import { readStereo } from "../../../../lib/layout/drawn";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { drawingOf } from "./drawing";
import { nextFree } from "./pieces";
import { identity } from "../../../../lib/chem/identity";
import { identityInputOf, identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { smilesInput } from "../../../../lib/layout/smilesInput";

/**
 * An N-aryl oxaziridine's N, pasted as a SMILES, through `structureFromSmiles` itself - what a paste and Quick Add call - read by Meno's
 * own reader and laid out by its engine, no plugin at hand. Meno keeps a configuration at an N bonded to an aromatic ring
 * (perception/stereo/lonePairs), so the N's configuration is drawn as the text writes it.
 *
 * Atoms of C[C@@]1(c2ccccc2)[N@](c2ccccc2)O1, in the order written: C0 (methyl), C1 (ring C), c2-c7 (C-phenyl), N8, c9-c14 (N-phenyl),
 * O15. The N is written after C1, then its branch c9, then O15: no ring-closure digit at the N.
 */
const ARYL = (n: "@" | "@@") => `C[C@@]1(c2ccccc2)[N${n}](c2ccccc2)O1`;
const N = 8;
const [C1, C9, O15] = [1, 9, 15];

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/**
 * By hand, from the drawing alone: the sign of det(b - a, c - a, d - a) for the N's four places in the order SMILES takes them -
 * a = C1 (written before it), b = its lone pair (where SMILES puts an implicit H: next after the atom before it), c = c9, d = O15.
 * Each place is its atom's x and y as drawn, and a depth: +1 (toward the viewer) for the far end of a wedge from the N,
 * -1 for a hashed bond's, 0 for a plain bond's. The lone pair points away from the three: minus the sum of their unit directions.
 * Positive means b, c, d run clockwise seen from a (OpenSMILES `@@`), negative anticlockwise (`@`): with a at the origin, b, c, d at
 * angles 0, 120 and 240 degrees in the plane z = 2, det = +5.2, and seen from below - from a, looking along +z - rising angles turn
 * clockwise.
 */
function handSense(drawn: Awaited<ReturnType<typeof paste>>, centre = N, order: (number | "lp")[] = [C1, "lp", C9, O15]): number {
  const id = (i: number) => drawn.atoms[i].id;
  const at = (i: number) => drawn.atoms[i];
  const depth = (k: number) => {
    const b = drawn.bonds.find((x) => (x.a === id(centre) && x.b === id(k)) || (x.b === id(centre) && x.a === id(k)));
    if (!b || !b.stereo || b.stereo === "none") return 0;
    // (its narrow end: the one it names, or else the end with more bonds, `a` on a tie - store/types `Bond.narrow`)
    const degree = (x: number) => drawn.bonds.filter((y) => y.a === x || y.b === x).length;
    const narrow = b.narrow ?? (degree(b.a) >= degree(b.b) ? b.a : b.b);
    expect(narrow, "a wedge or hashed bond at the centre is narrow at it").toBe(id(centre));
    return b.stereo === "up" ? 1 : b.stereo === "down" ? -1 : 0;
  };
  // (x, y and the depth as a right-handed frame: the model's y as a MOL block's, which the drawing is read from unturned - the frame
  //  checked on the ring carbon, whose configuration the plugin gives and whose drawing the given-configuration tests pin by hand)
  const place = (k: number): [number, number, number] => [at(k).x, at(k).y, depth(k)];
  const c: [number, number, number] = [at(centre).x, at(centre).y, 0];
  const sub = (p: number[], q: number[]) => p.map((v, i) => v - q[i]);
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
  const atomsOf = order.filter((k): k is number => k !== "lp");
  const ways = atomsOf.map((k) => unit(sub(place(k), c)));
  const lp = sub(c, ways.reduce((s, w) => s.map((v, i) => v + w[i]), [0, 0, 0]));
  const [a, b1, c1, d1] = order.map((k) => (k === "lp" ? lp : place(k)));
  const [u, v, w] = [sub(b1, a), sub(c1, a), sub(d1, a)];
  return Math.sign(u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]));
}

/** A drawing on a page of its own, cleaned up. */
async function cleanedUp(model: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: nextFree(model) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, null);
  return store.getState().model;
}

async function paste(smi: string) {
  const { structureFromSmiles } = await import("./fromSmiles");
  return structureFromSmiles(smi, MENO);
}

describe("an N-aryl oxaziridine's N, pasted as a SMILES", () => {
  it("is read with its configuration by Meno's reader, each mark its own", () => {
    const [at, other] = [readSmiles(ARYL("@")).atoms[N].tetra, readSmiles(ARYL("@@")).atoms[N].tetra];
    expect(at?.neighbours).toEqual([C1, C9, O15]);
    expect(other?.neighbours).toEqual([C1, C9, O15]);
    expect(at!.volume).toBe(-other!.volume);
  });

  it("is drawn with a wedge or hashed bond at the N stating what the SMILES says, the twins opposite, and read back so", async () => {
    const senses: number[] = [];
    const read: number[] = [];
    for (const n of ["@", "@@"] as const) {
      const drawn = await paste(ARYL(n));
      const d = drawingOf(drawn);
      // (a bond at the N drawn wedged or hashed)
      expect(drawn.bonds.some((b) => (b.a === drawn.atoms[N].id || b.b === drawn.atoms[N].id) && (b.stereo === "up" || b.stereo === "down")), n).toBe(true);
      const sense = handSense(drawn);
      // (the ring carbon, [C@@], its neighbours in the order SMILES takes them: C0, O15 by the ring-closure digit written at it, c2, N8 - clockwise seen from C0)
      expect(handSense(drawn, C1, [0, O15, 2, N]), `C1 ${n}`).toBe(1);
      // (by hand: [N@] is anticlockwise seen from C1, so negative; [N@@] positive)
      expect(sense, n).toBe(n === "@" ? -1 : 1);
      senses.push(sense);
      // (Meno's reading back of the drawing holds a configuration at the N, the ring carbon's too)
      const back = readStereo(d.atoms, d.bonds).tetra;
      expect(back.has(N), n).toBe(true);
      expect(back.has(C1), n).toBe(true);
      read.push(back.get(N)!.volume * (back.get(N)!.neighbours.join() === readSmiles(ARYL(n)).atoms[N].tetra!.neighbours.join() ? 1 : NaN));
    }
    expect(senses[0]).toBe(-senses[1]);
    // (read back as the reader read the text: the same neighbours, the same sign)
    expect(read).toEqual([readSmiles(ARYL("@")).atoms[N].tetra!.volume, readSmiles(ARYL("@@")).atoms[N].tetra!.volume]);
  });

  it("does not say the N is left open: Meno's own reading gives it", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const drawn = await structureFromSmiles(ARYL("@"), MENO);
    // (nothing left open: the ring carbon and the N each given)
    expect(drawn.stereoOpen).toBeUndefined();
  });

  it("refuses an N-acyl oxaziridine's N written with @, saying where: it keeps no configuration", async () => {
    // (CC(=O)[N@]1OC1(C)C: C0 C1 O2 N3 O4 C5 C6 C7 - an amide's N, flat: no configuration, and a mark no drawing can state)
    await expect(paste("CC(=O)[N@]1OC1(C)C")).rejects.toMatchObject({ name: "SmilesNotRead", at: 6, length: 4 });
    await expect(paste("CC(=O)[N@]1OC1(C)C")).rejects.toThrow(/its 4th atom, \[N@\], has a mark/);
  });

  /**
   * The four stereoisomers - the ring carbon and the N each of either hand - and the N-methyl ones, through the paste. Each must draw BOTH
   * centres, each by a mark of its own narrow at it (handSense reads 0 where every bond at a centre is plain), stating the hand written, and
   * read back as the molecule written: the same identity as a second writing of it, in another atom order, whose marks are worked out by
   * hand below. The four identities differ.
   *
   * By hand, for the second writings: `c1ccccc1[C@]1(C)[N@](...)O1` puts the ring carbon's neighbours in the order C-phenyl, O (the ring-closure
   * digit), methyl, N; the first writing's order is methyl, O, C-phenyl, N - one swap (methyl with C-phenyl) - so `[C@@]` there is `[C@]` here.
   * The N's neighbours keep their order (ring carbon, lone pair, its group, O), so its mark is unchanged.
   */
  const ISOMERS: { c: "@" | "@@"; n: "@" | "@@" }[] = [
    { c: "@@", n: "@" },
    { c: "@@", n: "@@" },
    { c: "@", n: "@" },
    { c: "@", n: "@@" },
  ];
  const other = (m: "@" | "@@") => (m === "@" ? "@@" : "@");
  // (N-aryl: C0 C1 c2-c7 N8 c9-c14 O15; N-methyl: C0 C1 c2-c7 N8 C9 O10)
  const CASES = [
    { name: "N-phenyl", write: (c: string, n: string) => `C[C${c}]1(c2ccccc2)[N${n}](c2ccccc2)O1`, second: (c: string, n: string) => `c1ccccc1[C${c}]1(C)[N${n}](c2ccccc2)O1`, o: 15, nOf: 9 },
    { name: "N-methyl", write: (c: string, n: string) => `C[C${c}]1(c2ccccc2)[N${n}](C)O1`, second: (c: string, n: string) => `c1ccccc1[C${c}]1(C)[N${n}](C)O1`, o: 10, nOf: 9 },
  ];

  for (const k of CASES)
    it(`draws both centres of each ${k.name} stereoisomer`, async () => {
      const ids: string[] = [];
      for (const { c, n } of ISOMERS) {
        const smi = k.write(c, n);
        const drawn = await paste(smi);
        // (by hand: [C@@] is clockwise seen from the methyl, so +1, [C@] -1; [N@] anticlockwise seen from the ring carbon, so -1, [N@@] +1)
        expect(handSense(drawn, C1, [0, k.o, 2, N]), `${smi}: the ring carbon`).toBe(c === "@@" ? 1 : -1);
        expect(handSense(drawn, N, [C1, "lp", k.nOf, k.o]), `${smi}: the N`).toBe(n === "@@" ? 1 : -1);
        const id = identity(identityInputOf(drawn).input).text;
        expect(id, `${smi}: read back as its second writing`).toBe(identity(identityInputOf(drawnFromSmiles(k.second(other(c), n))).input).text);
        ids.push(id);
      }
      expect(new Set(ids).size).toBe(4);
    });
});

describe("a sulfur, a phosphorus or a selenium centre as a SMILES, no plugin at hand", () => {
  /**
   * Each SMILES, `#` the centre's mark, and its atoms round that centre in the order OpenSMILES takes them (the atom written before it, its
   * lone pair, then the rest as written, a ring-closure digit's atom where the digit stands), counted by hand. `@` is anticlockwise seen
   * from the first, -1 by `handSense`; `@@` clockwise, +1. A centre with four groups and no lone pair (a sulfoximine's S) has two marks.
   */
  const LP = "lp" as const;
  const CENTRES: { name: string; smiles: string; at: number; round: (number | "lp")[]; marks?: number }[] = [
    { name: "ethyl phenyl sulfoxide", smiles: "CC[S#](=O)c1ccccc1", at: 2, round: [1, LP, 3, 4] },
    { name: "isopropyl phenyl sulfoxide", smiles: "CC(C)[S#](=O)c1ccccc1", at: 3, round: [1, LP, 4, 5] },
    { name: "tert-butyl phenyl sulfoxide", smiles: "CC(C)(C)[S#](=O)c1ccccc1", at: 4, round: [1, LP, 5, 6] },
    { name: "phenyl p-tolyl sulfoxide", smiles: "Cc1ccc(cc1)[S#](=O)c1ccccc1", at: 7, round: [4, LP, 8, 9] },
    { name: "omeprazole", smiles: "COc1ccc2[nH]c(nc2c1)[S#](=O)Cc1ncc(C)c(OC)c1C", at: 11, round: [7, LP, 12, 13] },
    { name: "modafinil", smiles: "NC(=O)C[S#](=O)C(c1ccccc1)c1ccccc1", at: 4, round: [3, LP, 5, 6] },
    { name: "an N-tert-butanesulfinyl imine, E", smiles: "CC(C)(C)[S#](=O)/N=C/c1ccccc1", at: 4, round: [1, LP, 5, 6] },
    { name: "an N-tert-butanesulfinyl imine, Z", smiles: "CC(C)(C)[S#](=O)/N=C\\c1ccccc1", at: 4, round: [1, LP, 5, 6] },
    { name: "an N-tert-butanesulfinyl ketimine, E", smiles: "CC(C)(C)[S#](=O)/N=C(C)/c1ccccc1", at: 4, round: [1, LP, 5, 6] },
    { name: "tert-butanesulfinamide", smiles: "CC(C)(C)[S#](N)=O", at: 4, round: [1, LP, 5, 6] },
    { name: "an N-benzyl tert-butanesulfinamide", smiles: "CC(C)(C)[S#](=O)NCc1ccccc1", at: 4, round: [1, LP, 5, 6] },
    { name: "an N-(1-phenylethyl) tert-butanesulfinamide", smiles: "CC(C)(C)[S#](=O)N[C@@H](C)c1ccccc1", at: 4, round: [1, LP, 5, 6] },
    { name: "methyl p-toluenesulfinate", smiles: "CO[S#](=O)c1ccc(C)cc1", at: 2, round: [1, LP, 3, 4] },
    { name: "isopropyl benzenesulfinate", smiles: "CC(C)O[S#](=O)c1ccccc1", at: 4, round: [3, LP, 5, 6] },
    { name: "allicin's thiosulfinate", smiles: "C=CCS[S#](=O)CC=C", at: 4, round: [3, LP, 5, 6] },
    { name: "a sulfilimine", smiles: "CC[S#](=Nc1ccccc1)c1ccccc1", at: 2, round: [1, LP, 3, 10] },
    { name: "an N-tosyl sulfilimine", smiles: "CC(C)[S#](=NS(=O)(=O)c1ccc(C)cc1)c1ccccc1", at: 3, round: [1, LP, 4, 15] },
    { name: "a sulfoximine with its NH", smiles: "C[S#](=N)(=O)c1ccccc1", at: 1, round: [0, 2, 3, 4], marks: 2 },
    { name: "an N-methyl S-isopropyl sulfoximine", smiles: "CC(C)[S#](=O)(=NC)c1ccccc1", at: 3, round: [1, 4, 5, 7], marks: 2 },
    { name: "2-methylthiolane 1-oxide", smiles: "O=[S#]1CCC[C@H]1C", at: 1, round: [0, LP, 5, 2] },
    { name: "2-methylthiolane 1-oxide, its carbon left open", smiles: "O=[S#]1CCCC1C", at: 1, round: [0, LP, 5, 2] },
    { name: "4-methylthiane 1-oxide", smiles: "O=[S#]1CC[C@H](C)CC1", at: 1, round: [0, LP, 7, 2] },
    { name: "an S+-O- sulfoxide", smiles: "CC(C)[S#+]([O-])c1ccccc1", at: 3, round: [1, LP, 4, 5] },
    { name: "a sulfonium", smiles: "CC(C)[S#+](CC)c1ccccc1", at: 3, round: [1, LP, 4, 6] },
    { name: "a phosphine", smiles: "CC(C)[P#](CC)c1ccccc1", at: 3, round: [1, LP, 4, 6] },
    { name: "isopropyl phenyl selenoxide", smiles: "CC(C)[Se#](=O)c1ccccc1", at: 3, round: [1, LP, 4, 5] },
  ];

  it.each(CENTRES)("$name is drawn with its configuration on a single bond, each hand its own, the same typed, pasted, in a conversation and cleaned up", async ({ smiles, at, round, marks: many = 1 }) => {
    const { smilesDrawing, ownSmilesPlaced } = await import("./fromSmiles");
    const { withoutStereoOpen } = await import("./openSaid");
    const said: string[] = [];
    for (const [mark, sense] of [["@", -1], ["@@", 1]] as const) {
      const text = smiles.replace("#", mark);
      const pasted = withoutStereoOpen(await paste(text));
      const marks = pasted.bonds.filter((b) => (b.stereo === "up" || b.stereo === "down") && b.narrow === pasted.atoms[at].id);
      expect(marks, text).toHaveLength(many);
      for (const b of marks) expect(b.order, `${text}: no double bond wedged`).toBe(1);
      expect(handSense(pasted, at, round), text).toBe(sense);
      const read = identityOfDrawn(labelsDrawnOut(pasted)).text;
      expect(read, text).toBe(identity(smilesInput(text)).text);
      said.push(read);
      // (the drawing itself: its atoms' places and its marks)
      const drawing = (m: Pick<Model, "atoms" | "bonds">) => ({ atoms: m.atoms.map((a) => [a.el, a.x.toFixed(6), a.y.toFixed(6)]), marks: m.bonds.map((b) => [b.order, b.stereo ?? "none"]) });
      expect(drawing(withoutStereoOpen(await smilesDrawing(text, MENO))), `${text}, typed`).toEqual(drawing(pasted));
      expect(drawing(await ownSmilesPlaced(text, MENO)), `${text}, in a conversation`).toEqual(drawing(pasted));
      const cleaned = await cleanedUp(pasted);
      expect(identityOfDrawn(labelsDrawnOut(cleaned)).text, `${text}, cleaned up`).toBe(read);
      const again = cleaned.bonds.filter((b) => (b.stereo === "up" || b.stereo === "down") && b.narrow === pasted.atoms[at].id);
      expect(again.map((b) => [b.id, b.stereo]), `${text}, cleaned up`).toEqual(marks.map((b) => [b.id, b.stereo]));
    }
    expect(said[0]).not.toBe(said[1]);
  });

  it("keeps a sulfinyl imine's E and Z beside its S: four isomers, the S and the phenyl drawn on the sides of N=C the text gives", async () => {
    const { withoutStereoOpen } = await import("./openSaid");
    const ids = new Set<string>();
    for (const mark of ["@", "@@"])
      for (const [slash, together] of [["/", false], ["\\", true]] as const) {
        // (C0 C1 C2 C3 S4 O5 N6 C7 c8: S/N=C/c trans, E; S/N=C\c cis, Z)
        const text = `CC(C)(C)[S${mark}](=O)/N=C${slash}c1ccccc1`;
        const drawn = withoutStereoOpen(await paste(text));
        const [s, n, c, ph] = [4, 6, 7, 8].map((i) => drawn.atoms[i]);
        const side = (p: { x: number; y: number }) => Math.sign((c.x - n.x) * (p.y - n.y) - (c.y - n.y) * (p.x - n.x));
        expect(side(s) * side(ph), text).toBe(together ? 1 : -1);
        ids.add(identityOfDrawn(labelsDrawnOut(drawn)).text);
      }
    expect(ids.size).toBe(4);
  });

  it("says an imine's E or Z is left open where the text gives only the S, and still draws the S", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const drawn = await structureFromSmiles("CC(C)(C)[S@](=O)N=Cc1ccccc1", MENO);
    expect(drawn.stereoOpen).toMatchObject({ centres: 0, bonds: 1 });
    expect(handSense(drawn, 4, [1, LP, 5, 6])).toBe(-1);
  });

  it("adds no mark at any other atom: tert-butyl phenyl sulfoxide has the one, with no centre but its S", async () => {
    const drawn = await paste("CC(C)(C)[S@@](=O)c1ccccc1");
    expect(drawn.bonds.filter((b) => b.stereo && b.stereo !== "none")).toHaveLength(1);
  });
});
