/**
 * A group under a label that holds it as it was drawn (docs/EDITOR-2D.md, *A group held under its label*): what Copy, the structure's key,
 * *Expand abbreviation* and the files say of it is the structure it was before it was put under the label - read from the files' own numbers
 * by a reader that is not Meno's (testdata/contractedBlock) - however the page has been turned, turned over or laid out since.
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile, writeSdf } from "../../../../lib/chem/molWriter";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { CHAIR_CHANGED } from "../projections/fromFlat";
import { chairsOn, flipsOn, ringsAmongAtoms } from "../projections/onRings";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { readDrawn, recordText } from "../utils/copyPaste";
import { editorModelOf, processFileContent } from "../utils/io";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { compoundNumbers } from "../utils/compoundNumbers";
import { drawnHash } from "../workflow/entries";
import { cleanUp, partOf } from "./cleanUp";
import { heldSaysOther } from "./heldGroup";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { bondedByNumbers, blockOf, saidByNumbers, type FileGroup } from "./testdata/contractedBlock";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("the plugin is not here");
  },
}));

const page = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, g: () => store.getState(), model: () => store.getState().model };
};
type Page = ReturnType<typeof page>;

/** A structure's key, its labels' groups with it: what its SMILES, its name, its number among compounds and the results kept of it go by. */
const keyOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
const everyId = (m: Model) => new Set(m.atoms.map((a) => a.id));
const opened = async (text: string) => editorModelOf((await processFileContent("a.mol", text)).model) as Model;
const expanded = (m: Model): Model =>
  m.atoms.filter((a) => a.abbrev).reduce((now, a) => expandAbbreviation({ ...emptyWorkspaceDocument(), model: now, nextId: 9000 + 100 * a.id }, a.id).model, m);
const turned = (m: Model, degrees: number): { id: number; x: number; y: number }[] => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return m.atoms.map((a) => ({ id: a.id, x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos }));
};

/** What each way out says of `m`: its files in both versions and in an SD file, read by their numbers; the group drawn out on the page; its key. */
const saidOf = (m: Model) => ({
  v2000: saidByNumbers(writeMolfile(m, { version: "V2000" })),
  v3000: saidByNumbers(writeMolfile(m, { version: "V3000" })),
  sd: saidByNumbers(writeSdf(m)),
  expanded: saidByNumbers(blockOf(expanded(m))),
  key: keyOf(m),
});
const asKnown = (known: string, drawn: Model) => ({ v2000: known, v3000: known, sd: known, expanded: known, key: keyOf(drawn) });

/** A structure, what it is known to say, the atoms of it put under the label (by their places), and the label. */
type Held = { name: string; smiles: string; known: string; inside: number[]; label: string };
const HELD: Held[] = [
  { name: "(S)-sec-butyl on an O", smiles: "CC[C@H](C)Oc1ccccc1", known: "S", inside: [0, 1, 2, 3], label: "sBu*" },
  { name: "(R)-1-phenylethyl on an O", smiles: "c1ccccc1[C@@H](C)OC(C)=O", known: "R", inside: [0, 1, 2, 3, 4, 5, 6, 7], label: "PhEt" },
  { name: "sec-butyl beside a ring with two centres of its own", smiles: "CC[C@H](C)O[C@H]1CCCC[C@@H]1C", known: "S S S", inside: [0, 1, 2, 3, 4], label: "OsBu" },
  { name: "an E oxime ether", smiles: "CC/C(C)=N/OC", known: "E", inside: [4, 5, 6], label: "NOMe" },
  { name: "a Z oxime ether", smiles: "CC/C(C)=N\\OC", known: "Z", inside: [4, 5, 6], label: "NOMe" },
  { name: "an E sulfonylimine", smiles: "CS(=O)(=O)/N=C/c1ccccc1", known: "E", inside: [0, 1, 2, 3, 4], label: "NMs" },
  { name: "a Z sulfonylimine", smiles: "CS(=O)(=O)/N=C\\c1ccccc1", known: "Z", inside: [0, 1, 2, 3, 4], label: "NMs" },
  { name: "an E azo compound", smiles: "C/N=N/c1ccccc1", known: "E", inside: [0, 1], label: "NMe" },
  { name: "an E alkene", smiles: "CCOC(=O)/C=C/c1ccccc1", known: "E", inside: [0, 1, 2, 3, 4, 5], label: "CHE" },
];

const drawnOf = (h: Pick<Held, "smiles">) => drawnFromSmiles(h.smiles, "flat", true) as Model;
const heldOf = (h: Held) => {
  const drawn = drawnOf(h);
  const held = contractToAbbreviation({ ...emptyWorkspaceDocument(), model: drawn, nextId: 1000 }, new Set(h.inside.map((i) => drawn.atoms[i].id)), h.label).model;
  const label = held.atoms.find((a) => a.abbrev)!.id;
  return { drawn, held, label };
};

describe("a group held under its label", () => {
  it.each(HELD)("$name: as it was drawn, turned by every 15 degrees", (h) => {
    const { drawn, held } = heldOf(h);
    expect(saidByNumbers(blockOf(drawn))).toBe(h.known);
    for (let degrees = 0; degrees < 360; degrees += 15) {
      const p = page(held);
      p.g().moveAtoms(turned(held, degrees), "turn");
      expect(saidOf(p.model()), `${degrees}`).toEqual(asKnown(h.known, drawn));
    }
  });

  it.each(HELD)("$name: turned over both ways, twice, undone and redone, and pasted", (h) => {
    const { drawn, held } = heldOf(h);
    const known = asKnown(h.known, drawn);
    for (const axis of ["vertical", "horizontal"] as const) {
      const p = page(held);
      p.g().moveAtoms(turned(held, 35), "turn");
      p.g().turnOver(everyId(held), axis);
      const over = p.model();
      expect(saidOf(over), axis).toEqual(known);
      p.doc.undo();
      expect(saidOf(p.model()), `${axis} undone`).toEqual(known);
      p.doc.redo();
      expect(p.model()).toEqual(over);
      p.g().turnOver(everyId(held), axis === "vertical" ? "horizontal" : "vertical");
      expect(saidOf(p.model()), `${axis}, then the other way`).toEqual(known);
      expect(saidOf(readDrawn(JSON.parse(recordText(over)))! as Model), `${axis} pasted`).toEqual(known);
    }
  });

  it.each(HELD)("$name: its label moved round the atom it is bonded to", (h) => {
    const { drawn, held, label } = heldOf(h);
    const [b] = held.bonds.filter((x) => x.a === label || x.b === label);
    // (round an atom of a single bond only: across a double bond it is another isomer, as it is for atoms drawn)
    if (b.order !== 1) return;
    const about = held.atoms.find((a) => a.id === (b.a === label ? b.b : b.a))!;
    const at = held.atoms.find((a) => a.id === label)!;
    for (const degrees of [40, -40]) {
      const p = page(held);
      const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      p.g().moveAtoms([{ id: label, x: about.x + (at.x - about.x) * cos - (at.y - about.y) * sin, y: about.y + (at.x - about.x) * sin + (at.y - about.y) * cos }], "drag");
      expect(saidOf(p.model()), `${degrees}`).toEqual(asKnown(h.known, drawn));
    }
  });

  it("at the end of an axis: the axis keeps its hand, turned by every 15 degrees and turned over", () => {
    for (const smiles of ["CC=[C@]=CCl", "CC=[C@@]=CCl"]) {
      const { drawn, held } = heldOf({ name: "", smiles, known: "", inside: [0, 1], label: "CHMe" });
      const [key, other] = [keyOf(drawn), keyOf(drawnOf({ smiles: smiles.includes("@@") ? smiles.replace("@@", "@") : smiles.replace("@", "@@") }))];
      expect(key).not.toBe(other);
      for (let degrees = 0; degrees < 360; degrees += 15) {
        for (const axis of [null, "vertical", "horizontal"] as const) {
          const p = page(held);
          p.g().moveAtoms(turned(held, degrees), "turn");
          if (axis) p.g().turnOver(everyId(held), axis);
          expect(keyOf(p.model()), `${smiles} ${degrees} ${axis}`).toBe(key);
          expect(keyOf(expanded(p.model())), `${smiles} ${degrees} ${axis}, expanded`).toBe(key);
        }
      }
    }
  });

  it("on a page an earlier Meno turned or turned over, its group left as it lay: a centre is read as it was drawn", () => {
    for (const h of HELD.filter((x) => /^[RS]/.test(x.known))) {
      const { drawn, held } = heldOf(h);
      const p = page(held);
      p.g().moveAtoms(turned(held, 140), "turn");
      p.g().turnOver(everyId(held), "vertical");
      const was = new Map(held.atoms.map((a) => [a.id, a.abbrev]));
      const left: Model = { ...p.model(), atoms: p.model().atoms.map((a) => (a.abbrev ? { ...a, abbrev: was.get(a.id) } : a)) };
      expect(saidOf(left), h.name).toEqual(asKnown(h.known, drawn));
    }
  });

  it("carried across a double bond by hand, the label is the other isomer, as the atoms drawn are", () => {
    const h = HELD[3];
    const { held, label } = heldOf(h);
    const c = held.atoms.find((a) => held.bonds.some((b) => b.order === 2 && (b.a === label ? b.b : b.a) === a.id))!;
    const l = held.atoms.find((a) => a.id === label)!;
    const others = held.bonds.filter((b) => b.order === 1 && (b.a === c.id || b.b === c.id)).map((b) => (b.a === c.id ? b.b : b.a));
    const p = page(held);
    // (the two groups at the carbon, each put where the other was: mirrored across the double bond)
    const [ux, uy] = [l.x - c.x, l.y - c.y];
    const beyond = new Set(others);
    for (const id of beyond) for (const b of held.bonds) for (const n of b.a === id ? [b.b] : b.b === id ? [b.a] : []) if (n !== c.id) beyond.add(n);
    const across = held.atoms.filter((a) => beyond.has(a.id)).map((a) => {
      const along = ((a.x - c.x) * ux + (a.y - c.y) * uy) / (ux * ux + uy * uy);
      return { id: a.id, x: 2 * (c.x + along * ux) - a.x, y: 2 * (c.y + along * uy) - a.y };
    });
    p.g().moveAtoms(across, "drag");
    expect(saidByNumbers(writeMolfile(p.model()))).toBe("Z");
    expect(saidByNumbers(blockOf(expanded(p.model())))).toBe("Z");
  });
});

/** Structures whose group is bonded out by a wedge, by two bonds, by a double bond among them, or as a ring's atom: as a file has them contracted. */
const FROM_FILES: { name: string; smiles: string; known: string; group: FileGroup; wedgeOut?: boolean }[] = [
  { name: "sec-butyl, its wedge on the bond out", smiles: "CC[C@H](C)Oc1ccccc1", known: "S", group: { inside: [0, 1, 2, 3], label: "sBu", points: [2] }, wedgeOut: true },
  { name: "NOMe on a ring with a centre", smiles: "CO/N=C1/CCCC[C@@H]1C", known: "S Z", group: { inside: [0, 1, 2], label: "NOMe", points: [2] } },
  { name: "CHMe between two", smiles: "CC[C@H](C)Oc1ccccc1", known: "S", group: { inside: [2, 3], label: "CHMe", points: [2, 2] } },
  { name: "CHMe between two, its wedge on a bond out", smiles: "CC[C@H](C)Oc1ccccc1", known: "S", group: { inside: [2, 3], label: "CHMe", points: [2, 2] }, wedgeOut: true },
  { name: "alanine between two", smiles: "CC(=O)N[C@@H](C)C(=O)NC", known: "S", group: { inside: [3, 4, 5, 6, 7], label: "Ala", points: [3, 6] } },
  { name: "a hydrazone's NHN between two", smiles: "CC(=O)N/N=C/c1ccccc1", known: "E", group: { inside: [3, 4], label: "NHN", points: [3, 4] } },
  { name: "CHOH as a ring's atom", smiles: "C[C@@H]1CCCC[C@H]1O", known: "", group: { inside: [6, 7], label: "CHOH", points: [6, 6] } },
];

/** `m` with the centre at `at` stated by one wedge, on a bond out of `inside`, saying what it said. */
function wedgeMovedOut(m: Model, inside: ReadonlySet<number>, at: number): Model {
  const known = keyOf(m);
  const bare = m.bonds.map((b) => (b.stereo !== "none" && (b.narrow ?? b.a) === at ? { ...b, stereo: "none" as const, narrow: undefined } : b));
  for (const out of bare.filter((b) => (b.a === at && !inside.has(b.b)) || (b.b === at && !inside.has(b.a)))) {
    for (const stereo of ["up", "down"] as const) {
      const to = { ...m, bonds: bare.map((b) => (b.id === out.id ? { ...b, stereo, narrow: at } : b)) };
      if (keyOf(to) === known) return to;
    }
  }
  throw new Error("no wedge on a bond out says it");
}

describe("a held group laid out anew with what is round it", () => {
  const clean = (o: Partial<CleanUpOptions> = {}, part?: (m: Model, label: number) => number[]) => async (p: Page, label: number) => {
    if (part) {
      const atoms = new Set(part(p.model(), label));
      p.g().setSel({ atoms, bonds: new Set(p.model().bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id)) });
    }
    // (a part a layout cannot take alone is refused, and stays as it lies)
    await cleanUp(p.store, part ? undefined : p.model().atoms[0].id, { ...CLEAN_UP_DEFAULTS, ...o }).catch(() => undefined);
  };
  const beside = (m: Model, label: number) => m.bonds.flatMap((b) => (b.a === label ? [b.b] : b.b === label ? [b.a] : []));
  const over = (axis: "vertical" | "horizontal", of: (m: Model, label: number) => number[]) => (p: Page, label: number) => p.g().turnOver(new Set(of(p.model(), label)), axis);
  const ACTS: [string, (p: Page, label: number) => unknown][] = [
    ["Clean-up", clean()],
    ["Clean-up, labels kept as written", clean({ labels: "kept" })],
    ["Clean-up, labels kept as written, the way it lies", clean({ labels: "kept", wayRound: "asItLies" })],
    ["Clean-up, groups by name", clean({ labels: "byName" })],
    ["Clean-up, everything drawn out", clean({ labels: "drawnOut" })],
    ["Clean-up of the label alone", clean({}, (_, label) => [label])],
    ["Clean-up of all but the label", clean({}, (m, label) => m.atoms.map((a) => a.id).filter((id) => id !== label))],
    ["the label alone turned over, up and down", over("horizontal", (_, label) => [label])],
    ["the label alone turned over, left and right", over("vertical", (_, label) => [label])],
  ];

  it.each(FROM_FILES)("$name: every act leaves the compound", async ({ smiles, known, group, wedgeOut }) => {
    const plain = drawnOf({ smiles });
    const drawn = wedgeOut ? wedgeMovedOut(plain, new Set(group.inside.map((i) => plain.atoms[i].id)), plain.atoms[group.points![0]].id) : plain;
    // (cis and trans of a ring of one kind of neighbour read by the key alone)
    if (known) expect(saidByNumbers(blockOf(drawn))).toBe(known);
    const key = keyOf(drawn);
    const held = await opened(blockOf(drawn, [group], { v3: true }));
    const label = held.atoms.find((a) => a.abbrev)!.id;
    expect(keyOf(held)).toBe(key);
    for (const [name, act] of ACTS) {
      for (const degrees of [0, 100]) {
        for (const first of [null, "vertical"] as const) {
          const p = page(held);
          if (first) p.g().turnOver(everyId(held), first);
          p.g().moveAtoms(turned(p.model(), degrees), "turn");
          await act(p, label);
          const m = p.model();
          const what = `${name}, turned ${degrees}${first ? " and over" : ""}`;
          expect(keyOf(m), what).toBe(key);
          expect(keyOf(expanded(m)), `${what}, expanded`).toBe(key);
          if (known) expect(saidByNumbers(writeMolfile(m)), `${what}, its file`).toBe(known);
        }
      }
    }
  });

  it.each([...FROM_FILES.filter((f) => !f.smiles.includes("=N") && !f.smiles.includes("N=")), { name: "sec-butyl on an O", smiles: "CC[C@H](C)Oc1ccccc1", known: "S", group: { inside: [0, 1, 2, 3], label: "sBu", points: [2] } }])(
    "$name: a part turned over with only some of its neighbours keeps its centres",
    async ({ smiles, group }) => {
      const drawn = drawnOf({ smiles });
      const key = keyOf(drawn);
      const held = await opened(blockOf(drawn, [group], { v3: true }));
      const label = held.atoms.find((a) => a.abbrev)!.id;
      const next = beside(held, label);
      const parts = { "the label and a neighbour": [label, next[0]], "all but the label": held.atoms.map((a) => a.id).filter((id) => id !== label) };
      for (const [name, atoms] of Object.entries(parts)) {
        for (const axis of ["vertical", "horizontal"] as const) {
          const p = page(held);
          p.g().turnOver(new Set(atoms), axis);
          expect(keyOf(p.model()), `${name} ${axis}`).toBe(key);
          expect(keyOf(expanded(p.model())), `${name} ${axis}, expanded`).toBe(key);
        }
      }
    },
  );

  it("a C=N whose N is held with what it carries keeps its E or Z with labels kept as written", async () => {
    const cases: [string, string, number[], string][] = [
      ["CC(C)(C)OC(=O)/N=C/CC", "E", [0, 1, 2, 3, 4, 5, 6, 7], "NBoc"],
      ["CC(C)(C)OC(=O)/N=C\\CC", "Z", [0, 1, 2, 3, 4, 5, 6, 7], "NBoc"],
      ["c1ccccc1/N=C(C)/C(C)C", "E", [0, 1, 2, 3, 4, 5, 6], "NPh"],
      ["CN(C)/N=C/c1ccccc1", "E", [0, 1, 2, 3], "NNMe2"],
      ["O/N=C(C)/c1ccccc1", "Z", [0, 1], "NOH"],
    ];
    for (const [smiles, , inside, label] of cases) {
      const { drawn, held } = heldOf({ name: "", smiles, known: "", inside, label });
      const known = saidByNumbers(blockOf(drawn));
      expect(known).toMatch(/^[EZ]$/);
      for (const wayRound of ["standard", "asItLies"] as const) {
        for (const degrees of [0, 60, 180]) {
          const p = page(held);
          p.g().moveAtoms(turned(held, degrees), "turn");
          await clean({ labels: "kept", wayRound })(p, 0);
          expect(saidOf(p.model()), `${smiles} ${wayRound} ${degrees}`).toEqual(asKnown(known, drawn));
        }
      }
    }
  });

  it("a ring drawn as a chair, flipped and turned over keeps the group on it", () => {
    for (const smiles of ["CC[C@H](C)O[C@H]1CCCC[C@@H]1C", "CC[C@@H](C)O[C@H]1CCCC[C@@H]1C"]) {
      const { drawn, held } = heldOf({ name: "", smiles, known: "", inside: [0, 1, 2, 3, 4], label: "OsBu" });
      const key = keyOf(drawn);
      const p = page(held);
      const rings = () => ringsAmongAtoms(p.model(), everyId(p.model()));
      const chair = chairsOn(p.model(), rings())!;
      expect("refused" in chair).toBe(false);
      expect(p.g().drawAsChair(chair as Exclude<typeof chair, { refused: string }>)).toBeNull();
      expect(keyOf(p.model())).toBe(key);
      const flip = flipsOn(p.model(), rings())!;
      expect("refused" in flip).toBe(false);
      p.g().placeSolid((flip as Exclude<typeof flip, { refused: string }>).moves, "flip chair");
      expect(keyOf(p.model())).toBe(key);
      p.g().turnOver(everyId(p.model()), "vertical");
      expect(keyOf(p.model())).toBe(key);
      expect(keyOf(expanded(p.model()))).toBe(key);
    }
  });

  it("a ring one of whose atoms is in a held group is not drawn as a chair that would not say it", async () => {
    const f = FROM_FILES[6];
    const held = await opened(blockOf(drawnOf(f), [f.group], { v3: true }));
    const p = page(held);
    const chair = chairsOn(p.model(), ringsAmongAtoms(p.model(), everyId(p.model())));
    const said = !chair ? "none" : "refused" in chair ? chair.refused : p.g().drawAsChair(chair);
    expect(["none", CHAIR_CHANGED]).toContain(said);
    expect(p.model()).toBe(held);
  });

  it("the guard sees a held group: the same places with the group's other side are another compound", () => {
    const { held, label } = heldOf(HELD[3]);
    const mirrored: Model = { ...held, atoms: held.atoms.map((a) => (a.id === label ? a : { ...a, y: -a.y + 2 * held.atoms.find((x) => x.id === label)!.y })) };
    const asIs: Model = { ...mirrored, atoms: mirrored.atoms.map((a) => (a.id === label ? { ...a, abbrev: { ...a.abbrev!, toward: undefined } } : a)) };
    expect(heldSaysOther(held, held)).toBe(false);
    expect(heldSaysOther(held, asIs)).toBe(true);
  });
});

describe("a group a file has contracted, bonded as the file says", () => {
  const FILES: { name: string; smiles: string; groups: FileGroup[]; left?: number }[] = [
    { name: "alanine between two amides", smiles: "CC(=O)N[C@@H](C)C(=O)NC", groups: [{ inside: [3, 4, 5, 6, 7], label: "Ala", points: [3, 6] }] },
    { name: "an ester's CO2 between two", smiles: "CC(=O)OCF", groups: [{ inside: [1, 2, 3], label: "CO2", points: [1, 3] }] },
    { name: "a chain of three carbons between two halogens", smiles: "FC(C)CCCl", groups: [{ inside: [1, 2, 3, 4], label: "C4H8", points: [1, 4] }] },
    { name: "two residues bonded to each other", smiles: "CC(=O)N[C@@H](C)C(=O)NCC(=O)OC", groups: [{ inside: [3, 4, 5, 6, 7], label: "Ala", points: [3, 6] }, { inside: [8, 9, 10, 11], label: "Gly", points: [8, 10] }] },
    { name: "a residue bonded three ways", smiles: "CC(=O)N[C@@H](CSC)C(=O)NC", groups: [{ inside: [3, 4, 5, 6, 8, 9], label: "Cys", points: [3, 8, 6] }] },
    { name: "a CH bonded twice from one atom", smiles: "CC[C@H](C)Oc1ccccc1", groups: [{ inside: [2, 3], label: "CHMe", points: [2, 2] }] },
    { name: "a double bond as one way out", smiles: "CC(=O)N/N=C/c1ccccc1", groups: [{ inside: [3, 4], label: "NHN", points: [3, 4] }] },
    { name: "a ring closed through two residues, three atoms apart", smiles: "C1C(=O)NCC(=O)NCCN1", groups: [{ inside: [0, 1, 2, 11], label: "Gly", points: [11, 1] }, { inside: [3, 4, 5, 6], label: "Gly", points: [3, 5] }] },
    // (a residue both of whose ends are bonded to the other's label is drawn out, or the drawing would hold two bonds between the same two atoms)
    { name: "a ring of two residues", smiles: "C1C(=O)NCC(=O)N1", groups: [{ inside: [0, 1, 2, 7], label: "Gly", points: [7, 1] }, { inside: [3, 4, 5, 6], label: "Gly", points: [3, 5] }], left: 1 },
  ];

  it.each(FILES)("$name: the file's own atoms and bonds, however it lists them", async ({ smiles, groups, left }) => {
    const drawn = drawnOf({ smiles });
    const key = keyOf(drawn);
    const known = bondedByNumbers(blockOf(drawn));
    const says = saidByNumbers(blockOf(drawn));
    const named: ((g: FileGroup) => FileGroup)[] = [
      (g) => g,
      (g) => ({ ...g, points: undefined }),
      (g) => ({ ...g, points: g.points!.slice(0, 1) }),
      (g) => ({ ...g, points: [...g.points!].reverse() }),
    ];
    for (const v3 of [false, true]) {
      for (const bonds of ["as drawn", "back"] as const) {
        for (const out of ["as drawn", "back", "none"] as const) {
          for (const [n, points] of named.entries()) {
            const text = blockOf(drawn, groups.map(points), { v3, bonds, out });
            const what = `${v3 ? "V3000" : "V2000"}, bonds ${bonds}, out ${out}, points ${n}`;
            // (the file says the same structure, whatever its groups list)
            expect(bondedByNumbers(text), what).toBe(known);
            const m = await opened(text);
            expect(m.atoms.filter((a) => a.abbrev).length, what).toBe(left ?? groups.length);
            expect(keyOf(m), what).toBe(key);
            expect(keyOf(expanded(m)), `${what}, expanded`).toBe(key);
            const written = writeMolfile(m, { version: v3 ? "V3000" : "V2000" });
            expect(bondedByNumbers(written), `${what}, written`).toBe(known);
            expect(saidByNumbers(written), `${what}, written`).toBe(says);
          }
        }
      }
    }
  });

  it("keeps each bond at its own atom when one is taken away, drawn anew, or a part is copied", async () => {
    const drawn = drawnOf(FILES[0]);
    const inside = new Set(FILES[0].groups[0].inside.map((i) => drawn.atoms[i].id));
    const held = await opened(blockOf(drawn, FILES[0].groups, { v3: true }));
    const label = held.atoms.find((a) => a.abbrev)!.id;
    // (alanine between an acyl's C and an amide's N: its bond out to the C leaves by its own N, the one to the N by its C=O)
    for (const [el, out, own] of [["C", 1, 3], ["N", 8, 6]] as const) {
      const other = held.atoms.find((a) => a.el === el && held.bonds.some((b) => (b.a === label && b.b === a.id) || (b.b === label && b.a === a.id)))!.id;
      const bond = held.bonds.find((b) => (b.a === label && b.b === other) || (b.b === label && b.a === other))!;
      const [at, by] = [drawn.atoms[out].id, drawn.atoms[own].id];
      const cut = { ...drawn, bonds: drawn.bonds.filter((b) => !((b.a === at && b.b === by) || (b.b === at && b.a === by))) };
      expect(cut.bonds).toHaveLength(drawn.bonds.length - 1);
      const p = page(held);
      p.g().deleteNamed({ bonds: [bond.id] });
      expect(bondedByNumbers(writeMolfile(p.model())), `without its ${el}`).toBe(bondedByNumbers(blockOf(cut)));
      p.g().connectAtoms(label, other, 1);
      expect(keyOf(p.model()), `its ${el} bonded anew`).toBe(keyOf(drawn));
      p.doc.undo();
      p.doc.undo();
      expect(keyOf(p.model())).toBe(keyOf(drawn));
      const part = (m: Model, ids: ReadonlySet<number>): Model => ({ atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) });
      const copied = readDrawn(JSON.parse(recordText(partOf(held, new Set([label, other])))))! as Model;
      expect(bondedByNumbers(writeMolfile(copied)), `copied with its ${el}`).toBe(bondedByNumbers(blockOf(part(drawn, new Set([...inside, at])))));
    }
  });
});

describe("what goes by a structure's key", () => {
  it("a compound's number and the results kept of it: one for the group drawn out and held, however it lies; another for its other hand", () => {
    const { drawn, held } = heldOf(HELD[0]);
    const other = drawnOf({ smiles: "CC[C@@H](C)Oc1ccccc1" });
    for (const degrees of [0, 90, 180, 270]) {
      const lying: Model = { ...held, atoms: held.atoms.map((a) => ({ ...a, ...turned(held, degrees).find((p) => p.id === a.id)! })) };
      const p = page(lying);
      const away = (m: Model, k: number): Model => ({
        atoms: m.atoms.map((a) => ({ ...a, id: a.id + 1000 * k, x: a.x + 20 * k })),
        bonds: m.bonds.map((b) => ({ ...b, id: b.id + 1000 * k, a: b.a + 1000 * k, b: b.b + 1000 * k, ...(b.narrow != null ? { narrow: b.narrow + 1000 * k } : {}) })),
      });
      const [first, second, third] = [p.model(), away(drawn, 1), away(other, 2)];
      const all: Model = { atoms: [...first.atoms, ...second.atoms, ...third.atoms], bonds: [...first.bonds, ...second.bonds, ...third.bonds] };
      const of = [first, second, third].map((m) => m.atoms.map((a) => a.id));
      const kept = of.map((ids) => drawnHash(all, ids));
      expect(kept[0], `${degrees}`).toBeDefined();
      expect([kept[0] === kept[1], kept[0] === kept[2]], `${degrees}`).toEqual([true, false]);
      const doc = createWorkspaceDocument();
      const middle = (a: Model, b: Model) => (Math.max(...a.atoms.map((x) => x.x)) + Math.min(...b.atoms.map((x) => x.x))) / 2;
      const level = (m: Model) => m.atoms.reduce((t, a) => t + a.y, 0) / m.atoms.length;
      const arrows = [[first, second], [second, third]].map(([a, b], i) => ({ id: 9000 + i, x: middle(a, b), y: (level(a) + level(b)) / 2, angle: 0, length: 4 }));
      const numbers = compoundNumbers({ ...doc.getState(), model: all, arrows }, [9000, 9001]);
      expect(numbers.map((c) => [of.findIndex((ids) => ids.includes(c.ids[0])), c.number]).sort(), `${degrees}`).toEqual([[0, 1], [1, 1], [2, 2]]);
    }
  });
});
