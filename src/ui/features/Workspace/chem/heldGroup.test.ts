/**
 * A group under a label that holds it as it was drawn (docs/EDITOR-2D.md, *A group held under its label*): what Copy, the structure's key,
 * *Expand abbreviation* and the files say of it is the structure it was before it was put under the label - read from the files' own numbers
 * by a reader that is not Meno's (testdata/contractedBlock) - however the page has been turned, turned over or laid out since.
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile, writeSdf } from "../../../../lib/chem/molWriter";
import { makeMove, planMove } from "../conversation/deleteMoveTurn";
import { addMolecule3d, contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation, relayout } from "../document";
import { CHAIR_CHANGED } from "../projections/fromFlat";
import { chairsOn, flipsOn, ringsAmongAtoms } from "../projections/onRings";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { readDrawn, recordText } from "../utils/copyPaste";
import { editorModelOf, processFileContent } from "../utils/io";
import { selectionMover } from "../utils/dragSelection";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { compoundNumbers } from "../utils/compoundNumbers";
import { bondAs, readMarks } from "../utils/figures";
import { EITHER_SAID } from "../utils/layoutMarks";
import { drawnHash } from "../workflow/entries";
import { useNotices } from "../../../notices";
import { cleanUp } from "./cleanUp";
import { partOf } from "./structuresIn";
import { unsureOf } from "./drawing";
import { drawnSmiles } from "./drawnSmiles";
import { heldSaying, heldSaysOther } from "./heldGroup";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { bondedByNumbers, blockOf, numbersOf, saidByNumbers, type FileGroup } from "./testdata/contractedBlock";
import { measured } from "../../../../testing/timeouts";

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

/** What every reader says of `m` where a move left the double bond `bond` in line: neither, the bond marked on the page, and written so. */
const saysNeither = (m: Model, bond: number, what: string) => {
  const files = [writeMolfile(m, { version: "V2000" }), writeMolfile(m, { version: "V3000" }), blockOf(expanded(m))];
  expect([...files, writeSdf(m)].map(saidByNumbers), what).toEqual(["", "", "", ""]);
  expect(files.map((f) => numbersOf(f).bonds.filter((b) => b.neither).length), what).toEqual([1, 1, 1]);
  expect(drawnSmiles(m), what).not.toMatch(/[/\\]/);
  expect(keyOf(m), what).toBe(keyOf({ ...m, bonds: m.bonds.map((b) => (b.id === bond ? { ...b, stereo: "either" as const } : b)) }));
  expect([...unsureOf(m).bonds], what).toEqual([bond]);
};
const doubleOf = (m: Model) => m.bonds.find((b) => b.order === 2)!.id;

/** `held` with the one other neighbour an end of its double bond has on the page dragged into line with that bond, `off` degrees beside it. */
function leftInLineOf(held: Model, off: number): { model: Model; bond: number; home: { id: number; x: number; y: number } } {
  const at = (id: number) => held.atoms.find((a) => a.id === id)!;
  const bond = held.bonds.find((b) => b.order === 2)!;
  const beside = (e: number, f: number) => held.bonds.flatMap((b) => (b === bond ? [] : b.a === e ? [b.b] : b.b === e ? [b.a] : [])).map((w) => ({ e, f, w }));
  const { e, f, w } = [beside(bond.a, bond.b), beside(bond.b, bond.a)].find((x) => x.length === 1)![0];
  const [end, other, who] = [at(e), at(f), at(w)];
  const angle = Math.atan2(end.y - other.y, end.x - other.x) + (off * Math.PI) / 180;
  const far = Math.hypot(who.x - end.x, who.y - end.y);
  const p = page(held);
  p.g().moveAtoms([{ id: w, x: end.x + far * Math.cos(angle), y: end.y + far * Math.sin(angle) }], "drag");
  return { model: p.model(), bond: bond.id, home: { id: w, x: who.x, y: who.y } };
}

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

  it("places given the other way round, as a flip of a projection or a layout gives them, leave a double bond into the label as it was", () => {
    for (const h of HELD.slice(3)) {
      const { drawn, held } = heldOf(h);
      const places = held.atoms.map((a) => ({ id: a.id, x: 9 - a.x, y: a.y }));
      const p = page(held);
      p.g().placeSolid(places, "flip");
      expect(p.model().atoms.map((a) => a.x), h.name).toEqual(places.map((a) => a.x));
      expect(saidOf(p.model()), h.name).toEqual(asKnown(h.known, drawn));
      const laid = relayout({ ...emptyWorkspaceDocument(), model: held, nextId: 1000 }, { atoms: places, bonds: [] }).model;
      expect(laid.atoms.map((a) => a.x), h.name).toEqual(places.map((a) => a.x));
      expect(saidOf(laid), h.name).toEqual(asKnown(h.known, drawn));
    }
  });

  it("the two ends of a double bond into the label turned over about it, what is beyond them left, make the other isomer, as with the group drawn", () => {
    for (const h of HELD.slice(3)) {
      const { held, label } = heldOf(h);
      const at = new Map(held.atoms.map((a) => [a.id, a]));
      const other = held.bonds.flatMap((b) => (b.a === label ? [b.b] : b.b === label ? [b.a] : []))[0];
      const [l, o] = [at.get(label)!, at.get(other)!];
      const p = page(held);
      // (the double bond level, so that top to bottom about the middle of the two is about the bond itself, and nothing on the page moves)
      p.g().moveAtoms(turned(held, (-Math.atan2(o.y - l.y, o.x - l.x) * 180) / Math.PI), "turn");
      p.g().turnOver(new Set([label, other]), "horizontal");
      const known = h.known === "E" ? "Z" : "E";
      expect(saidByNumbers(writeMolfile(p.model())), h.name).toBe(known);
      expect(saidByNumbers(blockOf(expanded(p.model()))), h.name).toBe(known);
      expect(keyOf(p.model()), h.name).toBe(keyOf(expanded(p.model())));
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

  it("a ring drawn as a chair and flipped keeps a group bonded out twice beside it", async () => {
    const beside: [string, number[], number[]][] = [
      ["C/C=C/[C@H]1CCC[C@@H](/C=C\\C)C1", [8, 9], [8, 9]],
      ["C/C=C/[C@H]1CCC[C@@H](/C=C\\C)C1", [1, 2, 3], [3, 1]],
      ["CC[C@@H](C)O[C@@H]1CC[C@H](O[C@H](C)CC)CC1", [9, 10, 12, 13], [9, 10]],
      ["CC[C@@H](C)O[C@@H]1CC[C@H](O[C@H](C)CC)CC1", [4, 5], [4, 5]],
      ["CC[C@@H](C)O[C@@H]1CC[C@H](O[C@H](C)CC)CC1", [4, 5], [5, 4]],
    ];
    for (const [smiles, inside, points] of beside) {
      const drawn = drawnOf({ smiles });
      const held = await opened(blockOf(drawn, [{ inside, label: "Aa", points }], { v3: true }));
      const p = page(held);
      const rings = () => ringsAmongAtoms(p.model(), everyId(p.model()));
      const chair = chairsOn(p.model(), rings());
      if (!chair || "refused" in chair) throw new Error(`${smiles} ${inside}: ${chair?.refused ?? "no chair"}`);
      p.g().drawAsChair(chair);
      expect(keyOf(p.model()), `${smiles} ${inside}: the chair`).toBe(keyOf(drawn));
      const flip = flipsOn(p.model(), rings());
      if (!flip || "refused" in flip) throw new Error(`${smiles} ${inside}: ${flip?.refused ?? "no flip"}`);
      p.g().placeSolid(flip.moves, "flip chair");
      expect(keyOf(p.model()), `${smiles} ${inside}: flipped`).toBe(keyOf(drawn));
      expect(keyOf(expanded(p.model())), `${smiles} ${inside}: drawn out`).toBe(keyOf(drawn));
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

  it("the guard speaks wherever the drawing says another, and where that hangs on less than a file is read to", async () => {
    // (CH3-O-N=CH-CH3 with C=N held: its O brought onto the N, to a hundredth of a bond length and nearer)
    const drawn = drawnOf({ smiles: "C/C=N/OC" });
    const held = await opened(blockOf(drawn, [{ inside: [1, 2], label: "Aa", points: [1, 2] }], { v3: true }));
    const [n, o] = [drawn.atoms[2], held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[3].x, a.y - drawn.atoms[3].y) < 0.02)!];
    const withO = (x: number, y: number): Model => ({ ...held, atoms: held.atoms.map((a) => (a === o ? { ...a, x: n.x + x, y: n.y + y } : a)) });
    const other = (m: Model) => keyOf(m) !== keyOf(held);
    let others = 0;
    for (let i = -10; i <= 10; i++) {
      for (let j = -10; j <= 10; j++) {
        if (!other(withO(i * 0.0015, j * 0.0015)) || (!i && !j)) continue;
        others++;
        expect(heldSaysOther(held, withO(i * 0.0015, j * 0.0015)), `${i} ${j}`).toBe(true);
      }
    }
    expect(others).toBeGreaterThan(100);
    // (0.018 across and 0.006 along it says what it said; to a hundredth, 0.02 and 0.01, it does not)
    expect([other(withO(0.018, 0.006)), heldSaysOther(held, withO(0.018, 0.006))]).toEqual([false, true]);
    expect([other(withO(1.8, 0.6)), heldSaysOther(held, withO(1.8, 0.6))]).toEqual([false, false]);
  });

  it("the guard reads the group and not the label as one atom: two exchanged at a label bonded by several of its atoms", async () => {
    // (the label stands where the centre is; read as an atom it has three neighbours and a wedge as well, and would seem to have been asked)
    const drawn = drawnOf({ smiles: "C[C@H](F)OCCl" });
    const held = await opened(blockOf(wedgeMovedOut(drawn, new Set([1, 3]), drawn.atoms[1].id), [{ inside: [1, 3], label: "Aa", points: [1, 1, 3] }], { v3: true }));
    expect(keyOf(held)).toBe(keyOf(drawn));
    const [c, f] = [0, 2].map((k) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[k].x, a.y - drawn.atoms[k].y) < 0.02)!);
    const exchanged: Model = { ...held, atoms: held.atoms.map((a) => (a === c ? { ...a, x: f.x, y: f.y } : a === f ? { ...a, x: c.x, y: c.y } : a)) };
    expect(keyOf(exchanged)).not.toBe(keyOf(drawn));
    expect(heldSaysOther(held, exchanged)).toBe(true);
    expect(keyOf(heldSaying(held, exchanged))).toBe(keyOf(drawn));
  });

  it("the guard reads the group and not the label as one atom: across a double bond into a label bonded by several of its atoms", async () => {
    // (read as an atom, the label has a bond on it either side of the double one: that the methyl has changed sides of it is seen, and says nothing)
    for (const points of [[2, 3], [3, 2]]) {
      const drawn = drawnOf({ smiles: "C/C=N/OCC" });
      const held = await opened(blockOf(drawn, [{ inside: [2, 3], label: "Aa", points }], { v3: true }));
      expect(keyOf(held)).toBe(keyOf(drawn));
      const [methyl, mid] = [0, 1].map((k) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[k].x, a.y - drawn.atoms[k].y) < 0.02)!);
      const label = held.atoms.find((a) => a.abbrev)!;
      const along = Math.atan2(label.y - mid.y, label.x - mid.x);
      const [far, turn] = [Math.hypot(methyl.x - mid.x, methyl.y - mid.y), 2 * along - Math.atan2(methyl.y - mid.y, methyl.x - mid.x)];
      const across: Model = { ...held, atoms: held.atoms.map((a) => (a === methyl ? { ...a, x: mid.x + far * Math.cos(turn), y: mid.y + far * Math.sin(turn) } : a)) };
      expect(keyOf(across), `${points}`).not.toBe(keyOf(drawn));
      expect(heldSaysOther(held, across), `${points}`).toBe(true);
    }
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
    { name: "a double bond between two groups", smiles: "C/C=N\\N(C)C(=O)CC", groups: [{ inside: [0, 1], label: "CHMe", points: [1] }, { inside: [2, 3, 5, 6], label: "NNCO", points: [2, 3, 5] }] },
    { name: "a ring closed through two residues, three atoms apart", smiles: "C1C(=O)NCC(=O)NCCN1", groups: [{ inside: [0, 1, 2, 11], label: "Gly", points: [11, 1] }, { inside: [3, 4, 5, 6], label: "Gly", points: [3, 5] }] },
    // (a residue both of whose ends are bonded to the other's label is drawn out, or the drawing would hold two bonds between the same two atoms)
    { name: "a ring of two residues", smiles: "C1C(=O)NCC(=O)N1", groups: [{ inside: [0, 1, 2, 7], label: "Gly", points: [7, 1] }, { inside: [3, 4, 5, 6], label: "Gly", points: [3, 5] }], left: 1 },
  ];

  it("a ring on a metal, its side chain with it, the side chain alone or the ring alone: the file's own atoms and bonds", async () => {
    // (atoms 1 to 5 the ring, 6 to 10 its CH(CH3)N(CH3)2, 11 the Fe, 12 an I, 13 and 14 a CO; the bond to the metal names ring atom 1)
    const ring = [0, 1, 2, 3, 4].map((k) => `C ${(1.2 * Math.cos((k * 72 * Math.PI) / 180)).toFixed(4)} ${(1.2 * Math.sin((k * 72 * Math.PI) / 180)).toFixed(4)}`);
    const atoms = [...ring, "C 2.6 0.3", "C 3.2 1.6", "N 3.6 -0.7", "C 5 -0.4", "C 3.2 -2", "Fe 0 -3.2", "I -1.5 -3.6", "C 1.4 -3.6", "O 2.6 -3.9"];
    const bonds = ["2 1 2", "1 2 3", "2 3 4", "1 4 5", "1 5 1", "1 1 6", "1 6 7 CFG=1", "1 6 8", "1 8 9", "1 8 10", "9 11 1 ENDPTS=(5 1 2 3 4 5) ATTACH=ALL", "1 11 12", "1 11 13", "3 13 14"];
    const block = (group: string[]) =>
      ["", "", "", "  0  0  0     0  0            999 V3000", "BEGIN CTAB", `COUNTS ${atoms.length} ${bonds.length} ${group.length ? 1 : 0} 0 0`, "BEGIN ATOM", ...atoms.map((a, i) => `${i + 1} ${a} 0 0`), "END ATOM", "BEGIN BOND", ...bonds.map((b, i) => `${i + 1} ${b}`), "END BOND", ...(group.length ? ["BEGIN SGROUP", ...group, "END SGROUP"] : []), "END CTAB", "M  END", ""]
        .map((l, i, all) => (i < 4 || i > all.length - 3 ? l : `M  V30 ${l}`))
        .join("\n");
    const drawn = await opened(block([]));
    const bonded = (m: Model) => bondedByNumbers(writeMolfile(m, { version: "V3000" }));
    const known = bonded(drawn);
    for (const [group, held] of [
      ["1 SUP 0 ATOMS=(10 1 2 3 4 5 6 7 8 9 10) XBONDS=(1 11) SAP=(3 1 11 1) LABEL=CpR ESTATE=C", 1],
      ["1 SUP 0 ATOMS=(5 6 7 8 9 10) XBONDS=(1 6) SAP=(3 6 1 1) LABEL=CHR ESTATE=C", 1],
      ["1 SUP 0 ATOMS=(4 11 12 13 14) XBONDS=(1 11) SAP=(3 11 1 1) LABEL=FeR ESTATE=C", 1],
      // (the ring's atom 1 bonded out by itself and named for the ring: its label could not tell the two bonds, and it stays drawn out)
      ["1 SUP 0 ATOMS=(5 1 2 3 4 5) XBONDS=(2 6 11) SAP=(3 1 6 1) SAP=(3 1 11 2) LABEL=Cp ESTATE=C", 0],
    ] as const) {
      const m = await opened(block([group]));
      expect(m.atoms.filter((a) => a.abbrev).length, group).toBe(held);
      expect(keyOf(m), group).toBe(keyOf(drawn));
      expect(keyOf(expanded(m)), group).toBe(keyOf(drawn));
      expect([bonded(m), bonded(expanded(m))], group).toEqual([known, known]);
    }
  });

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

/** Structures with a group bonded out by several of its atoms, as a file has it contracted, and what they are known to say. */
const SEVERAL: { smiles: string; known: string; inside: number[]; points: number[] }[] = [
  { smiles: "C/C=N/OC", known: "E", inside: [2, 3], points: [2, 3] },
  { smiles: "C/C=N\\OC", known: "Z", inside: [2, 3], points: [2, 3] },
  { smiles: "CC/C(C)=N/OC", known: "E", inside: [4, 5], points: [4, 5] },
  { smiles: "C/C=N/OC", known: "E", inside: [1, 2], points: [1, 2] },
  { smiles: "CC/C(C)=N\\OC", known: "Z", inside: [2, 3, 4], points: [2, 4] },
  { smiles: "C/C=C/C(=O)OC", known: "E", inside: [2, 3, 4, 5], points: [2, 5] },
  { smiles: "C/C=C\\C(=O)OC", known: "Z", inside: [2, 3, 4, 5], points: [2, 5] },
  { smiles: "C[C@H](F)OCCl", known: "S", inside: [3, 4], points: [3, 4] },
  { smiles: "CC(=O)N[C@@H](C)C(=O)NC", known: "S", inside: [3, 4, 5, 6, 7], points: [3, 6] },
  { smiles: "C/C=C/NC(=O)/C=C/C", known: "E E", inside: [1, 2, 3, 4, 5, 6, 7], points: [1, 7] },
];

describe("a group bonded out by several of its atoms", () => {
  const LENGTH = 1.8;
  /** Where each atom is, to a millionth. */
  const placesOf = (m: Model) => m.atoms.map((a) => [a.id, a.x.toFixed(6), a.y.toFixed(6)]);
  const placedAt = (m: Model, id: number, at: { x: number; y: number }) => m.atoms.some((a) => a.id === id && Math.hypot(a.x - at.x, a.y - at.y) < 1e-6);
  const heldIn = async (s: (typeof SEVERAL)[number] & { also?: Pick<FileGroup, "inside" | "points"> }, back = false) => {
    const drawn = drawnOf(s);
    const held = await opened(blockOf(drawn, [{ inside: s.inside, label: "Aa", points: back ? [...s.points].reverse() : s.points }, ...(s.also ? [{ ...s.also, label: "Bb" }] : [])], { v3: true }));
    return { drawn, held, label: held.atoms.find((a) => a.abbrev && a.el === "Aa")! };
  };

  it.each(SEVERAL)("$smiles: its label dragged a little, frame by frame, says what it said", async (s) => {
    for (const back of [false, true]) {
      const { drawn, held, label } = await heldIn(s, back);
      expect(saidOf(held)).toEqual(asKnown(s.known, drawn));
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = page(held);
        for (const far of [0.2, 0.4, 0.6]) {
          p.g().moveAtoms([{ id: label.id, x: label.x + dx * far * LENGTH, y: label.y + dy * far * LENGTH }], "drag");
          expect(saidOf(p.model()), `${back ? "back " : ""}(${dx}, ${dy}) by ${far}`).toEqual(asKnown(s.known, drawn));
        }
        // (at once, as a drag of one frame, and by the atom's own move)
        const q = page(held);
        q.g().moveAtom(label.id, label.x + dx * 0.6 * LENGTH, label.y + dy * 0.6 * LENGTH);
        expect(saidOf(q.model()), `${back ? "back " : ""}(${dx}, ${dy}) at once`).toEqual(asKnown(s.known, drawn));
        p.doc.undo();
        expect(p.model()).toEqual(held);
      }
    }
  });

  // (how long the longest bond of the group under the label is, set beside what it was)
  const larger = (now: Model, was: Model, label: number) => {
    const longest = (m: Model) => {
      const g = m.atoms.find((a) => a.id === label)!.abbrev!;
      return Math.max(...g.bonds.map((b) => Math.hypot(g.atoms[b.a1].x - g.atoms[b.a2].x, g.atoms[b.a1].y - g.atoms[b.a2].y)));
    };
    return longest(now) / longest(was);
  };
  const around = (steps: number) => Array.from({ length: steps }, (_, k) => (2 * Math.PI * k) / steps).map((t) => [Math.cos(t), Math.sin(t)] as const);

  it.each([
    ...SEVERAL,
    { smiles: "C/C=C/C=C/C", known: "E E", inside: [2, 3], points: [2, 3] },
    { smiles: "CC[C@H](C)OC", known: "", inside: [2, 3], points: [2, 2] },
    { smiles: "CC[C@H](C)OC", known: "", inside: [2, 3, 4], points: [2, 4] },
    { smiles: "C[C@H](F)[C@H](Cl)CC", known: "", inside: [1, 2, 3, 4], points: [1, 3] },
    { smiles: "C[C@H](F)[C@H](Cl)CC", known: "", inside: [1, 3], points: [1, 1, 3, 3] },
    { smiles: "CC[C@](C)(F)OC", known: "", inside: [2, 3], points: [2, 2, 2] },
    // (the label standing at the other atom it is left by: a centre beside it bonded to one the page shows elsewhere)
    { smiles: "C[C@H](F)OCCl", known: "", inside: [3, 4], points: [3, 4], back: true },
    { smiles: "C[C@H](F)CCCO", known: "", inside: [3, 4, 5], points: [3, 5], back: true },
    { smiles: "C[C@](F)(Cl)CCO", known: "", inside: [4, 5], points: [4, 5], back: true },
  ])("$smiles, atoms $inside: carried over what is beside it and back, whatever is done between, it says what it said", async (s: { smiles: string; known: string; inside: number[]; points: number[]; back?: boolean }) => {
    const { held, label } = await heldIn(s, s.back);
    const said = saidOf(held);
    const beside = held.bonds.flatMap((b) => (b.a === label.id ? [b.b] : b.b === label.id ? [b.a] : []));
    for (const who of held.atoms.filter((a) => a === label || beside.includes(a.id))) {
      for (const [dx, dy] of around(12)) {
        const at = (part: number) => ({ id: who.id, x: who.x + dx * LENGTH * part, y: who.y + dy * LENGTH * part });
        const [there, back] = [Array.from({ length: 12 }, (_, k) => (k + 1) / 12), Array.from({ length: 12 }, (_, k) => (11 - k) / 12)];
        const what = `${who.el} (${dx.toFixed(2)}, ${dy.toFixed(2)})`;
        const home = (m: Model, how: string) => {
          expect(placesOf(m), `${what}, ${how}`).toEqual(placesOf(held));
          expect(saidOf(m), `${what}, ${how}`).toEqual(said);
          // (it is made larger or smaller where nothing else says it, by what the page shows: no more than a third or three times it, back at home)
          expect(Math.abs(Math.log(larger(m, held, label.id))), `${what}, ${how}`).toBeLessThan(Math.log(3));
        };
        const p = page(held);
        for (const part of [...there, ...back]) p.g().moveAtoms([at(part)], "drag");
        home(p.model(), "in one drag");
        const q = page(held);
        for (const part of there) q.g().moveAtoms([at(part)], "there");
        const away = q.model();
        for (const part of back) q.g().moveAtoms([at(part)], "back");
        home(q.model(), "in two drags");
        q.doc.undo();
        expect(q.model()).toBe(away);
        q.g().moveAtom(who.id, who.x, who.y);
        home(q.model(), "undone and gone back again");
        // (the page as it is opened again, with nothing known of what was done to it)
        const r = page(structuredClone(away));
        r.g().moveAtom(who.id, who.x, who.y);
        home(r.model(), "saved and opened between");
      }
    }
  }, 30_000);

  it.each([
    { smiles: "C/C=N/OC", inside: [2, 3], points: [2, 3] },
    { smiles: "CC/C=C/[C@H](C)O", inside: [3, 4], points: [3, 4, 4] },
    // (a centre of a ring the label is in: its two bonds in the ring come to lie on each other)
    { smiles: "C[C@@H]1CCOC1", inside: [2, 3, 4], points: [2, 4] },
    { smiles: "C[C@@H]1CCOC1", inside: [2, 3, 4], points: [2, 4], back: true },
    { smiles: "CC(C)[C@H]1CC[C@@H](C)CC1", inside: [4, 5, 6, 7], points: [4, 6], back: true },
  ])("$smiles: a label dragged far past what is beside it and back, another act between, says what it said", async (s: { smiles: string; inside: number[]; points: number[]; back?: boolean }) => {
    const { held, label } = await heldIn({ ...s, known: "" }, s.back);
    const said = saidOf(held);
    const [last] = held.atoms.slice(-1);
    // (another structure beside it, its bond and its atoms to be changed)
    const m: Model = {
      atoms: [...held.atoms, { ...last, id: 90, el: "C", abbrev: undefined, x: 30, y: 0 }, { ...last, id: 91, el: "C", abbrev: undefined, x: 31.5, y: 1 }],
      bonds: [...held.bonds, { ...held.bonds[0], id: 90, a: 90, b: 91, order: 1 }],
    };
    const acts: Record<string, (p: Page) => unknown> = {
      nothing: () => undefined,
      "an atom drawn": (p) => p.g().addAtom(40, 0),
      "a bond deleted": (p) => p.g().deleteNamed({ bonds: [90] }),
      "another structure moved by a call": (p) => p.g().moveDrawn(new Set([90, 91]), { x: 3, y: 3 }),
      "another structure cleaned up": (p) => cleanUp(p.store, [90, 91], { ...CLEAN_UP_DEFAULTS, labels: "kept" }),
      "undo and redo": (p) => (p.doc.undo(), p.doc.redo()),
    };
    let crossed = 0;
    for (const [dx, dy] of around(6)) for (const far of [1.2, 2.5]) {
      const to = { x: label.x + dx * far * LENGTH, y: label.y + dy * far * LENGTH };
      const steps = Array.from({ length: 12 }, (_, k) => (k + 1) / 12);
      const own = (it: Model): Model => ({ atoms: it.atoms.filter((a) => held.atoms.some((h) => h.id === a.id)), bonds: it.bonds.filter((b) => held.bonds.some((h) => h.id === b.id)) });
      for (const [name, act] of Object.entries(acts)) {
        const p = page(m);
        for (const f of steps) p.g().moveAtoms([{ id: label.id, x: label.x + (to.x - label.x) * f, y: label.y + (to.y - label.y) * f }], "there");
        if (!placedAt(p.model(), label.id, to)) continue;
        const away = saidOf(own(p.model()));
        if (JSON.stringify(away) !== JSON.stringify(said)) crossed++;
        await act(p);
        expect(saidOf(own(p.model())), `${name}, away`).toEqual(away);
        for (const f of steps) p.g().moveAtoms([{ id: label.id, x: to.x + (label.x - to.x) * f, y: to.y + (label.y - to.y) * f }], "back");
        expect(placedAt(p.model(), label.id, label), name).toBe(true);
        expect(saidOf(own(p.model())), `${name} (${dx.toFixed(2)}, ${dy.toFixed(2)}) by ${far}`).toEqual(said);
        // (and by a call, there and back)
        const q = page(m);
        q.g().moveDrawn(new Set([label.id]), { x: to.x - label.x, y: to.y - label.y });
        q.g().moveDrawn(new Set([label.id]), { x: label.x - to.x, y: label.y - to.y });
        if (name === "nothing" && placedAt(q.model(), label.id, label)) expect(saidOf(own(q.model())), `by a call (${dx.toFixed(2)}, ${dy.toFixed(2)}) by ${far}`).toEqual(said);
      }
    }
    // (some of these drags do carry it to where it says the other)
    expect(crossed).toBeGreaterThan(0);
  }, 30_000);

  it.each([
    { smiles: "C/C=N\\N=C/C=C\\C=N\\OC", inside: [3, 4, 5, 6, 7], points: [3, 7] },
    { smiles: "C/C(Cl)=C(/C)CC(F)Cl", inside: [3, 4, 5, 6], points: [3, 6, 6] },
  ])("$smiles: two atoms beside its label that come near each other, or were: the group is not flung off the page", async (s) => {
    const { drawn, held, label } = await heldIn({ ...s, known: "" });
    const known = saidByNumbers(blockOf(drawn));
    expect(saidOf(held)).toEqual(asKnown(known, drawn));
    const seen = async (m: Model, what: string) => {
      expect(larger(m, held, label.id), what).toBeLessThan(4.01);
      expect(larger(m, held, label.id), what).toBeGreaterThan(0.124);
      const file = writeMolfile(m, { version: "V2000" });
      expect(saidByNumbers(writeMolfile(await opened(file))), what).toBe(saidByNumbers(file));
    };
    // (none of them ends on another atom, where nothing tells a side)
    for (const who of held.atoms) for (const [dx, dy] of around(24)) for (const far of [0.65, 0.85, 0.95, 1.35]) {
      const p = page(held);
      p.g().moveAtoms([{ id: who.id, x: who.x + dx * far * LENGTH, y: who.y + dy * far * LENGTH }], "drag");
      await seen(p.model(), `${who.el}${who.id} (${dx.toFixed(2)}, ${dy.toFixed(2)}) by ${far}`);
    }
    for (let some = 1; some < 2 ** held.atoms.length - 1; some++) {
      const p = page(held);
      p.g().turnOver(new Set(held.atoms.filter((_, k) => some & (1 << k)).map((a) => a.id)), "vertical");
      await seen(p.model(), `${some} turned over`);
    }
    const p = page(held);
    await cleanUp(p.store, undefined, { ...CLEAN_UP_DEFAULTS, labels: "kept" });
    await seen(p.model(), "cleaned up");
    expect(saidOf(p.model())).toEqual(asKnown(known, drawn));
  }, measured(2_400));

  it("an atom is not put where the group would say what it said in no way it is tried: nothing moves", async () => {
    // (the methyl of CH3-CH=N-O onto the label that holds N=O's two atoms and stands at the O: no line from the carbon goes between the two)
    const { drawn, held, label } = await heldIn({ smiles: "C/C=N/OC", known: "E", inside: [2, 3], points: [3, 2] });
    const methyl = held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[0].x, a.y - drawn.atoms[0].y) < 0.02)!;
    let stayed = 0;
    for (const [dx, dy] of around(24)) {
      const to = [{ id: methyl.id, x: label.x + 0.05 * dx, y: label.y + 0.05 * dy }];
      const p = page(held);
      const words = p.g().addCaption("words", 0, 9);
      const before = p.doc.getState();
      p.g().moveAtoms(to, "drag", { captions: [{ id: words, x: 5, y: 5 }] });
      const now = p.model();
      expect(larger(now, held, label.id)).toBeGreaterThan(0.124);
      const [q, r] = [page(held), page(held)];
      q.g().moveAtom(methyl.id, to[0].x, to[0].y);
      r.g().turnMolecules3d([], "turn", to);
      expect(q.model()).toEqual(now);
      expect(r.model()).toEqual(now);
      if (now !== held) continue;
      stayed++;
      expect(p.doc.getState()).toBe(before);
      // (turned together with a molecule in 3D: that stays too, as it stood and turned as it was)
      const whole = page(held);
      whole.doc.edit("add", (d) => addMolecule3d(d, { atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 20, y: 0 } }));
      const [view] = whole.g().molecules3d;
      const was = whole.doc.getState();
      whole.g().turnMolecules3d([{ id: view.id, at: { x: 25, y: 3 }, turn: [0, 1, 0, 0] }], "turn", to);
      expect(whole.doc.getState()).toBe(was);
      expect(whole.g().turns3d).toEqual({});
      // (let go there: why is said, once, in the words the same turn of the drawing alone has; let go of a frame that was drawn: nothing)
      const alone = page(held);
      const said = (end: () => void) => {
        useNotices.setState({ notices: [] });
        end();
        return useNotices.getState().notices.map((x) => `${x.title}: ${x.text}`);
      };
      alone.g().moveAtoms(to, "turn-1");
      const words2d = said(() => alone.g().settleMove("turn-1", [methyl.id]));
      expect(words2d).toHaveLength(1);
      expect(words2d[0]).toMatch(/^Not turned so far: /);
      const turnWhole = (moves: { id: number; x: number; y: number }[]) => whole.g().turnMolecules3d([{ id: view.id, at: { x: 20, y: 0 }, turn: [0, 0, 0, 1] }], "turn-1", moves);
      expect(said(() => turnWhole(to))).toEqual([]);
      expect(said(() => whole.g().settleTurn3d("turn-1", [methyl.id]))).toEqual(words2d);
      expect(said(() => whole.g().settleTurn3d("turn-1", [methyl.id]))).toEqual([]);
      turnWhole(to);
      turnWhole([{ id: methyl.id, x: methyl.x, y: methyl.y }]);
      expect(said(() => whole.g().settleTurn3d("turn-1", [methyl.id]))).toEqual([]);
      // (moved by a conversation together with a step: the step goes, and the answer names what did not)
      const talk = page(held);
      talk.doc.edit("add", (d) => ({ ...d, steps: [{ id: 700, kind: "filter", x: 5, y: 5 }] }) as never);
      const scope = { page: true } as const;
      const by = { x: to[0].x - methyl.x, y: to[0].y - methyl.y };
      const plan = planMove(talk.doc.getState(), scope, { ids: [`atom:${methyl.id}`, "step:700"], by });
      if (!plan.ok) throw new Error(JSON.stringify(plan));
      const answer = makeMove(() => talk.doc.getState(), talk.g() as never, scope, plan.plan);
      expect(answer.ok && answer.value).toEqual({ moved: ["step:700"], notMoved: [`atom:${methyl.id}`], by });
      expect(talk.model()).toEqual(held);
      expect(talk.doc.getState().steps).toMatchObject([{ id: 700, x: 5 + by.x, y: 5 + by.y }]);
      // (and the drag goes on from there)
      p.g().moveAtoms([{ id: methyl.id, x: methyl.x + 0.2, y: methyl.y }], "drag");
      expect(saidByNumbers(writeMolfile(p.model()))).toBe("E");
    }
    expect(stayed).toBe(24);
  }, measured(1_450));

  it.each([
    { what: "beside the double bond", smiles: "CCOC(=O)/C=C/c1ccccc1", known: "E", inside: [2, 3, 4], points: [2, 3], about: 5, line: 6 },
    { what: "at its end", smiles: "C/C=N/OC", known: "E", inside: [2, 3], points: [2, 3], about: 1, line: 0 },
    { what: "at its end, a Z one", smiles: "C/C=N\\OC", known: "Z", inside: [2, 3], points: [2, 3], about: 1, line: 0 },
  ])("a label $what left in line with it: neither E nor Z, in every way out - and off that line what the page shows", async (s) => {
    const { drawn, held, label } = await heldIn(s);
    const [about, on] = [s.about, s.line].map((k) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[k].x, a.y - drawn.atoms[k].y) < 0.02)!);
    const far = Math.hypot(label.x - about.x, label.y - about.y);
    const line = Math.atan2(about.y - on.y, about.x - on.x);
    const off = Math.atan2(label.y - about.y, label.x - about.x) - line;
    const [side, whole] = [Math.sign(Math.sin(off)), Math.atan2(Math.sin(off), Math.cos(off))];
    const other = { E: "Z", Z: "E" }[s.known];
    // (degrees off the line, on the side it was: within ten of it a drawing says neither)
    for (const [degrees, known] of [[20, s.known], [14, s.known], [9, ""], [6, ""], [3, ""], [0, ""], [-3, ""], [-9, ""], [-14, other], [-30, other]] as const) {
      const p = page(held);
      for (let k = 1; k <= 6; k++) {
        const t = line + whole + ((side * degrees * Math.PI) / 180 - whole) * (k / 6);
        p.g().moveAtoms([{ id: label.id, x: about.x + far * Math.cos(t), y: about.y + far * Math.sin(t) }], "drag");
      }
      const { key, ...said } = saidOf(p.model());
      expect(said, `${degrees} degrees`).toEqual({ v2000: known, v3000: known, sd: known, expanded: known });
      const flat = s.smiles.replace(/[/\\]/g, "");
      expect(key, `${degrees} degrees`).toBe(keyOf(drawnOf({ smiles: known === s.known ? s.smiles : known ? (s.known === "E" ? s.smiles.replace("=N/", "=N\\").replace("=C/", "=C\\") : s.smiles.replace("\\", "/")) : flat })));
      // (marked so in the files and on the page, not only by places that lie to one side of it by a hair)
      const marked = known ? 0 : 1;
      expect(numbersOf(writeMolfile(p.model(), { version: "V2000" })).bonds.filter((b) => b.neither), `${degrees} degrees`).toHaveLength(marked);
      expect(numbersOf(writeMolfile(p.model(), { version: "V3000" })).bonds.filter((b) => b.neither), `${degrees} degrees`).toHaveLength(marked);
      expect(expanded(p.model()).bonds.filter((b) => b.stereo === "either"), `${degrees} degrees`).toHaveLength(marked);
    }
  });

  it("a group drawn beside it carried across the label's double bond makes the other isomer, as with atoms drawn", async () => {
    for (const [s, other] of [[SEVERAL[0], "Z"], [SEVERAL[1], "E"]] as const) {
      const { held, label } = await heldIn(s);
      const [methyl, carbon] = [0, 1].map((k) => held.atoms.find((a) => a.id === held.atoms[k].id)!);
      const [ux, uy] = [label.x - carbon.x, label.y - carbon.y];
      const along = ((methyl.x - carbon.x) * ux + (methyl.y - carbon.y) * uy) / (ux * ux + uy * uy);
      const p = page(held);
      p.g().moveAtoms([{ id: methyl.id, x: 2 * (carbon.x + along * ux) - methyl.x, y: 2 * (carbon.y + along * uy) - methyl.y }], "drag");
      expect(saidByNumbers(writeMolfile(p.model())), s.smiles).toBe(other);
      expect(saidByNumbers(blockOf(expanded(p.model()))), s.smiles).toBe(other);
      expect(keyOf(p.model()), s.smiles).toBe(keyOf(expanded(p.model())));
    }
    // (with the double bond itself under the label, nothing on the page shows which side of it the group is on)
    const { drawn, held, label } = await heldIn(SEVERAL[3]);
    const [methyl, oxygen] = [held.atoms.find((a) => a.el === "C" && a !== label && held.bonds.some((b) => [b.a, b.b].includes(a.id) && [b.a, b.b].includes(label.id)))!, held.atoms.find((a) => a.el === "O")!];
    const [ux, uy] = [oxygen.x - label.x, oxygen.y - label.y];
    const along = ((methyl.x - label.x) * ux + (methyl.y - label.y) * uy) / (ux * ux + uy * uy);
    const p = page(held);
    p.g().moveAtoms([{ id: methyl.id, x: 2 * (label.x + along * ux) - methyl.x, y: 2 * (label.y + along * uy) - methyl.y }], "drag");
    expect(p.model()).not.toEqual(held);
    expect(saidOf(p.model())).toEqual(asKnown("E", drawn));
  });

  it.each(SEVERAL)("$smiles: Clean-up with labels kept as written says what it said", async (s) => {
    for (const degrees of [0, 45, 180]) {
      const { drawn, held } = await heldIn(s);
      const p = page(held);
      p.g().moveAtoms(turned(held, degrees), "turn");
      await cleanUp(p.store, p.model().atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "kept" });
      expect(saidOf(p.model()), `${degrees}`).toEqual(asKnown(s.known, drawn));
    }
  });

  it.each([
    { smiles: "CC/C(C)=N\\OC", known: "Z", inside: [4, 5], points: [4, 5] },
    { smiles: "CC(C)(C)OC(=O)/N=C/[C@H](C)CC", known: "E R", inside: [8, 9], points: [8, 9, 9] },
    { smiles: "CC(=O)N[C@@H](C)C(=O)N[C@@H](CO)C(=O)OC", known: "S S", inside: [6, 7, 8, 9], points: [6, 9, 9] },
  ])("$smiles, atoms $inside: laid out anew it can be read off, no bond in line with a double one, no atom on another, no wedge but at a centre", async (s) => {
    for (const [degrees, back] of [[0, false], [0, true], [45, false], [90, true], [180, false]] as const) {
      const { drawn, held } = await heldIn(s, back);
      const p = page(held);
      p.g().moveAtoms(turned(held, degrees), "turn");
      await cleanUp(p.store, p.model().atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "kept" });
      expect(saidOf(p.model()), `${degrees}`).toEqual(asKnown(s.known, drawn));
      readOff(expanded(p.model()), `${degrees}`);
    }
  });

  it.each([
    { smiles: "C/C=C/NC(=O)/C=C\\C", groups: [[2, 3, 4, 5, 6]] },
    { smiles: "OCC/C=C\\CCF", groups: [[1, 2, 3], [4, 5, 6]] },
    { smiles: "C/C(=N\\OC)c1ccccc1", groups: [[1, 2, 3]] },
  ])("$smiles, $groups: a part turned over, then laid out anew, it can be read off as well and says what it said", async ({ smiles, groups }) => {
    const drawn = drawnOf({ smiles });
    for (const [degrees, back] of [[0, false], [0, true], [65, false], [65, true]] as const) {
      const places = turned(drawn, degrees);
      const lies: Model = { ...drawn, atoms: drawn.atoms.map((a, k) => ({ ...a, ...places[k] })) };
      const held = await opened(blockOf(lies, groups.map((inside, k) => ({ inside, label: `L${k}`, points: back ? [inside[inside.length - 1], inside[0]] : [inside[0], inside[inside.length - 1]] })), { v3: true }));
      const p = page(held);
      p.g().turnOver(new Set(held.atoms.slice(0, Math.ceil(held.atoms.length / 2)).map((a) => a.id)), "vertical");
      const said = saidOf(p.model());
      await cleanUp(p.store, p.model().atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "kept" });
      expect(saidOf(p.model()), `${degrees} ${back}`).toEqual(said);
      readOff(expanded(p.model()), `${degrees} ${back}`);
    }
  });

  /** That `m` can be read off by its places: at a double bond that says E or Z no bond in line with it and no two to one side of it, no atom on another, no wedge but at a centre. */
  const readOff = (m: Model, what: string) => {
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const beside = (id: number) => m.bonds.filter((b) => b.a === id || b.b === id).map((b) => ({ b, to: at.get(b.a === id ? b.b : b.a)! }));
    const lengths = m.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y));
    expect(Math.min(...lengths), `${what}: the shortest bond`).toBeGreaterThan(0.2 * LENGTH);
    // (of a double bond with something at each end: what E or Z is said of)
    for (const b of m.bonds.filter((x) => x.order === 2 && beside(x.a).length > 1 && beside(x.b).length > 1)) {
      for (const [p1, p2] of [[b.a, b.b], [b.b, b.a]].map((ends) => ends.map((id) => at.get(id)!))) {
        const off = beside(p1.id).filter((x) => x.b !== b).map(({ to }) => {
          const [ux, uy, vx, vy] = [p1.x - p2.x, p1.y - p2.y, to.x - p1.x, to.y - p1.y];
          return (ux * vy - uy * vx) / Math.hypot(ux, uy) / Math.hypot(vx, vy);
        });
        expect(Math.min(...off.map(Math.abs)), `${what}: at ${p1.el}${p1.id}, beside its double bond`).toBeGreaterThan(Math.sin((10 * Math.PI) / 180));
        expect(new Set(off.map(Math.sign)).size, `${what}: at ${p1.el}${p1.id}, to either side of it`).toBe(off.length);
      }
    }
    // (a wedge begins at a carbon with four single bonds, one of them its hydrogen's)
    for (const b of m.bonds.filter((x) => x.stereo === "up" || x.stereo === "down")) {
      const round = beside(b.narrow!);
      expect([at.get(b.narrow!)!.el, round.length, round.every((x) => x.b.order === 1)], `${what}: the wedge at ${b.narrow}`).toEqual(["C", 3, true]);
    }
  };

  // (the neighbour, by its place in the SMILES, turned round the label; or the label round it, its group with it as it lies)
  const FAR: { smiles: string; inside: number[]; points: number[]; also?: { inside: number[]; points: number[] }; moves: "the neighbour" | "the label"; at: number; degrees: number; known: string }[] = [
    // (the centre swung so that its wedged F comes to lie between its two plain bonds, all three on one side of it: the other hand)
    { smiles: "C[C@H](F)OCCl", inside: [3, 4], points: [3, 4], moves: "the neighbour", at: 1, degrees: -100, known: "R" },
    { smiles: "C/C=N/OC", inside: [2, 3], points: [3, 2], moves: "the neighbour", at: 1, degrees: -40, known: "E" },
    { smiles: "C[C@H](F)OCCl", inside: [3, 4], points: [4, 3], moves: "the label", at: 1, degrees: -100, known: "R" },
    { smiles: "CC(=O)N[C@@H](C)C(=O)N[C@@H](CO)C(=O)OC", inside: [6, 7, 8, 9], points: [9, 9, 6], moves: "the label", at: 4, degrees: 150, known: "R S" },
    { smiles: "CC/C(C)=N/OC", inside: [4, 5], points: [4, 5], moves: "the neighbour", at: 2, degrees: -100, known: "" },
    { smiles: "CO/N=C(C)/C=C/CF", inside: [1, 2], points: [1, 2], also: { inside: [3, 4, 5], points: [3, 5] }, moves: "the label", at: 0, degrees: -100, known: "E E" },
    { smiles: "CCC(=NOC)/C=C/CF", inside: [3, 4], points: [3, 4], also: { inside: [6, 7], points: [6, 7] }, moves: "the neighbour", at: 2, degrees: 100, known: "E" },
  ];
  it.each(FAR)("$smiles, atoms $inside: $moves moved by hand, $degrees degrees round the other, says what the atoms drawn do moved so", async (s) => {
    const { drawn, held, label } = await heldIn({ ...s, known: "" });
    const at = (k: number) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[k].x, a.y - drawn.atoms[k].y) < 0.02)!;
    const other = at(s.at);
    const [who, about] = s.moves === "the label" ? [label, other] : [other, label];
    const [cos, sin] = [Math.cos((s.degrees * Math.PI) / 180), Math.sin((s.degrees * Math.PI) / 180)];
    const [x, y] = [who.x - about.x, who.y - about.y];
    const to = { x: about.x + x * cos - y * sin, y: about.y + x * sin + y * cos };
    const going = new Set(s.moves === "the label" ? s.inside : [s.at]);
    const atoms = drawn.atoms.map((a, k) => (going.has(k) ? { ...a, x: a.x + to.x - who.x, y: a.y + to.y - who.y } : a));
    expect(saidByNumbers(blockOf({ ...drawn, atoms }))).toBe(s.known);
    const p = page(held);
    p.g().moveAtoms([{ id: who.id, ...to }], "drag");
    expect(saidByNumbers(writeMolfile(p.model(), { version: "V3000" }))).toBe(s.known);
    expect(saidByNumbers(blockOf(expanded(p.model())))).toBe(s.known);
    // (and with the 3D molecules of a selection turned beside it)
    const q = page(held);
    q.g().turnMolecules3d([], "turn", [{ id: who.id, ...to }]);
    expect(q.model()).toEqual(p.model());
  });

  // (ways an atom is taken, from where it is: over a double bond's line beside a second label, past the end of it, near a ring; and home again)
  const OXIME = { smiles: "CO/N=C(/C)CCO", known: "Z", inside: [3, 4], points: [3, 3], also: { inside: [0, 1, 2], points: [2] } };
  const AMIDE = { smiles: "C/C=C/NC(=O)/C=C/C", known: "E E", inside: [3, 4, 5, 6], points: [6, 3] };
  const RINGED = { smiles: "CO/N=C1/CCCC[C@@H]1C", known: "S Z", inside: [3, 4], points: [3, 3, 4], also: { inside: [6, 7, 8, 9], points: [6, 8] } };
  const HOME: ((typeof SEVERAL)[number] & { also?: Pick<FileGroup, "inside" | "points">; who: string | number; by: [number, number][] })[] = [
    { ...OXIME, who: "Aa", by: [[0.4, -1.3]] },
    { ...OXIME, who: "Aa", by: [[3.6, 2.2], [-2.7, -1.5]] },
    { ...OXIME, who: "Bb", by: [[0.1, -0.8], [-1.2, 3.5]] },
    { ...OXIME, who: 5, by: [[-0.9, 2.2], [3.6, -0.3]] },
    { ...AMIDE, who: "Aa", by: [[4.2, 1.2], [1.2, -0.1]] },
    { ...AMIDE, who: 2, by: [[-3.8, -1.9], [0.8, 2]] },
    { ...RINGED, who: "Aa", by: [[-0.1, 0.6]] },
    { ...RINGED, who: "Bb", by: [[1.2, -2.5], [0.4, -2.4]] },
    { ...RINGED, who: 2, by: [[-1, -1.5], [1.1, -4]] },
  ];
  it.each(HOME)("$smiles, atoms $inside: $who taken by $by and home again, in steps or at once, says what it said", async (s) => {
    const { drawn, held } = await heldIn(s);
    const who = held.atoms.find((a) => (typeof s.who === "string" ? a.el === s.who : Math.hypot(a.x - drawn.atoms[s.who].x, a.y - drawn.atoms[s.who].y) < 0.02))!;
    const said = saidOf(held);
    expect(said.v3000).toBe(s.known);
    const to = (x: number, y: number) => [{ id: who.id, x: who.x + x, y: who.y + y }];
    const p = page(held);
    let last: [number, number] = [0, 0];
    const go = (on: Page, [x, y]: [number, number], steps: number) => {
      for (let k = 1; k <= steps; k++) on.g().moveAtoms(to(last[0] + ((x - last[0]) * k) / steps, last[1] + ((y - last[1]) * k) / steps), "drag");
    };
    for (const next of s.by) {
      go(p, next, 5);
      last = next;
    }
    // (the page opened again, so that nothing is known of the way it came)
    const [q, r] = [page(structuredClone(p.model())), page(structuredClone(p.model()))];
    go(p, [0, 0], 5);
    go(q, [0, 0], 1);
    r.g().turnMolecules3d([], "turn", to(0, 0));
    for (const [how, m] of [["in steps", p.model()], ["at once", q.model()], ["beside a 3D molecule turned", r.model()]] as const) {
      expect(placesOf(m), how).toEqual(placesOf(held));
      expect(saidOf(m), how).toEqual(said);
    }
  });

  it("in line with its double bond no reader says E or Z, by whatever way it came there, and the page marks it; off the line it says so again, and home as it was", async () => {
    const { held, label } = await heldIn(OXIME);
    const c = held.atoms.find((a) => a.el === "C" && held.bonds.some((b) => [b.a, b.b].includes(label.id) && [b.a, b.b].includes(a.id)))!;
    const turned = (degrees: number) => {
      const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      const [x, y] = [label.x - c.x, label.y - c.y];
      return [{ id: label.id, x: c.x + x * cos - y * sin, y: c.y + x * sin + y * cos }];
    };
    for (const line of [[-150], [-145, -152], [-150, -150.5, -146]]) {
      const p = page(held);
      for (const degrees of line) {
        p.g().moveAtoms(turned(degrees), "drag");
        saysNeither(p.model(), doubleOf(held), `${degrees}`);
      }
      p.g().moveAtoms(turned(-180), "drag");
      expect(saidOf(p.model()).v3000).toBe("E");
      expect(unsureOf(p.model()).bonds.size).toBe(0);
      for (const degrees of [...line].reverse()) p.g().moveAtoms(turned(degrees), "drag");
      saysNeither(p.model(), doubleOf(held), "on the way back");
      p.g().moveAtoms(turned(0), "drag");
      expect(saidOf(p.model())).toEqual(saidOf(held));
      expect(p.model().bonds).toEqual(held.bonds);
    }
  });

  // (the double bond's other atom, by its place in the SMILES, turned round the label until the ethyl is in line with it and that atom's own
  //  group is over the line, or the label turned round it until the ethyl lies back along the double bond, from the side it was on: only the
  //  methyl under the label tells the side of that end still)
  it.each([
    { smiles: "CC/C(C)=N/OC", moves: "the neighbour", degrees: 60 },
    { smiles: "CC/C(C)=C/CC", moves: "the neighbour", degrees: 60 },
    { smiles: "CC/C(C)=N/OC", moves: "the label", degrees: -150 },
  ])("$smiles, C and CH3 under one label: $moves turned $degrees degrees round the other says neither by one step and by many, and E or Z by the side it goes on to", async ({ smiles, moves, degrees }) => {
    const { drawn, held, label } = await heldIn({ smiles, known: "E", inside: [2, 3], points: [2, 2] });
    expect(saidOf(held).v3000).toBe("E");
    const far = held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[4].x, a.y - drawn.atoms[4].y) < 0.02)!;
    const [who, about] = moves === "the label" ? [label, far] : [far, label];
    const turned = (by: number) => {
      const [cos, sin] = [Math.cos((by * Math.PI) / 180), Math.sin((by * Math.PI) / 180)];
      const [x, y] = [who.x - about.x, who.y - about.y];
      return { x: about.x + x * cos - y * sin, y: about.y + x * sin + y * cos };
    };
    const to = turned(degrees);
    if (moves === "the neighbour") expect(saidByNumbers(blockOf({ ...drawn, atoms: drawn.atoms.map((a, k) => (k === 4 ? { ...a, ...to } : a)) }))).toBe("Z");
    for (const steps of [[1], [2 / 3, 1], [1 / 6, 1], Array.from({ length: Math.abs(degrees) / 5 }, (_, k) => (5 * (k + 1)) / Math.abs(degrees))]) {
      const p = page(held);
      for (const k of steps) p.g().moveAtoms([{ id: who.id, ...turned(degrees * k) }], "drag");
      expect(placedAt(p.model(), who.id, to), `${steps.length} steps`).toBe(true);
      saysNeither(p.model(), doubleOf(held), `${steps.length} steps`);
      // (over the line, both ends have changed sides: the isomer it was - the same gone there straight)
      for (const on of [1.3, 0]) {
        const [q, straight] = [page(structuredClone(p.model())), page(held)];
        for (const r of [q, straight]) r.g().moveAtoms([{ id: who.id, ...turned(degrees * on) }], "drag");
        expect(saidOf(q.model()).v3000, `${steps.length} steps, on to ${on}`).toBe("E");
        expect(saidOf(q.model())).toEqual(saidOf(straight.model()));
        expect(unsureOf(q.model()).bonds.size).toBe(0);
      }
      p.g().moveAtoms([{ id: who.id, x: who.x, y: who.y }], "back");
      expect(saidOf(p.model())).toEqual(saidOf(held));
    }
  });

  it("a page that has two bonds of a centre in line as it is opened: taken away and home again it says neither hand, and never the other", async () => {
    const { drawn, held, label } = await heldIn({ smiles: "CC[C@H](C)Oc1ccccc1", known: "S", inside: [4, 5, 6], points: [6, 5, 4] });
    expect(saidOf(held)).toEqual(asKnown("S", drawn));
    for (const [x, y] of [[1.9, 3.7], [-0.7, 0.7], [-2.3, 0.1], [2, -2]]) {
      const p = page(held);
      for (const far of [0.2, 0.4, 0.6, 0.8, 1, 0.8, 0.6, 0.4, 0.2, 0]) p.g().moveAtoms([{ id: label.id, x: label.x + x * far, y: label.y + y * far }], "drag");
      expect(placesOf(p.model())).toEqual(placesOf(held));
      const { v2000, v3000, sd, expanded: drawnOut } = saidOf(p.model());
      expect([v2000, v3000, sd, drawnOut], `${x}, ${y}`).toEqual(["", "", "", ""]);
    }
  });

  it("a neighbour turned round its label until both its groups go to one side of the double bond: told by the one off its line, else neither, and back again as it was", async () => {
    // (the ethyl is left on the one side and the methyl comes over to it, or the other way: the label's end shows no side of its own, and keeps the group's)
    const { drawn, held, label } = await heldIn({ smiles: "CC/C(C)=N/OC", known: "E", inside: [4, 5], points: [4, 5] });
    const c = held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[2].x, a.y - drawn.atoms[2].y) < 0.02)!;
    for (const [degrees, known] of [[-155, "Z"], [-150, "Z"], [-145, "Z"], [-135, "Z"], [-120, "Z"], [-100, ""], [-60, ""], [60, ""], [100, ""], [120, "Z"], [135, "Z"], [150, "Z"], [170, "Z"]] as const) {
      const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      const [x, y] = [c.x - label.x, c.y - label.y];
      const p = page(held);
      p.g().moveAtoms([{ id: c.id, x: label.x + x * cos - y * sin, y: label.y + x * sin + y * cos }], "drag");
      const files = [writeMolfile(p.model(), { version: "V3000" }), writeMolfile(p.model(), { version: "V2000" }), blockOf(expanded(p.model()))];
      expect(files.map(saidByNumbers), `${degrees}`).toEqual([known, known, known]);
      // (marked as of neither in the file, whose places alone another program would read)
      if (!known) expect(files.map((f) => numbersOf(f).bonds.filter((b) => b.neither).length), `${degrees}`).toEqual([1, 1, 1]);
      p.g().moveAtoms([{ id: c.id, x: c.x, y: c.y }], "drag");
      expect(saidOf(p.model()), `${degrees} and back`).toEqual(asKnown("E", drawn));
    }
  });

  it("two double bonds out of one label, the places at one of them given the other way round: both say what they said", async () => {
    for (const [smiles, known] of [["C/C=N/CC/N=C/C", "E E"], ["C/C=N\\CC/N=C/C", "E Z"], ["C/C=C/CC/C=C/C", "E E"]] as const) {
      for (const back of [false, true]) {
        const { drawn, held, label } = await heldIn({ smiles, known, inside: [2, 3, 4, 5], points: [2, 5] }, back);
        for (const end of [[1, 0], [6, 7]]) {
          const [carbon, methyl] = end.map((k) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[k].x, a.y - drawn.atoms[k].y) < 0.02)!);
          const [ux, uy, vx, vy] = [label.x - carbon.x, label.y - carbon.y, methyl.x - carbon.x, methyl.y - carbon.y];
          const along = (2 * (vx * ux + vy * uy)) / (ux * ux + uy * uy);
          const places = held.atoms.map((a) => (a === methyl ? { id: a.id, x: carbon.x + along * ux - vx, y: carbon.y + along * uy - vy } : { id: a.id, x: a.x, y: a.y }));
          const laid = relayout({ ...emptyWorkspaceDocument(), model: held, nextId: 1000 }, { atoms: places, bonds: [] }).model;
          expect(saidOf(laid), `${smiles} ${back ? "back " : ""}${end}`).toEqual(asKnown(known, drawn));
        }
      }
    }
  });

  it("a double bond that leaves its label from another atom than the label stands at: what is at its far end moved says what the atoms drawn do", async () => {
    for (const s of [
      { smiles: "FC/C=N/N=C/CCl", known: "E E", inside: [2, 3, 4], points: [2, 4], moved: 5 },
      { smiles: "C/C=C/NC(=O)/C=C/C", known: "E E", inside: [2, 3, 4], points: [3, 2, 4], moved: 1 },
      // (the page has the ethyl on one side of the double bond as it draws it, the atoms on the other)
      { smiles: "CC/C(CF)=N/OC", known: "Z", inside: [2, 3], points: [3, 2, 2], moved: 5 },
      { smiles: "CC/C(CF)=N\\OC", known: "E", inside: [2, 3], points: [3, 2, 2], moved: 5 },
    ]) {
      const { drawn, held, label } = await heldIn(s);
      const other = drawn.atoms[s.moved];
      const by = held.atoms.find((a) => Math.hypot(a.x - other.x, a.y - other.y) < 0.02)!;
      let same = 0;
      for (const degrees of [-60, -30, -15, 15, 30, 60]) {
        const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
        const [x, y] = [by.x - label.x, by.y - label.y];
        const to = { x: label.x + x * cos - y * sin, y: label.y + x * sin + y * cos };
        const atoms: Model = { ...drawn, atoms: drawn.atoms.map((a) => (a === other ? { ...a, ...to } : a)) };
        if (saidByNumbers(blockOf(atoms)) !== s.known) continue;
        same++;
        const p = page(held);
        p.g().moveAtoms([{ id: by.id, ...to }], "drag");
        expect(saidOf(p.model()), `${s.smiles} ${degrees}`).toEqual(asKnown(s.known, drawn));
      }
      expect(same, s.smiles).toBeGreaterThan(1);
    }
  });

  // (the label at the O or the second N, or at the far end of the ring: the double bond goes into another atom of the group, which the
  //  page shows nothing of - what it shows is the next bond at its other end, in line with it)
  it.each([
    { smiles: "C/C=N/OC", known: "E", inside: [2, 3], points: [3, 2], moved: 0, end: 1 },
    { smiles: "CC/C=N/NC", known: "E", inside: [3, 4], points: [4, 3], moved: 1, end: 2 },
    { smiles: "C/C=C/C1CCC(C)CC1", known: "E", inside: [2, 3, 4, 5, 6, 8, 9], points: [6, 2], moved: 0, end: 1 },
  ])("$smiles, its double bond into another atom of the group than the label stands at: a bond in line with it leaves it neither, marked, and off the line it says what it said", async ({ moved, end, ...s }) => {
    const { drawn, held, label } = await heldIn(s);
    const [by, at] = [moved, end].map((i) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[i].x, a.y - drawn.atoms[i].y) < 0.02)!);
    const line = Math.atan2(at.y - label.y, at.x - label.x);
    const far = Math.hypot(by.x - at.x, by.y - at.y);
    const off = (degrees: number) => [{ id: by.id, x: at.x + far * Math.cos(line + (degrees * Math.PI) / 180), y: at.y + far * Math.sin(line + (degrees * Math.PI) / 180) }];
    const bond = doubleOf(held);
    for (const way of [[0], [8, 3, 0, -3, -8], [-9, 9]]) {
      const p = page(held);
      for (const degrees of way) {
        p.g().moveAtoms(off(degrees), "drag");
        saysNeither(p.model(), bond, `${degrees} degrees off the line`);
      }
      const [copied, saved] = [page(readDrawn(JSON.parse(recordText(p.model())))! as Model), page({ atoms: [], bonds: [] })];
      saved.g().openWorkspace(readWorkspace(workspaceText(p.g()))!, true);
      for (const q of [copied, saved]) saysNeither(q.model(), doubleOf(q.model()), "copied, and saved and opened");
      p.g().turnOver(everyId(p.model()), "vertical");
      saysNeither(p.model(), bond, "turned over");
      p.g().turnOver(everyId(p.model()), "vertical");
      for (const degrees of [30, -30, 0, 60]) p.g().moveAtoms(off(degrees), "drag");
      expect(saidOf(p.model()).v3000).toBe(s.known);
      p.g().moveAtoms([{ id: by.id, x: by.x, y: by.y }], "drag");
      expect(saidOf(p.model())).toEqual(asKnown(s.known, drawn));
      expect(p.model().bonds).toEqual(held.bonds);
    }
  });

  it("two bonded to each other: turned, turned over, and drawn out one after the other in either order", async () => {
    const pairs: { smiles: string; known: string; groups: FileGroup[] }[] = [
      { smiles: "CC(=O)N[C@@H](C)C(=O)N[C@@H](CO)C(=O)OC", known: "S S", groups: [{ inside: [3, 4, 5, 6, 7], label: "Ala", points: [3, 6] }, { inside: [8, 9, 10, 11, 12, 13], label: "Ser", points: [8, 12] }] },
      { smiles: "C/C=N\\N(C)C(=O)CC", known: "Z", groups: [{ inside: [0, 1], label: "CHMe", points: [1] }, { inside: [2, 3, 5, 6], label: "NNCO", points: [2, 3, 5] }] },
      { smiles: "C/C=C/C(=O)N/N=C/C", known: "E E", groups: [{ inside: [2, 3, 4], label: "CHCO", points: [2, 3] }, { inside: [5, 6], label: "NHN", points: [5, 6] }] },
    ];
    for (const { smiles, known, groups } of pairs) {
      const drawn = drawnOf({ smiles });
      for (const back of [false, true]) {
        const held = await opened(blockOf(drawn, groups.map((g) => ({ ...g, points: back ? [...g.points!].reverse() : g.points })), { v3: true }));
        const labels = held.atoms.filter((a) => a.abbrev).map((a) => a.id);
        expect(labels).toHaveLength(2);
        for (const over of [false, true]) {
          for (const degrees of [0, 75, 180, 255]) {
            const p = page(held);
            if (over) p.g().turnOver(everyId(held), "vertical");
            p.g().moveAtoms(turned(p.model(), degrees), "turn");
            const what = `${smiles} ${back ? "back " : ""}${over ? "over " : ""}${degrees}`;
            expect(saidOf(p.model()), what).toEqual(asKnown(known, drawn));
            for (const order of [labels, [...labels].reverse()]) {
              let now = p.model();
              for (const id of order) {
                now = expandAbbreviation({ ...emptyWorkspaceDocument(), model: now, nextId: 9000 + 100 * id }, id).model;
                expect(saidOf(now), `${what}, ${id} drawn out`).toEqual(asKnown(known, drawn));
              }
            }
          }
        }
      }
    }
  });
});

describe("labels bonded to each other, as a file has them contracted", () => {
  // (HO-CH2-label=label-CH2-F and longer: the groups by the places in the SMILES, and what the structure is known to say)
  const CHAINS: [string, string, number[][]][] = [
    ["OCC/C=C\\CCF", "Z", [[2, 3], [4, 5]]],
    ["OCC/C=C\\CCF", "Z", [[1, 2, 3], [4, 5, 6]]],
    ["OCC/C=C/CCF", "E", [[1, 2, 3], [4, 5, 6]]],
    ["OCC/C(C)=N\\OCF", "Z", [[1, 2, 3, 4], [5, 6, 7]]],
    ["OCC/C=N/N=C/CCF", "E E", [[1, 2, 3], [4, 5], [6, 7, 8]]],
    ["OCC/C=C/C=C\\C=C/CCF", "E Z Z", [[1, 2, 3], [4, 5], [6, 7], [8, 9, 10]]],
    ["OC[C@H](C)O[C@@H](C)C(=O)OC", "S S", [[1, 2, 3], [4, 5, 6, 7, 8]]],
  ];

  it.each(CHAINS)("%s, %s, %j: opened, cleaned up and drawn out label by label", async (smiles, known, groups) => {
    const drawn = drawnOf({ smiles });
    for (const degrees of [0, 50, 160, 290]) {
      for (const back of [false, true]) {
        const at = turned(drawn, degrees);
        const page0: Model = { ...drawn, atoms: drawn.atoms.map((a, k) => ({ ...a, x: at[k].x, y: at[k].y })) };
        // (every atom with a bond out of its group a point it is attached by, in either order)
        const out = (inside: number[]) => {
          const ids = new Set(inside.map((i) => page0.atoms[i].id));
          const points = inside.filter((i) => page0.bonds.some((b) => ids.has(b.a) !== ids.has(b.b) && (b.a === page0.atoms[i].id || b.b === page0.atoms[i].id)));
          return back ? points.reverse() : points;
        };
        const held = await opened(blockOf(page0, groups.map((inside, k) => ({ inside, label: `L${k}`, points: out(inside) })), { v3: true }));
        const labels = held.atoms.filter((a) => a.abbrev).map((a) => a.id);
        expect(labels).toHaveLength(groups.length);
        for (const act of ["opened", "auto", "kept"] as const) {
          const p = page(held);
          if (act !== "opened") await cleanUp(p.store, p.model().atoms[0].id, { ...CLEAN_UP_DEFAULTS, labels: act });
          const what = `${act} at ${degrees}${back ? ", back" : ""}`;
          expect(saidOf(p.model()), what).toEqual(asKnown(known, drawn));
          let now = p.model();
          for (const id of labels.filter((x) => now.atoms.some((a) => a.id === x && a.abbrev))) {
            now = expandAbbreviation({ ...emptyWorkspaceDocument(), model: now, nextId: 9000 + 100 * id }, id).model;
            expect(saidOf(now), `${what}, ${id} drawn out`).toEqual(asKnown(known, drawn));
          }
        }
      }
    }
  }, measured(1_450));

  // (the second label stands where its group is bonded to the atom beyond: the first one's bond goes on to an atom that lies elsewhere)
  it.each([
    ["C/C=C/C(=O)OC", [[0, 1, 2], [3, 4, 5]], [[2], [5, 3]]],
    ["CO/N=C/CCF", [[0, 1, 2, 3], [4, 5]], [[3], [5, 4]]],
    ["FC/C=C/COC", [[0, 1, 2, 3], [4, 5]], [[3], [5, 4]]],
  ])("%s: what the first says holds as the second, which its bond goes on into, turns", async (smiles, inside, points) => {
    const drawn = drawnOf({ smiles });
    const held = await opened(blockOf(drawn, inside.map((g, k) => ({ inside: g, label: `L${k}`, points: points[k] })), { v3: true, bonds: "back" }));
    const key = keyOf(drawn);
    expect(keyOf(held)).toBe(key);
    const [first, second] = ["L0", "L1"].map((el) => held.atoms.find((a) => a.el === el)!);
    const beyond = held.atoms.find((a) => !a.abbrev)!;
    let other = 0;
    for (const [x, pivot] of [[second, first], [first, second], [beyond, second], [second, beyond]]) {
      for (const way of [1, -1]) {
        const p = page(held);
        for (let degrees = 5; degrees <= 120; degrees += 5) {
          const t = (way * degrees * Math.PI) / 180;
          const at = { x: pivot.x + (x.x - pivot.x) * Math.cos(t) - (x.y - pivot.y) * Math.sin(t), y: pivot.y + (x.x - pivot.x) * Math.sin(t) + (x.y - pivot.y) * Math.cos(t) };
          p.store.getState().moveAtoms([{ id: x.id, ...at }], "drag");
          expect(keyOf(p.model()), `${x.el} about ${pivot.el} by ${way * degrees}`).toBe(key);
          // (and of a drawing made otherwise: the guard speaks where it says another, and what is made of it says the same)
          const moved: Model = { ...held, atoms: held.atoms.map((a) => (a === x ? { ...a, ...at } : a)) };
          if (keyOf(moved) === key) continue;
          other++;
          expect(heldSaysOther(held, moved), `${x.el} about ${pivot.el} by ${way * degrees}`).toBe(true);
          expect(keyOf(heldSaying(held, moved)), `${x.el} about ${pivot.el} by ${way * degrees}`).toBe(key);
        }
      }
    }
    expect(other).toBeGreaterThan(9);
  });

  it("drawn out where others lie in its way, a group on a double bond to another label is not turned to the other side of it", async () => {
    for (const [smiles, known, which] of [["CC/N=N/CC", "E", 0], ["CC/N=N\\CC", "Z", 0], ["CC/N=N\\CC", "Z", 1], ["OCC/C=C\\CCF", "Z", 1], ["OC(C)/C=C/C(C)F", "E", 0], ["OC(C)/C=C/C(C)F", "E", 1]] as const) {
      const drawn = drawnOf({ smiles });
      const half = drawn.atoms.length / 2;
      const groups = [0, half].map((from) => ({ inside: Array.from({ length: half }, (_, k) => from + k), label: `L${from}` }));
      const held = await opened(blockOf(drawn, groups, { v3: true }));
      const label = held.atoms.filter((a) => a.abbrev)[which];
      // (a carbon of its own on each place the group would lie on but the bond's end)
      const inWay = label.abbrev!.atoms.flatMap((x, k) => (Math.hypot(x.x, x.y) < 1e-6 ? [] : [{ id: 500 + k, el: "C", r: label.r, x: label.x + x.x, y: label.y + x.y }]));
      expect(inWay.length).toBeGreaterThan(1);
      const out = expandAbbreviation({ ...emptyWorkspaceDocument(), model: { ...held, atoms: [...held.atoms, ...inWay] }, nextId: 1000 }, label.id).model;
      expect(saidByNumbers(writeMolfile({ ...out, atoms: out.atoms.filter((a) => a.id < 500 || a.id >= 1000) }, { version: "V3000" })), `${smiles}, label ${which}`).toBe(known);
    }
  });

  it("four in a chain, any of them turned over about its bond: all say again what they said", async () => {
    const [smiles, known, groups] = CHAINS[5];
    const drawn = drawnOf({ smiles });
    const points = [[3, 1], [5, 4], [7, 6], [10, 8]];
    const held = await opened(blockOf(drawn, groups.map((inside, k) => ({ inside, label: `L${k}`, points: points[k] })), { v3: true }));
    const labels = held.atoms.filter((a) => a.abbrev).map((a) => a.id);
    for (let some = 1; some < 16; some++) {
      const atoms = held.atoms.map((a) => {
        const k = labels.indexOf(a.id);
        if (k < 0 || !(some & (1 << k))) return a;
        const t = a.abbrev!.toward!;
        const over = a.abbrev!.atoms.map((x) => {
          const along = (2 * (x.x * t.x + x.y * t.y)) / (t.x * t.x + t.y * t.y);
          return { ...x, x: along * t.x - x.x, y: along * t.y - x.y };
        });
        return { ...a, abbrev: { ...a.abbrev!, atoms: over } };
      });
      expect(saidOf(heldSaying(held, { ...held, atoms })), `${some}`).toEqual(asKnown(known, drawn));
    }
  });

  it("which way a label's bonds go out is read by one function wherever a group is drawn out or put under its label", () => {
    const files = (readdirSync("src", { recursive: true }) as string[]).map((f) => `/src/${f.replace(/\\/g, "/")}`).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    const sources = new Map(files.map((f) => [f, readFileSync(f.slice(1), "utf8")]));
    const uses = (what: RegExp) => files.filter((f) => what.test(sources.get(f)!)).sort();
    const drawing = uses(/\bheldAsItLies\(|\bcontractAbbreviations\(/);
    expect(drawing).toEqual([
      "/src/lib/chem/labelRead.ts",
      "/src/lib/chem/writtenOut.ts",
      "/src/ui/features/Workspace/chem/heldGroup.ts",
      "/src/ui/features/Workspace/chem/identityOf.ts",
      "/src/ui/features/Workspace/chem/labelsWritten.ts",
      "/src/ui/features/Workspace/utils/labelMarks.ts",
      "/src/utils/importers.ts",
    ]);
    // (and what a label says on its bonds is read from the same; one typed in the Quick Add field has none yet, what lays one out is given them, and what the charge keys write is read as on one bond, by itself)
    expect(uses(/\bstandingBeside\(/)).toEqual(expect.arrayContaining(drawing));
    expect(uses(/\bstandingBeside\(/)).toEqual(expect.arrayContaining(uses(/\blabel(?:Read|OnBonds)\(/).filter((f) => !f.endsWith("/labelOutward.ts") && !f.endsWith("/namedArriving.ts") && !f.endsWith("/abbreviationPlace.ts") && !f.endsWith("/chargedLabel.ts"))));
    expect(uses(/\.map\(standingBeside\)/)).toEqual(["/src/ui/features/Workspace/chem/labelOutward.ts"]);
  });
});

/**
 * Every act on a page with labels, and its own opposite: at the end each way out says what it said at the start, and an act taken back by
 * Undo leaves the page as it was. An act refused leaves it too. The parts, angles and ways moved are drawn from a fixed seed.
 */
describe("an act and its opposite, on every kind of page with labels", () => {
  const PAGES: [string, string, number[][]][] = [
    ["one label at a double bond", "CC/C(C)=C(/C)CC", [[2, 3]]],
    ["one label at a double bond", "CCO/N=C(/C)CC", [[4, 5]]],
    ["two labels at one double bond", "CC/C(C)=C(/C)CC", [[2, 3], [4, 5]]],
    ["two labels at one double bond", "CC/C(F)=C(/F)CC", [[2, 3], [4, 5]]],
    ["one label at a double bond, one beside it", "CCO/N=C(/C)CC", [[1, 2], [4, 5]]],
    ["labels beside both ends of a double bond", "COC/C=C/COC", [[1, 2], [5, 6]]],
    ["a label at a centre", "FC[C@H](C)OCC", [[2, 3]]],
    ["a label beside a centre", "FC[C@H](C)OCC", [[4, 5, 6]]],
    ["three labels in a chain", "OCC/C=N/N=C/CCF", [[1, 2, 3], [4, 5], [6, 7, 8]]],
    ["three labels in a chain", "OC[C@H](C)/C=C/CCF", [[2, 3], [4], [5, 6]]],
  ];
  const says = (m: Model) => [keyOf(m), saidByNumbers(writeMolfile(m))];
  const waysOut = (m: Model, id: number) => m.bonds.filter((x) => x.a === id || x.b === id).length;
  type By = { angle: number; x: number; y: number };
  type Act = (p: Page, atoms: ReadonlySet<number>, by: By, was: Model) => unknown;
  const scope = { page: true } as const;
  const byTalk = (p: Page, atoms: ReadonlySet<number>, x: number, y: number) => {
    const plan = planMove(p.doc.getState(), scope, { ids: [...atoms].map((id) => `atom:${id}`), by: { x, y } });
    if (plan.ok) makeMove(() => p.doc.getState(), p.g() as never, scope, plan.plan);
  };
  const over = (axis: "vertical" | "horizontal"): [Act, Act] => [(p, atoms) => p.g().turnOver(atoms, axis), (p, atoms) => p.g().turnOver(atoms, axis)];
  // (about the middle it was turned about: the turned part's own middle may lie elsewhere)
  const turnedBack: Act = (p, atoms, _, was) => p.g().moveAtoms(was.atoms.filter((a) => atoms.has(a.id)).map(({ id, x, y }) => ({ id, x, y })), "turned back");
  const PART: [string, Act, Act][] = [
    ["turned over left to right", ...over("vertical")],
    ["turned over top to bottom", ...over("horizontal")],
    ["turned by the handle", (p, atoms, by) => p.g().turnDrawn(atoms, by.angle), turnedBack],
    ["turned by 90 degrees", (p, atoms) => p.g().turnDrawn(atoms, Math.PI / 2), turnedBack],
    ["moved by hand", (p, atoms, by) => p.g().moveDrawn(atoms, by), (p, atoms, by) => p.g().moveDrawn(atoms, { x: -by.x, y: -by.y })],
    ["moved by a conversation", (p, atoms, by) => byTalk(p, atoms, by.x, by.y), (p, atoms, by) => byTalk(p, atoms, -by.x, -by.y)],
  ];
  const cleaned = (p: Page) => cleanUp(p.store, p.model().atoms[0].id, CLEAN_UP_DEFAULTS).then(() => undefined, () => undefined);
  const WHOLE: [string, (p: Page) => unknown][] = [
    ["cleaned up twice", async (p) => (await cleaned(p), await cleaned(p))],
    ["copied and pasted", (p) => page(readDrawn(JSON.parse(recordText(p.model())))! as Model)],
    ["saved and opened", (p) => {
      const again = page({ atoms: [], bonds: [] });
      again.g().openWorkspace(readWorkspace(workspaceText(p.g()))!, true);
      return again;
    }],
    ["an end put under a label and drawn out again", (p) => {
      const known = says(p.model());
      const end = p.model().atoms.find((a) => !a.abbrev && waysOut(p.model(), a.id) === 1)!.id;
      p.g().contractToAbbreviation(new Set([end]), "L9");
      expect(p.model().atoms.find((a) => a.id === end)!.abbrev).toBeDefined();
      expect(says(p.model())).toEqual(known);
      p.g().expandAbbreviation(end);
    }],
    ["each label with one bond drawn out and its group put under it again", (p) => {
      const known = says(p.model());
      for (const label of p.model().atoms.filter((a) => a.abbrev && waysOut(p.model(), a.id) === 1)) {
        const others = new Set(p.model().atoms.flatMap((a) => (a === label ? [] : [a.id])));
        p.g().expandAbbreviation(label.id);
        expect(says(p.model())).toEqual(known);
        p.g().contractToAbbreviation(new Set(p.model().atoms.flatMap((a) => (others.has(a.id) ? [] : [a.id]))), label.el);
        expect(p.model().atoms).toHaveLength(others.size + 1);
      }
    }],
  ];

  it.each(PAGES)("%s: %s, %j", async (_, smiles, groups) => {
    let seed = 4711;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const drawn = drawnOf({ smiles });
    const points = (inside: number[]) => {
      const ids = new Set(inside.map((i) => drawn.atoms[i].id));
      return inside.filter((i) => drawn.bonds.some((b) => ids.has(b.a) !== ids.has(b.b) && (b.a === drawn.atoms[i].id || b.b === drawn.atoms[i].id)));
    };
    const file = await opened(blockOf(drawn, groups.map((inside, k) => ({ inside, label: `L${k}`, points: points(inside) })), { v3: true }));
    const neat = page(file);
    await cleaned(neat);
    const known = says(file);
    let [made, refused] = [0, 0];
    expect(known).toEqual([keyOf(drawn), saidByNumbers(blockOf(drawn))]);
    const pages: [string, Model, string[]][] = [["as opened", file, known], ["cleaned up", neat.model(), known]];
    if (file.bonds.some((b) => b.order === 2)) {
      const { model, bond } = leftInLineOf(file, 4);
      // (the chain's double bonds go into other atoms than the labels stand at: the page shows nothing of where, and they say what they said)
      const goesElsewhere = smiles === "OCC/C=N/N=C/CCF";
      expect([...unsureOf(model).bonds]).toEqual(goesElsewhere ? [] : [bond]);
      expect(saidByNumbers(writeMolfile(model))).toBe(goesElsewhere ? known[1] : known[1].split(" ").filter((x) => x === "R" || x === "S").join(" "));
      pages.push(["left in line by a drag", model, says(model)]);
    }
    for (const [at, held, known] of pages) {
      for (const [name, act] of WHOLE) {
        const p = page(held);
        const made = await act(p);
        expect(says(made ? (made as Page).model() : p.model()), `${at}, ${name}`).toEqual(known);
      }
      const ids = held.atoms.map((a) => a.id);
      // (fewer on the page in line, for the time they take)
      for (let k = 0; k < (at === "left in line by a drag" ? 6 : 16); k++) {
        // (about half of the atoms, never none nor all)
        const some = ids.filter(() => next() < 0.5);
        const atoms = new Set(some.length % ids.length ? some : [ids[k % ids.length]]);
        const by = { angle: (next() - 0.5) * 2 * Math.PI, x: (next() - 0.5) * 5, y: (next() - 0.5) * 5 };
        for (const [name, act, opposite] of PART) {
          const p = page(held);
          const what = `${at}, ${[...atoms]} ${name}, ${JSON.stringify(by)}`;
          act(p, atoms, by, held);
          const once = p.model();
          // (refused, where a group could say it in no place)
          if (once === held) continue;
          made++;
          opposite(p, atoms, by, held);
          // (from a page in line the way back may be one a group could say it in no place: refused, and the page as it was)
          if (p.model() === once && at === "left in line by a drag") {
            refused++;
            continue;
          }
          expect(says(p.model()), `${what}, and back`).toEqual(known);
          p.doc.undo();
          expect(p.model(), `${what}, and back undone`).toEqual(once);
          p.doc.undo();
          expect(p.model(), `${what}, undone`).toEqual(held);
        }
      }
    }
    expect(made).toBeGreaterThan(140);
    expect(refused).toBeLessThan(made / 10);
  }, 60_000);
});

/** A part turned over that a group under a label could then not say what it said in any place (./heldGroup `heldTurnedSaying`): not made, and said. */
describe("a part of a structure not turned over for a group under a label", () => {
  const opens = async (smiles: string, groups: number[][]) => {
    const drawn = drawnOf({ smiles });
    const points = (inside: number[]) => {
      const ids = new Set(inside.map((i) => drawn.atoms[i].id));
      return inside.filter((i) => drawn.bonds.some((b) => ids.has(b.a) !== ids.has(b.b) && (b.a === drawn.atoms[i].id || b.b === drawn.atoms[i].id)));
    };
    return opened(blockOf(drawn, groups.map((inside, k) => ({ inside, label: `L${k}`, points: points(inside) })), { v3: true }));
  };
  const over = (m: Model, atoms: ReadonlySet<number>, axis: "vertical" | "horizontal") => {
    const p = page(m);
    useNotices.setState({ notices: [] });
    p.store.setState({ sel: { atoms: new Set(atoms), bonds: new Set(m.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id)) } });
    p.g().turnSelectionOver(axis);
    return { p, told: useNotices.getState().notices };
  };

  it.each<[string, number[][], number, number]>([
    ["CC/C(C)=C(/C)CC", [[2, 3]], 0, 8],
    ["CC/C(C)=C(/C)CC", [[2, 3]], -4, 0],
    ["CC/C(C)=C(/C)CC", [[2, 3], [4, 5]], 4, 13],
    ["OCC/C=N/N=C/CCF", [[1, 2, 3], [4, 5], [6, 7, 8]], 4, 5],
  ])("%s, %j under labels, left in line %d degrees off: at most %d turn-overs not made, each said, and made with the groups drawn out", async (smiles, groups, off, most) => {
    const { model: held } = leftInLineOf(await opens(smiles, groups), off);
    const ids = held.atoms.map((a) => a.id);
    let not = 0;
    for (let some = 1; some < (1 << ids.length) - 1; some++) {
      const atoms = new Set(ids.filter((_, i) => some & (1 << i)));
      if (atoms.size < 2) continue;
      for (const axis of ["vertical", "horizontal"] as const) {
        // (atoms one above another turned over left to right are where they were)
        const on = held.atoms.flatMap((a) => (atoms.has(a.id) ? [axis === "vertical" ? a.x : a.y] : []));
        if (Math.max(...on) - Math.min(...on) < 1e-6) continue;
        const { p, told } = over(held, atoms, axis);
        const what = `${[...atoms]} ${axis}`;
        expect(told.map((n) => n.title), what).toEqual(p.model() === held ? ["Not turned over"] : []);
        if (p.model() !== held) continue;
        not++;
        const labels = held.atoms.filter((a) => a.abbrev);
        for (const l of labels) expect(told[0].text, what).toContain(l.el);
        // (the way out it names)
        for (const l of labels) p.g().expandAbbreviation(l.id);
        const drawnOut = p.model();
        expect(over(drawnOut, atoms, axis).p.model(), `${what}, drawn out`).not.toBe(drawnOut);
      }
    }
    expect(not).toBeLessThanOrEqual(most);
  }, measured(1_550));

  it("names the labels, and a conversation's turn says nothing on the page", async () => {
    const { model: held } = leftInLineOf(await opens("CC/C(C)=C(/C)CC", [[2, 3], [4, 5]]), 4);
    const [l0, l1] = held.atoms.filter((a) => a.abbrev).map((a) => a.id);
    const { p, told } = over(held, new Set([held.atoms[1].id, l0, l1]), "horizontal");
    expect(p.model()).toBe(held);
    expect(told.map((n) => n.text)).toEqual([
      "With only this part turned over, a double bond or a centre at L0 and L1 would no longer be what it is. Expand abbreviation on L0 and L1 draws them out; the part can then be turned over.",
    ]);
    useNotices.setState({ notices: [] });
    p.g().turnOver(new Set([held.atoms[1].id, l0, l1]), "horizontal");
    expect(p.model()).toBe(held);
    expect(useNotices.getState().notices).toEqual([]);
  });

  // (a drag's last place, or an atom's, that a group could say in no place: the drawing stays where the frame before it left it)
  it("nor moved by hand to such a place: said once, as the drag is let go there, and not where it goes on to another", async () => {
    const held = await opens("C[C@H](O)/C(C)=C(/F)CC", [[1, 2, 3, 4]]);
    const label = held.atoms.find((a) => a.abbrev)!.id;
    const part = new Set([1, 3, 4].map((i) => held.atoms[i].id));
    const drag = (m: Model, places: [number, number][]) => {
      const p = page(m);
      useNotices.setState({ notices: [] });
      p.store.setState({ sel: { atoms: new Set(part), bonds: new Set() } });
      const mover = selectionMover(p.store, "move-1");
      for (const [x, y] of places) mover.to(x, y);
      expect(useNotices.getState().notices).toEqual([]);
      mover.settle();
      return { p, told: useNotices.getState().notices.map((n) => [n.title, n.text]) };
    };
    const [there, near]: [number, number][] = [[2.19, -1.87], [0.1, 0]];
    const words = [["Not moved there", "With only this part moved there, a double bond or a centre at L0 would no longer be what it is. Expand abbreviation on L0 draws it out; the part can then be moved there."]];
    expect(drag(held, [there]).told).toEqual(words);
    const stopped = drag(held, [near, there, there]);
    expect(stopped.told).toEqual(words);
    expect(stopped.p.model().atoms.find((a) => a.id === label)!.x).toBeCloseTo(held.atoms.find((a) => a.id === label)!.x + 0.1, 9);
    expect(drag(held, [there, near]).told).toEqual([]);
    // (a conversation's move says it in its answer)
    const p = page(held);
    useNotices.setState({ notices: [] });
    p.g().moveDrawn(part, { x: there[0], y: there[1] });
    expect([p.model() === held, useNotices.getState().notices]).toEqual([true, []]);
  });

  it("nor one atom dragged there; let go elsewhere it moves, and nothing is said", async () => {
    const held = await opens("CC/C(C)=C(/C)CC", [[2, 3], [4, 5]]);
    const atom = held.atoms[3];
    for (const [by, title] of [[{ x: -1.465, y: -2.962 }, ["Not moved there"]], [{ x: 0.1, y: 0.1 }, []]] as const) {
      const p = page(held);
      useNotices.setState({ notices: [] });
      p.g().moveAtom(atom.id, atom.x + by.x, atom.y + by.y);
      expect([p.model() === held, useNotices.getState().notices.map((n) => n.title)]).toEqual([title.length > 0, title]);
    }
  });
});

/** What a move leaves on a double bond in line with a neighbour (./heldGroup `inLineMarked`): how long it stays, what it says and to whom. */
describe("the mark of a double bond a move left in line", () => {
  const oxime = async (): Promise<Model> => {
    const drawn = drawnOf({ smiles: "CCO/N=C(/C)CC" });
    const held = await opened(blockOf(drawn, [{ inside: [4, 5], label: "Aa", points: [4, 4] }], { v3: true }));
    expect(["E", "Z"]).toContain(saidOf(held).v3000);
    return held;
  };
  const markOf = (m: Model, bond: number) => m.bonds.find((b) => b.id === bond)?.unsure;
  const labelOf = (m: Model) => m.atoms.find((a) => a.abbrev)!.id;

  it("goes when what it speaks of goes, by whatever act; undone it is there again, and done again it is gone", async () => {
    const held = await oxime();
    for (const off of [0, 4, -8]) {
      const { model, bond, home } = leftInLineOf(held, off);
      expect(markOf(model, bond)).toBeDefined();
      const acts: [string, (p: Page) => unknown][] = [
        ["moved home", (p) => p.g().moveAtoms([home], "home")],
        ["made single", (p) => p.g().setBondOrder(bond, 1)],
        ["set to neither by hand", (p) => p.g().setBondStereo(bond, "either")],
        ["the bond deleted", (p) => p.g().deleteBond(bond)],
        ["the label deleted", (p) => p.g().deleteAtom(labelOf(p.model()))],
        ["the neighbour in line deleted", (p) => p.g().deleteAtom(home.id)],
        ["the label drawn out", (p) => p.g().expandAbbreviation(labelOf(p.model()))],
        ["the label retyped", (p) => p.g().writeLabel([labelOf(p.model())], "NH")],
        ["cleaned up", (p) => cleanUp(p.store, p.model().atoms[0].id, CLEAN_UP_DEFAULTS)],
      ];
      for (const [name, act] of acts) {
        const p = page(model);
        await act(p);
        const after = p.model();
        expect(after, `${off}, ${name}`).not.toBe(model);
        expect(after.bonds.filter((b) => b.unsure), `${off}, ${name}`).toEqual([]);
        p.doc.undo();
        expect(p.model(), `${off}, ${name}, undone`).toEqual(model);
        p.doc.redo();
        expect(p.model(), `${off}, ${name}, redone`).toEqual(after);
      }
    }
  });

  it("comes with an act that leaves the bond in line as a move does: made single and double again, or marked by hand as of neither and no more", async () => {
    const held = await oxime();
    const { model, bond } = leftInLineOf(held, 4);
    for (const [there, back] of [
      [(p: Page) => p.g().setBondOrder(bond, 1), (p: Page) => p.g().setBondOrder(bond, 2)],
      [(p: Page) => p.g().setBondStereo(bond, "either"), (p: Page) => p.g().setBondStereo(bond, "none")],
    ]) {
      const p = page(model);
      there(p);
      expect(markOf(p.model(), bond)).toBeUndefined();
      back(p);
      expect(markOf(p.model(), bond)).toEqual(markOf(model, bond));
      saysNeither(p.model(), bond, "again");
    }
  });

  it("is not put on a page in line as its file has it, nor by what is done elsewhere, by moving it whole or by putting an end under a label", async () => {
    const held = await oxime();
    const { model: moved, bond } = leftInLineOf(held, 4);
    const inFile: Model = { ...moved, bonds: moved.bonds.map(({ unsure: _u, ...b }) => b) };
    const said = saidOf(inFile);
    const ids = everyId(inFile);
    const end = inFile.atoms.find((a) => !a.abbrev && inFile.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!.id;
    const acts: [string, (p: Page) => unknown][] = [
      ["moved whole", (p) => p.g().moveDrawn(ids, { x: 3, y: -2 })],
      ["turned whole", (p) => p.g().turnDrawn(ids, 0.7)],
      ["turned over whole", (p) => p.g().turnOver(ids, "vertical")],
      ["an atom drawn elsewhere", (p) => p.g().addAtom(40, 40, "O", 0.9)],
      ["an end put under a label", (p) => p.g().contractToAbbreviation(new Set([end]), "L9")],
    ];
    for (const [name, act] of acts) {
      const p = page(inFile);
      act(p);
      expect(p.model(), name).not.toBe(inFile);
      expect(markOf(p.model(), bond), name).toBeUndefined();
      expect(saidOf({ atoms: p.model().atoms.filter((a) => ids.has(a.id)), bonds: p.model().bonds }).v3000, name).toBe(said.v3000);
    }
  });

  it("leaves a mark the bond had from elsewhere as it was: within it in line, and alone again off the line", async () => {
    const held = await oxime();
    const bond = held.bonds.find((b) => b.order === 2)!;
    const read = { said: ["The figure is not clear here."], as: bondAs(bond) };
    const noted: Model = { ...held, bonds: held.bonds.map((b) => (b === bond ? { ...b, unsure: read } : b)) };
    const { model, home } = leftInLineOf(noted, 4);
    expect(markOf(model, bond.id)!.said).toEqual(read.said);
    expect(readMarks(model).bonds.get(bond.id)).toBe(read.said[0]);
    saysNeither(model, bond.id, "with another mark");
    const p = page(model);
    p.g().moveAtoms([home], "home");
    expect(markOf(p.model(), bond.id)).toEqual(read);
    // (another structure cleaned up, which puts the marks that stood on what is laid out anew: both stay as they were)
    const beside = page({
      atoms: [...model.atoms, { id: 900, el: "C", x: 60, y: 60, r: 0 }, { id: 901, el: "C", x: 61, y: 60, r: 0 }, { id: 902, el: "C", x: 62, y: 60.1, r: 0 }] as Model["atoms"],
      bonds: [...model.bonds, { id: 910, a: 900, b: 901, order: 1 }, { id: 911, a: 901, b: 902, order: 1 }] as Model["bonds"],
    });
    const before = beside.model();
    await cleanUp(beside.store, [900, 901, 902], CLEAN_UP_DEFAULTS);
    expect(beside.model()).not.toBe(before);
    expect(markOf(beside.model(), bond.id)).toEqual(markOf(model, bond.id));
    saysNeither({ atoms: beside.model().atoms.filter((a) => a.id < 900), bonds: beside.model().bonds.filter((b) => b.id < 900) }, bond.id, "another cleaned up");
  });

  it("goes with a copy and with the page's own file, which it leaves readable as before, and into no file of another program", async () => {
    const held = await oxime();
    const { model, bond, home } = leftInLineOf(held, 4);
    const mark = markOf(model, bond)!;
    const again = page({ atoms: [], bonds: [] });
    again.g().openWorkspace(readWorkspace(workspaceText(page(model).g()))!, true);
    for (const [name, p] of [["copied", page(readDrawn(JSON.parse(recordText(model)))! as Model)], ["saved", again]] as const) {
      const kept = p.model().bonds.find((b) => b.order === 2)!;
      expect(kept.unsure, name).toEqual(mark);
      saysNeither(p.model(), kept.id, name);
    }
    // (the side it carries goes with it: off the line the bond says what it says on the page it came from)
    again.g().moveAtoms([home], "home");
    expect(saidOf(again.model())).toEqual(saidOf(held));
    for (const text of [writeMolfile(model, { version: "V2000" }), writeMolfile(model, { version: "V3000" }), writeSdf(model)]) for (const words of [mark.as, ...mark.said]) expect(text).not.toContain(words);
    // (its words are the page's for such a bond, and what tells it from a mark of another kind is in none of them)
    expect(mark.said).toEqual([EITHER_SAID]);
    // (a reader that knows no such mark takes it for a note of a figure that no longer stands, and shows nothing)
    expect(readMarks(model).bonds.size).toBe(0);
    expect(mark.as).not.toBe(bondAs(model.bonds.find((b) => b.id === bond)!));
  });
});

/**
 * A neighbour of a label at the end of a double bond, of a run of cumulated ones or of an allene, taken slowly over the line: at every place
 * all who read the page say the one thing - Copy's key, the group drawn out, the files read again - and it is what the sides say.
 */
describe("a neighbour of a label taken over the line of what is told across it, place by place", () => {
  /** What a key says of the one double bond, run or axis there is: its last word. */
  const wordOf = (m: Model) => /:(c|t|-1|1)$/.exec(keyOf(m))?.[1] ?? "neither";
  const other: Record<string, string> = { c: "t", t: "c", "1": "-1", "-1": "1" };
  /** The page of `smiles`, its atoms `inside` under a label, and where its atom `w` stands turned `by` degrees off the line from `far` through `end`: + on the side it is drawn on. */
  const atEnd = async (smiles: string, inside: number[], [w, end, far]: [number, number, number]) => {
    const drawn = drawnOf({ smiles });
    const [W, E, F] = [w, end, far].map((i) => drawn.atoms[i]);
    const held = await opened(blockOf(drawn, [{ inside, label: "Aa", points: [end, end] }], { v3: true }));
    const id = held.atoms.find((a) => Math.hypot(a.x - W.x, a.y - W.y) < 0.02)!.id;
    const line = Math.atan2(E.y - F.y, E.x - F.x);
    const side = Math.sign((E.x - F.x) * (W.y - E.y) - (E.y - F.y) * (W.x - E.x));
    const long = Math.hypot(W.x - E.x, W.y - E.y);
    const to = (by: number) => ({ id, x: E.x + long * Math.cos(line + (side * by * Math.PI) / 180), y: E.y + long * Math.sin(line + (side * by * Math.PI) / 180) });
    return { held, to };
  };
  const readers = async (m: Model) => {
    const files = await Promise.all((["V2000", "V3000"] as const).map(async (version) => wordOf(await opened(writeMolfile(m, { version })))));
    return [...new Set([wordOf(m), wordOf(expanded(m)), ...files])];
  };

  it.each<[string, string, number[], [number, number, number]]>([
    ["its one end", "CCC(C)=C=C=C(C)CC", [6, 7], [8, 6, 2]],
    ["its other end", "CCC(C)=C=C=C(C)CC", [2, 3], [1, 2, 6]],
    ["its end and more", "CCC(C)=C=C=C(C)CC", [0, 1, 2], [3, 2, 6]],
  ])("a butatriene, %s under the label: cis until an atom at it is moved, neither and marked from then on", async (_, smiles, inside, at) => {
    const { held, to } = await atEnd(smiles, inside, at);
    const said = wordOf(held);
    expect(other[said]).toBeDefined();
    const marked = (m: Model) => m.bonds.filter((b) => b.unsure?.said.includes(EITHER_SAID)).length;
    const whole = page(held);
    whole.g().moveAtoms(held.atoms.map((a) => ({ id: a.id, x: a.x + 3, y: a.y - 2 })), "whole");
    whole.g().turnOver(new Set(held.atoms.map((a) => a.id)), "vertical");
    expect([await readers(whole.model()), marked(whole.model())]).toEqual([[said], 0]);
    // (put at its mirror image by a move, not turned over: moved)
    const mirrored = page(held);
    mirrored.g().moveAtoms(held.atoms.map((a) => ({ id: a.id, x: a.x, y: -a.y })), "mirrored");
    expect([await readers(mirrored.model()), marked(mirrored.model())]).toEqual([["neither"], 1]);
    for (const way of [[5, -3, -38], [5, -3, -60, 60], [-60], [-120, 60]]) {
      const p = page(held);
      for (const [k, by] of way.entries()) {
        p.g().moveAtoms([to(by)], `${way}-${k}`);
        expect([way, by, await readers(p.model()), marked(p.model())]).toEqual([way, by, ["neither"], 1]);
      }
    }
  });

  it.each([
    ["cis", "CC/C(C)=C=C=C(C)\\CC", "c"],
    ["trans", "CC/C(C)=C=C=C(C)/CC", "t"],
  ])("a butatriene given %s, one end whole under a label, that end turned over in its place: neither, though no atom on the page went anywhere", async (_, smiles, said) => {
    // (its configuration given, and its double bonds put level, whichever way it is laid out)
    const laid = drawnOf({ smiles });
    const [from, to] = [laid.atoms[2], laid.atoms[6]];
    const [length, dx, dy] = [Math.hypot(to.x - from.x, to.y - from.y), to.x - from.x, to.y - from.y];
    const drawn = { ...laid, atoms: laid.atoms.map((a) => ({ ...a, x: ((a.x - from.x) * dx + (a.y - from.y) * dy) / length, y: ((a.y - from.y) * dx - (a.x - from.x) * dy) / length })) };
    const held = await opened(blockOf(drawn, [{ inside: [0, 1, 2, 3], label: "Aa", points: [2] }], { v3: true }));
    expect(await readers(held)).toEqual([said]);
    const idOf = (i: number) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[i].x, a.y - drawn.atoms[i].y) < 0.02)!.id;
    const p = page(held);
    p.g().turnOver(new Set([2, 4, 5, 6].map(idOf)), "horizontal");
    const places = (m: Model) => m.atoms.map((a) => [a.x.toFixed(6), a.y.toFixed(6)]);
    expect(places(p.model())).toEqual(places(held));
    expect(await readers(p.model())).toEqual(["neither"]);
    expect(p.model().bonds.filter((x) => x.unsure?.said.includes(EITHER_SAID))).toHaveLength(1);
  });

  it("a butatriene with a label beside its end is read as with atoms drawn", async () => {
    const drawn = drawnOf({ smiles: "CCC(C)=C=C=C(C)CC" });
    const held = await opened(blockOf(drawn, [{ inside: [8, 9], label: "Aa", points: [8] }], { v3: true }));
    const id = held.atoms.find((a) => a.el === "Aa")!.id;
    const E = drawn.atoms[6];
    for (const turn of [60, 30, -30, -60]) {
      const p = page(held);
      const at = { x: E.x + 1.8 * Math.cos(Math.PI - (turn * Math.PI) / 180), y: E.y + 1.8 * Math.sin(Math.PI - (turn * Math.PI) / 180) };
      p.g().moveAtoms([{ id, ...at }], "one");
      const atoms = wordOf({ ...drawn, atoms: drawn.atoms.map((a, i) => (i === 8 ? { ...a, ...at } : a)) });
      expect([turn, await readers(p.model())]).toEqual([turn, [atoms]]);
    }
  });

  it.each<[string, string, number[], [number, number, number]]>([
    ["its wedge at the drawn end", "CCC(C)=[C@]=C(C)CC", [5, 6], [7, 5, 2]],
    ["its wedge at the drawn end, the other hand", "CCC(C)=[C@@]=C(C)CC", [5, 6], [7, 5, 2]],
  ])("an allene, %s: one hand up to the line, the other past it, and home again", async (_, smiles, inside, at) => {
    const { held, to } = await atEnd(smiles, inside, at);
    const said = wordOf(held);
    expect(other[said]).toBeDefined();
    for (const way of [[5, -3, -38], [4, -4, -60, 60], [8, 2, -2, 2, 60], [-30, 30]]) {
      const p = page(held);
      for (const [k, by] of way.entries()) {
        p.g().moveAtoms([to(by)], `${way}-${k}`);
        expect([way, by, await readers(p.model())]).toEqual([way, by, [by > 0 ? said : other[said]]]);
      }
    }
  });

  it("an allene whose wedge is at the label's end keeps its hand: a bond out of the page has no side of the line", async () => {
    const { held, to } = await atEnd("CCC(C)=[C@@]=C(C)CC", [2, 3], [1, 2, 5]);
    const p = page(held);
    for (const by of [5, -3, -38, 60]) {
      p.g().moveAtoms([to(by)], `${by}`);
      expect([by, await readers(p.model())]).toEqual([by, [wordOf(held)]]);
    }
  });

  it("an imine with its H drawn, whose E and Z the key tells none of: in line it goes into files and SMILES as neither, and off the line as the page shows", async () => {
    const { held, to } = await atEnd("c1ccccc1/C(C)=N/[H]", [0, 1, 2, 3, 4, 5, 6], [7, 6, 8]);
    const ways = (m: Model) => [saidOf(m).v2000, saidOf(m).v3000, saidOf(m).expanded];
    const home = ways(held);
    expect(["E", "Z"]).toContain(home[0]);
    expect(home).toEqual([home[0], home[0], home[0]]);
    const past = home[0] === "E" ? "Z" : "E";
    for (const by of [9, 4, 0, -4, -9]) {
      const p = page(held);
      p.g().moveAtoms([to(by)], "one");
      saysNeither(p.model(), doubleOf(held), `${by} degrees`);
      p.g().moveAtoms([to(-30)], "two");
      expect([by, ...ways(p.model())]).toEqual([by, past, past, past]);
      expect(drawnSmiles(p.model())).toMatch(/[/\\]/);
      p.g().moveAtoms([to(60)], "three");
      expect([by, ...ways(p.model())]).toEqual([by, ...home]);
      expect(p.model().bonds.some((b) => b.unsure)).toBe(false);
    }
  });

  it("the same imine left on the line, at it exactly or a degree to either side, turned over whole and put home: as it was", async () => {
    const drawn = drawnOf({ smiles: "c1ccccc1/C(C)=N/[H]" });
    const held = await opened(blockOf(drawn, [{ inside: [0, 1, 2, 3, 4, 5, 6], label: "Aa", points: [6, 6] }], { v3: true }));
    const [label, methyl, n, h] = [6, 7, 8, 9].map((i) => held.atoms.find((a) => Math.hypot(a.x - drawn.atoms[i].x, a.y - drawn.atoms[i].y) < 0.02)!.id);
    const ways = (m: Model) => [saidOf(m).v2000, saidOf(m).v3000, saidOf(m).expanded];
    const home = ways(held);
    expect(["E", "Z"]).toContain(home[0]);
    /** `ids` dragged round `about` by `degrees`, in as many steps as `frames`. */
    const drag = (p: Page, ids: readonly number[], about: { x: number; y: number }, degrees: number, frames: number) => {
      const from = p.model().atoms.filter((a) => ids.includes(a.id));
      for (let k = 1; k <= frames; k++) {
        const [c, d] = [Math.cos, Math.sin].map((f) => f((degrees * k * Math.PI) / (180 * frames)));
        p.g().moveAtoms(from.map((a) => ({ id: a.id, x: about.x + c * (a.x - about.x) - d * (a.y - about.y), y: about.y + d * (a.x - about.x) + c * (a.y - about.y) })), `${ids}-${degrees}`);
      }
    };
    const at = (p: Page, id: number) => p.model().atoms.find((a) => a.id === id)!;
    /** How far off the line from `far` through `end` the atom `w` is, in degrees. */
    const off = (p: Page, w: number, end: number, far: number) => {
      const [W, E, F] = [w, end, far].map((id) => at(p, id));
      const turn = ((Math.atan2(W.y - E.y, W.x - E.x) - Math.atan2(E.y - F.y, E.x - F.x)) * 180) / Math.PI;
      return ((turn + 540) % 360) - 180;
    };
    for (const axis of ["vertical", "horizontal"] as const) {
      for (const first of [0, 1, -1]) {
        for (const then of [null, -1]) {
          for (const clear of [22, -22]) {
            const what = `H at ${first}, CH3 at ${clear}${then == null ? "" : `, H at ${then}`}, ${axis}`;
            const p = page(held);
            // (a quarter turn of the CH3 and the N leaves both ends in line; then the H is set on its line, the CH3 off its own, the H once more)
            const [M, N] = [at(p, methyl), at(p, n)];
            drag(p, [methyl, n], { x: (M.x + N.x) / 2, y: (M.y + N.y) / 2 }, 90, 1);
            drag(p, [h], at(p, n), first - off(p, h, n, label), 8);
            drag(p, [n, h], at(p, label), off(p, methyl, label, n) - clear, 1);
            if (then != null) drag(p, [h], at(p, n), then - off(p, h, n, label), 2);
            p.g().turnOver(everyId(held), axis);
            saysNeither(p.model(), doubleOf(held), `${what}, turned over`);
            p.g().moveAtoms(held.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y })), "home");
            expect([what, ...ways(p.model())]).toEqual([what, ...home]);
            expect(p.model().bonds.some((b) => b.unsure), what).toBe(false);
          }
        }
      }
    }
  }, 30_000);

  it.each([
    ["neither", 60],
    ["the other isomer", 15],
  ])("a group set to say %s on a clear page is laid as the page shows by the next move at it, and left by one elsewhere", async (_, lies) => {
    const { held, to } = await atEnd("CCO/N=C(/C)CC", [4, 5], [6, 4, 3]);
    const ways = (m: Model) => [...new Set([saidOf(m).v2000, saidOf(m).v3000, saidOf(m).sd, saidOf(m).expanded])];
    const [said] = ways(held);
    expect(ways(held)).toEqual([said]);
    const past = said === "E" ? "Z" : "E";
    // (the group set by hand on the side of the bond that the page has the other neighbour on: with both well off the line neither is said, and
    //  with that neighbour near it, though clear of it, the side is read by the group)
    const label = held.atoms.find((a) => a.abbrev)!;
    const double = held.bonds.find((b) => b.order === 2)!;
    const n = held.atoms.find((a) => a !== label && (a.id === double.a || a.id === double.b))!;
    const [ux, uy] = [n.x - label.x, n.y - label.y].map((d) => d / Math.hypot(n.x - label.x, n.y - label.y));
    const across = { ...label.abbrev!, atoms: label.abbrev!.atoms.map((a) => ({ ...a, x: 2 * (a.x * ux + a.y * uy) * ux - a.x, y: 2 * (a.x * ux + a.y * uy) * uy - a.y })) };
    const near = to(lies);
    const wrong: Model = { ...held, atoms: held.atoms.map((a) => (a === label ? { ...a, abbrev: across } : a.id === near.id ? { ...a, ...near } : a)) };
    const has = lies < 20 ? past : "";
    expect(ways(wrong)).toEqual([has]);
    // (at it, on the side it is on)
    const p = page(wrong);
    p.g().moveAtoms([to(50)], "near");
    expect(ways(p.model())).toEqual([said]);
    expect(p.model().bonds.some((b) => b.unsure)).toBe(false);
    // (on to the line, where it is marked and says neither, and off it again)
    const q = page(wrong);
    q.g().moveAtoms([to(3)], "line");
    saysNeither(q.model(), double.id, "on the line");
    for (const [by, word] of [[40, said], [-40, past], [60, said]] as const) {
      q.g().moveAtoms([to(by)], `${by}`);
      expect([by, ...ways(q.model())]).toEqual([by, word]);
    }
    // (the far end of the chain moved: nothing at the bond was)
    const r = page(wrong);
    const drawn = drawnOf({ smiles: "CCO/N=C(/C)CC" }).atoms[0];
    const end = held.atoms.find((a) => Math.hypot(a.x - drawn.x, a.y - drawn.y) < 0.02)!;
    r.g().moveAtoms([{ id: end.id, x: end.x - 0.3, y: end.y + 0.4 }], "elsewhere");
    expect(ways(r.model())).toEqual([has]);
  });

  // (pages as a file may have them, the group lying against the page: [id, element, x, y], the group's second atom, which of its atoms each
  //  bond of the label is on, and [atom, atom, order, wedge from the first])
  type Drawn = [atoms: [number, string, number, number][], second: [number, number], attach: number[], bonds: [number, number, number, ("up" | "down")?][]];
  const asAFileHas = ([atoms, [x, y], attach, bonds]: Drawn): Model => ({
    atoms: atoms.map(([id, el, ax, ay]) => ({
      id, el, x: ax, y: ay, r: 0.4,
      ...(el === "Aa" ? { abbrev: { atoms: [{ el: "C", x: 0, y: 0 }, { el: "C", x, y }], bonds: [{ a1: 0, a2: 1, order: 1 as const, stereo: "none" as const }], attach } } : {}),
    })),
    bonds: bonds.map(([a, b, order, wedge], i) => ({ id: 101 + i, a, b, order: order as 1 | 2, stereo: wedge ?? ("none" as const), ...(wedge ? { narrow: a } : {}) })),
  });
  /** The atom `id` moved by next to nothing. */
  const nudged = (m: Model, id: number) => {
    const p = page(m);
    const a = m.atoms.find((x) => x.id === id)!;
    p.g().moveAtoms([{ id, x: a.x + 0.02, y: a.y + 0.01 }], "nudge");
    return p;
  };

  it.each<[string, number, string, Drawn]>([
    ["with an H", 7, "E Z", [
      [[1, "C", -4.82, 2.62], [2, "O", -3.26, 1.72], [3, "N", -3.26, -0.08], [4, "Aa", -1.7, -0.98], [5, "C", -1.6, 1.43], [7, "Cl", -6.52, -2.34], [8, "C", -4.12, -2.29], [9, "N", -5.92, -2.23], [10, "O", -6.77, -0.64], [11, "C", -8.57, -0.58]],
      [-0.5019, -1.7286], [0, 0, 1, 1],
      [[1, 2, 1], [2, 3, 1], [3, 4, 2], [4, 5, 1], [4, 7, 1, "down"], [4, 8, 1], [8, 9, 2], [9, 10, 1], [10, 11, 1]],
    ]],
    ["with four atoms on it", 5, "E Z", [
      [[1, "C", -4.81, 2.52], [2, "O", -3.25, 1.62], [3, "N", -3.25, -0.18], [4, "Aa", -1.69, -1.08], [5, "C", -3.71, -1.77], [7, "F", 1.54, -1.04], [8, "Cl", -2.37, -6.46], [9, "C", 0.21, 0.55], [10, "N", -1.38, -0.3], [11, "O", -2.91, 0.65], [12, "C", -4.5, -0.2]],
      [-0.1106, 1.7966], [0, 0, 1, 1, 1],
      [[1, 2, 1], [2, 3, 1], [3, 4, 2], [4, 5, 1], [4, 7, 1, "up"], [4, 8, 1, "down"], [4, 9, 1], [9, 10, 2], [10, 11, 1], [11, 12, 1]],
    ]],
  ])("a group laid as the page shows gives no hand to a centre in it that said neither: one %s", (_, moved, now, drawn) => {
    const has = asAFileHas(drawn);
    expect(drawnSmiles(has)).not.toContain("@");
    expect(saidByNumbers(writeMolfile(has, { version: "V2000" }))).not.toMatch(/[RS]/);
    const after = nudged(has, moved).model();
    const { key, ...files } = saidOf(after);
    expect(files).toEqual({ v2000: now, v3000: now, sd: now, expanded: now });
    expect(key).not.toMatch(/@-?\d/);
    expect(drawnSmiles(after)).not.toContain("@");
  });

  it("a double bond at which the group cannot be laid as the page shows is marked, and every reader says neither of it", () => {
    const has = asAFileHas([
      [[1, "C", 4.12, 2.12], [2, "O", 2.56, 1.22], [3, "N", 1, 2.12], [4, "Aa", -0.56, 1.22], [5, "C", -1.92, 3.31], [7, "C", 1.39, 0.42], [8, "N", 3.19, 0.34], [9, "O", 4.16, 1.85], [10, "C", 5.96, 1.77], [11, "C", -1.05, 3.28], [12, "N", -2.13, 4.72], [13, "O", -1.42, 6.37], [14, "C", -2.5, 7.81]],
      [1.75, 0.41], [0, 0, 1, 1],
      [[1, 2, 1], [2, 3, 1], [3, 4, 2], [4, 5, 1], [4, 7, 1], [7, 8, 2], [8, 9, 1], [9, 10, 1], [4, 11, 1], [11, 12, 2], [12, 13, 1], [13, 14, 1]],
    ]);
    expect(saidByNumbers(writeMolfile(has, { version: "V2000" }))).toBe("Z Z Z");
    for (const moved of [5, 7, 11]) {
      const p = nudged(has, moved);
      const { key, ...files } = saidOf(p.model());
      expect(files, `${moved}`).toEqual({ v2000: "Z Z", v3000: "Z Z", sd: "Z Z", expanded: "Z Z" });
      const marked = has.bonds.find((b) => b.a === 11 && b.b === 12)!.id;
      expect([...unsureOf(p.model()).bonds], `${moved}`).toEqual([marked]);
      expect(key, `${moved}`).toBe(keyOf({ ...p.model(), bonds: p.model().bonds.map((b) => (b.id === marked ? { ...b, stereo: "either" as const } : b)) }));
      expect(drawnSmiles(p.model()), `${moved}`).toBe("CO/N=C(/C)C(/C=N\\OC)C=NOC");
      p.doc.undo();
      expect(p.model(), `${moved}`).toEqual(has);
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
