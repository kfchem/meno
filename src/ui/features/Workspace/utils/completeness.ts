/**
 * What a molecule in 3D's file leaves out (docs/WORKSPACE.md, *Hydrogens and
 * bond orders*): a file of coordinates - XYZ, PDB, a calculation's output -
 * gives no bond orders, and an X-ray entry no hydrogens. A picture drawn as
 * if they were known misleads as one with its hydrogens hidden does, so a
 * molecule says what is missing, and what can be found is found: bond orders
 * from a SMILES by Meno itself (lib/chem/ordersFromSmiles), from where the
 * atoms stand by the RDKit plugin's worker, as hydrogens are put where the
 * atoms' geometry has them. Pure: over the molecule, and what those answer.
 */
import { lacksHydrogens as lacking } from "../../../../lib/chem/skeleton";
import type { Unmarked } from "../../../../lib/calc/output";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { chainRuns, isWater, withAdded, type Biopolymer } from "../../../../lib/chem/biopolymer";
import { bareOf, chainsHaveHydrogens, type Bare } from "../../../../lib/chem/chainHydrogens";
import { residueKind, standardName } from "../../../../lib/chem/chainResidues";
import { chainResidues, isCap } from "../../../../lib/chem/residueBonds";
import { BONDS_CHANGED, changedLines } from "../../../../lib/chem/bondsChanged";
import { leftOpen } from "../../../../lib/chem/metalBonds";
import { metal } from "../../../../lib/chem/perception/elements";
import type { Component } from "../../../../lib/chem/ccd";
import type { ParsedBond } from "../../../../lib/chem/molecule";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { NO_BOND } from "../../../../lib/chem/ordersFromSmiles";
import { tiedAtoms } from "../../../../lib/chem/tiedAtoms";
import type { Radical } from "../../../../lib/chem/perception/hydrogens";
import type { Molecule3D } from "../store/types";

/** What a molecule says of what its file leaves out, on the canvas and in a picture of it. */
export const NO_H_MARK = "No H in file";
export const ORDERS_MARK = "Bond orders unknown";
/** What a molecule says whose hydrogens, left out of its file, were added: as the chemist chose how it is protonated, or as the CCD defines them (Molecule3D `hydrogensAdded`). */
export const ADDED_MARK = "Hydrogens added";
export const CCD_HYDROGENS_MARK = "Hydrogens from the CCD";
/** What a skeleton says whose orders were estimated from its atoms' distances: its formal charges only those its heavy atoms set (a nitro group's, an azide's), how it is protonated not known. */
export const ESTIMATED_MARK = "Bond orders estimated, protonation unknown";
/** What a molecule says of the frames its file gave that were left out as it was read (lib/io/structures): "1 frame left out", "3 frames left out". */
export const leftOutMark = (frames: number) => `${frames} frame${frames === 1 ? "" : "s"} left out`;
/** What a molecule says where atoms of it stood in one place as it was read: a damaged file, or none of a molecule's. */
export const TOGETHER_MARK = "Atoms in one place";
/** What an opened optimisation says that never converged: its last geometry is no optimum (the words a step's failure uses for it). */
export const NOT_CONVERGED_MARK = "Not converged";
/** What an opened optimisation or scan says whose last point never converged - an entry marked failed: "Not converged" where none of its points did, "Last point not converged" where others did (`converged`, how many). */
export const notConvergedMark = (entries: number) => (entries > 0 ? "Last point not converged" : NOT_CONVERGED_MARK);
/** Why none of an opened output's geometries is an entry, where it is not that none converged (lib/calc/output `Unmarked`), in a few words. */
export const NO_ENTRY_WHY: Record<Unmarked, string> = {
  error: "the run ended with an error",
  cut: "the run did not come to its end",
  path: "points of a scan or a reaction path",
  unstated: "convergence not stated in this file",
  unread: "which are could not be read",
};
/**
 * What an opened optimisation or scan says of its frames that are steps on
 * the way, not entries: "4 of 21 frames are entries (converged points)"; of
 * one, "1 of 5 frames is an entry (the converged one)"; of none - none
 * converged - "No frame is an entry (none converged)", or why none is
 * (`NO_ENTRY_WHY`): "No frame is an entry (convergence not stated in this
 * file)" - of an output of one geometry too, as one of more.
 */
export function entriesMark(entries: number, frames: number, why?: Unmarked, lastUnfinished = false): string {
  if (lastUnfinished) {
    const converged = entries - 1;
    return `${entries} of ${frames} frames ${entries === 1 ? "is an entry" : "are entries"} (${converged ? `${converged === 1 ? "the converged one" : "converged points"}, and the last, not converged` : "the last, not converged"})`;
  }
  if (!entries) return `No frame is an entry (${why ? NO_ENTRY_WHY[why] : "none converged"})`;
  return `${entries} of ${frames} frames ${entries === 1 ? "is an entry (the converged one)" : "are entries (converged points)"}`;
}
/** What a molecule says of the atoms its file has and it leaves out, their element not read: "1 atom left out", "3 atoms left out". */
export const atomsLeftOutMark = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "atom" : "atoms"} left out`;

/** The most conformers named by their numbers in one of its lines, the rest counted. */
const NUMBERS_SAID = 6;

/**
 * What a calculation changed of a molecule's bonding, as each of its
 * geometries says (lib/chem/bondsChanged `BONDS_CHANGED`), a line to each
 * change: "H moved from N to O" - of an optimisation's path that of its
 * end, whichever frame is shown; of conformers, where not all changed
 * alike, with whose it is: "Conformers 3, 7: H moved from N to O".
 */
export function bondsChangedMarks(m: Pick<Molecule3D, "properties" | "numbers" | "conformerSet" | "frames">): string[] {
  const by = new Map<string, number[]>();
  (m.properties ?? []).forEach((p, f) => {
    const said = p?.[BONDS_CHANGED];
    if (said?.status !== "computed" || typeof said.value !== "string") return;
    for (const line of changedLines(said.value)) by.set(line, [...(by.get(line) ?? []), m.numbers?.[f] ?? f + 1]);
  });
  const all = 1 + (m.frames?.length ?? 0);
  return [...by].map(([line, of]) => {
    if (!m.conformerSet || of.length === all) return line;
    const more = of.length - NUMBERS_SAID;
    return `Conformer${of.length > 1 ? "s" : ""} ${of.slice(0, NUMBERS_SAID).join(", ")}${more > 0 ? ` and ${more} more` : ""}: ${line}`;
  });
}

/** The most distances left open that are said one by one, the rest counted. */
const OPEN_SAID = 3;
const OPEN_SAYS = { "H-H": "H2 or two hydrides", "Mn-O": "bonded or not" } as const;
const saidOpen = new WeakMap<object, { atoms: object; lines: string[] }>();

/**
 * What a molecule whose bonds were found from its atoms' distances says of those at a metal that say neither a bond nor none (lib/chem/metalBonds
 * `leftOpen`), a line to each kind: "Mn-O at 2.45 Å: bonded or not, left open". Of one whose file or drawing states its bonds, nothing.
 */
export function leftOpenMarks(m: Pick<Molecule3D, "atoms" | "bonds" | "bondOrders">): string[] {
  if (!m.bondOrders || m.bondOrders === "assigned") return [];
  const known = saidOpen.get(m.bonds);
  if (known?.atoms === m.atoms) return known.lines;
  const by = new Map<keyof typeof OPEN_SAYS, number[]>();
  for (const { a, d } of leftOpen(m.bonds.flatMap((b) => (b.a1 < b.a2 ? [b.a1, b.a2] : [b.a2, b.a1])), m.atoms.flatMap((x) => [x.x, x.y, x.z]), m.atoms.map((x) => x.el))) {
    const kind = m.atoms[a].el === "H" ? "H-H" : "Mn-O";
    by.set(kind, [...(by.get(kind) ?? []), d]);
  }
  const lines = [...by].map(([kind, ds]) => {
    const more = ds.length - OPEN_SAID;
    return `${kind} at ${ds.sort((p, q) => p - q).slice(0, OPEN_SAID).map((d) => d.toFixed(2)).join(", ")} Å${more > 0 ? ` and ${more} more` : ""}: ${OPEN_SAYS[kind]}, left open`;
  });
  saidOpen.set(m.bonds, { atoms: m.atoms, lines });
  return lines;
}

/** The most atoms a molecule's bond orders are sought for from its shape, at once: more, and they are left unknown. */
export const MOST_PERCEIVED = 400;

/**
 * A PDB entry's ligands: each group of bonded atoms bound to its chains -
 * residues in no run (`chainRuns`), water left out - by atom index; two
 * atoms at least (a lone ion has no bonds to order). For a molecule that
 * is no biopolymer, none.
 */
export function ligandGroups(m: Pick<Molecule3D, "atoms" | "bonds" | "biopolymer">): number[][] {
  const bp = m.biopolymer;
  if (!bp) return [];
  const inRun = new Uint8Array(bp.residues.length);
  for (const run of chainRuns(bp, m.atoms)) for (const r of run.residues) inRun[r] = 1;
  // (a cap on a chain's end is the chain's: its hydrogens and its orders come with the chain's)
  for (const r of chainResidues({ atoms: m.atoms, biopolymer: bp })) if (isCap(bp.residues[r].name)) inRun[r] = 1;
  const bound = (i: number) => !inRun[bp.residueOf[i]] && !isWater(bp.residues[bp.residueOf[i]]);
  const near: number[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    if (bound(b.a1) && bound(b.a2)) {
      near[b.a1].push(b.a2);
      near[b.a2].push(b.a1);
    }
  }
  const seen = new Uint8Array(m.atoms.length);
  const groups: number[][] = [];
  m.atoms.forEach((_, i) => {
    if (seen[i] || !bound(i) || !near[i].length) return;
    const group: number[] = [];
    const edge = [i];
    seen[i] = 1;
    while (edge.length) {
      const a = edge.pop()!;
      group.push(a);
      for (const b of near[a]) {
        if (seen[b]) continue;
        seen[b] = 1;
        edge.push(b);
      }
    }
    groups.push(group.sort((p, q) => p - q));
  });
  return groups;
}

/**
 * What an action on a molecule acts on (its bond orders found or given,
 * its hydrogens added): the ligand `atom` is part of, for a PDB entry -
 * its chains' hydrogens are chosen on a card of their own
 * (chem/chainProtonation) - or else, the molecule's every atom. Null where `atom` is in a
 * chain.
 */
export function partOf(m: Pick<Molecule3D, "atoms" | "bonds" | "biopolymer">, atom: number | null): number[] | null {
  if (!m.biopolymer) return m.atoms.map((_, i) => i);
  const groups = ligandGroups(m);
  if (atom != null) return groups.find((g) => g.includes(atom)) ?? null;
  return groups.length === 1 ? groups[0] : null;
}

/**
 * The ligand of a PDB entry that every one of `atoms` belongs to; null where one of them is in a chain, water or another ligand, or
 * there is none - and for a molecule that is no PDB entry. A metal belongs to the ligand of its own residue - a heme's iron, bonded to
 * it or not - or else to the one ligand it is bonded to; a lone ion, or one that a chain alone or several ligands hold, to none. What
 * is given is the ligand's group as any other atom of it gives it (`ligandGroups`).
 */
export function ligandOf(m: Pick<Molecule3D, "atoms" | "bonds" | "biopolymer">, atoms: readonly number[]): number[] | null {
  if (!atoms.length || !m.biopolymer) return null;
  const { residueOf } = m.biopolymer;
  const groups = ligandGroups(m);
  const [first, ...rest] = atoms.map((i) => (metal.has(m.atoms[i]?.el ?? "") ? ligandOfMetal(m.bonds, residueOf, groups, i) : (groups.find((g) => g.includes(i)) ?? null)));
  return rest.every((g) => g === first) ? first : null;
}

/** The one ligand a metal belongs to (`ligandOf`): its residue's, or else the one it is bonded to - the group it joins, less itself, in one piece. */
function ligandOfMetal(bonds: Molecule3D["bonds"], residueOf: readonly number[], groups: readonly number[][], i: number): number[] | null {
  const ofResidue = groups.filter((g) => g.some((j) => j !== i && residueOf[j] === residueOf[i]));
  if (ofResidue.length) return ofResidue.length === 1 ? ofResidue[0] : null;
  const joined = groups.find((g) => g.includes(i));
  if (!joined) return null;
  const others = joined.filter((j) => j !== i);
  const near = new Map(others.map((j) => [j, [] as number[]]));
  for (const b of bonds) {
    near.get(b.a1)?.push(b.a2);
    near.get(b.a2)?.push(b.a1);
  }
  const seen = new Set([others[0]]);
  for (const j of seen) for (const k of near.get(j)!) if (near.has(k)) seen.add(k);
  return seen.size === others.length ? joined : null;
}

type Known = Pick<Molecule3D, "atoms" | "bonds" | "biopolymer" | "bondOrders" | "unknownOrders" | "chainOrders">;

/** The atoms whose bond orders are unknown: a PDB entry's ligands' that are - all its ligands', before any were sought - or else, unknown, all of it. */
export function stillUnknown(m: Known): number[] {
  if (m.bondOrders !== "unknown") return [];
  if (!m.biopolymer) return m.atoms.map((_, i) => i);
  return m.unknownOrders ?? ligandGroups(m).flat();
}

/** Whether a molecule's bond orders are unknown as a look draws it: its file gave none and none were found or given - for a PDB entry, a ligand's - or its chains are drawn as atoms, whose own were not given. */
export function ordersUnknown(m: Known, chainsAsAtoms: boolean): boolean {
  return stillUnknown(m).length > 0 || (!!m.biopolymer && chainsAsAtoms && !m.chainOrders);
}

/**
 * Whether a molecule's file leaves out its hydrogens, as a look draws it:
 * some of it is a skeleton (lib/chem/skeleton `lacksHydrogens`) - all of
 * it; for a PDB entry, its chains, where they are drawn as atoms and none
 * of their hydrogens is listed elsewhere (lib/chem/chainHydrogens
 * `chainsHaveHydrogens`), or a ligand - unless the chemist has said it is
 * whole without any.
 */
export function noHydrogensInFile(m: Known & Pick<Molecule3D, "wholeWithoutH">, chainsAsAtoms = true): boolean {
  if (m.wholeWithoutH) return false;
  const bp = m.biopolymer;
  if (!bp) return lacksHydrogens(m, m.atoms.map((_, i) => i), m.bondOrders === "unknown");
  const open = new Set(stillUnknown(m));
  const chains = m.atoms.flatMap((_, i) => (bp.residues[bp.residueOf[i]]?.standard ? [i] : []));
  if (chainsAsAtoms && chains.length && lacksHydrogens(m, chains, true) && !bareIn({ atoms: m.atoms, bonds: m.bonds, biopolymer: bp }).some) return true;
  return ligandGroups(m).some((g) => lacksHydrogens(m, g, open.has(g[0])));
}

/** Whether some atoms of a molecule are a skeleton, their orders unknown (`unknown`) or known: Meno's one rule (lib/chem/skeleton). */
const lacksHydrogens = (m: Pick<Molecule3D, "atoms" | "bonds">, atoms: readonly number[], unknown: boolean) => lacking(m.atoms, m.bonds, unknown, atoms);

/**
 * Whether a molecule in 3D is a skeleton: its hydrogens, or some of them -
 * a PDB entry's chains', a ligand's - not there, and the chemist has not
 * said it is whole without any. Such a molecule is given no charge or
 * spin, no calculation is run on it and it is not drawn as a formula
 * (lib/chem/skeleton).
 */
export const isSkeleton = (m: Known & Pick<Molecule3D, "wholeWithoutH">): boolean => noHydrogensInFile(m, true) || (!m.wholeWithoutH && Object.values(stillBare(m)).some((n) => n > 0));

const counted = (n: number, one: string) => (n ? [`${n.toLocaleString("en")} ${one}${n === 1 ? "" : "s"}`] : []);
/** What an entry says whose chains have hydrogens and some of it none (`stillBare`): "1 residue without hydrogens", "3 residues, 2 cut chain ends, 58 waters without hydrogens"; null where all of it has them. */
export function withoutHMark(b: Bare): string | null {
  const what = [...counted(b.residues, "residue"), ...counted(b.ends, "cut chain end"), ...counted(b.waters, "water"), ...counted(b.others, "other atom")];
  return what.length ? `${what.join(", ")} without hydrogens` : null;
}

const NONE: Bare = { residues: 0, ends: 0, waters: 0, others: 0 };
const bare = new WeakMap<object, { atoms: unknown; biopolymer: unknown; v: { bare: Bare; some: boolean } }>();

/** What of an entry is bare (`bareOf`), and whether some of its chains have hydrogens: worked out once for a molecule as it is. */
function bareIn(m: Pick<Molecule3D, "atoms" | "bonds"> & { biopolymer: Biopolymer }): { bare: Bare; some: boolean } {
  const { atoms, bonds, biopolymer } = m;
  const was = bare.get(bonds);
  if (was && was.atoms === atoms && was.biopolymer === biopolymer) return was.v;
  const of = { atoms, bonds, biopolymer };
  const v = { bare: bareOf(of), some: chainsHaveHydrogens(of) };
  bare.set(bonds, { atoms, biopolymer, v });
  return v;
}

/**
 * What of a PDB entry should carry hydrogens and has none
 * (lib/chem/chainHydrogens `bareOf`), its ligands aside: residues of its
 * chains, their ends cut short, its waters. Nought for a molecule that is
 * no entry.
 */
export function stillBare(m: Pick<Molecule3D, "atoms" | "bonds" | "biopolymer">): Bare {
  const { atoms, bonds, biopolymer } = m;
  return biopolymer ? bareIn({ atoms, bonds, biopolymer }).bare : NONE;
}

/** What an entry's mark says of what is still without hydrogens: where some of its chains have them - else none has, and that is said (`NO_H_MARK`); null, nothing, or the chemist has said it is whole without. */
export function stillBareMark(m: Pick<Molecule3D, "atoms" | "bonds" | "biopolymer" | "wholeWithoutH">): string | null {
  const { atoms, bonds, biopolymer } = m;
  if (!biopolymer || m.wholeWithoutH) return null;
  const { bare, some } = bareIn({ atoms, bonds, biopolymer });
  return some ? withoutHMark(bare) : null;
}

/**
 * What is said of skeletons among the molecules written to a file of
 * coordinates, before it is: that they have no hydrogens - or, of one that
 * has some, what of it has none, an entry's waters, say - and that they are
 * written so: in an SD file (`marked`), so that no reader adds any. Null
 * where none is a skeleton.
 */
export function skeletonsWritten(ms: readonly (Known & Pick<Molecule3D, "wholeWithoutH">)[], marked: boolean): string | null {
  const lacking = ms.filter(isSkeleton);
  if (!lacking.length) return null;
  const n = lacking.length;
  if (n > 1) return `${n.toLocaleString("en")} molecules written have no hydrogens${lacking.some((m) => hasHydrogens(m)) ? ", or lack some" : ""}: they are written ${marked ? "as skeletons, so that no reader adds any" : "as they are"}.`;
  const [m] = lacking;
  const as = `it is written ${marked ? "as a skeleton, so that no reader adds any" : "as it is"}.`;
  if (!hasHydrogens(m)) return `A molecule written has no hydrogens: ${as}`;
  const { residues, ends, waters, others } = stillBare(m);
  const open = new Set(stillUnknown(m));
  // (a nucleotide by itself, in no run of a chain, is a residue among those counted, and no ligand as well)
  const inChains = new Set(m.biopolymer ? chainResidues({ atoms: m.atoms, biopolymer: m.biopolymer }).filter((r) => residueKind(m.biopolymer!.residues[r].name)) : []);
  const ligands = ligandGroups(m).filter((g) => lacksHydrogens(m, g, open.has(g[0])) && !g.every((i) => inChains.has(m.biopolymer!.residueOf[i]))).length;
  const what = [...counted(residues, "residue"), ...counted(ends, "cut chain end"), ...counted(ligands, "ligand"), ...counted(waters, "water"), ...counted(others, "other atom")];
  if (!what.length) return `A molecule written lacks some of its hydrogens: ${as}`;
  const last = what.pop()!;
  return `A molecule written has ${what.length ? `${what.join(", ")} and ` : ""}${last} without hydrogens: ${as}`;
}

/** Whether some of the molecule, or of `atoms`, has hydrogens: bond orders are sought from its shape only then. */
export function hasHydrogens(m: Pick<Molecule3D, "atoms">, atoms?: readonly number[]): boolean {
  return (atoms ?? m.atoms.map((_, i) => i)).some((i) => m.atoms[i]?.el === "H");
}

/** Whether a part of a molecule (`atoms`) can be given its hydrogens: its bond orders known, it has none yet, and the molecule has one frame. */
export function canAddHydrogens(m: Molecule3D, atoms: readonly number[] | null): boolean {
  if (!atoms?.length || m.frames?.length || hasHydrogens(m, atoms)) return false;
  return !stillUnknown(m).includes(atoms[0]);
}

/**
 * Some of a molecule's atoms - all of them, unset - as a MOL block in 3D for
 * the worker, as its first frame has them, with the bonds among them; and
 * which of the molecule's atoms each of the block's is.
 */
export function blockOf(m: Pick<Molecule3D, "atoms" | "bonds">, atoms?: readonly number[]): { molblock: string; atoms: number[] } {
  const which = atoms ? [...atoms] : m.atoms.map((_, i) => i);
  const at = new Map(which.map((a, k) => [a, k]));
  const bonds = m.bonds.flatMap((b) => {
    const a1 = at.get(b.a1);
    const a2 = at.get(b.a2);
    return a1 != null && a2 != null ? [{ a1, a2, order: b.order >= 1 && b.order <= 3 ? b.order : 1 }] : [];
  });
  const block = writeMolfile3d(
    which.map((i) => ({ el: m.atoms[i].el, x: m.atoms[i].x, y: m.atoms[i].y, z: m.atoms[i].z, ...(m.atoms[i].charge ? { charge: m.atoms[i].charge } : {}), ...(m.atoms[i].radical ? { radical: m.atoms[i].radical } : {}) })),
    bonds,
  );
  return { molblock: block, atoms: which };
}

/** A bond given another order: what was said of the one it was, that it is a quadruple bond, goes with it. */
const ofOrder = ({ quadruple: _was, ...b }: ParsedBond, order: number): ParsedBond => ({ ...b, order });

/**
 * A molecule given the bond orders, and the charges, the worker found or
 * was given for some of its atoms (`atoms`, the block's in their order; or,
 * `heavyOnly`, the atoms of a drawing, which leaves out its hydrogens but
 * those it keeps as atoms: `ofDrawing`): each bond between two of them the
 * block's, the rest as they were.
 */
export function withOrders(m: Molecule3D, atoms: readonly number[], molblock: string, heavyOnly = false): Molecule3D | null {
  const ct = readMolfile(molblock);
  if (!ct) return null;
  const which = heavyOnly ? ofDrawing(m, atoms, ct) : [...atoms];
  if (!which || ct.atoms.length !== which.length) return null;
  const order = new Map<string, number>();
  for (const b of ct.bonds) {
    const p = which[b.a1];
    const q = which[b.a2];
    if (p == null || q == null) continue;
    order.set(p < q ? `${p} ${q}` : `${q} ${p}`, b.type >= 1 && b.type <= 3 ? b.type : 1);
  }
  const bonds = m.bonds.map((b) => {
    const o = order.get(b.a1 < b.a2 ? `${b.a1} ${b.a2}` : `${b.a2} ${b.a1}`);
    return o != null && o !== b.order ? ofOrder(b, o) : b;
  });
  const charged = new Map(which.flatMap((i, k) => (i == null ? [] : [[i, ct.atoms[k].charge ?? 0] as const])));
  const atomsNow = m.atoms.map((a, i) => {
    const c = charged.get(i);
    if (c == null || c === (a.charge ?? 0)) return a;
    const { charge: _was, ...rest } = a;
    return c ? { ...rest, charge: c } : rest;
  });
  return { ...m, atoms: atomsNow, bonds };
}

/**
 * Which atom of the molecule each atom of its drawing (`ct`, as `drawing_of` gives it) is, of those asked of (`atoms`): its heavy atoms,
 * and the hydrogens it keeps as atoms - an imine's N-H, H2's (lib/chem/tiedAtoms) - none for one of several alike. Null where the heavy
 * atoms are not the molecule's.
 */
function ofDrawing(m: Molecule3D, atoms: readonly number[], ct: NonNullable<ReturnType<typeof readMolfile>>): (number | null)[] | null {
  const tied = tiedAtoms(
    { atoms: atoms.map((i) => m.atoms[i]), bonds: bondsAmong(m, atoms) },
    { atoms: ct.atoms.map((a, id) => ({ id, el: a.symbol, isotope: a.mass })), bonds: ct.bonds.map((b) => ({ a: b.a1, b: b.a2 })) },
  );
  const out: (number | null)[] = ct.atoms.map(() => null);
  tied.forEach((k, i) => k != null && (out[k] = atoms[i]));
  return out.every((i, k) => i != null || ct.atoms[k].symbol === "H") && ct.atoms.length ? out : null;
}

/**
 * A molecule given bond orders and formal charges for some of its atoms
 * (`atoms`), as an estimate made of them alone, or a SMILES of them, gives
 * them: `orders`, each bond's among them by its place in `bonds`, the
 * molecule's bonds between two of them in turn; `charges`, each atom's in
 * turn; and, where it matters which of a bond's two atoms is its first - the
 * one that lends a coordination bond's pair - `first`, by its place in
 * `atoms`, bond by bond. A bond given the order `NO_BOND` is taken away.
 * `radicals`, each atom's unpaired electrons in turn, and `valences`, how
 * many bonds and hydrogens it has in all where its element and charge do not
 * say so, where they are given; `quadruple`, whether each bond, of order 3,
 * is a quadruple one - not given, one that was and keeps its order still is.
 * Its other bonds and atoms as they were.
 */
export function withPartOrders(m: Molecule3D, atoms: readonly number[], orders: readonly number[], charges: readonly number[], first?: readonly number[], radicals?: readonly (Radical | undefined)[], valences?: readonly (number | undefined)[], quadruple?: readonly boolean[]): Molecule3D {
  const at = new Map(atoms.map((a, k) => [a, k]));
  let k = 0;
  const bonds = m.bonds.flatMap((b) => {
    if (!at.has(b.a1) || !at.has(b.a2)) return [b];
    const order = orders[k];
    const lent = first && atoms[first[k]] === b.a2;
    const same = order === b.order && (!quadruple || quadruple[k] === isQuadruple(b));
    const now = same ? b : { ...ofOrder(b, order), ...(quadruple?.[k] ? { quadruple: true as const } : {}) };
    k++;
    if (order === NO_BOND) return [];
    return [lent ? { ...now, a1: b.a2, a2: b.a1 } : now];
  });
  const atomsNow = m.atoms.map((a, i) => {
    const k = at.get(i);
    if (k == null) return a;
    const radical = radicals ? radicals[k] : a.radical;
    const valence = valences ? valences[k] : a.valence;
    if (charges[k] === (a.charge ?? 0) && radical === a.radical && valence === a.valence) return a;
    const { charge: _charge, radical: _radical, valence: _valence, ...rest } = a;
    return { ...rest, ...(charges[k] ? { charge: charges[k] } : {}), ...(radical ? { radical } : {}), ...(valence != null ? { valence } : {}) };
  });
  return { ...m, atoms: atomsNow, bonds };
}

/** The bonds among some of a molecule's atoms (`atoms`), each by those atoms' places, with the order it has now: as an estimate, or a SMILES, is asked of them, in the molecule's order. */
export function bondsAmong(m: Pick<Molecule3D, "bonds">, atoms: readonly number[]): { a1: number; a2: number; order: number }[] {
  const at = new Map(atoms.map((a, k) => [a, k]));
  return m.bonds.flatMap((b) => (at.has(b.a1) && at.has(b.a2) ? [{ a1: at.get(b.a1)!, a2: at.get(b.a2)!, order: b.order }] : []));
}

/**
 * A molecule given hydrogens (`given`: the atom each is on, and where it
 * stands), after its atoms: each bonded to its atom, in the same residue of
 * a biopolymer, or of the residues its file told of; tied to no atom of a
 * drawing. Asked of a molecule of one frame: any other would have none of
 * them.
 */
export function withHydrogens(m: Molecule3D, given: readonly { on: number; x: number; y: number; z: number }[]): Molecule3D {
  const n = m.atoms.length;
  // (each by the atom it is on, and by its element's symbol alone: a PDB file written gives it a name free in its residue)
  const inResidues = given.map(({ on }) => ({ name: "H", on }));
  return {
    ...m,
    atoms: [...m.atoms, ...given.map(({ x, y, z }) => ({ el: "H", x, y, z }))],
    bonds: [...m.bonds, ...given.map((h, k) => ({ a1: h.on, a2: n + k, order: 1 }))],
    ...(m.drawnFrom ? { drawnFrom: [...m.drawnFrom, ...given.map(() => null)] } : {}),
    ...(m.biopolymer ? { biopolymer: withAdded(m.biopolymer, inResidues) } : {}),
    ...(m.fileResidues ? { fileResidues: withAdded(m.fileResidues, inResidues) } : {}),
  };
}

const pairOf = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

/**
 * A PDB entry given its residues' bond orders and formal charges as the
 * Chemical Component Dictionary defines each residue (`components`, by
 * residue name): a residue whose every atom the component names, with its
 * element, and whose every bond within it the component has - single,
 * double or triple - takes the component's; any other is left as it was,
 * and so is one given its hydrogens as the chemist chose: its orders and
 * charges are the ones chosen with them.
 * Bonds between residues (a peptide's, a disulfide, a ligand's link) stay
 * as they are. Its ligands so given are known; its chains, where every
 * residue of them was given. Null where it is no PDB entry; `given`, the
 * residues given, by place.
 */
export function withComponents(m: Molecule3D, components: ReadonlyMap<string, Component>): { molecule: Molecule3D; given: number[] } | null {
  const bp = m.biopolymer;
  if (!bp) return null;
  const members: number[][] = bp.residues.map(() => []);
  m.atoms.forEach((_, i) => members[bp.residueOf[i]].push(i));
  const inside: number[][] = bp.residues.map(() => []);
  m.bonds.forEach((b, k) => {
    if (bp.residueOf[b.a1] === bp.residueOf[b.a2]) inside[bp.residueOf[b.a1]].push(k);
  });
  const orders = new Map<number, number>();
  const charges = new Map<number, number>();
  const given: number[] = [];
  const chosen = new Set((m.hydrogensAdded ?? []).flatMap((g) => (g.by === "chosen" ? g.atoms.map((i) => bp.residueOf[i]) : [])));
  bp.residues.forEach((residue, r) => {
    const c = components.get(standardName(residue.name));
    if (!c || chosen.has(r) || isWater(residue) || !members[r].length) return;
    const atomOf = new Map(c.atoms.map((a) => [a.name, a]));
    const named = members[r].map((i) => atomOf.get(bp.names[i]));
    if (named.some((a, k) => !a || a.element.toUpperCase() !== m.atoms[members[r][k]].el.toUpperCase())) return;
    const orderOf = new Map(c.bonds.map((b) => [pairOf(b.a, b.b), b.order]));
    const found: [number, number][] = [];
    for (const k of inside[r]) {
      const order = orderOf.get(pairOf(bp.names[m.bonds[k].a1], bp.names[m.bonds[k].a2]));
      // (a bond the component has not, or not as single, double or triple: the residue is not the component's as drawn)
      if (order == null) return;
      found.push([k, order]);
    }
    for (const [k, order] of found) orders.set(k, order);
    members[r].forEach((i, k) => charges.set(i, named[k]!.charge));
    given.push(r);
  });
  const bonds = m.bonds.map((b, k) => {
    const order = orders.get(k);
    return order != null && order !== b.order ? ofOrder(b, order) : b;
  });
  const atoms = m.atoms.map((a, i) => {
    const c = charges.get(i);
    if (c == null || c === (a.charge ?? 0)) return a;
    const { charge: _was, ...rest } = a;
    return c ? { ...rest, charge: c } : rest;
  });
  const done = new Set(given);
  const left = stillUnknown(m).filter((i) => !done.has(bp.residueOf[i]));
  const chains = chainResidues({ atoms: m.atoms, biopolymer: bp });
  const { unknownOrders: _was, ...rest } = m;
  const molecule: Molecule3D = {
    ...rest,
    atoms,
    bonds,
    ...(m.bondOrders === "unknown" ? (left.length ? { bondOrders: "unknown" as const, unknownOrders: left } : { bondOrders: "dictionary" as const }) : {}),
    ...(chains.length && chains.every((r) => done.has(r) || chosen.has(r)) && chains.some((r) => done.has(r)) ? { chainOrders: "dictionary" as const } : {}),
  };
  return { molecule, given };
}
