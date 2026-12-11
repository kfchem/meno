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
import type { Model } from "../store/types";
import { editorLayoutOptions } from "../layoutOptions";
import { nameOf, setMembers } from "../workflow/entries";
import { kindInfo } from "../workflow/kinds";
import { degrees, narrowEnd, undrawnHydrogens } from "../chem/drawing";
import { drawnSmiles, drawnWritten } from "../chem/drawnSmiles";
import { cipAnswersOf, cipJobsOf, cipMarksFrom, cipSaid } from "../chem/cipMarks";
import { labelTextOf } from "../utils/labelTyping";
import { indexWhole, numbersRead } from "../utils/compoundIndex";
import { inScope, nameRead, seenId, structureHolding, type InScope, type Scope, type SeenId, type SeenKind } from "./scope";
import { linkHeads, relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { refPageOf } from "../utils/relations";
import { drawnHydrogenEnds } from "../utils/links";
import { hydrogenJobsOf, hydrogensSaidFrom } from "../chem/hydrogensSaid";
import { mappedSmiles } from "./mapped";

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

/** A line of what a thing is, as `list` gives it. */
export type Listed = { id: SeenId; kind: SeenKind; line: string };

/** A structure drawn alone: its atoms, and the bonds between them. */
function structureModel(d: WorkspaceDocument, ids: readonly number[]): Model {
  const mine = new Set(ids);
  return { atoms: d.model.atoms.filter((a) => mine.has(a.id)), bonds: d.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Each thing in scope, as a line. */
export function listed(d: WorkspaceDocument, s: InScope): Listed[] {
  const out: Listed[] = [];
  const add = (kind: SeenKind, id: number, line: string) => out.push({ id: seenId(kind, id), kind, line });
  for (const id of s.structure) add("structure", id, `a structure drawn: ${drawnSmiles(structureModel(d, s.structureAtoms.get(id)!)) || "no atoms"}`);
  for (const id of s.molecule) {
    const m = d.molecules3d!.find((x) => x.id === id)!;
    const frames = m.frames?.length ?? 1;
    const level = m.calc ? levelOf(m.calc) : "";
    add("molecule", id, [`a molecule in 3D: ${formulaOf(m.atoms)}`, nameOf(m), frames > 1 ? plural(frames, "frame") : "", level].filter(Boolean).join(" · "));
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
    add("step", id, [`a step: ${kindInfo(t.kind).name}`, `by ${t.by ?? "meno"}`, t.ran ? (t.ran.ok ? "done" : "failed") : "not run"].join(" · "));
  }
  return out;
}

/** A place on the page as a tool gives it: to a hundredth of the page's unit (a bond is drawn 1.8 long; y runs up). */
const placed = (v: number) => Math.round(v * 100) / 100;

/** What the page says of a unit with no R or S, E or Z drawn at all - every other atom and bond: never given. */
const NONE_DRAWN = new Set([cipSaid("undrawn", "centre"), cipSaid("undrawn", "bond"), cipSaid("undrawn", "axis")]);

/** How a bond is drawn, where it is drawn other than as a plain line, in words - a wedge's narrow end given beside it. */
function drawnAs(b: Model["bonds"][number]): string | null {
  if (b.dative) return `arrow from ${refText({ atom: b.a })}`;
  if (b.hydrogen) return "hydrogen bond";
  if (b.coordination) return "coordination";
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
 * the page's words where a drawn unit has none; and its SMILES as Meno writes it (chem/drawnSmiles `drawnWritten`), with its atoms
 * in the order it writes them and what of the drawing it does not write.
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
  const notInSmiles = [...written.unwritten.atoms.map(atom), ...written.unwritten.bonds.map((n) => refText({ bond: n }))];
  return {
    ref: refText({ structure: id }),
    smiles: written.smiles,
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
        ...(rs ? { rs } : {}),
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
        order: b.order,
        ...(way ? { drawn: way } : {}),
        ...(wedged ? { narrow: atom(narrowEnd(b, degree)) } : {}),
        ...(said === "E" || said === "Z" ? { ez: said } : said ? { axis: said } : {}),
        ...note(`bond-${b.id}`),
      };
    }),
    ...(notInSmiles.length ? { notInSmiles } : {}),
    ...relationsRead(d, s, ids, drawn),
  };
}

/** A relation's kind, in the page's own words. */
export const RELATION_KIND: Readonly<Record<Relation["kind"], string>> = { link: "arrow between atoms", electrons: "electron arrow" };

/** Which ends of an arrow between atoms have a head, in words: none where both do, as an arrow between atoms is first drawn. */
function headsSaid(r: Relation): { heads?: string } {
  if (r.kind !== "link") return {};
  const [first, second] = linkHeads(r);
  return first && second ? {} : { heads: first ? "at its first end only" : second ? "at its second end only" : "none" };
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
      return { ref: refText({ thing: "relation", id: r.id }), kind: RELATION_KIND[r.kind], ends: r.ends.map(refText), ...headsSaid(r), ...(which.length ? { which: Object.fromEntries(which) } : {}) };
    }),
  };
}

/**
 * A PDF's compounds as Meno holds them now (utils/compoundIndex `numbersRead`): each number, where a structure in its figures is
 * numbered so, with the region of that figure and of the caption that gave the number - each place, a number drawn twice twice - in
 * the order of its pages; and how much of the PDF they are from. Read only: nothing is read of the PDF to answer.
 */
function compoundsRead(sha256: string) {
  const region = (page: number, box: readonly number[]) => refText({ pdf: sha256, page, box: box.map((v) => Math.round(v * 10) / 10) as [number, number, number, number] });
  const all = [...numbersRead(sha256)].flatMap(([number, places]) => places.map((p) => ({ number, p })));
  all.sort((u, v) => u.p.page - v.p.page || u.p.figure[1] - v.p.figure[1] || u.p.figure[0] - v.p.figure[0] || u.number.localeCompare(v.number));
  const compounds = all.slice(0, COMPOUNDS_MOST).map(({ number, p }) => ({
    number,
    figure: region(p.page, p.figure),
    caption: region(p.page, p.caption),
    // (its drawing may stand for its number's family too: "12" under a drawing with an R group, for 12a, 12b)
    ...(p.generic ? { generic: true } : {}),
  }));
  return {
    compounds,
    ...(all.length > COMPOUNDS_MOST ? { moreCompounds: all.length - COMPOUNDS_MOST } : {}),
    compoundsFrom: indexWhole(sha256) ? "the whole PDF" : "the figures read so far",
  };
}

/** One thing in full, named as a tool names it (`ref`) - or none, where it is not in scope. */
export function readOne(d: WorkspaceDocument, s: InScope, kind: SeenKind, id: number): unknown {
  if (!s[kind].includes(id)) return undefined;
  const ref = refText({ thing: kind, id });
  switch (kind) {
    case "structure":
      return structureRead(d, id, s.structureAtoms.get(id)!, s);
    case "molecule": {
      const m = d.molecules3d!.find((x) => x.id === id)!;
      const whole = m.atoms.length <= ATOMS_MOST;
      return {
        ref,
        formula: formulaOf(m.atoms),
        ...(nameOf(m) ? { name: nameOf(m) } : {}),
        ...(whole ? { atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })) } : { atoms: `${m.atoms.length} atoms, more than are given (${ATOMS_MOST})` }),
        frames: m.frames?.length ?? 1,
        ...(m.energies?.length ? { energies: { values: m.energies, unit: "hartree" } } : {}),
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
      return { ref, words: (d.captions ?? []).filter((c) => c.arrow === id).map((c) => c.text) };
    case "plus":
      return { ref };
    case "caption":
      return { ref, text: d.captions!.find((x) => x.id === id)!.text };
    case "set": {
      // (its rows in scope alone, by name: a set's frame may reach past the conversation's, its middle inside it)
      const b = d.sets!.find((x) => x.id === id)!;
      const members = setMembers({ model: d.model, molecules3d: d.molecules3d, pictures: d.pictures }, b);
      const structures = new Set(members.structures.flatMap((ids) => ids.flatMap((a) => structureHolding(s, a) ?? [])));
      return {
        ref,
        ...(b.name ? { name: b.name } : {}),
        rows: [
          ...s.structure.filter((n) => structures.has(n)).map((n) => seenId("structure", n)),
          ...members.molecules.filter((m) => s.molecule.includes(m)).map((n) => seenId("molecule", n)),
          ...members.pictures.filter((p) => s.picture.includes(p)).map((n) => seenId("picture", n)),
        ],
      };
    }
    case "step": {
      const t = d.steps!.find((x) => x.id === id)!;
      return {
        ref,
        kind: kindInfo(t.kind).name,
        by: t.by ?? "meno",
        options: { ...t.options },
        ...(t.ran ? { ran: t.ran.ok ? "done" : "failed" } : {}),
        ...(t.running ? { running: true } : {}),
      };
    }
  }
}

/** A tool called, on the page as it is now, within `scope`. */
export function callTool(d: WorkspaceDocument, scope: Scope, call: ToolCall): ToolAnswer {
  const s = inScope(d, scope);
  switch (call.tool) {
    case "list": {
      const all = listed(d, s);
      return { ok: true, value: all.length > LIST_MOST ? { things: all.slice(0, LIST_MOST), more: all.length - LIST_MOST } : { things: all } };
    }
    case "read": {
      const named = nameRead(call.args?.id);
      if (named && "why" in named) return { ok: false, why: named.why };
      // (a structure by any of its atoms: answered by its own name, its lowest atom's)
      const id = named?.kind === "structure" ? structureHolding(s, named.id) : named?.id;
      const value = named && id != null ? readOne(d, s, named.kind, id) : undefined;
      return value === undefined ? { ok: false, why: NO_SUCH } : { ok: true, value };
    }
    default:
      return { ok: false, why: `There is no tool called ${JSON.stringify(String(call.tool).slice(0, 40))}` };
  }
}
