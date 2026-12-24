/**
 * A PDB entry's chains given the hydrogens its file leaves out
 * (docs/WORKSPACE.md, *A protein's hydrogens*): what the chemist is asked,
 * kind of residue by kind of residue, as its card shows it
 * (ChainHydrogensCard), and the hydrogens put as chosen - with the charges
 * and bond orders that go with them - as one undo step, no atom that is
 * there moved (lib/chem/chainHydrogens).
 */
import * as THREE from "three";
import { chainHydrogens, chainResidues, chainsHaveHydrogens, chainsSurvey, chainsTotal, FORMS, isCap, type ChainMolecule, type ChainsSurvey, type Chosen, type LeftResidue, type SiteKind } from "../../../../lib/chem/chainHydrogens";
import type { BioResidue } from "../../../../lib/chem/biopolymer";
import type { EditorStore } from "../store";
import type { Molecule3D, Turn3D } from "../store/types";
import { isSkeleton, stillUnknown } from "../utils/completeness";
import { magnifiedOf, WORLD_PER_ANGSTROM } from "../utils/molecule3d";

/** An entry's chains as its card was shown them: the molecule as it was then, and what is asked and said of it. */
export type ChainsAsked = { id: number; of: ChainMolecule; survey: ChainsSurvey };

/** Whether an entry's chains can be given hydrogens: it has chains with none, nobody has said it is whole without, and it has one frame. */
export function canAddToChains(m: Molecule3D): boolean {
  const bp = m.biopolymer;
  if (!bp || m.frames?.length || m.wholeWithoutH) return false;
  const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: bp };
  return !chainsHaveHydrogens(of) && chainResidues(of).some((r) => !isCap(bp.residues[r].name));
}

/**
 * Whether the chemist is offered to say that a molecule is whole without
 * hydrogens: a skeleton - of an entry, one whose chains the card can give
 * none (they have some already, it has frames, or no residue of it is
 * whole: alpha carbons alone), so that no entry is refused with no way on.
 */
export function canBeWholeWithoutH(m: Molecule3D): boolean {
  if (!isSkeleton(m)) return false;
  return !canAddToChains(m) || !chainsSurvey({ atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! }).given.length;
}

/** What an entry's chains are asked before their hydrogens are put; none where they cannot be given any. */
export function chainsAsked(m: Molecule3D): ChainsAsked | null {
  if (!canAddToChains(m)) return null;
  const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! };
  return { id: m.id, of, survey: chainsSurvey(of) };
}

/** A kind of residue as its row names it, and one of its own residues under it. */
export const KIND_NAME: Record<SiteKind, string> = {
  his: "Histidine",
  asp: "Aspartic acid",
  glu: "Glutamic acid",
  lys: "Lysine",
  arg: "Arginine",
  cys: "Cysteine",
  hydroxyl: "OH on a metal",
  start: "Chain start, N",
  end: "Chain end, C",
  phosphate: "Chain start, 5′ phosphate",
};
/** The rows' order: what is asked before what stands chosen, and the chains' ends last. */
const ORDER = Object.keys(KIND_NAME) as SiteKind[];

/** The rows of an entry's card: each kind it has, with the places of its sites in the survey. */
export function rowsOf(survey: ChainsSurvey): { kind: SiteKind; sites: number[] }[] {
  return ORDER.flatMap((kind) => {
    const sites = survey.sites.flatMap((s, k) => (s.kind === kind ? [k] : []));
    return sites.length ? [{ kind, sites }] : [];
  });
}

/** What a row says where its residues are not all alike, and the choice that shows them one under another. */
export const EACH = "One by one";

/** The way some sites of a kind are chosen, as their row says it: each alike, or not; or still to choose. */
export function chosenOf(kind: SiteKind, sites: readonly number[], chosen: Chosen): string {
  const key = chosen[sites[0]];
  if (sites.some((k) => chosen[k] !== key)) return EACH;
  return FORMS[kind].find((f) => f.key === key)?.name ?? "Choose…";
}

/** A residue as pointing at it names it: "HIS 57 (A)". */
export const residueName = (r: BioResidue): string => `${r.name} ${r.seq}${r.iCode}${r.chain ? ` (${r.chain})` : ""}`;

/** Something said of some residues beside the choices: what, and each residue's name, its atoms, and - of one with atoms missing - which. */
export type SaidOfResidues = { said: string; residues: { name: string; atoms: number[]; more?: string }[] };

const LEFT: Record<LeftResidue["why"], string> = {
  missing: "Atoms missing, left without hydrogens",
  unknown: "Other residues, left without hydrogens",
  twice: "Two residues in one place, left without hydrogens",
  bonds: "Atoms or bonds unlike the residue's, left without hydrogens",
};

/** What a card says of an entry's chains: the residues left, the chains' gaps, and what a residue is by its bonds. */
export function saidOfChains(p: ChainsAsked): SaidOfResidues[] {
  const { survey, of } = p;
  const bp = of.biopolymer;
  const atomsOf = new Map<number, number[]>();
  bp.residueOf.forEach((r, i) => {
    const its = atomsOf.get(r);
    if (its) its.push(i);
    else atomsOf.set(r, [i]);
  });
  const one = (r: number, more?: string) => ({ name: residueName(bp.residues[r]), atoms: [...(atomsOf.get(r) ?? [])], ...(more ? { more } : {}) });
  // (one of two residues in one place: the entry may list them in turn, atom by atom, each time as a residue anew)
  const found = (r: number) => {
    const { chain, seq, iCode, name } = bp.residues[r];
    const its = one(r);
    for (let k = r + 1; k < bp.residues.length; k++) {
      const s = bp.residues[k];
      if (s.chain !== chain || s.seq !== seq || s.iCode !== iCode) break;
      if (s.name === name) its.atoms.push(...(atomsOf.get(k) ?? []));
    }
    return its;
  };
  const both = ([a, b]: readonly [number, number]) => ({ name: `${residueName(bp.residues[a])}–${residueName(bp.residues[b])}`, atoms: [...(atomsOf.get(a) ?? []), ...(atomsOf.get(b) ?? [])] });
  const left = (Object.keys(LEFT) as LeftResidue["why"][]).map((why) => ({
    said: LEFT[why],
    residues: survey.left.filter((l) => l.why === why).map((l) => (why === "twice" ? found : one)(l.residue, l.names.length ? `${why === "missing" ? "no " : ""}${l.names.join(", ")}` : undefined)),
  }));
  return [
    ...left,
    { said: "Beside a gap in the chain, or its end not in the entry", residues: survey.open.map((r) => one(r)) },
    { said: "Not known whether this is the chain's start", residues: survey.unsaid.start.map((r) => one(r)) },
    { said: "Not known whether this is the chain's end", residues: survey.unsaid.end.map((r) => one(r)) },
    { said: "Disulfides", residues: survey.disulfides.map(both) },
    { said: "On a metal", residues: survey.onMetal.map((r) => one(r)) },
    { said: "Bonded to another residue", residues: survey.linked.map(both) },
  ].filter((s) => s.residues.length);
}

/** How many hydrogens would be put as chosen, and the charge of the residues given them; null until each is chosen. */
export const totalOf = (p: ChainsAsked, chosen: Chosen) => chainsTotal(p.of, chosen);

/**
 * Where on the page a molecule stands once `added` are among its atoms, so
 * that the atoms it has are seen where they were: it is drawn, and turned,
 * about the middle of its atoms, and more atoms move that middle.
 */
function heldAt(m: Molecule3D, added: readonly { x: number; y: number; z: number }[], turn?: Turn3D): Molecule3D["at"] {
  const middle = (atoms: readonly { x: number; y: number; z: number }[]) => {
    const sum = new THREE.Vector3();
    for (const { x, y, z } of atoms) sum.add(new THREE.Vector3(x, y, z));
    return sum.divideScalar(atoms.length || 1);
  };
  const by = middle([...m.atoms, ...added]).sub(middle(m.atoms)).multiplyScalar(WORLD_PER_ANGSTROM * magnifiedOf(m));
  if (turn) by.applyQuaternion(new THREE.Quaternion(...turn));
  return { x: m.at.x + by.x, y: m.at.y + by.y, ...(m.at.z != null ? { z: m.at.z + by.z } : {}) };
}

const CHANGED = "The molecule changed while this was open: nothing was added. Ask for its hydrogens again.";

/**
 * An entry's chains given their hydrogens as chosen, as one undo step: the
 * hydrogens after its atoms, each bonded to its own and in its residue, by
 * the name an entry gives it; the residues' charges and bond orders with
 * them, and what is there seen where it was; a bond of theirs to water,
 * which is none, goes. Throws, changing nothing, where one is not chosen, or
 * the molecule is no longer as the card was shown it.
 */
export function addChainHydrogens(store: EditorStore, p: ChainsAsked, chosen: Chosen): void {
  const m = store.getState().molecules3d.find((x) => x.id === p.id);
  if (!m || !canAddToChains(m)) throw new Error(CHANGED);
  const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! };
  const same = m.atoms === p.of.atoms && m.bonds === p.of.bonds && m.biopolymer === p.of.biopolymer;
  // (its atoms may have been given anew with nothing asked of changed - its ligand's orders found: the same questions, the same answers)
  if (!same && JSON.stringify(chainsSurvey(of)) !== JSON.stringify(p.survey)) throw new Error(CHANGED);
  const r = chainHydrogens(of, chosen);
  if (!r) throw new Error("Choose each histidine's hydrogens first.");
  const bp = of.biopolymer;
  const n = m.atoms.length;
  const given = new Set(p.survey.given.filter((x) => !r.failed.includes(x)));
  const at = heldAt(m, r.hydrogens, store.getState().turns3d[p.id]);
  // (a residue by itself - one between two caps - is among what a ligand's orders are sought for: its own are given here)
  const unknown = stillUnknown(m);
  const left = unknown.filter((i) => !given.has(bp.residueOf[i]));
  const { unknownOrders: _was, ...rest } = m;
  store.getState().changeMolecule3d("add hydrogens", p.id, () => ({
    ...rest,
    at,
    atoms: [
      ...m.atoms.map((a, i) => {
        const c = r.charges.get(i);
        if (c == null || c === (a.charge ?? 0)) return a;
        const { charge: _was, ...rest } = a;
        return c ? { ...rest, charge: c } : rest;
      }),
      ...r.hydrogens.map((h) => ({ el: "H", x: h.x, y: h.y, z: h.z })),
    ],
    bonds: [
      ...m.bonds.flatMap((b, k) => {
        if (r.none.has(k)) return [];
        const order = r.orders.get(k);
        return [order == null || order === b.order ? b : { ...b, order }];
      }),
      ...r.bonds,
      ...r.hydrogens.map((h, k) => ({ a1: h.on, a2: n + k, order: 1 })),
    ],
    ...(m.drawnFrom ? { drawnFrom: [...m.drawnFrom, ...r.hydrogens.map(() => null)] } : {}),
    biopolymer: { ...bp, names: [...bp.names, ...r.hydrogens.map((h) => h.name)], residueOf: [...bp.residueOf, ...r.hydrogens.map((h) => bp.residueOf[h.on])] },
    ...(left.length < unknown.length ? (left.length ? { unknownOrders: left } : { bondOrders: "assigned" as const }) : m.unknownOrders ? { unknownOrders: m.unknownOrders } : {}),
    // (every residue of its chains given: their orders known)
    ...(p.survey.left.length || r.failed.length ? {} : { chainOrders: "chosen" as const }),
    hydrogensAdded: [...(m.hydrogensAdded ?? []), { by: "chosen" as const, atoms: bp.residueOf.flatMap((x, i) => (given.has(x) ? [i] : [])) }],
  }));
}
