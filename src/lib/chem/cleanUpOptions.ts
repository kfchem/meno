/**
 * What one Clean-up is asked (docs/EDITOR-2D.md, *Clean up with options*): one record, read from one table. The table gives each
 * option's name on screen, its choices in order with their names, and what it needs of the structures to change anything there; the
 * first choice of each is the one the Clean-up key takes. From it come the screen's rows (Workspace `CleanUpWithOptions`), the form a
 * conversation is told (`optionsForm`), the reading of what either gives (`optionsRead`) and the record the one door takes
 * (Workspace chem/cleanUp `drawnAfresh`) - so that a choice is offered on screen exactly where it is offered to a conversation, and
 * both are drawn by one path. A choice enters the table with the code that draws it. Nothing of it is kept: not in the style, not in
 * the file, not for the next Clean-up.
 *
 * Pure: no page, no layout.
 */
import { readRef, refText } from "./reference";

/** What the structures asked about hold, as far as an option needs to know to change anything there. */
export type CleanUpFacts = {
  /** Whole structures are cleaned up, not a part of one. */
  whole: boolean;
  /** One of them holds a sugar unit (lib/chem/perception/sugars). */
  sugar: boolean;
  /** None of them holds a ring system drawn in perspective - a chair, a cage, a solid - which is never turned: each can be turned whole. */
  turnable: boolean;
  /** A bond of one of them is named: the bond the screen was opened on, or the one bond selected. */
  bond: boolean;
  /**
   * One of them lies in a step of a reaction drawn with an arrow whose atom map stands for the drawing as it is (the map *Atom map*
   * makes and keeps on the arrow): its structures before the arrow and after it, and which atoms of the one are which of the other.
   */
  reaction: boolean;
  /** One of them holds a stereocentre its drawing states that carries an H of its own, drawn or not. */
  stereoH: boolean;
  /** One of them can be brought nearer a shape: turned whole, or folded at a single bond outside its rings. */
  foldable: boolean;
  /** One of them holds a bridged ring system: two of its rings share three atoms or more. */
  bridged: boolean;
  /** One of them holds a group on its skeleton: an atom beside its rings, its longest chain and what joins them. */
  groups: boolean;
};

/**
 * One choice of an option: its value in the record, its name on screen, and what it draws, said to a conversation; what it needs of the
 * structures beside what its option needs (`needs`); and whether it is said of a bond (`bond`: its value in the record the bond and
 * how it lies, `{bond, lies}`).
 */
export type CleanUpChoice = { readonly value: string; readonly name: string; readonly says: string; readonly needs?: readonly (keyof CleanUpFacts)[]; readonly bond?: true };

/**
 * One option: its field in the record, its name on screen, what it is, its choices (the first the key's), and what it needs; and
 * whether, beside its choices, any width by a height may be asked for (`ratio`: its value in the record `{w, h}`).
 */
type Row = {
  readonly field: string;
  readonly name: string;
  readonly says: string;
  readonly choices: readonly CleanUpChoice[];
  readonly needs: readonly (keyof CleanUpFacts)[];
  readonly ratio?: true;
};

/** The options, in the order the screen lists them. */
export const CLEAN_UP_ROWS = [
  {
    field: "labels",
    name: "Labels",
    says: "groups such as OAc, OBz or PPh3",
    choices: [
      { value: "auto", name: "Auto", says: "each group a chemist would write by name written so, where that hides less, and a lone ion such as PF6- as its formula; a label already there that would not be written so drawn out" },
      { value: "byName", name: "Written by name", says: "every group that has a name written by it, methyl and ethyl too, the largest first, as long as two atoms stay drawn beside it" },
      { value: "byNameAlkylsDrawn", name: "Written by name, alkyls drawn", says: "as Written by name, except that an alkyl on a carbon - methyl, ethyl, isopropyl, tert-butyl - stays drawn, and a group holding a ring, such as Ph, is written only where the structure has another ring (a protecting group such as OTs always): OMe, OAc, NHBoc, OTBS, CF3 written; toluene drawn; anisole's ring drawn, its OMe written" },
      { value: "drawnOut", name: "Drawn out", says: "no group written by name: each drawn out where its label would stand, as a structure placed from a SMILES is, a label already there too" },
      { value: "kept", name: "Kept as written", says: "every label already there kept with its words, no other written, the rest laid out round them" },
    ],
    needs: ["whole"],
  },
  {
    field: "wayRound",
    name: "Way round",
    says: "which way round the drawing lies, turned as a whole and never mirrored",
    choices: [
      { value: "standard", name: "Standard", says: "the way round Meno's rules draw it, however it lay" },
      {
        value: "asItLies",
        name: "As it lies",
        says: "the standard drawing turned by steps of 30 degrees to lie nearest to how it lay - its largest ring system, else its longest chain, moved least; for a whole structure",
        needs: ["whole", "turnable"],
      },
      {
        value: "level",
        name: "This bond level",
        says: "the standard drawing turned until the bond named lies level, by the smaller of the two turns that do it; with a part named, its structure turned as one and then the part cleaned up",
        needs: ["bond", "turnable"],
        bond: true,
      },
      {
        value: "upright",
        name: "This bond upright",
        says: "the same, the bond named upright",
        needs: ["bond", "turnable"],
        bond: true,
      },
    ],
    needs: [],
  },
  {
    field: "skeleton",
    name: "Skeleton",
    says: "a structure's rings, its longest chain and what joins them; beside a ring, a chain shorter than the largest ring is a group on it",
    choices: [
      { value: "auto", name: "Auto", says: "laid out as Meno's rules draw it, with all the rest" },
      { value: "asItLies", name: "As it lies", says: "left as it is drawn, and only the groups on it laid out round it, written by name or drawn out as asked; a shape, fewer H's or a ring drawn flat asked for as well is not done, which is said; for a whole structure" },
    ],
    needs: ["whole", "groups"],
  },
  {
    field: "hydrogens",
    name: "Hydrogens",
    says: "stereocentres that carry an H of their own",
    choices: [
      { value: "auto", name: "Auto", says: "an H drawn, to carry the wedge, at a ring atom whose every bond is in a ring, and at any other centre where it states the configuration more surely than a wedge on one of its bonds" },
      { value: "fewer", name: "Fewer", says: "an H drawn only at a ring atom whose every bond is in a ring; every other centre stated by a wedge on a bond out of its rings or on its chain, an H drawn there only where no such wedge reads surely; an H an arrow on the page points at stays drawn" },
      { value: "none", name: "None", says: "no H drawn at a stereocentre: a centre whose every bond is in a ring stated by a wedge on a ring bond; an H drawn only where no wedge can state its centre, which the structure's mark then says; an H an arrow on the page points at stays drawn" },
    ],
    needs: ["whole", "stereoH"],
  },
  {
    field: "perspective",
    name: "Perspective",
    says: "bridged ring systems",
    choices: [
      { value: "auto", name: "Auto", says: "a cage seen in space, as the solid it is, where Meno's rules draw it so; a ring system drawn in perspective by hand kept" },
      {
        value: "flat",
        name: "Flat",
        says: "every ring system of two rings or more flat with wedges, Meno's own cages and those drawn in perspective by hand alike; a structure that cannot be drawn so - bonds of its rings would cross, parts of it would lie on each other, or a stereocentre or a double bond of it would not read as it is - left as it is, and said why",
      },
    ],
    needs: ["whole", "bridged"],
  },
  {
    field: "chairs",
    name: "Chairs",
    says: "sugar rings",
    choices: [
      { value: "auto", name: "Auto", says: "each sugar ring a chair where it is known which chair, else flat with wedges; a chair or Haworth ring drawn by hand kept" },
      { value: "flat", name: "Flat", says: "every sugar ring flat with wedges, and a chair or Haworth ring drawn by hand laid flat too" },
    ],
    needs: ["whole", "sugar"],
  },
  {
    field: "shape",
    name: "Shape",
    says: "the outline of the drawing, its width to its height",
    choices: [
      { value: "asItComes", name: "As it comes", says: "the outline Meno's rules give it" },
      {
        value: "square",
        name: "Square",
        says: "folded toward as wide as high: chains bent and rings hung the other way at single bonds, as few as bring it there, and the whole turned a quarter where that serves and no other way round is asked for - no bond length, ring, double bond or configuration changed, and never drawn smaller; a structure that does not come nearer is left as drawn, which is said",
      },
      { value: "wide", name: "Wide", says: "the same, twice as wide as high" },
      { value: "tall", name: "Tall", says: "the same, twice as high as wide" },
    ],
    needs: ["whole", "foldable"],
    ratio: true,
  },
  {
    field: "reaction",
    name: "Reaction",
    says: "the structures of a reaction drawn with an arrow whose atom map is made (Atom map)",
    choices: [
      { value: "own", name: "Each on its own", says: "each structure drawn on its own, as the other options draw it" },
      {
        value: "alike",
        name: "Alike across the arrow",
        says: "every structure of the step cleaned up, then each after the arrow turned by steps of 30 degrees - or turned over, its wedges and hashes exchanged so that the compound is the same - to lie as the structure before the arrow it shares most mapped atoms with lies, each where it stands; in a scheme of several steps each step follows the structure before its arrow, so the whole scheme follows its first starting material; for a whole structure",
      },
    ],
    needs: ["whole", "reaction"],
  },
] as const satisfies readonly Row[];

type Rows = (typeof CLEAN_UP_ROWS)[number];

/** An option's field in the record. */
export type CleanUpField = Rows["field"];

/** One option of the table, as the screen lists it: its choices those that can change anything there. */
export type CleanUpRow = Omit<Row, "field"> & { readonly field: CleanUpField };

/** A choice's value in the record: a bond's, that bond (by id) and how it is to lie. */
type ValueOf<C> = C extends { readonly bond: true; readonly value: infer V } ? { readonly bond: number; readonly lies: V } : C extends { readonly value: infer V } ? V : never;

/** What one Clean-up is asked: one choice of each option. */
export type CleanUpOptions = { [R in Rows as R["field"]]: ValueOf<R["choices"][number]> | (R extends { readonly ratio: true } ? Ratio : never) };

/** A width by a height: a shape, with no size. */
export type Ratio = { readonly w: number; readonly h: number };

/** The shape a Clean-up is asked to fold toward (*Shape*): a width by a height; null for the drawing as it comes. */
export function ratioAsked(shape: CleanUpOptions["shape"]): Ratio | null {
  if (typeof shape === "object") return shape;
  return shape === "asItComes" ? null : { square: { w: 1, h: 1 }, wide: { w: 2, h: 1 }, tall: { w: 1, h: 2 } }[shape];
}

/** How a bond named is to lie, by *Way round*: its record's value. */
export type BondLies = Extract<CleanUpOptions["wayRound"], object>;

/** The record the Clean-up key takes: the first choice of every option. */
export const CLEAN_UP_DEFAULTS: CleanUpOptions = Object.freeze(Object.fromEntries(CLEAN_UP_ROWS.map((r) => [r.field, r.choices[0].value]))) as CleanUpOptions;

/**
 * The options that can change anything for structures that hold `facts`, in the table's order: the rows the screen lists, each with
 * the choices that can - its first, the key's, always - and listed only where one besides its first can.
 */
export function rowsFor(facts: CleanUpFacts): CleanUpRow[] {
  return (CLEAN_UP_ROWS as readonly CleanUpRow[]).flatMap((r) => {
    if (!r.needs.every((n) => facts[n])) return [];
    const choices = r.choices.filter((c, i) => i === 0 || (c.needs ?? []).every((n) => facts[n]));
    return choices.length > 1 ? [{ ...r, choices }] : [];
  });
}

/** How a bond is written in what a conversation gives: as list and read name it. */
const BOND_SAID = "bond:7";

/** A choice as a conversation gives it, written out: its value - a bond's, an object naming the bond. */
const givenAs = (c: CleanUpChoice) => (c.bond ? `{"bond": "${BOND_SAID}", "lies": "${c.value}"}` : JSON.stringify(c.value));

/** How any other shape is written in what a conversation gives: three wide by two high. */
const RATIO_SAID = `{"w": 3, "h": 2}`;

/** One option's argument in the form: one of its values; with choices said of a bond, an object naming it besides; with any shape taken, an object giving it. */
type OptionForm =
  | { type: "string"; enum: readonly string[]; description: string }
  | {
      description: string;
      anyOf: readonly [
        { type: "string"; enum: readonly string[] },
        {
          type: "object";
          properties: { bond: { type: "string"; description: string }; lies: { type: "string"; enum: readonly string[] } };
          required: readonly ["bond", "lies"];
          additionalProperties: false;
        },
      ];
    }
  | {
      description: string;
      anyOf: readonly [
        { type: "string"; enum: readonly string[] },
        { type: "object"; properties: { w: { type: "number"; description: string }; h: { type: "number"; description: string } }; required: readonly ["w", "h"]; additionalProperties: false },
      ];
    };

/** The form a conversation is told the options in: a JSON Schema of an object, one argument for each option, each one of its values. */
export type OptionsForm = {
  type: "object";
  description: string;
  properties: Record<string, OptionForm>;
  additionalProperties: false;
};

/** What the options are, said once, before each of them. */
const FORM_SAID = "How this one Clean-up draws the structure; nothing is kept for the next. An option left out takes its first value, as the Clean-up key draws.";

/** The options as a conversation is told them: one argument each, its values in the table's order, each value said. */
export function optionsForm(): OptionsForm {
  return {
    type: "object",
    description: FORM_SAID,
    properties: Object.fromEntries(
      (CLEAN_UP_ROWS as readonly Row[]).map((r): [string, OptionForm] => {
        const description = `${r.name}: ${r.says}. ${r.choices.map((c) => `${givenAs(c)} (${c.name}): ${c.says}`).join("; ")}.`;
        const plain = r.choices.filter((c) => !c.bond).map((c) => c.value);
        const ofBond = r.choices.filter((c) => c.bond).map((c) => c.value);
        if (r.ratio) {
          const size = (side: string) => ({ type: "number" as const, description: `The ${side}, above 0: only its ratio to the other counts` });
          return [
            r.field,
            {
              description: `${description.slice(0, -1)}; ${RATIO_SAID}: the same, toward any other width to height.`,
              anyOf: [
                { type: "string", enum: plain },
                { type: "object", properties: { w: size("width"), h: size("height") }, required: ["w", "h"], additionalProperties: false },
              ],
            },
          ];
        }
        if (!ofBond.length) return [r.field, { type: "string", enum: plain, description }];
        const bond = { type: "string" as const, description: `The bond, as list and read name it: ${BOND_SAID}` };
        return [
          r.field,
          {
            description,
            anyOf: [
              { type: "string", enum: plain },
              { type: "object", properties: { bond, lies: { type: "string", enum: ofBond } }, required: ["bond", "lies"], additionalProperties: false },
            ],
          },
        ];
      }),
    ),
    additionalProperties: false,
  };
}

/** Values as a list says them: "auto", "drawnOut". */
const quoted = (vs: readonly string[]) => vs.map((v) => JSON.stringify(v)).join(", ");

/**
 * The record `given` asks for - the screen's picks, or the options a conversation gives - or why it is not one: an option left out
 * takes its first choice; none given at all, every option its first. A choice said of a bond is given as an object, the bond by its
 * name and how it is to lie (`{"bond": "bond:7", "lies": "level"}`), and read to the bond's id. An option the table has not, or a value
 * an option has not, is refused naming it, in the same words whoever gave it.
 */
export function optionsRead(given: unknown): { ok: true; options: CleanUpOptions } | { ok: false; why: string } {
  if (given == null) return { ok: true, options: { ...CLEAN_UP_DEFAULTS } };
  if (typeof given !== "object" || Array.isArray(given)) return { ok: false, why: `Give the options as an object, as {"labels": "drawnOut"}` };
  const g = given as Record<string, unknown>;
  const fields = CLEAN_UP_ROWS.map((r) => r.field as string);
  for (const k of Object.keys(g)) {
    if (!fields.includes(k)) return { ok: false, why: `Clean-up has no option ${JSON.stringify(k.slice(0, 40))}: only ${quoted(fields)}` };
  }
  const out: Record<string, unknown> = {};
  for (const r of CLEAN_UP_ROWS as readonly Row[]) {
    const v = g[r.field];
    const plain = r.choices.filter((c) => !c.bond).map((c) => c.value);
    const ofBond = r.choices.filter((c) => c.bond);
    const not = `not ${JSON.stringify(v)?.slice(0, 40) ?? String(v)}`;
    if (v === undefined) out[r.field] = r.choices[0].value;
    else if (typeof v === "string" && plain.includes(v)) out[r.field] = v;
    else if (r.ratio) {
      const ratio = ratioRead(v);
      if (!ratio) return { ok: false, why: `${JSON.stringify(r.field)} is one of ${quoted(plain)}, or a width by a height as ${RATIO_SAID}, both above 0 and neither over ${RATIO_MOST} times the other, ${not}` };
      out[r.field] = ratio;
    } else if (!ofBond.length) return { ok: false, why: `${JSON.stringify(r.field)} is one of ${quoted(plain)}, ${not}` };
    else {
      const read = bondRead(v, ofBond.map((c) => c.value));
      if ("why" in read) return { ok: false, why: `${JSON.stringify(r.field)} is one of ${quoted(plain)}, or ${ofBond.map(givenAs).join(" or ")}${read.why ? `: ${read.why}` : `, ${not}`}` };
      out[r.field] = read;
    }
  }
  return { ok: true, options: out as CleanUpOptions };
}

/** The most a width may be of its height, or a height of its width, in a ratio given: past any drawing's, and few enough steps to try. */
const RATIO_MOST = 100;

/** A width by a height as given (`{"w": 3, "h": 2}`), both above 0 and neither over `RATIO_MOST` times the other, read; null where it is none. */
function ratioRead(v: unknown): Ratio | null {
  if (typeof v !== "object" || v === null || Array.isArray(v) || Object.keys(v).some((k) => k !== "w" && k !== "h")) return null;
  const { w, h } = v as Record<string, unknown>;
  const size = (s: unknown): s is number => typeof s === "number" && Number.isFinite(s) && s > 0;
  return size(w) && size(h) && w / h <= RATIO_MOST && h / w <= RATIO_MOST ? { w, h } : null;
}

/** A bond named and how it is to lie, as given (`{"bond": "bond:7", "lies": "level"}`), read - or what is wrong with it: nothing said where it is no such object at all. */
function bondRead(v: unknown, lies: readonly string[]): { bond: number; lies: string } | { why: string } {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return { why: "" };
  const o = v as Record<string, unknown>;
  const extra = Object.keys(o).find((k) => k !== "bond" && k !== "lies");
  if (extra !== undefined) return { why: `it takes "bond" and "lies" only, not ${JSON.stringify(extra.slice(0, 40))}` };
  if (typeof o.lies !== "string" || !lies.includes(o.lies)) return { why: `"lies" is ${quoted(lies).replace(/, (?=[^,]*$)/, " or ")}, not ${JSON.stringify(o.lies)?.slice(0, 40) ?? String(o.lies)}` };
  if (typeof o.bond !== "string") return { why: `"bond" is a bond's name, as ${BOND_SAID}, not ${JSON.stringify(o.bond)?.slice(0, 40) ?? String(o.bond)}` };
  const ref = readRef(o.bond);
  if ("problem" in ref) return { why: ref.problem };
  if (!("bond" in ref.ref)) return { why: `${JSON.stringify(o.bond.slice(0, 40))} names no bond: a bond is named as ${BOND_SAID}` };
  return { bond: ref.ref.bond, lies: o.lies };
}

/** A bond named, as a conversation gives it and the screen picks it: `{"bond": "bond:7", "lies": "level"}` (`optionsRead`). */
export function bondGiven(bond: number, lies: string): { bond: string; lies: string } {
  return { bond: refText({ bond }), lies };
}
