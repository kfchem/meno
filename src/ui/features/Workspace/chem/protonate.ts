/**
 * A molecule in 3D without its hydrogens given them as the chemist chooses
 * how it is protonated (docs/WORKSPACE.md, *How it is protonated*): its
 * sites and their forms (lib/chem/protonation), shown on a card
 * (ProtonationCard); the bonds and charges the forms chosen draw, and the
 * hydrogens they leave room for put where the atoms' geometry has them
 * (lib/chem/hydrogensByShape) - or, for a PDB entry's ligand whose orders
 * the CCD gave, kept as the CCD defines it, the CCD's own hydrogens put on
 * its atoms (lib/chem/ccdHydrogens). Either way as one undo step, and only
 * where every atom then has the hydrogens its form gives it: else nothing
 * is changed, and why is said. Nothing is asked of a plugin.
 */
import { perPage } from "../../../page";
import { withAdded } from "../../../../lib/chem/biopolymer";
import { standardName } from "../../../../lib/chem/chainResidues";
import { chargeText, COORDINATION_BOND, mostBonds } from "../../../../lib/chem/molecule";
import { componentsNamed } from "../../../../lib/net/components";
import { hydrogensFromComponent, type GivenHydrogen, type ResidueAtom } from "../../../../lib/chem/ccdHydrogens";
import { chargesFor, countsInValence, hydrogensRooms, protonated, protonationSites, startingForms, type Chosen, type OrdersBy, type ProtonAtom, type ProtonBond, type Site, valenceSums } from "../../../../lib/chem/protonation";
import { ELEMENTS } from "../../../../lib/chem/elements";
import { AROMATIC_BOND, kekulized } from "../../../../lib/chem/kekulize";
import { knownOf } from "../../../../lib/io/writers";
import type { EditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { canAddHydrogens, partOf, withHydrogens } from "../utils/completeness";
import { heldAt } from "../utils/molecule3d";
import { atomCalled, boundAmong, bondedOut, HYDROGEN_BOND, roundOf } from "./bondedOut";
import { hydrogensPlaced } from "./hydrogensOff";
import { hydrogensByShape } from "../../../../lib/chem/hydrogensByShape";
import { metal } from "../../../../lib/chem/perception/elements";

/** An atom outside every site that the chemist may charge: its place in the part, its name, the charges it can take, and its own now. */
export type OtherAtom = { atom: number; label: string; charges: number[]; now: number };

/**
 * How a part of a molecule (`atoms`: all of it; a PDB entry's ligand) can
 * be protonated, as its card shows it: the part (`part`, its atoms in the
 * order of `atoms` and after them those round it, `round` - a glycan's
 * asparagine's, ./bondedOut `roundOf`: none of them changed - with the
 * bonds among all of these; aromatic ones, a file's bond type 4, drawn as
 * single and double, `aromatic`; as the molecule has them, `given`), or why
 * it cannot be (`why`), what its atoms are bonded to outside it, by name
 * (`out`), its sites, its atoms' names in an entry and what each is called
 * in words, where its orders came from and the
 * forms the card starts at, the other atoms that can be charged, and
 * whether the CCD's own hydrogens can be given it (a PDB entry's ligand
 * whose orders the CCD gave).
 */
export type Protonation = {
  id: number;
  atoms: number[];
  round: number[];
  part: { atoms: ProtonAtom[]; bonds: ProtonBond[] };
  given: ProtonBond[];
  out: { atom: number; to: string }[];
  aromatic: boolean;
  why?: string;
  sites: Site[];
  names: (string | undefined)[];
  labels: string[];
  by: OrdersBy;
  start: (number | null)[];
  others: OtherAtom[];
  dictionary: boolean;
};

/** Where a part's bond orders came from: a PDB entry's ligand's by its residues, else the molecule's own. */
export function ordersByOf(m: Molecule3D, atoms: readonly number[]): OrdersBy {
  const bp = m.biopolymer;
  return (bp && m.ligandOrders?.[bp.residueOf[atoms[0]]]) || m.bondOrders;
}

/** Between the lengths of an amide's C=O (1.23 angstroms) and of an alcohol's C-O (1.43): a shorter one is double. */
const CARBONYL = 1.33;

/**
 * The bonds round a part as its atoms' valences are counted over them: a
 * chain's carbonyl whose order nobody has given (`chainOrders`) by its
 * length, so that a nitrogen bonded to its carbon is an amide's; an
 * aromatic one single - none of them is drawn anew.
 */
function bondsRound(m: Molecule3D, all: readonly number[], own: number, bonds: readonly ProtonBond[]): ProtonBond[] {
  const multiple = new Set(bonds.flatMap((b) => (b.order > 1 && b.order <= AROMATIC_BOND ? [b.a1, b.a2] : [])));
  const degree = (k: number) => m.bonds.filter((b) => (b.a1 === all[k] || b.a2 === all[k]) && b.order !== HYDROGEN_BOND).length;
  return bonds.map((b) => {
    if (b.a1 < own && b.a2 < own) return b;
    if (b.order === AROMATIC_BOND) return { ...b, order: 1 };
    const [c, o] = m.atoms[all[b.a1]].el === "C" ? [b.a1, b.a2] : [b.a2, b.a1];
    if (b.order !== 1 || c < own || o < own || m.atoms[all[c]].el !== "C" || m.atoms[all[o]].el !== "O" || multiple.has(c) || degree(o) !== 1 || degree(c) !== 3) return b;
    const [p, q] = [m.atoms[all[c]], m.atoms[all[o]]];
    return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < CARBONYL ? { ...b, order: 2 } : b;
  });
}

/**
 * How many bonds and hydrogens an atom of a part (`k`, of `all`) has in all, where its element and its charge do not say it: as its SMILES
 * gave it (`by`); else two, of a carbon that lends a metal a pair of its own, as a drawing counts it (lib/chem/perception/hydrogens
 * `valenceOrder`): a carbene's, carbon monoxide's, a phenyl's. Not of one whose pair is a bond's: whose double bond the metal has the other
 * atom of too, a C=C's, or that has three bonds and beside it another atom the metal has, a benzene ring's. A file's own valences are not
 * asked: some write for every atom that it has no hydrogens but those the file has.
 */
function valenceOf(m: Molecule3D, all: readonly number[], bonds: readonly ProtonBond[], k: number, by: OrdersBy): number | undefined {
  const a = m.atoms[all[k]];
  if (by === "assigned") return a.valence;
  if (a.el !== "C" || a.charge || a.radical) return undefined;
  // (a metal's bond is one lent to it, whichever of the two the file writes first)
  const lentTo = (i: number) => bonds.flatMap((b) => (b.order !== COORDINATION_BOND ? [] : b.a1 === i ? [b.a2] : b.a2 === i && !countsInValence(m.atoms[all[b.a1]].el) ? [b.a1] : []));
  const metals = lentTo(k);
  if (!metals.length) return undefined;
  const others = bonds.flatMap((b) => (b.order !== COORDINATION_BOND && b.order !== HYDROGEN_BOND && (b.a1 === k || b.a2 === k) ? [{ to: b.a1 === k ? b.a2 : b.a1, order: b.order }] : []));
  const sum = others.reduce((n, b) => n + b.order, 0);
  return others.some((b) => (sum > 2 || b.order > 1) && lentTo(b.to).some((j) => metals.includes(j))) ? undefined : 2;
}

/**
 * Bonds with the aromatic ones among them given a single or a double bond each (lib/chem/kekulize), the others as they are: a pair lent
 * stays one. The atom that lends it to one that is no metal has no hydrogen in its place, a pyridine's N on a borane no third bond of its
 * ring's; one that lends it to a metal is known by that metal there.
 */
function singleAndDouble(atoms: readonly ProtonAtom[], bonds: readonly ProtonBond[]): ProtonBond[] {
  const lent = (b: ProtonBond) => b.order === COORDINATION_BOND && [b.a1, b.a2].every((i) => countsInValence(atoms[i].el));
  const lends = new Set(bonds.flatMap((b) => (lent(b) ? [b.a1] : [])));
  const kept = bonds.flatMap((b, k) => (lent(b) ? [] : [k]));
  const { orders } = kekulized(atoms.map((a, i) => (lends.has(i) ? { ...a, hs: 0 } : a)), kept.map((k) => bonds[k]));
  const of = new Map(kept.map((k, n) => [k, orders[n]]));
  return bonds.map((b, k) => (b.order === AROMATIC_BOND ? { ...b, order: of.get(k)! } : b));
}

/** How the part of a molecule `atom` is in - all of it, or a PDB entry's ligand - can be protonated; none where it cannot be given hydrogens (utils/completeness `canAddHydrogens`). */
export function protonationOf(m: Molecule3D, atom: number | null): Protonation | null {
  const atoms = partOf(m, atom);
  if (!atoms || !canAddHydrogens(m, atoms)) return null;
  // (every bond of its atoms counted, those out of it too: each takes the place of a hydrogen)
  const round = roundOf(m, atoms);
  const all = [...atoms, ...round];
  const own = atoms.map((_, k) => k);
  const given = boundAmong(m, all);
  const by = ordersByOf(m, atoms);
  const partAtoms = all.map((i, k) => {
    const valenceSet = valenceOf(m, all, given, k, by);
    return { el: m.atoms[i].el, ...(m.atoms[i].charge ? { charge: m.atoms[i].charge } : {}), ...(m.atoms[i].radical ? { radical: m.atoms[i].radical } : {}), ...(valenceSet != null ? { valenceSet } : {}) };
  });
  const counted = bondsRound(m, all, atoms.length, given);
  // (aromatic bonds as single and double - its nitrogens' hydrogens as few as Hückel's rule leaves, which of them the file does not say: lib/chem/kekulize)
  const aromatic = counted.some((b) => b.order === AROMATIC_BOND);
  const part = { atoms: partAtoms, bonds: aromatic ? singleAndDouble(partAtoms, counted) : counted };
  const unkekulized = aromatic
    ? [...new Set(counted.flatMap((b) => (b.order === AROMATIC_BOND ? [b.a1, b.a2] : [])))].filter((k) => partAtoms[k].el === "C" && !part.bonds.some((b) => (b.a1 === k || b.a2 === k) && b.order === 2))
    : [];
  // (an entry's atoms by their names in it; any other's by its number in the molecule, "atom 3": never with its element's symbol, as the third of its element)
  const names = atoms.map((i) => m.biopolymer?.names[i] || undefined);
  const labels = names.map((name, k) => name ?? `atom ${atoms[k] + 1}`);
  const sites = protonationSites(part.atoms, part.bonds, (k) => labels[k], own);
  const inSite = new Set(sites.flatMap((s) => s.atoms));
  const sum = valenceSums(part.atoms, part.bonds);
  const others = own.flatMap((k) => {
    const a = part.atoms[k];
    // (its own charge among them, whatever its bonds: what it has now is always one to keep)
    const now = a.charge ?? 0;
    const can = inSite.has(k) ? [] : chargesFor(a, Math.round(sum[k]));
    const charges = can.length && !can.includes(now) ? [...can, now].sort((p, q) => p - q) : can;
    return charges.length > 1 ? [{ atom: k, label: names[k] ? `Atom ${names[k]}` : sentence(`${elementNamed(a.el)}, ${labels[k]}`), charges, now }] : [];
  });
  return {
    id: m.id,
    atoms,
    round,
    part,
    given,
    out: bondedOut(m, atoms).map((b) => ({ atom: atoms.indexOf(b.atom), to: atomCalled(m, b.to) })),
    aromatic,
    ...(unkekulized.length ? { why: `${sentence(unkekulized.map((k) => labels[k]).join(", "))} cannot be drawn with single and double bonds as ${unkekulized.length === 1 ? "its aromatic bonds are" : "their aromatic bonds are"}: nothing can be added.` } : {}),
    sites,
    names,
    labels,
    by,
    start: startingForms(by, sites, aromatic),
    others,
    dictionary: !!m.biopolymer && by === "dictionary",
  };
}

/** An element by its name, "nitrogen": its symbol, where it has none. */
const elementNamed = (el: string): string => ELEMENTS.find((e) => e.symbol === el)?.name ?? el;
/** `text` as a sentence begins. */
const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * A site as its row names it: what it is - "Carboxyl", "Thiazole nitrogen", and which of how many where several are one kind,
 * "Carboxyl (2 of 3)"; its atoms are lit on the molecule as the row is pointed at. Of an entry's, whose atoms have names, theirs too:
 * "Imidazole ND1, NE2".
 */
export function siteName(p: Protonation, s: Site): string {
  const names = s.changing.map((k) => p.names[k]);
  if (names.every((n) => n)) return `${s.title} ${names.join(", ")}`;
  const alike = p.sites.filter((x) => x.title === s.title);
  return alike.length > 1 ? `${s.title} (${alike.indexOf(s) + 1} of ${alike.length})` : s.title;
}

/** The atoms a form's choice names, by where its hydrogens are (`formName`), in the part's numbers: all of the site's, where it has none. */
export function atomsNamed(s: Site, form: number): number[] {
  const holding = s.forms[form]?.at.flatMap((a) => (a.h ? [a.atom] : [])) ?? [];
  return holding.length ? holding : s.atoms;
}

/** A form as its choice says it: what it is, its charge, where its hydrogens are - "Imidazole - H on atom 3". */
export const formName = (f: Site["forms"][number]) => `${f.name}${f.charge ? ` (${chargeText(f.charge)})` : ""} - ${f.where}`;

/**
 * A part protonated as chosen (lib/chem/protonation `protonated`), no atom
 * of it with more bonds than its element and charge allow, those out of it
 * counted - or why it cannot be: a carbonyl a serine has added to, drawn
 * as it was before.
 */
export function drawnAs(p: Protonation, chosen: Chosen): ReturnType<typeof protonated> {
  const r = protonated(p.part.atoms, p.part.bonds, p.sites, chosen);
  if ("why" in r) return r;
  const atoms = p.part.atoms.map((a, k) => ({ ...a, charge: r.charges[k] }));
  const sum = valenceSums(atoms, p.part.bonds, r.orders);
  for (const { atom, to } of p.out) {
    const most = mostBonds(atoms[atom].el, atoms[atom].charge, atoms[atom].radical);
    const has = Math.round(sum[atom]) + r.hydrogens[atom];
    if (most != null && has > most) return { why: `${sentence(p.labels[atom])} has ${has} bonds with the one to ${to}, and can have ${most} with ${atoms[atom].charge ? "its" : "no"} charge. Its bond orders or its charge must be those of the bound ligand.` };
  }
  return r;
}

/** The charge and spin multiplicity a part would have, protonated as chosen - or why it cannot be. */
export function protonatedSpecies(p: Protonation, chosen: Chosen): { charge: number; multiplicity: number } | { why: string } {
  if (p.why) return { why: p.why };
  const r = drawnAs(p, chosen);
  if ("why" in r) return r;
  const n = p.atoms.length;
  const atoms = p.part.atoms.slice(0, n).map((a, k) => ({ el: a.el, x: 0, y: 0, z: 0, ...(r.charges[k] ? { charge: r.charges[k] } : {}), ...(a.radical ? { radical: a.radical } : {}) }));
  // (a bond out of the part shares a pair: the part's one electron of it is no unpaired one, as a hydrogen's in its place would show - a bond to a metal is a lent pair)
  const shared = p.part.bonds.flatMap((b, k) => (b.a1 < n !== b.a2 < n && [b.a1, b.a2].every((i) => countsInValence(p.part.atoms[i].el)) ? Array.from({ length: r.orders[k] }, () => 1) : []));
  const hydrogens = [...r.hydrogens.slice(0, n), ...shared].flatMap((h) => Array.from({ length: h }, () => ({ el: "H", x: 0, y: 0, z: 0 })));
  const known = knownOf({ atoms: [...atoms, ...hydrogens], bonds: [] });
  return { charge: Number(known.charge), multiplicity: Number(known.multiplicity) };
}

/** Whether the chemist's choice is where the card started for a part the CCD's hydrogens can be given: each site's form as the CCD defines it, no atom charged otherwise. */
export const keptAsDictionary = (p: Protonation, chosen: Chosen) => p.dictionary && !chosen.charges.size && p.start.every((f, k) => f != null && f === chosen.forms[k]);

/** Whether a molecule's part is no longer as its card was shown it: an atom's element, charge or unpaired electrons, or a bond of its atoms or its order, changed - an undo while the card was open, say. */
function changedSince(m: Molecule3D, p: Protonation): boolean {
  if (p.atoms.some((i) => i >= m.atoms.length)) return true;
  const changedAtom = p.atoms.some((i, k) => {
    const [a, was] = [m.atoms[i], p.part.atoms[k]];
    return a.el !== was.el || (a.charge ?? 0) !== (was.charge ?? 0) || (a.radical ?? null) !== (was.radical ?? null);
  });
  if (changedAtom) return true;
  // (and what it is bonded to outside it: the same atoms, by the same bonds)
  if (roundOf(m, p.atoms).join() !== p.round.join()) return true;
  const said = (a1: number, a2: number, order: number) => `${Math.min(a1, a2)},${Math.max(a1, a2)}:${order}`;
  const now = boundAmong(m, [...p.atoms, ...p.round]).map((b) => said(b.a1, b.a2, b.order)).sort();
  const was = p.given.map((b) => said(b.a1, b.a2, b.order)).sort();
  return now.join(" ") !== was.join(" ");
}

const CHANGED = "The molecule changed while this was open: nothing was added. Ask for its hydrogens again.";

/** Why a molecule of other frames is given no hydrogens: each frame would want its own. */
const framesWhy = (m: Molecule3D) => `It has ${(m.frames?.length ?? 0) + 1} frames, and hydrogens are put on one geometry: nothing was added.`;

/** The molecule as it is now, its part as the card was shown it - else it changed while the card was open, or was given other frames: nothing is added. */
function moleculeNow(store: EditorStore, p: Protonation): Molecule3D {
  const m = store.getState().molecules3d.find((x) => x.id === p.id);
  if (m?.frames?.length && !changedSince(m, p)) throw new Error(framesWhy(m));
  if (!m || changedSince(m, p) || !canAddHydrogens(m, p.atoms)) throw new Error(CHANGED);
  return m;
}

/** How far, in ångströms, an atom may have gone and still be where it was: well under any digit a file writes. */
const STILL = 1e-4;

/** Whether any of `atoms` is not where it was in `was`: moved while the hydrogens were being put where the atoms were. */
const movedSince = (was: Molecule3D, m: Molecule3D, atoms: readonly number[]) =>
  atoms.some((i) => Math.abs(m.atoms[i].x - was.atoms[i].x) > STILL || Math.abs(m.atoms[i].y - was.atoms[i].y) > STILL || Math.abs(m.atoms[i].z - was.atoms[i].z) > STILL);

/** How many hydrogens each of a part's atoms carries in a molecule: those bonded to it. */
function hydrogensOn(m: Molecule3D, atoms: readonly number[]): number[] {
  const at = new Map(atoms.map((a, k) => [a, k]));
  const count = atoms.map(() => 0);
  for (const b of m.bonds) {
    if (at.has(b.a1) && m.atoms[b.a2]?.el === "H") count[at.get(b.a1)!]++;
    else if (at.has(b.a2) && m.atoms[b.a1]?.el === "H") count[at.get(b.a2)!]++;
  }
  return count;
}

/** Why the hydrogens a part was given are not those it should have, by the atoms whose are not: none where they all are. */
function mismatch(p: Protonation, have: readonly number[], want: readonly number[]): string | null {
  const off = want.flatMap((w, k) => (have[k] !== w ? [p.labels[k]] : []));
  return off.length ? `${sentence(off.join(", "))} would not have the hydrogens chosen for ${off.length === 1 ? "it" : "them"}: nothing was added.` : null;
}

/** How far from a part's own atoms, in ångströms, one about it is still told of as its hydrogens are placed: past the longest bond to one and as far as it is kept clear beyond. */
const ABOUT = 5;

/** The atoms of a molecule about a part of it (`all`) that are not its own: what its hydrogens are kept clear of. */
function atomsAbout(m: Molecule3D, all: readonly number[]): Molecule3D["atoms"] {
  const own = new Set(all);
  const span = (of: (a: Molecule3D["atoms"][number]) => number) => {
    let [least, most] = [Infinity, -Infinity];
    for (const i of all) [least, most] = [Math.min(least, of(m.atoms[i])), Math.max(most, of(m.atoms[i]))];
    return (a: Molecule3D["atoms"][number]) => of(a) > least - ABOUT && of(a) < most + ABOUT;
  };
  const [x, y, z] = [span((a) => a.x), span((a) => a.y), span((a) => a.z)];
  return m.atoms.filter((a, i) => !own.has(i) && x(a) && y(a) && z(a));
}

/**
 * A part protonated as chosen, as one undo step: its bonds' orders and its
 * atoms' charges as the forms chosen draw them, and the hydrogens they
 * leave room for, each where its atom's element, shape and neighbours put
 * it (lib/chem/hydrogensByShape), clear of the atoms about the part; what
 * is there is seen where it was. Throws, changing nothing, where they
 * cannot be drawn together, the hydrogens placed are not those chosen, or
 * an atom would have more bonds than it can.
 */
export async function addHydrogensAsChosen(store: EditorStore, p: Protonation, chosen: Chosen): Promise<void> {
  if (p.why) throw new Error(p.why);
  const r = drawnAs(p, chosen);
  if ("why" in r) throw new Error(r.why);
  const before = moleculeNow(store, p);
  const placed = await hydrogensPlaced(...placesAsked(before, p, r));
  const m = moleculeNow(store, p);
  // (its hydrogens put where its atoms were as they were asked for: one moved meanwhile would have them in the wrong place)
  if (movedSince(before, m, [...p.atoms, ...p.round])) throw new Error(CHANGED);
  const next = withForms(m, p, r, placed);
  // (what is there seen where it was: drawn about the middle of its atoms, which the hydrogens move)
  const stands = heldAt(m, next.atoms.slice(m.atoms.length), store.getState().turns3d[p.id]);
  store.getState().changeMolecule3d("add hydrogens", p.id, () => ({ ...next, at: stands }));
}

/** A molecule with a part of it protonated as chosen, as *Add hydrogens* makes it, and put nowhere: what a step goes on with (workflow/hydrogensAsked). Throws where it cannot be drawn so. */
export function moleculeProtonated(m: Molecule3D, p: Protonation, chosen: Chosen): Molecule3D {
  const r = drawnAs(p, chosen);
  if ("why" in r) throw new Error(r.why);
  return withForms(m, p, r, hydrogensByShape(...placesAsked(m, p, r)));
}

type Drawn = Exclude<ReturnType<typeof drawnAs>, { why: string }>;

/** What is asked for the places of the hydrogens a part drawn as chosen is given (chem/hydrogensOff). */
function placesAsked(m: Molecule3D, p: Protonation, r: Drawn): Parameters<typeof hydrogensByShape> {
  const all = [...p.atoms, ...p.round];
  // (the bonds round the part as they were counted: an amide's nitrogen is flat, whoever has its carbonyl)
  return [
    all.map((i, k) => ({ el: m.atoms[i].el, x: m.atoms[i].x, y: m.atoms[i].y, z: m.atoms[i].z, charge: r.charges[k], radical: m.atoms[i].radical })),
    p.part.bonds.map((b, k) => ({ a1: b.a1, a2: b.a2, order: r.orders[k] })),
    // (as many on each of the part's as chosen, and none on those round it)
    all.map((_, k) => (k < p.atoms.length ? r.hydrogens[k] : 0)),
    atomsAbout(m, all).map(({ el, x, y, z }) => ({ el, x, y, z })),
  ];
}

/** `m` with a part's orders and charges as drawn, and its hydrogens where they were placed. Throws where they are not those chosen. */
function withForms(m: Molecule3D, p: Protonation, r: Drawn, placed: ReturnType<typeof hydrogensByShape>): Molecule3D {
  const all = [...p.atoms, ...p.round];
  const at = new Map(p.atoms.map((a, k) => [a, k]));
  const orderOf = new Map(p.part.bonds.flatMap((b, k) => (b.a1 < p.atoms.length && b.a2 < p.atoms.length ? [[`${all[b.a1]},${all[b.a2]}`, r.orders[k]] as const] : [])));
  const drawn: Molecule3D = {
    ...m,
    atoms: m.atoms.map((was, i) => {
      const j = at.get(i);
      // (what a SMILES said a metal has in all was for its hydrides, which are there now)
      const { valence, ...without } = was;
      const a = j != null && r.hydrogens[j] && valence != null && metal.has(was.el) ? without : was;
      if (j == null || r.charges[j] === (a.charge ?? 0)) return a;
      const { charge: _was, ...rest } = a;
      return r.charges[j] ? { ...rest, charge: r.charges[j] } : rest;
    }),
    bonds: m.bonds.map((b) => {
      const order = orderOf.get(`${b.a1},${b.a2}`) ?? orderOf.get(`${b.a2},${b.a1}`);
      return order == null || order === b.order ? b : { ...b, order };
    }),
  };
  const next = withHydrogens(drawn, placed.map((h) => ({ ...h, on: all[h.on] })));
  const why = mismatch(p, hydrogensOn(next, p.atoms), r.hydrogens.slice(0, p.atoms.length));
  if (why) throw new Error(why);
  return { ...next, hydrogensAdded: [...(m.hydrogensAdded ?? []), { by: "chosen", atoms: p.atoms }] };
}

/**
 * A PDB entry's ligand given the hydrogens the CCD defines for it, as one
 * undo step: each of its residues' component's hydrogens put on its atoms
 * (lib/chem/ccdHydrogens), named as the CCD names them. Throws, changing
 * nothing, where a component cannot be had, its atoms are not all there,
 * or its hydrogens do not fit the ligand's bonds as they are drawn - each
 * atom's valence met by its bonds and its hydrogens (lib/chem/protonation
 * `hydrogensRoom`).
 */
export async function addHydrogensFromDictionary(store: EditorStore, p: Protonation): Promise<void> {
  const m0 = moleculeNow(store, p);
  const bp0 = m0.biopolymer;
  if (!bp0) throw new Error("Only a PDB entry's ligands are in the CCD.");
  const residues = [...new Set(p.atoms.map((i) => bp0.residueOf[i]))];
  const looked = await componentsNamed(residues.map((r) => standardName(bp0.residues[r].name)));
  if (!looked) throw new Error("The CCD was not looked up: nothing was added.");
  const m = moleculeNow(store, p);
  const bp = m.biopolymer!;
  const given: GivenHydrogen[] = [];
  // (each residue's atoms all - those of it a broken ligand's part leaves out too: missing from the part, they are said to be)
  const residueAtoms = residues.map((r) => m.atoms.flatMap((_, i) => (bp.residueOf[i] === r ? [i] : [])));
  for (const [k, r] of residues.entries()) {
    const name = bp.residues[r].name;
    const component = looked.components.get(standardName(name));
    if (!component) throw new Error(`${name} is not in the CCD: nothing was added.`);
    const inResidue = residueAtoms[k];
    const atoms: ResidueAtom[] = inResidue.map((i) => ({ name: bp.names[i], el: m.atoms[i].el, x: m.atoms[i].x, y: m.atoms[i].y, z: m.atoms[i].z }));
    // (its atoms bonded to another residue's, and where those are - not to a metal's: such a bond is the metal's, in place of no hydrogen)
    const linked = new Map<number, { x: number; y: number; z: number }[]>();
    inResidue.forEach((i, k) => {
      const to = m.bonds
        .flatMap((b) => (b.a1 === i && bp.residueOf[b.a2] !== r ? [b.a2] : b.a2 === i && bp.residueOf[b.a1] !== r ? [b.a1] : []))
        .filter((j) => m.atoms[j].el !== "H" && countsInValence(m.atoms[j].el));
      if (to.length) linked.set(k, to.map((j) => m.atoms[j]));
    });
    const placed = hydrogensFromComponent(atoms, linked, component);
    if ("why" in placed) throw new Error(`${placed.why} Nothing was added.`);
    given.push(...placed.map((h) => ({ ...h, on: inResidue[h.on] })));
  }
  // (each atom's hydrogens those its bonds - to atoms whose valence counts - and its charge leave room for)
  const placedOn = [...new Set([...p.atoms, ...residueAtoms.flat()])];
  const labelOf = (i: number) => bp.names[i] || `atom ${i + 1}`;
  // (an atom on a metal: its bond to it in place of a hydrogen, or not - either, as the CCD has it)
  const all = m.atoms.map((_, i) => i);
  const bonds = boundAmong(m, all);
  const counted: ProtonAtom[] = m.atoms.slice();
  for (const i of placedOn) counted[i] = { ...m.atoms[i], valenceSet: valenceOf(m, all, bonds, i, p.by) };
  const want = hydrogensRooms(counted, bonds, placedOn);
  const have = placedOn.map((i) => given.filter((h) => h.on === i).length);
  const off = want.flatMap((w, k) => (!w.includes(have[k]) ? [labelOf(placedOn[k])] : []));
  if (off.length) throw new Error(`The CCD's hydrogens do not fit ${off.join(", ")} as ${off.length === 1 ? "its bonds are" : "their bonds are"} drawn: nothing was added.`);
  const n = m.atoms.length;
  const at = heldAt(m, given, store.getState().turns3d[p.id]);
  store.getState().changeMolecule3d("add hydrogens", p.id, () => ({
    ...m,
    at,
    atoms: [...m.atoms, ...given.map((h) => ({ el: "H", x: h.x, y: h.y, z: h.z }))],
    bonds: [...m.bonds, ...given.map((h, k) => ({ a1: h.on, a2: n + k, order: 1 }))],
    ...(m.drawnFrom ? { drawnFrom: [...m.drawnFrom, ...given.map(() => null)] } : {}),
    biopolymer: withAdded(bp, given),
    hydrogensAdded: [...(m.hydrogensAdded ?? []), { by: "dictionary", atoms: p.atoms }],
  }));
}

/** A molecule's atoms pointed at in a card, `on` the workspace (its store) that holds it: another tab's may have the same number. */
type Marked = { id: number; atoms: number[]; on: unknown };
/** The atoms the protonation card points at - a site's, as the pointer is over its row - lit on their molecule (`useMarkedHere`). */
export const useProtonationMark = perPage<{ marked: Marked | null; mark: (marked: Marked | null) => void }>((set) => ({
  marked: null,
  mark: (marked) => set({ marked }),
}));
/** Those of the workspace `store`: none, where another tab's card points. */
export const useMarkedHere = (store: unknown): Marked | null => useProtonationMark((s) => (s.marked?.on === store ? s.marked : null));
