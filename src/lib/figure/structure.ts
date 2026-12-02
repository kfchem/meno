/**
 * A figure read (lib/figure/read) as a structure in Meno's own units: its
 * atoms' labels read as a label typed is read, its bonds drawn as long as
 * Meno draws a bond, the page's y turned up as the drawing's is.
 */
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import { abbreviationStructure, bondedAbbreviationStructure, reversedLabel } from "../chem/abbreviations";
import { ELEMENTS } from "../chem/elements";
import { AROMATIC_BOND, kekuleOrders } from "../chem/kekulize";
import { chargeText, implicitHydrogens, mostBonds, valenceOrder, type Radical } from "../chem/molecule";
import { hydrogenCounts } from "../chem/perception/hydrogens";
import { coordinatedByDonors } from "../chem/perception/elements";
import { bondsFromRight } from "../layout/names";
import { candidates } from "../chem/perception/stereo/candidates";
import { IN_LINE, lineOpenSaid } from "../chem/perception/stereo/from2d";
import { drawingRead, type DrawingModel } from "../layout/drawingOf";
import { bondLength, type FigureRead } from "./read";

/** What a stereocentre drawn as a cross of plain bonds on the page's axes says: a Fischer projection's, read so only when the chemist asks. */
export const FISCHER_CROSS = "Drawn as a cross of plain bonds: no configuration is read. Read as Fischer projection, if it is one.";
/** What a stereocentre whose configuration nothing drawn at it states says: no wedge, no line, no depth read. */
export const NOT_DRAWN = "A stereocentre whose configuration is not drawn: none is read.";

/** What a label reads as - an element, with its charge, or a label Meno keeps as a group's name - or null, where it reads as nothing. */
export type LabelReader = (label: string) => { el: string; charge?: number; isotope?: number } | null;

/**
 * A label as drawn, read: as it is, or - drawn on its bond's left, read
 * from the bond outward - turned round (HO as OH, TBSO as OTBS, MeO2C as
 * CO2Me, H2N as NH2), or an HN before a group as NH (BocHN as NHBoc).
 * Where its bonds are known to come in from the right (`fromRight`), turned
 * round first.
 */
export function readDrawnLabel(drawn: string, reads: LabelReader, fromRight = false): { el: string; charge?: number; isotope?: number; read: boolean } {
  // (text read off a picture is the label as shown: where its bond comes in from the right, read outward from it first - NCO
  //  there is a cyanate, O bonded (IUPAC GR-2.1.6); elsewhere as it is first - NCO an isocyanate)
  // (a label of elements alone is turned element by element too, left of its bond: NCS, one unit of the table - the reagent's
  //  name - shown there is SCN, S bonded. Never a group's name - BrZ, DMPM - which names a group whichever way it is shown)
  // (and a group's label whose units split it mid-symbol, NCSe as NCS and e: turned symbol by symbol too, after its units - SeCN)
  const named = abbreviationStructure(drawn);
  const split = reversedLabel(drawn) !== drawn && !reads(reversedLabel(drawn));
  const symbols =
    fromRight && (!(named && named.attach.length) || split) && /^(?:[A-Z][a-z]?\d*)+$/.test(drawn) ? drawn.match(/[A-Z][a-z]?\d*/g)!.reverse().join("") : null;
  const turned = [...new Set([reversedLabel(drawn), ...(symbols ? [symbols] : [])])].filter((t) => t !== drawn);
  const tries = fromRight ? [...turned, drawn] : [drawn, ...turned];
  // (a charge written last stays last, turned round or not: H3N+ as NH3+)
  const charged = /^(.+?)(\d*[+-]+\d*)$/.exec(drawn);
  if (charged) tries.push(`${reversedLabel(charged[1])}${charged[2]}`);
  const hn = /^H(\d*)([A-Z][a-z]?)(?=[A-Z(]|$)/.exec(drawn);
  if (hn && hn[2] !== "H") tries.push(`${hn[2]}H${hn[1]}${drawn.slice(hn[0].length)}`);
  for (const t of tries) {
    const r = reads(t);
    if (r) return { ...r, read: true };
  }
  return { el: drawn, read: false };
}

/**
 * An atom of the structure a figure reads as. A copy of a repeat unit's
 * atom read so many times stands for the figure's atom it copies (`of`, by
 * index; none where it is the figure's own atom at its index), and each of
 * the unit's atoms, copies and all, carries the unit's count, the first
 * unit's the paradigm (`multiple`: a CTfile multiple group).
 */
export type StructureAtom = {
  x: number;
  y: number;
  el: string;
  charge?: number;
  isotope?: number;
  radical?: Radical;
  unsure?: string[];
  of?: number;
  multiple?: { group: number; n: number; paradigm?: true };
};
export type StructureBond = {
  a: number;
  b: number;
  order: 1 | 2 | 3;
  stereo?: "up" | "down" | "wavy";
  bold?: boolean;
  /** Hashes drawn even, a line: no narrow end. */
  hashed?: true;
  unsure?: string[];
  /** A dative bond, from `a`, the donor, to `b`. */
  dative?: true;
};

/** How many hydrogens a label as drawn writes on its atom: OH 1, NH2 2, HN 1, N none. */
function drawnHydrogens(label: string): number | null {
  const m = /^(?:H(\d*))?([A-Z][a-z]?)(?:H(\d*))?[+-]*$/.exec(label);
  if (!m) return null;
  const n = (s: string | undefined) => (s == null ? 0 : s === "" ? 1 : Number.parseInt(s));
  return n(m[1]) + n(m[3]);
}

const NAMES = new Map(ELEMENTS.map((e) => [e.symbol, e.name]));
/** The most charge an atom of a structure carries, either way: a C4- or an Sn4+, no more. */
const MOST_CHARGE = 4;

/**
 * The most bonds an atom read as `el` takes, their orders summed, with its
 * charge: an element's (lib/chem/molecule `mostBonds`), or a group's - one
 * bonded by one atom, OMe - what its atom has left past the group's own
 * bonds; null where nothing says (a metal, a label that names no group).
 */
function mostTaken(el: string, charge: number): number | null {
  // (a Lewis-acidic main-group metal's bonds are counted against no valence, as a transition metal's are not)
  if (coordinatedByDonors.has(el)) return null;
  const element = mostBonds(el, charge);
  if (element != null || NAMES.has(el)) return element;
  // (bonded, as a label taking bonds is: NCS, isothiocyanato)
  const g = bondedAbbreviationStructure(el) ?? abbreviationStructure(el);
  if (!g || g.attach.length !== 1 || g.haptic?.length || g.lends?.some(Boolean)) return null;
  const a = g.atoms[g.attach[0]];
  const most = mostBonds(a.el, (a.charge ?? 0) + charge);
  if (most == null) return null;
  const own = g.bonds.filter((b) => b.a1 === g.attach[0] || b.a2 === g.attach[0]).reduce((t, b) => t + b.order, 0);
  // (its hydrogens where its SMILES says them, in brackets; else as many as its valence leaves, however it is bonded - =NOAc)
  return most - own - (a.hs ?? 0);
}

/** Whether an atom's bonds are counted as a metal's in the over-bond check: a transition metal's, or a Lewis-acidic main-group metal's. */
const metalCounted = (el: string) => coordinatedByDonors.has(el);

/** What an atom read as `el` is called, saying it has too many bonds: a carbon, oxygen, "OMe". */
const calledAs = (el: string) => (el === "C" ? "a carbon" : (NAMES.get(el) ?? `"${el}"`));

/** How short a bond's open end may be drawn, for the figure's bond, before it is taken to have been drawn to something not read. */
const SHORT_END = 0.72;

/** How what an atom says of a charge no atom carries begins: "A charge of 18− is more than sulfur carries." - one place for the words and for those that tell the sentence (`saysChargeTooMuch`). */
const CHARGE_TOO_MUCH = "A charge of";
/** Whether a thing said of an atom is that its charge is more than its element carries - no valence, whatever its bonds. */
export const saysChargeTooMuch = (said: string): boolean => said.startsWith(CHARGE_TOO_MUCH);

/**
 * How long a bond of a structure read is drawn, in the page's points: the length most of its own bonds are drawn at - those
 * between two corners, where it has two or more, its labels' bonds drawn to a label's middle - and not the figure's, whose
 * other structures may be drawn larger or smaller; with too few bonds to say, the figure's.
 */
export function drawnBond(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): number {
  const bare = (i: number) => !read.atoms[i].label && !read.atoms[i].el;
  const length = (b: FigureRead["bonds"][number]) => Math.hypot(read.atoms[b.a].x - read.atoms[b.b].x, read.atoms[b.a].y - read.atoms[b.b].y);
  const between = read.bonds.filter((b) => bare(b.a) && bare(b.b));
  const lengths = (between.length >= 2 ? between : read.bonds).map(length);
  return (lengths.length >= 2 ? bondLength(lengths) : 0) || read.bond;
}

/**
 * An atom labelled N2 or N2+ read by its bonds, never by its letters (IUPAC, glossary of class names, 1995: a diazo group is =N+=N- on a carbon, a
 * diazonium's N is triply bonded to the other): N2 at the end of ONE DOUBLE bond to a carbon is the diazo group - N+ double-bonded to the carbon and to an
 * N- - and N2+ at the end of ONE SINGLE bond to a carbon the diazonium group - N+ single-bonded to the carbon, triply to an N - each written out as its
 * atoms, the second a bond further along. Any other N2 - on two bonds or more, on one single bond uncharged, on a triple bond - is a label not read, marked as
 * it is: a word N2 may land on the atom beneath it, and that atom is a carbon, which an unread label leaves as drawn. O2 at a bond's end has no one meaning and
 * stays unread too.
 */
export function diazoRead(given: FigureRead): { read: FigureRead; parent: Map<number, number> } {
  const parent = new Map<number, number>();
  const here = (i: number) => given.bonds.filter((b) => b.a === i || b.b === i);
  const carbon = (j: number) => {
    const a = given.atoms[j];
    return !a.el && (!a.label || /^C(H\d?)?$/.test(a.label)) ? true : a.el === "C";
  };
  const atoms = given.atoms.map((a) => ({ ...a }));
  const bonds = [...given.bonds];
  const length = given.bond || drawnBond(given);
  given.atoms.forEach((a, i) => {
    if (a.el || (a.label !== "N2" && a.label !== "N2+")) return;
    const mine = here(i);
    const diazo = a.label === "N2";
    if (mine.length === 1 && mine[0].order === (diazo ? 2 : 1)) {
      const j = mine[0].a === i ? mine[0].b : mine[0].a;
      if (carbon(j)) {
        const away = Math.hypot(a.x - given.atoms[j].x, a.y - given.atoms[j].y) || 1;
        const next = atoms.length;
        parent.set(next, i);
        atoms[i] = { ...a, label: undefined, alts: undefined, el: "N", charge: 1 };
        atoms.push({ x: a.x + ((a.x - given.atoms[j].x) / away) * length, y: a.y + ((a.y - given.atoms[j].y) / away) * length, el: "N", ...(diazo ? { charge: -1 } : {}) });
        bonds.push({ a: i, b: next, order: diazo ? 2 : 3 });
        return;
      }
    }
    // (any other N2: a label not read, marked by the reader as any is)
  });
  return { read: { ...given, atoms, bonds }, parent };
}

/**
 * A structure read as the drawing a reader of its stereochemistry takes (lib/layout/drawingOf `DrawingModel`), each atom by its index
 * plus one, as it is put on the page (the page's figures `modelOf`): a wedge narrow at its first atom, a bold bond drawn bold, hashes
 * drawn even a hashed line, a dative bond's arrow from its donor.
 */
export function drawingModelOf(s: { atoms: readonly StructureAtom[]; bonds: readonly StructureBond[] }): DrawingModel & { bonds: StructureBondDrawn[] } {
  return {
    atoms: s.atoms.map((a, i) => ({
      id: i + 1,
      x: a.x,
      y: a.y,
      el: a.el,
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.isotope ? { isotope: a.isotope } : {}),
      ...(a.radical ? { radical: a.radical } : {}),
    })),
    bonds: s.bonds.map((b, i) => ({
      id: s.atoms.length + i + 1,
      a: b.a + 1,
      b: b.b + 1,
      order: b.order,
      ...(b.stereo ? { stereo: b.stereo } : {}),
      // (a wedge narrow where the figure has it, at its first atom)
      ...(b.stereo === "up" || b.stereo === "down" ? { narrow: b.a + 1 } : {}),
      ...(b.bold ? { display: "bold" as const } : {}),
      // (hashes drawn even: a hashed line, read by the reader's one rule for lines)
      ...(b.hashed ? { display: "hashed" as const } : {}),
      // (a dative bond's arrow: a dative bond, from its donor)
      ...(b.dative ? { dative: true } : {}),
    })),
  };
}

/** A bond of a structure read as it is put on the page (`drawingModelOf`). */
export type StructureBondDrawn = {
  id: number;
  a: number;
  b: number;
  order: 1 | 2 | 3;
  stereo?: "up" | "down" | "wavy";
  narrow?: number;
  display?: "bold" | "hashed";
  dative?: true;
};

/**
 * The structure a figure reads as: the page's points made Meno's units,
 * a bond as long as Meno draws one (`drawnBond`), its middle at naught (or `about`); a ring drawn
 * with its circle given its double bonds. An atom whose label writes more
 * or fewer hydrogens than its bonds leave it is unsure, as is a label
 * nothing reads.
 */
export function structureOf(given: FigureRead, reads: LabelReader, about?: { x: number; y: number }): { atoms: StructureAtom[]; bonds: StructureBond[] } {
  // (each repeat unit drawn in brackets with a whole count read that many times, before anything is worked out of its atoms; an N2 by its bonds)
  const diazo = diazoRead(given);
  const { read, of, multiple } = repeatsExpanded(diazo.read);
  // (an atom written out of an N2 stands for the figure's atom it was written from, as a repeat unit's copy does)
  for (const [added, from] of diazo.parent) of[added] = of[from];
  const drawn = drawnBond(given);
  const k = drawn ? NOMINAL_BOND_LENGTH / drawn : 1;
  const xs = read.atoms.map((a) => a.x);
  const ys = read.atoms.map((a) => a.y);
  // (its middle at naught - or `about`, the middle of the scheme it is in)
  const cx = about?.x ?? (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = about?.y ?? (Math.min(...ys) + Math.max(...ys)) / 2;
  // (a label drawn as shapes that reads as nothing: the next likeliest of its readings that reads)
  // (whether a label's bonds come in from its right: it is then read outward from them first)
  const fromRightAt = read.atoms.map((a, i) =>
    bondsFromRight(read.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])).map((j) => ({ x: read.atoms[j].x - a.x, y: read.atoms[j].y - a.y }))),
  );
  const labels = read.atoms.map((a, i) => {
    if (a.el) return { el: a.el, ...(a.charge ? { charge: a.charge } : {}), read: true };
    if (!a.label) return null;
    const fromRight = fromRightAt[i];
    const first = readDrawnLabel(a.label, reads, fromRight);
    if (first.read || !a.alts) return first;
    for (const alt of a.alts) {
      const r = readDrawnLabel(alt, reads, fromRight);
      if (r.read) return { ...r, as: alt };
    }
    return first;
  });
  const els = labels.map((l) => l?.el ?? "C");
  // (what its label says, and a charge drawn by it in a ring)
  const charges = labels.map((l, i) => (l?.charge ?? 0) + (read.atoms[i].marked ?? 0));
  // (a radical's dots: one, its unpaired electron; two, a pair - a singlet, as a triplet is drawn the same)
  const radicals = read.atoms.map((a): Radical | undefined => (a.dots === 1 ? "doublet" : a.dots === 2 ? "singlet" : undefined));
  // (a ring drawn with its circle: its double bonds as the ring's atoms need them)
  const orders = read.bonds.some((b) => b.aromatic)
    ? kekuleOrders(
        read.atoms.map((a, i) => {
          const l = labels[i];
          const h = a.label && !a.el ? drawnHydrogens(l && "as" in l && l.as ? l.as : a.label) : null;
          return { el: els[i], charge: charges[i], ...(h != null ? { hs: h } : {}) };
        }),
        read.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.aromatic ? AROMATIC_BOND : b.order })),
      )
    : read.bonds.map((b) => b.order);
  const valence = new Array(read.atoms.length).fill(0);
  const degree = new Array(read.atoms.length).fill(0);
  const double = new Array(read.atoms.length).fill(false);
  read.bonds.forEach((b, i) => {
    for (const end of [b.a, b.b]) {
      // (a dative bond, as the core counts one (perception/hydrogens `valenceOrder`): none of either end's valence, a lent pair - an
      //  NH3 by a platinum keeps its three hydrogens, a BH3 by an amine its three - but two of a carbon's, CO's or a carbene's)
      valence[end] += b.dative ? valenceOrder({ order: orders[i], dative: true }, els[end]) : orders[i];
      degree[end]++;
      if (orders[i] > 1) double[end] = true;
    }
  });
  // (more bonds than an atom takes - its charge counted, a group's atom past the group's own bonds - said, whatever it is drawn
  // as; and a radical's dots by an atom its bonds leave no unpaired electron, none - a speck, or a letter's round shape - said)
  // (its bonds to metals left out, as the canvas leaves them: a pyridine's N bound to a nickel has its three)
  const unbound = valence.slice();
  read.bonds.forEach((b, i) => {
    if (metalCounted(els[b.b])) unbound[b.a] -= orders[i];
    if (metalCounted(els[b.a])) unbound[b.b] -= orders[i];
  });
  const tooMany = read.atoms.map((_, i): string | null => {
    const most = mostTaken(els[i], charges[i]);
    if (most == null || unbound[i] < valence[i]) return null;
    if (most < 0 || Math.abs(charges[i]) > MOST_CHARGE) return `${CHARGE_TOO_MUCH} ${chargeText(charges[i])} is more than ${calledAs(els[i])} carries.`;
    if (valence[i] > most) {
      return valence[i] > (mostTaken(els[i], 0) ?? most) ? `More bonds meet here than ${calledAs(els[i])} has.` : `Its charge, ${chargeText(charges[i])}, and its bonds are more than ${calledAs(els[i])} takes.`;
    }
    if (!radicals[i] || valence[i] <= most - (radicals[i] === "doublet" ? 1 : 2)) return null;
    radicals[i] = undefined;
    return `${read.atoms[i].dots === 1 ? "A dot" : "Two dots"} by it, but its bonds leave it no unpaired electron: no radical is read.`;
  });
  // (each atom's H by the core's one count - lib/chem/perception/hydrogens `hydrogenCounts`, over the orders read, a P's or an S's
  //  valence chosen by its bonds to non-metals; a label's own H are what it is checked against, never given to it)
  const counted = hydrogenCounts(
    read.atoms.map((_, i) => ({ el: els[i], ...(charges[i] ? { charge: charges[i] } : {}), ...(radicals[i] ? { radical: radicals[i] } : {}) })),
    read.bonds.map((b, k) => ({ a: b.a, b: b.b, order: orders[k], ...(b.dative ? { dative: true } : {}) })),
  );
  const atoms = read.atoms.map((a, i): StructureAtom => {
    const unsure = [...(a.unsure ?? [])];
    const label = labels[i];
    if (a.label && !a.el && label) {
      const as = "as" in label && label.as ? label.as : a.label;
      if (!label.read) unsure.push(`"${a.label}" was not read as an element or a group.`);
      else if (as !== a.label) unsure.splice(0, unsure.length, `Its letters are drawn as shapes: read as "${as}".`);
      const drawn = drawnHydrogens(as);
      if (label.read && drawn != null && els[i] !== "H") {
        const left = counted[i];
        // (where a P's or an S's higher valence decides it - a P of four bonds, an S of three - it may as well be a phosphonium's or a
        //  sulfonium's charge set apart and not read: said both ways, never added; the chemistry check's ruling)
        const higher = left > implicitHydrogens(els[i], valence[i], charges[i], radicals[i]);
        const words = left === 0 ? "no hydrogen" : left === 1 ? "one hydrogen" : `${left} hydrogens`;
        if (left !== drawn) unsure.push(`Drawn as ${as}, but its bonds leave it ${words}${higher ? ", or a charge not read" : ""}.`);
      }
    }
    // (a Y with one bond and no charge is a variable, as X and Z are - Meno's rule, as the writer has it (docs/CTFILE.md): a label cannot tell it from
    // yttrium's symbol, so the atom says it was taken so. An Ar with a bond is an aryl group's by the same rule, its reading not in doubt)
    if (!a.el && a.label === "Y" && degree[i] === 1 && !charges[i]) unsure.push("Taken as a variable, as X and Z are, not as yttrium: a Y with one bond stands for a group.");
    // (NC with its bond at the N - right of the bond, or upright - shows an isocyanide, R-N#C, by GR-2.1.6; it is read as a nitrile,
    //  as NC is typed (the maintainer, 2026-10-11), so the reading is kept and the doubt said)
    const text = label && "as" in label && label.as ? label.as : a.label;
    if (!a.el && label?.read && text === "NC" && !fromRightAt[i]) unsure.push("Read as a nitrile (CN), but NC written here may be an isocyanide, bonded at its N.");
    // (ONO2 left of its bond, read outward from it, is O-O-N=O; a nitrate ester is written so only on a bond's right - O2NO on its left)
    if (!a.el && label?.read && text === "ONO2" && fromRightAt[i]) unsure.push("Read as O-O-N=O; a nitrate on this side of its bond is written O2NO, so this may be a nitrate.");
    const over = tooMany[i];
    if (over) unsure.push(over);
    const isotope = label && "isotope" in label ? label.isotope : undefined;
    if (radicals[i] === "singlet") unsure.push("Two dots: read as a pair of electrons (a singlet); a triplet is drawn the same.");
    return {
      x: (a.x - cx) * k,
      y: -(a.y - cy) * k,
      el: els[i],
      ...(charges[i] ? { charge: charges[i] } : {}),
      ...(isotope ? { isotope } : {}),
      ...(radicals[i] ? { radical: radicals[i] } : {}),
      ...(unsure.length ? { unsure } : {}),
      ...(of[i] !== i ? { of: of[i] } : {}),
      ...(multiple[i] ? { multiple: multiple[i] } : {}),
    };
  });
  // (where a configuration can be, by the core's candidates - lib/chem/perception/stereo/candidates, foundation part 13: an atom
  //  of four groups, a P=O's or an S=O's too, or of three and a lone pair it keeps, never a metal's nor an N+ with an H - read
  //  with each H drawn as an atom counted on its atom)
  const centres = centresOf(read, orders, els, charges, (i) => implicitHydrogens(els[i], valence[i], charges[i], radicals[i]));
  // (a hashed bond whose narrow end is not drawn - its hashes even - is a hashed line, read by the reader's one rule for lines
  //  (perception/stereo/from2d `linesRead`): "below" at a stereocentre where the line runs to an end group or to no place for a stereocentre, else nothing, the centre
  //  open and said. A wedge of which only the nearer end is known is narrow at the end that is a candidate centre: `centres`, the core's)
  const centre = (i: number) => centres.has(i);
  const bonds = read.bonds.map((b, i): StructureBond => {
    const out: StructureBond = {
      a: b.a,
      b: b.b,
      order: orders[i],
      ...(b.stereo ? { stereo: b.stereo } : {}),
      ...(b.bold ? { bold: true } : {}),
      ...(b.unsure ? { unsure: [...b.unsure] } : {}),
      ...(b.dative ? { dative: true } : {}),
    };
    if (b.either) {
      delete out.stereo;
      out.hashed = true;
    }
    // a wedge or hash of which only the nearer end is known: narrow at the
    // end that can be a stereocentre - a wedge up from it, or a hash down
    // from the other - as it is given where both can or neither
    if (b.facing && (b.stereo === "up" || b.stereo === "down") && centre(b.b) && !centre(b.a)) {
      [out.a, out.b] = [b.b, b.a];
      out.stereo = b.stereo === "up" ? "down" : "up";
    }
    return out;
  });
  // a stereocentre whose configuration the figure does not show is unsure: none is read, none guessed. Where a configuration can be -
  // a candidate centre (`centres`), its groups each other than the rest - with no wedge narrow at it and no wavy bond, which says
  // "either", it is asked of the drawing read as the page reads the same structure (lib/layout/drawingOf, lib/layout/drawn `readStereo`:
  // its wedges, its hashed and bold lines, a ring's depth recognised, a cage's fit): where that reads a configuration, nothing is said;
  // else why, where its lines say why (lib/layout/drawn `linesOpen`)
  const shown = new Set(bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.a));
  const wavy = new Set(bonds.filter((b) => b.stereo === "wavy").flatMap((b) => [b.a, b.b]));
  const around: number[][] = atoms.map(() => []);
  bonds.forEach((b) => {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  });
  // (an H drawn as an atom of its own, at the end of a bond, counted with its atom's hydrogens - an O's drawn apart from it, as its OH)
  const lone = (n: number) => els[n] === "H" && around[n].length === 1;
  const hs = atoms.map((_, i) => counted[i] + around[i].filter(lone).length);
  const kinds = atomKinds(atoms, bonds, hs, lone);
  // (four plain bonds lying as a plus on the page's axes, each within the reader's IN_LINE of level or upright: a Fischer projection's
  // cross, which states no configuration until the chemist says it is one)
  const crossed = (i: number) => {
    const plainHere = bonds.filter((b) => (b.a === i || b.b === i) && b.order === 1 && !b.stereo && !b.bold);
    if (around[i].length !== 4 || plainHere.length !== 4) return false;
    // (in no ring: a ring atom is never read as a Fischer projection's cross - another way round from each neighbour back to it)
    const ringed = around[i].some((n) => {
      const seen = new Set([i, n]);
      const todo = [n];
      while (todo.length) {
        const m = todo.pop()!;
        for (const o of around[m]) {
          if (o === i && m !== n) return true;
          if (o !== i && !seen.has(o)) {
            seen.add(o);
            todo.push(o);
          }
        }
      }
      return false;
    });
    if (ringed) return false;
    const ways = around[i].map((n) => Math.atan2(atoms[n].y - atoms[i].y, atoms[n].x - atoms[i].x));
    const near = (t: number, to: number) => Math.abs(Math.atan2(Math.sin(t - to), Math.cos(t - to))) <= IN_LINE;
    return [0, Math.PI / 2, Math.PI, -Math.PI / 2].every((to) => ways.filter((t) => near(t, to)).length === 1);
  };
  const asked = atoms.flatMap((_, i) => {
    if (!centres.has(i) || shown.has(i) || wavy.has(i)) return [];
    // (its groups each other than the rest: its hydrogens one group at most)
    const groups = around[i].filter((n) => !lone(n)).map((n) => kinds[n]);
    return hs[i] > 1 || new Set(groups).size !== groups.length ? [] : [i];
  });
  if (asked.length) {
    const { read, why } = drawingRead(drawingModelOf({ atoms, bonds }));
    for (const i of asked) {
      if (read.has(i)) continue;
      const words = why.get(i);
      (atoms[i].unsure ??= []).push(crossed(i) ? FISCHER_CROSS : words ? lineOpenSaid(words) : NOT_DRAWN);
    }
  }
  // a bond's open end - an atom of one bond, with no label - drawn short, as a bond to a label is: a letter there not read (an
  // I, set alone), or a wavy line across it, the point a group is attached at - never a methyl, sure
  read.atoms.forEach((a, i) => {
    if (a.label || a.el || degree[i] !== 1) return;
    const b = read.bonds.find((x) => x.a === i || x.b === i)!;
    const other = read.atoms[b.a === i ? b.b : b.a];
    if (read.bond && Math.hypot(a.x - other.x, a.y - other.y) < SHORT_END * read.bond) (atoms[i].unsure ??= []).push("Its bond is drawn short, as one to a label is, but no label is read at its end.");
  });
  return { atoms, bonds };
}

/**
 * The figure with each repeat unit marked to be read so many times
 * (`ReadAtom.repeat`, `ReadBond.repeat`: lib/figure/read `repeatsRead`)
 * read so. Its copies follow it head to tail: each is joined to the one
 * before it by the bond the second bracket crossed, and the last to what
 * that bond joined. Each is set on from the one before by the unit's
 * length and a bond, alternately the second bracket's bond and the
 * first's, so that they turn back and forth as a chain does. What lies
 * past the unit is moved on with them, unless it reaches round to the unit
 * again (a ring), which stays where it is. An odd number of atoms put in
 * leaves one bend straight where the copies meet what lies past them:
 * turning that the other way would draw its mirror image, its wedges' too. Each atom's index in the figure
 * as given (`of`), and each unit's atoms, copies and all, with its count,
 * the first unit's the paradigm (`multiple`).
 */
function repeatsExpanded(given: FigureRead): { read: FigureRead; of: number[]; multiple: (StructureAtom["multiple"] | undefined)[] } {
  const atoms = given.atoms.map((a) => ({ ...a }));
  const bonds = given.bonds.map((b) => ({ ...b }));
  const of = atoms.map((_, i) => i);
  const multiple: (StructureAtom["multiple"] | undefined)[] = atoms.map(() => undefined);
  for (const group of [...new Set(given.atoms.flatMap((a) => (a.repeat ? [a.repeat.group] : [])))]) {
    const unit = atoms.flatMap((a, i) => (a.repeat?.group === group ? [i] : []));
    const crossing = bonds.flatMap((b, k) => (b.repeat?.group === group ? [k] : []));
    // (both its bonds out of the brackets, as a part of the figure keeps them with its unit)
    if (crossing.length !== 2) continue;
    const n = atoms[unit[0]].repeat!.n;
    const inUnit = new Set(unit);
    const ends = (k: number) => (inUnit.has(bonds[k].a) ? { inner: bonds[k].a, outer: bonds[k].b } : { inner: bonds[k].b, outer: bonds[k].a });
    const [{ inner: h, outer: before }, { inner: t, outer: past }] = crossing.map(ends);
    const step = (p: number, q: number) => ({ x: atoms[q].x - atoms[p].x, y: atoms[q].y - atoms[p].y });
    const [along, out, into] = [step(h, t), step(t, past), step(before, h)];
    // (what lies past the unit: reached from its far side without going through it)
    const beyond = new Set([past]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const b of bonds)
        for (const [x, y] of [
          [b.a, b.b],
          [b.b, b.a],
        ])
          if (beyond.has(x) && !beyond.has(y) && !inUnit.has(y)) {
            beyond.add(y);
            grew = true;
          }
    }
    const within = bonds.filter((b) => inUnit.has(b.a) && inUnit.has(b.b));
    const { repeat: _r, ...link } = bonds[crossing[1]];
    let at = { x: 0, y: 0 };
    let last = t;
    for (let k = 1; k < n; k++) {
      const turn = k % 2 ? out : into;
      at = { x: at.x + along.x + turn.x, y: at.y + along.y + turn.y };
      const copy = new Map<number, number>();
      for (const i of unit) {
        copy.set(i, atoms.length);
        const { repeat: _a, ...atom } = atoms[i];
        atoms.push({ ...atom, x: atoms[i].x + at.x, y: atoms[i].y + at.y });
        of.push(of[i]);
        multiple.push({ group, n });
      }
      for (const b of within) bonds.push({ ...b, a: copy.get(b.a)!, b: copy.get(b.b)! });
      bonds.push({ ...link, a: last, b: copy.get(h)! });
      last = copy.get(t)!;
    }
    bonds[crossing[1]] = { ...link, a: last, b: past };
    if (!beyond.has(before)) for (const i of beyond) atoms[i] = { ...atoms[i], x: atoms[i].x + at.x, y: atoms[i].y + at.y };
    for (const i of unit) multiple[i] = { group, n, paradigm: true };
  }
  return { read: { ...given, atoms, bonds }, of, multiple };
}

/**
 * Which atoms are alike where they stand in the structure, as a number for
 * each: their element, charge, isotope, hydrogens (an H drawn apart, `lone`,
 * counted with them) and bonds, and then their
 * neighbours' alike, round by round until no more are told apart - two
 * atoms placed alike in the structure, as a ring's on either side of a
 * group, alike.
 */
function atomKinds(atoms: readonly StructureAtom[], bonds: readonly StructureBond[], hs: readonly number[], lone: (i: number) => boolean): number[] {
  const around: { n: number; order: number }[][] = atoms.map(() => []);
  bonds.forEach((b) => {
    if (lone(b.a) || lone(b.b)) return;
    around[b.a].push({ n: b.b, order: b.order });
    around[b.b].push({ n: b.a, order: b.order });
  });
  const number = (keys: string[]) => {
    const order = [...new Set(keys)].sort();
    return keys.map((k) => order.indexOf(k));
  };
  let kinds = number(atoms.map((a, i) => [a.el, a.charge ?? 0, a.isotope ?? 0, a.radical ?? "", hs[i], around[i].map((x) => x.order).sort().join(".")].join("|")));
  for (let round = 0; round < atoms.length; round++) {
    const next = number(kinds.map((k, i) => `${k}:${around[i].map((x) => `${x.order}-${kinds[x.n]}`).sort().join(",")}`));
    if (new Set(next).size === new Set(kinds).size) break;
    kinds = next;
  }
  return kinds;
}

/**
 * The atoms of a figure read where a configuration can be: the core's candidate centres (lib/chem/perception/stereo/candidates),
 * of the structure with each H drawn as an atom of one bond counted among its atom's hydrogens, as identity reads it.
 */
function centresOf(read: FigureRead, orders: readonly number[], els: readonly string[], charges: readonly number[], carried: (i: number) => number): Set<number> {
  const around: number[][] = read.atoms.map(() => []);
  read.bonds.forEach((b) => {
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  });
  const plainH = (n: number) => els[n] === "H" && around[n].length === 1 && !charges[n];
  const kept = read.atoms.flatMap((_, i) => (plainH(i) ? [] : [i]));
  const at = new Map(kept.map((i, k) => [i, k]));
  const g = {
    atoms: kept.map((i) => ({ el: els[i], ...(charges[i] ? { charge: charges[i] } : {}), hs: carried(i) + around[i].filter(plainH).length })),
    bonds: read.bonds.flatMap((b, k) => (at.has(b.a) && at.has(b.b) ? [{ a: at.get(b.a)!, b: at.get(b.b)!, order: orders[k] === AROMATIC_BOND ? 4 : orders[k] }] : [])),
  };
  return new Set(candidates(g).flatMap((c) => (c.kind === "centre" ? [kept[c.at]] : [])));
}
