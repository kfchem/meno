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

/** What the structures asked about hold, as far as an option needs to know to change anything there. */
export type CleanUpFacts = {
  /** Whole structures are cleaned up, not a part of one. */
  whole: boolean;
  /** One of them holds a sugar unit (lib/chem/perception/sugars). */
  sugar: boolean;
};

/** One choice of an option: its value in the record, its name on screen, and what it draws, said to a conversation. */
type Choice = { readonly value: string; readonly name: string; readonly says: string };

/** One option: its field in the record, its name on screen, what it is, its choices (the first the key's), and what it needs. */
type Row = { readonly field: string; readonly name: string; readonly says: string; readonly choices: readonly Choice[]; readonly needs: readonly (keyof CleanUpFacts)[] };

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
    field: "chairs",
    name: "Chairs",
    says: "sugar rings",
    choices: [
      { value: "auto", name: "Auto", says: "each sugar ring a chair where it is known which chair, else flat with wedges; a chair or Haworth ring drawn by hand kept" },
      { value: "flat", name: "Flat", says: "every sugar ring flat with wedges, and a chair or Haworth ring drawn by hand laid flat too" },
    ],
    needs: ["whole", "sugar"],
  },
] as const satisfies readonly Row[];

type Rows = (typeof CLEAN_UP_ROWS)[number];

/** One option of the table, as the screen lists it. */
export type CleanUpRow = Rows;

/** An option's field in the record. */
export type CleanUpField = Rows["field"];

/** What one Clean-up is asked: one choice of each option. */
export type CleanUpOptions = { [R in Rows as R["field"]]: R["choices"][number]["value"] };

/** The record the Clean-up key takes: the first choice of every option. */
export const CLEAN_UP_DEFAULTS: CleanUpOptions = Object.freeze(Object.fromEntries(CLEAN_UP_ROWS.map((r) => [r.field, r.choices[0].value]))) as CleanUpOptions;

/** The options that can change anything for structures that hold `facts`, in the table's order: the rows the screen lists. */
export function rowsFor(facts: CleanUpFacts): CleanUpRow[] {
  return CLEAN_UP_ROWS.filter((r) => r.needs.every((n) => facts[n]));
}

/** The form a conversation is told the options in: a JSON Schema of an object, one argument for each option, each one of its values. */
export type OptionsForm = {
  type: "object";
  description: string;
  properties: Record<string, { type: "string"; enum: readonly string[]; description: string }>;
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
      CLEAN_UP_ROWS.map((r) => [
        r.field,
        {
          type: "string" as const,
          enum: r.choices.map((c) => c.value),
          description: `${r.name}: ${r.says}. ${r.choices.map((c) => `"${c.value}" (${c.name}): ${c.says}`).join("; ")}.`,
        },
      ]),
    ),
    additionalProperties: false,
  };
}

/** Values as a list says them: "auto", "drawnOut". */
const quoted = (vs: readonly string[]) => vs.map((v) => JSON.stringify(v)).join(", ");

/**
 * The record `given` asks for - the screen's picks, or the options a conversation gives - or why it is not one: an option left out
 * takes its first choice; none given at all, every option its first. An option the table has not, or a value an option has not, is
 * refused naming it, in the same words whoever gave it.
 */
export function optionsRead(given: unknown): { ok: true; options: CleanUpOptions } | { ok: false; why: string } {
  if (given == null) return { ok: true, options: { ...CLEAN_UP_DEFAULTS } };
  if (typeof given !== "object" || Array.isArray(given)) return { ok: false, why: `Give the options as an object, as {"labels": "drawnOut"}` };
  const g = given as Record<string, unknown>;
  const fields = CLEAN_UP_ROWS.map((r) => r.field as string);
  for (const k of Object.keys(g)) {
    if (!fields.includes(k)) return { ok: false, why: `Clean-up has no option ${JSON.stringify(k.slice(0, 40))}: only ${quoted(fields)}` };
  }
  const out: Record<string, string> = {};
  for (const r of CLEAN_UP_ROWS) {
    const v = g[r.field];
    const values = r.choices.map((c) => c.value as string);
    if (v === undefined) out[r.field] = values[0];
    else if (typeof v === "string" && values.includes(v)) out[r.field] = v;
    else return { ok: false, why: `${JSON.stringify(r.field)} is one of ${quoted(values)}, not ${JSON.stringify(v)?.slice(0, 40) ?? String(v)}` };
  }
  return { ok: true, options: out as CleanUpOptions };
}
