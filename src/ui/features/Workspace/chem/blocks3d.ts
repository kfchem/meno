/** What of a drawing a 3D structure is made of: each structure as the block a plugin is given, what is left out and why, what it leaves open, and the room it takes on the page. The making is chem/make3d. */
import { LIGANDS_NOT_STATED, metalNotStated, NOT_STATED_WHY } from "../../../../lib/chem/ligandsNotStated";
import { repeatState } from "../../../../lib/chem/repeatCount";
import { repeatsWhy, unitsWritten, WRITTEN_MOST, WRITTEN_MOST_3D } from "./repeatUnits";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Like } from "../../../../lib/roles/client";
import { chemMolblock, isElementSymbol, molIndex } from "../../../../lib/roles/molblock";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { abbreviationOf } from "../../../../lib/chem/abbreviations";
import { ionsBeside } from "../../../../lib/chem/chargeWritten";
import { bondsWantedAlone, readAlone } from "../../../../lib/chem/labelOnBonds";
import type { Arrow, Model, Molecule3D, Plus } from "../store/types";
import { groupShape } from "../utils/groupShape";
import { structuresIn } from "./structuresIn";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { forFlatReaders, undrawnHydrogens } from "./drawing";
import { drawnBox } from "../../../../utils/importers";
import { etaBound } from "./etaBound";
import { mirroredPart } from "./pageMirror";
import type { OpenStereo } from "./openStereo";
import { MOST_ISOMERS } from "../../../../lib/chem/stereoOpen";
import { groupName } from "../../../../lib/chem/perception/stereo/configuration";
import { notStatedIn } from "./notStatedIn";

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

/** A structure drawn as its block is written of it: a ring or chain bound to a metal through all its atoms as one multi-centre bond (etaBound). */
function askedOf(part: Model): Model {
  // (a bare atom - Na+, a lone metal - as Meno counts it, with no hydrogens, which a reader would add to a lone Na: its valence
  //  written, none, where the drawing sets none of its own. A water or a methane beside one, as a text of several parts gives them,
  //  keeps its own)
  const bare = !moleculeDrawn(part);
  const hs = undrawnHydrogens(part);
  return etaBound(bare ? { ...part, atoms: part.atoms.map((a) => (hs.get(a.id) ? a : { ...a, valence: a.valence ?? 0 })) } : part);
}

/**
 * The MOL block of a structure (`askedOf`), or of its mirror image: the one place either is written. A centre the drawing shows by depth
 * alone - a cage in perspective, no wedge - is given the wedge that says it, as a file is (chem/drawing `forFlatReaders`), and only then
 * is each wedge turned over for the mirror image: so the two have the same atoms and bonds in the same places, the hydrogens added to
 * carry a wedge among them, and state the same centres, each with the other sense.
 */
function writtenOf(asked: Model, as: "itself" | "mirror"): string {
  const flat = forFlatReaders(asked);
  return chemMolblock(as === "mirror" ? mirroredPart(flat) : flat);
}

/** The block of a structure's mirror image (`Block.part`): its own block, every wedge turned over (`writtenOf`). */
export const mirrorBlockOf = (part: Model): string => writtenOf(askedOf(part), "mirror");

/** A structure drawn, as the plugin is asked about it (`blocksOf`): as it is drawn, a repeat unit once. */
export function blockOf(part: Model): Block {
  const asked = askedOf(part);
  const index = molIndex(asked);
  // (an H `forFlatReaders` adds to carry a wedge comes after every atom and bond of the part and its stars, so the places the part's
  //  atoms and bonds hold in the block - those `index` and `atoms` name - stay as they are)
  const molblock = writtenOf(asked, "itself");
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

/** A box on the page: from x0 to x1 across, y0 to y1 up. */
export type Box = { x0: number; x1: number; y0: number; y1: number };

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

/** The most atoms a sentence names; more are counted. */
export const NAMED = 6;

/** Names as a sentence lists them: "C2", "C2 and C5", "O1, C4 and C5". */
export const listed = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ` : "") + names[names.length - 1];
