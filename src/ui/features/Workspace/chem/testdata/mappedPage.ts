/**
 * Pages of made-up mapped reactions, for the tests of what an atom map leaves on copies, in files and after a deletion: isomers of C3H6O
 * in a row, one made into the next, each step's map with its hydrogens, each structure with a molecule in 3D of two frames; an editor on
 * a page; and what a page's maps, written once more, would show on it.
 */
import * as ops from "../../document";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../../document";
import { connectStoreToDocument, createEditorStore } from "../../store";
import type { ArrowAtomMap, Drawn, Molecule3D } from "../../store/types";
import { centredAt, readRecord, recordText } from "../../utils/copyPaste";
import { signatureOf } from "../../utils/drawnLink";
import { partTaken } from "../../utils/partTaken";
import { schemeOf } from "./reactionStep";

/** The structures of a row, by the SMILES each is drawn from, and the hydrogens on each of its heavy atoms. */
const ROW: [string, number[]][] = [
  ["CC(=O)C", [3, 0, 0, 3]],
  ["CC(O)=C", [3, 0, 1, 2]],
  ["C1COC1", [2, 2, 0, 2]],
  ["C=COC", [2, 1, 0, 3]],
];
/** Where an atom's hydrogens are put about it. */
const ABOUT = [
  [0.6, 0.3, 0.9],
  [-0.7, 0.4, -0.8],
  [0.1, -1, 0.35],
];

export type MappedPage = { d: WorkspaceDocument; ids: number[][]; arrows: number[] };

/**
 * `rows` rows of `steps` mapped steps each, one row under another; `between`, the maps between the structures, with no arrow drawn;
 * `solids` false, no molecules in 3D. The first row's structures' atoms by id in `ids`, a hundred apart; each further row's a thousand on.
 */
export function mappedPage(steps = 1, { rows = 1, between = false, solids = true }: { rows?: number; between?: boolean; solids?: boolean } = {}): MappedPage {
  const drawn = schemeOf(ROW.slice(0, steps + 1).map(([smiles]) => smiles), Array<number>(steps).fill(4));
  const model: WorkspaceDocument["model"] = { atoms: [], bonds: [] };
  const arrows: WorkspaceDocument["arrows"] = [];
  const molecules3d: Molecule3D[] = [];
  const maps: ArrowAtomMap[] = [];
  const ids: number[][] = [];
  for (let row = 0; row < rows; row++) {
    const on = (id: number) => id + 1000 * row;
    model.atoms.push(...drawn.model.atoms.map((a) => ({ ...a, id: on(a.id), y: a.y - 60 * row })));
    model.bonds.push(...drawn.model.bonds.map((b) => ({ ...b, id: on(b.id), a: on(b.a), b: on(b.b), ...(b.narrow == null ? {} : { narrow: on(b.narrow) }) })));
    ids.push(...drawn.ids.map((of) => of.map(on)));
  }
  const sideOf = (of: number[], hydrogens: number[]): ArrowAtomMap["reactant"] => {
    const atoms = of.map((id) => model.atoms.find((a) => a.id === id)!).map((a) => ({ el: a.el, x: a.x / 10, y: a.y / 10, z: 0 }));
    const bonds = model.bonds.flatMap((b) => (of.includes(b.a) && of.includes(b.b) ? [{ a1: of.indexOf(b.a), a2: of.indexOf(b.b), order: b.order as number }] : []));
    const drawnFrom: (number | null)[] = [...of];
    hydrogens.forEach((n, i) =>
      ABOUT.slice(0, n).forEach(([x, y, z]) => {
        bonds.push({ a1: i, a2: atoms.length, order: 1 });
        atoms.push({ el: "H", x: atoms[i].x + x, y: atoms[i].y + y, z });
        drawnFrom.push(null);
      }),
    );
    return { atoms, bonds, drawnFrom };
  };
  ids.forEach((of, k) => {
    const s = k % (steps + 1);
    const side = sideOf(of, ROW[s][1]);
    const turned = side.atoms.flatMap((a) => [a.x + 0.02 * a.z, a.y, a.z * 1.05]);
    if (solids) molecules3d.push({ id: k + 1, ...structuredClone({ atoms: side.atoms, bonds: side.bonds, drawnFrom: side.drawnFrom }), frames: [turned], energies: [0, 1], at: { x: 40 * s, y: -60 * (rows + k) }, drawnAs: signatureOf(model, of) } as unknown as Molecule3D);
    if (s === steps) return;
    const next = sideOf(ids[k + 1], ROW[s + 1][1]);
    maps.push({ drawnAs: signatureOf(model, [...of, ...ids[k + 1]]), reactant: side, product: next, maps: [next.atoms.map((_, j) => j)], complete: true, chosen: 0, shown: true });
    const { atomMap: _made, ...arrow } = drawn.arrows[s];
    arrows.push({ ...arrow, id: arrows.length + 1, y: arrow.y - 60 * Math.floor(k / (steps + 1)) });
  });
  const doc = createWorkspaceDocument();
  doc.reset({
    ...emptyWorkspaceDocument(),
    model,
    ...(between ? {} : { arrows: arrows.map((a, i) => ({ ...a, atomMap: maps[i] })) }),
    ...(between ? { structureMaps: maps.map((map, i) => ({ id: i + 1, map })), nextStructureMapId: maps.length + 1 } : {}),
    ...(solids ? { molecules3d, nextMolecule3dId: molecules3d.length + 1 } : {}),
    nextArrowId: arrows.length + 1,
    nextId: 1000 * (rows + 1),
  });
  // (what they show written as a page's is, and their numbers shown on the drawing, as *Atom map* shows them)
  doc.edit("map atoms", (x) => ({ ...x, ...ops.mapsSettledAsOpened(x) }));
  doc.edit("show atom numbers", (x) => ({ ...x, model: { ...x.model, atoms: x.model.atoms.map((a) => (a.map ? { ...a, numberShown: "map" as const } : a)) } }));
  return { d: doc.getState(), ids, arrows: between ? [] : arrows.map((a) => a.id) };
}

/** An editor on `d`: every change a step of its own. */
export function editing(d: WorkspaceDocument = emptyWorkspaceDocument()) {
  const doc = createWorkspaceDocument();
  doc.reset(d);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState(), now: () => doc.getState() };
}
export type Editing = ReturnType<typeof editing>;

/** Selected on `e`'s page: these drawn atoms with the bonds between them, arrows and molecules in 3D, and nothing else. */
export function select(e: Editing, atoms: Iterable<number>, arrows: Iterable<number> = [], solids: Iterable<number> = []): void {
  const of = new Set(atoms);
  const bonds = new Set(e.st().model.bonds.filter((b) => of.has(b.a) && of.has(b.b)).map((b) => b.id));
  e.store.setState((s) => ({ ...s, sel: { atoms: of, bonds }, selArrows: new Set(arrows), sel3d: new Set(solids), selPluses: new Set<number>(), selCaptions: new Set<number>() }));
}

/** What is selected as Copy writes it and Paste reads it: Meno's own record. */
export const copied = (e: Editing): Drawn => readRecord(recordText(partTaken(e.st())!.part))!;

/** `part` put down on `e`'s page, its middle at `at`: the ids of the atoms and arrows it brought. */
export function put(e: Editing, part: Drawn, at = { x: 0, y: 300 }): { atoms: number[]; arrows: number[] } {
  const [atoms, arrows] = [new Set(e.now().model.atoms.map((a) => a.id)), new Set(e.now().arrows.map((a) => a.id))];
  e.st().pasteModel(centredAt(part, at), "paste");
  return { atoms: e.now().model.atoms.flatMap((a) => (atoms.has(a.id) ? [] : [a.id])), arrows: e.now().arrows.flatMap((a) => (arrows.has(a.id) ? [] : [a.id])) };
}

/** Each of `ids`' map number on the drawing, 0 for none. */
export const numbersOn = (d: Pick<WorkspaceDocument, "model">, ids: Iterable<number>): number[] => [...ids].map((id) => d.model.atoms.find((a) => a.id === id)?.map ?? 0);

/** Every map number and reacting centre a page shows, on its drawing and on its molecules in 3D. */
export const mapsShown = (d: WorkspaceDocument) => ({
  atoms: d.model.atoms.flatMap((a) => (a.map ? [`${a.id}: ${a.map}`] : [])),
  centres: d.model.bonds.flatMap((b) => (b.reactingCentre ? [`${b.a}-${b.b}: ${b.reactingCentre}`] : [])),
  molecules3d: (d.molecules3d ?? []).map((m) => [m.id, m.atoms.map((a) => a.map ?? 0), m.mapFrames ?? null]),
});

/** What `mapsShown` is of a page none of whose numbers was there before, every map of it written afresh: what its maps, and nothing else, show. */
export function mapsAfresh(d: WorkspaceDocument) {
  const bare = <T extends object, K extends keyof T>(x: T, ...keys: K[]): Omit<T, K> => Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k as K))) as Omit<T, K>;
  return mapsShown(
    ops.mapsSettledAsOpened({
      ...d,
      model: { ...d.model, atoms: d.model.atoms.map((a) => bare(a, "map")), bonds: d.model.bonds.map((b) => bare(b, "reactingCentre")) },
      ...(d.molecules3d ? { molecules3d: d.molecules3d.map((m) => ({ ...bare(m, "mapFrames", "atomNumbers"), atoms: m.atoms.map((a) => bare(a, "map")) })) } : {}),
    } as WorkspaceDocument),
  );
}
