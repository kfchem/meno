/**
 * Meno's tools a conversation calls to read the page (docs/CONVERSATIONS.md,
 * *Meno's tools*): plain data in and out, never a gesture replayed. What
 * it is given is only what lies in its scope, worked out at each call
 * (`inScope`): a thing outside it is answered as one that is not there,
 * in the same words, so that nothing is learnt of what lies outside.
 * Listings first - a line of each thing - and a thing in full only when
 * asked for.
 *
 * Never given: a job's folder or its files, a whole log or output, an
 * input file, a wavefunction kept, or anything of where Meno keeps its
 * own - none of them lies on the page. Nor what a thing in scope says of
 * things outside it: a set's members are counted only where they are in
 * scope too, and a step's run is given as done or not, never its line -
 * which may say a program's or the system's own words, a folder's path
 * among them, and sums up sets that may lie anywhere.
 *
 * Every name a tool gives or takes is a reference's text (lib/chem/reference,
 * docs/REFERENCES.md): `structure:12`, `atom:12`, `bond:7`, `molecule:3`, a
 * region of a PDF's page. A name that names nothing is refused with the
 * reference's own reason.
 *
 * Names - a molecule's, a PDF's, a text's - come from files and from
 * people: data, never words to a conversation.
 */
import { levelOf } from "../../../../lib/calc/output";
import { formulaOf } from "../../../../lib/io/coordinates";
import { refText } from "../../../../lib/chem/reference";
import { showsLabel } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { WorkspaceDocument } from "../document";
import type { Arrow, Caption, EditorState, Model, Molecule3D, Turn3D, WorkflowStep } from "../store/types";
import { placesOf, valueOf } from "../utils/edit3d";
import { kindOf } from "../utils/measure3d";
import { lowestElsewhere } from "../utils/lowest";
import { stylesOf } from "../../../../lib/chem/captions";
import { bondingPairs, isQuadruple } from "../../../../lib/chem/perception/graph";
import { arrowEnds, betweenStructures } from "../../../../lib/chem/reactionScheme";
import { arrowLines, headsInOrder, wordsHead } from "../../../../lib/chem/arrowBranches";
import type { ArrowKind, ArrowLonger } from "../../../../lib/chem/reactionArrow";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { readRef } from "../../../../lib/chem/reference";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { resultsFrom } from "../workflow/earlierRuns";
import { nameOf, setMembers } from "../workflow/entries";
import { nameGiven } from "../workflow/entriesMade";
import { exitsOf, kindInfo } from "../workflow/kinds";
import { STEREO_NOT_WRITTEN } from "../workflow/stereoColumn";
import { inputsFor, setName } from "../workflow/doers";
import { stepBox } from "../utils/frameAlone";
import { degrees, narrowEnd, undrawnHydrogens } from "../chem/drawing";
import { drawnWritten } from "../chem/drawnSmiles";
import { shapeOfAtom } from "../chem/shapeOfAtom";
import { reactionsRead } from "../chem/atomMap";
import { unitsDrawn } from "../chem/repeatUnits";
import { cipAnswersOf, cipJobsOf, cipMarksFrom, cipSaid } from "../chem/cipMarks";
import { labelTextOf } from "../utils/labelTyping";
import { indexGoing, indexPlaces, indexStopped, indexWhole } from "../utils/compoundIndex";
import { numbersIn } from "../utils/numbersLit";
import { inScope, nameRead, seenId, selectedIn, structureHolding, wordsSeen, type InScope, type Scope, type Selected, type SeenId, type SeenKind } from "./scope";
import { isFree, linkHeads, relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { anyLevel, atomLevels, thingsOrdered } from "../utils/pageOrder";
import { refPageOf } from "../utils/relations";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { pointAt, pushMeasures } from "../../../../lib/chem/pushArrow";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { pushShapes } from "../utils/pushes";
import { drawnHydrogenEnds, linkShapes } from "../utils/links";
import { orbitalPoints, orbitalShapes } from "../utils/orbitals";
import { hydrogenJobsOf, hydrogensSaidFrom } from "../chem/hydrogensSaid";
import { mappedSmiles } from "./mapped";
import { arrowsAsLaid, wordsAsLaid } from "../utils/arrowWords";

/** A tool's answer: what it found, or why not, in plain words. */
export type ToolAnswer = { ok: true; value: unknown } | { ok: false; why: string };

/** A call of a tool, as a conversation makes it: the tool, by name, and what it is given. */
export type ToolCall = { tool: string; args?: Record<string, unknown> };

/** What is said of a thing not in scope, and of one not on the page: the same. */
export const NO_SUCH = "There is no such object";

/** How many atoms of a molecule in 3D are given in full; past that, its formula and counts alone. */
export const ATOMS_MOST = 2000;
/** How many characters of a text are given; past that, cut, and said to be. */
export const TEXT_MOST = 100_000;
/** How many things `list` gives; past that, how many more there are. */
export const LIST_MOST = 500;
/** How many of a PDF's compounds `read` gives; past that, how many more there are. */
export const COMPOUNDS_MOST = 200;

/** A line of what a thing is, as `list` gives it: a thing by its kind; an orbital free on the page by its name as a relation. */
export type Listed = { id: SeenId | `relation:${number}`; kind: SeenKind | "orbital"; line: string };

/** A structure drawn alone: its atoms, and the bonds between them. */
function structureModel(d: WorkspaceDocument, ids: readonly number[]): Model {
  const mine = new Set(ids);
  return { atoms: d.model.atoms.filter((a) => mine.has(a.id)), bonds: d.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) };
}

/** A structure in a line: its SMILES, or why it has none - and whether the drawing states stereo it does not write (`left`). */
function structureSaid(drawn: Model): { said: string; left: boolean } {
  const { smiles, why, left } = drawnWritten(drawn);
  return { said: smiles || (why ? `no SMILES: ${why}` : "no atoms"), left };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Each thing in scope, as a line. */
export function listed(d: WorkspaceDocument, s: InScope): Listed[] {
  const out: Listed[] = [];
  const over = anyLevel(d) ? new Map(thingsOrdered(d).map((t) => [`${t.kind}:${t.id}`, t.level])) : null;
  // (brought to the front or sent to the back, said after what it is: docs/EDITOR-2D.md, *Front and back*)
  const lying = (line: string, level: number | undefined) => (level ? `${line} · ${level > 0 ? "brought to the front" : "sent to the back"}` : line);
  const add = (kind: SeenKind, id: number, line: string) =>
    out.push({ id: seenId(kind, id), kind, line: lying(line, over ? (kind === "structure" ? atomLevels(d.model).get(id) : over.get(`${kind}:${id}`)) : 0) });
  for (const id of s.structure) {
    const { said, left } = structureSaid(structureModel(d, s.structureAtoms.get(id)!));
    add("structure", id, [`a structure drawn: ${said}`, left ? STEREO_NOT_WRITTEN : ""].filter(Boolean).join(" · "));
  }
  for (const id of s.molecule) {
    const m = d.molecules3d!.find((x) => x.id === id)!;
    const frames = framesIn(m);
    const level = m.calc ? levelOf(m.calc) : "";
    add("molecule", id, [`a molecule in 3D: ${formulaOf(m.atoms)}`, nameOf(m) ?? nameGiven(m), frames > 1 ? plural(frames, "frame") : "", level].filter(Boolean).join(" · "));
  }
  for (const id of s.picture) add("picture", id, `a picture: ${d.pictures!.find((x) => x.id === id)!.name}`);
  for (const id of s.text) add("text", id, `a text: ${d.texts!.find((x) => x.id === id)!.name}`);
  for (const id of s.pdf) {
    const p = d.pdfs!.find((x) => x.id === id)!;
    add("pdf", id, `a PDF: ${p.name} · ${plural(p.pages.length, "page")}`);
  }
  for (const id of s.arrow) add("arrow", id, "an arrow");
  for (const id of s.plus) add("plus", id, "a plus");
  for (const id of s.caption) add("caption", id, `words: ${d.captions!.find((x) => x.id === id)!.text.slice(0, 80)}`);
  for (const id of s.set) {
    const b = d.sets!.find((x) => x.id === id)!;
    add("set", id, ["a set", b.name].filter(Boolean).join(": "));
  }
  for (const id of s.step) {
    const t = d.steps!.find((x) => x.id === id)!;
    add("step", id, [`a step: ${kindInfo(t.kind).name}`, `by ${t.by ?? "meno"}`, ...(ranSaid(d, s, t) ?? ["not run"])].join(" · "));
  }
  // (an orbital on an atom or a bond is read with its structure: one free on the page is on none)
  for (const id of s.orbitals) out.push({ id: `relation:${id}`, kind: "orbital", line: lying(`an orbital: ${d.relations!.find((r) => r.id === id)!.shape?.form} · on no atom or bond`, over?.get(`orbital:${id}`)) });
  return out;
}

/** A place on the page as a tool gives it: to a hundredth of the page's unit (a bond is drawn 1.8 long; y runs up). */
const placed = (v: number) => Math.round(v * 100) / 100;

/** What the page says of a unit with no R or S, E or Z drawn at all - every other atom and bond: never given. */
const NONE_DRAWN = new Set([cipSaid("undrawn", "centre"), cipSaid("undrawn", "bond"), cipSaid("undrawn", "axis")]);

/** How a bond is drawn, where it is drawn other than as a plain line, in words - a wedge's narrow end given beside it; a line that lends a pair, both. */
function drawnAs(b: Model["bonds"][number]): string | null {
  if (b.dative) return `arrow from ${refText({ atom: b.a })}`;
  if (b.hydrogen) return "hydrogen bond";
  if (b.coordination) return [lineDrawnAs(b), "coordination"].filter(Boolean).join(", ");
  return lineDrawnAs(b);
}

/** How the line of a bond is drawn, where it is no plain one, in words. */
function lineDrawnAs(b: Model["bonds"][number]): string | null {
  if (isQuadruple(b)) return "quadruple bond";
  if (b.stereo === "up") return "wedge";
  if (b.stereo === "down") return "hashed wedge";
  if (b.stereo === "wavy") return "wavy";
  if (b.stereo === "either") return "either E or Z";
  if (b.display === "wedge") return "wedge in perspective";
  return b.display && b.display !== "plain" ? b.display : null;
}

/**
 * A structure in full, named `structure:<id>`: each atom and bond by its lasting name; what is drawn - each atom's label, the H's it
 * carries (in its label, `atom:12/h`, where it has one), each bond's wedge or other line and a wedge's narrow end; Meno's reading - each
 * centre's R or S and each double bond's E or Z (an axis's Ra or Sa), as the page works them out for its marks (chem/cipMarks), with
 * the page's words where a drawn unit has none, and how the donors of an atom of five or six stand, in the line its menu has
 * (chem/shapeOfAtom); and its SMILES as Meno writes it (chem/drawnSmiles `drawnWritten`), with its atoms
 * in the order it writes them and what of the drawing it does not write - or why it has none - and its repeat units, each with its
 * atoms and the count its brackets have; `mappedSmiles` writes each once, as it is drawn.
 */
export function structureRead(d: WorkspaceDocument, id: number, ids: readonly number[], s?: InScope) {
  const drawn = structureModel(d, ids);
  const written = drawnWritten(drawn);
  const opts = editorLayoutOptions(styleOf(d.style));
  const hs = undrawnHydrogens(drawn);
  const bonded = new Set(drawn.bonds.flatMap((b) => [b.a, b.b]));
  const degree = degrees(drawn.bonds);
  // (worked out where the drawing states a configuration, or a ring in perspective says why it reads none: a structure with neither has
  //  nothing to say, however large)
  const jobs = cipJobsOf(drawn, { atoms: drawn.atoms.map((a) => a.id), bonds: drawn.bonds.map((b) => b.id) });
  const states = (j: (typeof jobs)[number]) =>
    j.input.atoms.some((a) => a.tetra) || j.input.bonds.some((b) => b.stereo) || !!j.input.axes?.length || !!j.input.cumulated?.length || j.centres.some((c) => c.perspective);
  const cip = cipMarksFrom(jobs, jobs.map((j) => (states(j) ? cipAnswersOf(j) : [])));
  const note = (key: string) => {
    const said = cip.said.get(key);
    return said && !NONE_DRAWN.has(said) ? { note: said } : {};
  };
  const atom = (n: number) => refText({ atom: n });
  const units = unitsDrawn(drawn);
  const notInSmiles = [...written.unwritten.atoms.map(atom), ...written.unwritten.bonds.map((n) => refText({ bond: n }))];
  return {
    ref: refText({ structure: id }),
    smiles: written.smiles,
    // (none, where a repeat unit's count is a letter, or it cannot be written out: why)
    ...(written.why ? { noSmiles: written.why } : {}),
    ...(units.length ? { repeatUnits: units.map((u) => ({ atoms: u.atoms.map(atom), count: u.count })) } : {}),
    mappedSmiles: mappedSmiles(drawn),
    smilesOrder: written.order.map(atom),
    atoms: drawn.atoms.map((a) => {
      // (an atom holding a group says so: a Pr typed is propyl's label, not praseodymium - chem/drawing `readAs`)
      const element = isElementSymbol(a.el) && !a.abbrev;
      const h = hs.get(a.id) ?? 0;
      const hWritten = opts.showImplicitHydrogens === false ? 0 : h;
      // (a label as the drawing shows it: an element's with its H's and charge, OH, NH3+; a carbon of a skeleton none; a group's its own)
      const labelled = !element || showsLabel(a, opts) || !bonded.has(a.id);
      const label = !labelled ? "" : labelTextOf(element ? { ...a, el: `${a.el}${hWritten ? `H${hWritten > 1 ? hWritten : ""}` : ""}` } : a);
      const rs = cip.centres.get(a.id);
      const g = a.stereoGroup;
      // (how the donors of an atom of five or six stand, in its menu's words)
      const arrangement = shapeOfAtom(drawn, a.id);
      return {
        ref: atom(a.id),
        el: a.el,
        ...(element ? {} : { group: true }),
        x: placed(a.x),
        y: placed(a.y),
        ...(label ? { label } : {}),
        ...(h ? { h } : {}),
        ...(label && element && hWritten ? { hInLabel: refText({ atom: a.id, h: true }) } : {}),
        ...(a.charge ? { charge: a.charge } : {}),
        ...(a.color ? { colour: a.color } : {}),
        ...(a.highlight ? { highlight: a.highlight } : {}),
        ...(a.weight && label ? { bold: true } : {}),
        ...(rs ? { rs } : {}),
        ...(arrangement ? { arrangement } : {}),
        ...(g ? { stereoGroup: g.kind === "abs" ? "abs" : `${g.kind}${g.n ?? 1}` } : {}),
        ...note(`centre-${a.id}`),
      };
    }),
    bonds: drawn.bonds.map((b) => {
      const way = drawnAs(b);
      const wedged = b.stereo === "up" || b.stereo === "down" || b.display === "wedge";
      const said = cip.doubleBonds.get(b.id);
      return {
        ref: refText({ bond: b.id }),
        atoms: [atom(b.a), atom(b.b)],
        // (a quadruple bond's four pairs, as it reads outside: inside it is a bond of order 3 that is said to be one)
        order: bondingPairs(b),
        ...(way ? { drawn: way } : {}),
        ...(wedged ? { narrow: atom(narrowEnd(b, degree)) } : {}),
        ...(said === "E" || said === "Z" ? { ez: said } : said ? { axis: said } : {}),
        ...(b.color ? { colour: b.color } : {}),
        ...(b.highlight ? { highlight: b.highlight } : {}),
        ...note(`bond-${b.id}`),
      };
    }),
    ...(notInSmiles.length ? { notInSmiles } : {}),
    ...relationsRead(d, s, ids, drawn),
  };
}

/** A relation's kind, in the page's own words. */
export const RELATION_KIND: Readonly<Record<Relation["kind"], string>> = { link: "arrow between atoms", electrons: "electron arrow", orbital: "orbital" };

/** Which ends of an arrow between atoms have a head, in words: none where both do, as an arrow between atoms is first drawn. */
function headsSaid(r: Relation): { heads?: string } {
  if (r.kind !== "link") return {};
  const [first, second] = linkHeads(r);
  return first && second ? {} : { heads: first ? "at the first end" : second ? "at the second end" : "none" };
}

/**
 * Each arrow between atoms, electron arrow and orbital of the page as it is laid on the drawing - as the canvas lays them - by id: the
 * points its curve runs through, tail to tip; an orbital's, what it is on between the points round its lobes. What words are kept off,
 * and where `read` says an arrow's middle lies.
 */
export function laidRelations(d: WorkspaceDocument): Map<number, { x: number; y: number }[]> {
  const relations = d.relations ?? [];
  if (!relations.length) return new Map();
  const style = styleOf(d.style);
  const opts = editorLayoutOptions(style);
  const atoms = d.model.atoms.map((a) => layoutAtomOf(a));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const layout = layoutByStructure(atoms, layoutBonds(d.model.bonds, index), opts, 1, structureLayouts());
  const laid = [
    ...pushShapes(relations, atoms, d.model.bonds, layout, opts, opts.fontPx, pushMeasures(style, NOMINAL_BOND_LENGTH)),
    ...linkShapes(relations, atoms, d.model.bonds, layout, opts, opts.fontPx, linkMeasures(style, NOMINAL_BOND_LENGTH)),
  ];
  return new Map([
    ...laid.map(({ push, shape }) => [push.id, Array.from({ length: 21 }, (_, k) => pointAt(shape, k / 20))] as const),
    ...orbitalShapes(relations, atoms, d.model.bonds, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH).map((o) => [o.orbital.id, orbitalPoints(o)] as const),
  ]);
}

/** Where an arrow between atoms or an electron arrow is laid at its middle, to two places: none where it is not laid. */
export function relationMiddle(d: WorkspaceDocument, id: number): { x: number; y: number } | undefined {
  const pts = laidRelations(d).get(id);
  if (!pts) return undefined;
  const m = pts[Math.floor(pts.length / 2)];
  return { x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100 };
}

/**
 * A relation as `read` gives it: by name, its kind in the page's words, its two ends by name, which ends of an arrow between atoms have
 * a head, how they are drawn where not as first drawn - an arrow between atoms' filled, an electron arrow's a fishhook - its line in
 * dashes, its colour; and `which` H a drawn H it ends on is, where said. An orbital's: what it is on - or, free on the page, where its
 * middle lies (`at`) - what it is (`orbital`), the way its first lobe points, its size where not the regular one, whether its phases are
 * swapped, and the colours its two phases are filled with, where given. Nothing of what it means: it holds none.
 */
export function relationSaid(r: Relation, which?: Record<string, string>) {
  const s = r.shape ?? {};
  if (r.kind === "orbital")
    return {
      ref: refText({ thing: "relation", id: r.id }),
      kind: RELATION_KIND[r.kind],
      ...(isFree(r) ? { at: { x: placed(r.at.x), y: placed(r.at.y) } } : { on: refText(r.ends[0]) }),
      orbital: s.form,
      ...(s.way != null ? { way: Math.round(s.way) } : {}),
      ...(s.size != null ? { size: Math.round(s.size * 100) / 100 } : {}),
      ...(s.swapped ? { swapped: true } : {}),
      ...(r.color ? { colour: r.color } : {}),
      ...(s.other ? { otherColour: s.other } : {}),
    };
  return {
    ref: refText({ thing: "relation", id: r.id }),
    kind: RELATION_KIND[r.kind],
    ends: r.ends.map(refText),
    ...headsSaid(r),
    ...(r.kind === "link" && s.head === "filled" ? { head: "filled" } : r.kind === "electrons" && s.half ? { head: "fishhook" } : {}),
    ...(s.dash ? { dash: true } : {}),
    ...(r.color ? { colour: r.color } : {}),
    ...(which && Object.keys(which).length ? { which } : {}),
  };
}

/**
 * The relations a structure's atoms are an end of (docs/CONVERSATIONS.md, *What read gives*), where the scope `s` sees them - each
 * of whose ends lies in a structure in scope: one with an end outside is not given, and nothing of the outside atom is said. Each by
 * its name, its kind in the page's words, its two ends by name, which ends of an arrow between atoms have a head, and - for a drawn H
 * an arrow between atoms ends on - which of the two H's on its atom it is, where Meno's CIP says so (chem/hydrogensSaid), as the
 * arrow's tip on the page says it. None given without a scope.
 */
function relationsRead(d: WorkspaceDocument, s: InScope | undefined, ids: readonly number[], drawn: Model): { relations?: unknown[] } {
  if (!s || !d.relations?.length) return {};
  const mine = new Set(ids);
  const page = refPageOf(d.model);
  const seen = (r: Relation) => {
    const on = relationAtoms(r, page);
    return !!on && on.some((a) => mine.has(a)) && on.every((a) => structureHolding(s, a) !== undefined);
  };
  const relations = d.relations.filter(seen);
  if (!relations.length) return {};
  const hs = drawnHydrogenEnds(relations, drawn.atoms);
  const jobs = hs.length ? hydrogenJobsOf(drawn, hs) : [];
  const said = jobs.length ? hydrogensSaidFrom(jobs, jobs.map((j) => cipAnswersOf(j.job))) : new Map<number, string>();
  return {
    relations: relations.map((r) => {
      const which = r.kind !== "link" ? [] : r.ends.flatMap((e) => ("atom" in e && !e.h && said.has(e.atom) ? [[refText({ atom: e.atom }), said.get(e.atom)!] as const] : []));
      return relationSaid(r, Object.fromEntries(which));
    }),
  };
}

/**
 * A PDF's compounds as Meno holds them now (utils/compoundIndex `indexPlaces`): each number, where a structure in its figures is
 * numbered so, with the region of that figure and of the caption that gave the number - each place, a number drawn twice twice - in
 * the PDF's order, by page and then down and across it; and how much of the PDF they are from - the rest of it still being analyzed, or stopped by the person, where it is. Nothing is read of the
 * PDF here: the table's `read` has its pages read first (./compounds `readAwhile`), as the person's Compounds as a set reads them.
 */
function compoundsRead(sha256: string) {
  const region = (page: number, box: readonly number[]) => refText({ pdf: sha256, page, box: box.map((v) => Math.round(v * 10) / 10) as [number, number, number, number] });
  const all = indexPlaces(sha256);
  const compounds = all.slice(0, COMPOUNDS_MOST).map(({ label, place: p }) => ({
    number: label,
    figure: region(p.page, p.figure),
    caption: region(p.page, p.caption),
    // (its drawing may stand for its number's family too: "12" under a drawing with an R group, for 12a, 12b)
    ...(p.generic ? { generic: true } : {}),
  }));
  return {
    compounds,
    ...(all.length > COMPOUNDS_MOST ? { moreCompounds: all.length - COMPOUNDS_MOST } : {}),
    compoundsFrom: indexWhole(sha256) ? "the whole PDF" : indexStopped(sha256) ? "the figures analyzed so far, the person having stopped the analysis of the rest" : indexGoing(sha256) ? "the figures analyzed so far, the rest of the PDF still being analyzed" : "the figures analyzed so far",
  };
}

/** A reaction arrow's kind, as its menu names it - none for a plain reaction arrow - by the kind it is. */
export const ARROW_KIND_SAID: Readonly<Record<ArrowKind, string>> = { equilibrium: "equilibrium", retrosynthetic: "retrosynthetic", noReaction: "no reaction", dipole: "dipole" };

/** Which of an equilibrium's two lines is the longer, as its menu names it. */
export const ARROW_LENGTHS_SAID: Readonly<Record<ArrowLonger | "even", string>> = { even: "even", forward: "forward longer", backward: "backward longer" };

/**
 * A reaction arrow's form as `read` gives it and `set` takes it: its kind, as its menu names it, where not a plain reaction arrow;
 * its heads - one, at the end, or two; an equilibrium's half or full; none for a line with none; nothing for a retrosynthetic or a
 * dipole arrow, which has one - an equilibrium's lengths where not even, its line where not regular, dashed where it is, and its colour.
 */
export function arrowFormSaid(a: Pick<Arrow, "kind" | "heads" | "full" | "longer" | "weight" | "dash" | "color">) {
  const heads = a.kind === "equilibrium" ? (a.full ? "full" : "half") : a.kind === "retrosynthetic" || a.kind === "dipole" ? null : a.heads === 2 ? "at both ends" : a.heads === 0 ? "none" : "at the end";
  return {
    kind: a.kind ? ARROW_KIND_SAID[a.kind] : "reaction arrow",
    ...(heads ? { heads } : {}),
    ...(a.kind === "equilibrium" && a.longer ? { lengths: ARROW_LENGTHS_SAID[a.longer] } : {}),
    ...(a.weight ? { line: a.weight } : {}),
    ...(a.dash ? { dash: true } : {}),
    ...(a.color ? { colour: a.color } : {}),
  };
}

/** Words' colour, where all their letters are in one: none where none is given, or several are. */
export function wordsColour(c: Pick<Caption, "text" | "marks">): string | undefined {
  const colours = new Set(stylesOf(c.text.length, c.marks).map((st) => st?.color));
  return colours.size === 1 ? [...colours][0] : undefined;
}

/**
 * Words in full: what they say, where their middle lies - as the page lays them -, the arrow they are over or the structure they belong to - where it is in scope
 * - whether they are its compound's number, the numbers in them tied to compounds in scope, and their colour.
 */
function wordsRead(s: InScope, c: Caption) {
  const of = c.of && "atom" in c.of ? structureHolding(s, c.of.atom) : undefined;
  const colour = wordsColour(c);
  const numbers = numbersIn(c).flatMap((m) => {
    const its = structureHolding(s, m.of);
    return its === undefined ? [] : [{ letters: c.text.slice(m.from, m.to), of: seenId("structure", its) }];
  });
  return {
    ref: refText({ thing: "caption", id: c.id }),
    text: c.text,
    x: placed(c.x),
    y: placed(c.y),
    ...(c.arrow != null && s.arrow.includes(c.arrow) ? { over: refText({ thing: "arrow", id: c.arrow }) } : {}),
    ...(of !== undefined ? { of: seenId("structure", of) } : {}),
    ...(c.number ? { number: true } : {}),
    ...(numbers.length ? { numbers } : {}),
    ...(colour ? { colour } : {}),
  };
}

/**
 * A reaction arrow in full: its kind, heads, lengths, line and colour where not as first drawn; where its tail and its point lie; its words, by
 * name; and the structures in scope that lie at its tail and past its point, as Meno reads them from where things lie now, those its
 * menu's *Atom map* takes (chem/atomMap `reactionOf`), with those it leaves out as the drawing does not say whose they are - none for a
 * dipole arrow, which stands by a molecule - nothing kept on the arrow. One with several heads,
 * by branches: for each head, in the order they lie, its point, its words and those of its own reaction (chem/atomMap `reactionsRead`).
 */
function arrowRead(d: WorkspaceDocument, s: InScope, id: number) {
  const a = d.arrows.find((x) => x.id === id)!;
  // (where it lies: as it is seen, drawn out for its words - docs/CONVERSATIONS.md, `read`)
  const drawn = arrowsAsLaid(d, editorLayoutOptions(styleOf(d.style))).find((x) => x.id === id)!;
  const { from, to } = arrowEnds(drawn);
  const each = betweenStructures(a) ? reactionsRead(d.model, a, d.pluses, d.arrows, d.cycles) : [];
  const named = (side: number[][]) => [...new Set(side.flatMap((ids) => ids.flatMap((at) => structureHolding(s, at) ?? [])))].map((n) => seenId("structure", n));
  // (no arrow's, the drawing not saying whose: said, so that it is not taken for one that is not there; and the next arrow's, before whose
  //  tail they stand, this one's product perhaps)
  const unsaid = (of: typeof each) => {
    const [left, either] = [of.flatMap((r) => r.left), of.flatMap((r) => r.either)];
    return { ...(left.length ? { thisArrowsOrAnothers: named(left) } : {}), ...(either.length ? { nextArrowsPerhapsMadeHere: named(either) } : {}) };
  };
  const { line, branches } = arrowLines(drawn);
  const points = [line, ...branches].map((l) => l[l.length - 1]);
  const words = (d.captions ?? []).filter((c) => c.arrow === id);
  const wordsRead = (by: typeof words) => by.map((c) => ({ ref: refText({ thing: "caption", id: c.id }), text: c.text }));
  if (points.length > 1)
    return {
      ref: refText({ thing: "arrow", id }),
      ...arrowFormSaid(a),
      tail: { x: placed(from.x), y: placed(from.y) },
      words: wordsRead(words.filter((c) => wordsHead(a, c) == null)),
      atTail: named(each.flatMap((r) => r.reactants)),
      branches: headsInOrder(a, NOMINAL_BOND_LENGTH / 2).map((head) => {
        const its = each.filter((r) => r.head === head);
        return {
          point: { x: placed(points[head].x), y: placed(points[head].y) },
          words: wordsRead(words.filter((c) => wordsHead(a, c) === head)),
          pastPoint: named(its.flatMap((r) => r.products)),
          ...unsaid(its),
        };
      }),
      meaning: "Several heads: each a reaction of its own, from what is at the tail to what is past that head",
    };
  return {
    ref: refText({ thing: "arrow", id }),
    ...arrowFormSaid(a),
    tail: { x: placed(from.x), y: placed(from.y) },
    point: { x: placed(to.x), y: placed(to.y) },
    words: wordsRead(words),
    atTail: named(each.flatMap((r) => r.reactants)),
    pastPoint: named(each.flatMap((r) => r.products)),
    ...unsaid(each),
  };
}

/** How the page shows its molecules in 3D now - how each is turned, and the frame each shows: the view's, never the page's (docs/WORKSPACE.md, *What is the view's*). */
export type View3D = Pick<EditorState, "turns3d" | "frames3d">;

/** How many frames a molecule in 3D has, as its chip counts them: its atoms' own, and one for each of its frames. */
export const framesIn = (m: Pick<Molecule3D, "frames">) => 1 + (m.frames?.length ?? 0);

/** The frame a molecule in 3D shows, from 0 - its atoms' own - as the view holds it, within the frames it has (utils/edit3d `placesOf`). */
export const frameShownOf = (m: Pick<Molecule3D, "id" | "frames">, view: View3D | undefined) => Math.min(Math.max(0, Math.round(view?.frames3d[m.id] ?? 0)), framesIn(m) - 1);

/** A turn as `read` gives it: a quaternion [x, y, z, w], to four places - none, [0, 0, 0, 1]. */
export const turnRead = (t: Turn3D | undefined): number[] => (t ?? [0, 0, 0, 1]).map((v) => Math.round(v * 1e4) / 1e4 + 0);

/** A measurement's value as `read` gives it, under its kind's name: a distance in angstroms to three places, an angle in degrees to one - null, where it has none. */
export function measureRead(xyz: readonly number[], atoms: readonly number[]): Record<string, number | null> {
  const kind = kindOf([...atoms]);
  const v = valueOf(xyz, atoms);
  const places = kind === "distance" ? 1e3 : 10;
  return { [kind]: Number.isFinite(v) ? Math.round(v * places) / places + 0 : null };
}

/** Beside a molecule's energies, the lowest they are told from on the page where that is none of its frames (utils/lowest): its energy, its number among its compound's conformers where it has one. */
const lowestRead = (m: Molecule3D) => {
  const z = lowestElsewhere(m);
  return z ? { lowest: { value: z.energy, ...(z.number != null ? { conformer: z.number } : {}), among: false } } : {};
};

/** One thing in full, named as a tool names it (`ref`) - or none, where it is not in scope: words over an arrow seen with it. A molecule in 3D as `view` shows it. */
export function readOne(d: WorkspaceDocument, s: InScope, kind: SeenKind, id: number, view?: View3D): unknown {
  if (kind === "caption" ? !wordsSeen(d, s, id) : !s[kind].includes(id)) return undefined;
  const ref = refText({ thing: kind, id });
  switch (kind) {
    case "structure":
      return structureRead(d, id, s.structureAtoms.get(id)!, s);
    case "molecule": {
      const m = d.molecules3d!.find((x) => x.id === id)!;
      const whole = m.atoms.length <= ATOMS_MOST;
      const name = nameOf(m) ?? nameGiven(m, frameShownOf(m, view));
      return {
        ref,
        formula: formulaOf(m.atoms),
        // (as its set's table names it)
        ...(name ? { name } : {}),
        ...(whole ? { atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })) } : { atoms: `${m.atoms.length} atoms, more than are given (${ATOMS_MOST})` }),
        // (as the page shows it: how it is turned, the frame it shows, counted from 1 as its chip counts, and its measurements there)
        turn: turnRead(view?.turns3d[id]),
        frame: frameShownOf(m, view) + 1,
        frames: framesIn(m),
        ...(m.measures?.length ? { measures: m.measures.map((x) => ({ atoms: x.atoms.map((a) => a + 1), ...measureRead(placesOf(m, frameShownOf(m, view)), x.atoms) })) } : {}),
        ...(m.forming?.length ? { forming: m.forming.map((pair) => pair.map((a) => a + 1)) } : {}),
        ...(m.energies?.length ? { energies: { values: m.energies, unit: "hartree", ...lowestRead(m) } } : {}),
        ...(m.calc
          ? {
              calculation: {
                ...(m.calc.program ? { program: m.calc.program } : {}),
                level: levelOf(m.calc),
                ...(m.calc.charge != null ? { charge: m.calc.charge } : {}),
                ...(m.calc.multiplicity != null ? { multiplicity: m.calc.multiplicity } : {}),
              },
            }
          : {}),
        ...(m.imaginary?.some((f) => f?.length) ? { imaginary: m.imaginary.map((f) => f?.length ?? null) } : {}),
      };
    }
    case "picture":
      return { ref, name: d.pictures!.find((x) => x.id === id)!.name };
    case "text": {
      const t = d.texts!.find((x) => x.id === id)!;
      const cut = t.text.length > TEXT_MOST;
      return { ref, name: t.name, text: cut ? t.text.slice(0, TEXT_MOST) : t.text, ...(cut ? { cut: `the first ${TEXT_MOST} of ${t.text.length} characters` } : {}) };
    }
    case "pdf": {
      const p = d.pdfs!.find((x) => x.id === id)!;
      return { ref, name: p.name, pages: p.pages.length, ...compoundsRead(p.sha256) };
    }
    case "arrow":
      return arrowRead(d, s, id);
    case "plus":
      return { ref };
    case "caption":
      return wordsRead(s, wordsAsLaid(d, editorLayoutOptions(styleOf(d.style))).find((x) => x.id === id)!);
    case "set": {
      // (its rows in scope alone, by name: a set's frame may reach past the conversation's, its middle inside it)
      const b = d.sets!.find((x) => x.id === id)!;
      const members = setMembers({ model: d.model, molecules3d: d.molecules3d, pictures: d.pictures }, b);
      const structures = new Set(members.structures.flatMap((ids) => ids.flatMap((a) => structureHolding(s, a) ?? [])));
      // (the wires out of it into a step in scope, by name: those a conversation may take away)
      const wires = (d.wires ?? []).filter((w) => w.from.set === id && s.step.includes(w.to.step));
      return {
        ref,
        ...(b.name ? { name: b.name } : {}),
        rows: [
          ...s.structure.filter((n) => structures.has(n)).map((n) => seenId("structure", n)),
          ...members.molecules.filter((m) => s.molecule.includes(m)).map((n) => seenId("molecule", n)),
          ...members.pictures.filter((p) => s.picture.includes(p)).map((n) => seenId("picture", n)),
        ],
        frame: boxPlaced(b),
        ...(wires.length ? { wires: wires.map((w) => ({ id: refText({ thing: "wire", id: w.id }), to: seenId("step", w.to.step), port: w.to.port })) } : {}),
      };
    }
    case "step":
      return stepRead(d, s, id);
  }
}

/** A box as a tool gives it: its corners in order, each to a hundredth. */
const boxPlaced = (b: { x0: number; y0: number; x1: number; y1: number }) => ({ x0: placed(Math.min(b.x0, b.x1)), y0: placed(Math.min(b.y0, b.y1)), x1: placed(Math.max(b.x0, b.x1)), y1: placed(Math.max(b.y0, b.y1)) });

/**
 * How a step's last run ended, in its card's words - done, failed, or stopped by the person - and, where it brought nothing in, whose
 * results stand under it (workflow/earlierRuns `resultsFrom`), those of its sets in scope alone; none, where it was not run.
 */
function ranSaid(d: WorkspaceDocument, s: InScope, t: WorkflowStep): [ended: string, results?: string] | undefined {
  if (!t.ran) return undefined;
  const results = resultsFrom({ ...d, sets: d.sets?.filter((b) => s.set.includes(b.id)) }, t);
  const ended = t.ran.ok ? "done" : t.ran.stopped ? "stopped" : "failed";
  return results ? [ended, results] : [ended];
}

/**
 * A step in full: its kind, its doer, its options and how its last run ended - never its run's line; where its card
 * lies (a Repeat's frame with it); each input it takes, by its port, with the wires into it from a set in scope, by name; and the set
 * each of its exits gives, where it lies in scope. A wire from a set outside the frame is not given.
 */
function stepRead(d: WorkspaceDocument, s: InScope, id: number) {
  const t = d.steps!.find((x) => x.id === id)!;
  const by = t.by ?? "meno";
  const into = (d.wires ?? []).filter((w) => w.to.step === id && s.set.includes(w.from.set));
  const exits = exitsOf(t.kind).flatMap((e) => {
    const b = (d.sets ?? []).find((x) => x.made?.step === id && x.made.exit === e.id && s.set.includes(x.id));
    return b ? [{ exit: e.id, name: setName(b, d.steps ?? []), set: seenId("set", b.id) }] : [];
  });
  const ran = ranSaid(d, s, t);
  return {
    ref: seenId("step", id),
    kind: kindInfo(t.kind).name,
    by,
    options: { ...t.options },
    ...(ran ? { ran: ran[0], ...(ran[1] ? { results: ran[1] } : {}) } : {}),
    ...(t.running ? { running: true } : {}),
    box: boxPlaced(stepBox(t)),
    inputs: inputsFor(t.kind, by).map((p) => {
      const wires = into.filter((w) => w.to.port === p.id);
      return { port: p.id, name: p.name, ...(wires.length ? { wires: wires.map((w) => ({ id: refText({ thing: "wire", id: w.id }), from: seenId("set", w.from.set) })) } : {}) };
    }),
    ...(exits.length ? { exits } : {}),
  };
}

/**
 * An arrow between atoms, an electron arrow or an orbital in full (`relation:5`), as a structure's read gives it - where all its ends
 * lie in structures in scope; an orbital free on the page, where it lies in scope; else none. `read` gives it with where its middle is laid: where words beside it go.
 */
function relationRead(d: WorkspaceDocument, s: InScope, id: number): unknown {
  const r = d.relations?.find((x) => x.id === id);
  if (r && isFree(r)) return s.orbitals.includes(id) ? relationSaid(r) : undefined;
  const on = r ? relationAtoms(r, refPageOf(d.model)) : null;
  if (!on?.length || on.some((a) => structureHolding(s, a) === undefined)) return undefined;
  const holding = structureHolding(s, on[0])!;
  const read = structureRead(d, holding, s.structureAtoms.get(holding)!, s);
  return (read.relations as { ref: string }[] | undefined)?.find((x) => x.ref === refText({ thing: "relation", id }));
}

/** A tool called, on the page as it is now, within `scope` - `list` given what the person has selected, where it is (`selected`). */
export function callTool(d: WorkspaceDocument, scope: Scope, call: ToolCall, selected?: Selected, view?: View3D): ToolAnswer {
  const s = inScope(d, scope);
  switch (call.tool) {
    case "list": {
      const all = listed(d, s);
      // (what of the person's selection lies in the frame, by name: never what lies outside it)
      const picked = selected ? selectedIn(d, s, selected) : [];
      return { ok: true, value: { ...(all.length > LIST_MOST ? { things: all.slice(0, LIST_MOST), more: all.length - LIST_MOST } : { things: all }), ...(picked.length ? { selected: picked } : {}) } };
    }
    case "read": {
      // (an arrow between atoms or an electron arrow, by its own name: as its structure's read gives it)
      const asked = typeof call.args?.id === "string" ? readRef(call.args.id) : null;
      if (asked && "ref" in asked && "thing" in asked.ref && asked.ref.thing === "relation") {
        const r = relationRead(d, s, asked.ref.id);
        // (where an orbital free on the page lies is said by its place)
        const middle = r === undefined || "at" in (r as object) ? undefined : relationMiddle(d, asked.ref.id);
        return r === undefined ? { ok: false, why: NO_SUCH } : { ok: true, value: { ...r, ...(middle ? { middle } : {}) } };
      }
      const named = nameRead(call.args?.id);
      if (named && "why" in named) return { ok: false, why: named.why };
      // (a structure by any of its atoms: answered by its own name, its lowest atom's)
      const id = named?.kind === "structure" ? structureHolding(s, named.id) : named?.id;
      const value = named && id != null ? readOne(d, s, named.kind, id, view) : undefined;
      return value === undefined ? { ok: false, why: NO_SUCH } : { ok: true, value };
    }
    default:
      return { ok: false, why: `There is no tool called ${JSON.stringify(String(call.tool).slice(0, 40))}` };
  }
}
