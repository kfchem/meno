import { describe, expect, it } from "vitest";
import { SAMPLE_BONDS, SAMPLE_MOLECULE } from "../../../../lib/chem/styleSamples";
import { FLEXIBLE } from "../../../../lib/chem/geometries.fixtures";
import { ACIDS, MOVED, N_H, TWO } from "../../../../lib/chem/writtenForms.fixtures";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import type { Atom, Bond } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { drawnFromSmiles } from "./smilesDrawn";
import { partOf, textNames } from "./textNames";

type Drawing = { name: string; atoms: Atom[]; bonds: Bond[] };
const written = (name: string, smiles: string): Drawing => {
  const m = drawnFromSmiles(smiles);
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  return { name, atoms: m.atoms.map((a) => ({ ...a })) as Atom[], bonds: m.bonds.map((b) => ({ ...b, a1: at.get(b.a)!, a2: at.get(b.b)! })) as Bond[] };
};
/** The core's test drawings: its samples of the styles, and the structures its tests of what a drawing says are written of. */
const DRAWINGS: Drawing[] = [
  SAMPLE_MOLECULE,
  ...SAMPLE_BONDS,
  ...[...ACIDS, ...N_H, ...FLEXIBLE].map(([name, smiles]) => written(name, smiles)),
  ...[...TWO, ...MOVED].flatMap(([name, one, other]) => [written(name, one), written(name, other)]),
];
const and = { kind: "and" as const, n: 1 };
/** `d`, everything said of it that can be: a number and inv at each atom, a label at each bond, its centres' group. */
const allSaid = (d: Drawing): Drawing => ({
  ...d,
  atoms: d.atoms.map((a, i) => ({ ...a, numberText: { base: String(i + 1) }, ...(i % 3 ? {} : { invRet: "invert" as const }), stereoGroup: and })),
  bonds: d.bonds.map((b) => ({ ...b, reactingCentre: 1, stereoGroup: and })),
});
/** Several on one page, each atom by an id of its own, from `from` on. */
const page = (ds: readonly Drawing[], from = 1): { atoms: Atom[]; bonds: Bond[] } => {
  const [atoms, bonds]: [Atom[], Bond[]] = [[], []];
  ds.forEach((d, k) => {
    const first = atoms.length;
    for (const a of d.atoms) atoms.push({ ...a, id: from + atoms.length, x: a.x + 60 * k });
    for (const b of d.bonds) bonds.push({ ...b, a1: b.a1 + first, a2: b.a2 + first });
  });
  return { atoms, bonds };
};
const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const laid = ({ atoms, bonds }: { atoms: Atom[]; bonds: Bond[] }) => layoutByStructure(atoms, bonds, opts, 40, structureLayouts());

describe("what each text of a layout is drawn by (utils/textNames)", () => {
  it("is its own in every one of the core's test drawings, bare and with everything said of it", () => {
    let notes = 0;
    for (const d of DRAWINGS)
      for (const as of [d, allSaid(d)]) {
        const p = page([as, as]);
        const { texts } = laid(p);
        const names = textNames(texts, p.atoms);
        expect([d.name, names.length - new Set(names).size]).toEqual([d.name, 0]);
        expect([d.name, names.filter((n) => n.startsWith("txt-"))]).toEqual([d.name, []]);
        notes += names.filter((n) => /^(note|bond|whole)-/.test(n)).length;
      }
    expect(DRAWINGS.length).toBeGreaterThan(50);
    expect(notes).toBeGreaterThan(1000);
  });

  it("says whose it is: a number by the atom it stands at, a bond's word by its two, whatever stands before them on the page", () => {
    const ds = [allSaid(written("alanine", "CC(N)C(=O)O")), allSaid(written("ethanol", "CCO"))];
    const p = page(ds, 10);
    const { texts } = laid(p);
    const names = textNames(texts, p.atoms);
    const number = (id: number) => texts[names.indexOf(`note-${id}`)].text.split(" ")[0];
    expect(p.atoms.map((a) => number(a.id!))).toEqual(["1", "2", "3", "4", "5", "6", "1", "2", "3"]);
    expect(p.bonds.every((b) => names.includes(`bond-${Math.min(p.atoms[b.a1].id!, p.atoms[b.a2].id!)}-${Math.max(p.atoms[b.a1].id!, p.atoms[b.a2].id!)}`))).toBe(true);
    expect(partOf("note-12")).toBe(12);
    expect(partOf("bond--3-4")).toBe(-3);
    // (the first structure gone, a number of the second hidden, a bond of it drawn the other way round: the rest by the same names)
    const second = { atoms: p.atoms.slice(6).map((a, i) => (i ? a : { ...a, numberText: undefined, invRet: undefined, stereoGroup: undefined })), bonds: p.bonds.slice(5).map((b) => ({ ...b, a1: b.a2 - 6, a2: b.a1 - 6 })) };
    const then = textNames(laid(second).texts, second.atoms);
    expect(then).not.toContain("note-16");
    expect(then.filter((n) => !names.includes(n))).toEqual([]);
    expect(then).toEqual(expect.arrayContaining(["note-17", "note-18", "bond-16-17", "bond-17-18"]));
  });
});
