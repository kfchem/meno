/**
 * A drawn structure made in 3D: its conformers, by the plugin that fills
 * that role (RDKit's: embedded, then minimised in MMFF94), set on the page as a molecule in
 * 3D that rises out of the drawing - laid over it at first, turned to match
 * it - and comes to rest beside it, tied to it atom by atom
 * (docs/WORKSPACE.md, stage 2).
 */
import { LIGANDS_NOT_STATED, metalNotStated, notStatedAt, NOT_STATED_WHY } from "../../../../lib/chem/ligandsNotStated";
import { repeatState } from "../../../../lib/chem/repeatCount";
import { repeatsWhy, unitsWritten, WRITTEN_MOST, WRITTEN_MOST_3D } from "./repeatUnits";
import { placesOf } from "../utils/edit3d";
import * as THREE from "three";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { ChemRefusal, type ChemClient, type Conformers, type Like } from "../../../../lib/roles/client";
import type { OptionValues } from "../../../../lib/options";
import { conformersSoughtOf, MOST_CONFORMERS, RING_CONFORMERS, roundsAsked, soughtNumber } from "../../../../lib/chem/conformersSought";
import { inRounds, roundsSaid, RoundsSearch, SEARCH_BUDGET_MS } from "./conformerRounds";
import { growingJudge, shownOf as pageShownOf, type GrowingJudge, type ShownWith } from "./growing";
import { configurationIn, lone, partsAlone, sameConfiguration, takesNoSearch, wholeOf } from "./partsAlone";
import { roundsJudge } from "./roundsJudge";
import { WITHIN_3D, type CalculationSettings, type ChemistrySettings } from "../../../../lib/settings/appSettings";
import { pageThreadsOf } from "../../../../lib/jobs";
import { chemMolblock, isElementSymbol, molIndex } from "../../../../lib/roles/molblock";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { COORDINATION_BOND, type ParsedBond } from "../../../../lib/chem/molecule";
import { abbreviationOf } from "../../../../lib/chem/abbreviations";
import { ionsBeside } from "../../../../lib/chem/chargeWritten";
import { bondsWantedAlone, readAlone } from "../../../../lib/chem/labelOnBonds";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { hydrogenIsotope } from "../../../../lib/chem/perception/elements";
import { skeletonWhy } from "../../../../lib/chem/skeleton";
import { isSkeleton } from "../utils/completeness";
import { hydrogensAddedSaid, withHydrogensOneWay } from "./hydrogensOneWay";
import { editorModelOf, processFileContent } from "../utils/io";
import type { Arrow, Grown3D, Model, Molecule3D, Plus, Turn3D } from "../store/types";
import { turnOnto } from "../utils/align3d";
import { signatureOf } from "../utils/drawnLink";
import { groupShape } from "../utils/groupShape";
import { bondsAt, lookOf, solidOf } from "../utils/molecule3d";
import { laidOut, runsAsCame, structuresIn } from "./cleanUp";
import { runsIn3dOf } from "../../../../lib/chem/cip/in3d";
import { tiedAtoms } from "../../../../lib/chem/tiedAtoms";
import { givenOf, type Given } from "./givenConfiguration";
import { boundToMiddles, facesHeld, facesInSpace } from "./facesDrawn";
import { FaceNotMade, facesMade } from "./facesMade";
import type { FaceHand } from "../../../../lib/chem/perception/faceHands";
import { arrangementsMarked } from "./arrangementsMarked";
import { unplacedLaidOut } from "./fromSmiles";
import { formulaReadOff, MOST_DRAWN } from "./formulaReadOff";
import { netCharge, type DrawingFrom3d, type NetCharge, type Unsaid } from "../../../../lib/chem/drawingFrom3d";
import { metal } from "../../../../lib/chem/perception/elements";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { readsQuadruple } from "../../../../lib/chem/quadrupleSgroup";
import { forFlatReaders, undrawnHydrogens } from "./drawing";
import { greatest, least } from "../../../../lib/chem/lists";
import { drawnBox } from "../../../../utils/importers";
import { atomCalled, calledIn } from "./bondedOut";
import { etaBound } from "./etaBound";
import { factor } from "../../../../lib/units";
import { shownConformers } from "./shownConformers";
import { isomersToMake, withChosen, withOwnCip, type OpenStereo, type ToMake } from "./openStereo";
import { axesSent, blocksRead, type BlocksRead, type StereoAsked } from "./menoIsomers";
import { arrangementsMade, bySense, hasConfiguration, madeAs, mirroredConfiguration, mirroredPart, notKept, reflectedConformers, sidesNotGiven } from "./pageMirror";
import { placesSaid } from "./placesSaid";
import { MOST_ISOMERS, type Configuration, type IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { unmarked } from "../../../../lib/chem/askedAs";
import { groupName, sentOf, type ConfiguredAxis } from "../../../../lib/chem/perception/stereo/configuration";
import { keptMade, madeChecksOf, metalHoldsOf } from "../../../../lib/chem/metalHolds";
import { partsOf, partsSideBySide } from "./partsApart";
import { GAP, placeBeside } from "./besideDrawings";

export { linkOf, signatureOf } from "../utils/drawnLink";

/**
 * How long a structure's conformers may take: a large one's, on a slow machine, minutes. Fifteen of them
 * since 2026-10-20, when how many are sought became the molecule's to say: a ciclosporin took 2.5 minutes
 * here and a vancomycin 2.4, which on a machine half as quick is past the five minutes this allowed before.
 * The chemist need not wait it out - Stop, while a 3D structure is being made, stops the plugin's worker
 * and lets the question go at once.
 */
export const CONFORMERS_MS = 15 * 60_000;

/**
 * A structure as the plugin is asked about it, and which of the drawing's
 * atoms and bonds each of the block's is; made again, where the one made
 * before has its atoms (`likeOf`).
 */
export type Block = {
  molblock: string;
  atoms: number[];
  bonds: number[];
  part: Model;
  /** The structure as it is drawn, where `part` is it with its repeat units written out; else `part` is. */
  drawn?: Model;
  like?: Like;
  /** Its bonds from a metal to a star at a ring's, chain's or double bond's centre, by atom place in the block as written: the metal and the atoms (`centresIn`). */
  centres?: { metal: number; atoms: number[] }[];
  /** The atoms its repeat units' further copies are of, by id (chem/repeatUnits): the block's after its drawing's own, each no atom of the drawing. */
  copies?: number[];
  /** Its coordination bonds - drawn as a dative arrow or as a coordination bond, a donor's to its metal - by place among its bonds as written, each written from the atom that lends its pair. */
  coordination?: number[];
  /** Its quadruple bonds, by place among its bonds as written, each written as a triple bond with the word on its two atoms (lib/chem/quadrupleSgroup). */
  quadruple?: number[];
};

/**
 * Whether the drawing still holds each block as it was when its 3D
 * structure was asked for: its atoms there, as they were, and the bonds
 * among them. Making one takes a while - and a question about its
 * stereochemistry may wait - and an undo meanwhile left a molecule of a
 * structure no longer drawn, tied to atoms gone, the undone step past
 * redoing. Edits elsewhere on the page do not count.
 */
export function blocksStill(blocks: readonly Block[], model: Model): boolean {
  // (a hydrogen bond drawn or taken away meanwhile changes no structure: no block holds one, `blocksOf`)
  const structure = { ...model, bonds: model.bonds.filter((b) => !b.hydrogen) };
  return blocks.every((b) => groupShape(b.drawn ?? b.part, b.atoms) === groupShape(structure, b.atoms));
}

/**
 * Whether a structure stands for a molecule to make in 3D: any with a bond;
 * and a lone atom that stands for more than itself (the maintainer,
 * 2026-10-13) - an element with the H it carries (C is CH4, O H2O, N NH3),
 * or a label Meno knows, written out as what it stands for (THF, DMSO,
 * MeOH, Et3N). A bare atom - Na+, Cl-, a lone metal, a label of nothing
 * known - is no molecule to make. Nor is one whose composition its
 * drawing does not state (`notStatedWhy`), or that has more than `most`
 * atoms drawn once its repeat units are written out.
 */
export function standsForMolecule(part: Model, most = WRITTEN_MOST_3D): boolean {
  return !notStatedWhy(part, most) && moleculeDrawn(part);
}

/** Whether a structure as drawn is a molecule, whatever its composition: any but a bare atom. */
function moleculeDrawn(part: Model): boolean {
  if (part.bonds.length > 0) return true;
  if (part.atoms.length !== 1) return false;
  const [a] = part.atoms;
  if (a.abbrev || !isElementSymbol(a.el)) return !!a.abbrev || (!!abbreviationOf(a.el) && bondsWantedAlone(a.el) == null) || (!!ionsBeside(a.el) && !!readAlone(a));
  return (undrawnHydrogens(part).get(a.id) ?? 0) > 0;
}

/**
 * Why a structure's composition is not stated - a metal's ligands (lib/chem/ligandsNotStated), or how often a repeat unit comes
 * (lib/chem/repeatCount; its units that cannot be written out within `most` atoms too) - in a sentence's end, and the state's name,
 * where a step counts what it set aside; null where it is. What claims a composition asks this first: none is given where it says why.
 */
export function notStatedWhy(part: Model, most = WRITTEN_MOST): { why: string; state: string } | null {
  if (notStatedIn(part).length) return { why: NOT_STATED_WHY, state: LIGANDS_NOT_STATED };
  const why = repeatsWhy(part, most);
  return why ? { why, state: repeatState(why) } : null;
}

/** The bare atoms among the structures that hold these atoms (`structuresIn`): left out of a 3D structure, one atom alone having none. */
export function bareAtomsOf(model: Model, atoms: Iterable<number>): Model["atoms"] {
  return structuresIn(model, atoms)
    .filter((part) => !standsForMolecule(part))
    .map((part) => {
      const metal = notStatedIn(part)[0];
      const left = metal ?? part.atoms[0];
      const why = notStatedWhy(part, WRITTEN_MOST_3D);
      if (why) leftNotStated.set(left, metal ? { why: why.why } : { why: why.why, unit: true });
      return left;
    });
}

/** The atoms `bareAtomsOf` gave for a structure left out because its composition is not stated, not for one atom alone: why, and whether for its repeat units, which no one atom of it names. */
const leftNotStated = new WeakMap<Model["atoms"][number], { why: string; unit?: true }>();

/**
 * The atoms of a structure that are a metal whose ligands are not stated (lib/chem/ligandsNotStated): LnPd, MgX, or a metal an L
 * or an X is bonded to. Such a structure has no composition to make in 3D, so none is made: it is left out as a bare atom is, by
 * the same path, and the chemist told why. An atom list (its `list`) is no ligand token.
 */
export function notStatedIn(part: Model): Model["atoms"] {
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const labels = part.atoms.map((a) => (a.list ? "" : a.el));
  const bonds = part.bonds.flatMap((b) => {
    const p = index.get(b.a);
    const q = index.get(b.b);
    return p == null || q == null ? [] : [[p, q] as const];
  });
  return notStatedAt(labels, bonds).map((i) => part.atoms[i]);
}

/** Why the structure an atom left out of a 3D structure (`bareAtomsOf`) stands for was left out, where its composition is not stated. */
export const leftWhy = (a: Model["atoms"][number]): string | null => leftNotStated.get(a)?.why ?? (isNotStated(a) ? NOT_STATED_WHY : null);

/** Whether an atom left out of a 3D structure (`bareAtomsOf`) stands for a structure whose composition is not stated, rather than for one atom alone. */
export const isNotStated = (a: Model["atoms"][number]): boolean => leftNotStated.has(a) || (!a.list && !!metalNotStated(a.el));

/** A bare atom as the chemist is told of it: its label and its charge - Na+, Cl−, Ca2+. */
function nameOf(a: Model["atoms"][number]): string {
  const q = a.charge ?? 0;
  return a.el + (q ? `${Math.abs(q) > 1 ? Math.abs(q) : ""}${q > 0 ? "+" : "\u2212"}` : "");
}

/**
 * What the chemist is told of the bare atoms left out of a 3D structure:
 * that one atom alone has none - by itself, where it was all there was;
 * else named, as counter-ions left out of a salt made in 3D.
 */
export function bareWords(bare: Model["atoms"], madeAny: boolean): string {
  const units = bare.filter((a) => leftNotStated.get(a)?.unit);
  const unstated = bare.filter((a) => isNotStated(a) && !units.includes(a));
  const lone = bare.filter((a) => !isNotStated(a));
  const said: string[] = [];
  // (a structure with repeat units by them, no one atom of it naming it: each reason once)
  const others = madeAny || lone.length > 0 || unstated.length > 0;
  for (const why of new Set(units.map((a) => leftNotStated.get(a)!.why))) said.push(others ? `A structure was left out: ${why}.` : `No 3D structure: ${why}.`);
  if (lone.length) said.push(madeAny || unstated.length ? `${bareNames(lone)} ${lone.length > 1 ? "were" : "was"} left out: one atom alone has no 3D structure.${madeAny ? takenAlong(lone) : ""}` : "One atom alone has no 3D structure.");
  if (unstated.length) said.push(`${bareNames(unstated)} ${madeAny || lone.length ? (unstated.length > 1 ? "were left out" : "was left out") : unstated.length > 1 ? "have no 3D structure" : "has no 3D structure"}: ${NOT_STATED_THEIR(unstated.length)}.`);
  return said.join(" ");
}

/**
 * How bare atoms left out beside others made are taken along, said after
 * them: *Make one structure* (PartMenu, utils/joinedParts) makes an ion and
 * its counter-ion one structure, made in 3D as one molecule.
 */
function takenAlong(lone: Model["atoms"]): string {
  const many = lone.length > 1;
  const with_ = lone.every((a) => (a.charge ?? 0) !== 0) ? (many ? "their counter-ions" : "its counter-ion") : many ? "the structures they belong to" : "the structure it belongs to";
  return ` To take ${many ? "them" : "it"} with ${with_}, select ${many ? "them together" : "both"}, right-click and choose Make one structure first.`;
}

/** Why a structure with a metal whose ligands are not stated has no 3D structure, of one or of more. */
const NOT_STATED_THEIR = (n: number) => (n === 1 ? NOT_STATED_WHY : "their ligands are not stated");

/** Bare atoms named, in a list: "Na+", "Na+ and Cl−", "Na+, Cl− and Ca2+". */
export function bareNames(bare: Model["atoms"]): string {
  const names = bare.map(nameOf);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
}

/**
 * Whether a part is one a step on structures drawn is asked about, as it is
 * drawn: any that stands for a molecule (`standsForMolecule`), and a lone
 * atom of an element besides - Na+, Cl-, a lone metal, which has no 3D
 * structure but is part of what was drawn: a salt's counter-ion one of its
 * parts, counted in its weight. A label of nothing known alone has no
 * element to give.
 */
export function asDrawn(part: Model): boolean {
  if (standsForMolecule(part, WRITTEN_MOST)) return true;
  if (repeatsWhy(part)) return false;
  const [a] = part.atoms;
  return part.atoms.length === 1 && !a.abbrev && isElementSymbol(a.el);
}

/**
 * The structures that hold these atoms (`structuresIn`), each as the plugin is asked about it; a bare atom's none (`standsForMolecule`).
 * What a hydrogen bond alone joins is two structures, each asked about alone and made in 3D side by side, and it is in neither, so no
 * embedding takes it for a bond.
 */
export function blocksOf(model: Model, atoms: Iterable<number>, keep: (part: Model) => boolean = standsForMolecule): Block[] {
  return structuresIn(model, atoms)
    .filter((part) => keep(part))
    .map(countedBlockOf);
}

/** The structures `blocksOf` makes blocks of for these atoms, each as a part of the drawing, with nothing asked of them: what a 3D structure of them would make. */
export function structuresMade(model: Model, atoms: Iterable<number>): Model[] {
  return structuresIn(model, atoms).filter((part) => standsForMolecule(part));
}

/**
 * A structure drawn as `blockOf` gives it, its repeat units there as often as their counts say (./repeatUnits): the drawing's own atoms
 * first, in their order, as in any block; the copies after them (`copies`), each no atom of the drawing in what is made.
 */
function countedBlockOf(part: Model): Block {
  const written = unitsWritten(part);
  if ("why" in written || !written.atomOf.size) return blockOf(part);
  const block = blockOf(written.model);
  return {
    ...block,
    atoms: part.atoms.map((a) => a.id),
    bonds: block.bonds.map((id) => written.bondOf.get(id) ?? id),
    copies: written.model.atoms.slice(part.atoms.length).map((a) => written.atomOf.get(a.id)!),
    drawn: part,
  };
}

/** A structure drawn, as the plugin is asked about it (`blocksOf`): as it is drawn, a repeat unit once. */
export function blockOf(part: Model): Block {
  // (a ring or chain bound to a metal through all its atoms, as one multi-centre bond: etaBound. A bare atom - Na+, a
  //  lone metal - as Meno counts it, with no hydrogens, which a reader would add to a lone Na: its valence written,
  //  none, where the drawing sets none of its own. A water or a methane beside one, as a text of several parts gives
  //  them, keeps its own)
  const bare = !moleculeDrawn(part);
  const hs = undrawnHydrogens(part);
  const asked = etaBound(bare ? { ...part, atoms: part.atoms.map((a) => (hs.get(a.id) ? a : { ...a, valence: a.valence ?? 0 })) } : part);
  const index = molIndex(asked);
  // (a centre the drawing shows by depth alone - a cage in perspective, no wedge - given the wedge that says it, as a file is:
  //  chem/drawing `forFlatReaders`. It adds an H where the engine drew one, after every atom and bond of the part and its
  //  stars, so the places the part's atoms and bonds hold in the block - those `index` and `atoms` name - stay as they are)
  const molblock = chemMolblock(forFlatReaders(asked));
  const centres = centresIn(molblock);
  // (a dative arrow or a coordination bond between two atoms - not a multi-centre bond's to its star, which is none of the molecule's bonds)
  const coordination = index.bonds.flatMap((b, i) => ((b.dative || b.coordination) && !b.endpoints?.length ? [i] : []));
  const quadruple = index.bonds.flatMap((b, i) => (isQuadruple(b) ? [i] : []));
  return {
    ...(centres.length ? { centres } : {}),
    ...(coordination.length ? { coordination } : {}),
    ...(quadruple.length ? { quadruple } : {}),
    molblock,
    // (the drawing's own atoms: the stars etaBound adds come after them, and are no atoms of the drawing)
    atoms: part.atoms.map((a) => a.id),
    bonds: index.bonds.map((b) => b.id),
    part,
  };
}

/** The parts of a structure drawn, as a step on structures drawn is asked about them (`asDrawn`): a bare atom's too. */
export function drawnBlocksOf(model: Model, atoms: Iterable<number>): Block[] {
  return blocksOf(model, atoms, asDrawn);
}

/**
 * The parts of a structure drawn as they are counted, with nothing written: what *Check structures* reads. Each is one of `asDrawn`'s, or
 * one structure of several pieces with no bond in any (*Make one structure*: Na+ and Cl-, two waters) where a piece is one of them. A ring
 * or chain bound to a metal through all its atoms is one multi-centre bond (etaBound), as in the block. A lone D or T, hydrogen by its
 * isotope's own symbol, is a part as a lone H is.
 */
export function partsAsked(model: Model, atoms: Iterable<number>): Model[] {
  const pieces = (part: Model) => structuresIn({ ...part, atoms: part.atoms.map(({ joined: _, ...a }) => a) }, part.atoms.map((a) => a.id));
  return structuresIn(model, atoms)
    .filter((part) => asDrawn(part) || (part.atoms.length === 1 && hydrogenIsotope.has(part.atoms[0].el)) || (part.atoms.length > 1 && !notStatedIn(part).length && pieces(part).some(asDrawn)))
    .map(etaBound);
}

/**
 * What a structure leaves open: its stereocentres and double bonds drawn without a configuration, by id - only where the choice changes
 * the compound (chem/menoIsomers `leftByMeno`) - its runs of cumulated double bonds among those bonds (`runs`, each one place), the AND
 * and OR groups whose halves are made (by name: "and1"), and how many stereoisomers there are - past the ways Meno's count tries, at
 * most that many (`upTo`).
 */
export type Open = { atoms: number[]; bonds: number[]; runs?: number[][]; groups: { kind: "and" | "or"; name: string }[]; isomers: number; upTo?: true };

/** What a block leaves open (chem/openStereo `isomersToMake`), in the drawing's ids. */
export function openIn(block: Block, made: { open: OpenStereo; count: number; upTo?: true }): Open {
  // (one of a repeat unit's copies by the atom it is a copy of: counted for each)
  const drawn = [...block.atoms, ...(block.copies ?? [])];
  return {
    atoms: made.open.left.atoms.map((i) => drawn[i]).filter((id) => id != null),
    bonds: made.open.left.bonds.map((i) => block.bonds[i]).filter((id) => id != null),
    runs: made.open.left.cumulated.map((r) => r.map((i) => block.bonds[i]).filter((id) => id != null)).filter((r) => r.length > 0),
    groups: made.open.groups.groups.map((g) => ({ kind: g.kind, name: groupName(g) })),
    isomers: made.count,
    ...(made.upTo ? { upTo: true as const } : {}),
  };
}

/**
 * What the card that asks before 3D is made says (Ask3D): its title, and why the structure can be more than one stereoisomer - its stereo
 * drawn without a configuration (a run of two or four cumulated double bonds one chiral axis, of three one double bond), and its AND and
 * OR groups, each named as it is drawn - and how many it can be: either of two, any of more, any of up to a bound past the ways Meno's
 * count tries. All of them are offered (`all`) only where each structure has at most MOST_ISOMERS: never a part of them made.
 */
export function askWords(open: readonly Open[]): { title: string; said: string; isomers: number; all: boolean } {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const centres = open.reduce((n, o) => n + o.atoms.length, 0);
  const runs = open.flatMap((o) => o.runs ?? []);
  const inRuns = runs.reduce((n, r) => n + r.length, 0);
  const axes = runs.filter((r) => r.length % 2 === 0).length;
  const bonds = open.reduce((n, o) => n + o.bonds.length, 0) - inRuns + runs.filter((r) => r.length % 2 === 1).length;
  const isomers = open.reduce((n, o) => n + o.isomers, 0);
  const upTo = open.some((o) => o.upTo) ? "up to " : "";
  const all = open.every((o) => !o.upTo && o.isomers <= MOST_ISOMERS);
  const kinds = [
    centres ? plural(centres, "stereocentre", "stereocentres") : "",
    bonds ? plural(bonds, "double bond", "double bonds") : "",
    axes ? plural(axes, "chiral axis", "chiral axes") : "",
  ].filter(Boolean);
  const what = kinds.length > 2 ? `${kinds.slice(0, -1).join(", ")} and ${kinds[kinds.length - 1]}` : kinds.join(" and ");
  const groups = [...new Map(open.flatMap((o) => o.groups).map((g) => [g.name, g])).values()];
  const ands = groups.filter((g) => g.kind === "and").map((g) => g.name);
  const ors = groups.filter((g) => g.kind === "or").map((g) => g.name);
  const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);
  const said = [
    what ? `${what} ${centres + bonds + axes === 1 ? "is" : "are"} drawn without a configuration` : "",
    ands.length ? `${listed(ands)} ${ands.length === 1 ? "stands" : "stand"} for both of ${ands.length === 1 ? "its" : "their"} forms` : "",
    ors.length ? `${listed(ors)} ${ors.length === 1 ? "is" : "are"} one of two forms, not known which` : "",
  ]
    .filter(Boolean)
    .join("; ");
  // (several structures asked about at once: how many, and their stereoisomers in all - what Make all makes)
  const howMany =
    open.length > 1
      ? `these ${open.length} structures can be ${upTo}${isomers} stereoisomers in all`
      : `this structure can be ${isomers === 2 && !upTo ? "either of 2 stereoisomers" : `any of ${upTo}${isomers} stereoisomers`}`;
  return { title: "Which stereoisomer?", said: isomers > 1 ? `${said}, so ${howMany}.` : `${said}.`, isomers, all };
}

/**
 * Whether making a structure in 3D asks first which of its stereoisomers: only where it can be more than one, its stereo drawn without a
 * configuration where the choice changes the compound, or a group with more than one half. One that stands for one stereoisomer is made
 * at once.
 */
export const asksFirst = (o: Open) => o.isomers > 1 && (o.atoms.length + o.bonds.length > 0 || o.groups.length > 0);

/**
 * A stereoisomer's conformers as a molecule in 3D: the lowest's coordinates
 * as its atoms, the rest as its frames, their energies; and the drawing's
 * atom each of its atoms is - none for a hydrogen made for it, or an atom
 * written out of an abbreviation. Made with others (`several`: all the
 * stereoisomers a drawing leaves open), it says which of its centres were
 * left open, for their R and S to tell it from the others; made alone, R and
 * S show only where they are asked for, as on the drawing.
 */
export function moleculeOf(c: Conformers & { partsAlone?: true }, block: Block, several = false): Omit<Molecule3D, "id" | "at"> {
  // (a multi-centre bond's star, at its ring's centre, is no atom: left out, the rest numbered on - etaBound)
  const stars = new Set(c.stars ?? []);
  const kept = c.atoms.flatMap((_, i) => (stars.has(i) ? [] : [i]));
  const atomAt = new Map(kept.map((i, k) => [i, k]));
  const bondsKept = c.bonds.flatMap((b, i) => (atomAt.has(b.a1) && atomAt.has(b.a2) ? [i] : []));
  const bondAt = new Map(bondsKept.map((i, k) => [i, k]));
  const places = (f: number[]) => kept.flatMap((i) => [f[3 * i] ?? 0, f[3 * i + 1] ?? 0, f[3 * i + 2] ?? 0]);
  const first = places(c.frames[0] ?? []);
  // (the isotopes as the block says them, atom for atom, those of a label drawn out in it among them: the plugin's answer names none)
  const isotopes = /\bMASS=|^M {2}ISO/m.test(block.molblock) ? (readMolfile(block.molblock)?.atoms.map((a) => a.mass) ?? []) : [];
  const renumbered = (r: Record<string, string> | undefined, at: Map<number, number>) =>
    Object.fromEntries(Object.entries(r ?? {}).flatMap(([k, v]) => (at.has(Number(k)) ? [[String(at.get(Number(k))), v]] : [])));
  const chosen = { atoms: renumbered(c.chosen.atoms, atomAt), bonds: renumbered(c.chosen.bonds, bondAt) };
  // (each one's own symmetry, as found of the plugin's atoms and bonds: none where what is drawn says more of them than those do - an
  //  isotope, a coordination bond, a star that is no atom - which the page then measures of the molecule itself: workflow/copiesWatch)
  const asAnswered = !stars.size && !isotopes.some(Boolean) && !block.coordination?.length && !block.quadruple?.length;
  const symmetry = asAnswered && !c.partsAlone && c.symmetryNumbers?.length === c.frames.length ? c.symmetryNumbers : undefined;
  // (its energies the force field's the plugin named - none where it used none)
  const energiesFrom = c.energies?.length && c.field && c.field !== "none" ? c.field : undefined;
  return {
    atoms: kept.map((i, k) => {
      const a = c.atoms[i];
      return {
        el: a.el,
        ...(a.charge ? { charge: a.charge } : {}),
        // (a radical as drawn: the plugin's answer says none, and a triplet is no singlet)
        ...(i < block.part.atoms.length && block.part.atoms[i].radical ? { radical: block.part.atoms[i].radical } : {}),
        ...(isotopes[i] ? { isotope: isotopes[i] } : {}),
        x: first[3 * k],
        y: first[3 * k + 1],
        z: first[3 * k + 2],
      };
    }),
    // (a coordination bond as drawn: the CTfile's type, from the atom that lends its pair - the plugin's answer says single; and a
    //  quadruple bond as drawn, of order 3 and said to be one - the plugin's answer says triple)
    bonds: bondsKept.map((i) => {
      const [a1, a2] = [atomAt.get(c.bonds[i].a1)!, atomAt.get(c.bonds[i].a2)!];
      if (block.coordination?.includes(i)) return { a1, a2, order: COORDINATION_BOND };
      return { a1, a2, order: c.bonds[i].order, ...(block.quadruple?.includes(i) ? { quadruple: true as const } : {}) };
    }),
    // (each multi-centre bond one stick from the metal to its atoms' centre, the star no atom: utils/molecule3d withCentres)
    ...centresOf(block, atomAt),
    ...(c.frames.length > 1 ? { frames: c.frames.slice(1).map(places) } : {}),
    energies: c.energies,
    drawnFrom: kept.map((i) => block.atoms[i] ?? null),
    drawnAs: signatureOf(block.drawn ?? block.part, block.atoms),
    conformerSet: true,
    ...(symmetry ? { symmetryNumbers: symmetry } : {}),
    // (a structure of several parts, each searched alone: no shares of the whole - chem/partsAlone)
    ...(c.partsAlone ? { partsAlone: true as const } : {}),
    // (made from a drawing shown magnified: shown as large - docs/WORKSPACE.md, *Magnified display*)
    ...(block.part.atoms[0]?.magnified != null && block.part.atoms[0].magnified !== 1 ? { magnified: block.part.atoms[0].magnified } : {}),
    ...(c.how?.length || c.method || energiesFrom ? { made: { ...(c.method ? { method: c.method } : {}), how: c.how ?? [], ...(energiesFrom ? { energies: energiesFrom } : {}) } } : {}),
    stereo: {
      atoms: numbered(renumbered(c.cip?.atoms, atomAt)),
      bonds: numbered(renumbered(c.cip?.bonds, bondAt)),
      // (each unit with none, why: said where R and S are asked for - lib/chem/cip/in3d)
      ...(c.cip?.said ? { said: { atoms: numbered(renumbered(c.cip.said.atoms, atomAt)), bonds: numbered(renumbered(c.cip.said.bonds, bondAt)) } } : {}),
      ...(several && (Object.keys(chosen.atoms).length || Object.keys(chosen.bonds).length)
        ? { chosen: { atoms: Object.keys(chosen.atoms).map(Number), bonds: Object.keys(chosen.bonds).map(Number) } }
        : {}),
    },
  };
}

/**
 * The multi-centre bonds of a block as it is written (`molblock`), each
 * its metal and the atoms it binds, by their place in the block - which is
 * their place in the plugin's answer: a ring drawn bound by one bond, and
 * one written out of a label (Cp on a metal, Cp2ZrCl2) alike.
 */
export function centresIn(molblock: string): { metal: number; atoms: number[] }[] {
  const ct = readMolfile(molblock);
  if (!ct) return [];
  return ct.bonds.flatMap((b) => {
    if (!b.endpoints?.length || b.attach === "any") return [];
    const metal = ct.atoms[b.a1]?.symbol === "*" ? b.a2 : b.a1;
    return b.endpoints.length >= 2 && !b.endpoints.includes(metal) ? [{ metal, atoms: [...b.endpoints] }] : [];
  });
}

/** A block's bonds to centres, by the molecule in 3D's atom index (`at`): those whose atoms it keeps. */
function centresOf(block: Block, at: Map<number, number>): Pick<Molecule3D, "centres"> {
  const centres = (block.centres ?? []).flatMap((c) =>
    at.has(c.metal) && c.atoms.every((i) => at.has(i)) ? [{ metal: at.get(c.metal)!, atoms: c.atoms.map((i) => at.get(i)!) }] : [],
  );
  return centres.length ? { centres } : {};
}

const numbered = (r: Record<string, string> | undefined): Record<number, string> =>
  Object.fromEntries(Object.entries(r ?? {}).map(([k, v]) => [Number(k), v]));

/** A box on the page: from x0 to x1 across, y0 to y1 up. */
export type Box = { x0: number; x1: number; y0: number; y1: number };

/**
 * A molecule in 3D made from a drawing, turned to lie as near as it can over
 * the drawing's atoms: the turn, where its centre then is - over the drawing,
 * where it starts to rise - and how far it reaches from its centre, so
 * turned, across and up. And where each of its atoms starts, about that
 * centre, unturned: on its drawing's atom, flat on the page - a hydrogen made
 * for it on the atom it is bonded to - so that it rises out of the drawing.
 */
export type Turned = { turn: Turn3D; start: { x: number; y: number }; reach: Box; flat: number[]; height: number };

export function turnedOver(m: Omit<Molecule3D, "id" | "at">, model: Model, style: Style3D): Turned {
  const solid = solidOf({ ...m, id: 0, at: { x: 0, y: 0 } }, style);
  const places = solid.frames[0];
  const radii = solid.radii[lookOf(m)];
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const from: number[] = [];
  const to: number[] = [];
  (m.drawnFrom ?? []).forEach((id, i) => {
    const a = id == null ? undefined : byId.get(id);
    if (!a) return;
    from.push(places[3 * i], places[3 * i + 1], places[3 * i + 2]);
    to.push(a.x, a.y);
  });
  const turn = turnOnto(from, to);
  const q = new THREE.Quaternion(...turn);
  const v = new THREE.Vector3();
  // over the drawing: the centre that lays its tied atoms' middle on theirs
  let mx = 0, my = 0, dx = 0, dy = 0;
  const k = from.length / 3;
  for (let i = 0; i < k; i++) {
    v.set(from[3 * i], from[3 * i + 1], from[3 * i + 2]).applyQuaternion(q);
    mx += v.x;
    my += v.y;
    dx += to[2 * i];
    dy += to[2 * i + 1];
  }
  const start = k ? { x: (dx - mx) / k, y: (dy - my) / k } : { x: 0, y: 0 };
  // each atom where it starts: its drawing's atom, on the page, turned back
  const back = q.clone().invert();
  const flat = Array.from(places);
  const onDrawing = new Set<number>();
  (m.drawnFrom ?? []).forEach((id, i) => {
    const a = id == null ? undefined : byId.get(id);
    if (!a) return;
    v.set(a.x - start.x, a.y - start.y, 0).applyQuaternion(back);
    flat.splice(3 * i, 3, v.x, v.y, v.z);
    onDrawing.add(i);
  });
  for (const b of m.bonds) {
    const [from, to] = onDrawing.has(b.a1) && !onDrawing.has(b.a2) ? [b.a1, b.a2] : onDrawing.has(b.a2) && !onDrawing.has(b.a1) ? [b.a2, b.a1] : [-1, -1];
    if (from < 0 || m.atoms[to].el !== "H") continue;
    flat.splice(3 * to, 3, flat[3 * from], flat[3 * from + 1], flat[3 * from + 2]);
  }
  const reach: Box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (let i = 0; i < radii.length; i++) {
    v.set(places[3 * i], places[3 * i + 1], places[3 * i + 2]).applyQuaternion(q);
    reach.x0 = Math.min(reach.x0, v.x - radii[i]);
    reach.x1 = Math.max(reach.x1, v.x + radii[i]);
    reach.y0 = Math.min(reach.y0, v.y - radii[i]);
    reach.y1 = Math.max(reach.y1, v.y + radii[i]);
  }
  return { turn, start, reach, flat, height: solid.reach[lookOf(m)] };
}

/**
 * Where a drawn structure is on the page: its ink's box - its bonds and its
 * labels' letters (OH hangs right of its O), not only its atoms' centres
 * (utils/importers `drawnBox`) - with no room round it: what keeps clear of
 * it adds its own (docs/LOOK.md, *Room*).
 */
export function boxOf(part: Model): Box {
  if (!part.atoms.length) return { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const b = drawnBox(part);
  return { x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY };
}

/**
 * Where molecules in 3D made from one drawing come to rest, as several
 * drawings' do (./besideDrawings `placeBeside`): in a row beside it - to its
 * right, its left, below it or above it - on the first side free of what
 * stands on the page already (`taken`: other drawings, arrows and "+" signs,
 * words and the rest, other molecules in 3D) where the whole row is in view,
 * as the camera sees it (`eyeHeight`, for one in perspective); else the
 * first free side; only where no side is free, gone on out past what is in
 * its way. Whether it is in view, and where the row then stands. Each is
 * placed, kept clear and seen whole with what stands on the page with it
 * (`room`: its chip under it, the mark of its notes to its right -
 * utils/fitExtent `madeRoom`), and the row's box holds them.
 */
export function placeRow(
  placed: Turned[],
  drawing: Box,
  view: Box | null,
  eyeHeight?: number,
  taken: readonly Box[] = [],
  room: { below: number; right: number } = { below: 0, right: 0 },
): { at: { x: number; y: number }[]; inView: boolean; box: Box } {
  const row = placeBeside([{ drawing, items: placed }], view, { eyeHeight, taken, room });
  return { at: row.at[0], inView: row.inView, box: row.box };
}

/**
 * What stands on the page besides the drawing `except` - each other
 * structure drawn, each arrow and "+" sign - as boxes, for molecules in 3D
 * made from it to keep clear of; the molecules in 3D already there, seen
 * from above, the caller gives (`solids`).
 */
export function takenOnPage(
  page: { model: Model; arrows: readonly Arrow[]; pluses: readonly Plus[] },
  except: Iterable<number>,
  solids: readonly Box[] = [],
): Box[] {
  const skip = new Set(except);
  const around = new Map<number, number[]>();
  const bondsOn = new Map<number, Model["bonds"]>();
  for (const b of page.model.bonds) {
    around.set(b.a, [...(around.get(b.a) ?? []), b.b]);
    around.set(b.b, [...(around.get(b.b) ?? []), b.a]);
    for (const id of [b.a, b.b]) bondsOn.set(id, [...(bondsOn.get(id) ?? []), b]);
  }
  const byId = new Map(page.model.atoms.map((a) => [a.id, a]));
  const seen = new Set<number>();
  const boxes: Box[] = [];
  for (const a of page.model.atoms) {
    if (skip.has(a.id) || seen.has(a.id)) continue;
    // (one structure: its atoms, as its bonds join them)
    const part: Model["atoms"] = [];
    const todo = [a.id];
    seen.add(a.id);
    while (todo.length) {
      const id = todo.pop()!;
      part.push(byId.get(id)!);
      for (const n of around.get(id) ?? []) {
        if (seen.has(n) || skip.has(n) || !byId.has(n)) continue;
        seen.add(n);
        todo.push(n);
      }
    }
    // (with its bonds, which decide where its labels' letters go)
    boxes.push(boxOf({ atoms: part, bonds: [...new Set(part.flatMap((x) => bondsOn.get(x.id) ?? []))] }));
  }
  const pad = 0.4 * NOMINAL_BOND_LENGTH;
  for (const r of page.arrows) {
    // (its ends, each head's, and the corners it turns at)
    const pts = arrowReach(r);
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    boxes.push({ x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad });
  }
  for (const p of page.pluses) boxes.push({ x0: p.x - 2 * pad, x1: p.x + 2 * pad, y0: p.y - 2 * pad, y1: p.y + 2 * pad });
  return [...boxes, ...solids];
}

/** A row of molecules in 3D starting where `at` is - where one made again stood - each after the last. */
export function rowFrom(items: Turned[], at: { x: number; y: number }): { x: number; y: number }[] {
  let x = at.x;
  return items.map((t, i) => {
    if (i > 0) x += items[i - 1].reach.x1 + GAP - t.reach.x0;
    return { x, y: at.y };
  });
}

/**
 * How many conformers the page tries of a block, as Settings has it
 * (*Conformers sought*): the chemist's number, or as many as the molecule
 * needs (lib/chem/conformersSought) - null where the block cannot be read.
 */
export function pageCount(block: Pick<Block, "molblock">, chosen: Pick<ChemistrySettings, "sought3d" | "count3d">): number | null {
  return soughtNumber({ sought: chosen.sought3d ?? "needed", count: chosen.count3d ?? RING_CONFORMERS }, () => conformersSoughtOf(block.molblock));
}

/**
 * A block's conformers as the page asks for them, from Settings: how many to
 * try (Chemistry, `pageCount`) and the threads the search may use
 * (Calculations, `pageThreadsOf`) - the one place the page's own searches (the 3D
 * structure made from a drawing, the atom map's) take both, so that neither
 * can be asked without them.
 */
export function conformersOnPage(
  chem: ChemClient,
  stereo: StereoAsked,
  block: Block,
  which: "one" | "all",
  options: OptionValues,
  settings: { chemistry: ChemistrySettings; calculations: Pick<CalculationSettings, "cores" | "coresAll"> },
  rounds: PageRounds | null = null,
): Promise<Conformers[]> {
  return conformersOf(chem, stereo, block, which, options, pageCount(block, settings.chemistry), rounds, pageThreadsOf(settings.calculations));
}

/**
 * How the page's search is asked in rounds (chem/conformerRounds): its window (kcal/mol), its first round and the most it tries -
 * the first the chemist's own where `firstChosen`, else the molecule's (`partRounds`).
 */
export type PageRounds = { window: number; first: number; most: number; firstChosen?: boolean };

/**
 * The rounds the page asks a block's conformers in, as Settings has it:
 * where it seeks as many as the molecule needs and its plugin's search
 * takes another set of tries for each draw (`draws`) - the chemist's window,
 * else Meno's (`WITHIN_3D`, the maintainer's choice), so that a 3D structure
 * is made from fresh Settings with nothing asked first; the first round the
 * chemist's, else the molecule's own count; and the most it tries. None
 * where it is asked once: a number of the chemist's own, or a search that
 * takes no draws.
 */
export function pageRounds(block: Pick<Block, "molblock">, chosen: Pick<ChemistrySettings, "sought3d" | "within3d" | "first3d" | "most3d">, draws: boolean): PageRounds | { needs: string } | null {
  if (!draws) return null;
  const values = { sought: chosen.sought3d ?? "needed", within: chosen.within3d ?? WITHIN_3D, first: chosen.first3d ?? 0, most: chosen.most3d ?? MOST_CONFORMERS };
  const asked = roundsAsked(values, () => conformersSoughtOf(block.molblock));
  if (asked && "needs" in asked) return { needs: `${asked.needs}, in Settings, Chemistry` };
  // (a first round of the chemist's own: as roundsAsked takes one)
  return asked && Number.isFinite(values.first) && values.first >= 1 ? { ...asked, firstChosen: true } : asked;
}

/**
 * The rounds a part of a structure is searched in (chem/partsAlone): the whole's, but for a first round the chemist has not chosen,
 * which is the part's own - as the page asks it of the part drawn alone (`pageRounds`) - so a small ion beside a large one is not
 * searched with the large one's first round. Found in the chemistry check.
 */
export function partRounds(rounds: PageRounds, part: Pick<Block, "molblock">): PageRounds {
  if (rounds.firstChosen) return rounds;
  const own = roundsAsked({ sought: "needed", within: rounds.window, first: 0, most: rounds.most }, () => conformersSoughtOf(part.molblock));
  return own && !("needs" in own) ? { ...rounds, first: own.first } : rounds;
}

/** The label of a 3D structure's rows on its stereo, as it is made (chem/groupHalves). */
export const STEREO_ROW = "Stereo";

/**
 * What a 3D structure made of a drawing says of its stereo (chem/openStereo `isomersToMake`), as rows of how it was made: which half of
 * its AND or OR groups it is, what is said of the structure (a half that cannot be made, a group made as drawn), and - made as another's
 * reflection - that it was not calculated.
 */
export function stereoRows(made: Pick<ToMake, "halves" | "said">, i: number): { label: string; text: string }[] {
  const h = made.halves?.[i];
  return [
    ...(h ? [{ label: STEREO_ROW, text: h.words }] : []),
    ...made.said.map((text) => ({ label: STEREO_ROW, text })),
    ...(h?.mirrorName != null ? [{ label: STEREO_ROW, text: `made as the mirror image of ${h.mirrorName}: not calculated` }] : []),
  ];
}

/**
 * The row that says where conformers made of `part` do not have a configuration `isomer` asks for, or its drawing shows
 * (chem/pageMirror `notKept`): read back from every frame, so that what the plugin's toolkit could not keep is said where it is -
 * never passed by. None where every one is kept.
 */
export function notKeptRows(c: Pick<Conformers, "frames">, part: Model, isomer: IsomerConfiguration): { label: string; text: string }[] {
  const missed = notKept(c, part, isomer) ?? [];
  return [...(missed.length ? [{ label: STEREO_ROW, text: `configuration at ${placesSaid(missed, part)} not kept in 3D` }] : []), ...arrangementRows(c, part)];
}

/**
 * The rows that say where the donors of a metal in conformers made of `part` do not stand as they are drawn, and where nobody gave how
 * they stand: what was made shows one arrangement all the same, which is no answer (chem/pageMirror `arrangementsMade`). And so of an
 * imine's N-H and its kind, whose side is asked about nowhere and is one or the other in 3D (chem/pageMirror `sidesNotGiven`).
 */
export function arrangementRows(c: Pick<Conformers, "frames">, part: Model): { label: string; text: string }[] {
  const { otherwise, open } = arrangementsMade(c, part);
  const sides = sidesNotGiven(part);
  const at = (atoms: readonly number[]) => placesSaid(atoms.map((i) => ({ of: "atom", atoms: [i] })), part);
  return [
    ...(otherwise.length ? [{ label: STEREO_ROW, text: `arrangement round ${at(otherwise)} not kept in 3D` }] : []),
    ...(open.length ? [{ label: STEREO_ROW, text: `arrangement round ${at(open)} not given: this is one it can have` }] : []),
    ...(sides.length ? [{ label: STEREO_ROW, text: `cis or trans at ${placesSaid(sides.map((atoms) => ({ of: "double bond", atoms })), part)} not given: this is one it can have` }] : []),
  ];
}

/**
 * What goes beside each block a structure's conformers are asked of: the
 * axes it states, as Meno reads them from its wedges (chem/menoIsomers
 * `axesSent`) - the drawing's, read already (`read`), or another block's,
 * its mirror image's or a part's, read once - which the plugin holds, and
 * no axis of its own toolkit's reading of a wedge (docs/WORKFLOWS.md,
 * *Stereoisomers is Meno's*).
 */
export function axesBeside(molblock: string, read: BlocksRead | null): (asked: string) => { axes?: ConfiguredAxis[] } {
  const kept = new Map([[molblock, axesSent(read)]]);
  return (asked) => {
    if (!kept.has(asked)) kept.set(asked, axesSent(blocksRead([asked])));
    return kept.get(asked)!;
  };
}

/** What a search of conformers is asked of: a block and, of the stereoisomers its drawing can be, `isomers`, whose configurations stand over what the block says is not known (lib/chem/askedAs `unmarked`). */
export const searchedFor = (molblock: string, isomers: readonly IsomerConfiguration[]) => ({ molblock: unmarked([molblock], isomers)[0], isomers: isomers.map(sentOf) });

/** Which of the stereoisomers it was given a search is at, by its place among them - none known where several are asked at once. */
type AtIsomer = { place: number | null };

/**
 * What `make` makes of a structure's stereoisomers (chem/openStereo
 * `isomersToMake`), those its plugin refuses left out: one of several a
 * drawing leaves open may have no conformer of its own - a triazene's Z,
 * every try of which MMFF94 takes over to E - and is no reason to make none
 * of the others. They are made without it, and that is said on them
 * (`said`); asked for `one`, the next is made. The refusal stands, in the
 * words it came in, where none is left - the one a drawing states - and for
 * a group's halves. So it is where none of what came back has its metal on
 * the face of a ring it is drawn on (chem/facesMade). Of such a drawing no
 * half is another's reflection: that has the metal on the other face.
 */
async function madeWithoutRefused<T>(stereo: StereoAsked, block: Block, which: "one" | "all", make: (made: ToMake, at: AtIsomer) => Promise<T>): Promise<T> {
  const isomers = async (of: "one" | "all") => {
    const to = await isomersToMake(stereo, block.molblock, block.like, of, CONFORMERS_MS);
    if (!to.halves?.some((h) => h?.mirrorOf != null) || !facesMade(block.part).any) return to;
    return { ...to, halves: to.halves.map((h) => (h?.mirrorOf != null ? { turned: h.turned, name: h.name, plain: h.plain, words: h.plain } : h)) };
  };
  let all = await isomers(which);
  const refused = new Set<number>();
  let first: ChemRefusal | FaceNotMade | undefined;
  for (;;) {
    const left = all.isomers.flatMap((_, i) => (refused.has(i) ? [] : [i]));
    if (first && !left.length) throw first;
    const places = which === "one" ? left.slice(0, 1) : left;
    const said = refused.size ? [...all.said, `${refused.size} stereoisomer${refused.size === 1 ? "" : "s"} cannot be made in 3D`] : all.said;
    const at: AtIsomer = { place: null };
    try {
      return await make({ ...all, isomers: places.map((i) => all.isomers[i]), said }, at);
    } catch (e) {
      if (!(e instanceof ChemRefusal || e instanceof FaceNotMade) || at.place == null || all.halves) throw e;
      // (asked for one: the others there are, only now that the first is refused)
      if (!first && which === "one") all = await isomers("all");
      first ??= e;
      refused.add(places[at.place]);
    }
  }
}

/**
 * Each stereoisomer asked for, its conformers made for the page - which
 * ones, Meno's (chem/openStereo `isomersToMake`, asked of `stereo`, the
 * plugin that finds stereoisomers): the first, or each - `count` tried
 * (`pageCount`), with the options the plugin takes for the role, as chosen
 * in Settings - as the page shows them: lowest first, each once, laid over
 * the first, alike atoms in like places (`asThePageShows`, in a worker of
 * its own: `shownConformers`). Of two enantiomers, the one Meno chooses is
 * made, and the other as its mirror image (chem/pageMirror): the plugin
 * makes each as it is asked, and a workflow's *Conformers* step is given
 * the program's own. A metal is held as Meno holds it (lib/chem/metalHolds),
 * the drawing's or its mirror image's, and those made that its checks set
 * aside are. Asked in `rounds`, each stereoisomer is asked for alone, in
 * rounds until they bring no new conformer (chem/conformerRounds), all of
 * them within the time a search takes at most (`SEARCH_BUDGET_MS`), and how
 * each ended is said with how it was made. The axes the block asked of
 * states, as Meno reads them, go beside it (`axesBeside`): the only ones
 * the plugin holds.
 */
export async function conformersOf(
  chem: ChemClient,
  stereo: StereoAsked,
  block: Block,
  which: "one" | "all",
  options: OptionValues = {},
  count: number | null = null,
  rounds: PageRounds | null = null,
  threads: number | null = null,
): Promise<Conformers[]> {
  return madeWithoutRefused(stereo, block, which, (made, at) => conformersMade(made, at, chem, block, options, count, rounds, threads));
}

/** `conformersOf` of the stereoisomers to make (`made`), telling which it is at. */
async function conformersMade(
  made: ToMake,
  at: AtIsomer,
  chem: ChemClient,
  block: Block,
  options: OptionValues,
  count: number | null,
  rounds: PageRounds | null,
  threads: number | null,
): Promise<Conformers[]> {
  const tries = count != null ? { count } : {};
  // (the threads it may use, beside the plugin's options: one that does not know them takes every core, as it did)
  const sent = threads != null ? { ...options, threads } : options;
  const start = Date.now();
  // (a metal's holds, Meno's - of the block asked for, the drawing or its mirror image - and which of what was made stand:
  //  lib/chem/metalHolds)
  const holdsOf = new Map<string, ReturnType<typeof metalHoldsOf>>();
  const held = (molblock: string) => {
    if (!holdsOf.has(molblock)) holdsOf.set(molblock, metalHoldsOf(molblock));
    return holdsOf.get(molblock)!;
  };
  // (the axes each block asked of states - the drawing's or its mirror image's - sent beside it: the only ones the plugin holds)
  const axesOf = axesBeside(block.molblock, made.open.read);
  // (which of those to make each configuration asked is: none for one's mirror image, which is asked for itself where that is refused)
  const placeOf = new Map<Configuration, number>(made.isomers.map((iso, i) => [iso, i]));
  // (of each answer, those with the metal on the face of a ring the drawing has it on - chem/facesMade)
  const faces = facesMade(block.part);
  const once = async (molblock: string, isomers: Configuration[]) => {
    const holds = held(molblock);
    at.place = isomers.length === 1 ? (placeOf.get(isomers[0]) ?? null) : null;
    if (!rounds) {
      const { isomers: got } = await chem.request("conformers", { ...searchedFor(molblock, isomers), ...axesOf(molblock), ...tries, ...(holds ? { holds } : {}), options: sent }, CONFORMERS_MS);
      if (!faces.any || got.length !== isomers.length) return got;
      return got.map((c, i) => {
        at.place = placeOf.get(isomers[i]) ?? null;
        return faces.found(faces.kept(c, isomers[i]));
      });
    }
    // (in rounds: each alone, as many as it needs, in what is left of the time the search takes at most - its first round always)
    const out: Omit<Conformers, "chosen">[] = [];
    for (const iso of isomers) {
      at.place = placeOf.get(iso) ?? null;
      const ask = async (n: number, draw: number) => {
        const [c] = (await chem.request("conformers", { ...searchedFor(molblock, [iso]), ...axesOf(molblock), count: n, draw, ...(holds ? { holds } : {}), options: sent }, CONFORMERS_MS)).isomers;
        if (!c) throw new Error("the search gave nothing for a round");
        return faces.kept(c as Conformers, iso);
      };
      const asked = { ...rounds, draws: true, budget: SEARCH_BUDGET_MS - (Date.now() - start) };
      const { made: c, run } = await inRounds(ask, asked, (first) => roundsJudge(first, rounds.window));
      out.push({ ...faces.found(c), how: [...(c.how ?? []), { label: "Rounds", text: roundsSaid(run, { ...rounds, budget: SEARCH_BUDGET_MS }) }] });
    }
    return out;
  };
  // (each one's conformers by its place among those asked for: where the plugin answers other than one for each of
  //  several, each asked for alone - and where it refuses several asked at once, so that it is known which)
  const ask = async (molblock: string, isomers: Configuration[]): Promise<(Omit<Conformers, "chosen"> | undefined)[]> => {
    if (!isomers.length) return [];
    const got = await once(molblock, isomers).catch((e: unknown) => {
      if (e instanceof ChemRefusal && at.place == null) return [];
      throw e;
    });
    if (got.length === isomers.length || isomers.length === 1) return got;
    const alone: (Omit<Conformers, "chosen"> | undefined)[] = [];
    for (const iso of isomers) alone.push((await once(molblock, [iso]))[0]);
    return alone;
  };
  // (a group's half that is the mirror image of one before it: that one's conformers reflected, not searched again - chem/groupHalves)
  const searched = made.isomers.flatMap((iso, i) => (made.halves?.[i]?.mirrorOf == null ? [iso] : []));
  // (of two enantiomers, the one whose identity comes first made, the other its mirror image's reflection; one
  //  whose reflection does not have its configuration after all made itself - chem/pageMirror)
  // (one that gives an axis or a run its configuration made itself: a reflection turns those too, and they are kept among what is made)
  const as = await Promise.all(searched.map((iso) => (iso.axes?.length || iso.cumulated?.length ? ("itself" as const) : madeAs(block.part, iso))));
  const mine = searched.filter((_, i) => as[i] === "itself");
  const twins = searched.filter((_, i) => as[i] === "mirror");
  const own = await ask(block.molblock, mine);
  const mirrorBlock = twins.length ? chemMolblock(etaBound(mirroredPart(block.part))) : "";
  const reflected = (await ask(mirrorBlock, twins.map(mirroredConfiguration))).map((c) => c && reflectedConformers(c));
  const missed = twins.filter((iso, k) => !reflected[k] || !hasConfiguration(reflected[k]!, block.part, iso));
  const again = await ask(block.molblock, missed);
  let [o, r, m] = [0, 0, 0];
  // (in the order asked for: each the plugin answered, each with what is said of its stereo - and a half made as another's reflection)
  const answered = searched.map((iso, i) => {
    if (as[i] === "itself") return own[o++];
    const c = reflected[r++];
    return missed.includes(iso) ? again[m++] : c;
  });
  const each: (Omit<Conformers, "chosen"> | undefined)[] = [];
  let k = 0;
  for (const [i] of made.isomers.entries()) {
    const twin = made.halves?.[i]?.mirrorOf;
    const c = twin == null ? answered[k++] : each[twin] && reflectedConformers(each[twin]!);
    each.push(c);
  }
  // (of one that gives an axis or a run its configuration, the conformers that have it - chem/pageMirror `bySense`: none, and it cannot
  //  be made in 3D, said on the others)
  const sensed = each.map((c, i) => c && bySense(c, made.isomers[i], block.part));
  const none = sensed.filter((c, i) => each[i] && !c).length;
  const noneRow = none ? [{ label: STEREO_ROW, text: `${none} stereoisomer${none === 1 ? "" : "s"} cannot be made in 3D: none came back with the configuration asked at its axis, run or ring N` }] : [];
  const got = sensed.flatMap((c, i) => (c ? [{ ...c, how: [...(c.how ?? []).filter((h) => h.label !== STEREO_ROW), ...stereoRows(made, i), ...notKeptRows(c, block.part, made.isomers[i]), ...noneRow, ...(c.how ?? []).filter((h) => h.label === STEREO_ROW && /set aside$/.test(h.text))] }] : []));
  // (which of each one's stand, by the drawing's checks - a reflection's lengths and angles are its twin's; and a structure of
  //  more than one part, its parts side by side - chem/partsApart)
  const holds = held(block.molblock);
  const checks = madeChecksOf(block.molblock, holds);
  return shownConformers(got.map((c) => partsSideBySide(keptMade(withChosen(withOwnCip(c), made.open), checks), partsOf(c.atoms, c.bonds, holds?.eta))));
}

/** What a 3D structure's search that goes on gives at once, and what is left of it (`conformersGrowing`). */
export type Growth = {
  /** Each stereoisomer asked for, its conformers of the first round - or of its first look, where it has one - as the page shows them: what is put on the page at once. */
  first: Conformers[];
  /** The rest of the search, each stereoisomer's in turn: each told as it grows (`grown`), by its place among `first`, how far it has got said - ending with what it found, how it ended said. Run once. */
  rest: (grown: (k: number, c: Conformers) => void) => Promise<void>;
  /** Every search let go, its worker with it, where the rest is not to be run - what came put on the page nowhere. */
  drop: () => void;
};

/**
 * Each search that goes on (`growths`, each its `Growth` and the molecules
 * on the page its stereoisomers are, by id), run in turn: what each brings
 * shown as it lands (`grow`, as `shownAs` makes it the page's), and each
 * written once as it ends (`settle`) - every one of them, however the
 * searches ended, one failing among them: none left shown as searching.
 */
export async function growOn(
  growths: readonly { growth: Pick<Growth, "rest">; ids: readonly number[]; shownAs: (c: Conformers) => Grown3D }[],
  to: { grow: (id: number, grown: Grown3D) => void; settle: (id: number) => void },
): Promise<void> {
  try {
    for (const g of growths) {
      try {
        await g.growth.rest((k, c) => to.grow(g.ids[k], g.shownAs(c)));
      } finally {
        g.ids.forEach(to.settle);
      }
    }
  } finally {
    for (const g of growths) g.ids.forEach(to.settle);
  }
}

/** A row of how they were made: how far a search that goes on has got. */
const searchingRow = (s: RoundsSearch) => ({ label: "Rounds", text: `${s.rounds} round${s.rounds === 1 ? "" : "s"}, ${s.tried.toLocaleString("en")} tried so far: searching on` });

/** The most conformers a first look shows (`firstLookOf`). */
export const LOOK_MOST = 8;
/** The fewest atoms other than hydrogen a structure has for its search to begin with a first look: one smaller has its first round soon enough. */
export const LOOK_FROM = 20;
/** A row of how they were made: a first look, its search going on - never counted as a round, nor what it tried. */
const LOOK_ROW = { label: "Rounds", text: "a first look: searching on" };

/**
 * How many conformers a 3D structure's search shows first, before its
 * first round (`conformersGrowing`): one for each thread the search may use,
 * `LOOK_MOST` at most - none where the structure is small (`LOOK_FROM`), its
 * first round soon there itself, or where that round asks no more than the
 * look would.
 */
export function firstLookOf(molblock: string, threads: number, first: number): number {
  const k = Math.min(LOOK_MOST, Math.max(1, Math.floor(threads)));
  if (first <= k) return 0;
  const heavy = readMolfile(molblock)?.atoms.filter((a) => a.symbol !== "H").length ?? 0;
  return heavy >= LOOK_FROM ? k : 0;
}

/**
 * A 3D structure made from a drawing, its search going on after its first
 * round (docs/WORKSPACE.md, *As its search goes on*): as `conformersOf`
 * makes it in rounds - each stereoisomer asked for, the one of two
 * enantiomers made as the other's mirror image - but answering once each
 * has had its first round (`Growth.first`), the rest run after, in turn,
 * each round judged and made the page's off the page's thread
 * (chem/growing), each told as it lands. All of them within the time a
 * search takes at most (`SEARCH_BUDGET_MS`), the time they ran, not that
 * they waited; `stopped`, asked before each round after the first, ends
 * them, what came kept.
 *
 * A structure that is not small (`firstLookOf`; `look`, where given) is
 * shown first as a first look: a few conformers of the first round's own
 * draw, asked for each stereoisomer before any first round - the first of
 * that round's own, so that round holds them. What is put on the page at
 * once is then the looks (`Growth.first`), and the first rounds are the
 * rest's, each laid over its look as it lands. A look is neither judged nor
 * counted: the search, its rounds and what it tried, are as they would be
 * without it. A structure of parts searched alone has none.
 *
 * Each stereoisomer's judge is a worker of its own
 * (`judgeOf`: chem/growing `growingJudge`), kept until its search has
 * ended - at most one for each stereoisomer asked for - and let go then,
 * or where the rest is not run (`Growth.drop`).
 */
export async function conformersGrowing(
  chem: ChemClient,
  stereo: StereoAsked,
  block: Block,
  which: "one" | "all",
  options: OptionValues,
  settings: { calculations: Pick<CalculationSettings, "cores" | "coresAll"> },
  rounds: PageRounds,
  stopped: () => boolean,
  judgeOf: typeof growingJudge = growingJudge,
  look?: number,
): Promise<Growth> {
  return madeWithoutRefused(stereo, block, which, (made, at) => growthOf(made, at, chem, block, options, settings, rounds, stopped, judgeOf, look));
}

/** `conformersGrowing` of the stereoisomers to make (`made`), telling which it is at. */
async function growthOf(
  made: ToMake,
  at: AtIsomer,
  chem: ChemClient,
  block: Block,
  options: OptionValues,
  settings: { calculations: Pick<CalculationSettings, "cores" | "coresAll"> },
  rounds: PageRounds,
  stopped: () => boolean,
  judgeOf: typeof growingJudge,
  look: number | undefined,
): Promise<Growth> {
  // (the page's own: one core left to the page where Settings sets none - lib/jobs `pageThreadsOf`, as conformersOnPage asks)
  const sent = { ...options, threads: pageThreadsOf(settings.calculations) };
  const holds = metalHoldsOf(block.molblock);
  const checks = madeChecksOf(block.molblock, holds);
  // (the axes each block asked of states, sent beside it - chem/menoIsomers `axesSent`)
  const axesOf = axesBeside(block.molblock, made.open.read);
  // (of each round, those with the metal on the face of a ring the drawing has it on - chem/facesMade)
  const faces = facesMade(block.part);
  // (a structure of several parts: each part searched alone - chem/partsAlone)
  const parts = partsAlone(block.part, block);
  // (each search, and its judge, which makes what the page shows of it)
  type Live = { search: RoundsSearch; rounds: PageRounds; judge: () => GrowingJudge | null; let: () => void; reflect: boolean; w: Omit<ShownWith, "parts" | "reflect"> & { eta?: ReturnType<typeof metalHoldsOf> } };
  const live: Live[] = [];
  // (the time they have run, all together: each takes what the others have left of the most)
  const spent = () => live.reduce((t, l) => t + l.search.spent, 0);
  const start = async (molblock: string, iso: Configuration, reflect: boolean, own?: Live["w"], r: PageRounds = rounds, onto?: readonly number[]): Promise<Live> => {
    const asked = metalHoldsOf(molblock);
    const ask = async (n: number, draw: number) => {
      // (a round after the first gives way to what another 3D structure asks before its first picture - its stereoisomers, its first
      //  look or round - and is asked again after: the same draw, so the same set - lib/plugins/queue)
      const [c] = (await chem.request("conformers", { ...searchedFor(molblock, [iso]), ...axesOf(molblock), count: n, draw, ...(asked ? { holds: asked } : {}), options: sent }, { ms: CONFORMERS_MS, yields: draw > 0 })).isomers;
      if (!c) throw new Error("the search gave nothing for a round");
      return faces.kept(c as Conformers, iso);
    };
    let judge: GrowingJudge | null = null;
    const self: { search?: RoundsSearch } = {};
    const w = own ?? { open: made.open, checks, eta: holds };
    // (its judge kept past the search's end, to make what it found the page's: let go here, once that is done)
    const search = new RoundsSearch(ask, { ...r, draws: true, stopped, budget: () => SEARCH_BUDGET_MS - (spent() - (self.search?.spent ?? 0)) }, (first) => {
      judge = judgeOf(first, r.window, { open: w.open, checks: w.checks, parts: partsOf(first.atoms, first.bonds, w.eta?.eta), reflect }, onto);
      return { add: judge.add, end: () => {} };
    });
    self.search = search;
    const l: Live = { search, rounds: r, judge: () => judge, let: () => judge?.end(), reflect, w };
    try {
      // (none of its first rounds with the metal on the face drawn: the next asked, until one has it or the search ends)
      let on = await search.next();
      while (on && !search.made!.frames.length) on = await search.next();
      faces.found(search.made!);
    } catch (e) {
      // (its first round failed: its judge, where one was made, let go with it - here, being none of the live ones yet)
      (judge as GrowingJudge | null)?.end();
      throw e;
    }
    live.push(l);
    return l;
  };
  // (what the page shows of a search: its judge's - or, a search with no energies to judge by, made here as conformersOf makes it)
  const shownOf = async (l: Live, more: { label: string; text: string }[]): Promise<Conformers> => {
    const judge = l.judge();
    const shown = judge ? await judge.shown(more) : null;
    if (shown) return shown;
    const { made: raw } = l.search.result();
    const c = { ...(l.reflect ? reflectedConformers(raw) : raw), how: [...(raw.how ?? []), ...more] };
    return (await shownConformers([partsSideBySide(keptMade(withChosen(withOwnCip(c), l.w.open), l.w.checks), partsOf(c.atoms, c.bonds, l.w.eta?.eta))]))[0];
  };
  const said = (l: Live) => (l.search.ended ? { label: "Rounds", text: roundsSaid(l.search.result().run, { ...l.rounds, budget: SEARCH_BUDGET_MS }) } : searchingRow(l.search));
  // (each stereoisomer: its searches - one; or, of several parts, one for each part not alike to one before and not one atom - each
  //  shown as it stands (`shown`), and put together as the page shows the whole)
  type Unit = { searches: Live[]; shown: Map<Live, Conformers>; whole: () => Conformers; twinOf?: number };
  const units: Unit[] = [];
  // (what is said of each one's stereo, its rows of how it was made - chem/groupHalves)
  const withRows = (c: Conformers, i: number): Conformers => {
    // (of one that gives an axis or a run its configuration, those that have it - none, and the read-back says so: chem/pageMirror)
    const s = bySense(c, made.isomers[i], block.part) ?? c;
    return { ...s, how: [...(s.how ?? []).filter((h) => h.label !== STEREO_ROW), ...stereoRows(made, i), ...notKeptRows(s, block.part, made.isomers[i]), ...(s.how ?? []).filter((h) => h.label === STEREO_ROW && /set aside$/.test(h.text))] };
  };
  // (a group's half that is the mirror image of one before it: that one as the page shows it, reflected - its R and S read anew - never
  //  searched again; shown again each time that one grows)
  const mirrorUnit = (twin: number, i: number): Unit => ({
    searches: [],
    shown: new Map(),
    twinOf: twin,
    whole: () => {
      const theirs = units[twin].whole();
      const c = withRows(withChosen(withOwnCip(reflectedConformers(theirs)), made.open), i);
      return "partsAlone" in theirs ? { ...c, partsAlone: true as const } : c;
    },
  });
  // (a first look before the first rounds, where the structure is not small and not of parts searched alone: firstLookOf - nor drawn with
  //  its metal on one face of a ring, which none of a look's few may have)
  const k = parts || faces.any ? 0 : (look ?? firstLookOf(block.molblock, sent.threads, rounds.first));
  const as = parts ? [] : await Promise.all(made.isomers.map((iso, i) => (made.halves?.[i]?.mirrorOf != null ? ("itself" as const) : madeAs(block.part, iso))));
  const mirrorBlock = as.includes("mirror") ? chemMolblock(etaBound(mirroredPart(block.part))) : "";
  // (a stereoisomer's search, its first round run - laid over its look, where it has one; a half that is another's reflection, that one's)
  const unitOf = async (i: number, iso: Configuration, onto?: readonly number[]): Promise<Unit> => {
    at.place = i;
    const twin = made.halves?.[i]?.mirrorOf;
    if (twin != null) return mirrorUnit(twin, i);
    let l: Live;
    if (as[i] === "itself") l = await start(block.molblock, iso, false, undefined, rounds, onto);
    else {
      // (of two enantiomers, the other's mirror image - made itself where its reflection has not its configuration after all)
      const twin = await start(mirrorBlock, mirroredConfiguration(iso), true, undefined, rounds, onto);
      if (twin.search.made && hasConfiguration(reflectedConformers(twin.search.made), block.part, iso)) l = twin;
      else {
        twin.let();
        live.splice(live.indexOf(twin), 1);
        l = await start(block.molblock, iso, false, undefined, rounds, onto);
      }
    }
    const unit: Unit = { searches: [l], shown: new Map(), whole: () => withRows(unit.shown.get(l)!, i) };
    return unit;
  };
  // (each one's first look, as the page shows it, and where its first frame lies - its first round laid over it)
  const looks: { whole: Conformers; onto?: readonly number[] }[] = [];
  const lookAt = async (i: number, iso: Configuration): Promise<{ whole: Conformers; onto?: readonly number[] }> => {
    at.place = i;
    const ask = async (molblock: string, of: Configuration) => {
      const asked = metalHoldsOf(molblock);
      const [c] = (await chem.request("conformers", { ...searchedFor(molblock, [of]), ...axesOf(molblock), count: k, draw: 0, ...(asked ? { holds: asked } : {}), options: sent }, CONFORMERS_MS)).isomers;
      if (!c) throw new Error("the search gave nothing for its first look");
      return c as Conformers;
    };
    // (made as its first round will be: of two enantiomers, the other's mirror image, where its reflection has its configuration)
    let reflect = as[i] === "mirror";
    let raw = await ask(reflect ? mirrorBlock : block.molblock, reflect ? mirroredConfiguration(iso) : iso);
    if (reflect && !hasConfiguration(reflectedConformers(raw), block.part, iso)) {
      reflect = false;
      raw = await ask(block.molblock, iso);
    }
    const shown = pageShownOf({ ...raw, how: [...(raw.how ?? []), LOOK_ROW] }, { open: made.open, checks, parts: partsOf(raw.atoms, raw.bonds, holds?.eta), reflect });
    return { whole: withRows(shown, i), ...(shown.frames[0] ? { onto: shown.frames[0] } : {}) };
  };
  try {
    if (parts) {
      // (a part on its own: none of the whole's open elements its own to choose, its own checks; one atom, no search)
      const NONE = { drawn: { atoms: [], bonds: [] }, configured: { centres: [], doubles: [] }, left: { atoms: [], bonds: [] } } as unknown as OpenStereo;
      for (const [i, iso] of made.isomers.entries()) {
        const twin = made.halves?.[i]?.mirrorOf;
        if (twin != null) {
          units.push(mirrorUnit(twin, i));
          continue;
        }
        at.place = i;
        const each: (Live | Conformers | number)[] = [];
        const configs = parts.map((p) => configurationIn(iso, p));
        for (const [k, p] of parts.entries()) {
          if (p.alike != null && sameConfiguration(configs[k], configs[p.alike])) each.push(p.alike);
          else if (takesNoSearch(p)) each.push(lone(p));
          else {
            const own = metalHoldsOf(p.block.molblock);
            // (in rounds of its own: its first round the part's, not the whole's - partRounds)
            each.push(await start(p.block.molblock, configs[k], false, { open: NONE, checks: madeChecksOf(p.block.molblock, own), eta: own }, partRounds(rounds, p.block)));
          }
        }
        const unit: Unit = {
          searches: each.filter((x): x is Live => typeof x === "object" && "search" in x),
          shown: new Map(),
          whole: () => {
            const of = (x: Live | Conformers | number): Conformers => (typeof x === "number" ? of(each[x]) : "search" in x ? unit.shown.get(x)! : x);
            const whole = wholeOf(block, parts.map((p, k) => ({ part: typeof each[k] === "number" ? { ...p } : { ...p, alike: undefined }, c: of(each[k]) })));
            const side = partsSideBySide(withChosen(withOwnCip(whole), made.open), partsOf(whole.atoms, whole.bonds));
            return { ...withRows(side, i), partsAlone: true as const };
          },
        };
        units.push(unit);
      }
    } else if (!k) {
      for (const [i, iso] of made.isomers.entries()) units.push(await unitOf(i, iso));
    } else {
      // (each one's first look, before any first round: what goes on the page at once)
      for (const [i, iso] of made.isomers.entries()) {
        const twin = made.halves?.[i]?.mirrorOf;
        if (twin != null) {
          const theirs = looks[twin]!.whole;
          looks.push({ whole: withRows(withChosen(withOwnCip(reflectedConformers(theirs)), made.open), i) });
          continue;
        }
        looks.push(await lookAt(i, iso));
      }
    }
  } catch (e) {
    // (one whose first round failed: those begun let go, their workers with them)
    live.forEach((l) => l.let());
    throw e;
  }
  if (!looks.length) for (const u of units) for (const l of u.searches) u.shown.set(l, await shownOf(l, [said(l)]));
  const first = looks.length ? looks.map((l) => l.whole) : units.map((u) => u.whole());
  let ran = false;
  const rest = async (grown: (k: number, c: Conformers) => void) => {
    if (ran) return;
    ran = true;
    // (one grown, and each half made as its reflection with it)
    const grownWith = (k: number) => {
      grown(k, units[k].whole());
      units.forEach((m, j) => m.twinOf === k && grown(j, m.whole()));
    };
    // (after the looks, each one's first round in turn, laid over its look as it lands - a half made as another's reflection with it)
    if (looks.length)
      for (const [i, iso] of made.isomers.entries()) {
        const u = await unitOf(i, iso, looks[i].onto);
        units.push(u);
        for (const l of u.searches) u.shown.set(l, await shownOf(l, [said(l)]));
        grown(i, u.whole());
      }
    for (const [k, u] of units.entries()) {
      for (const l of u.searches) {
        try {
          if (!l.search.ended) {
            try {
              while (await l.search.next()) {
                u.shown.set(l, await shownOf(l, [searchingRow(l.search)]));
                grownWith(k);
              }
            } catch (e) {
              // (a round that failed ends it there, what came kept: stopped, where it was asked to stop - its plugin stopped with
              //  it - else failed: said so, why logged, as Meno's log keeps an error - its name and where, never what it quotes)
              l.search.failed();
              if (l.search.ended === "failed") console.warn("Meno: a 3D structure's search ended: a round failed.", e);
            }
            u.shown.set(l, await shownOf(l, [said(l)]));
            grownWith(k);
          }
        } finally {
          l.let();
        }
      }
    }
  };
  return { first, rest, drop: () => live.forEach((l) => l.let()) };
}

const KCAL_PER_HARTREE = factor("Eh", "kcal/mol");

/**
 * A stereoisomer's conformers kept within `kcal` (kcal/mol) of the lowest,
 * as the canvas's 3D structure keeps them (docs/WORKSPACE.md, *Conformers
 * kept*); the rest set aside, and the window said with how they were made.
 * A force field can trap a ring in a minimum far above the rest - the
 * MMFF94 search of cyclooctane finds two some 66 and 77 kcal/mol up - which
 * nobody drawing a structure asks for. A workflow's conformer step keeps
 * every one: only an *Energy window* step sets any aside there. Without
 * energies none is set aside, and that is said.
 */
export function withinWindow(c: Conformers, kcal: number): Conformers {
  const energies = c.energies?.length === c.frames.length ? c.energies : undefined;
  const finite = energies?.filter(Number.isFinite) ?? [];
  if (!energies || !finite.length) return { ...c, how: [...(c.how ?? []), { label: "Energy window", text: "none: no energies" }] };
  const lowest = least(finite);
  const keep = energies.map((e) => !Number.isFinite(e) || (e - lowest) * KCAL_PER_HARTREE <= kcal + 1e-9);
  const aside = keep.filter((k) => !k).length;
  const said = { label: "Energy window", text: `within ${kcal} kcal/mol of the lowest${aside ? `, ${aside} above it set aside` : ""}` };
  // (each one's symmetry number with it; a list of another length is of other frames, and none)
  const symmetryNumbers = c.symmetryNumbers?.length === keep.length ? c.symmetryNumbers.filter((_, i) => keep[i]) : undefined;
  return { ...c, frames: c.frames.filter((_, i) => keep[i]), energies: energies.filter((_, i) => keep[i]), ...(c.symmetryNumbers ? { symmetryNumbers } : {}), how: [...(c.how ?? []), said] };
}

/**
 * Where a molecule in 3D made before from the drawing has the block's atoms,
 * by their index in the block: for it to be made again as it was where the
 * drawing leaves its configuration open.
 */
export function likeOf(block: Block, before: Pick<Molecule3D, "atoms" | "drawnFrom">): Like {
  const index = new Map<number, number>();
  before.drawnFrom?.forEach((id, i) => {
    if (id != null) index.set(id, i);
  });
  const like: Like = {};
  block.atoms.forEach((id, k) => {
    const a = before.atoms[index.get(id) ?? -1];
    if (a) like[k] = [a.x, a.y, a.z];
  });
  return like;
}

/** A drawing of a molecule in 3D (`formulaOf`): which of its atoms each of the molecule's is - none for a hydrogen it does not draw - whether its bonds' orders are still unknown, what of the molecule it does not say, in a sentence each, and which of the molecule's atoms its places do not tell the orders at for certain (`doubtful`). */
export type Formula = { model: Model; link: (number | null)[]; ordersUnknown: boolean; unsaid: string[]; doubtful: number[]; added?: string };

/**
 * A molecule in 3D drawn as a formula, the frame it shows: read by Meno (lib/chem/drawingFrom3d: its orders, charges and configuration, from
 * where its atoms are) and laid out through the one door, as a SMILES of it is (fromSmiles `unplacedLaidOut`), in the style of the drawing
 * it goes into, where one is given. What the drawing does not say of the molecule is said beside it (`unsaid`), and where its orders
 * are read but not for certain (`doubtful`). Where Meno does not tell
 * its bonds' orders from its shape, or cannot lay it out keeping its configuration, the plugin that draws one is asked - only where it is
 * at hand (`plugin`: none, else); with none, its bonds are drawn single and said to be unknown, or it fails, saying why. One of more
 * atoms than are read in about half a second (`MOST_DRAWN`) is not drawn, and says so. A skeleton - its
 * hydrogens not there - is not drawn: a formula says how every atom is protonated, and a skeleton does not (lib/chem/skeleton) -
 * unless it can take them in one way only: drawn with them, which is said (`added`; ./hydrogensOneWay).
 * Which of the formula's atoms each of the molecule's is, the reading itself says; of the plugin's answer it is read from both
 * (lib/chem/tiedAtoms).
 */
export async function formulaOf(plugin: () => Promise<ChemClient | null>, m: Molecule3D, frame: number, style?: DrawingStyle): Promise<Formula> {
  if (m.atoms.length > MOST_DRAWN) throw new Error(`It has ${m.atoms.length.toLocaleString("en")} atoms, and a formula is drawn of a molecule of ${MOST_DRAWN} at the most.`);
  if (isSkeleton(m)) {
    // (the frame drawn alone, given them; the molecule in 3D stays as it is, tied to the drawing by the atoms it has)
    const xyz = placesOf(m, frame);
    const { frames: _f, energies: _e, calc: _c, ...alone } = m;
    const whole = withHydrogensOneWay({ ...alone, atoms: m.atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })) });
    if (!whole) throw new Error(skeletonWhy());
    const f = await formulaOf(plugin, whole, 0, style);
    return { ...f, link: f.link.slice(0, m.atoms.length), added: `${hydrogensAddedSaid([whole])}.`, doubtful: f.doubtful.filter((i) => i < m.atoms.length) };
  }
  const { read, model, input } = await formulaReadOff(m.atoms, boundAtomByAtom(m, frame), placesOf(m, frame), m.wholeWithoutH, m.biopolymer ? undefined : m.calc);
  const asked = async () => {
    const chem = await plugin().catch(() => null);
    return chem && pluginFormula(chem, m, frame, style).catch((e: unknown) => void console.warn("the plugin did not draw the molecule in 3D either", e));
  };
  if (read.ordersUnknown) {
    const drawn = await asked();
    if (drawn && !drawn.ordersUnknown) return drawn;
  }
  let failed: unknown;
  try {
    const linked = (drawn: Model) => {
      const link: (number | null)[] = m.atoms.map(() => null);
      // (by its atoms' ids: a complex's group written by its name has only the atom the name stands at)
      const there = new Set(drawn.atoms.map((a) => a.id));
      read.atoms.forEach((a, k) => (link[a.from] = there.has(model.atoms[k].id) ? model.atoms[k].id : null));
      return link;
    };
    const faces = facesGivenIn3d(m, frame, model, linked(model));
    const laid = await unplacedLaidOut({ model, input, faces: placedIn(model, faces) }, style);
    // (never one with its metal on the other face: another molecule)
    if (!laid.lost && facesHeld(faces, laid.model)) {
      const link = linked(laid.model);
      const id = (k: number) => model.atoms[k].id;
      const said = (f: Unsaid["faces"][number]) => faces.some((g) => g.metal === id(f.metal) && g.ring.length === f.atoms.length && f.atoms.every((k) => g.ring.includes(id(k))));
      // (and which way a metal's ligands turn round it, where the drawing shows it of each)
      const shaped = read.input.shaped ?? [];
      const hands = shaped.filter((x) => x.shape === "OC-6").length >= read.unsaid.hands.length && shaped.every((x) => laid.shown.has(x.metal)) ? [] : read.unsaid.hands;
      const unsaid = { ...read.unsaid, hands, faces: read.unsaid.faces.filter((f) => !said(f)) };
      return { model: laid.model, link, ordersUnknown: read.ordersUnknown, unsaid: [...unsaidWords(unsaid), ...unreadWords(m, read.unread)], doubtful: read.doubtful.map((i) => read.atoms[i].from) };
    }
    failed = new Error("Its drawing could not be laid out keeping its stereochemistry.");
  } catch (e) {
    failed = e;
  }
  console.warn("Meno's engine could not lay the molecule in 3D out", failed);
  const drawn = read.ordersUnknown ? null : await asked();
  if (drawn) return drawn;
  throw failed;
}

/** The most atoms a sentence names; more are counted. */
const NAMED = 6;
/** Names as a sentence lists them: "C2", "C2 and C5", "O1, C4 and C5". */
const listed = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ` : "") + names[names.length - 1];
/** What is said of a drawing's atoms whose bonds' orders the molecule's places do not tell for certain (`Formula` `doubtful`), which are selected on it; null, where there are none. */
export function doubtfulWords(m: Pick<Molecule3D, "atoms" | "biopolymer">, doubtful: readonly number[]): string | null {
  if (!doubtful.length) return null;
  const names = doubtful.map((i) => atomCalled(m, i));
  const named = names.length > NAMED ? "" : `: ${listed(names)}`;
  return `Bond orders not certain at ${names.length === 1 ? "one atom" : `${names.length} atoms`}${named}. ${names.length === 1 ? "It is" : "They are"} selected in the formula.`;
}

/** What is said of a molecule read with a charge its file does not give it: right as it may be, no file of coordinates tells an acetate from the radical of the same atoms. */
export function chargeWords({ read, given, radical }: NetCharge): string {
  const signed = (q: number) => (q > 0 ? `+${q}` : `${q}`);
  return `Read with charge ${signed(read)}: the file gives ${given ? signed(given) : "none"}.${radical ? ` With ${given ? "that" : "none"}, this is a radical.` : ""}`;
}

/** What is said of the centres and double bonds a drawing leaves open, the molecule's places showing no configuration of theirs clearly (`DrawingFrom3d` `unread`): a sentence for each kind, naming them by its atoms as its card does (utils/stereoSaid). */
export function unreadWords(m: Pick<Molecule3D, "atoms" | "biopolymer">, { centres, doubles, axes }: DrawingFrom3d["unread"]): string[] {
  const called = calledIn(m, m.atoms.map((_, i) => i));
  const bond = ([a, b]: [number, number]) => `${called(a)}=${called(b)}`;
  const of = (names: string[], kind: string, one: string, more: string) =>
    names.length ? [`${names.length > NAMED ? `${names.length} ${kind}` : listed(names)} ${names.length === 1 ? one : more} in 3D, and ${names.length === 1 ? "is drawn without a configuration" : "are drawn without configurations"}.`] : [];
  return [
    ...of(centres.map(called), "stereocentres", "is nearly flat", "are nearly flat"),
    ...of(doubles.map(bond), "double bonds", "is twisted nearly a right angle", "are twisted nearly a right angle"),
    ...of(axes.map(bond), "allenes", "has the groups at its two ends nearly in one plane", "have the groups at their two ends nearly in one plane"),
  ];
}

/** What a drawing of a molecule in 3D does not say of it, a sentence each. */
export function unsaidWords({ axes, metals, hands, faces, ions, charge, oxygen, ran }: Unsaid): string[] {
  const named = (els: readonly string[]) => [...new Set(els)].join(" and ");
  return [
    ...(charge ? [chargeWords(charge)] : []),
    ...(axes ? [`The formula does not say which way the rings are turned about ${axes === 1 ? "one bond that holds" : `${axes} bonds that hold`} them.`] : []),
    ...(metals.length ? [`The formula does not say how the groups on ${named(metals)} are arranged.`] : []),
    ...(hands.length ? [`The formula does not say which way the ligands turn round ${named(hands)}.`] : []),
    ...(faces.length ? [`The formula does not say on which face of its ring or chain ${named(faces.map((f) => f.el))} is.`] : []),
    ...(ions.length ? [`The file gives no charge for ${named(ions)}, and the formula shows none.`] : []),
    ...(oxygen ? ["O2 has two unpaired electrons, which O=O does not say."] : []),
    ...(ran ? [`The formula does not have the ${[["charge", ran.charge], ["multiplicity", ran.multiplicity]].flatMap(([n, v]) => (v == null ? [] : [`${n} ${v}`])).join(" and ")} the molecule was calculated with.`] : []),
  ];
}

/**
 * What is said once a molecule in 3D has been drawn, of its drawing: that its bonds are drawn single where their orders could not be had,
 * which bonds' orders its places do not tell for certain, the hydrogens it was given, and what the drawing does not say of the molecule. Null
 * where there is nothing.
 */
export function formulaSaid(m: Molecule3D, { ordersUnknown, unsaid, doubtful, added }: Pick<Formula, "ordersUnknown" | "unsaid" | "doubtful" | "added">): string | null {
  const doubt = doubtfulWords(m, doubtful);
  return [...(ordersUnknown ? ["Bond orders unknown: the formula is drawn with every bond single."] : []), ...(doubt ? [doubt] : []), ...(added ? [added] : []), ...unsaid].join(" ") || null;
}

/** Whether what is said of a drawing of a molecule in 3D (`formulaSaid`) only tells what was done - the hydrogens given - with nothing in it to look at. */
export const onlyAdded = ({ ordersUnknown, unsaid, doubtful, added }: Pick<Formula, "ordersUnknown" | "unsaid" | "doubtful" | "added">): boolean => !!added && !ordersUnknown && !unsaid.length && !doubtful.length;

/** A molecule in 3D drawn from the plugin's drawing of it, laid out by Meno's engine: where Meno's own reading refuses it (`formulaOf`). */
async function pluginFormula(chem: ChemClient, m: Molecule3D, frame: number, style?: DrawingStyle): Promise<Formula> {
  const { drawn: answer, ordersUnknown, configuration } = await drawnOf(chem, m, frame);
  // (its heavy atoms came back in their order, and among them the hydrogens a drawing keeps as atoms)
  const at = tiedAtoms({ atoms: m.atoms, bonds: bondsAt(m, frame) }, answer);
  const link = at.map((i) => (i == null ? null : answer.atoms[i].id));
  // (its bonds from a metal to the middle of a ring, which the plugin's block does not carry: drawn as the drawing it was made from has them)
  const drawn = boundToMiddles(answer, (m.centres ?? []).map((c) => ({ metal: link[c.metal] ?? -1, atoms: c.atoms.map((a) => link[a] ?? -1) })));
  // (its allenes' axes and odd cumulenes' cis or trans, which the plugin's block cannot carry, read from its places - and given to the
  //  layout as a SMILES's own reading gives them: else every such run would be drawn open, the molecule's own configuration lost)
  // (and the configuration the plugin read of it in 3D, where it sends it - not its drawing's wedges)
  const faces = facesGivenIn3d(m, frame, drawn, link);
  const given = givenOf(runsGivenIn3d(m, frame, drawn, at), configuration, [], placedIn(drawn, faces));
  // (its coordinates nobody's drawing: laid out as new - or, where it cannot be, kept as it came, its square-planar centres marked as a layout
  //  would mark them, and a run it shows other than the places give marked unsaid)
  //  (nor one with a metal on the other face of its ring, another molecule: the drawing as it came shows neither, and that is said)
  const model = await laidOut(drawn, style, given, undefined, true)
    .then((laid) => (facesHeld(faces, laid) ? laid : Promise.reject(new Error("a metal is on the other face of its ring"))))
    .catch(() => arrangementsMarked(runsAsCame(drawn, given)));
  const open = faces.filter((f) => !facesHeld([f], model)).map((f) => ({ el: drawn.atoms.find((a) => a.id === f.metal)!.el, metal: f.metal, atoms: f.ring }));
  // (a charge it is read with that neither the file nor its run gives, said as of Meno's own reading)
  const charge = ordersUnknown || m.calc?.charge != null || m.atoms.some((a) => metal.has(a.el)) ? null : netCharge(m.atoms, model.atoms);
  const there = new Set(model.atoms.map((a) => a.id));
  return { model, link: link.map((id) => (id != null && there.has(id) ? id : null)), ordersUnknown, unsaid: unsaidWords({ axes: 0, metals: [], hands: [], faces: open, ions: [], charge, oxygen: false, ran: null }), doubtful: [] };
}

/** A molecule's bonds in a frame, each of its bonds from a metal to the middle of a ring, a chain or a double bond (`centres`) as one to each of its atoms, as a file of coordinates has them: what the reading of it takes (lib/chem/heldIn3d `boundThrough`). */
function boundAtomByAtom(m: Molecule3D, frame: number): ParsedBond[] {
  const bonds = bondsAt(m, frame);
  const joined = (p: number, q: number) => bonds.some((b) => (b.a1 === p && b.a2 === q) || (b.a1 === q && b.a2 === p));
  const more = (m.centres ?? []).flatMap(({ metal: centre, atoms }) => (atoms.some((a) => joined(centre, a)) ? [] : atoms.map((a): ParsedBond => ({ a1: centre, a2: a, order: 1 }))));
  return more.length ? [...bonds, ...more] : bonds;
}

/** Which face of each ring bound face-on with unlike groups its metal is on in 3D (chem/facesDrawn), by the drawing's atoms' ids (`link`: that of each of the molecule's). */
function facesGivenIn3d(m: Molecule3D, frame: number, drawn: Model, link: readonly (number | null)[]): FaceHand[] {
  const xyz = placesOf(m, frame);
  const from = new Map(link.flatMap((id, i) => (id == null ? [] : [[id, i] as const])));
  return facesInSpace(drawn, (id) => {
    const i = from.get(id);
    return i == null ? null : { x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] };
  });
}

/** The same `faces` by their atoms' places in the drawing, as the layout is given them. */
function placedIn(drawn: Model, faces: readonly FaceHand[]): FaceHand[] {
  const place = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  return faces.map((f) => ({ ...f, metal: place.get(f.metal)!, ring: f.ring.map((id) => place.get(id)!) }));
}

/**
 * A molecule in 3D as the drawing `formulaOf` lays out: the frame it is
 * given, its heavy atoms in their order, wedged as it is in 3D, its bonds'
 * orders found where it has none - not yet laid out by Meno's engine - and
 * whether its orders, wanted, are still unknown. A skeleton - its hydrogens
 * not there - is refused here, for every caller: a drawing says how each
 * atom is protonated, and a skeleton does not (lib/chem/skeleton).
 */
type Drawable = Pick<Molecule3D, "atoms" | "bonds" | "frames" | "bondsFrom" | "biopolymer" | "bondOrders" | "unknownOrders" | "chainOrders" | "wholeWithoutH">;
async function drawnOf(chem: ChemClient, m: Drawable, frame: number): Promise<{ drawn: Model; ordersUnknown: boolean; configuration?: IsomerConfiguration }> {
  if (isSkeleton(m)) throw new Error(skeletonWhy());
  // (the frame drawn: kept to the frames it has, as edit3d `placesOf`)
  const xyz = placesOf(m, frame);
  const atoms = m.atoms.map((a, i) => ({ el: a.el, charge: a.charge, radical: a.radical, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  // (with the bonds that frame has, where they go frame by frame)
  const bonds = bondsAt(m, frame);
  const wanted = bonds.length > 0 && bonds.every((b) => b.order === 1);
  const { molblock, perceived, configuration } = await chem.request("drawing_of", { molblock: writeMolfile3d(atoms, bonds), perceive: wanted });
  const drawn = quadrupleFrom3d(editorModelOf((await processFileContent("formula.mol", molblock)).model), atoms, bonds);
  return { drawn, ordersUnknown: wanted && !perceived, ...(configuration ? { configuration } : {}) };
}

/**
 * `drawn`, a molecule in 3D's formula, with each quadruple bond between two metals the molecule has said to be one, where the plugin's
 * answer has a triple bond there and no word of it: and a valence it states of an atom of one, which counts that bond three, counting four
 * (as utils/structureParsers reads a file). The answer has the heavy atoms in their order, and among them the hydrogens it keeps as atoms,
 * as those of H2: heavy atom is matched with heavy atom, element for element, and where the two lists do not agree throughout, the formula
 * stays as the answer has it.
 */
function quadrupleFrom3d(drawn: Model, atoms: readonly { el: string }[], bonds: Molecule3D["bonds"]): Model {
  const four = bonds.filter((b) => isQuadruple(b) && readsQuadruple(atoms[b.a1].el, atoms[b.a2].el));
  if (!four.length) return drawn;
  // (deuterium, D in 3D, is an H of its mass in the answer)
  const isHeavy = (a: { el: string }) => a.el !== "H" && a.el !== "D" && a.el !== "T";
  const heavy = atoms.flatMap((a, i) => (isHeavy(a) ? [i] : []));
  const came = drawn.atoms.filter(isHeavy);
  if (came.length !== heavy.length || came.some((a, k) => a.el !== atoms[heavy[k]].el)) return drawn;
  const id = new Map(heavy.map((i, k) => [i, came[k].id]));
  const pairs = new Set(four.flatMap((b) => [`${id.get(b.a1)},${id.get(b.a2)}`, `${id.get(b.a2)},${id.get(b.a1)}`]));
  const unsaid = drawn.bonds.filter((b) => b.order === 3 && !b.quadruple && pairs.has(`${b.a},${b.b}`));
  if (!unsaid.length) return drawn;
  const more = (atom: number) => unsaid.filter((b) => b.a === atom || b.b === atom).length;
  return {
    ...drawn,
    atoms: drawn.atoms.map((a) => (a.valence != null && more(a.id) ? { ...a, valence: a.valence + more(a.id) } : a)),
    bonds: drawn.bonds.map((b) => (unsaid.includes(b) ? { ...b, quadruple: true as const } : b)),
  };
}

/**
 * A molecule in 3D's allene axes and odd cumulenes' cis or trans (cip/in3d `runsIn3dOf`), by the drawing's atoms - `at`, each 3D atom's
 * index in the drawing, none for an H the drawing leaves out. Its bonds' orders the drawing's, where the 3D molecule's are all
 * single (as a file of coordinates gives them, its orders found by the plugin). A group at a run's end that is an H stands for the end's
 * other group, turned: the other side, so cis is trans and an axis's sense the other. None where none is read, or a run's end has no
 * group drawn.
 */
export function runsGivenIn3d(m: Pick<Molecule3D, "atoms" | "bonds" | "frames" | "bondsFrom">, frame: number, drawn: Model, at: readonly (number | null)[]): Given | undefined {
  const xyz = placesOf(m, frame);
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const drawnOrder = new Map(drawn.bonds.map((b) => [pair(index.get(b.a)!, index.get(b.b)!), b.order]));
  const bonds = bondsAt(m, frame).map((b) => {
    const [p, q] = [at[b.a1], at[b.a2]];
    return { a1: b.a1, a2: b.a2, order: p != null && q != null ? (drawnOrder.get(pair(p, q)) ?? b.order) : b.order };
  });
  const read = runsIn3dOf({ atoms: m.atoms, bonds, xyz });
  if (!read.axes.length && !read.cumulated.length) return undefined;
  const around: number[][] = m.atoms.map(() => []);
  for (const b of bonds) {
    around[b.a1].push(b.a2);
    around[b.a2].push(b.a1);
  }
  /** A run's ends and their two groups in the drawing's atoms, and whether one group was turned to the other of its end. */
  const mapped = (atoms: readonly [number, number], refs: readonly [number, number]) => {
    let turned = false;
    const ends = atoms.map((e) => at[e]);
    const groups = refs.map((r, k) => {
      if (at[r] != null) return at[r];
      // (the end's other group, beside the H: not the run's next atom)
      const end = atoms[k];
      const other = around[end].find((x) => x !== r && at[x] != null && !atoms.includes(x) && bonds.some((b) => pair(b.a1, b.a2) === pair(end, x) && b.order !== 2));
      if (other == null) return null;
      turned = !turned;
      return at[other];
    });
    if (ends.some((e) => e == null) || groups.some((g) => g == null)) return null;
    return { atoms: ends as [number, number], refs: groups as [number, number], turned };
  };
  const axes = read.axes.flatMap((a) => {
    const t = mapped(a.atoms, a.refs);
    return t ? [{ atoms: t.atoms, refs: t.refs, sense: (t.turned ? -a.sense : a.sense) as typeof a.sense }] : [];
  });
  const cumulated = read.cumulated.flatMap((c) => {
    const t = mapped(c.atoms, c.refs);
    return t ? [{ atoms: t.atoms, refs: t.refs, cis: t.turned ? !c.cis : c.cis }] : [];
  });
  return axes.length || cumulated.length ? { axes, cumulated } : undefined;
}

/** Where a formula drawn of a molecule in 3D goes: beside it, to its left, level with it. */
export function formulaPlace(m: Molecule3D, formula: Model, style: Style3D): { x: number; y: number } {
  const solid = solidOf(m, style);
  const xs = formula.atoms.map((a) => a.x);
  const width = xs.length ? greatest(xs) - least(xs) : 0;
  return { x: m.at.x - solid.reach[lookOf(m)] - GAP - width / 2, y: m.at.y };
}
