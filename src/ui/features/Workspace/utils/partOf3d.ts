/**
 * Some of a PDB entry's atoms taken out of it (docs/WORKSPACE.md, *Selecting
 * in an entry*): copied as a molecule of their own (`partCopied`), and the
 * entry without them (`withoutParts`). What a molecule says of its atoms, its
 * bonds and its residues, by their places in it, is said of the ones there
 * are now; what remains stands on the page where it stood. Pure.
 */
import * as THREE from "three";
import { chainLayers, chainRuns, chainsChanged, traceKind, type BioResidue, type Biopolymer, type ChainsDrawn } from "../../../../lib/chem/biopolymer";
import { recordsLeft } from "../../../../lib/chem/entryRecords";
import { chainPlaces } from "../../../../lib/chem/chainHydrogens";
import { currentName, RESIDUES } from "../../../../lib/chem/chainResidues";
import { chainResidues } from "../../../../lib/chem/residueBonds";
import { atomsOfResidues, residueInChain, residuesOfAtoms, residuesOfChains } from "../../../../lib/chem/entryParts";
import type { Carried3D, Molecule3D, Turn3D } from "../store/types";
import { ligandGroups, stillUnknown } from "./completeness";
import { editedCopy, isResult, placesOf } from "./edit3d";
import { magnifiedOf, WORLD_PER_ANGSTROM, type Look } from "./molecule3d";

type Whole = Omit<Molecule3D, "id">;

const LOOKS: readonly Look[] = ["primary", "secondary"];

/** Where each of `keep` - places in a list, in order - is among them. */
const placesAmong = (keep: readonly number[]) => new Map(keep.map((i, k) => [i, k]));

/** What a molecule says by atom, or by bond, said of those kept. */
const saidOf = (said: Record<number, string>, at: ReadonlyMap<number, number>): Record<number, string> =>
  Object.fromEntries(Object.entries(said).flatMap(([i, text]) => (at.has(Number(i)) ? [[at.get(Number(i))!, text]] : [])));

const listed = (places: readonly number[], at: ReadonlyMap<number, number>): number[] => places.flatMap((i) => (at.has(i) ? [at.get(i)!] : []));

/**
 * What is said of the residues kept (`at`) that a chain now begins or ends
 * with, and did not: that it goes on beyond them, as where an entry gives no
 * atoms of its next residues (lib/chem/biopolymer `unseen`) - so that no
 * chain's end is made up there. A chain bonded in a ring begins and ends
 * nowhere: cut, it goes on at each of the two atoms its bond was between.
 */
function goingOn(m: Whole, bp: Biopolymer, at: ReadonlyMap<number, number>): Map<number, NonNullable<BioResidue["unseen"]>> {
  const chains = chainResidues({ atoms: m.atoms, biopolymer: bp });
  const beyond = { before: new Set<number>(), after: new Set<number>() };
  for (const places of chainPlaces(bp, chains).values()) {
    const left = places.flatMap((here, k) => (here.some((r) => at.has(r)) ? [k] : []));
    if (!left.length) continue;
    const [first, last] = [left[0], left[left.length - 1]];
    if (first > 0) places[first].forEach((r) => beyond.before.add(r));
    if (last < places.length - 1) places[last].forEach((r) => beyond.after.add(r));
  }
  const inChain = new Set(chains);
  for (const b of m.bonds)
    for (const [i, j] of [[b.a1, b.a2], [b.a2, b.a1]]) {
      const [r, s] = [bp.residueOf[i], bp.residueOf[j]];
      if (!at.has(r) || at.has(s) || !inChain.has(r) || !inChain.has(s)) continue;
      const { name } = bp.residues[r];
      const links = RESIDUES.get(name)?.links;
      if (links?.before === currentName(name, bp.names[i])) beyond.before.add(r);
      if (links?.after === currentName(name, bp.names[i])) beyond.after.add(r);
    }
  return new Map(
    [...at.keys()].flatMap((r) => {
      const { unseen } = bp.residues[r];
      const [before, after] = [beyond.before.has(r) || unseen === "before" || unseen === "both", beyond.after.has(r) || unseen === "after" || unseen === "both"];
      return before || after ? [[r, before && after ? "both" : before ? "before" : "after"] as const] : [];
    }),
  );
}

/** An entry's names and residues for the atoms kept, in order, with all its file says of them, and where each residue left is now. */
function residuesKept(bp: Biopolymer, keep: readonly number[]): { biopolymer: Biopolymer; at: Map<number, number> } {
  const residues = residuesOfAtoms(bp, keep);
  const at = placesAmong(residues);
  return {
    biopolymer: {
      ...bp,
      names: keep.map((i) => bp.names[i]),
      residueOf: keep.map((i) => at.get(bp.residueOf[i])!),
      residues: residues.map((r) => bp.residues[r]),
      structure: residues.map((r) => bp.structure[r]),
      ...recordsLeft(bp, (list) => keep.map((i) => list[i])),
    },
    at,
  };
}

/** The same of an entry's chains, saying which go on beyond the residues left; none, where no backbone atom a chain is drawn by is among the atoms kept. */
function chainsOf(m: Whole, keep: readonly number[]): { biopolymer: Biopolymer; at: Map<number, number> } | null {
  const bp = m.biopolymer;
  if (!bp || !keep.some((i) => traceKind(bp.names[i], m.atoms[i].el))) return null;
  const { biopolymer, at } = residuesKept(bp, keep);
  const beyond = goingOn(m, bp, at);
  const residues = [...at].map(([was, r]) => (beyond.has(was) ? { ...biopolymer.residues[r], unseen: beyond.get(was)! } : biopolymer.residues[r]));
  return { biopolymer: { ...biopolymer, residues }, at };
}

/** What is chosen to be seen of its chains, of the chains and the residues left: `bp`, them, `at`, where each residue of before is now. */
export function drawnOf(said: ChainsDrawn, bp: Biopolymer, at: ReadonlyMap<number, number>): ChainsDrawn | undefined {
  const { chains: ofChains, residues: ofResidues, ...entry } = said;
  const chains = ofChains?.filter((c) => bp.residues.some((r) => r.chain === c.chain));
  const [shown, hidden] = [listed(ofResidues?.shown ?? [], at), listed(ofResidues?.hidden ?? [], at)];
  const out: ChainsDrawn = {
    ...entry,
    ...(chains?.length ? { chains } : {}),
    ...(shown.length || hidden.length ? { residues: { ...(shown.length ? { shown } : {}), ...(hidden.length ? { hidden } : {}) } } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Where the bond orders of what is kept came from: unknown, where any of its ligands' are; else the least sure of what its ligands' were given from. */
function ordersOf(m: Whole, keep: readonly number[], left: ReturnType<typeof chainsOf>, at: ReadonlyMap<number, number>): Pick<Molecule3D, "bondOrders" | "unknownOrders"> {
  const bp = m.biopolymer;
  if (!m.bondOrders || !bp) return m.bondOrders ? { bondOrders: m.bondOrders } : {};
  // (a residue of a chain left with no other beside it is by itself now, as a ligand is, and what it is bonded to with it: its orders are its chain's, and known only where those are)
  const was = new Set(left ? ligandGroups(m).flat() : []);
  const bonds = m.bonds.flatMap((b) => (at.has(b.a1) && at.has(b.a2) ? [{ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! }] : []));
  const alone = left ? ligandGroups({ atoms: keep.map((i) => m.atoms[i]), bonds, biopolymer: left.biopolymer }).filter((g) => g.some((k) => !was.has(keep[k]))).flat() : [];
  const unknown = [...new Set([...listed(stillUnknown(m), at), ...(m.chainOrders ? [] : alone)])].sort((a, b) => a - b);
  // (a chain's own, taken from it with no backbone atom to be a chain by, are known where its chains' are: from the dictionary, or as chosen with their hydrogens)
  const inRun = new Set(left ? [] : chainRuns(bp, m.atoms).flatMap((run) => run.residues));
  const ofChain = !left && !m.chainOrders && keep.some((i) => inRun.has(bp.residueOf[i]));
  if (unknown.length || ofChain) return { bondOrders: "unknown", ...(left && (m.unknownOrders || alone.length) ? { unknownOrders: unknown } : {}) };
  const given = residuesOfAtoms(bp, keep).flatMap((r) => m.ligandOrders?.[r] ?? []);
  const from = (["estimated", "assigned", "dictionary"] as const).find((k) => given.includes(k)) ?? ((!left || alone.length) && m.chainOrders ? (m.chainOrders === "chosen" ? "assigned" : "dictionary") : undefined);
  // (nothing left with an order to know - a lone ion, water: none said)
  return from ? { bondOrders: from } : left ? { bondOrders: m.bondOrders } : {};
}

/** A molecule with the atoms `keep` alone, by their places in it, in order, and of its bonds none of `cut`: all it says by atom, bond and residue said of these, where it stood. */
function keeping(m: Whole, keep: readonly number[], cut: ReadonlySet<number> = new Set()): Whole {
  const at = placesAmong(keep);
  const bondsKept = m.bonds.flatMap((b, i) => (at.has(b.a1) && at.has(b.a2) && !cut.has(i) ? [i] : []));
  const bondAt = placesAmong(bondsKept);
  const left = chainsOf(m, keep);
  // (no chain of it left: its residues are kept for a file to be written by, as those of a ligand's own file are)
  const residues = left ? undefined : m.biopolymer ?? m.fileResidues;
  const {
    biopolymer: _bp, fileResidues: _file, chainsDrawn, bondOrders: _orders, unknownOrders: _unknown, chainOrders, ligandOrders, hydrogensAdded,
    measures, forming, centres, stereo, atomNumbers, locants, drawnFrom, frames, mapFrames, mirrors: _mirrors, ...rest
  } = m;
  const drawn = Object.fromEntries(LOOKS.flatMap((look) => {
    const said = left && chainsDrawn?.[look] ? drawnOf(chainsDrawn[look], left.biopolymer, left.at) : undefined;
    return said ? [[look, said]] : [];
  }));
  const orders = left && ligandOrders ? Object.fromEntries(Object.entries(ligandOrders).flatMap(([r, by]) => (left.at.has(Number(r)) ? [[left.at.get(Number(r))!, by]] : []))) : {};
  const added = hydrogensAdded?.map((h) => ({ ...h, atoms: listed(h.atoms, at) })).filter((h) => h.atoms.length);
  const measuresKept = measures?.filter((x) => x.atoms.every((i) => at.has(i))).map((x) => ({ ...x, atoms: listed(x.atoms, at) }));
  const formingKept = forming?.flatMap(([a, b]): [number, number][] => (at.has(a) && at.has(b) ? [[at.get(a)!, at.get(b)!]] : []));
  const centresKept = centres?.filter((c) => at.has(c.metal) && c.atoms.every((i) => at.has(i))).map((c) => ({ metal: at.get(c.metal)!, atoms: listed(c.atoms, at) }));
  const numbered = atomNumbers?.atoms ? listed(atomNumbers.atoms, at) : null;
  const locantsKept = locants?.flatMap(([i, text]): [number, typeof text][] => (at.has(i) ? [[at.get(i)!, text]] : []));
  const triples = (f: readonly number[]) => keep.flatMap((i) => [f[3 * i], f[3 * i + 1], f[3 * i + 2]]);
  return {
    ...rest,
    atoms: keep.map((i) => m.atoms[i]),
    bonds: bondsKept.map((i) => ({ ...m.bonds[i], a1: at.get(m.bonds[i].a1)!, a2: at.get(m.bonds[i].a2)! })),
    ...(frames ? { frames: frames.map(triples) } : {}),
    ...(mapFrames ? { mapFrames: mapFrames.map((f) => f && keep.map((i) => f[i])) } : {}),
    ...(left ? { biopolymer: left.biopolymer } : {}),
    ...(residues ? { fileResidues: residuesKept(residues, keep).biopolymer } : {}),
    ...(Object.keys(drawn).length ? { chainsDrawn: drawn } : {}),
    ...ordersOf(m, keep, left, at),
    ...(left && chainOrders ? { chainOrders } : {}),
    ...(Object.keys(orders).length ? { ligandOrders: orders } : {}),
    ...(added?.length ? { hydrogensAdded: added } : {}),
    ...(measuresKept?.length ? { measures: measuresKept } : {}),
    ...(formingKept?.length ? { forming: formingKept } : {}),
    ...(centresKept?.length ? { centres: centresKept } : {}),
    ...(stereo ? { stereo: stereoKept(m, stereo, at, bondAt) } : {}),
    ...(atomNumbers && (!numbered || numbered.length) ? { atomNumbers: { ...atomNumbers, ...(numbered ? { atoms: numbered } : {}) } } : {}),
    ...(locantsKept?.length ? { locants: locantsKept } : {}),
    ...(drawnFrom ? { drawnFrom: keep.map((i) => drawnFrom[i]) } : {}),
  };
}

/** Its stereo labels, of the atoms and bonds left in pieces nothing was taken from: a label is of all that is bonded together, and what lost some of it may have another. */
function stereoKept(m: Whole, stereo: NonNullable<Molecule3D["stereo"]>, at: ReadonlyMap<number, number>, bondAt: ReadonlyMap<number, number>): NonNullable<Molecule3D["stereo"]> {
  const near: number[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  }
  const cut = new Set(m.bonds.flatMap((b, i) => (at.has(b.a1) === at.has(b.a2) && (!at.has(b.a1) || bondAt.has(i)) ? [] : [b.a1, b.a2])));
  for (const i of cut) for (const j of near[i]) cut.add(j);
  const whole = new Map([...at].filter(([i]) => !cut.has(i)));
  const wholeBonds = new Map([...bondAt].filter(([b]) => !cut.has(m.bonds[b].a1)));
  const some = (x: { atoms: number[]; bonds: number[] }) => ({ atoms: listed(x.atoms, whole), bonds: listed(x.bonds, wholeBonds) });
  return {
    atoms: saidOf(stereo.atoms, whole),
    bonds: saidOf(stereo.bonds, wholeBonds),
    ...(stereo.chosen ? { chosen: some(stereo.chosen) } : {}),
    ...(stereo.shown ? { shown: some(stereo.shown) } : {}),
    ...(stereo.said ? { said: { atoms: saidOf(stereo.said.atoms, whole), bonds: saidOf(stereo.said.bonds, wholeBonds) } } : {}),
  };
}

const middleOf = (xyz: readonly number[], atoms: readonly number[]): THREE.Vector3 => {
  const c = new THREE.Vector3();
  for (const i of atoms) c.add(new THREE.Vector3(xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]));
  return c.divideScalar(atoms.length || 1);
};

/** Where some of a molecule's atoms stand by themselves for each to stay where it is seen, as it is turned (`turn`) and in the frame shown: a molecule is drawn about the middle of its atoms, and theirs is another. */
function standing(m: Whole, atoms: readonly number[], turn: Turn3D | undefined, frame: number): Molecule3D["at"] {
  const xyz = placesOf(m, frame);
  const by = middleOf(xyz, atoms).sub(middleOf(xyz, m.atoms.map((_, i) => i))).multiplyScalar(WORLD_PER_ANGSTROM * magnifiedOf(m));
  if (turn) by.applyQuaternion(new THREE.Quaternion(...turn));
  return { x: m.at.x + by.x, y: m.at.y + by.y, ...(m.at.z != null ? { z: m.at.z + by.z } : {}) };
}

/** The room some of a molecule's atoms take on the page where they are seen, however they are turned about their middle: a box round them. */
export function roomOf(m: Molecule3D, atoms: readonly number[], turn: Turn3D | undefined, frame = 0): { x0: number; x1: number; y0: number; y1: number } {
  const xyz = placesOf(m, frame);
  const { x, y } = standing(m, atoms, turn, frame);
  const c = middleOf(xyz, atoms);
  const r = atoms.reduce((most, i) => Math.max(most, Math.hypot(xyz[3 * i] - c.x, xyz[3 * i + 1] - c.y, xyz[3 * i + 2] - c.z)), 0) * WORLD_PER_ANGSTROM * magnifiedOf(m);
  return { x0: x - r, x1: x + r, y0: y - r, y1: y + r };
}

/** A molecule as an edit may change it: itself, or - a result, never edited - the frame it shows as a molecule of its own (utils/edit3d `editedCopy`). */
const editable = (m: Molecule3D, frame: number): Whole => {
  if (isResult(m)) return editedCopy(m, frame, placesOf(m, frame), m.stereo, m.at);
  const { id: _id, ...whole } = m;
  return whole;
};

/** How a look draws a PDB entry's chains, where nothing is chosen of them: whether as ribbons (docs/WORKSPACE.md, *Ribbons*). */
export type Ribbons = (look: Look) => boolean;

/**
 * What is chosen to be seen of the chains of `part`, made of the atoms
 * `keep` of `m`, for it to be drawn as they are: a residue whose atoms are
 * drawn, or are not, so still - whatever is near it now, a ligand taken away
 * or the residue taken from beside it.
 */
function asSeen(m: Molecule3D, part: Whole, keep: readonly number[], ribbons: Ribbons): Pick<Molecule3D, "chainsDrawn"> {
  const bp = m.biopolymer;
  const left = part.biopolymer;
  if (!bp || !left) return {};
  const drawn = LOOKS.flatMap((look) => {
    // (a residue is drawn where any atom of it is: under a ribbon, its backbone is the ribbon's)
    const { left: none } = chainLayers(bp, m.atoms, ribbons(look), m.chainsDrawn?.[look]);
    const seen = new Set(bp.residueOf.filter((_, i) => !none[i]));
    const on = residuesOfAtoms(bp, keep).map((r) => seen.has(r));
    const of = (want: boolean) => on.flatMap((shown, k) => (shown === want ? [k] : []));
    const shown = chainsChanged(left, part.atoms, ribbons(look), part.chainsDrawn?.[look], { residues: of(true), atoms: true });
    const said = chainsChanged(left, part.atoms, ribbons(look), shown, { residues: of(false), atoms: false });
    return said ? [[look, said] as const] : [];
  });
  return drawn.length ? { chainsDrawn: Object.fromEntries(drawn) } : {};
}

/**
 * A molecule without some of its atoms, and the bonds they had, and without
 * some of its other bonds - by index, as it has them - what is left standing
 * and drawn as it is seen: `turn`, how it is turned, `frame`, the one it
 * shows. Null, where no atom is left. A result's is a copy of that frame
 * (`isResult`).
 */
export function withoutParts(m: Molecule3D, gone: { atoms: Iterable<number>; bonds?: Iterable<number> }, ribbons: Ribbons, turn?: Turn3D, frame = 0): Whole | null {
  const atoms = new Set(gone.atoms);
  const keep = m.atoms.flatMap((_, i) => (atoms.has(i) ? [] : [i]));
  if (!keep.length) return null;
  const whole = editable(m, frame);
  // (a frame's own bonds, where they are found by distance, are listed afresh: the ones cut by their two atoms)
  const pair = (b: { a1: number; a2: number }) => (b.a1 < b.a2 ? `${b.a1} ${b.a2}` : `${b.a2} ${b.a1}`);
  const cut = new Set([...(gone.bonds ?? [])].flatMap((i) => (m.bonds[i] ? [pair(m.bonds[i])] : [])));
  const kept = keeping(whole, keep, new Set(whole.bonds.flatMap((b, i) => (cut.has(pair(b)) ? [i] : []))));
  const { chainsDrawn: _drawn, ...left } = kept;
  return { ...left, ...asSeen(m, kept, keep, ribbons), at: standing(whole, keep, turn, 0) };
}

/** What a part of an entry is called: its one residue, its chain where it is all of one - or nothing, being several. */
function titleOf(bp: Biopolymer, atoms: readonly number[]): string | undefined {
  const residues = residuesOfAtoms(bp, atoms);
  if (residues.length === 1) return residueInChain(bp.residues[residues[0]]);
  const { chain } = bp.residues[residues[0]];
  return chain && atomsOfResidues(bp, residuesOfChains(bp, [chain])).length === atoms.length && residues.every((r) => bp.residues[r].chain === chain) ? `Chain ${chain}` : undefined;
}

/**
 * Some of an entry's atoms as a copy takes them: a molecule of their own,
 * turned, standing and drawn as they are seen, in the frame shown. It is
 * named by its residue or its chain, beside the entry's file. What is the
 * whole entry's alone - what was laid on it, what was left out of its file -
 * is not a part's.
 */
export function partCopied(m: Molecule3D, atoms: Iterable<number>, ribbons: Ribbons, turn?: Turn3D, frame = 0): Carried3D | null {
  const bp = m.biopolymer;
  const keep = [...new Set(atoms)].filter((i) => i >= 0 && i < m.atoms.length).sort((a, b) => a - b);
  if (!bp || !keep.length) return null;
  const whole = editable(m, frame);
  const kept = keeping(whole, keep);
  const {
    superposed: _on, stack: _stack, title: _title, said: _said, made: _made, madeOf: _madeOf, edited: _edited, framesLeftOut: _frames, together: _together,
    atomsLeftOut: _out, drawnFrom: _from, drawnAs: _as, wholeWithoutH: _noH, chainsDrawn: _drawn, ...part
  } = kept;
  const title = titleOf(bp, keep);
  // (no height kept of one laid on another: by itself it stands as high above the page as any - utils/superposition3d `superposedAnew`)
  const { z, ...at } = standing(whole, keep, turn, 0);
  return {
    ...part,
    at: m.superposed || z == null ? at : { ...at, z },
    ...(title ? { title } : {}),
    ...asSeen(m, kept, keep, ribbons),
    ...(turn ? { turn } : {}),
  };
}
