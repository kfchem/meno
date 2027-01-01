/**
 * A reference names a thing (docs/REFERENCES.md): every kind through its text form and back, malformed text
 * refused with a plain reason, and every kind of edit's rule on small drawings whose answers are worked out by
 * hand - a move, a turn over, a delete, a structure's naming atom deleted, two structures bonded, an atom dropped
 * onto another, a copy - and a ring's face under a mirror.
 */
import { describe, expect, it } from "vitest";
import { endsSettled, facesViewer, readRef, refAtoms, referencesSettled, refsCopied, refText, ringStands, sameRef, type Ref, type RefPage } from "./reference";
import { SEEN_KINDS } from "../../ui/features/Workspace/conversation/scope";

const SHA = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

/** The text a reference reads from, refused text failing the test with its reason. */
function read(text: string): Ref {
  const r = readRef(text);
  if ("problem" in r) throw new Error(r.problem);
  return r.ref;
}

/** Why a text names no reference. */
function refused(text: string): string {
  const r = readRef(text);
  if ("ref" in r) throw new Error(`${text} was read as ${refText(r.ref)}`);
  return r.problem;
}

describe("a reference's text", () => {
  const every: [Ref, string][] = [
    [{ atom: 12 }, "atom:12"],
    [{ atom: 12, h: true }, "atom:12/h"],
    [{ bond: 31 }, "bond:31"],
    [{ gap: [12, 40] }, "gap:12-40"],
    [{ gap: [40, 12] }, "gap:40-12"],
    [{ ring: [3, 4, 5, 6, 7, 8] }, "ring:3-4-5-6-7-8"],
    [{ face: [3, 8, 7, 6, 5, 4] }, "face:3-8-7-6-5-4"],
    [{ face: [3, 4, 5, 6, 7, 8] }, "face:3-4-5-6-7-8"],
    [{ group: [12, 13, 14] }, "group:12-13-14"],
    [{ group: [12] }, "group:12"],
    [{ structure: 12 }, "structure:12"],
    [{ thing: "molecule", id: 3 }, "molecule:3"],
    [{ thing: "step", id: 12 }, "step:12"],
    [{ thing: "pdf", id: 2 }, "pdf:2"],
    [{ pdf: SHA, page: 3, box: [72, 310, 240, 420] }, `pdf:${SHA}/4/72,310,240,420`],
    [{ pdf: SHA, page: 0, box: [0, 0.5, 595.28, 841.89] }, `pdf:${SHA}/1/0,0.5,595.28,841.89`],
  ];

  it.each(every)("writes %o as its text and reads it back", (ref, text) => {
    expect(refText(ref)).toBe(text);
    expect(read(text)).toEqual(ref);
    expect(refText(read(text))).toBe(text);
  });

  it("is plain data: kept through JSON as a snapshot and a saved file keep it", () => {
    for (const [ref, text] of every) expect(refText(JSON.parse(JSON.stringify(ref)) as Ref)).toBe(text);
  });

  it("reads every name the conversation's tools give a thing: a structure by its atom, every other kind as a thing", () => {
    for (const kind of SEEN_KINDS) {
      expect(read(`${kind}:7`)).toEqual(kind === "structure" ? { structure: 7 } : { thing: kind, id: 7 });
      expect(refText(read(`${kind}:7`))).toBe(`${kind}:7`);
    }
  });

  it("tells a ring from either of its faces, and one face from the other, though their ids run the same way", () => {
    const [ring, up, down] = [read("ring:3-4-5-6-7-8"), read("face:3-4-5-6-7-8"), read("face:3-8-7-6-5-4")];
    expect(sameRef(ring, up)).toBe(false);
    expect(sameRef(up, down)).toBe(false);
    expect(sameRef(ring, { ring: [3, 4, 5, 6, 7, 8] })).toBe(true);
  });

  it("names one gap whichever atom comes first", () => {
    expect(sameRef({ gap: [12, 40] }, { gap: [40, 12] })).toBe(true);
    expect(sameRef({ gap: [12, 40] }, { gap: [12, 41] })).toBe(false);
  });

  it("refuses malformed text with a plain reason and, where there is one, the form to write", () => {
    expect(refused("")).toContain("nothing to read");
    expect(refused("atom 12")).toContain("has a space in it");
    expect(refused("12")).toContain("names no kind");
    expect(refused(":12")).toContain("begins with its kind");
    expect(refused("Atom:12")).toContain("is not a kind");
    expect(refused("atom:0")).toContain('"0" is not an id');
    expect(refused("atom:012")).toContain("is not an id");
    expect(refused("atom:-3")).toContain("is not an id");
    expect(refused("atom:1.5")).toContain("is not an id");
    expect(refused("atom:99999999999999999999")).toContain("is not an id");
    expect(refused("bond:")).toContain("is not an id");
    expect(refused("atom:12/H")).toContain("atom:12/h");
    expect(refused("atom:12/h/h")).toContain("atom:12/h");
    expect(refused("atom:x/h")).toContain("is not an id");
    expect(refused("gap:12")).toContain("its two atoms");
    expect(refused("gap:12-13-14")).toContain("its two atoms");
    expect(refused("gap:12-12")).toContain("two different atoms");
    expect(refused("ring:3-4")).toContain("three atoms or more");
    expect(refused("ring:3-4-4")).toContain("named twice");
    expect(refused("ring:4-3-5-6-7-8")).toBe("a ring's atoms are written in ascending order: ring:3-4-5-6-7-8");
    expect(refused("face:4-3-8-7-6-5")).toBe("a face is written from its lowest id: face:3-8-7-6-5-4");
    expect(refused("group:14-12-13")).toBe("a group's atoms are written in ascending order: group:12-13-14");
    expect(refused("group:3--4")).toContain('"" is not an id');
    expect(refused("molecule:3-4")).toContain("is not an id");
    expect(refused(`pdf:${SHA}/4`)).toContain("pdf:<SHA-256>/<page>/<left>,<top>,<right>,<bottom>");
    expect(refused(`pdf:${SHA.toUpperCase()}/4/72,310,240,420`)).toContain("SHA-256");
    expect(refused(`pdf:${SHA.slice(1)}/4/72,310,240,420`)).toContain("SHA-256");
    expect(refused(`pdf:${SHA}/0/72,310,240,420`)).toContain("counted from 1");
    expect(refused(`pdf:${SHA}/4/72,310,240`)).toContain("left, top, right and bottom");
    expect(refused(`pdf:${SHA}/4/72,310.50,240,420`)).toContain('"310.50" is not a number as Meno writes one');
    expect(refused(`pdf:${SHA}/4/72,310,1e3,420`)).toContain("is not a number");
    expect(refused(`pdf:${SHA}/4/240,310,72,420`)).toContain("top left");
  });
});

// --- small drawings --------------------------------------------------------------------------------------------

type A = { id: number; el: string; x: number; y: number };
type B = { id: number; a: number; b: number; endpoints?: number[] };

/** A page of these atoms and bonds, its structures given by hand: each a list of atom ids. */
const pageOf = (atoms: A[], bonds: B[], structures: number[][]): RefPage => ({ atoms, bonds, structures });
const C = (id: number, x = 0, y = 0): A => ({ id, el: "C", x, y });
const H = (id: number, x = 0, y = 0): A => ({ id, el: "H", x, y });
const O = (id: number, x = 0, y = 0): A => ({ id, el: "O", x, y });

/** Cyclohexane, atoms 1 to 6 anticlockwise round it (y up), bonds 11 to 16 - 11 from 1 to 2 and so on, 16 closing it from 6 to 1. */
function cyclohexane() {
  const atoms = [1, 2, 3, 4, 5, 6].map((id) => C(id, Math.cos(((id - 1) * Math.PI) / 3), Math.sin(((id - 1) * Math.PI) / 3)));
  const bonds = [1, 2, 3, 4, 5, 6].map((k) => ({ id: 10 + k, a: k, b: (k % 6) + 1 }));
  return { atoms, bonds, page: pageOf(atoms, bonds, [[1, 2, 3, 4, 5, 6]]) };
}

/** A chain of carbons and anything bonded on: atoms in order, each bonded to the one before it, bonds numbered from 101. */
function chain(atoms: A[]): { atoms: A[]; bonds: B[] } {
  return { atoms, bonds: atoms.slice(1).map((a, i) => ({ id: 101 + i, a: atoms[i].id, b: a.id })) };
}

/** `page` without the atoms `gone` and every bond to them, its structures given anew. */
function without(page: RefPage, gone: number[], structures: number[][]): RefPage {
  const out = new Set(gone);
  return pageOf(
    page.atoms.filter((a) => !out.has(a.id)) as A[],
    page.bonds.filter((b) => !out.has(b.a) && !out.has(b.b)) as B[],
    structures,
  );
}

describe("a ring, and each of its faces, on the page", () => {
  it("is a ring while its atoms are joined round, and not when its closing bond is broken or a bond is put across it", () => {
    const { atoms, bonds, page } = cyclohexane();
    expect(ringStands([1, 2, 3, 4, 5, 6], page)).toBe(true);
    expect(ringStands([1, 2, 3, 4, 5, 6], pageOf(atoms, bonds.slice(0, 5), [[1, 2, 3, 4, 5, 6]]))).toBe(false);
    expect(ringStands([1, 2, 3, 4, 5, 6], pageOf(atoms, [...bonds, { id: 17, a: 1, b: 4 }], [[1, 2, 3, 4, 5, 6]]))).toBe(false);
    expect(ringStands([1, 2, 3, 4], pageOf(atoms, [...bonds, { id: 17, a: 1, b: 4 }], [[1, 2, 3, 4, 5, 6]]))).toBe(true);
    expect(ringStands([1, 2, 3, 4, 5], page)).toBe(false);
    // (a bond to the ring's pi system, to several atoms at once, closes no ring)
    const star = { id: 20, el: "*", x: 0, y: 0 };
    expect(ringStands([1, 2, 20], pageOf([...atoms, star], [...bonds, { id: 21, a: 1, b: 20, endpoints: [1, 2] }, { id: 22, a: 2, b: 20, endpoints: [1, 2] }], []))).toBe(false);
  });

  it("finds each of a cube's six faces a ring, though a smallest set of the whole cage holds five", () => {
    // (cubane: 1-2-3-4 the top face, 5-6-7-8 the bottom, k over k + 4)
    const atoms = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => C(id));
    const round = (r: number[]) => r.map((a, i) => [a, r[(i + 1) % 4]]);
    const pairs = [...round([1, 2, 3, 4]), ...round([5, 6, 7, 8]), [1, 5], [2, 6], [3, 7], [4, 8]];
    const page = pageOf(atoms, pairs.map(([a, b], i) => ({ id: 11 + i, a, b })), [[1, 2, 3, 4, 5, 6, 7, 8]]);
    for (const face of [[1, 2, 3, 4], [5, 6, 7, 8], [1, 2, 5, 6], [2, 3, 6, 7], [3, 4, 7, 8], [1, 4, 5, 8]]) {
      expect(refAtoms({ ring: face }, page)).toEqual(face);
    }
    expect(refAtoms({ ring: [1, 2, 3, 4, 5, 6, 7, 8] }, page)).toBeNull();
  });

  it("holds a face only in the ring's own order round it", () => {
    const { page } = cyclohexane();
    expect(refAtoms({ face: [1, 2, 3, 4, 5, 6] }, page)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(refAtoms({ face: [1, 6, 5, 4, 3, 2] }, page)).toEqual([1, 6, 5, 4, 3, 2]);
    expect(refAtoms({ face: [1, 3, 2, 4, 5, 6] }, page)).toBeNull();
  });

  it("turned over, shows its other face: the data unchanged, the face once toward the viewer now away", () => {
    const { atoms, bonds, page } = cyclohexane();
    const up = { face: [1, 2, 3, 4, 5, 6] };
    const down = { face: [1, 6, 5, 4, 3, 2] };
    expect([facesViewer(up, atoms), facesViewer(down, atoms)]).toEqual([true, false]);
    const mirrored = atoms.map((a) => ({ ...a, x: -a.x }));
    const after = pageOf(mirrored, bonds, [[1, 2, 3, 4, 5, 6]]);
    const [u, d] = referencesSettled([up, down], page, after);
    expect(u).toBe(up);
    expect(d).toBe(down);
    expect([facesViewer(up, mirrored), facesViewer(down, mirrored)]).toEqual([false, true]);
    // (turned over the other way, top to bottom, the same)
    const flipped = atoms.map((a) => ({ ...a, y: -a.y }));
    expect([facesViewer(up, flipped), facesViewer(down, flipped)]).toEqual([false, true]);
  });

  it("says nothing of a face whose atoms are not there, or whose ring encloses nothing as drawn", () => {
    const { atoms } = cyclohexane();
    expect(facesViewer({ face: [1, 2, 3, 4, 5, 6] }, atoms.slice(1))).toBeNull();
    expect(facesViewer({ face: [1, 2, 3] }, [C(1, 0, 0), C(2, 1, 0), C(3, 2, 0)])).toBeNull();
  });
});

describe("references through an edit", () => {
  it("moved, turned, laid out again: the same ids, every reference the same object", () => {
    const { atoms, bonds, page } = cyclohexane();
    const refs: Ref[] = [
      { atom: 1 }, { atom: 2, h: true }, { bond: 13 }, { gap: [1, 4] }, { ring: [1, 2, 3, 4, 5, 6] }, { face: [1, 6, 5, 4, 3, 2] },
      { group: [2, 3] }, { structure: 1 }, { thing: "molecule", id: 3 }, { pdf: SHA, page: 0, box: [1, 2, 3, 4] },
    ];
    const turned = atoms.map((a) => ({ ...a, x: 5 + a.y, y: 2 - a.x }));
    const settled = referencesSettled(refs, page, pageOf(turned, bonds, [[1, 2, 3, 4, 5, 6]]));
    settled.forEach((r, i) => expect(r).toBe(refs[i]));
    // (turned, not mirrored: the face toward the viewer is the same)
    expect(facesViewer({ face: [1, 2, 3, 4, 5, 6] }, turned)).toBe(true);
  });

  it("an atom or a bond deleted: a reference to it goes; a gap goes with either atom; a group loses the atom, and goes empty; a ring goes", () => {
    const { page } = cyclohexane();
    const after = without(page, [4], [[1, 2, 3, 5, 6]]);
    const refs: Ref[] = [{ atom: 4 }, { atom: 4, h: true }, { atom: 5 }, { bond: 13 }, { bond: 11 }, { gap: [1, 4] }, { gap: [1, 3] }, { group: [3, 4, 5] }, { group: [4] }, { ring: [1, 2, 3, 4, 5, 6] }, { face: [1, 2, 3, 4, 5, 6] }];
    expect(referencesSettled(refs, page, after)).toEqual([null, null, { atom: 5 }, null, { bond: 11 }, null, { gap: [1, 3] }, { group: [3, 5] }, null, null, null]);
    // (the closing bond alone deleted: the atoms stay, the ring goes)
    const opened = pageOf(page.atoms as A[], page.bonds.filter((b) => b.id !== 16) as B[], [[1, 2, 3, 4, 5, 6]]);
    expect(referencesSettled([{ ring: [1, 2, 3, 4, 5, 6] }, { face: [1, 2, 3, 4, 5, 6] }, { atom: 6 }], page, opened)).toEqual([null, null, { atom: 6 }]);
  });

  it("a relation with an end gone goes; an H deleted by hand takes its relation with it", () => {
    // (ethanol with two H's drawn on C1: 1 C, 2 C, 3 O, 4 H and 5 H on C1)
    const { atoms, bonds } = chain([C(1), C(2), O(3)]);
    const page = pageOf([...atoms, H(4), H(5)], [...bonds, { id: 111, a: 1, b: 4 }, { id: 112, a: 1, b: 5 }], [[1, 2, 3, 4, 5]]);
    const ends: Ref[] = [{ atom: 4 }, { atom: 3, h: true }];
    expect(endsSettled(ends, page, page)).toEqual(ends);
    expect(endsSettled(ends, page, without(page, [4], [[1, 2, 3, 5]]))).toBeNull();
    expect(endsSettled([{ atom: 5 }, { atom: 3, h: true }], page, without(page, [4], [[1, 2, 3, 5]]))).toEqual([{ atom: 5 }, { atom: 3, h: true }]);
  });

  it("a structure's naming atom deleted: the name moves to the lowest id left; the structure gone, it goes", () => {
    // (ethanol, named by C1: C1 deleted, C2 names it)
    const { atoms, bonds } = chain([C(1), C(2), O(3)]);
    const page = pageOf(atoms, bonds, [[1, 2, 3]]);
    expect(referencesSettled([{ structure: 1 }, { structure: 3 }], page, without(page, [1], [[2, 3]]))).toEqual([{ structure: 2 }, { structure: 3 }]);
    expect(referencesSettled([{ structure: 1 }], page, without(page, [1, 2, 3], []))).toEqual([null]);
  });

  it("the delete cut it in two: the name goes to the piece with more atoms other than H, a tie to the piece with the lowest id", () => {
    // (pentan-1-ol drawn 1 C - 2 C - 3 C - 4 C - 5 O, named by C2: C2 deleted leaves C1 alone and C3-C4-O5; the three are named, by C3)
    const pentanol = chain([C(1), C(2), C(3), C(4), O(5)]);
    const page = pageOf(pentanol.atoms, pentanol.bonds, [[1, 2, 3, 4, 5]]);
    expect(referencesSettled([{ structure: 2 }], page, without(page, [2], [[1], [3, 4, 5]]))).toEqual([{ structure: 3 }]);
    // (named by C3: C3 deleted leaves C1-C2 and C4-O5, two heavy atoms each - the piece with C1)
    expect(referencesSettled([{ structure: 3 }], page, without(page, [3], [[1, 2], [4, 5]]))).toEqual([{ structure: 1 }]);
    // (a methyl drawn with its three H's against an ethyl: four atoms to two, but one heavy atom to two - the ethyl's)
    const drawn = pageOf(
      [C(1), H(2), H(3), H(4), C(5), C(6), C(7)],
      [{ id: 11, a: 1, b: 2 }, { id: 12, a: 1, b: 3 }, { id: 13, a: 1, b: 4 }, { id: 14, a: 1, b: 5 }, { id: 15, a: 5, b: 6 }, { id: 16, a: 6, b: 7 }],
      [[1, 2, 3, 4, 5, 6, 7]],
    );
    expect(referencesSettled([{ structure: 5 }], drawn, without(drawn, [5], [[1, 2, 3, 4], [6, 7]]))).toEqual([{ structure: 6 }]);
  });

  it("atoms added, a label changed: nothing; two structures bonded into one: both names stay, and both now name the one", () => {
    // (ethane, atoms 1 and 2, and methanol, 3 and 4; then a bond from 2 to 3, and 4 an N)
    const before = pageOf([C(1), C(2), C(3), O(4)], [{ id: 11, a: 1, b: 2 }, { id: 12, a: 3, b: 4 }], [[1, 2], [3, 4]]);
    const after = pageOf([C(1), C(2), C(3), { id: 4, el: "N", x: 0, y: 0 }, C(5)], [{ id: 11, a: 1, b: 2 }, { id: 12, a: 3, b: 4 }, { id: 13, a: 2, b: 3 }, { id: 14, a: 4, b: 5 }], [[1, 2, 3, 4, 5]]);
    const refs: Ref[] = [{ structure: 1 }, { structure: 3 }, { atom: 4, h: true }];
    const settled = referencesSettled(refs, before, after);
    settled.forEach((r, i) => expect(r).toBe(refs[i]));
    expect(refAtoms(refs[0], after)).toEqual([1, 2, 3, 4, 5]);
    expect(refAtoms(refs[1], after)).toEqual(refAtoms(refs[0], after));
  });

  it("an atom dropped onto another: what named it names that atom; a relation left pointing at itself goes, and a gap between the two", () => {
    // (a chain 1 - 2 - 3 and an atom 4 bonded to 3; 4 dropped onto 1, closing a three-ring 1 - 2 - 3)
    const before = pageOf([C(1), C(2), C(3), C(4)], [{ id: 11, a: 1, b: 2 }, { id: 12, a: 2, b: 3 }, { id: 13, a: 3, b: 4 }], [[1, 2, 3, 4]]);
    const after = pageOf([C(1), C(2), C(3)], [{ id: 11, a: 1, b: 2 }, { id: 12, a: 2, b: 3 }, { id: 13, a: 3, b: 1 }], [[1, 2, 3]]);
    const merged = new Map([[4, 1]]);
    expect(referencesSettled([{ atom: 4 }, { gap: [4, 2] }, { gap: [4, 1] }, { group: [1, 4] }, { structure: 4 }, { bond: 13 }], before, after, merged)).toEqual([
      { atom: 1 }, { gap: [1, 2] }, null, { group: [1] }, { structure: 1 }, { bond: 13 },
    ]);
    expect(endsSettled([{ atom: 4 }, { atom: 2 }], before, after, merged)).toEqual([{ atom: 1 }, { atom: 2 }]);
    expect(endsSettled([{ atom: 4 }, { atom: 1 }], before, after, merged)).toBeNull();
    // (the three-ring it closed is a ring, its face in order from the lowest)
    expect(refAtoms({ ring: [1, 2, 3] }, after)).toEqual([1, 2, 3]);
    // (with a bond from 4 to 2 as well, 2 - 3 - 4 was a ring: its face is now 1 - 2 - 3's, the same way round)
    const ringed = pageOf(before.atoms as A[], [...(before.bonds as B[]), { id: 14, a: 4, b: 2 }], [[1, 2, 3, 4]]);
    expect(referencesSettled([{ face: [2, 3, 4] }], ringed, after, merged)).toEqual([{ face: [1, 2, 3] }]);
  });

  it("copied: references whose every end is in the copy go with it on the copy's ids; any other is left behind; a PDF's region always goes", () => {
    // (cyclohexane copied, each id k to 27 - k for an atom, k + 20 for a bond: the copy's ids run the other way round the ring)
    const copied = new Map<number, number>([...[1, 2, 3, 4, 5, 6].map((k) => [k, 27 - k] as [number, number]), ...[11, 12, 13, 14, 15, 16].map((k) => [k, k + 20] as [number, number])]);
    const region: Ref = { pdf: SHA, page: 2, box: [10, 20, 30, 40] };
    expect(refsCopied([{ atom: 1, h: true }, { bond: 12 }, { gap: [1, 4] }, { structure: 1 }, region], copied)).toEqual([
      { atom: 26, h: true }, { bond: 32 }, { gap: [26, 23] }, { structure: 26 }, region,
    ]);
    expect(refsCopied([{ ring: [1, 2, 3, 4, 5, 6] }, { group: [1, 2] }], copied)).toEqual([{ ring: [21, 22, 23, 24, 25, 26] }, { group: [25, 26] }]);
    expect(refsCopied([{ atom: 1 }, { atom: 7 }], copied)).toBeNull();
    expect(refsCopied([{ group: [1, 7] }], copied)).toBeNull();
    expect(refsCopied([{ thing: "molecule", id: 1 }], copied)).toBeNull();
    // (a face goes the same way round the copy as round the original: where the copy lies as the original does, the same face is toward the viewer)
    const { atoms } = cyclohexane();
    const [face] = refsCopied([{ face: [1, 2, 3, 4, 5, 6] }], copied)! as { face: number[] }[];
    expect(face).toEqual({ face: [21, 26, 25, 24, 23, 22] });
    const pasted = atoms.map((a) => ({ ...a, id: copied.get(a.id)!, x: a.x + 10 }));
    expect(facesViewer(face, pasted)).toBe(true);
  });
});
