import { isElementSymbol } from "../../../../lib/roles/molblock";
import { unitsSaid } from "../chem/repeatUnits";
import { labelRead, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { linkerOf } from "../../../../lib/chem/labelBetween";
import { orderSaid } from "../../../../lib/chem/perception/graph";
import { readStereo } from "../../../../lib/layout/drawn";
import { drawingOf } from "../chem/drawing";
import { keepsAny, keptBondMoved, keptCentreMoved, statedOf } from "../configuration/kept";
import { facesText, holdsMetal } from "../chem/facesDrawn";
import { identityInputOf, lentFormDrawn } from "../chem/identityOf";
import { ownPlace, unitsOf, type GivenPlace, type IdentityInput } from "../../../../lib/chem/identity";
import { keptRecent } from "../../../../lib/core/keptRecent";
import { drawnAnotherWay, drawnAnotherWayWhole } from "./drawnAlike";
import type { ArrowAtomMap, Model, Molecule3D } from "../store/types";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];

/** A drawing's atoms by id, and each atom's bonds: made once for each drawing, so that a structure is read in the time its own atoms take, not the page's (`pageIndex`). */
export type PageIndex = { byId: ReadonlyMap<number, Atom>; bondsOf: ReadonlyMap<number, readonly Bond[]> };
/** How many atoms and bonds the drawings whose indexes are kept have in all: a page of ten thousand atoms keeps its last four. */
export const INDEXED_MOST = 100_000;
const indexes = keptRecent<Model, PageIndex>(INDEXED_MOST, (model) => model.atoms.length + model.bonds.length);

/**
 * A drawing's index (`PageIndex`), made the first time it is asked for and kept while it is among the drawings asked about last
 * (lib/core/keptRecent): each step of the undo history holds the drawing as it was, and would hold its index with it.
 */
export function pageIndex(model: Model): PageIndex {
  const had = indexes.get(model);
  if (had) return had;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const bondsOf = new Map<number, Bond[]>();
  const add = (end: number, b: Bond) => {
    const at = bondsOf.get(end);
    if (at) at.push(b);
    else bondsOf.set(end, [b]);
  };
  for (const b of model.bonds) {
    add(b.a, b);
    if (b.b !== b.a) add(b.b, b);
  }
  return indexes.keep(model, { byId, bondsOf });
}

/** The atoms `signatureOf` reads of a structure whose atoms are `ids`: those, and the stars and the labels bound to them. */
export function signedAtoms(model: Model, ids: Iterable<number>): Set<number> {
  const { byId, bondsOf } = pageIndex(model);
  const of = new Set(ids);
  // (a haptic bond's star with the metal it is bound to: no atom of a
  // molecule in 3D, so not among its drawing's atoms, but of the structure
  // as its bond is - else every complex so bound read as drawn otherwise)
  for (const id of [...of])
    for (const b of bondsOf.get(id) ?? []) {
      if (!b.endpoints?.length) continue;
      const star = b.a === id ? b.b : b.a;
      if (byId.get(star)?.el === "*") of.add(star);
    }
  // (and a label bonded to it - Cp, cod - written out for the plugin: where it is bound through a pi system, its place in
  // the structure asked about is that system's star, no atom of the molecule in 3D, so no atom the molecule is tied to;
  // of the structure all the same, as the bond to it is - else every complex so labelled read as drawn otherwise)
  const label = (a: Atom) => !!a.abbrev || (a.el !== "*" && !isElementSymbol(a.el));
  const reach = [...of];
  while (reach.length) {
    const x = reach.pop()!;
    for (const b of bondsOf.get(x) ?? []) {
      const y = b.a === x ? b.b : b.a;
      const other = byId.get(y);
      if (!of.has(y) && other && label(other)) {
        of.add(y);
        reach.push(y);
      }
    }
  }
  return of;
}

/** What a signature that says all of `signatureOf` begins with. One written before Meno said more than `structureText` begins with an atom. */
const SAID_WHOLE = "2;";

/**
 * What a drawn structure is, as its molecules in 3D and its atom maps are made from it: its atoms, bonds and configurations
 * (`structureText`), and what else makes it another compound with those the same (`moreSaid`). A molecule in 3D whose drawing no longer
 * says the same is its drawing's no longer.
 *
 * That it says all this stands in every signature (`SAID_WHOLE`), also where there is nothing more to say: a workspace saved before
 * holds signatures that do not, and of a structure without a radical those two would else be one text, so that a radical drawn since
 * could not be told from one that was there and not said. Two are compared by `signedAs`, never as texts.
 */
export function signatureOf(model: Model, ids: Iterable<number>, untied = false): string {
  const of = [...ids];
  return `${SAID_WHOLE}${moreSaid(model, of).join(",")};${structureText(model, of, true, untied)}`;
}

/** The part of a signature `structureText` writes: all of one written before Meno said more. */
const structureIn = (signature: string) => (signature.startsWith(SAID_WHOLE) ? signature.slice(signature.indexOf(";", SAID_WHOLE.length) + 1) : signature);

/** Whether the structure of `ids` says what `signature` says of it: by as much as was said when it was written. */
export function signedAs(signature: string, model: Model, ids: Iterable<number>): boolean {
  const of = [...ids];
  // (one written before said nothing of a repeat unit, and what was made then was made of one unit)
  if (!signature.startsWith(SAID_WHOLE) && unitsSaid({ atoms: of.flatMap((id) => pageIndex(model).byId.get(id) ?? []) })) return false;
  // (or as versions to 0.1.39 wrote it, which said a hand of a small cage that sets nothing since its bridgeheads say each other's: norbornene's)
  return [false, true].some((untied) => (signature.startsWith(SAID_WHOLE) ? signatureOf(model, of, untied) : structureText(model, of, false, untied)) === signature);
}

/** Whether the structures of `ids` are still what `signature` says, each of its atoms drawn: as they were, or another way (./drawnAlike) - what an atom map stands by, which numbers each. */
export const signedStill = (signature: string, model: Model, ids: Iterable<number>): boolean => signedAs(signature, model, ids) || drawnAnotherWayWhole(signature, model, ids, { sign: signatureOf });

/** The one signature `signatures` are, those written before Meno said more by what they say: the one that says most. None where any two differ, or one is none. */
export function signedAlike(signatures: readonly (string | undefined)[]): string | undefined {
  const given = new Set(signatures);
  if (given.has(undefined) || new Set([...given].map((s) => structureIn(s!))).size !== 1) return undefined;
  const whole = [...given].filter((s) => s!.startsWith(SAID_WHOLE));
  return whole.length > 1 ? undefined : (whole[0] ?? signatures[0]);
}

/**
 * What a workspace saved before says of its drawings, said whole (`signatureOf`), as it is opened: each molecule in 3D and each atom map
 * whose drawing is still as it was signed is signed anew, so that a radical drawn from now on is a change. One whose drawing had
 * changed stays as it is. The same molecules and arrows where nothing is so.
 */
export function signedAnew<M extends Pick<Molecule3D, "drawnFrom" | "drawnAs">, A extends { atomMap?: ArrowAtomMap }>(
  model: Model,
  molecules: readonly M[],
  arrows: readonly A[],
): { molecules: M[]; arrows: A[] } {
  const anew = (was: string | undefined, from: readonly (number | null)[]) => {
    if (was == null || was.startsWith(SAID_WHOLE)) return null;
    const ids = from.filter((id): id is number => id != null);
    return signedAs(was, model, ids) ? signatureOf(model, ids) : null;
  };
  return {
    molecules: molecules.map((m) => {
      const drawnAs = m.drawnFrom && anew(m.drawnAs, m.drawnFrom);
      return drawnAs ? { ...m, drawnAs } : m;
    }),
    arrows: arrows.map((a) => {
      const drawnAs = a.atomMap && anew(a.atomMap.drawnAs, [...a.atomMap.reactant.drawnFrom, ...a.atomMap.product.drawnFrom]);
      return drawnAs ? { ...a, atomMap: { ...a.atomMap!, drawnAs } } : a;
    }),
  };
}

/**
 * What makes a structure another compound, or a compound said otherwise, with its atoms, bonds and configurations (`structureText`) the
 * same, by its atoms' ids: each atom's unpaired electrons, and the valence it is given; each lent bond from the atom that lends its pair
 * to the one that takes it, drawn as an arrow or as a coordination line (chem/identityOf `lentFormDrawn`); which centres are
 * drawn as an AND or an OR group together, not by the group's number; and on which face of a ring of unlike groups its metal is
 * (chem/facesDrawn `facesText`), which is all that a planar hand turned over changes.
 */
function moreSaid(model: Model, ids: readonly number[]): string[] {
  const known = moreKept.get(model) ?? new Map<string, string[]>();
  moreKept.set(model, known);
  const asked = ids.join(",");
  const had = known.get(asked);
  if (had) return had;
  const { byId, bondsOf } = pageIndex(model);
  const of = signedAtoms(model, ids);
  const atoms = [...of].flatMap((id) => byId.get(id) ?? []);
  const said: string[] = [];
  const groups = new Map<string, number[]>();
  // (its repeat units, each with its atoms and its count: another count is another compound - chem/repeatUnits)
  const units = unitsSaid({ atoms }, true);
  if (units) said.push(units.replace(/;/g, "+"));
  for (const a of atoms) {
    if (a.radical) said.push(`r${a.id}:${a.radical}`);
    if (a.valence != null) said.push(`v${a.id}:${a.valence}`);
    const g = a.stereoGroup;
    if (g && g.kind !== "abs") groups.set(`${g.kind}${g.n ?? 1}`, [...(groups.get(`${g.kind}${g.n ?? 1}`) ?? []), a.id]);
  }
  for (const [name, on] of groups) said.push(`${name.startsWith("and") ? "and" : "or"}:${on.sort((p, q) => p - q).join(" ")}`);
  const metal = holdsMetal(atoms);
  const lent = atoms.some((a) => (bondsOf.get(a.id) ?? []).some((b) => (b.dative || b.coordination) && of.has(b.a) && of.has(b.b)));
  if (metal || lent) {
    const part = { atoms, bonds: [...new Set(atoms.flatMap((a) => bondsOf.get(a.id) ?? []))].filter((b) => of.has(b.a) && of.has(b.b)) } as Model;
    if (lent) {
      const form = lentFormDrawn(part);
      const was = new Map(part.bonds.map((b) => [b.id, b]));
      for (const b of form.bonds) if (b.dative || b.coordination) said.push(`l${b.a}-${b.b}`);
      // (one between two main-group atoms, whose one form is charges: by those, on the two atoms it joins)
      const lends = new Set(form.bonds.filter((b) => !b.dative && !b.coordination && (was.get(b.id)!.dative || was.get(b.id)!.coordination)).flatMap((b) => [b.a, b.b]));
      for (const a of form.atoms) if (lends.has(a.id)) said.push(`l${a.id}:${a.charge ?? 0}`);
    }
    if (metal) said.push(...facesText(part));
  }
  known.set(asked, said.sort());
  return said;
}
const moreKept = new WeakMap<Model, Map<string, string[]>>();

/**
 * What a drawn structure is by its atoms, bonds and configurations: its
 * atoms (by id: element, charge, mass), its bonds (order, a quadruple one told from a triple, and what a
 * haptic bond binds; a wedge only on one that leaves it), and each configuration
 * its drawing states as identity reads it (`configurationsOf`: R or S,
 * E or Z, an axis's sense, by its atoms' ids) - so that a configuration
 * changed by moving atoms, not wedges, is a change - and not otherwise
 * where anything is drawn, nor a hydrogen bond, which is no bond of a structure (one drawn
 * or taken away changes no molecule made from it). Read through
 * the drawing's index (`pageIndex`): the structure's own atoms and bonds
 * alone, however many others the page holds. A step's key begins with it
 * (workflow/entries `drawnKey`), so its text stays what it is: what else
 * a signature says goes in `moreSaid`. A label that is a piece of a chain is
 * written as it runs from its one neighbour to the other (`linkerSaid`), but
 * as it stands (`linkersRead` false) in a signature written before Meno read one.
 * `untied`: as versions to 0.1.39 wrote it (lib/chem/identity `unitsOf`), asked only to compare with one of theirs.
 */
export function structureText(model: Model, ids: Iterable<number>, linkersRead = true, untied = false): string {
  const { byId, bondsOf } = pageIndex(model);
  const of = signedAtoms(model, ids);
  const atoms = [...of]
    .flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
    .map((a) => `${a.id}:${atomSaid((linkersRead && linkerSaid(model, a)) || a)}`)
    .sort();
  // (a plain hydrogen drawn on one of its atoms and on nothing else - as Clean-up draws one on a centre to wedge it: the
  //  structure's, as identity folds it in, so drawn or not it is the same structure and its wedge is read with the centre)
  const plainH = new Set<number>();
  for (const id of of)
    for (const b of bondsOf.get(id) ?? []) {
      const h = b.a === id ? b.b : b.a;
      const atom = byId.get(h);
      if (of.has(h) || b.order !== 1 || b.hydrogen || atom?.el !== "H" || atom.charge || atom.isotope || (bondsOf.get(h) ?? []).length !== 1) continue;
      plainH.add(h);
    }
  const read = configurationsOf(model, new Set([...of, ...plainH]), untied);
  const touching = new Set<Bond>();
  for (const id of of)
    for (const b of bondsOf.get(id) ?? []) {
      if (b.hydrogen) continue;
      // (to such a hydrogen, on a structure that states a configuration: nothing of its own, but a wedge on it that is not read)
      if ((plainH.has(b.a) || plainH.has(b.b)) && read.said.length && (!b.stereo || b.stereo === "none" || read.wedges.has(b.id))) continue;
      touching.add(b);
    }
  const bonds = [...touching]
    .map((b) => {
      const ends = of.has(b.a) && of.has(b.b) ? `${b.a}-${b.b}` : of.has(b.a) ? `${b.a}-out` : `${b.b}-out`;
      // (and what a haptic bond binds)
      const binds = b.endpoints?.length ? `:${[...b.endpoints].sort((p, q) => p - q).join(" ")}` : "";
      // (a wedge whose configuration is read says nothing the configurations do not (`configurationsOf`): one moved to
      //  another bond that states the same, as Clean-up moves one, is no change; one not read - at no centre, or leaving
      //  the structure - is kept as drawn)
      // (":none" where no mark is kept: a part of the key's text that every bond carries)
      const wedge = !b.stereo || b.stereo === "none" || read.wedges.has(b.id) ? "none" : b.stereo;
      return `${ends}:${orderSaid(b)}:${wedge}${binds}`;
    })
    .sort();
  // (and its repeat units, each with its atoms and its count: another count is another compound - chem/repeatUnits)
  const units = unitsSaid({ atoms: [...of].flatMap((id) => byId.get(id) ?? []) }, true);
  return [...atoms, "|", ...bonds, ...(read.said.length ? ["|", ...read.said] : []), ...(units ? ["|", units] : [])].join(",");
}

/**
 * An atom whose label is a piece of a chain between two atoms and not the same from both its ends (lib/chem/labelBetween), with its label as it
 * runs from the neighbour of the lower id: C(O)O turned round is written OC(O) (chem/labelOutward `linkersKept`), and is the ester it was. Null
 * for any other.
 */
function linkerSaid(model: Model, a: Atom): Atom | null {
  const l = linkerOf(a.el);
  if (!l || l.same) return null;
  const ways = standingBeside(model)(a.id);
  const s = ways.length === 2 ? (a.abbrev ?? labelRead(a, ways)) : null;
  if (s?.attach.length !== 2) return null;
  // (a group held has its atoms as the label had them when it was put under it, which may be written from its other end since)
  const as = [a.el, l.back].find((text) => {
    const w = linkerOf(text)!.s;
    return w.atoms.length === s.atoms.length && w.atoms.every((x, i) => x.el === s.atoms[i].el) && w.bonds.every((b, i) => b.a1 === s.bonds[i]?.a1 && b.a2 === s.bonds[i]?.a2 && b.order === s.bonds[i]?.order);
  });
  if (!as) return null;
  const from = s.attach[ways[0].id < ways[1].id ? 0 : 1];
  const el = from === linkerOf(as)!.s.attach[0] ? as : linkerOf(as)!.back;
  return el === a.el ? a : { ...a, el };
}

/** What a signature (`signatureOf`) says of its drawing's atoms, by id: what each is, as `atomSaid` writes it, and the bonds between two of them. Null where it is none. */
export function signatureRead(signed: string): { atoms: Map<number, string>; bonds: { a: number; b: number; said: string; binds: number[] }[] } | null {
  const signature = structureIn(signed);
  const at = signature.indexOf(",|");
  if (at < 0) return null;
  // (a label may hold a comma: an atom ends where the next one's id begins)
  const atoms = new Map([...signature.slice(0, at).matchAll(/(-?\d+):(.*?:-?\d+:\d*)(?=,-?\d+:|$)/gs)].map((m) => [Number(m[1]), m[2]]));
  const bonds = [...(signature.slice(at + 2).split(",|")[0]).matchAll(/,(-?\d+)-(-?\d+):([^:,]+):[^:,]*(?::([^,]*))?/g)].map((m) => ({ a: Number(m[1]), b: Number(m[2]), said: m[3], binds: m[4] ? m[4].split(" ").map(Number) : [] }));
  return atoms.size ? { atoms, bonds } : null;
}

/**
 * The atoms of a molecule in 3D, two by two, that the drawing it was made from states an axis between (`configurationsOf`: a biaryl's, an
 * allene's), as its signature (`drawnAs`) has it and by its own numbers (`drawnFrom`): what its places alone do not state. An axis at an atom
 * the drawing does not hold, one under a label, is not among them.
 */
export function axesStated({ drawnFrom, drawnAs }: Pick<Molecule3D, "drawnFrom" | "drawnAs">): [number, number][] {
  if (!drawnFrom || !drawnAs) return [];
  // (its atoms, its bonds, then its configurations, where it states any: `structureText`)
  const said = structureIn(drawnAs).split(",|,")[2] ?? "";
  return [...said.matchAll(/(?:^|,)a(-?\d+)-(-?\d+):-?1(?=,|$)/g)].flatMap((m) => {
    const [a, b] = [drawnFrom.indexOf(Number(m[1])), drawnFrom.indexOf(Number(m[2]))];
    return a < 0 || b < 0 ? [] : [[a, b] as [number, number]];
  });
}

/** An atom as a signature says it: its element or label, its charge, its mass. */
export function atomSaid(a: Pick<Atom, "el" | "charge" | "isotope">): string {
  return `${a.el}:${a.charge ?? 0}:${a.isotope ?? ""}`;
}

/**
 * Each configuration a structure's drawing states, as identity reads it (configuration/kept `statedOf`): a centre's sense,
 * a double bond's or an odd cumulene's cis or trans, an axis's sense - each written against its atoms' lowest ids, so that
 * one configuration is one text however it is drawn (a wedge on another bond, the drawing turned) and another is another
 * ((Z)- and (E)-but-2-ene, a methyl moved; butan-2-ol's methyl and ethyl exchanged in place).
 */
function configurationsOf(model: Model, of: ReadonlySet<number>, untied = false): ConfigurationsRead {
  const asked = [...of].sort((p, q) => p - q).join(",");
  const known = configurations.get(model) ?? new Map<string, ConfigurationsRead>();
  configurations.set(model, known);
  if (!known.has(asked)) known.set(asked, configurationsRead(model, of));
  const now = known.get(asked)!;
  // (the two differ only by a centre said then and left out now)
  if (!untied || !now.left) return now;
  if (!known.has(`untied ${asked}`)) known.set(`untied ${asked}`, configurationsRead(model, of, true));
  return known.get(`untied ${asked}`)!;
}

/** What a structure's drawing states: each configuration in words, the wedges read for them, and whether one given at a centre was left out, as it sets nothing. */
type ConfigurationsRead = { said: string[]; wedges: Set<number>; left: boolean };

/** Each drawing's configurations read (`configurationsOf`), by the atoms asked of. */
const configurations = new WeakMap<Model, Map<string, ConfigurationsRead>>();

/**
 * Which configurations given in a structure's identity input set something (lib/chem/identity `unitsOf`), each answer kept by
 * the content of the molecule it is in (`ownPlace`) - the structure, not where it lies - as chem/identityOff keeps identities: so
 * molecules alike are asked once. Every edit of the page is a drawing of its own, so `configurationsOf` reads again each structure a
 * set holds or a molecule in 3D was made from, at each step of a drag or a turn; the answers, a writing of the whole molecule for each
 * configuration, are most of what that reading costs (paclitaxel turned in a set: some 60 ms a step against 8 without them, measured),
 * and a structure moved or turned whole asks the same of them.
 */
function unitsKnown(input: IdentityInput, untied: boolean): (place: GivenPlace) => boolean {
  const of = ownPlace(input);
  const read = new Map<IdentityInput, { answers: Map<string, boolean>; sets: ReturnType<typeof unitsOf> | null }>();
  const readOf = (own: IdentityInput) => {
    const key = `${untied ? "untied " : ""}${JSON.stringify(own)}`;
    let answers = unitsAnswered.get(key);
    if (!answers) {
      if (unitsAnswered.size >= UNITS_KEPT) unitsAnswered.clear();
      answers = new Map();
      unitsAnswered.set(key, answers);
    }
    const one = { answers, sets: null };
    read.set(own, one);
    return one;
  };
  return (whole) => {
    const found = of(whole);
    if (!found || "ends" in found.place) return false;
    const { own, place } = found;
    const kept = read.get(own) ?? readOf(own);
    const at = `${place.kind} ${place.at}`;
    let known = kept.answers.get(at);
    if (known == null) {
      kept.sets ??= unitsOf(own, untied);
      known = kept.sets(place);
      kept.answers.set(at, known);
    }
    return known;
  };
}

/** The answers `unitsKnown` keeps, by the content of a molecule's identity input, then by the place asked of. */
const unitsAnswered = new Map<string, Map<string, boolean>>();
/** How many molecules' answers are kept; past them, all are let go and asked again as needed. */
const UNITS_KEPT = 512;

function configurationsRead(model: Model, of: ReadonlySet<number>, untied = false): ConfigurationsRead {
  const atoms = model.atoms.filter((a) => of.has(a.id));
  const bonds = model.bonds.filter((b) => of.has(b.a) && of.has(b.b) && !b.hydrogen);
  const part = { atoms, bonds } as Model;
  // (nothing to state: no wedge, no double bond, nothing drawn in perspective - a cage Clean-up draws so states its centres by depth)
  if (!bonds.some((b) => b.order === 2 || (b.stereo && b.stereo !== "none")) && !atoms.some((a) => a.z != null || a.stereoCentre) && !keepsAny(part)) return { said: [], wedges: new Set(), left: false };
  const drawing = drawingOf(part);
  // (what the marks say, and what the drawing states as identity takes it - kept, where it keeps any: configuration/kept `statedOf`)
  const marks = readStereo(drawing.atoms, drawing.bonds);
  const read = statedOf(part, drawing, marks);
  // (a plain hydrogen - an end, of no charge or mass - as identity takes it: one of its centre's H, drawn or not)
  const plain = atoms.map((a, i) => a.el === "H" && !a.charge && !a.isotope && drawing.bonds.filter((b) => b.a === i || b.b === i).length === 1);
  const id = (i: number) => (i < 0 || plain[i] ? Infinity : atoms[i].id);
  const near: number[][] = atoms.map(() => []);
  for (const b of drawing.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  const order = new Map(drawing.bonds.map((b) => [b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`, b.order]));
  // (a reference at an end turned to the end's lowest other neighbour: the sense turned with it where it moves)
  const turned = (end: number, ref: number, not: number) => {
    const others = near[end].filter((n) => n !== not).map(id);
    return id(ref) === Math.min(...others) ? 1 : -1;
  };
  // (the atom across an axis's or a run's end: its partner where bonded, else the one it is doubly bonded to)
  const across = (u: number, v: number) => (near[u].includes(v) ? v : (near[u].find((n) => order.get(n < u ? `${n},${u}` : `${u},${n}`) === 2) ?? -1));
  // (a configuration that sets nothing - a wedge at an isopropyl's CH - states nothing: turned over, identity writes the same
  //  structure (lib/chem/identity `unitsOf`); its input holds the same configurations as `read`, by the same places)
  const { input, bondAt } = identityInputOf(part);
  const sets = unitsKnown(input, untied);
  const out: string[] = [];
  let left = false;
  for (const [c, t] of read.tetra) {
    if (!sets({ kind: "centre", at: c })) {
      left = true;
      continue;
    }
    const ns = t.neighbours.map(id);
    // (the sense against the neighbours in id order: turned once for each swap that sorts them)
    let sign: number = t.volume;
    const sorted = [...ns];
    for (let i = 0; i < sorted.length; i++)
      for (let j = 0; j < sorted.length - 1 - i; j++)
        if (sorted[j] > sorted[j + 1]) {
          [sorted[j], sorted[j + 1]] = [sorted[j + 1], sorted[j]];
          sign = -sign;
        }
    out.push(`c${id(c)}:${sign}`);
  }
  for (const [k, ct] of read.cisTrans) {
    if (bondAt[k] < 0 || !sets({ kind: "bond", at: bondAt[k] })) continue;
    const b = drawing.bonds[k];
    const sense = (ct.cis ? 1 : -1) * turned(b.a, ct.refs[0], b.b) * turned(b.b, ct.refs[1], b.a);
    out.push(`d${Math.min(id(b.a), id(b.b))}-${Math.max(id(b.a), id(b.b))}:${sense}`);
  }
  for (const x of [...read.axes.map((a, at) => ({ ...a, at, kind: "a", set: a.sense })), ...read.cumulated.map((a, at) => ({ ...a, at, kind: "u", set: a.cis ? 1 : -1 }))]) {
    if (!sets({ kind: x.kind === "a" ? "axis" : "cumulated", at: x.at })) continue;
    const [u, v] = x.atoms;
    const sense = x.set * turned(u, x.refs[0], across(u, v)) * turned(v, x.refs[1], across(v, u));
    out.push(`${x.kind}${Math.min(id(u), id(v))}-${Math.max(id(u), id(v))}:${sense}`);
  }
  // (the wedges whose configuration was read: each at a centre read, narrow there)
  const wedges = new Set<number>();
  drawing.bonds.forEach((b, k) => {
    if (b.wedge && marks.tetra.has(b.wedge.narrow)) wedges.add(bonds[k].id);
  });
  return { said: out.sort(), wedges, left };
}

/**
 * How a molecule in 3D stands to the drawing it was made from: the same
 * structure still ("live"), another since ("changed"), gone, or
 * made from none. Drawn another way - the other Kekule form, an allene
 * turned over, a group written by its label or drawn out of it - it is the
 * same (./drawnAlike): an atom now in a label is one the drawing does not hold.
 */
export function linkOf(m: Pick<Molecule3D, "drawnFrom" | "drawnAs">, model: Model): "live" | "changed" | "gone" | null {
  if (!m.drawnFrom) return null;
  const ids = m.drawnFrom.filter((id): id is number => id != null);
  const { byId } = pageIndex(model);
  if (!ids.some((id) => byId.has(id))) return "gone";
  return m.drawnAs == null || signedAs(m.drawnAs, model, ids) || drawnAnotherWay(m.drawnAs, model, ids, { sign: signatureOf, renumbered }) ? "live" : "changed";
}

/**
 * `part` with each atom under the id `to` gives it, in all that names an atom: a bond's ends, a wedge's narrow end, what a haptic bond
 * binds, and the configuration kept at a centre or a bond, which names its neighbours - left as they were, a structure that states one
 * would read as another. Every atom of `part` is in `to`.
 */
export function renumbered(part: Model, to: ReadonlyMap<number, number>): Model {
  const id = (n: number) => to.get(n) ?? n;
  return {
    atoms: part.atoms.map(({ config, ...a }) => {
      const kept = config && keptCentreMoved(config, to);
      return { ...a, id: id(a.id), ...(kept ? { config: kept } : {}) };
    }),
    bonds: part.bonds.map(({ config, ...b }) => {
      const kept = config && keptBondMoved(config, to);
      return { ...b, a: id(b.a), b: id(b.b), ...(b.narrow != null ? { narrow: id(b.narrow) } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map(id) } : {}), ...(kept ? { config: kept } : {}) };
    }),
  };
}

/**
 * A molecule in 3D pasted with its drawing - all of it, or some - tied to
 * the pasted drawing's atoms, which `idOf` renames: still its drawing's if it
 * was in what was copied (`part`), or changed if only some of that came;
 * tied to nothing where none of its drawing came with it. What its drawing
 * says is read from the drawing as it lies `pasted`, with all a bond names
 * renamed: a metal's bond to a ring names the ring's atoms, and an atom left
 * out as it was put down is in none of it.
 */
export function relinked<M extends Pick<Molecule3D, "drawnFrom" | "drawnAs">>(
  m: M,
  part: Model,
  pasted: Model,
  idOf: (id: number) => number | undefined,
): M {
  if (!m.drawnFrom) return m;
  const drawnFrom = m.drawnFrom.map((id) => (id == null ? null : (idOf(id) ?? null)));
  if (!drawnFrom.some((id) => id != null)) {
    const { drawnFrom: _from, drawnAs: _as, ...rest } = m;
    return rest as M;
  }
  if (linkOf(m, part) !== "live") return { ...m, drawnFrom };
  return { ...m, drawnFrom, drawnAs: signatureOf(pasted, drawnFrom.filter((id): id is number => id != null)) };
}

/**
 * An arrow's atom map pasted with the reaction it is of, tied to the pasted drawing's atoms, which `idOf` renames, in `model`, the
 * page with them put down: of the drawing as it is where it was so in what was copied (`part`), of the drawing before a change where
 * it was not. None where not every drawn atom it holds came with it: it is the map of that whole reaction, and on the atoms it was
 * copied from it would number, and clear, what is another arrow's.
 */
export function mapRelinked(map: ArrowAtomMap, part: Model, model: Model, idOf: (id: number) => number | undefined): ArrowAtomMap | undefined {
  const ids = [...map.reactant.drawnFrom, ...map.product.drawnFrom].filter((id): id is number => id != null);
  if (ids.some((id) => idOf(id) == null)) return undefined;
  const tied = (side: ArrowAtomMap["reactant"]) => ({ ...side, drawnFrom: side.drawnFrom.map((id) => (id == null ? null : idOf(id)!)) });
  // (the structures it left out, or took in with a doubt: as they came with it - one not copied is none of the copy's)
  const { left, doubted, ...of } = map;
  const here = (atoms: number[] | undefined) => (atoms ?? []).flatMap((id) => idOf(id) ?? []);
  const [leftHere, doubtedHere] = [here(left), here(doubted)];
  return {
    ...of,
    ...(leftHere.length ? { left: leftHere } : {}),
    ...(doubtedHere.length ? { doubted: doubtedHere } : {}),
    ...(signedStill(map.drawnAs, part, ids) ? { drawnAs: signatureOf(model, ids.map((id) => idOf(id)!)) } : {}),
    reactant: tied(map.reactant),
    product: tied(map.product),
  };
}
