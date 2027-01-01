/**
 * A drawing a plugin's reader gives of a file (docs/PLUGINS.md, *A reader
 * that gives a drawing*): Meno's own record of what is copied, held to what
 * is written here before anything else of Meno reads it. The record's reader
 * takes most fields of an atom and a bond as they are, which is right of what
 * Meno wrote itself; what a plugin sends is never trusted so.
 *
 * `drawingGiven` makes a clean record of the fields listed here and no
 * others, each by its kind and range. A field that does not read is dropped,
 * and counted; so is a thing of the drawing that does not, but an atom or a
 * bond, without which it is another drawing: then all of it is refused. Read
 * whole, what comes out is a record in the form the plugin said, brought to
 * this Meno's by the record's own converters.
 *
 * The fields are data (`DRAWING_FIELDS`), so that what is checked, what the
 * documents say and the copy the plugins' own tests hold are one table.
 */
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import { WORDS_SIZE_READ, WORDS_SPACING_RANGE } from "../chem/captions";
import { isElementSymbol } from "../chem/elements";
import { ATOM_ORBITALS, BOND_ORBITALS, ORBITAL_LEAST, ORBITAL_MOST } from "../chem/orbitals";
import { ARROW_KINDS, ARROW_LONGER, branchable, WEIGHT_SHARE } from "../chem/reactionArrow";
import { AROMATIC_BOND } from "../chem/perception/kekule";
import { relationRead } from "../chem/relation";
import { isTypefaceName } from "../chem/styleFields";
import { TABLE_LINES } from "../chem/tableWords";
import { currentForm, RECORD } from "../fileForms";
import { curvesTied, type CurvedArrow } from "./curvesTied";
import { LABEL_SIDES } from "../layout/names";
import { drawingSettled } from "./drawingSettled";
import { GROUP_JOINED, GROUP_KINDS, GROUPS_DEEP, groupsMarked, type GroupGiven } from "./groupsMarked";

/** How much a drawing may hold: more, and none of it is taken. So much is on the page in a second or two; five times the atoms held it for half a minute. */
export const DRAWING_LIMITS = {
  /** The whole answer, in letters of JSON. */
  letters: 16 * 1024 * 1024,
  /** Lists and objects in one another. */
  deep: 16,
  /** Those its abbreviations stand for with them. */
  atoms: 20_000,
  bonds: 40_000,
  /** The atoms labelled by more than two letters: each such label is read, as a group may be written in it. */
  labels: 3_000,
  /** The bonds at one atom. */
  bondsAtAtom: 24,
  /** The rings that close in it, as many as its bonds are past a tree's: this many, or two for each three atoms. */
  rings: 100,
  /** Arrows, plus signs, words, shapes, handwriting and relations: each kind. */
  things: 10_000,
  /** Its groups in brackets: each is laid out against every bond of the drawing, two milliseconds of a drawing of the most atoms. */
  groups: 500,
  /** The atoms those hold together, one in several counted in each. */
  grouped: 100_000,
  /** All its words together, its atoms' labels with them, in letters. */
  words: 200_000,
  /** All its handwriting together, in points. */
  points: 200_000,
  /** All its lines together - bonds, arrows and shapes - in the drawing's units. */
  lines: 500_000,
} as const;

/** The highest id a thing has. */
export const ID_MOST = 1_000_000_000;

/** What a field may hold, as data. A field given null, or a mark (`true`) given false, is one not said. */
export type Spec =
  /** A whole number from 1 to `ID_MOST`, its list's own: no other of the list has it. */
  | { is: "id" }
  /** The id of an atom, or of a bond, of the drawing. */
  | { is: "atom" | "bond" }
  /** An atom of the group it is in, by its place there, from 0. */
  | { is: "place" }
  | { is: "integer" | "number"; least: number; most: number }
  /** A text of one letter at least, `most` at most: on one line, unless `lines`. */
  | { is: "text"; most: number; lines?: true }
  | { is: "typeface" | "colour" | "true" | "boolean" | "null" }
  | { is: "one-of"; of: readonly (string | number)[] }
  /** A list, `least` to `most` long: an entry that does not read dropped - or, `whole`, the list with it. */
  | { is: "list"; of: Spec; least?: number; most: number; whole?: true }
  | { is: "either"; of: readonly Spec[] }
  | Fields
  /** Fields by what one of them, `by`, says. */
  | { is: "by"; by: string; of: Readonly<Record<string, Fields>> }
  /** By the ring: its atoms' ids, ascending, joined by "-". */
  | { is: "rings"; of: Spec };
/** An object's fields: those it cannot do without (`must`), and the others. */
export type Fields = { is: "object"; must: Readonly<Record<string, Spec>>; may?: Readonly<Record<string, Spec>> };

/** The furthest from the drawing's origin a thing lies, either way, in its units. */
const FAR = 5_000;
const at: Spec = { is: "number", least: -FAR, most: FAR };
const long: Spec = { is: "number", least: 0.001, most: 2 * FAR };
const colour: Spec = { is: "colour" };
const mark: Spec = { is: "true" };
const text = (most: number): Spec => ({ is: "text", most });
const oneOf = (of: readonly (string | number)[]): Spec => ({ is: "one-of", of });
const whole = (least: number, most: number): Spec => ({ is: "integer", least, most });
const number = (least: number, most: number): Spec => ({ is: "number", least, most });
const object = (must: Fields["must"], may?: Fields["may"]): Fields => ({ is: "object", must, ...(may ? { may } : {}) });
const list = (of: Spec, most: number, more: { least?: number; whole?: true } = {}): Spec => ({ is: "list", of, most, ...more });
/** Where a mark is put, from what it is of, in ems of the labels: less than 50 away, as the page takes one. */
const markAt = object({ x: number(-35, 35), y: number(-35, 35) });
const stereoGroup = object({ kind: oneOf(["abs", "and", "or"]) }, { n: whole(1, 9999) });

/** What an atom is, of the drawing or of an abbreviation's group. */
const ATOM_CHEMISTRY = {
  charge: whole(-15, 15),
  isotope: whole(1, 400),
  radical: oneOf(["doublet", "singlet", "triplet"]),
  map: whole(1, 9999),
  rgroups: list(whole(1, 999), 64, { least: 1, whole: true }),
  list: object({ not: { is: "boolean" }, symbols: list(text(3), 120, { least: 1, whole: true }) }),
  hCount: whole(0, 20),
  hydrogens: whole(0, 20),
  invRet: oneOf(["invert", "retain"]),
  exactChange: mark,
  stereoGroup,
} satisfies Record<string, Spec>;

/** What a bond is besides its order, of the drawing or of an abbreviation's group. */
const BOND_CHEMISTRY = {
  query: oneOf(["single-or-double", "single-or-aromatic", "double-or-aromatic", "any"]),
  hydrogen: mark,
  coordination: mark,
  quadruple: mark,
  stereoGroup,
} satisfies Record<string, Spec>;

/** The atoms and bonds a label stands for. */
const ABBREVIATION = object(
  {
    atoms: list(object({ el: text(200), x: at, y: at }, ATOM_CHEMISTRY), 500, { least: 1, whole: true }),
    bonds: list(object({ a1: { is: "place" }, a2: { is: "place" }, order: oneOf([1, 2, 3, AROMATIC_BOND]) }, { ...BOND_CHEMISTRY, stereo: oneOf(["up", "down", "wavy", "either", "none"]), narrow: { is: "place" }, display: oneOf(["bold", "wedge", "dashed"]) }), 1000, { whole: true }),
    attach: list({ is: "place" }, 24, { least: 1, whole: true }),
  },
  { toward: object({ x: at, y: at }) },
);

const END: Spec = {
  is: "either",
  of: [object({ atom: { is: "atom" } }, { h: mark }), object({ bond: { is: "bond" } }), object({ gap: list({ is: "atom" }, 2, { least: 2, whole: true }) })],
};
const relation = (kind: string, least: number, most: number, shape: Fields): Fields =>
  object({ id: { is: "id" }, kind: oneOf([kind]), ends: list(END, most, { least, whole: true }) }, { shape, color: colour, ...(kind === "orbital" ? { at: object({ x: at, y: at }) } : {}) });

const box = { id: { is: "id" }, x0: at, y0: at, x1: at, y1: at } satisfies Record<string, Spec>;
const line = { width: number(0.05, 72), dash: mark, stroke: { is: "either", of: [colour, oneOf(["none"])] } } satisfies Record<string, Spec>;
const corner = object({ along: number(-100, 100), across: at });

/** Every field a drawing may hold, and what each may be. */
export const DRAWING_FIELDS = {
  atoms: object(
    { id: { is: "id" }, x: at, y: at, el: text(200) },
    { ...ATOM_CHEMISTRY, abbrev: ABBREVIATION, labelSide: oneOf(LABEL_SIDES), color: colour, weight: oneOf(["bold", "regular"]), chargeAt: markAt, stereoAt: markAt },
  ),
  bonds: object(
    { id: { is: "id" }, a: { is: "atom" }, b: { is: "atom" }, order: oneOf([1, 2, 3, AROMATIC_BOND]) },
    {
      ...BOND_CHEMISTRY,
      stereo: oneOf(["up", "down", "wavy", "either", "none"]),
      narrow: { is: "atom" },
      display: oneOf(["plain", "bold", "hashed", "dashed", "wedge"]),
      doubleMode: oneOf(["auto", "center", "left", "right"]),
      dative: mark,
      endpoints: list({ is: "atom" }, 24, { least: 2, whole: true }),
      attach: oneOf(["all", "any"]),
      behind: list({ is: "bond" }, 100),
      color: colour,
    },
  ),
  captions: object(
    { id: { is: "id" }, text: { is: "text", most: 200_000, lines: true } },
    {
      x: at,
      y: at,
      start: object({ x: at, y: at }),
      width: long,
      align: oneOf(["left", "right", "justify"]),
      size: number(WORDS_SIZE_READ[0], WORDS_SIZE_READ[1]),
      font: { is: "typeface" },
      lines: number(WORDS_SPACING_RANGE[0], WORDS_SPACING_RANGE[1]),
      marks: list(object({ from: whole(0, 200_000), to: whole(1, 200_000) }, { bold: mark, italic: mark, color: colour, script: oneOf(["sup", "sub"]), font: { is: "typeface" } }), 20_000),
      grid: { is: "object", must: {}, may: { widths: list({ is: "either", of: [long, { is: "null" }] }, 1000, { whole: true }), aligns: list(oneOf(["left", "center", "right"]), 1000, { whole: true }), head: whole(0, 1000), lines: oneOf(TABLE_LINES) } },
    },
  ),
  arrows: object(
    { id: { is: "id" }, x: at, y: at, angle: number(-6.3, 6.3), length: long },
    {
      kind: oneOf(ARROW_KINDS),
      heads: oneOf([2]),
      full: mark,
      longer: oneOf(ARROW_LONGER),
      dash: mark,
      weight: oneOf(Object.keys(WEIGHT_SHARE)),
      corners: list(corner, 64, { whole: true }),
      branches: list(object({ leaves: number(0, 1), to: corner }, { corners: list(corner, 64, { whole: true }) }), 32),
      color: colour,
    },
  ),
  pluses: object({ id: { is: "id" }, x: at, y: at }),
  shapes: {
    is: "by",
    by: "kind",
    of: {
      rect: object({ ...box, kind: oneOf(["rect"]) }, { ...line, radius: number(0, 10_000), fill: colour }),
      ellipse: object({ ...box, kind: oneOf(["ellipse"]) }, { ...line, fill: colour }),
      line: object({ ...box, kind: oneOf(["line"]) }, line),
      brackets: object({ ...box, kind: oneOf(["brackets"]) }, { ...line, round: mark, word: text(200), around: list({ is: "atom" }, 20_000, { least: 1, whole: true }) }),
    },
  },
  inks: object(
    { id: { is: "id" }, pen: oneOf(["pen", "marker"]), strokes: list(object({ points: list(at, 300_000, { least: 3, whole: true }) }, { pressure: mark }), 10_000, { least: 1 }) },
    { width: oneOf([0, 1, 2]), color: colour },
  ),
  relations: {
    is: "by",
    by: "kind",
    of: {
      electrons: relation("electrons", 2, 2, { is: "object", must: {}, may: { half: mark, bend: object({ along: number(-9.9, 9.9), out: number(-9.9, 9.9) }), noPair: mark, fromPair: mark } }),
      link: relation("link", 2, 2, { is: "object", must: {}, may: { heads: list({ is: "boolean" }, 2, { least: 2, whole: true }), head: oneOf(["open", "filled"]), dash: mark, side: oneOf([1, -1]) } }),
      orbital: relation("orbital", 0, 1, object({ form: oneOf([...ATOM_ORBITALS, ...BOND_ORBITALS]) }, { way: number(-360, 360), size: number(ORBITAL_LEAST, ORBITAL_MOST), swapped: mark, other: colour })),
    },
  },
  /** As the file draws them, a look alone: tied to the drawing by Meno (./curvesTied), and never in the record as such. */
  curvedArrows: object(
    { id: { is: "id" }, from: object({ x: at, y: at }), to: object({ x: at, y: at }) },
    { heads: list({ is: "boolean" }, 2, { least: 2, whole: true }), half: mark, through: object({ x: at, y: at }), dash: mark, color: colour },
  ),
  /** What the file states of atoms it has in brackets: made Meno's marks on them (./groupsMarked), and never in the record as such. */
  groups: object(
    { id: { is: "id" }, atoms: list({ is: "atom" }, 20_000, { least: 1, whole: true }), kind: oneOf(Object.keys(GROUP_KINDS)) },
    { count: text(20), joined: oneOf(Object.keys(GROUP_JOINED)), order: whole(1, 999), round: mark, in: whole(1, ID_MOST), shapes: list(whole(1, ID_MOST), 8) },
  ),
  aromaticRings: { is: "rings", of: mark },
  ringFills: { is: "rings", of: colour },
} as const satisfies Record<string, Spec>;

/**
 * How much Meno takes of the pictures a reader hands over (./picturesGiven); one past any of it is left out alone. Said to the
 * reader where they are its to keep to (`takes`), and written nowhere else.
 */
export const PICTURE_LIMITS = {
  /** Pictures of a drawing. */
  count: 200,
  /** The bytes of one: a full page's at a printer's density. */
  one: 8 * 1024 * 1024,
  /** The bytes of all of a file's. */
  all: 32 * 1024 * 1024,
  /** The letters of base64 on one line: what the page reads at once. */
  part: 256 * 1024,
  /** Pixels along a side, and in all, as its header says them: a small file may say it is vast, and is decoded at the size it says. */
  side: 16_384,
  pixels: 64_000_000,
} as const;

/** What a picture of a drawing says: its middle and its size on the page, what it is, how many bytes its parts come to, and how far it is turned, anticlockwise, in radians. */
export const PICTURE_FIELDS = object(
  { id: { is: "id" }, x: at, y: at, w: number(0.01, 2 * FAR), h: number(0.01, 2 * FAR), media: oneOf(["image/png", "image/jpeg"]), bytes: whole(1, PICTURE_LIMITS.one) },
  { turn: number(-6.3, 6.3) },
);

/** The printed length, in points, of a bond 1.8 units long; and the labels' size, in points. */
export const DRAWING_SIZES = { bondPt: number(0.1, 1000), labelPt: number(0.1, 1000) } as const;

/** What holds of a drawing besides each field's own form, in words. */
export const DRAWING_RULES: readonly string[] = [
  `An id is a whole number from 1 to ${ID_MOST}, no other of its list's; an atom and a bond may have the same.`,
  `A usual bond is ${NOMINAL_BOND_LENGTH} units long; x runs to the right and y up.`,
  "No bond joins an atom to itself, and no two bonds join the same two atoms: else the whole is refused.",
  "A wedge (stereo up or down, or display wedge) says the atom it is narrow at, one of its bond's two (narrow): else it is dropped.",
  "Order 4 is an aromatic bond, one the file does not say single or double: Meno gives its ring single and double bonds, and draws those of a ring that cannot have them single.",
  "hydrogens is how many the atom carries that are no atoms of the drawing, as the file states it (hCount is a query's least count): given with an element's symbol alone, a group's label writes its own.",
  "Stereo up, down and wavy are a single bond's, either and doubleMode a double bond's, quadruple a bond's of order 3.",
  "endpoints and attach are given together.",
  "list is given with the element L, rgroups with R#.",
  "A caption has a place, one of two: its middle (x and y), or where its words start (start: the left end of the first line's baseline, however its lines are aligned). With neither it is left out; of one with both the start is dropped.",
  "A caption's marks lie inside its text, in order, none over another.",
  "A table (grid) has at most 10000 cells, its columns times its rows.",
  "A box's x0 is less than its x1, and its y0 than its y1; a line's two ends are apart.",
  "A stroke's points are three numbers each: x, y and the pressure, from 0 to 1.",
  "Only an arrow of no kind with one head has branches.",
  "An orbital on an atom is of an atom's form, on a bond of a bond's; on neither, it has a place (at).",
  "A curved arrow (curvedArrows) says a look: its line's two ends, which of them have a head (heads; unsaid, the one at to), half a head or a whole one, a point its line passes about halfway (through). One whose heads do not read, or are none, is left out. Meno ties its ends to the atoms and bonds under them, or leaves it out and says so.",
  "A group (groups) says what the file states of atoms it has in brackets, and no more: what follows from it is Meno's. It names the drawing's own atoms, each once, one with a label standing in it with all the label stands for; one that names an atom the drawing has not, or one twice, is left out alone, and its brackets stay as they are drawn.",
  "A group's count is as the file has it, with the kinds unit and times, and is not given where the file gives none; order, a component's place among the others, goes with component. A whole number is how many times what is drawn is there; of a unit with any other count, or none, Meno states no formula. joined unsaid is head to tail.",
  `A group that lies in another names it (in): its atoms are that one's too, listed there or not. None lies in itself, by however many others, and no more than ${GROUPS_DEEP} lie in one another: else in is dropped.`,
  "Meno draws a group's brackets itself, with its count: the shapes of kind brackets it names (shapes) are taken away, but one whose word is not the count.",
  "A ring's atoms are joined in it: each to two others of it at least.",
  "An entry of notCarried whose how is nearly may say which things of the drawing it is of, by their ids (on: a list for each kind, of those in notCarried.on): Meno marks them. An id that is none of the drawing's is let go.",
  "A picture (pictures) is given where the question says Meno takes them (takes), its bytes before the answer, in parts. One that is not as its fields say, or past a limit, is left out alone and counted as damaged.",
];

/** The table as data: what the plugins' repository holds a copy of. */
export const drawingContract = () => ({ format: RECORD, form: currentForm(RECORD), sizes: DRAWING_SIZES, limits: DRAWING_LIMITS, fields: DRAWING_FIELDS, rules: DRAWING_RULES, pictures: { limits: PICTURE_LIMITS, fields: PICTURE_FIELDS }, notCarried: { most: NOT_CARRIED_MOST, name: NAME_MOST, on: NAMED_ON } });

type ListName = keyof typeof DRAWING_FIELDS;
/** What was dropped of a drawing given: whole things, by their list; fields and rings' marks that did not read (`details`); and what is no drawing's, or no plugin's to give (`foreign`). */
export type Dropped = { things: Partial<Record<ListName, number>>; details: number; foreign: number };

/** An atom put an H the file does not place, by its id, and those of its ring system that could have carried it. */
export type HChosen = { atom: number; or: number[] };

/** The record made of what was given, and what was dropped of it, what Meno drew as the nearest there is, the H it placed itself, and the captions whose x and y are where their words start - or why none of it is taken: it does not read, or it holds more than a drawing may (`most`, in words). */
export type DrawingRead = { record: Record<string, unknown>; dropped: Dropped; nearly: NotCarried[]; /** What is said of its curved arrows: those tied, and those left out (./curvesTied). */ curves: NotCarried[]; chosen: HChosen[]; starts: number[]; /** Each bond's id in the record, by the one it was given: only where they were numbered anew. */ bondIds?: ReadonlyMap<number, number>; /** The brackets taken away for Meno's own, by the id they had, with the atoms they were round. */ bracketsOf?: ReadonlyMap<number, readonly number[]> } | { problem: "unread" } | { problem: "large"; most: string };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const isWhole = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const has = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);
// eslint-disable-next-line no-control-regex -- what a text may not hold is just these
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;

/** Whether what was sent is within the limits of size and of depth: looked through without going into itself, and given up once past either. */
function withinSize(given: unknown): boolean {
  const waiting: { v: unknown; deep: number }[] = [{ v: given, deep: 0 }];
  let letters = 0;
  while (waiting.length) {
    const { v, deep } = waiting.pop()!;
    letters += typeof v === "string" ? v.length + 3 : 2;
    if (typeof v === "object" && v !== null) {
      if (deep >= DRAWING_LIMITS.deep) return false;
      if (Array.isArray(v)) for (const x of v) waiting.push({ v: x, deep: deep + 1 });
      else
        for (const key of Object.keys(v)) {
          letters += key.length + 3;
          waiting.push({ v: (v as Json)[key], deep: deep + 1 });
        }
    }
    if (letters > DRAWING_LIMITS.letters) return false;
  }
  return true;
}

/** What is read by: the ids there are, how many atoms the group read now has, and what was dropped as it is read. */
type Here = { atoms: ReadonlySet<number>; bonds: ReadonlySet<number>; places: number; dropped: number };

/** `v` as `spec` has it, made anew - or undefined, where it is not that. What is dropped inside it is counted in `here`. */
function readAs(spec: Spec, v: unknown, here: Here): unknown {
  switch (spec.is) {
    case "id":
      return isWhole(v) && v >= 1 && v <= ID_MOST ? v : undefined;
    case "atom":
      return here.atoms.has(v as number) ? v : undefined;
    case "bond":
      return here.bonds.has(v as number) ? v : undefined;
    case "place":
      return isWhole(v) && v >= 0 && v < here.places ? v : undefined;
    case "integer":
    case "number":
      return (spec.is === "integer" ? isWhole(v) : typeof v === "number") && (v as number) >= spec.least && (v as number) <= spec.most ? v : undefined;
    case "text":
      return typeof v === "string" && v.trim() && v.length <= spec.most && !CONTROL.test(v) && (spec.lines || !/[\t\n\u2028\u2029]/.test(v)) ? v : undefined;
    case "typeface":
      return typeof v === "string" && isTypefaceName(v) ? v : undefined;
    case "colour":
      return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
    case "true":
      return v === true ? v : undefined;
    case "boolean":
      return typeof v === "boolean" ? v : undefined;
    case "null":
      return v === null ? v : undefined;
    case "one-of":
      return spec.of.includes(v as string) ? v : undefined;
    case "list": {
      if (!Array.isArray(v) || v.length > spec.most) return undefined;
      const out: unknown[] = [];
      for (const x of v) {
        const read = readAlone(spec.of, x, here);
        if (read !== undefined) out.push(read);
        else if (spec.whole) return undefined;
        else here.dropped++;
      }
      return out.length >= (spec.least ?? 0) ? out : undefined;
    }
    case "either":
      for (const one of spec.of) {
        const read = readAlone(one, v, here);
        if (read !== undefined) return read;
      }
      return undefined;
    case "by": {
      const kind = isObject(v) ? v[spec.by] : undefined;
      return typeof kind === "string" && has(spec.of, kind) ? readAs(spec.of[kind], v, here) : undefined;
    }
    case "rings":
      return undefined;
    case "object": {
      if (!isObject(v)) return undefined;
      const out: Json = {};
      // (the atoms of an abbreviation's group: what its bonds name by their places)
      const inside = spec === ABBREVIATION ? { ...here, places: Array.isArray(v.atoms) ? v.atoms.length : 0, dropped: 0 } : here;
      for (const [key, of] of Object.entries(spec.must)) {
        const read = has(v, key) ? readAlone(of, v[key], inside) : undefined;
        if (read === undefined) return undefined;
        out[key] = read;
      }
      for (const key of Object.keys(v)) {
        if (has(spec.must, key)) continue;
        const of = spec.may && has(spec.may, key) ? spec.may[key] : undefined;
        if (v[key] === null || (of?.is === "true" && v[key] === false)) continue;
        const read = of && readAlone(of, v[key], inside);
        if (read === undefined) inside.dropped++;
        else out[key] = read;
      }
      if (inside !== here) here.dropped += inside.dropped;
      return out;
    }
  }
}

/** `readAs`, what is dropped inside counted only where the thing itself reads: one left out is counted once. */
function readAlone(spec: Spec, v: unknown, here: Here): unknown {
  const was = here.dropped;
  const read = readAs(spec, v, here);
  if (read === undefined) here.dropped = was;
  return read;
}

/** `v` read by fields that name nothing of a drawing's - no atom, no bond -, and how many of them were dropped; none, where it does not read. */
export function fieldsRead(spec: Fields, v: unknown): { read?: Record<string, unknown>; dropped: number } {
  const here: Here = { atoms: new Set(), bonds: new Set(), places: 0, dropped: 0 };
  const read = readAlone(spec, v, here) as Json | undefined;
  return { ...(read ? { read } : {}), dropped: here.dropped };
}

/** `keys` of `o` taken away, those it has; how many. */
function without(o: Json, ...keys: string[]): number {
  let n = 0;
  for (const key of keys)
    if (has(o, key)) {
      delete o[key];
      n++;
    }
  return n;
}

/** An atom's fields that do not go with its element, dropped: how many. */
function atomHeld(a: Json): number {
  return (a.el === "L" ? 0 : without(a, "list")) + (a.el === "R#" ? 0 : without(a, "rgroups")) + (isElementSymbol(a.el as string) ? 0 : without(a, "hydrogens"));
}

/** A bond's fields that do not go with its order, or say half of a thing, dropped: how many. `ends`, what it joins. */
function bondHeld(b: Json, ends: readonly unknown[]): number {
  let n = 0;
  if (has(b, "narrow") && !ends.includes(b.narrow)) n += without(b, "narrow");
  const single = b.order === 1;
  if (b.stereo === "none") delete b.stereo;
  if (((b.stereo === "up" || b.stereo === "down") && (!single || !has(b, "narrow"))) || (b.stereo === "wavy" && !single) || (b.stereo === "either" && b.order !== 2)) n += without(b, "stereo");
  if (b.display === "wedge" && !has(b, "narrow")) n += without(b, "display");
  if (b.order !== 2) n += without(b, "doubleMode");
  if (b.order !== 3) n += without(b, "quadruple");
  if (has(b, "endpoints") !== has(b, "attach")) n += without(b, "endpoints", "attach");
  return n;
}

/** An abbreviation's group held together: its bonds between two atoms each, no two the same; null, where they are not. */
function groupHeld(g: Json): number | null {
  let n = 0;
  const pairs = new Set<string>();
  for (const a of g.atoms as Json[]) n += atomHeld(a);
  for (const b of g.bonds as Json[]) {
    const pair = [b.a1 as number, b.a2 as number].sort((x, y) => x - y).join("-");
    if (b.a1 === b.a2 || pairs.has(pair)) return null;
    pairs.add(pair);
    n += bondHeld(b, [b.a1, b.a2]);
  }
  return n;
}

/** The most cells a table has, its columns times its rows. */
const CELLS_MOST = 10_000;

/** Words held together: their place, their marks inside them and apart, their table no larger than one is: how many fields were dropped; null, where they have no place. */
function wordsHeld(c: Json): number | null {
  let n = 0;
  if (has(c, "x") && has(c, "y")) n += without(c, "start");
  else if (!has(c, "start")) return null;
  else n += without(c, "x", "y");
  const words = c.text as string;
  if (Array.isArray(c.marks)) {
    let end = 0;
    const kept = (c.marks as { from: number; to: number }[]).filter((m) => {
      const reads = m.from >= end && m.to > m.from && m.to <= words.length && Object.keys(m).length > 2;
      if (reads) end = m.to;
      return reads;
    });
    n += c.marks.length - kept.length;
    if (kept.length) c.marks = kept;
    else delete c.marks;
  }
  if (isObject(c.grid)) {
    let rows = 1;
    let columns = 1;
    let row = 1;
    for (let i = 0; i < words.length; i++) {
      if (words[i] === "\t") columns = Math.max(columns, ++row);
      else if (words[i] === "\n") {
        rows++;
        row = 1;
      }
    }
    if (rows * columns > CELLS_MOST) n += without(c, "grid");
  }
  return n;
}

/** Whether a shape lies as its kind does. */
const shapeLies = (s: Json) => (s.kind === "line" ? s.x0 !== s.x1 || s.y0 !== s.y1 : (s.x1 as number) > (s.x0 as number) && (s.y1 as number) > (s.y0 as number));

/** A ring's key, where its atoms are of the drawing, ascending, and joined in a ring: each to two others of it at least. */
function ringReads(key: string, joined: ReadonlyMap<number, readonly number[]>): boolean {
  if (key.length > 2000 || !/^[1-9]\d*(-[1-9]\d*){2,}$/.test(key)) return false;
  const ids = key.split("-").map(Number);
  const ring = new Set(ids);
  return ids.every((id, i) => (i === 0 || id > ids[i - 1]) && (joined.get(id) ?? []).filter((x) => ring.has(x)).length >= 2);
}

/** The number of separate structures `ids` make, joined by `bonds`. */
function structuresIn(ids: ReadonlySet<number>, bonds: readonly { a: number; b: number }[]): number {
  const of = new Map<number, number>();
  const top = (id: number) => {
    let x = id;
    while (of.has(x)) x = of.get(x)!;
    // (the way there made short, so that a long chain is not walked again)
    for (let y = id; y !== x; ) {
      const next = of.get(y)!;
      of.set(y, x);
      y = next;
    }
    return x;
  };
  let n = ids.size;
  for (const { a, b } of bonds) {
    const [p, q] = [top(a), top(b)];
    if (p === q) continue;
    of.set(p, q);
    n--;
  }
  return n;
}

/** The bonds numbered on from the atoms, where a number is both an atom's and a bond's: Meno's own have one counter, and what is on a bond would be lost between the two. */
function bondsApart(atoms: ReadonlySet<number>, bonds: Json[], relations: readonly Json[]): ReadonlyMap<number, number> | undefined {
  if (!bonds.some((b) => atoms.has(b.id as number))) return undefined;
  let next = 0;
  for (const id of atoms) next = Math.max(next, id);
  const now = new Map(bonds.map((b) => [b.id as number, ++next]));
  for (const b of bonds) {
    b.id = now.get(b.id as number);
    if (Array.isArray(b.behind)) b.behind = b.behind.map((id) => now.get(id));
  }
  for (const r of relations) r.ends = (r.ends as Json[]).map((e) => (has(e, "bond") ? { bond: now.get(e.bond as number) } : e));
  return now;
}

const UNREAD: DrawingRead = { problem: "unread" };
const large = (most: string): DrawingRead => ({ problem: "large", most });
const said = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

/** What a reader gave as a drawing, made a record of what may be in one (`DRAWING_FIELDS`), and what was dropped of it; or why none of it is taken. */
export function drawingGiven(raw: unknown): DrawingRead {
  if (!isObject(raw) || raw.format !== RECORD || !isWhole(raw.version) || raw.version < 1 || raw.version > currentForm(RECORD)) return UNREAD;
  if (!withinSize(raw)) return large("16 MB");
  if (!Array.isArray(raw.atoms) || !Array.isArray(raw.bonds)) return UNREAD;
  if (raw.atoms.length > DRAWING_LIMITS.atoms) return large(`${said(DRAWING_LIMITS.atoms)} atoms`);
  if (raw.bonds.length > DRAWING_LIMITS.bonds) return large(`${said(DRAWING_LIMITS.bonds)} bonds`);
  const idsOf = (l: readonly unknown[]) => new Set(l.map((x) => (isObject(x) ? x.id : undefined)).filter((id): id is number => isWhole(id) && id >= 1 && id <= ID_MOST));
  const here: Here = { atoms: idsOf(raw.atoms), bonds: idsOf(raw.bonds), places: 0, dropped: 0 };
  if (here.atoms.size < raw.atoms.length || here.bonds.size < raw.bonds.length) return UNREAD;
  const bondPt = readAs(DRAWING_SIZES.bondPt, raw.bondPt, here);
  if (bondPt === undefined) return UNREAD;
  const dropped: Dropped = { things: {}, details: 0, foreign: 0 };
  const record: Json = { format: RECORD, version: raw.version, bondPt };
  if (raw.labelPt != null) {
    const labelPt = readAs(DRAWING_SIZES.labelPt, raw.labelPt, here);
    if (labelPt === undefined) here.dropped++;
    else record.labelPt = labelPt;
  }

  // the atoms and bonds: each reads, or none of the drawing is taken
  const atoms: Json[] = [];
  let inGroups = 0;
  for (const v of raw.atoms) {
    const a = readAs(DRAWING_FIELDS.atoms, v, here) as Json | undefined;
    if (!a) return UNREAD;
    here.dropped += atomHeld(a);
    if (isObject(a.abbrev)) {
      const n = groupHeld(a.abbrev);
      here.dropped += n ?? without(a, "abbrev");
      if (n !== null) inGroups += (a.abbrev as { atoms: unknown[] }).atoms.length;
      if (atoms.length + inGroups > DRAWING_LIMITS.atoms) return large(`${said(DRAWING_LIMITS.atoms)} atoms`);
    }
    atoms.push(a);
  }
  if (atoms.filter((a) => (a.el as string).length > 2).length > DRAWING_LIMITS.labels) return large(`${said(DRAWING_LIMITS.labels)} labels of more than two letters`);
  const bonds: (Json & { a: number; b: number })[] = [];
  const joined = new Map<number, number[]>();
  for (const v of raw.bonds) {
    const b = readAs(DRAWING_FIELDS.bonds, v, here) as (Json & { a: number; b: number }) | undefined;
    if (!b || b.a === b.b || joined.get(b.a)?.includes(b.b)) return UNREAD;
    for (const [from, to] of [[b.a, b.b], [b.b, b.a]]) {
      const to1 = joined.get(from);
      if (to1) to1.push(to);
      else joined.set(from, [to]);
      if (joined.get(from)!.length > DRAWING_LIMITS.bondsAtAtom) return large(`${DRAWING_LIMITS.bondsAtAtom} bonds at an atom`);
    }
    here.dropped += bondHeld(b, [b.a, b.b]);
    if (Array.isArray(b.behind)) {
      const others = [...new Set(b.behind)].filter((id) => id !== b.id);
      here.dropped += b.behind.length - others.length;
      if (others.length) b.behind = others;
      else delete b.behind;
    }
    bonds.push(b);
  }
  if (bonds.length - atoms.length + structuresIn(here.atoms, bonds) > Math.max(DRAWING_LIMITS.rings, (2 * atoms.length) / 3)) return large("two rings for each three atoms");

  // what else is drawn: each thing that does not read left out alone
  const readThings = (name: Exclude<ListName, "atoms" | "bonds" | "aromaticRings" | "ringFills">, held: (x: Json, given: Json) => number | null): Json[] | null => {
    const v = raw[name];
    if (v == null) return [];
    if (!Array.isArray(v)) {
      dropped.things[name] = 1;
      return [];
    }
    if (v.length > DRAWING_LIMITS.things) return null;
    const ids = new Set<unknown>();
    const out = v.flatMap((one): Json[] => {
      const was = here.dropped;
      const x = readAlone(DRAWING_FIELDS[name], one, here) as Json | undefined;
      const n = x && !ids.has(x.id) ? held(x, one as Json) : null;
      if (!x || n === null) {
        here.dropped = was;
        dropped.things[name] = (dropped.things[name] ?? 0) + 1;
        return [];
      }
      here.dropped += n;
      ids.add(x.id);
      return [x];
    });
    if (out.length) record[name] = out;
    return out;
  };
  record.atoms = atoms;
  record.bonds = bonds;
  const captions = readThings("captions", wordsHeld);
  // (words given by their start: at it, till they are put down in a workspace's style, which alone says where their middle is)
  const starts = (captions ?? []).flatMap((c) => {
    if (!has(c, "start")) return [];
    Object.assign(c, c.start);
    delete c.start;
    return [c.id as number];
  });
  const arrows = readThings("arrows", (a) => (branchable(a as Parameters<typeof branchable>[0]) ? 0 : without(a, "branches")));
  const pluses = readThings("pluses", () => 0);
  const shapes = readThings("shapes", (s) => (shapeLies(s) ? 0 : null));
  const inks = readThings("inks", (k) => {
    const strokes = k.strokes as { points: number[] }[];
    const kept = strokes.filter(({ points }) => points.length % 3 === 0 && points.every((p, i) => i % 3 !== 2 || (p >= 0 && p <= 1)));
    k.strokes = kept;
    return kept.length ? strokes.length - kept.length : null;
  });
  const relations = readThings("relations", (r) => {
    // (its ends as its kind takes them, and an orbital's form as what it is on does: lib/chem/relation)
    const free = r.kind === "orbital" && !(r.ends as unknown[]).length;
    return relationRead(r) ? (free ? 0 : without(r, "at")) : null;
  });
  // (one whose heads do not read, or are none, is no arrow)
  const curves = readThings("curvedArrows", (c, given) => (c.heads ? (c.heads as boolean[]).some(Boolean) : given.heads == null) ? 0 : null);
  delete record.curvedArrows;
  const groups = readThings("groups", (g) => {
    const its = g.atoms as number[];
    if (new Set(its).size < its.length) return null;
    return (g.kind === "unit" || g.kind === "times" ? 0 : without(g, "count")) + (g.kind === "component" ? 0 : without(g, "order"));
  });
  delete record.groups;
  if (!captions || !arrows || !pluses || !shapes || !inks || !relations || !curves || !groups || relations.length + curves.length > DRAWING_LIMITS.things) return large(`${said(DRAWING_LIMITS.things)} things of a kind`);
  for (const name of ["aromaticRings", "ringFills"] as const) {
    const v = raw[name];
    if (v == null) continue;
    if (!isObject(v)) {
      here.dropped++;
      continue;
    }
    const kept = Object.entries(v).flatMap(([key, one]): [string, unknown][] => {
      if (one === null || one === false) return [];
      const read = ringReads(key, joined) ? readAs(DRAWING_FIELDS[name].of, one, here) : undefined;
      if (read === undefined) here.dropped++;
      return read === undefined ? [] : [[key, read]];
    });
    if (kept.length) record[name] = Object.fromEntries(kept);
  }

  const letters = (l: readonly Json[], key: string) => l.reduce((n, x) => n + (x[key] as string).length, 0);
  if (letters(captions, "text") + letters(atoms, "el") > DRAWING_LIMITS.words) return large(`${said(DRAWING_LIMITS.words)} letters of words`);
  if (inks.reduce((n, k) => n + (k.strokes as { points: number[] }[]).reduce((m, s) => m + s.points.length / 3, 0), 0) > DRAWING_LIMITS.points) return large(`${said(DRAWING_LIMITS.points)} points of handwriting`);
  const byId = new Map(atoms.map((a) => [a.id, a as { x: number; y: number }]));
  const far = (x0: unknown, y0: unknown, x1: unknown, y1: unknown) => Math.hypot((x1 as number) - (x0 as number), (y1 as number) - (y0 as number));
  const lines =
    bonds.reduce((n, b) => n + far(byId.get(b.a)!.x, byId.get(b.a)!.y, byId.get(b.b)!.x, byId.get(b.b)!.y), 0) +
    arrows.reduce((n, a) => n + (a.length as number), 0) +
    shapes.reduce((n, s) => n + 2 * far(s.x0, s.y0, s.x1, s.y1), 0);
  if (lines > DRAWING_LIMITS.lines) return large(`${said(DRAWING_LIMITS.lines)} units of lines`);

  // (its curved arrows tied, as Meno's own: relations of the drawing like the others)
  const tied = curvesTied(curves as CurvedArrow[], atoms as { id: number; x: number; y: number }[], bonds as (Json & { id: number; a: number; b: number })[], relations.reduce((n, r) => Math.max(n, r.id as number), 0) + 1);
  if (tied.relations.length) {
    relations.push(...(tied.relations as unknown as Json[]));
    record.relations = relations;
  }

  const bondIds = bondsApart(here.atoms, bonds, relations);
  if (groups.length > DRAWING_LIMITS.groups) return large(`${said(DRAWING_LIMITS.groups)} groups in brackets`);
  // (what its brackets say, put on its atoms, numbered on from them and their bonds; the brackets are Meno's to draw then)
  const marked = groupsMarked(groups as unknown as GroupGiven[], shapes as { id: number; kind: string; word?: string }[], [...atoms, ...bonds].reduce((n, x) => Math.max(n, x.id as number), 0) + 1, DRAWING_LIMITS.grouped);
  if (!marked) return large(`${said(DRAWING_LIMITS.grouped)} atoms in brackets`);
  here.dropped += marked.dropped;
  for (const a of atoms) if (marked.marks.has(a.id as number)) a.sgroups = marked.marks.get(a.id as number);
  if (marked.taken.size) {
    const left = shapes.filter((s) => !marked.taken.has(s.id as number));
    if (left.length) record.shapes = left;
    else delete record.shapes;
  }
  const { single, chosen } = drawingSettled(atoms, bonds);

  // what is no drawing's, or not a plugin's to give: a list by its entries, anything else as one (its pictures are read apart: ./picturesGiven)
  for (const key of Object.keys(raw)) {
    if (has(DRAWING_FIELDS, key) || ["format", "version", "bondPt", "labelPt", "pictures"].includes(key)) continue;
    const v = raw[key];
    dropped.foreign += Array.isArray(v) ? v.length : v == null ? 0 : 1;
  }
  dropped.details = here.dropped;
  // (which bonds those drawn single are - of one in an abbreviation's group, the atom it is written as)
  const alone = new Set(single);
  const on = {
    atoms: single.length ? atoms.filter((a) => ((a.abbrev as { bonds: Json[] } | undefined)?.bonds ?? []).some((b) => alone.has(b))).map((a) => a.id as number) : [],
    bonds: bonds.filter((b) => alone.has(b)).map((b) => b.id as number),
  };
  return {
    record,
    dropped,
    nearly: single.length ? [{ what: single.length === 1 ? "aromatic bond" : "aromatic bonds", count: single.length, how: "nearly", as: single.length === 1 ? "a single bond" : "single bonds", on: { ...(on.atoms.length ? { atoms: on.atoms } : {}), ...(on.bonds.length ? { bonds: on.bonds } : {}) } }] : [],
    curves: tied.notCarried,
    chosen: chosen.map(({ atom, or }) => ({ atom: atom.id as number, or: or.map((a) => a.id as number) })),
    starts,
    ...(bondIds ? { bondIds } : {}),
    ...(marked.taken.size ? { bracketsOf: marked.taken } : {}),
  };
}

/**
 * Something of the file a reader's drawing does not hold as the file has it: what it is, in the reader's words, how many, and
 * how - left out; drawn as something near it (`as`, where the reader says what; `on`, the things of the drawing it is of, by id, where it says them); or damaged in the file, and left out.
 */
export type NotCarried = { what: string; count: number; how: "left-out" | "nearly" | "damaged"; as?: string; on?: NamedOn };

/** The kinds of thing a reader's `on` names. */
export const NAMED_ON = ["atoms", "bonds", "captions", "arrows", "shapes", "inks"] as const;
/** Those things by id; and, of Meno's own, the relations it made of curved arrows. */
export type NamedOn = Partial<Record<(typeof NAMED_ON)[number] | "relations", number[]>>;

/** How many a reader's list of what it did not carry is read for, and how long a name in it is kept. */
export const NOT_CARRIED_MOST = 200;
export const NAME_MOST = 60;

/** A plugin's word for a thing, as Meno shows one: a name on one line, of no more than `NAME_MOST` letters. */
function nameOf(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const letters = [...v.slice(0, 4 * NAME_MOST).replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()];
  return letters.slice(0, NAME_MOST).join("").trim() || undefined;
}

/** What a drawing read has by other ids than it was given, or no more. */
type Renamed = Pick<Extract<DrawingRead, { record: unknown }>, "bondIds" | "bracketsOf">;

/** The things a reader says an entry is of, by the ids they have in the record (`bondIds`, where its bonds were numbered anew): what does not read let go. What is said of brackets taken away for Meno's own (`bracketsOf`) is said of the atoms they were round. Whether there is a thing of an id is not asked here. */
function namedOn(v: unknown, { bondIds, bracketsOf }: Renamed): { on?: NamedOn } {
  if (!isObject(v)) return {};
  const on: NamedOn = {};
  for (const kind of NAMED_ON) {
    const given = has(v, kind) ? v[kind] : undefined;
    if (!Array.isArray(given)) continue;
    const ids = given.slice(0, DRAWING_LIMITS.bonds).flatMap((id) => (!isWhole(id) ? [] : kind === "bonds" && bondIds ? (bondIds.get(id) ?? []) : [id]));
    if (ids.length) on[kind] = [...new Set(ids)];
  }
  const gone = (on.shapes ?? []).filter((id) => bracketsOf?.has(id));
  if (gone.length) {
    on.atoms = [...new Set([...(on.atoms ?? []), ...gone.flatMap((id) => bracketsOf!.get(id)!)])];
    const left = on.shapes!.filter((id) => !bracketsOf!.has(id));
    if (left.length) on.shapes = left;
    else delete on.shapes;
  }
  return Object.keys(on).length ? { on } : {};
}

/** What a reader says it did not carry, as far as it reads; and how many more it says that do not, or are past the most read. */
export function notCarriedGiven(raw: unknown, renamed: Renamed = {}): { list: NotCarried[]; more: number } {
  if (!Array.isArray(raw)) return { list: [], more: 0 };
  const read = raw.slice(0, NOT_CARRIED_MOST).flatMap((v): NotCarried[] => {
    const what = isObject(v) ? nameOf(v.what) : undefined;
    if (!isObject(v) || !what || !isWhole(v.count) || v.count < 1 || (v.how !== "left-out" && v.how !== "nearly" && v.how !== "damaged")) return [];
    const as = v.how === "nearly" ? nameOf(v.as) : undefined;
    return [{ what, count: v.count, how: v.how, ...(as ? { as } : {}), ...(v.how === "nearly" ? namedOn(v.on, renamed) : {}) }];
  });
  return { list: read, more: raw.length - read.length };
}
