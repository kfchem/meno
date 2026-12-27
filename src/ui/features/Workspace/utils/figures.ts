/**
 * Structures read from figures (docs/PDF.md, *Stage 5*): a figure in a box
 * of a PDF's page - its lines read by Meno; or, where it is a picture, the
 * picture traced and read by Meno, or by the plugin that reads structures
 * from pictures where the chemist asks (./readFigure, which reads them; the
 * workers import this file, so it starts none) - or a
 * picture on the page, read as a structure drawn as the figure draws it:
 * where its atoms lie, as long as Meno draws a bond, each atom tied to the
 * place in the figure it was drawn at; what Meno or the plugin was unsure
 * of, marked while the part is as it was read; and where the structure goes
 * on the page: beside what it was read from, clear of what lies there.
 */
import { metalNotStated } from "../../../../lib/chem/ligandsNotStated";
import { shapesOf, uprightOf, type FigureDrawn } from "../../../../lib/figure/drawn";
import { figureBond, type FigureRead } from "../../../../lib/figure/read";
import { readScheme, schemeBox, type SchemeRead } from "../../../../lib/figure/scheme";
import { cornerAt } from "../../../../lib/chem/reactionArrow";
import { arrowPoints } from "../../../../lib/chem/reactionScheme";
import type { ImportedScheme } from "../document";
import { setAtomLabel } from "../../../../lib/pdf/figures";
import { inFormsDrawn } from "../../../../lib/figure/fourBonds";
import { drawingModelOf, drawnBond, heavyLabel, readDrawnLabel, saysChargeTooMuch, structureOf, WHOLE_MOLECULE, type LabelReader } from "../../../../lib/figure/structure";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { abbreviationOf } from "../../../../lib/chem/abbreviations";
import { placedAbbreviation } from "../../../../lib/chem/abbreviationPlace";
import { HELD_NAME, heldName } from "../../../../lib/layout/names";
import { regularised } from "../../../../lib/layout/regularise";
import { sameStereo } from "../chem/engineLayout";
import { keptAsWords, wordsSaid } from "../chem/keptAsWords";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { implicitHydrogens } from "../../../../lib/chem/molecule";
import { atomAs } from "./atomAs";
import { bondAs } from "./readMarks";
import { renumbered } from "./renumbered";
import { overBondedDrawn } from "../../../../lib/chem/molWriter";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { ELEMENTS } from "../../../../lib/chem/elements";
import { labelReading, labelTextOf, readLabel } from "./labelTyping";
import { systemGlyphs } from "./glyphShapes";
import { shapeLetters, sureEnough, type GlyphShape } from "../../../../lib/figure/glyphs";
import type { Atom, Bond, FigureSpot, Model } from "../store/types";
import { labelBoxes, labelledPart } from "./freePlace";
import { captionBox } from "./extent";
import { editorLayoutOptions } from "../layoutOptions";
import type { DrawingStyle } from "../../../../lib/chem/style";

/** A label as drawn read as one typed is: an element with its charge and its mass number (13C), or a group's name - or nothing. */
/**
 * Whether a label written alone is a whole molecule: a reagent or a complex
 * Meno reads it as (H2O, HCl, NaCl, MeOH), or an element whose hydrogens and
 * charge leave it nothing to bond (I-, Na+, OH-, NH3).
 */
export function wholeLabel(label: string): boolean {
  const r = labelReading(label, true);
  if (!r) return false;
  if (r.whole) return true;
  const m = /^(?:H(\d*))?([A-Z][a-z]?)(?:H(\d*))?([+-]*\d*[+-]*)$/.exec(label);
  if (!r.element || !m || m[2] !== r.element) return false;
  const read = readLabel(label, isElementSymbol, true);
  const hs = (s: string | undefined) => (s == null ? 0 : s === "" ? 1 : Number.parseInt(s));
  return read.kind === "element" && implicitHydrogens(read.el, 0, read.charge ?? 0) === hs(m[1]) + hs(m[3]);
}

export const figureLabels: LabelReader = (label) => {
  // (a metal with its ligands not stated - LnPd, MgX - read as written: the metal, in that state - lib/chem/ligandsNotStated)
  if (metalNotStated(label)) return { el: label };
  const reading = labelReading(label, true);
  // (a label of one atom that writes a D on it and takes two bonds or more, CD2, or its mass number after its H, or a D alone: its atoms, as drawn out)
  const heavy = !reading || reading.carrying ? heavyLabel(label) : null;
  if (!reading && !heavy) return null;
  if (heavy) {
    const { el, charge, isotope, deuterium } = heavy;
    return { el, ...(charge ? { charge } : {}), ...(isotope ? { isotope } : {}), ...(deuterium ? { deuterium } : {}) };
  }
  const r = readLabel(label, isElementSymbol, true);
  // (a group's label that is also an element's symbol - Pr, Ac, Ts, Fm, At - is the group, as it is typed: read on as its name, never
  //  as the element, and held as the group where the structure is made, `modelOf` - foundation part 3, B2)
  if (r.kind === "element" && r.el === label && abbreviationOf(label)) return { el: heldName(label) };
  if (r.kind === "element") return { el: r.el, charge: r.charge, ...(r.isotope ? { isotope: r.isotope } : {}) };
  if (r.kind === "charge") return { el: "C", charge: r.charge };
  return { el: label };
};

// (a page's figures take a one-bond structure by its label, read as these read one: lib/pdf/figures)
setAtomLabel((text) => !/^[+\-−]*$/.test(text) && readDrawnLabel(text, figureLabels).read);

export { atomAs } from "./atomAs";
export { bondAs, readMarks } from "./readMarks";

/**
 * The quarter a figure is turned by, its words all outlines: a quarter
 * either way, as a page set sideways is, where its outlines read better
 * as letters so - surely, by how sure - than as they lie; naught where
 * neither does. (Never upside down: turned half round, an H, an O, an N
 * read as themselves still, and a C as a D.)
 */
function quarterOfOutlines(drawn: FigureDrawn, known: readonly GlyphShape[]): number {
  const read = [0, 1, 3].map((q) => {
    const turned = q ? uprightOf(drawn, q).drawn : drawn;
    const shapes = shapesOf(turned);
    return { q, sure: shapeLetters(shapes, figureBond(shapes, []), known).filter(sureEnough).reduce((t, l) => t + l.sure, 0) };
  });
  const best = read.reduce((p, r) => (r.sure > p.sure ? r : p));
  return best.q;
}

/**
 * Whether a figure may draw its letters as shapes, to be read against the
 * system's letters: a path filled in several parts, or curved, or with many
 * corners - an N, an H, drawn of straight lines alone.
 */
export function lettersAsShapes(drawn: FigureDrawn): boolean {
  return drawn.paths.some((p) => p.fill && (p.d.filter((s) => s[0] === "M").length > 1 || p.d.some((s) => s[0] === "C") || p.d.filter((s) => s[0] === "L").length >= 6));
}

/** Why a figure gave no structure: what to say - and, a picture Meno read nothing from, the plugin chosen to read pictures, by name, to offer. */
export type Unread = { none: string; plugin?: string };

/** What is said where marks drawn over a figure's pictures were left out. */
export const MARKS_OVER = "Marks drawn over a picture: not read.";
/** What is said of a chart's lines in a figure: its axes and what is drawn between them, left out. */
export const CHART_OUT = "A chart is drawn there: its lines are read as no bonds.";

/** What a figure gives: its structure, and - a scheme - its arrows, "+" signs and words, in Meno's units, where they stand to it as the figure has them. */
export type FigureResult = { model: Model; scheme?: ImportedScheme; /** Where structures of the figure were left out - an atom with more bonds than it takes, a line alone - what to say of them. */ left?: string };

/** What is said of a single line alone, a bond long, in a figure: it is not read as ethane. */
export const LONE_LINE = "A line standing alone was not read as ethane.";
export const LONE_LINES = "Lines standing alone were not read as ethane.";
/** And of a triple line alone, a bond long: it is not read as ethyne - a sign of equivalence, a separator. */
export const LONE_TRIPLE_LINE = "A triple line standing alone was not read as ethyne.";
export const LONE_TRIPLE_LINES = "Triple lines standing alone were not read as ethyne.";

/**
 * A picture's figure as read made a structure, each atom tied to its place - `spot`: a structure with an atom with more bonds than it
 * takes left out and said, as a figure's is; what is left must hold a bond - a lone atom is no structure read (the ring of a charge
 * read as an O, once its structure is left out). Or why none.
 */
export function pictureResult(read: FigureRead, spot: (x: number, y: number) => FigureSpot, about?: { x: number; y: number }): FigureResult | Unread {
  const model = modelOf(read, spot, about);
  const { kept, left } = withoutOverBonded(model);
  if (!kept.bonds.length) return { none: overBondedWhy(model) ?? "No structure was found in the picture." };
  const said = left ? `${left === 1 ? "A structure of this picture was" : `${left} structures of this picture were`} left out: as read, ${left === 1 ? "an atom has" : "atoms have"} more bonds than ${left === 1 ? "it takes" : "they take"}.` : null;
  return { model: kept, ...(said ? { left: said } : {}) };
}

/**
 * A figure as drawn, read as a scheme (lib/figure/scheme) - upright, where
 * it is set sideways, `back` taking a point of what was read back to where
 * it lies on the page - the one reading `figureFrom` and the structures a
 * page is picked by (./pageStructures) share.
 */
export function schemeDrawn(given: FigureDrawn, known?: readonly GlyphShape[]): { drawn: FigureDrawn; back: (p: { x: number; y: number }) => { x: number; y: number }; read: SchemeRead } {
  const glyphs = known ?? (lettersAsShapes(given) ? systemGlyphs() : []);
  // (a figure set sideways - its words reading down the page, or up it - read turned upright, each atom tied back to where it lies on the page;
  // one whose words are all outlines, no letter written to tell, turned the way most of them read as letters)
  const { drawn, back } = uprightOf(given, given.letters.length || !glyphs.length ? undefined : quarterOfOutlines(given, glyphs));
  return { drawn, back, read: readScheme(drawn, (l) => readDrawnLabel(l, figureLabels).read, glyphs, wholeLabel) };
}

/** The most paths a picture's frame is: its sides, or a rule under it. */
const FRAME_PATHS = 8;
/** How much of a figure's extent its pictures cover, at the least, for the lines about them to be their frame. */
const FRAME_COVER = 0.5;

/**
 * Whether a figure is a picture in a frame: its pictures cover half of what it spans, and the little else drawn is straight
 * lines, level and upright - a rectangle round it, a rule - never a structure's bonds round a picture.
 */
export function framedPicture(drawn: FigureDrawn): boolean {
  if (!drawn.pictures.length || drawn.letters.length || drawn.paths.length > FRAME_PATHS) return false;
  const pts = drawn.paths.flatMap((p) => p.d.flatMap((st): [number, number][] => (st[0] === "Z" ? [] : [[st[1], st[2]]])));
  if (drawn.paths.some((p) => p.d.some((st) => st[0] === "C"))) return false;
  const level = drawn.paths.every((p) => {
    const q = p.d.flatMap((st): [number, number][] => (st[0] === "Z" ? [] : [[st[1], st[2]]]));
    return q.every((v, i) => i === 0 || Math.abs(v[0] - q[i - 1][0]) < 0.01 || Math.abs(v[1] - q[i - 1][1]) < 0.01);
  });
  if (!level) return false;
  const xs = [...pts.map((v) => v[0]), ...drawn.pictures.flatMap((b) => [b[0], b[2]])];
  const ys = [...pts.map((v) => v[1]), ...drawn.pictures.flatMap((b) => [b[1], b[3]])];
  const span = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  const covered = drawn.pictures.reduce((t, b) => t + Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]), 0);
  return span > 0 && covered >= FRAME_COVER * span;
}

/**
 * What a figure as drawn reads as, tied to its PDF's page (`readBox`): its
 * structures, and - a scheme - its arrows, "+" signs and words (lib/figure/
 * scheme), all in Meno's units, a bond as long as Meno draws one, the
 * middle of all of it at naught: each where it stands to the rest as the
 * figure has it (the maintainer, 2026-10-11: the scheme keeps the figure's
 * layout).
 */
export function figureFrom(given: FigureDrawn, sha256: string, page: number, known?: readonly GlyphShape[]): FigureResult | Unread {
  // (a picture in its frame - a journal's cover thumbnail: the frame's four lines are no cyclobutane)
  if (framedPicture(given)) return { none: "This figure is a picture in a frame, not a drawing: there are no lines to read." };
  const { drawn, back, read } = schemeDrawn(given, known);
  if (read.tooMany) return { none: "This looks like a chart or a spectrum: too much is drawn there to read it as a structure." };
  const structure = read.figure.atoms.length > 0 && read.figure.bonds.length > 0;
  // (a single or a triple line alone, a bond long: no ethane, no ethyne - a dash, a minus, a rule, a sign - said)
  const lone = read.figure.left.lines ?? 0;
  const triples = read.figure.left.triples ?? 0;
  const loneSaid = [lone ? (lone === 1 ? LONE_LINE : LONE_LINES) : null, triples ? (triples === 1 ? LONE_TRIPLE_LINE : LONE_TRIPLE_LINES) : null].filter((x) => x).join(" ");
  if (!structure && !read.arrows.length) {
    if (loneSaid) return { none: loneSaid };
    // (all of it marks over its picture: said so, not that it holds no lines)
    if (read.figure.left.marks) return { none: `This figure is a picture with marks drawn over it, no structure. ${MARKS_OVER}` };
    if (read.figure.left.charts) return { none: CHART_OUT };
    return { none: drawn.pictures.length ? "This figure is a picture, not a drawing: there are no lines to read." : "No structure is drawn there." };
  }
  // (one middle and one scale for all of it)
  const box = schemeBox(structure ? read : { ...read, figure: { ...read.figure, atoms: [] } })!;
  const about = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 };
  const model = structure ? modelOf(read.figure, (x, y) => ({ sha256, page, ...back({ x, y }), bond: read.figure.bond }), about) : { atoms: [], bonds: [] };
  // (a structure with an atom with more bonds than it takes is left out, each on its own - the rest of the figure is read - and said)
  const { kept, left } = structure ? withoutOverBonded(model) : { kept: model, left: 0 };
  if (structure && !kept.atoms.length) return { none: overBondedWhy(model)! };
  const scheme = schemeOf(read, about);
  const over = left ? `${left === 1 ? "A structure of this figure was" : `${left} structures of this figure were`} left out: as read, ${left === 1 ? "an atom has" : "atoms have"} more bonds than ${left === 1 ? "it takes" : "they take"}.` : null;
  // (what is drawn over its pictures - a 3D model's distances, its numbers - left out: said)
  const said = [over, read.figure.left.marks ? MARKS_OVER : null, read.figure.left.charts ? CHART_OUT : null, loneSaid].filter((x) => x).join(" ") || null;
  return { model: kept, ...(scheme ? { scheme } : {}), ...(said ? { left: said } : {}) };
}

/**
 * A scheme's arrows, "+" signs and words in Meno's units - the page's
 * points made a bond as long as Meno draws one, `about` at naught, the
 * page's y turned up - each arrow as the kind it was read as, its words
 * over it; none, where it has none.
 */
export function schemeOf(read: SchemeRead, about: { x: number; y: number }): ImportedScheme | null {
  if (!read.arrows.length && !read.pluses.length && !read.words.length) return null;
  // (at the scale its structures are taken at: lib/figure/structure `drawnBond`)
  const bond = read.figure.atoms.length ? drawnBond(read.figure) : read.bond;
  const k = bond ? NOMINAL_BOND_LENGTH / bond : 1;
  const to = (p: { x: number; y: number }) => ({ x: (p.x - about.x) * k, y: -(p.y - about.y) * k });
  const arrows = read.arrows.map((a) => {
    const from = to(a.tail);
    const end = to(a.point);
    const corners = a.corners.map((c) => cornerAt(from, end, to(c)));
    return {
      x: (from.x + end.x) / 2,
      y: (from.y + end.y) / 2,
      angle: Math.atan2(end.y - from.y, end.x - from.x),
      length: Math.hypot(end.x - from.x, end.y - from.y),
      ...a.form,
      ...(corners.length ? { corners } : {}),
      ...(a.color ? { color: a.color } : {}),
    };
  });
  const captions = read.words.map((w) => ({
    ...to({ x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2 }),
    text: w.text,
    ...(w.marks.length ? { marks: w.marks } : {}),
    ...(w.align ? { align: w.align } : {}),
    ...(w.arrow != null ? { arrowAt: w.arrow } : {}),
  }));
  return { arrows, pluses: read.pluses.map(to), captions };
}

/** A figure read made a structure in Meno's units, each atom tied to its place in the figure (`spot`) - its middle at naught, or `about`. */
export function modelOf(read: FigureRead, spot: (x: number, y: number) => FigureSpot, about?: { x: number; y: number }): Model {
  const s = structureOf(read, figureLabels, about);
  const atoms: Atom[] = s.atoms.map((a, i) => ({
    id: i + 1,
    x: a.x,
    y: a.y,
    r: 0.9,
    el: a.el,
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.isotope ? { isotope: a.isotope } : {}),
    ...(a.radical ? { radical: a.radical } : {}),
    // (a cage in perspective: its depth, and which atoms the drawing itself shows as centres, as a cage Meno draws holds them)
    ...(a.z != null ? { z: a.z } : {}),
    ...(a.centre ? { stereoCentre: true } : {}),
    // (a repeat unit's copy where the figure draws the unit it copies)
    seen: spot(read.atoms[a.of ?? i].x, read.atoms[a.of ?? i].y),
  }));
  // (a repeat unit read so many times kept a multiple group: its count, its first unit the paradigm - written so to a file)
  const groups = [...new Set(s.atoms.flatMap((a) => (a.multiple ? [a.multiple.group] : [])))];
  s.atoms.forEach((a, i) => {
    if (!a.multiple) return;
    const id = s.atoms.length + s.bonds.length + groups.indexOf(a.multiple.group) + 1;
    atoms[i].sgroups = [{ id, type: "MUL", multiplier: a.multiple.n, ...(a.multiple.paradigm ? { paradigm: true } : {}) }];
  });
  // (each bond as the reader of a structure's stereochemistry takes it - the figure's own note asked of the same: lib/figure/structure
  //  `drawingModelOf` - a wedge narrow where the figure has it, a bold bond bold, even hashes a hashed line, a dative bond's arrow)
  const bonds: Bond[] = drawingModelOf(s).bonds;
  // (made regular, its arrangement kept - its rings and chains where and as they go, at the style's bond and angles: lib/layout/
  // regularise - where that shows the stereochemistry it is drawn with, and moves nothing far; else as drawn)
  const drawn = { atoms: atoms.map((a) => ({ ...a })), bonds };
  const lines = s.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order, ...(b.stereo === "up" || b.stereo === "down" ? { stereo: true } : {}) }));
  const regular = regularised(
    s.atoms.map((a) => ({ x: a.x, y: a.y, el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.unsure ? { unsure: true } : {}) })),
    lines,
    NOMINAL_BOND_LENGTH,
  );
  // (a molecule with a ring in perspective, its near edge marked - a Haworth ring - is kept as drawn, as one with a chair is: made a regular
  //  hexagon, its groups would be up and down of nothing)
  const inView = new Set(bonds.filter((b) => b.display === "wedge").map((b) => b.a));
  for (const i of inView) for (const b of bonds) if (b.a === i || b.b === i) inView.add(b.a === i ? b.b : b.a);
  regular?.forEach((_, i) => inView.has(i + 1) && (regular[i] = { x: s.atoms[i].x, y: s.atoms[i].y }));
  // (its atoms of four bonds in the form each is drawn in - a fan is never made a cross: lib/figure/fourBonds)
  for (const places of regular ? [inFormsDrawn(regular, s.atoms, lines, NOMINAL_BOND_LENGTH), regular] : []) {
    const made = { atoms: atoms.map((a, i) => ({ ...a, x: places[i].x, y: places[i].y })), bonds };
    if (!sameStereo(drawn, made)) continue;
    made.atoms.forEach((a, i) => (atoms[i] = a));
    break;
  }
  // (a group's label read as its name - Pr, propyl's - made the group it is, held as a typed one is: document `groupHeldAt`)
  atoms.forEach((a, i) => {
    if (!a.el.endsWith(HELD_NAME)) return;
    const label = a.el.slice(0, -HELD_NAME.length);
    const bond = bonds.find((b) => b.a === a.id || b.b === a.id);
    const other = bond ? atoms[(bond.a === a.id ? bond.b : bond.a) - 1] : undefined;
    const toward = other ? { x: other.x - a.x, y: other.y - a.y } : null;
    const held = placedAbbreviation(label, toward, NOMINAL_BOND_LENGTH);
    atoms[i] = { ...a, el: label, ...(held ? { abbrev: { ...held, ...(toward ? { toward } : {}) } } : {}) };
  });
  s.atoms.forEach((a, i) => {
    // (a compound's label - MeOH - is no part of a structure, and CHOH is one only between two bonds: lib/chem/labelOnBonds)
    const words = keptAsWords({ atoms, bonds }, atoms[i].id);
    // (said once: of a compound as the reader of figures says it, of any other as the page does)
    const whole = (t: string) => t.endsWith(WHOLE_MOLECULE);
    const said = a.unsure ?? [];
    const all = !words || words === "nothing" || (words === "compound" && said.some(whole)) ? said : [...said.filter((t) => !whole(t)), wordsSaid(labelTextOf(atoms[i]), words)];
    if (all.length) atoms[i].unsure = { said: all, as: atomAs(atoms[i], bonds) };
  });
  s.bonds.forEach((b, i) => {
    if (b.unsure) bonds[i].unsure = { said: b.unsure, as: bondAs(bonds[i]) };
  });
  // (and, written out as a file has it - its labels' atoms and all - an atom with more bonds than it takes, not yet said: said,
  // so that no structure whose valence is broken is ever put down looking sure)
  for (const id of overBondedDrawn({ atoms, bonds }).keys()) {
    const a = atoms[id - 1];
    if (a.unsure) continue;
    const name = a.el === "C" ? "a carbon" : (ELEMENT_NAMES.get(a.el) ?? null);
    a.unsure = { said: [name ? `More bonds meet here than ${name} has.` : `"${a.el}" written out has an atom with more bonds than it takes.`], as: atomAs(a, bonds) };
  }
  return { atoms, bonds };
}

const ELEMENT_NAMES = new Map(ELEMENTS.map((e) => [e.symbol, e.name]));

/** The atoms of a structure read that have more bonds than they take, written out as a file has it - not a charge alone: an atom's charge no atom carries is said by the atom, and is no valence (a page's "S188−" taken for a sulfur). */
function overBondedAtoms(model: Model): Set<number> {
  return new Set([...overBondedDrawn(model).keys()].filter((id) => !model.atoms.find((x) => x.id === id)?.unsure?.said.some(saysChargeTooMuch)));
}

/**
 * Why a structure read is not taken: it has an atom with more bonds than it takes - a bold double bond of a perspective drawing read as a
 * triple bond, a line twice (the maintainer, 2026-11-13: a read that breaks valence is refused, and says why, never put down). None where
 * no atom has. As read: a drawing can itself show five bonds (a transition state's forming bond), which Meno does not take as one.
 */
export function overBondedWhy(model: Model): string | null {
  const over = overBondedAtoms(model);
  if (!over.size) return null;
  const a = model.atoms.find((x) => over.has(x.id))!;
  const name = a.el === "C" ? "a carbon" : (ELEMENT_NAMES.get(a.el) ?? `"${a.el}"`);
  return `As read, more bonds meet at ${name} than it takes${over.size > 1 ? `, and at ${over.size - 1} more` : ""}: none of it is taken.`;
}

/** A figure's atoms and bonds without its structures that have an atom with more bonds than it takes, each structure on its own, and how many it left out. */
export function withoutOverBonded(model: Model): { kept: Model; left: number } {
  const over = overBondedAtoms(model);
  if (!over.size) return { kept: model, left: 0 };
  const groups = structuresOf(model.atoms, model.bonds);
  const bad = groups.filter((g) => g.some((i) => over.has(model.atoms[i].id)));
  const drop = new Set(bad.flat().map((i) => model.atoms[i].id));
  const atoms = model.atoms.filter((a) => !drop.has(a.id));
  const bonds = model.bonds.filter((b) => !drop.has(b.a) && !drop.has(b.b));
  // (numbered again, from 1)
  const kept: Model = { ...model, ...renumbered({ atoms, bonds }, { id: 1, joined: 1, stack: 1 }).model };
  return { kept, left: bad.length };
}

type Region = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Region, b: Region) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The points a figure read stands on: its atoms, its arrows' ends and corners, its "+" signs, and its words' middles - each word taken half a bond wider all round. */
function pointsOf(read: FigureResult): { x: number; y: number }[] {
  const pad = NOMINAL_BOND_LENGTH / 2;
  return [
    ...read.model.atoms,
    ...(read.scheme?.arrows ?? []).flatMap((a) => arrowPoints(a)),
    ...(read.scheme?.pluses ?? []),
    ...(read.scheme?.captions ?? []).flatMap((c) => [
      { x: c.x - pad, y: c.y - pad },
      { x: c.x + pad, y: c.y + pad },
    ]),
  ];
}

/**
 * A figure read moved to lie beside what it was read from - its left edge
 * two bonds past the region's right, its top level with the region's -
 * and on to the right until it is clear of what is `taken`: its structure
 * and its scheme together, as they stand to each other, measured as
 * `regionOf` measures it.
 */
export function placedBeside(read: FigureResult, region: Region, taken: readonly Region[], style?: DrawingStyle): FigureResult {
  const room = regionOf(read, style);
  if (!room) return read;
  const pad = 0.5 * NOMINAL_BOND_LENGTH;
  const w = room.x1 - room.x0;
  const h = room.y1 - room.y0;
  const gap = 2 * NOMINAL_BOND_LENGTH;
  let x0 = region.x1 + gap;
  const top = region.y1;
  for (let n = 0; n < 200; n++) {
    const here = { x0: x0 - pad, x1: x0 + w + pad, y0: top - h - pad, y1: top + pad };
    const hit = taken.filter((t) => overlaps(here, t));
    if (!hit.length) break;
    x0 = Math.max(...hit.map((t) => t.x1)) + gap;
  }
  const dx = x0 - room.x0;
  const dy = top - room.y1;
  const by = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
  const scheme = read.scheme && {
    ...read.scheme,
    arrows: (read.scheme.arrows ?? []).map(by),
    pluses: (read.scheme.pluses ?? []).map(by),
    captions: (read.scheme.captions ?? []).map(by),
  };
  return { model: { ...read.model, atoms: read.model.atoms.map(by) }, ...(scheme ? { scheme } : {}) };
}

/**
 * Where on the page a figure read stands: the box round all of it, half a
 * bond wider all round - and, given the drawing's style, its labels as far
 * as the layout sets them and its words as far as they are set, as the page
 * measures what lies on it (./freePlace `labelBoxes`, ./extent `captionBox`).
 */
export function regionOf(read: FigureResult, style?: DrawingStyle): Region | null {
  const pts = pointsOf(read);
  if (!pts.length) return null;
  const boxes = style
    ? [...labelBoxes(labelledPart(read.model), style), ...(read.scheme?.captions ?? []).map((c) => captionBox(c, editorLayoutOptions(style)))]
    : [];
  const xs = [...pts.map((a) => a.x), ...boxes.flatMap((b) => [b.x0, b.x1])];
  const ys = [...pts.map((a) => a.y), ...boxes.flatMap((b) => [b.y0, b.y1])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Where an atom was drawn in a figure, if it was read from one. */
export function spotOf(model: Model, id: number | null): FigureSpot | null {
  if (id == null) return null;
  return model.atoms.find((a) => a.id === id)?.seen ?? null;
}

/** The atom read from a figure whose place there is nearest a point of a PDF's page - in points from its top left - or of a picture, in its pixels (`page` none), near enough to be it: within a third of the figure's bond. */
export function atomAtSpot(model: Model, sha256: string, page: number | undefined, x: number, y: number): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (const a of model.atoms) {
    const s = a.seen;
    if (!s || s.sha256 !== sha256 || s.page !== page) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD && d < s.bond / 3) {
      best = a.id;
      bestD = d;
    }
  }
  return best;
}
