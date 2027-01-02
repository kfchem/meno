/**
 * A structure's identity and symmetry (docs/WORKFLOWS-FOUNDATION.md, PR 2),
 * from the canonical numbering of the core (perception/symmetry), which
 * Clean-up writes its layouts by too:
 * - its identity: the structure written in its own order - the same for
 *   the same structure however its atoms are numbered, another for any
 *   other, a chiral one's mirror image included - and a short key of it;
 * - its atoms' orbits under the automorphisms found, and those
 *   automorphisms; and the group they generate, counted up to a cap.
 * Identity never replaces an entry's fixed numbering: it is worked out
 * from it, once per structure.
 *
 * What identity compares (docs/WORKFLOWS-FOUNDATION.md, *Enumerate*,
 * *Remove duplicates, and what judges them*): the constitution, with each atom's
 * element, charge, mass number and unpaired electrons, and each
 * configuration as drawn; aromatic rings as one form (`aromaticForm`); a
 * plain hydrogen atom as one of its neighbour's hydrogens
 * (`hydrogensFolded`) - an H on a main-group metal too (Li, Mg, Al, Sn:
 * its count kept, folded into the metal's, so that identity stays
 * stoichiometric), while one on a d- or f-block metal, a hydride ligands
 * are drawn round, stays an atom; which donors of a metal, and which of a
 * main-group atom's six bonds, are across from each other where given, and
 * how the donors of a centre of five or six stand, whole, where stated
 * (perception/polyhedral); and the end chalcogens on P, As, Sb, S, Se and Te
 * as one form, whichever is drawn double or charged
 * (perception/chalcogenEnds); and, where centres are drawn in AND or OR
 * groups, the stereoisomers the drawing stands for (`grouped`).
 */
import { canonicalSearched, canonicalWritten, classesWritten, oneQuestion, ranOut, symmetryClasses, symmetryOrbits as orbitsAsDrawn, type SymmetryInput } from "./perception/symmetry";
import { HELD_NAME } from "../layout/names";
import { isMetal, type Arranged, type LayoutAtom, type LayoutBond, type LayoutInput } from "../layout/perceive";
import type { Axial, Cumulated } from "../layout/stereo";
import type { Radical } from "./molecule";
import { allylsShared } from "./perception/allylEnds";
import { aromaticForm } from "./perception/aromatic";
import { arrangedCentre } from "./perception/elements";
import { hydrogensFolded, metalHydrogensDrawn, plainHydrogenAtoms } from "./perception/fold";
import { partsOf } from "./perception/parts";
import type { Polyhedral } from "./perception/polyhedral";
import { endsShared, unchargedEnds } from "./perception/chalcogenEnds";
import { donorsShared } from "./perception/donorEnds";
import { faceOnShared, faceOnStarred } from "./perception/faceOnForm";
import { openShellShared } from "./perception/openShell";
import { blanksOf, filledIn, tiesWithin, valuesOf } from "./perception/stereo/units";
import { smallRingSidesDropped } from "./perception/stereo/candidates";
import { alikeIn, type AlikeTest } from "./perception/stereo/alike";
import { openIn, type Place as OpenPlace, type Places } from "./perception/stereo/open";
import { notStatedAt, notStatedText } from "./ligandsNotStated";
import { eitherSymbol } from "./symbolOnBonds";
import * as ownMath from "../ownMath";

// (identity's fill of what sets nothing: the core's, perception/stereo/units)
export { filledIn };

// (the aromatic form identity and symmetry compare structures in: the core's, where the two forms are said apart)
export { aromaticForm };

/**
 * An atom as identity reads it: as the layout does, and besides, its mass
 * number where it is one isotope in particular, its unpaired electrons, and
 * whether it is mapped to an atom of a reaction - each of which keeps a
 * hydrogen an atom of its own (`hydrogensFolded`). Each atom's `hs` is its
 * hydrogens not drawn as atoms.
 */
export type IdentityAtom = LayoutAtom & { isotope?: number; radical?: Radical; mapped?: true };
export type IdentityInput = {
  atoms: readonly IdentityAtom[];
  bonds: readonly LayoutBond[];
  axes?: readonly Axial[];
  cumulated?: readonly Cumulated[];
  arrangements?: readonly Arranged[];
  /** How the donors of a centre of five or six stand, whole, where that is stated (./perception/polyhedral): an octahedron's hand, a bipyramid's axis. One in no list is not stated: its donors across, where given, are all that is known. */
  shaped?: readonly Polyhedral[];
  /** Its centres drawn in AND or OR groups (`IdentityGroup`); a centre in none is drawn absolute. */
  groups?: readonly IdentityGroup[];
  /** Why its composition is not stated, where a repeat unit's count is not (./repeatCount): the state's name. It is then the same as no other structure. */
  unstated?: string;
};

/**
 * Centres whose configurations are drawn as one group (V3000's enhanced stereo, docs/WORKFLOWS-FOUNDATION.md): "and", a mixture of
 * the configurations drawn and those all turned over together (a racemate, where they are all its centres); "or", one or the other,
 * not known which. Each by its place among the input's atoms; two groups of a kind are two groups, told apart.
 */
export type IdentityGroup = { kind: "and" | "or"; atoms: readonly number[] };

// (a structure's plain hydrogens folded into the atoms they are on, configurations carried: the core's one fold)
export { hydrogensFolded };

/**
 * Whether identity's fill leaves the arrangement of metal `m` - which of
 * its donors are across from each other - open: given none (any given for
 * it set aside), every other place filled as identity fills it, more than
 * one pairing that can be writes the structure differently. So the one
 * test of "not given" for identity and for the layout's mark "Which donors
 * are next to each other is not given": two donors alike next to the
 * metal can be different ligands further out ([Pt(NH2Me)2(NH2Et)2]2+'s,
 * [Co(NH2Me)4(NH2Et)2]3+'s), and only the whole structure tells. So too
 * a main-group atom of six bonds (perception/elements `arrangedCentre`),
 * its hydrogens and a metal's counted among them, drawn or not. False for
 * an atom that is no such centre, and where no pairing can be (a
 * tripod's).
 */
export function arrangementOpen(input: IdentityInput, m: number): boolean {
  // (asked again and again of one structure as a layout is measured - by its metrics and by its assembly, each building the
  //  structure its own way: worked out once, the key the same wherever the content is - fields in one order, none absent
  //  and none at its default told apart, the bonds in one order)
  const key = `${m}|${openKey(input)}`;
  const known = openKnown.get(key);
  if (known != null) return known;
  if (openKnown.size >= OPEN_KEPT) openKnown.clear();
  return oneQuestion(() => {
    const open = openNow(input, m);
    // (not kept where the question it is a part of ran out of steps: asked by itself it may be told)
    if (!ranOut()) openKnown.set(key, open);
    return open;
  });
}
const openKnown = new Map<string, boolean>();
/** `input` written so that two inputs of one content write one text (`arrangementOpen`'s cache). */
function openKey(input: IdentityInput): string {
  const tidy = (o: object) =>
    Object.entries(o)
      .filter(([k, v]) => v !== undefined && !((k === "charge" || k === "hs") && v === 0))
      .sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0));
  const bonds = input.bonds.map((b) => JSON.stringify(tidy(b))).sort();
  return JSON.stringify([input.atoms.map(tidy), bonds, input.axes ?? [], input.cumulated ?? [], input.arrangements ?? [], ...(input.shaped?.length ? [input.shaped] : [])]);
}
const OPEN_KEPT = 1024;

function openNow(input: IdentityInput, m: number): boolean {
  const others = hydrogensKeptOn({ ...input, arrangements: (input.arrangements ?? []).filter((x) => x.metal !== m), ...(input.shaped ? { shaped: input.shaped.filter((x) => x.metal !== m) } : {}) }, m);
  const folded = plainHydrogenAtoms(others);
  // (the metal's place once the plain hydrogens are folded in: none of them is it)
  const at = m - folded.slice(0, m).filter(Boolean).length;
  const g = compared(others);
  const blanks = blanksOf(g);
  if (!blanks.some((b) => b.kind === "metal" && b.at === at)) return false;
  const leftOpen = (h: LayoutInput) => {
    const filled = filledIn(h);
    return !(filled.input.arrangements ?? []).some((x) => x.metal === at) && !filled.settledMetals.includes(at);
  };
  if (leftOpen(g)) return true;
  // (two metals that set something only together - [Pd2Cl4(PMe3)2]'s cis and trans dimers - are filled in canonical order:
  //  the first alone sets nothing and is filled, the second is then left open. Each is asked alike: with another metal not
  //  given given each of its pairings in turn, is this one then left open. Up to `METALS_ASKED` others)
  const metals = blanks.filter((b) => b.kind === "metal" && b.at !== at && !b.mainGroup?.given);
  if (metals.length > METALS_ASKED) return false;
  return metals.some((b) => valuesOf(g, b).some(leftOpen));
}
/**
 * `input` with every hydrogen of main-group atom `m`, counted or drawn, an atom of its own where it has six bonds with them: which of
 * its groups is across from which is asked of its hydrogens too ([PF4H2]-, its two H's drawn or counted). A metal's are so anyway.
 */
function hydrogensKeptOn(input: IdentityInput, m: number): IdentityInput {
  const on = new Set(input.bonds.flatMap((b) => (b.a === m ? [b.b] : b.b === m ? [b.a] : [])));
  const hs = input.atoms[m]?.hs ?? 0;
  if (!input.atoms[m] || isMetal(input.atoms[m].el) || !arrangedCentre(input.atoms[m].el, on.size + hs)) return input;
  const first = input.atoms.length;
  const kept = { el: "H", hs: 0, mapped: true as const };
  return {
    ...input,
    atoms: [...input.atoms.map((a, i) => (i === m ? { ...a, hs: 0 } : on.has(i) && a.el === "H" ? { ...a, mapped: true as const } : a)), ...Array.from({ length: hs }, () => kept)],
    bonds: [...input.bonds, ...Array.from({ length: hs }, (_, k) => ({ a: m, b: first + k, order: 1 }))],
  };
}

/** How many other metals not given `arrangementOpen` sets in turn: more, and only the canonical order's fill is asked. */
const METALS_ASKED = 4;

/**
 * The structure as identity compares it: its plain hydrogens folded in
 * (`hydrogensFolded`), each atom's mass number and unpaired electrons made
 * part of what it is, its end chalcogens on P, As, Sb, S, Se and Te in
 * their uncharged form (`unchargedEnds`), its aromatic form
 * (`aromaticForm`), those ends sharing their double bonds, charges and
 * hydrogens (`endsShared`) - perception/chalcogenEnds - and the donors of
 * a delocalised ligand theirs (perception/donorEnds `donorsShared`), and
 * the two ends of an allyl on a metal theirs, each group on them syn or
 * anti (perception/allylEnds `allylsShared`). A ligand bound to a metal
 * face-on is one form, however it is drawn: on one star, its bonds of one
 * kind, its charge the metal's, which face of a ring its metal is on said
 * by all its atoms (perception/faceOnForm). An unpaired electron drawn in
 * a pi system is the system's, with its charges, whichever atom it is
 * drawn on (perception/openShell).
 * Every search of it is told an alike atom by its first order
 * (`alikeByFirst`), and so runs its course where alike groups are many.
 * `before`: as Meno compared one before a ligand's donors shared
 * (`identityBefore`), each line to a ligand bound face-on a bond, an
 * unpaired electron and a charge at the atoms they are drawn on, and
 * searched for it: atom by atom, and cut where that took too long.
 */
function compared(input: IdentityInput, before = false): LayoutInput & Pick<SymmetryInput, "alikeByFirst" | "atomByAtom"> {
  // (its groups are identity's to write: `grouped`)
  const { groups: _groups, ...drawn } = input;
  // (a metal's hydrogens counted on it drawn as the atoms they are, as a hydride drawn is kept: [PdH]Cl2 is Cl2Pd-H)
  const folded = hydrogensFolded(metalHydrogensDrawn(drawn));
  const atoms = folded.atoms.map(({ isotope, radical, mapped: _mapped, ...a }) => ({ ...a, el: `${symbolWritten(a.el)}${isotope ? `^${isotope}` : ""}${radical ? `.${radical}` : ""}` }));
  // (no cis or trans on a double bond in a ring of seven or fewer: written there, it states nothing - perception/stereo/candidates)
  const uncharged = unchargedEnds({ ...folded, atoms });
  const plain = before ? uncharged : faceOnStarred(uncharged);
  const form = aromaticForm(plain);
  if (before) return { ...smallRingSidesDropped(endsShared({ ...form, bonds: form.bonds.map(({ allyl: _allyl, ...b }) => b) }, true)), atomByAtom: true };
  // (written before a ligand's donors and a centre's ends are asked: the bonds and charges of a system with an unpaired electron are its own)
  const shared = donorsShared(openShellShared(plain, plain), openShellShared(plain, form));
  return { ...allylsShared(faceOnShared(smallRingSidesDropped(endsShared(shared)))), alikeByFirst: true };
}

/** A structure's identity (`identity`); `cut` only where it is not complete, and is known at all. */
export type Identity = { text: string; complete: boolean; cut?: string };

/**
 * A structure's identity text, and whether the search that writes it was
 * complete. Where it was not (`canonicalWritten`: very large and very
 * symmetric structures), one structure may be written two ways, so a
 * duplicate can be missed; two different structures are still never
 * written the same, but by the rules identity follows (Kekulé structures,
 * bond-shift isomers, hydrogens folded in: docs/WORKFLOWS-FOUNDATION.md).
 * `cut`, there: a text that is the same however the structure's atoms are
 * numbered (`cutText`), for what asks whether a structure is still the one
 * it was (a record's key); never for whether two are one, which two bare
 * cages that differ only far off could then be said to be.
 * A centre of five or six whose donors' places are not stated whole is
 * written as not stated, as a stereocentre with no wedge is: neither the
 * one nor the other of what it may be.
 */
export function identity(input: IdentityInput): Identity {
  // (a metal whose ligands are not stated - LnPd, MgX: ./ligandsNotStated - is the same as nothing, another such one included)
  if (notStated(input)) return { text: notStatedText(input.unstated), complete: false };
  const g = compared(input);
  return oneQuestion(() => (input.groups?.length ? grouped(g, input) : written(g)));
}

/**
 * The identity a structure had before the donors of a delocalised ligand were compared alike, and an iodine's or a xenon's end oxygens
 * at six bonds: what a file saved then says a step's structure is (ui utils/arrangementsSettled asks it, to take the file's word). The hand
 * of an octahedron and the places about a centre of five, which no identity told then, are left out.
 */
export function identityBefore({ shaped: _shaped, ...input }: IdentityInput): Identity {
  if (notStated(input)) return { text: notStatedText(input.unstated), complete: false };
  const g = compared(input, true);
  return oneQuestion(() => (input.groups?.length ? grouped(g, input) : written(g)));
}

/**
 * The identity versions to 0.1.39 gave a structure two of whose centres its rings tie to each other - a small cage's bridgeheads, a small
 * fused bicycle's junctions (perception/stereo/units `tiesWithin`) - and not both given: no hand was taken to say the other's then. What a
 * key kept in a file of theirs was made of, asked once, as such a file is read (ui utils/tiesSettled). None for any other structure, whose
 * identity is as it was.
 */
export function identityUntied(input: IdentityInput): Identity | undefined {
  if (notStated(input)) return undefined;
  const g = compared(input);
  if (!tiesWithin(g).some((t) => !g.atoms[t.a].tetra || !g.atoms[t.b].tetra)) return undefined;
  const untied: SymmetryInput = { ...g, untied: true };
  return oneQuestion(() => (input.groups?.length ? grouped(untied, input) : written(untied)));
}

/** The centres given in `input` that say the hand of one not given, its rings tying the two: by place, in order. */
export function handsSaidForAnother(input: IdentityInput): number[] {
  const given = (i: number) => !!input.atoms[i].tetra;
  return [...new Set(tiesWithin(input).flatMap(({ a, b }) => (given(a) === given(b) ? [] : [given(a) ? a : b])))].sort((p, q) => p - q);
}

/** Whether a structure's composition is not stated: a repeat unit's count (`unstated`), or a metal's ligands (./ligandsNotStated `notStatedAt`). */
export const notStated = (input: Pick<IdentityInput, "atoms" | "bonds" | "unstated">): boolean =>
  !!input.unstated ||
  notStatedAt(
    input.atoms.map((a) => a.el),
    input.bonds.map((b) => [b.a, b.b] as const),
  ).length > 0;

/** A structure as identity compares it (`compared`), its configurations filled in (`filledIn`) and written in its own order. */
function written(g: LayoutInput): Identity {
  const filled = filledIn(g);
  const found = filled.text != null ? { text: filled.text, complete: true } : canonicalWritten(filled.input);
  return found.complete && filled.complete ? { text: found.text, complete: true } : { text: found.text, complete: false, cut: cutText(g) };
}

/**
 * What `identity` says of a structure as its `cut` where its search runs out of steps, whether or not it does: for a key made by a
 * version whose search did, of a structure whose search is now done to its end. None where its AND or OR groups, or ligands not stated,
 * are written otherwise.
 */
export const identityCut = (input: IdentityInput): string | undefined => (input.groups?.length || notStated(input) ? undefined : cutText(compared(input)));

/** What is written of a structure whose search ran out of steps, the same whatever order its atoms are in: by its atoms' classes, as it is given (perception/symmetry `classesWritten`). */
function cutText(g: LayoutInput): string {
  const { whole, each } = classesWritten(g);
  return `cut:${whole}|${hashed(each.join("\n"))}`;
}

/**
 * An atom's symbol as the text writes it: a symbol that stands for a group (./symbolOnBonds) as it is drawn, Ar. Its bonds, beside it in
 * the text, tell it from the element, and the keys kept in a file have it so.
 */
function symbolWritten(el: string): string {
  const bare = el.endsWith(HELD_NAME) ? el.slice(0, -HELD_NAME.length) : el;
  return eitherSymbol(bare) ? bare : el;
}

/** A configuration given in identity's input: a centre's by its atom, a double bond's by its bond, an axis's or an odd cumulene's by its place in its list. */
export type GivenPlace = { kind: "centre" | "bond" | "axis" | "cumulated"; at: number };

/**
 * A place of identity's input a configuration is or can be given at: as `GivenPlace`, or an axis (an allene's, a biaryl's) or an odd
 * cumulene's run by its two ends, given or not.
 */
export type Place = GivenPlace | { kind: "axis" | "cumulated"; ends: readonly [number, number] };

/**
 * Which configurations given in `input` set something - its units (foundation part 13): turned over (`waysAt`), the structure writes
 * another identity. One that sets nothing (a wedge at an isopropyl's CH, a cis or trans drawn on a CH=C(CH3)2) writes the same; where
 * none is given, nothing is set. Each is asked of its own molecule (`ownPlace`), written as drawn once, on the first ask; each ask writes it turned. Where a search
 * was not complete two texts may be one structure, so a place is then taken to set something: never the other way. A place not given
 * is asked of `waysAt` - each sense of it written - as the page's menu asks it (chem/candidatesDrawn), off the drawing's thread. A
 * centre or a double bond whose groups the constitution alone parts is not written at all (`groupsParted`): nearly every one of a long
 * chain, each writing of which goes through the whole molecule.
 */
export function unitsOf(input: IdentityInput): (place: Place) => boolean {
  const of = ownPlace(input);
  const drawn = new Map<IdentityInput, string>();
  const parted = new Map<IdentityInput, ReturnType<typeof groupsParted>>();
  return (whole) => {
    const found = of(whole);
    if (!found) return false;
    const { own, place } = found;
    if (place.kind === "centre" || place.kind === "bond") {
      let known = parted.get(own);
      if (!known) parted.set(own, (known = groupsParted(own)));
      if (known(place.at, place.kind)) return true;
    }
    const ways = waysAt(own, place);
    if (ways.length !== 2 || ways[0] !== own) return false;
    let text = drawn.get(own);
    if (text == null) drawn.set(own, (text = identity(own).text));
    return identity(ways[1]).text !== text;
  };
}

/**
 * Whether the centre given at an atom of `input` sets something by its constitution alone: no two of its groups share a class of it
 * (perception/symmetry `symmetryClasses`), so turned over it is another structure, whatever else is given. Every map of the structure
 * onto one alike keeps the classes, so each centre of that class keeps its sense as its groups' classes order it, and how many of
 * them have one sense is the same in both; turning one over changes that number by one. (Such a centre is one identity's fill gives only
 * with the centres its rings tie to it: perception/stereo/units `filledIn`. So one tied to a centre of its own class that is given none
 * is left to be asked by writing: norbornene with one bridgehead drawn, which the other follows, is norbornene either way.) Asked of the structure as identity compares it, its classes worked out
 * once, on the first ask. False says only that it is to be asked by writing: two groups of one class, a centre identity's form
 * holds otherwise than it was given, and any in a structure with AND or OR groups or with ligands not stated.
 * The same of the double bond at a place of `input`'s bonds, between two carbons in no ring: where the two groups on each end, a
 * hydrogen one of them, share no class, the bonds of its class keep as many cis by their classes' order. Any other is asked by writing.
 */
export function groupsParted(input: IdentityInput): (at: number, kind?: "centre" | "bond") => boolean {
  let asked: ((at: number, kind: "centre" | "bond") => boolean) | null = null;
  const worked = (): ((at: number, kind: "centre" | "bond") => boolean) => {
    if (input.groups?.length || notStated(input)) return () => false;
    const g = compared(input);
    const near: number[][] = g.atoms.map(() => []);
    for (const b of g.bonds) {
      near[b.a].push(b.b);
      near[b.b].push(b.a);
    }
    const rank = symmetryClasses({ atoms: g.atoms.map(({ tetra: _tetra, ...a }) => a), bonds: g.bonds.map(({ stereo: _stereo, ...b }) => b) });
    // (each atom's place once the plain hydrogens are folded in: they are none of identity's atoms)
    let k = 0;
    const place = plainHydrogenAtoms(input).map((h) => (h ? -1 : k++));
    const ties = tiesWithin(g);
    /** Whether the far end of a bond is reached without it. */
    const inRing = (from: number, to: number): boolean => {
      const seen = new Set([from]);
      for (const a of seen) for (const m of near[a]) if (!(a === from && m === to)) seen.add(m);
      return seen.has(to);
    };
    /** An end of a double bond: a carbon with two groups besides the other end, of two classes or the one a hydrogen. */
    const endParted = (a: number, other: number): boolean => {
      const groups = near[a].filter((m) => m !== other);
      return /^C(?:\^\d+)?$/.test(g.atoms[a].el) && !g.atoms[a].charge && groups.length + (g.atoms[a].hs ?? 0) === 2 && groups.length > 0 && new Set(groups.map((m) => rank[m])).size === groups.length;
    };
    const bondParted = (at: number): boolean => {
      const [a, b] = input.bonds[at] ? [place[input.bonds[at].a], place[input.bonds[at].b]] : [-1, -1];
      const held = a < 0 || b < 0 ? undefined : g.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      return !!held?.stereo && held.order === 2 && endParted(a, b) && endParted(b, a) && !inRing(a, b);
    };
    return (at, kind) => {
      if (kind === "bond") return bondParted(at);
      const a = place[at] ?? -1;
      const t = a < 0 ? undefined : g.atoms[a]?.tetra;
      if (!t || (g.atoms[a].hs ?? 0) > 1) return false;
      if (ties.some((x) => (x.a === a || x.b === a) && rank[x.a] === rank[x.b] && !(g.atoms[x.a].tetra && g.atoms[x.b].tetra))) return false;
      const groups = t.neighbours.filter((m) => m >= 0);
      if (groups.length !== near[a].length || t.neighbours.length - groups.length > 1 || !near[a].every((m) => groups.includes(m))) return false;
      return new Set(groups.map((m) => rank[m])).size === groups.length;
    };
  };
  return (at, kind = "centre") => (asked ??= worked())(at, kind);
}

/**
 * The molecule or ion of `input` a place is in, alone (perception/parts), with the place in it; null where it is in none. What a
 * configuration sets is a question of its own molecule, whatever stands beside it, and is asked of that alone. A structure with AND or
 * OR groups, which may hold centres of several molecules, or with a metal whose ligands are not stated, is asked whole.
 */
export function ownPlace(input: IdentityInput): (place: Place) => { own: IdentityInput; place: Place } | null {
  const parts = input.groups?.length || notStated(input) ? [] : partsOf(input);
  if (parts.length < 2) return (place) => ({ own: input, place });
  // (each atom's part, and its place in it; and each bond's, axis's and run's place in its part, which holds them in the whole's order)
  const part = new Int32Array(input.atoms.length);
  const at = new Int32Array(input.atoms.length);
  parts.forEach(({ atoms }, k) => atoms.forEach((a, i) => ((part[a] = k), (at[a] = i))));
  const placed = (firsts: readonly number[]) => {
    const n = parts.map(() => 0);
    return firsts.map((a) => ({ k: part[a], i: n[part[a]]++ }));
  };
  const listed = {
    bond: placed(input.bonds.map((b) => b.a)),
    axis: placed((input.axes ?? []).map((x) => x.atoms[0])),
    cumulated: placed((input.cumulated ?? []).map((x) => x.atoms[0])),
  };
  return (place) => {
    if ("ends" in place) {
      const [e, f] = place.ends;
      return part[e] === part[f] ? { own: parts[part[e]].own, place: { ...place, ends: [at[e], at[f]] } } : null;
    }
    const found = place.kind === "centre" ? { k: part[place.at], i: at[place.at] } : listed[place.kind][place.at];
    return found && parts[found.k] ? { own: parts[found.k].own, place: { kind: place.kind, at: found.i } } : null;
  };
}

/**
 * `input` with the configuration at `place` each way: as given (`input` itself) and turned over, or, none given, each sense of one -
 * a centre's neighbours in their order, its H not drawn last; a double bond's, an axis's or a run's first group on each end besides
 * the other end and the run's own double bonds. None where no configuration can be given there (an end with no group).
 */
export function waysAt(input: IdentityInput, place: Place): IdentityInput[] {
  const around: { to: number; order: number }[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    around[b.a].push({ to: b.b, order: b.order });
    around[b.b].push({ to: b.a, order: b.order });
  }
  // (a group on an end, besides `not` and the run's own double bonds)
  const groupOf = (end: number, not: number) => around[end].find((e) => e.to !== not && e.order !== 2)?.to;
  if (place.kind === "centre") {
    const at = place.at;
    const t = input.atoms[at]?.tetra;
    if (!input.atoms[at]) return [];
    const given = t ?? { neighbours: [...around[at].map((e) => e.to), ...((input.atoms[at].hs ?? 0) ? [-1] : [])], volume: 1 as const };
    const turned = (v: 1 | -1) => ({ ...input, atoms: input.atoms.map((a, i) => (i === at ? { ...a, tetra: { ...given, volume: v } } : a)) });
    return t ? [input, turned(t.volume > 0 ? -1 : 1)] : [turned(1), turned(-1)];
  }
  if (place.kind === "bond") {
    const b = input.bonds[place.at];
    if (!b) return [];
    const st = b.stereo;
    // (a group on each end: its first neighbour but the other end)
    const p = around[b.a].find((e) => e.to !== b.b)?.to;
    const q = around[b.b].find((e) => e.to !== b.a)?.to;
    if (!st && (p == null || q == null)) return [];
    const sides = (refs: readonly [number, number], cis: boolean) => ({ ...input, bonds: input.bonds.map((x, k) => (k === place.at ? { ...x, stereo: { refs, cis } } : x)) });
    return st ? [input, sides(st.refs, !st.cis)] : [sides([p!, q!], true), sides([p!, q!], false)];
  }
  const key = (xs: readonly number[]) => [...xs].sort((u, v) => u - v).join(",");
  if (place.kind === "axis") {
    const axes = input.axes ?? [];
    const k = "at" in place ? place.at : axes.findIndex((x) => key(x.atoms) === key(place.ends));
    const x = axes[k];
    if (x) return [input, { ...input, axes: axes.map((y, i) => (i === k ? { ...y, sense: x.sense > 0 ? -1 : 1 } : y)) }];
    if ("at" in place) return [];
    const [e, f] = place.ends;
    const p = groupOf(e, f);
    const q = groupOf(f, e);
    if (p == null || q == null) return [];
    return ([1, -1] as const).map((sense) => ({ ...input, axes: [...axes, { atoms: [e, f] as const, refs: [p, q] as const, sense }] }));
  }
  const runs = input.cumulated ?? [];
  const k = "at" in place ? place.at : runs.findIndex((x) => key(x.atoms) === key(place.ends));
  const x = runs[k];
  if (x) return [input, { ...input, cumulated: runs.map((y, i) => (i === k ? { ...y, cis: !x.cis } : y)) }];
  if ("at" in place) return [];
  const [e, f] = place.ends;
  const p = groupOf(e, -1);
  const q = groupOf(f, -1);
  if (p == null || q == null) return [];
  return [true, false].map((cis) => ({ ...input, cumulated: [...runs, { atoms: [e, f] as const, refs: [p, q] as const, cis }] }));
}

/**
 * Where two groups at a place of `input` are alike, by `input`'s atoms (perception/stereo/alike `alikeIn`, the one test), asked of the
 * structure as identity compares it (`compared`: its plain hydrogens folded in - a plain H drawn is one of its atom's hydrogens, a pair
 * of them -1 -, its aromatic rings as one form, its end chalcogens as one form) with every configuration it gives: so that what it says
 * alike, identity writes alike. An atom that is a plain hydrogen has no groups.
 */
export function groupsAlike(input: IdentityInput): AlikeTest {
  const { groups: _groups, ...drawn } = input;
  const plain = plainHydrogenAtoms(drawn);
  // (each atom's place in identity's form, and back: its plain hydrogens are none of its atoms; a metal's hydrogens drawn come last)
  const place: number[] = [];
  const back: number[] = [];
  plain.forEach((h, i) => {
    place.push(h ? -1 : back.length);
    if (!h) back.push(i);
  });
  let test: AlikeTest | null = null;
  const asked = () => (test ??= alikeIn(compared(drawn)));
  const pairs = (at: number, besides?: number): (readonly [number, number])[] => {
    const a = place[at] ?? -1;
    const b = besides == null ? undefined : (place[besides] ?? -1);
    if (a < 0 || b === -1) return [];
    return asked()
      .pairs(a, b)
      .map(([x, y]) => [x < 0 ? -1 : (back[x] ?? -1), y < 0 ? -1 : (back[y] ?? -1)] as const);
  };
  return Object.assign((at: number, besides?: number) => pairs(at, besides).length > 0, { pairs, complete: () => test?.complete() ?? true, atAGlance: (at: number) => (place[at] ?? -1) >= 0 && asked().atAGlance(place[at]) });
}

/**
 * Which places of `input` are open, by `input`'s atoms (perception/stereo/open `openIn`, the one answer): its candidates and the
 * configurations it reads, its plain hydrogens folded in, and its groups asked alike of the structure as identity compares it, as
 * `groupsAlike` asks them - so that a place it says sets nothing, identity writes the same either way. An atom that is a plain hydrogen
 * is no place; a plain hydrogen drawn on a centre is its `hydrogen` in `marks`, not one of its bonds. A centre in an AND or OR group is
 * read. Nothing is worked out until a place is asked.
 */
export function placesOpen(input: IdentityInput): Places {
  const { groups: _groups, ...drawn } = input;
  const plain = plainHydrogenAtoms(drawn);
  // (each atom's place in the folded structure, and back, as `groupsAlike`'s)
  const place: number[] = [];
  const back: number[] = [];
  plain.forEach((h, i) => {
    place.push(h ? -1 : back.length);
    if (!h) back.push(i);
  });
  let got: Places | null = null;
  // (the candidates and what is read: the drawing's hydrogens folded, its bonds as drawn; the groups: identity's form, its atoms the same)
  const places = () => (got ??= openIn(hydrogensFolded(drawn), compared(drawn)));
  const to = (at: number) => (Number.isInteger(at) ? (place[at] ?? -1) : -1);
  const from = (x: number) => back[x] ?? -1;
  return {
    get open(): readonly OpenPlace[] {
      return places().open.map((p) => (p.kind === "centre" ? { kind: "centre", at: from(p.at) } : { kind: p.kind, ends: [from(p.ends[0]), from(p.ends[1])] as const }));
    },
    centre: (at) => (to(at) < 0 ? null : places().centre(to(at))),
    bond: (a, b) => (to(a) < 0 || to(b) < 0 ? null : places().bond(to(a), to(b))),
    marks: (at) => {
      if (to(at) < 0) return { bonds: [], hydrogen: "none" };
      const m = places().marks(to(at));
      return { bonds: m.bonds.map((b) => ({ ...b, to: from(b.to) })), hydrogen: m.hydrogen };
    },
    get complete() {
      return places().complete;
    },
    get asks() {
      return places().asks;
    },
  };
}

/**
 * Of `alike` - centres of `input` given a configuration, each of which turned alone, or not given, leaves it the same compound - those that
 * together do not: how they stand to each other is what is said. In the 1,3,5-trimethylcyclohexane with one methyl across from two, either
 * of the two turned gives the same compound back, and both turned give the one with all three on a face. So whoever holds a structure to its
 * configuration holds these too: with one centre of the three held, both compounds have it. They are the places that say something once all
 * of `alike` are taken off and the rest kept, each asked with the others held (`placesOpen`); one that says nothing whichever way the others
 * stand - an isopropyl's CH, the C3 of a pentane-2,3,4-triol whose C2 and C4 are alike - is none of them.
 */
export function tellingTogether(input: IdentityInput, alike: readonly number[]): ReadonlySet<number> {
  if (alike.length < 2) return new Set();
  const off = new Set(alike);
  const places = placesOpen({ ...input, atoms: input.atoms.map((a, i) => (off.has(i) ? { ...a, tetra: undefined } : a)) });
  return new Set(alike.filter((i) => places.centre(i) === "open"));
}

/**
 * The identity of a structure with centres drawn in AND or OR groups (`IdentityGroup`; foundation part 13, its first asker), as
 * the stereoisomers it stands for. Each group's centres as drawn or all turned over together: an AND group's two in the
 * mixture, an OR group's one or the other, not known which. So it is written as the ways it may be - each OR group as drawn
 * or turned over - each with the identities (`written`) of the stereoisomers in it, every AND group as drawn and turned over:
 * the same text for every drawing of the same stereoisomers, whichever hand is drawn, whichever centre a group holds and
 * however the groups are numbered. A racemate, one or the other and the drawn absolute are three structures; a group whose
 * turning over writes the structure as drawn (a meso form's two centres, a centre that sets nothing) says nothing, and the
 * structure is written as it would be without it. A centre with no configuration drawn is in no group. Past `GROUP_WRITINGS`
 * stereoisomers to write, the structure as drawn, said not complete, its `cut` with each group's kind and size at its centres.
 */
function grouped(g: LayoutInput, input: IdentityInput): Identity {
  // (each atom's place once its plain hydrogens are folded in: none of them is in a group, as none carries a configuration)
  const folded = plainHydrogenAtoms(input);
  const place: number[] = [];
  let k = 0;
  for (let i = 0; i < input.atoms.length; i++) place.push(folded[i] ? -1 : k++);
  const seen = new Set<number>();
  const groups = (input.groups ?? [])
    .map((x) => ({
      kind: x.kind,
      atoms: [...new Set(x.atoms)].flatMap((i) => {
        const at = place[i] ?? -1;
        if (at < 0 || !g.atoms[at]?.tetra || seen.has(at)) return [];
        seen.add(at);
        return [at];
      }),
    }))
    .filter((x) => x.atoms.length);
  const ors = groups.filter((x) => x.kind === "or");
  const ands = groups.filter((x) => x.kind === "and");
  if (ownMath.powInt(2, groups.length) > GROUP_WRITINGS) {
    const marks = new Map(groups.flatMap((x) => x.atoms.map((a) => [a, `^${x.kind}${x.atoms.length}`] as const)));
    const marked = written({ ...g, atoms: g.atoms.map((a, i) => (marks.has(i) ? { ...a, el: `${a.el}${marks.get(i)}` } : a)) });
    return { text: written(g).text, complete: false, cut: marked.cut ?? marked.text };
  }
  let complete = true;
  const all: Identity[][] = [];
  for (let or = 0; or < ownMath.powInt(2, ors.length); or++) {
    const mixed: Identity[] = [];
    for (let and = 0; and < ownMath.powInt(2, ands.length); and++) {
      const over = [...ors.flatMap((x, b) => (or & (1 << b) ? x.atoms : [])), ...ands.flatMap((x, b) => (and & (1 << b) ? x.atoms : []))];
      const w = written(turned(g, over));
      complete &&= w.complete;
      mixed.push(w);
    }
    all.push(mixed);
  }
  const said = (of: (w: Identity) => string): string => {
    const ways = new Set(all.map((mixed) => JSON.stringify([...new Set(mixed.map(of))].sort())));
    // (one way, one stereoisomer: the structure as it would be written with no group)
    if (ways.size === 1) {
      const only: string[] = JSON.parse([...ways][0]);
      if (only.length === 1) return only[0];
    }
    return `stereoisomers ${JSON.stringify([...ways].sort().map((w) => JSON.parse(w)))}`;
  };
  return complete ? { text: said((w) => w.text), complete } : { text: said((w) => w.text), complete, cut: said((w) => w.cut ?? w.text) };
}

/** How many stereoisomers `grouped` writes at most - two to the power of the groups: past it, the structure as drawn only. */
export const GROUP_WRITINGS = 256;

/** `g` with the centres at `atoms` turned over. */
function turned(g: LayoutInput, atoms: readonly number[]): LayoutInput {
  const over = new Set(atoms);
  return { ...g, atoms: g.atoms.map((a, i) => (over.has(i) && a.tetra ? { ...a, tetra: { ...a.tetra, volume: a.tetra.volume > 0 ? -1 : 1 } } : a)) };
}

/**
 * The structure written in its own order (`identity`): the same text for the
 * same structure, whatever order its atoms are in. It does not say whether
 * the search that wrote it was complete: a caller that judges duplicates by
 * it, and must say where a duplicate may have been missed, uses `identity`.
 */
export function identityText(input: IdentityInput): string {
  return identity(input).text;
}

/**
 * A structure's identity as a short key: its identity text hashed (FNV-1a,
 * twice over, 64 bits as hex). Two structures with the same key are the
 * same structure but by a collision far less likely than a typo; where it
 * matters, the texts are compared. Like `identityText`, it does not say
 * whether the search was complete; `identity` does.
 */
export function identityKey(input: IdentityInput): string {
  return hashed(identityText(input));
}

/**
 * A structure's constitution as a short key: its identity with no
 * configuration given and none filled in (`filledIn` is for what a
 * configuration drawn or not drawn means, and a constitution has none) -
 * the key Meno has always written for it, so that a value saved with the
 * key of the structure it was worked out on (lib/steps/restructure
 * `structureKey`) still finds it. Grouping and tables by constitution ask
 * this.
 */
export function constitutionKey(input: IdentityInput): string {
  if (notStated(input)) return notStatedText(input.unstated);
  const bare = {
    atoms: input.atoms.map(({ tetra: _tetra, ...a }) => a),
    bonds: input.bonds.map(({ stereo: _stereo, allyl: _allyl, ...b }) => b),
  };
  return hashed(canonicalWritten(compared(bare)).text);
}

/** The key it had before a ligand bound to a metal face-on was one form (`identityBefore`): a value saved with it is of the structure still (lib/steps/restructure). */
export function constitutionKeyBefore(input: IdentityInput): string {
  if (notStated(input)) return notStatedText(input.unstated);
  const { shaped: _shaped, ...bare } = { ...input, atoms: input.atoms.map(({ tetra: _tetra, ...a }) => a), bonds: input.bonds.map(({ stereo: _stereo, allyl: _allyl, ...b }) => b) };
  return hashed(canonicalWritten(compared(bare, true)).text);
}

/** A text hashed (FNV-1a, twice over, 64 bits as hex). */
export function hashed(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/**
 * Each atom's orbit (atoms an automorphism takes onto each other share
 * one, numbered the same whatever the order of the atoms), the
 * automorphisms found, and whether the search was complete (layout's
 * `symmetryOrbits`: where it was not, some orbits are split, never joined
 * wrongly) - of the structure's aromatic form, so that a benzene ring's
 * atoms are alike whichever Kekulé structure was drawn.
 */
export function symmetryOrbits(input: LayoutInput): ReturnType<typeof orbitsAsDrawn> {
  return orbitsAsDrawn(aromaticForm(input));
}

/**
 * Each atom's place in the order identity writes the structure in - two drawings of one structure (`identity`, one text) have it atom for
 * atom, configurations and all - and the automorphisms met on the way, atom to atom. Null where the search was not complete, or where
 * hydrogens drawn as atoms are folded in, so that the order is not of `input`'s own atoms.
 */
export function canonicalPlaces(input: IdentityInput): { text: string; places: number[]; automorphisms: number[][] } | null {
  if (notStated(input) || plainHydrogenAtoms(input).some(Boolean)) return null;
  const { groups: _groups, ...drawn } = input;
  const { text, ranks, automorphisms, complete } = canonicalSearched(compared(drawn));
  return complete ? { text, places: ranks, automorphisms } : null;
}

/** How many automorphisms `automorphismGroup` lists at most, unless told otherwise. */
export const GROUP_CAP = 10_000;

/**
 * The automorphism group the automorphisms found generate: every product of
 * them, the identity first, each a permutation of the atoms (atom to atom);
 * listed up to `cap` - `complete` false where there were more. Every
 * symmetric comparison of two geometries (an RMSD over the molecule's
 * symmetries) takes the least over these.
 */
export function automorphismGroup(generators: readonly (readonly number[])[], n: number, cap = GROUP_CAP): { members: number[][]; complete: boolean } {
  const identity = Array.from({ length: n }, (_, i) => i);
  const key = (p: readonly number[]) => p.join(",");
  const seen = new Set([key(identity)]);
  const members = [identity];
  for (let k = 0; k < members.length; k++) {
    for (const g of generators) {
      // (g after the member: atom a goes where the member takes it, then where g takes that)
      const product = members[k].map((x) => g[x]);
      const kp = key(product);
      if (seen.has(kp)) continue;
      if (members.length >= cap) return { members, complete: false };
      seen.add(kp);
      members.push(product);
    }
  }
  return { members, complete: true };
}
