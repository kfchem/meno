/**
 * A molecule in 3D and an atom map are their drawing's no longer once it is another compound by what its atoms and bonds alone do not
 * say: unpaired electrons, a set valence, a pair lent, an AND or OR group, the face of a ring its metal is on. And a workspace saved
 * before Meno told those keeps every tie it had, and tells them from when it is opened.
 */
import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { hands, mirrored, pair, turned } from "../chem/testdata/planarChiral";
import { mapStanding } from "../chem/atomMap";
import { structureFromSmiles } from "../chem/fromSmiles";
import { withoutStereoOpen } from "../chem/openSaid";
import { blocksOf } from "../chem/blocks3d";
import { heldMap, levelArrow } from "../chem/testdata/reactionStep";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Model, Molecule3D } from "../store/types";
import type { SetEntry } from "../workflow/entries";
import { keptAlike } from "../workflow/entriesMade";
import { linkOf, signatureOf, signatureRead, signedAlike, signedAnew, signedAs, structureText } from "./drawnLink";
import { drawnFromSmiles } from "./smilesDrawn";
import { readWorkspace, workspaceText } from "./workspace";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];
const idsOf = (m: Model) => m.atoms.map((a) => a.id);
const madeOf = (m: Model) => ({ drawnFrom: idsOf(m), drawnAs: signatureOf(m, idsOf(m)) });
/** As a workspace saved before has it: its atoms, bonds and configurations alone. */
const savedOf = (m: Model) => ({ drawnFrom: idsOf(m), drawnAs: structureText(m, idsOf(m)) });
const atomAs = (m: Model, el: string, more: Partial<Atom>): Model => {
  const at = m.atoms.find((a) => a.el === el)!.id;
  return { ...m, atoms: m.atoms.map((a) => (a.id === at ? { ...a, ...more } : a)) };
};
const bondAs = (m: Model, more: Partial<Bond>, k = 0): Model => ({ ...m, bonds: m.bonds.map((b, i) => (i === k ? { ...b, ...more } : b)) });

const ethanol = drawnFromSmiles("CCO");
const alanine = drawnFromSmiles("C[C@H](N)C(=O)O");
const centre = (m: Model) => m.atoms.find((a) => m.bonds.some((b) => b.stereo === "up" || b.stereo === "down" ? (b.narrow ?? b.a) === a.id : false))!.id;
const grouped = (m: Model, kind: "and" | "or" | "abs", n: number): Model => ({ ...m, atoms: m.atoms.map((a) => (a.id === centre(m) ? { ...a, stereoGroup: { kind, n } } : a)) });
/** Two atoms and one line between them: `a` to `b`. */
const two = (a: string, b: string, more: Partial<Bond> = {}): Model =>
  ({ atoms: [{ id: 1, el: a, x: 0, y: 0, r: 0.9 }, { id: 2, el: b, x: 1.5, y: 0, r: 0.9 }], bonds: [{ id: 9, a: 1, b: 2, order: 1, stereo: "none", ...more }] }) as Model;

describe("a drawing made another compound without a change of its atoms, bonds or wedges", () => {
  const cases: [string, Model, Model][] = [
    ["ethanol and its radical at oxygen", ethanol, atomAs(ethanol, "O", { radical: "doublet" })],
    ["ethanol and its oxygen given three bonds", ethanol, atomAs(ethanol, "O", { valence: 3 })],
    ["ammonia bonded to platinum, and lending it its pair", two("N", "Pt"), two("N", "Pt", { dative: true })],
    ["ammonia bonded to boron, and lending it its pair", two("N", "B"), two("N", "B", { dative: true })],
    ["alanine, and alanine with its other hand", alanine, grouped(alanine, "and", 1)],
    ["alanine with its other hand, and one of the two", grouped(alanine, "and", 1), grouped(alanine, "or", 1)],
  ];
  it.each(cases)("%s: the molecule in 3D made of either is not the other's", (_name, one, other) => {
    // (what told them apart before: nothing)
    expect(structureText(one, idsOf(one))).toBe(structureText(other, idsOf(other)));
    expect(linkOf(madeOf(one), one)).toBe("live");
    expect(linkOf(madeOf(other), other)).toBe("live");
    expect(linkOf(madeOf(one), other)).toBe("changed");
    expect(linkOf(madeOf(other), one)).toBe("changed");
  });

  it("a pair lent is one compound drawn as an arrow or as a coordination line, and another lent the other way", () => {
    const arrow = two("N", "Pt", { dative: true });
    expect(linkOf(madeOf(arrow), two("N", "Pt", { coordination: true } as Partial<Bond>))).toBe("live");
    expect(linkOf(madeOf(two("N", "B", { dative: true })), two("N", "B", { coordination: true } as Partial<Bond>))).toBe("live");
    const back = (m: Model): Model => bondAs(m, { a: 2, b: 1 });
    expect(linkOf(madeOf(two("P", "Pt", { dative: true })), back(two("P", "Pt", { dative: true })))).toBe("changed");
  });

  it("made by *Generate 3D* from any of them, it is tied to the page's drawing as it lies among others", () => {
    for (const m of cases.flatMap(([, one, other]) => [one, other])) {
      const by = { atoms: ethanol.atoms.map((a) => ({ ...a, id: a.id + 500, x: a.x + 40 })), bonds: ethanol.bonds.map((b) => ({ ...b, id: b.id + 500, a: b.a + 500, b: b.b + 500 })) };
      const page: Model = { atoms: [...by.atoms, ...m.atoms], bonds: [...by.bonds, ...m.bonds] };
      const [block] = blocksOf(page, idsOf(m));
      expect(linkOf({ drawnFrom: block.atoms, drawnAs: signatureOf(block.part, block.atoms) }, page)).toBe("live");
    }
  });

  it("the number a group bears says nothing, which centres are in it together does; absolute is as drawn", () => {
    expect(linkOf(madeOf(grouped(alanine, "and", 1)), grouped(alanine, "and", 4))).toBe("live");
    expect(linkOf(madeOf(alanine), grouped(alanine, "abs", 1))).toBe("live");
    const diol = drawnFromSmiles("C[C@H](O)[C@@H](O)CC");
    const wedged = [...new Set(diol.bonds.flatMap((b) => (b.stereo === "up" || b.stereo === "down" ? [b.narrow ?? b.a] : [])))];
    expect(wedged).toHaveLength(2);
    const groups = (first: number, second: number): Model => ({ ...diol, atoms: diol.atoms.map((a) => (wedged.includes(a.id) ? { ...a, stereoGroup: { kind: "and", n: a.id === wedged[0] ? first : second } } : a)) as Model["atoms"] });
    expect(linkOf(madeOf(groups(1, 1)), groups(1, 2))).toBe("changed");
    expect(linkOf(madeOf(groups(1, 2)), groups(2, 1))).toBe("live");
  });

  it("a ferrocene whose only hand is its ring's: mirrored it is the other compound, turned it is the same", async () => {
    const one = withoutStereoOpen(await structureFromSmiles(pair("Fe"), styleOf(createWorkspaceDocument().getState().style))) as Model;
    expect(hands(one)).not.toBe(hands(mirrored(one)));
    expect(structureText(one, idsOf(one))).toBe(structureText(mirrored(one), idsOf(one)));
    expect(linkOf(madeOf(one), one)).toBe("live");
    expect(linkOf(madeOf(one), turned(one, 40))).toBe("live");
    expect(linkOf(madeOf(one), mirrored(one))).toBe("changed");
  });
});

describe("what a workspace saved before says of its drawings", () => {
  const radical = atomAs(ethanol, "O", { radical: "doublet" });

  it("is compared by what it said, and stays tied, whatever else the drawing holds", () => {
    for (const m of [ethanol, radical, grouped(alanine, "and", 1), two("N", "Pt", { dative: true })]) {
      expect(linkOf(savedOf(m), m)).toBe("live");
      expect(signedAs(savedOf(m).drawnAs, m, idsOf(m))).toBe(true);
    }
    expect(linkOf(savedOf(ethanol), { ...ethanol, bonds: ethanol.bonds.slice(1) })).toBe("changed");
  });

  it("is said whole once opened, also of a drawing with nothing more to say: a radical drawn since is a change", () => {
    const page = (m: Model, tie: ReturnType<typeof savedOf>): string => {
      const doc = createWorkspaceDocument();
      const solid = { id: 90, atoms: m.atoms.map((a, k) => ({ el: a.el, x: k, y: 0, z: 0 })), bonds: [], at: { x: 9, y: 0 }, ...tie } as Molecule3D;
      doc.reset({ ...doc.getState(), model: m, molecules3d: [solid], nextId: 100 });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      return workspaceText(store.getState());
    };
    const opened = (m: Model, tie: ReturnType<typeof savedOf>) => {
      const { atoms, bonds, molecules3d } = readWorkspace(page(m, tie))!.drawn;
      return { solid: molecules3d![0], model: { atoms, bonds } as Model };
    };
    for (const [saved, since] of [[ethanol, radical], [radical, ethanol]]) {
      const { solid, model } = opened(saved, savedOf(saved));
      expect(linkOf(solid, model)).toBe("live");
      expect(linkOf(solid, since)).toBe("changed");
    }
    // (one whose drawing had changed already: as it was, so still changed)
    const changed = opened(ethanol, savedOf(atomAs(ethanol, "O", { charge: -1 })));
    expect(linkOf(changed.solid, changed.model)).toBe("changed");
  });

  it("an arrow's atom map keeps its standing, and is of the drawing before once a radical is drawn", () => {
    const of = (m: Model): Arrow => ({ ...levelArrow(50, 5, 9, 0), atomMap: heldMap(m, [1], [2], new Map([[2, 1]])) }) as Arrow;
    const apart = (): Model => ({ ...two("C", "C"), bonds: [] });
    const saved = of(apart());
    saved.atomMap = { ...saved.atomMap!, drawnAs: structureText(apart(), [1, 2]) };
    expect(mapStanding(saved, apart())).toBe("ready");
    const [anew] = signedAnew(apart(), [], [saved]).arrows;
    expect(mapStanding(anew, apart())).toBe("ready");
    expect(mapStanding(anew, atomAs(apart(), "C", { radical: "doublet" }))).toBe("changed");
    expect(signedAnew(apart(), [], [anew]).arrows[0]).toBe(anew);
  });

  it("reads the same atoms and bonds either way, and entries signed either way are of one drawing", () => {
    const [was, is] = [savedOf(radical).drawnAs, madeOf(radical).drawnAs];
    expect(signatureRead(is)).toEqual(signatureRead(was));
    expect(signatureRead(is)!.atoms.size).toBe(3);
    expect(signedAlike([was, is, was])).toBe(is);
    expect(signedAlike([was, was])).toBe(was);
    expect(signedAlike([is, madeOf(ethanol).drawnAs])).toBeUndefined();
    expect(signedAlike([was, undefined])).toBeUndefined();
    const entry = (drawnAs: string) => ({ keep: { drawnAs } }) as unknown as SetEntry;
    expect(keptAlike([entry(was), entry(is)]).drawnAs).toBe(is);
    expect(keptAlike([entry(is), entry(madeOf(alanine).drawnAs)]).drawnAs).toBeUndefined();
  });
});
