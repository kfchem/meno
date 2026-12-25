/**
 * A PDB entry's chains given the hydrogens its file leaves out
 * (docs/WORKSPACE.md, *A protein's hydrogens*): what the chemist is asked,
 * kind of residue by kind of residue, as its card shows it
 * (ChainHydrogensCard), and the hydrogens put as chosen - with the charges
 * and bond orders that go with them - as one undo step, no atom that is
 * there moved (lib/chem/chainHydrogens), worked out in turns that let the
 * page go on (../utils/inTurns). Its waters are asked of on the same
 * card: left as in the entry, given hydrogens or taken off
 * (lib/chem/waterHydrogens).
 */
import { chainHydrogensInTurns, chainsHaveHydrogens, chainsSurvey, chainsTotal, FORMS, type ChainHydrogens, type ChainMolecule, type ChainsSurvey, type Chosen, type LeftResidue, type PlacedHydrogen, type SiteKind } from "../../../../lib/chem/chainHydrogens";
import { chainResidues, isCap } from "../../../../lib/chem/residueBonds";
import { atomsOfWaters, waterHydrogensInTurns, watersSurvey, type WatersSurvey } from "../../../../lib/chem/waterHydrogens";
import type { BioResidue } from "../../../../lib/chem/biopolymer";
import type { EditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { isSkeleton, stillBare, stillUnknown } from "../utils/completeness";
import { inTurns, type Turns } from "../utils/inTurns";
import { heldAs } from "../utils/molecule3d";
import { withoutAtoms } from "../utils/withoutAtoms";

/** An entry's chains and waters as its card was shown them: the molecule as it was then, and what is asked and said of it - of its chains nothing, where they have hydrogens (`chains` false). */
export type ChainsAsked = { id: number; of: ChainMolecule; chains: boolean; survey: ChainsSurvey; waters: WatersSurvey };

/** What is done with an entry's waters: left as the entry has them, given hydrogens, or taken off. */
export type WatersAs = "entry" | "hydrogens" | "off";
/** The ways its waters' row lists, as the card names them. */
export const WATERS_AS: { key: WatersAs; name: string }[] = [
  { key: "entry", name: "As in the entry" },
  { key: "hydrogens", name: "With hydrogens" },
  { key: "off", name: "Taken off" },
];

/** Whether an entry's chains can be given hydrogens: it has chains with none, nobody has said it is whole without, and it has one frame. */
export function canAddToChains(m: Molecule3D): boolean {
  const bp = m.biopolymer;
  if (!bp || m.frames?.length || m.wholeWithoutH) return false;
  const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: bp };
  return !chainsHaveHydrogens(of) && chainResidues(of).some((r) => !isCap(bp.residues[r].name));
}

/** Whether an entry whose chains have hydrogens has waters with none, which can be given theirs or taken off: it has one frame, and nobody has said it is whole without. */
export function canAddToWaters(m: Molecule3D): boolean {
  return !!m.biopolymer && !m.frames?.length && !m.wholeWithoutH && !canAddToChains(m) && stillBare(m).waters > 0;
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

/** Nothing asked of an entry's chains: they have hydrogens. */
const NOTHING: ChainsSurvey = { sites: [], left: [], given: [], disulfides: [], onMetal: [], linked: [], bonds: [], open: [], unsaid: { start: [], end: [] } };

/** What an entry's chains and waters are asked before their hydrogens are put; none where neither can be given any. */
export function chainsAsked(m: Molecule3D): ChainsAsked | null {
  const chains = canAddToChains(m);
  if (!chains && !canAddToWaters(m)) return null;
  const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! };
  return { id: m.id, of, chains, survey: chains ? chainsSurvey(of) : NOTHING, waters: watersSurvey(of) };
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

/** Something said of some residues beside the choices: what, and each residue's name, its atoms, and - of one with atoms missing - which; of no residue by name, a sentence by itself. */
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

/** What a card says of an entry's waters as they are to be: those left without hydrogens, or those that stay where the others are taken off, and why; none, left as in the entry. */
export function saidOfWaters(p: ChainsAsked, as: WatersAs): SaidOfResidues[] {
  if (as === "entry") return [];
  const { residues, residueOf } = p.of.biopolymer;
  const said = (words: (n: string) => string, which: readonly number[]): SaidOfResidues[] =>
    which.length ? [{ said: words(`${which.length.toLocaleString("en")} water${which.length === 1 ? "" : "s"}`), residues: which.map((r) => ({ name: residueName(residues[r]), atoms: residueOf.flatMap((x, i) => (x === r ? [i] : [])) })) }] : [];
  const { near, onMetal, linked, linksKnown } = p.waters;
  if (as === "hydrogens") return said((n) => `${n} too near another atom for both to be there, left without hydrogens`, near);
  return [
    ...said((n) => `${n} on a metal, not taken off`, onMetal),
    ...said((n) => `${n} the entry has bonded to another residue or to a copy of the entry beside it, not taken off`, linked),
    ...(linksKnown ? [] : [{ said: "The entry's own links are not known here, and a water they name is taken off with the others. To have it stay, open the entry's file again.", residues: [] }]),
  ];
}

/** The waters that go where they are taken off: all but those on a metal and those a LINK record names. */
const watersOff = ({ waters }: ChainsAsked) => waters.all.filter((r) => !waters.onMetal.includes(r) && !waters.linked.includes(r));

/** How many hydrogens would be put as chosen, the charge of the residues given them, and how many waters taken off; null until each is chosen. */
export function totalOf(p: ChainsAsked, chosen: Chosen, as: WatersAs = "entry"): { hydrogens: number; charge: number; off: number } | null {
  const total = p.chains ? chainsTotal(p.of, chosen) : { hydrogens: 0, charge: 0 };
  return total && { hydrogens: total.hydrogens + (as === "hydrogens" ? 2 * p.waters.bare.length : 0), charge: total.charge, off: as === "off" ? watersOff(p).length : 0 };
}

const CHANGED = "The molecule changed while this was open: nothing was added. Ask for its hydrogens again.";

/**
 * An entry's chains given their hydrogens as chosen, and its waters left,
 * given theirs or taken off (`as`), as one undo step: the hydrogens after
 * its atoms, each bonded to its own and in its residue, by the name an
 * entry gives it; the residues' charges and bond orders with them, and what
 * is there seen where it was; a bond of theirs to water, which is none,
 * goes. The waters after the chains, whose hydrogens are then there. Throws,
 * changing nothing, where one is not chosen, or the molecule is no longer
 * as the card was shown it.
 *
 * Worked out in turns that let the page go on between them (`how`), and
 * nothing changed before all of it is there: false, it was stopped before,
 * and the molecule is as it was. What was done to it meanwhile that is no
 * change of its atoms - moved on the page, measured - is kept.
 */
export async function addChainHydrogens(store: EditorStore, p: ChainsAsked, chosen: Chosen, as: WatersAs = "entry", how: Turns = {}): Promise<boolean> {
  for (;;) {
    const now = () => store.getState().molecules3d.find((x) => x.id === p.id);
    const m = now();
    if (!m || !asAsked(m, p)) throw new Error(CHANGED);
    const work = await inTurns((due) => workedOut(m, p, chosen, as, due), { most: ADDING_MOST_MS, ...how });
    if (!work) return false;
    const after = now();
    // (its atoms given anew meanwhile, or frames: asked again whether it is still as the card was shown it, and worked out on what it is now)
    if (after !== m && !(after && sameAtoms(after, m) && asAsked(after, p))) continue;
    const next = after === m ? work.next : changed(after, p, as, work);
    if (next === after) return true;
    const at = heldAs(after, next.atoms, store.getState().turns3d[p.id]);
    store.getState().changeMolecule3d(p.chains || as === "hydrogens" ? "add hydrogens" : "take waters off", p.id, () => ({ ...next, at }));
    return true;
  }
}

/** How long one turn of it is at most, in milliseconds: an entry's thousands of atoms are gone through between two looks at the clock, and the whole is to be under fifty. */
const ADDING_MOST_MS = 25;

const sameAtoms = (m: Molecule3D, of: Molecule3D | ChainMolecule) => m.atoms === of.atoms && m.bonds === of.bonds && m.biopolymer === of.biopolymer;

/** Whether a molecule is still as the card was shown it: the same atoms - or, given anew with nothing asked of changed (its ligand's orders found), the same questions, and so the same answers. */
function asAsked(m: Molecule3D, p: ChainsAsked): boolean {
  if (sameAtoms(m, p.of)) return !m.frames?.length && !m.wholeWithoutH;
  const asked = chainsAsked(m);
  return !!asked && JSON.stringify([asked.survey, asked.waters]) === JSON.stringify([p.survey, p.waters]);
}

/** What an entry is given as chosen: its chains' hydrogens, and its waters'. */
type Given = { chains: ChainHydrogens | null; waters: readonly PlacedHydrogen[] };

/** An entry's hydrogens as chosen worked out, each turn over once it is `due`, and the entry with them. */
function* workedOut(m: Molecule3D, p: ChainsAsked, chosen: Chosen, as: WatersAs, due: () => boolean): Generator<number, Given & { next: Molecule3D }> {
  const chains = p.chains ? yield* chainHydrogensInTurns({ atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! }, chosen, due) : null;
  if (p.chains && !chains) throw new Error("Choose each histidine's hydrogens first.");
  yield 0;
  const given = chains ? withChainHydrogens(m, p, chains) : m;
  yield 0;
  const waters = as === "hydrogens" ? yield* waterHydrogensInTurns({ atoms: given.atoms, bonds: given.bonds, biopolymer: given.biopolymer! }, p.waters.bare, due) : [];
  yield 0;
  const next = withWaters(given, p, as, waters);
  // (what comes after, the page's own drawing of it with it, is a turn of its own)
  yield 0;
  return { chains, waters, next };
}

/** An entry given what was worked out for it. */
const changed = (m: Molecule3D, p: ChainsAsked, as: WatersAs, { chains, waters }: Given): Molecule3D => withWaters(chains ? withChainHydrogens(m, p, chains) : m, p, as, waters);

/** An entry, its chains given theirs, with its waters as they are to be: those given hydrogens have `placed`. */
function withWaters(m: Molecule3D, p: ChainsAsked, as: WatersAs, placed: readonly PlacedHydrogen[]): Molecule3D {
  if (as === "off") return withoutAtoms(m, atomsOfWaters({ atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! }, watersOff(p)));
  return placed.length ? { ...withPlaced(m, placed), ...noted(m, new Set(p.waters.bare), m.atoms.length) } : m;
}

/** A molecule with more hydrogens: after its atoms, each bonded to its own and in its residue. */
function withPlaced(m: Molecule3D, hydrogens: readonly PlacedHydrogen[]): Molecule3D {
  const bp = m.biopolymer!;
  const n = m.atoms.length;
  return {
    ...m,
    atoms: [...m.atoms, ...hydrogens.map((h) => ({ el: "H", x: h.x, y: h.y, z: h.z, ...(h.isotope ? { isotope: h.isotope } : {}) }))],
    bonds: [...m.bonds, ...hydrogens.map((h, k) => ({ a1: h.on, a2: n + k, order: 1 }))],
    ...(m.drawnFrom ? { drawnFrom: [...m.drawnFrom, ...hydrogens.map(() => null)] } : {}),
    biopolymer: { ...bp, names: [...bp.names, ...hydrogens.map((h) => h.name)], residueOf: [...bp.residueOf, ...hydrogens.map((h) => bp.residueOf[h.on])] },
  };
}

/** Where the hydrogens of some residues' atoms were chosen, noted of the molecule: over it, as they were not in its file. */
const noted = (m: Molecule3D, residues: ReadonlySet<number>, before: number): Pick<Molecule3D, "hydrogensAdded"> => ({
  hydrogensAdded: [...(m.hydrogensAdded ?? []), { by: "chosen" as const, atoms: m.biopolymer!.residueOf.flatMap((r, i) => (i < before && residues.has(r) ? [i] : [])) }],
});

/** An entry with its chains given their hydrogens, as they were worked out (`r`). */
function withChainHydrogens(m: Molecule3D, p: ChainsAsked, r: ChainHydrogens): Molecule3D {
  const bp = m.biopolymer!;
  const given = new Set(p.survey.given.filter((x) => !r.failed.includes(x)));
  // (a residue by itself - one between two caps - is among what a ligand's orders are sought for: its own are given here)
  const unknown = stillUnknown(m);
  const left = unknown.filter((i) => !given.has(bp.residueOf[i]));
  const { unknownOrders: _was, ...rest } = m;
  const drawn: Molecule3D = {
    ...rest,
    atoms: m.atoms.map((a, i) => {
      const c = r.charges.get(i);
      if (c == null || c === (a.charge ?? 0)) return a;
      const { charge: _was, ...rest } = a;
      return c ? { ...rest, charge: c } : rest;
    }),
    bonds: [
      ...m.bonds.flatMap((b, k) => {
        if (r.none.has(k)) return [];
        const order = r.orders.get(k);
        return [order == null || order === b.order ? b : { ...b, order }];
      }),
      ...r.bonds,
    ],
  };
  return {
    ...withPlaced(drawn, r.hydrogens),
    ...(left.length < unknown.length ? (left.length ? { unknownOrders: left } : { bondOrders: "assigned" as const }) : m.unknownOrders ? { unknownOrders: m.unknownOrders } : {}),
    // (every residue of its chains given: their orders known)
    ...(p.survey.left.length || r.failed.length ? {} : { chainOrders: "chosen" as const }),
    ...noted(m, given, m.atoms.length),
  };
}
