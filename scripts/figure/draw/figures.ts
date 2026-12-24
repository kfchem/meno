/**
 * Figures of structures drawn from a manifest, as SVG, by Meno's own drawing
 * code (README.md): each structure read from its file, laid out by Meno or
 * kept as the file has it, set in a row or a grid at one bond length with its
 * words under it, a reaction arrow with words over and under it between two of
 * a row, arrows tied to atoms - and the whole drawn as the app draws a copy
 * of its drawing (`drawingSvg`).
 *
 * Nothing here is part of the app, and its input may change.
 */
import { captionSet } from "../../../src/lib/chem/captions";
import { arrowsWithWords, ARROW_CLEAR } from "../../../src/lib/chem/captions";
import { labelSetOf } from "../../../src/lib/chem/layout2d";
import { gridOf } from "../../../src/lib/layout/many";
import type { Ref } from "../../../src/lib/chem/reference";
import { endsTaken, linkArrows, relationAtoms, type Relation, type RelationKind, type RelationShape } from "../../../src/lib/chem/relation";
import { writtenH } from "../../../src/lib/chem/relationArrow";
import { STYLE_PRESETS, styleOf } from "../../../src/lib/chem/style";
import type { DrawingStyle } from "../../../src/lib/chem/style";
import { hydrogensSaidAsked } from "../../../src/ui/features/Workspace/chem/cipRun";
import { laidOut } from "../../../src/ui/features/Workspace/chem/cleanUp";
import { emptyWorkspaceDocument } from "../../../src/ui/features/Workspace/document";
import { drawingLayout, drawingSvg } from "../../../src/ui/features/Workspace/fileActions";
import type { Arrow, Caption, Drawn, Model } from "../../../src/ui/features/Workspace/store/types";
import { drawnOf, processFileContent } from "../../../src/ui/features/Workspace/utils/io";
import { drawnHydrogenEnds, linkWords } from "../../../src/ui/features/Workspace/utils/links";
import { linksRead, refPageOf } from "../../../src/ui/features/Workspace/utils/relations";
import { movedBy, onNumbers } from "../../../src/ui/features/Workspace/utils/renumbered";

/** Words over and under the arrow after an item: each line of them is a line of the text. */
export type ArrowWords = { over?: string; under?: string };
/** What is highlighted in an item, by number from 1 in its file's order, and the colour (#rrggbb) it is highlighted in. */
export type Highlight = { atoms?: number[]; bonds?: number[]; color?: string };
/**
 * An end of an arrow tied to the drawing, by number from 1 in its file's order, as a highlight's are: an atom - its number, or
 * `{atom}`; a drawn H is an atom - the H's written in an atom's label (`{atom, h: true}`), a bond (`{bond}`), or the gap between two
 * atoms where a bond forms (`{gap: [a, b]}`).
 */
export type EndSpec = number | { atom: number; h?: boolean } | { bond: number } | { gap: [number, number] };
/**
 * An arrow between atoms (Meno's `link`), from one atom - or the H's written in its label - to another: which ends have a head
 * (`both` unless set), drawn `open` (unless set) or `filled`, its line dashed, the side of the line from `from` to `to` its arc
 * stands on (unset: as Meno lays it), and its colour (#rrggbb).
 */
export type LinkSpec = { from: EndSpec; to: EndSpec; heads?: "both" | "from" | "to" | "none"; head?: "open" | "filled"; dash?: boolean; side?: "left" | "right"; color?: string };
/** An electron-pushing arrow, from where electrons leave - an atom's lone pair, or a bond - to where they go - an atom, a bond or a gap: `half`, one electron; its colour (#rrggbb). */
export type ElectronsSpec = { from: EndSpec; to: EndSpec; half?: boolean; color?: string };
export type ItemSpec = {
  /** The structure's file (.mol, .sdf or .rxn), by its path from the manifest's folder. */
  file: string;
  /** The caption's first line, centred under the structure. */
  id?: string;
  /** Its second line: a value, say. */
  value?: string;
  /** Which record of an .sdf file (from 1; the first unless said). */
  record?: number;
  /** The file's own coordinates, as they are (scaled to the bond length): not Meno's layout. An .rxn file is always drawn as it is. */
  keepLayout?: boolean;
  highlight?: Highlight;
  /** An arrow from this item to the next, with these words over it and under it. */
  arrowAfter?: ArrowWords;
  /** Arrows between atoms of this item, in the order they are laid. */
  links?: LinkSpec[];
  /** Electron-pushing arrows of this item. */
  electrons?: ElectronsSpec[];
};
export type FigureSpec = {
  /** The file it is written to is `<name>.svg`. */
  name: string;
  items: ItemSpec[];
  /** In a grid of this many to a row; unset, the items stand in one row. */
  columns?: number;
  /** This figure's style, by preset id, over the manifest's. */
  style?: string;
};
export type Manifest = {
  /** A style preset's id (`STYLE_PRESETS`); unset, the first. */
  style?: string;
  /** The folder the SVG files go to, from the manifest's folder (default: that folder). */
  out?: string;
  figures: FigureSpec[];
};
/** What an arrow between atoms of a figure ties, in the words the canvas's tip says of it ("pro-R H on C1 - O3"), and its item (from 1). */
export type Tie = { item: number; words: string };
export type FigureDrawn = { name: string; svg: string; drawn: Drawn; ties: Tie[] };

/** Something in the manifest that cannot be drawn: it says which figure, and which item. */
export class FigureError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const COLOR = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_HIGHLIGHT = "#ffd400";
/** World units: between items, and between a structure and its caption. */
const GAP = 3.6;
const CAPTION_GAP = 0.8;
/** The length an arrow is given before its words make it longer, in bond lengths. */
const ARROW_BONDS = 3;
const ARROW_GAP = 1;

const where = (figure: string, item?: number, spec?: ItemSpec) =>
  item == null ? `figure "${figure}"` : `figure "${figure}", item ${item + 1}${spec?.id ? ` ("${spec.id}")` : spec?.file ? ` (${spec.file})` : ""}`;

type ArrowList = "links" | "electrons";
const ARROW_FIELDS: Record<ArrowList, readonly string[]> = { links: ["from", "to", "heads", "head", "dash", "side", "color"], electrons: ["from", "to", "half", "color"] };
const HEADS: Record<string, readonly [boolean, boolean]> = { both: [true, true], from: [true, false], to: [false, true], none: [false, false] };

/** What an arrow's end may name: an atom, the H's written in its label, a bond, or a gap. */
type EndRef = Extract<Ref, { atom: number } | { bond: number } | { gap: readonly [number, number] }>;
/** An arrow of an item as its manifest gives it: a relation whose ends name the file's atoms and bonds by number from 1, not yet by id - and, for what is said of it, which arrow it is. */
type ArrowGiven = { kind: RelationKind; ends: EndRef[]; shape?: RelationShape; color?: string; which: string };

/** One end of an arrow as the manifest writes it (`EndSpec`), by the file's numbers - or the mistake, said of `which` end. */
function endGiven(v: unknown, list: ArrowList, which: string): EndRef {
  let end: EndRef | null = null;
  if (typeof v === "number") end = { atom: v };
  else if (isObject(v)) {
    const keys = Object.keys(v).sort().join(" ");
    if (keys === "atom") end = { atom: v.atom as number };
    else if (keys === "atom h" && typeof v.h === "boolean") end = v.h ? { atom: v.atom as number, h: true } : { atom: v.atom as number };
    else if (keys === "bond") end = { bond: v.bond as number };
    else if (keys === "gap" && Array.isArray(v.gap) && v.gap.length === 2) end = { gap: [v.gap[0] as number, v.gap[1] as number] };
  }
  if (!end)
    throw new FigureError(`${which}: an end is an atom's number, {"atom": n}, {"atom": n, "h": true}, {"bond": n} or {"gap": [a, b]}, by number from 1 in the file's order - not ${JSON.stringify(v)}.`);
  if (list === "links" && !("atom" in end)) throw new FigureError(`${which}: an arrow between atoms ends on an atom or the H's written in its label, not on a ${"bond" in end ? "bond" : "gap"}.`);
  if (list === "electrons" && "atom" in end && end.h) throw new FigureError(`${which}: an electron-pushing arrow ends on an atom, a bond or a gap, not on the H's written in a label.`);
  return end;
}

/** The arrows an item lists (`links`, then `electrons`), as relations on the file's numbers: each checked as far as it can be without the file. */
function arrowsGiven(spec: ItemSpec, at: string): ArrowGiven[] {
  const out: ArrowGiven[] = [];
  for (const list of ["links", "electrons"] as const) {
    const listed: unknown = spec[list];
    if (listed == null) continue;
    if (!Array.isArray(listed)) throw new FigureError(`${at}: "${list}" must be a list of arrows ({"from": ..., "to": ...}).`);
    listed.forEach((v: unknown, k) => {
      const which = `${at}: arrow ${k + 1} of "${list}"`;
      if (!isObject(v)) throw new FigureError(`${which} must be an object ({"from": ..., "to": ...}).`);
      const odd = Object.keys(v).find((key) => !ARROW_FIELDS[list].includes(key));
      if (odd) throw new FigureError(`${which}: "${odd}" is not one of its fields (${ARROW_FIELDS[list].join(", ")}).`);
      if (v.from == null || v.to == null) throw new FigureError(`${which} needs a "from" and a "to".`);
      const ends = [endGiven(v.from, list, `${which}, its "from"`), endGiven(v.to, list, `${which}, its "to"`)];
      const kind: RelationKind = list === "links" ? "link" : "electrons";
      // (two ends as its kind takes them, asked as the page asks it: never the same end twice, an arrow between atoms on two atoms)
      if (!endsTaken(kind, ends)) throw new FigureError(`${which}: its two ends are ${list === "links" ? "on one atom; it ties two" : "the same"}.`);
      if (v.color != null && !(typeof v.color === "string" && COLOR.test(v.color))) throw new FigureError(`${which}: "color" is #rrggbb.`);
      const flag = (key: string) => {
        if (v[key] != null && typeof v[key] !== "boolean") throw new FigureError(`${which}: "${key}" is true or false.`);
        return v[key] === true;
      };
      let shape: RelationShape;
      if (list === "links") {
        const word = (key: string, words: readonly string[]) => {
          if (v[key] != null && !words.includes(v[key] as string)) throw new FigureError(`${which}: "${key}" is ${words.map((w) => `"${w}"`).join(", ")}.`);
          return v[key] as string | undefined;
        };
        const heads = HEADS[word("heads", Object.keys(HEADS)) ?? "both"];
        const head = word("head", ["open", "filled"]);
        const side = word("side", ["left", "right"]);
        // (as the page keeps one: only what differs from how Meno draws one - lib/chem/relation `RelationShape`)
        shape = {
          ...(heads[0] && heads[1] ? {} : { heads }),
          ...(head === "filled" ? { head: "filled" as const } : {}),
          ...(flag("dash") ? { dash: true as const } : {}),
          ...(side ? { side: side === "left" ? (1 as const) : (-1 as const) } : {}),
        };
      } else {
        shape = flag("half") ? { half: true } : {};
      }
      out.push({ kind, ends, ...(Object.keys(shape).length ? { shape } : {}), ...(v.color ? { color: v.color as string } : {}), which });
    });
  }
  return out;
}

/** The manifest's own mistakes, found before any file is read. */
function checked(manifest: unknown): Manifest {
  if (!isObject(manifest) || !Array.isArray(manifest.figures)) throw new FigureError(`The manifest must be an object with a "figures" list.`);
  const presets = STYLE_PRESETS.map((p) => p.id);
  const preset = (id: unknown, at: string) => {
    if (id != null && (typeof id !== "string" || !presets.includes(id))) throw new FigureError(`${at}: unknown style ${JSON.stringify(id)} (presets: ${presets.join(", ")}).`);
  };
  preset(manifest.style, "The manifest");
  const names = new Set<string>();
  manifest.figures.forEach((f: unknown, i) => {
    if (!isObject(f)) throw new FigureError(`Figure ${i + 1} is not an object.`);
    const name = typeof f.name === "string" ? f.name : "";
    if (!/^[\w.-]+$/.test(name)) throw new FigureError(`Figure ${i + 1} needs a "name" of letters, digits, "_", "-" and "." (it is the file's name).`);
    if (names.has(name)) throw new FigureError(`${where(name)}: the name is used twice.`);
    names.add(name);
    preset(f.style, where(name));
    const listed = f.items;
    if (!Array.isArray(listed) || !listed.length) throw new FigureError(`${where(name)}: "items" must be a list with at least one item.`);
    if (f.columns != null && (!Number.isInteger(f.columns) || (f.columns as number) < 1)) throw new FigureError(`${where(name)}: "columns" must be a whole number of 1 or more.`);
    listed.forEach((it: unknown, j) => {
      const spec = it as ItemSpec;
      if (!isObject(it) || typeof it.file !== "string" || !it.file) throw new FigureError(`${where(name, j)}: an item needs a "file".`);
      if (!/\.(mol|sdf|rxn)$/i.test(it.file)) throw new FigureError(`${where(name, j, spec)}: "${it.file}" is not a .mol, .sdf or .rxn file.`);
      if (it.arrowAfter != null) {
        if (f.columns != null) throw new FigureError(`${where(name, j, spec)}: an arrow stands between items of a row; this figure is a grid ("columns").`);
        if (j === listed.length - 1) throw new FigureError(`${where(name, j, spec)}: "arrowAfter" on the last item has no item to point to.`);
      }
      const h = it.highlight;
      if (h != null && (!isObject(h) || (h.color != null && !(typeof h.color === "string" && COLOR.test(h.color))))) throw new FigureError(`${where(name, j, spec)}: "highlight" is {atoms, bonds, color}, the colour as #rrggbb.`);
      arrowsGiven(spec, where(name, j, spec));
    });
  });
  return manifest as unknown as Manifest;
}

/** A number of a file's atoms or bonds, from 1: it must be one the file has. */
function numbered(list: readonly number[] | undefined, count: number, what: string, at: string): number[] {
  return (list ?? []).map((n) => {
    if (!Number.isInteger(n) || n < 1 || n > count) throw new FigureError(`${at}: ${what} ${JSON.stringify(n)} is not in the file, which has ${count} (numbered from 1).`);
    return n;
  });
}

type Aromatic = { aromaticEnabled: boolean; aromaticRings: Record<string, boolean> };

/**
 * One item read, and laid out by Meno unless its layout is kept: with its highlights and its arrows - those its file holds, then those
 * its manifest lists - and how far it reaches as a picture draws it, by which it is centred later.
 */
async function drawnItem(spec: ItemSpec, at: string, read: (path: string) => string, style: DrawingStyle, aromatic: Aromatic): Promise<{ drawn: Drawn; bounds: { min: { x: number; y: number }; max: { x: number; y: number } } }> {
  let text: string;
  try {
    text = read(spec.file);
  } catch {
    throw new FigureError(`${at}: the file "${spec.file}" cannot be read (is it missing?).`);
  }
  let name = spec.file;
  if (/\.sdf$/i.test(spec.file)) {
    const records = text.split(/^\$\$\$\$.*(?:\r?\n|$)/m).filter((r) => r.trim() !== "");
    const n = spec.record ?? 1;
    if (!Number.isInteger(n) || n < 1 || n > records.length) throw new FigureError(`${at}: "${spec.file}" has ${records.length} record${records.length === 1 ? "" : "s"}; record ${JSON.stringify(n)} is not one of them.`);
    text = records[n - 1];
    name = "record.mol";
  } else if (spec.record != null) {
    throw new FigureError(`${at}: "record" is for an .sdf file.`);
  }
  let drawn: Drawn;
  try {
    drawn = drawnOf(await processFileContent(name, text));
  } catch (e) {
    throw new FigureError(`${at}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!drawn.atoms.length) throw new FigureError(`${at}: "${spec.file}" holds no flat structure (a 3D structure is not drawn here).`);
  const atomIds = numbered(spec.highlight?.atoms, drawn.atoms.length, "atom", at).map((n) => drawn.atoms[n - 1].id);
  const bondIds = numbered(spec.highlight?.bonds, drawn.bonds.length, "bond", at).map((n) => drawn.bonds[n - 1].id);
  // (the arrows between atoms a MOL or SD file holds - as data on their two atoms, as Meno writes them - taken off its atoms as opening
  //  it on the page takes them, those on its atoms kept: utils/relations `linksRead`, `relationsOpened`)
  const opened = linksRead(drawn);
  const page = refPageOf(opened);
  const own = (opened.relations ?? []).filter((r) => endsTaken(r.kind, r.ends) && relationAtoms(r, page));
  // (the manifest's, its numbers made the file's ids: an atom's the reader gave the file's nth atom, as a highlight's)
  const given = arrowsGiven(spec, at).map((g) => {
    const atom = (n: number, end: number) => numbered([n], drawn.atoms.length, "atom", `${g.which}, its "${end ? "to" : "from"}"`).map((m) => drawn.atoms[m - 1].id)[0];
    const ends = g.ends.map((e, k): EndRef => {
      if ("atom" in e) return { ...e, atom: atom(e.atom, k) };
      if ("bond" in e) return { bond: drawn.bonds[numbered([e.bond], drawn.bonds.length, "bond", `${g.which}, its "${k ? "to" : "from"}"`)[0] - 1].id };
      return { gap: [atom(e.gap[0], k), atom(e.gap[1], k)] };
    });
    return { ...g, ends, numbers: g.ends };
  });
  const relations = [...own, ...given.map((g, k): Relation => ({ id: own.length + k + 1, kind: g.kind, ends: g.ends, ...(g.shape ? { shape: g.shape } : {}), ...(g.color ? { color: g.color } : {}) }))];
  drawn = { ...opened, relations };
  // (the reader has scaled the file's bonds to the drawing's bond length - 1.8 world units, whatever the file's own - so that what is kept is kept at the style's scale)
  if (!spec.keepLayout && !/\.rxn$/i.test(spec.file)) {
    let model: Model;
    try {
      model = await laidOut({ atoms: drawn.atoms, bonds: drawn.bonds }, style);
    } catch (e) {
      throw new FigureError(`${at}: Meno could not lay it out: ${e instanceof Error ? e.message : String(e)}`);
    }
    drawn = { ...drawn, atoms: model.atoms, bonds: model.bonds };
  }
  const color = spec.highlight?.color ?? DEFAULT_HIGHLIGHT;
  const aSet = new Set(atomIds);
  const bSet = new Set(bondIds);
  // (by id, which the layout keeps: a file's atom is the same atom after it)
  const atoms = drawn.atoms.map((a) => (aSet.has(a.id) ? { ...a, highlight: color } : a));
  const bonds = drawn.bonds.map((b) => (bSet.has(b.id) ? { ...b, highlight: color } : b));
  if (aSet.size !== atoms.filter((a) => a.highlight === color && aSet.has(a.id)).length || bSet.size !== bonds.filter((b) => bSet.has(b.id)).length)
    throw new FigureError(`${at}: Meno's layout did not keep the atoms or bonds to highlight.`);
  const laid = { atoms, bonds };
  if (relations.some((r) => !relationAtoms(r, refPageOf(laid)))) throw new FigureError(`${at}: Meno's layout did not keep the atoms an arrow is tied to.`);
  const out: Drawn = { ...drawn, atoms, bonds };
  const { layout, opts } = drawingLayout(out, aromatic, style);
  // (an end on the H's written in a label: on a label that writes one, as the page lets an arrow end there - utils/links `linkTargetAt`)
  const set = labelSetOf(opts);
  given.forEach((g) =>
    g.ends.forEach((e, k) => {
      if (!("atom" in e) || !e.h) return;
      const i = atoms.findIndex((a) => a.id === e.atom);
      const label = layout.texts.find((t) => t.atom === i);
      const n = (g.numbers[k] as { atom: number }).atom;
      if (!label || !writtenH(label, opts.fontPx, set)) throw new FigureError(`${g.which}, its "${k ? "to" : "from"}": atom ${n} (${atoms[i].el}) is drawn with no H written in its label.`);
    }),
  );
  return { drawn: out, bounds: layout.bounds };
}

type Placed = { drawn: Drawn; w: number; h: number; cx: number; cy: number; id?: string; caption?: { text: string; halfW: number; halfH: number } };

/** An arrow's end on ids raised by the first free ones: an atom's, a gap's two atoms', a bond's. */
function raisedEnd(e: Ref, atomBase: number, bondBase: number): Ref {
  if ("atom" in e) return { ...e, atom: e.atom + atomBase };
  if ("bond" in e) return { bond: e.bond + bondBase };
  if ("gap" in e) return { gap: [e.gap[0] + atomBase, e.gap[1] + atomBase] };
  return e;
}

/** `d` moved by (dx, dy) and its ids raised by the first free ones: its atoms, bonds, arrows, pluses, and the arrows tied to its atoms. */
function moved(d: Drawn, dx: number, dy: number, atomBase: number, bondBase: number, arrowBase: number, plusBase: number, relationBase: number) {
  const raised = (ids: readonly number[], by: number) => new Map(ids.map((id) => [id, id + by]));
  const { atoms, bonds } = onNumbers(movedBy(d, dx, dy), {
    atoms: raised(d.atoms.map((a) => a.id), atomBase),
    bonds: raised(d.bonds.map((b) => b.id), bondBase),
    groups: raised(d.atoms.flatMap((a) => (a.sgroups ?? []).map((g) => g.id)), atomBase + bondBase),
  });
  return {
    atoms,
    bonds,
    arrows: (d.arrows ?? []).map((a) => ({ ...a, id: a.id + arrowBase, x: a.x + dx, y: a.y + dy })),
    pluses: (d.pluses ?? []).map((p) => ({ ...p, id: p.id + plusBase, x: p.x + dx, y: p.y + dy })),
    relations: (d.relations ?? []).map((r, k): Relation => ({ ...r, id: relationBase + k + 1, ends: r.ends.map((e) => raisedEnd(e, atomBase, bondBase)) })),
  };
}

/** One figure drawn, and the item (from 0) each of its arrows tied to atoms is of, in the order of its relations. */
async function drawnFigure(fig: FigureSpec, style: DrawingStyle, read: (path: string) => string): Promise<{ drawn: Drawn; itemOf: number[] }> {
  const doc = emptyWorkspaceDocument();
  const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings };
  const items: Placed[] = [];
  for (const [j, spec] of fig.items.entries()) {
    const at = where(fig.name, j, spec);
    // (how far it reaches with its arrows: an arc outside the skeleton is kept clear of the next item and of the caption)
    const { drawn, bounds } = await drawnItem(spec, at, read, style, aromatic);
    const { min, max } = bounds;
    items.push({ drawn, w: max.x - min.x, h: max.y - min.y, cx: (min.x + max.x) / 2, cy: (min.y + max.y) / 2, ...(spec.id ? { id: spec.id } : {}) });
  }
  // (the size of the labels, as the drawing sets them)
  const opts = drawingLayout({ atoms: [], bonds: [] }, aromatic, style).opts;
  const set = labelSetOf(opts);
  const wordsOf = (text: string) => {
    const s = captionSet(text, 0, 0, opts.fontPx, set);
    return { text, halfW: s.halfW, halfH: s.halfH };
  };
  fig.items.forEach((spec, j) => {
    const text = [spec.id, spec.value].filter((l): l is string => !!l).join("\n");
    if (text) items[j].caption = wordsOf(text);
  });
  const structH = Math.max(...items.map((p) => p.h));
  const capH = Math.max(0, ...items.map((p) => (p.caption ? 2 * p.caption.halfH : 0)));
  const rowH = structH + (capH ? CAPTION_GAP + capH : 0);

  // where each item's middle goes (y up, the first row at the top: the page's rows run down it)
  const mid: { x: number; y: number }[] = [];
  const arrowLength = new Map<number, number>();
  const arrowWords = new Map<number, { over?: ReturnType<typeof wordsOf>; under?: ReturnType<typeof wordsOf> }>();
  if (fig.columns == null) {
    let x = 0;
    for (const [j, p] of items.entries()) {
      const w = Math.max(p.w, p.caption ? 2 * p.caption.halfW : 0);
      mid.push({ x: x + w / 2, y: 0 });
      x += w;
      const words = fig.items[j].arrowAfter;
      if (words) {
        const over = words.over ? wordsOf(words.over) : undefined;
        const under = words.under ? wordsOf(words.under) : undefined;
        arrowWords.set(j, { over, under });
        const start = ARROW_BONDS * 1.8;
        const arrow = { id: 1, x: 0, y: 0, angle: 0, length: start } as Arrow;
        // (the arrow as long as its words need, as on the canvas: with them put over and under it)
        const words2: Caption[] = [over, under].flatMap((w, k) => (w ? [{ id: k + 1, x: 0, y: (k ? -1 : 1) * (ARROW_CLEAR * opts.fontPx + w.halfH), text: w.text, arrow: 1 }] : []));
        const length = arrowsWithWords([arrow], words2, opts.fontPx, set, opts.pointPx)[0].length;
        arrowLength.set(j, length);
        x += length + 2 * ARROW_GAP * 1.8 - GAP;
      }
      x += GAP;
    }
    const total = x - GAP;
    mid.forEach((m) => (m.x -= total / 2));
  } else {
    const cells = gridOf(
      items.map((p) => ({ minX: 0, minY: 0, maxX: Math.max(p.w, p.caption ? 2 * p.caption.halfW : 0), maxY: rowH })),
      GAP,
      fig.columns,
    );
    // (the cells run down the page, its y runs up)
    const cellH = rowH + GAP;
    cells.forEach((c) => mid.push({ x: c.x, y: -c.y + cellH / 2 }));
  }
  // (the structures stand with their middles on the row's, each caption under all of them, its middle under its structure's)
  const rowTop = (m: { y: number }) => m.y + rowH / 2;
  const atoms: Drawn["atoms"] = [];
  const bonds: Drawn["bonds"] = [];
  const arrows: Arrow[] = [];
  const pluses: NonNullable<Drawn["pluses"]> = [];
  const captions: Caption[] = [];
  const relations: Relation[] = [];
  const itemOf: number[] = [];
  let atomBase = 0;
  let bondBase = 0;
  let arrowBase = 0;
  let plusBase = 0;
  let captionId = 0;
  const grid = fig.columns != null;
  items.forEach((p, j) => {
    const m = mid[j];
    // (a row's structures are centred on y = 0; a grid's stand at the top of their cells: all captions under the tallest)
    const centreY = grid ? rowTop(m) - structH / 2 : 0;
    const part = moved(p.drawn, m.x - p.cx, centreY - p.cy, atomBase, bondBase, arrowBase, plusBase, relations.length);
    atoms.push(...part.atoms);
    bonds.push(...part.bonds);
    arrows.push(...part.arrows);
    pluses.push(...part.pluses);
    relations.push(...part.relations);
    itemOf.push(...part.relations.map(() => j));
    atomBase = Math.max(atomBase, ...part.atoms.map((a) => a.id));
    bondBase = Math.max(bondBase, 0, ...part.bonds.map((b) => b.id));
    arrowBase = Math.max(arrowBase, 0, ...part.arrows.map((a) => a.id));
    plusBase = Math.max(plusBase, 0, ...part.pluses.map((q) => q.id));
    if (p.caption) {
      const bottom = centreY - structH / 2 - CAPTION_GAP;
      captions.push({ id: ++captionId, x: m.x, y: bottom - p.caption.halfH, text: p.caption.text });
    }
    const words = arrowWords.get(j);
    if (words) {
      const length = arrowLength.get(j)!;
      const nextMid = mid[j + 1];
      const right = m.x + Math.max(p.w, p.caption ? 2 * p.caption.halfW : 0) / 2;
      const next = items[j + 1];
      const left = nextMid.x - Math.max(next.w, next.caption ? 2 * next.caption.halfW : 0) / 2;
      const x = (right + left) / 2;
      const id = ++arrowBase;
      arrows.push({ id, x, y: centreY, angle: 0, length } as Arrow);
      if (words.over) captions.push({ id: ++captionId, x, y: centreY + ARROW_CLEAR * opts.fontPx + words.over.halfH, text: words.over.text, arrow: id });
      if (words.under) captions.push({ id: ++captionId, x, y: centreY - ARROW_CLEAR * opts.fontPx - words.under.halfH, text: words.under.text, arrow: id });
    }
  });
  const drawn = { atoms, bonds, ...(relations.length ? { relations } : {}), ...(arrows.length ? { arrows } : {}), ...(pluses.length ? { pluses } : {}), ...(captions.length ? { captions } : {}) };
  return { drawn, itemOf };
}

/**
 * What each arrow between atoms of `drawn` ties, as the canvas's tip says it (utils/links `linkWords`): each end by its atom's number
 * in its structure, and a drawn H which of the two on its atom it is - pro-R or pro-S - where the drawing says, read by the same CIP as
 * the page's (chem/cipRun `hydrogensSaidAsked`). `itemOf`: each relation's item, from 0.
 */
async function tiesOf(drawn: Drawn, itemOf: readonly number[]): Promise<Tie[]> {
  const relations = drawn.relations ?? [];
  const links = linkArrows(relations);
  if (!links.length) return [];
  const said = await hydrogensSaidAsked(drawn, drawnHydrogenEnds(links, drawn.atoms));
  return links.map((r) => ({ item: itemOf[relations.indexOf(r)] + 1, words: linkWords(r, drawn.atoms, drawn.bonds, said) }));
}

/**
 * Every figure of `manifest`, drawn: its SVG, what it was drawn from, and
 * what each of its arrows between atoms ties. `read` gives a file's text by
 * its path from the manifest's folder, and throws where it cannot. A
 * mistake in the manifest or a file is a `FigureError` naming the figure
 * and the item.
 */
export async function drawFigures(manifest: unknown, read: (path: string) => string): Promise<FigureDrawn[]> {
  const given = checked(manifest);
  const doc = emptyWorkspaceDocument();
  const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings };
  const out: FigureDrawn[] = [];
  for (const fig of given.figures) {
    const style = styleOf({ preset: fig.style ?? given.style ?? STYLE_PRESETS[0].id, changes: {} });
    const { drawn, itemOf } = await drawnFigure(fig, style, read);
    out.push({ name: fig.name, svg: drawingSvg(drawn, aromatic, style, true), drawn, ties: await tiesOf(drawn, itemOf) });
  }
  return out;
}
