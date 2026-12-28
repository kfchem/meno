/**
 * Options in a general form (docs/PLUGINS.md, *Several plugins, one role*):
 * what a role takes besides its input - how a file is written, say - each a
 * choice, a number, a text or a switch, with a label and a default. Whoever
 * fills the role declares them, Meno or a plugin; Meno draws them
 * (OptionsForm) and remembers the chemist's last choices, by the role
 * (lib/settings/appSettings `options`).
 */

type OptionBase = {
  /** Known by it, among the role's options. */
  id: string;
  /** What the chemist reads beside it. */
  label: string;
  /** What a step's line calls it, where its label is too long to say there ("Radicals" for "A structure with radicals"); none, its label without what it says in brackets. */
  brief?: string;
  /** Left out of a step's line while it has its default, or what a choice made fills it in with (`sets`): what the step does then is said by the rest of the line. */
  quiet?: true;
  /** Shown only while another option of the role has one of these values (`shownOptions`): a part that applies to one choice only. */
  when?: { id: string; in: readonly (string | number | boolean)[] };
  /** Shown folded, under this name, with those beside it that say the same: a choice's parts, which it fills in (`sets`). */
  group?: string;
  /** Where on a card of several parts it is shown (Render's: docs/RENDER.md, *The card*); none said, with its plugin's own. */
  section?: OptionSection;
  /** What bounds it or fixes it, said under it, where the label alone does not say it - Meno's own options' alone. */
  note?: string;
  /**
   * The person's alone to set: never set by a conversation's tools - cores
   * and memory, a program's free keywords, what is kept on disk
   * (docs/CONVERSATIONS.md, *Meno's tools*).
   */
  person?: true;
  /**
   * That a step's value for it may be taken, entry by entry, from a property the entry carries (docs/WORKFLOWS.md, *Options from
   * a property*) - Meno's own options' alone, each that is its entry's own to take (a torsion's strength); a plugin's number and
   * text options each may (lib/boundOptions `bindable`).
   */
  fromProperty?: true;
};
/** The parts of Render's card, in its order: what the molecules look like, how it is rendered, the scene round them, a film's motion. */
export const OPTION_SECTIONS = ["look", "render", "scene", "motion"] as const;
export type OptionSection = (typeof OPTION_SECTIONS)[number];
/**
 * What Meno knows of what is written, which an option may start from rather
 * than from its default - the charge of the molecule written, say: given
 * afresh for what is written each time, and never remembered, since it is
 * that molecule's (`known`).
 */
export type Known = "charge" | "multiplicity" | "name";
/** One of several, each with what it is called. */
export type ChoiceOption = OptionBase & {
  type: "choice";
  /**
   * `sets`: the values of other options that picking it fills in - a preset's parts - each still the chemist's to change.
   * `description`: a short sentence saying what it is, as its declaration has it; the chosen one's is shown under the choice.
   */
  choices: readonly { value: string; label: string; description?: string; sets?: Readonly<Record<string, string | number | boolean>> }[];
  default: string;
};
/**
 * `unset`: the value that sets nothing - what is left to the program (0,
 * say): not said on a step's line. A `default` that is no number (NaN) is
 * none: the field is empty until the chemist gives one, and a step needs it
 * before it runs (its kind's `needs`) - Meno's own kinds' alone, where no
 * value has a basis to stand as a default.
 * `whole`: a whole number alone - a count, a seed - one with a fraction refused, as one out of range is.
 */
export type NumberOption = OptionBase & {
  type: "number";
  default: number;
  min?: number;
  max?: number;
  step?: number;
  whole?: true;
  unit?: string;
  from?: Known;
  unset?: number;
};
/** `unit`: the unit a number typed in it is in, where it is one (a strength's) - Meno's units table's name or label - so that one taken from a property is converted to it. */
/** `example`: what stands in its field, pale, while it is empty - how what it takes is written. */
export type TextOption = OptionBase & { type: "text"; default: string; from?: Known; unit?: string; example?: string };
export type SwitchOption = OptionBase & { type: "switch"; default: boolean };
/**
 * Lines of text, one item to a line - Meno's own kinds' alone: a plugin's
 * manifest declares none (`acceptOptions` reads no such type) - and, where
 * the kind says, what each line was read as, shown beside it (`readAs`: one
 * for each line of the text, in order, blank for a blank one).
 */
export type LinesOption = OptionBase & {
  type: "lines";
  default: string;
  rows?: number;
  readAs?: (text: string) => readonly LineRead[];
};
/**
 * Atoms of the structure that comes in, chosen on its drawing - Meno's own
 * kinds' alone, as lines are - held as their ids apart ("12 15"): the
 * drawing's, so never remembered for the next step (`rememberable`).
 */
export type AtomsOption = OptionBase & { type: "atoms"; default: string };
/** What a line of a `LinesOption` was read as, in words - or why it could not be. */
export type LineRead = { said: string; problem?: true };
export type Option = ChoiceOption | NumberOption | TextOption | SwitchOption | LinesOption | AtomsOption;

/** The options of `options` that apply, given the values chosen of them and of `context` (other options shown with them, in another form). */
export function shownOptions<O extends Option>(options: readonly O[], values: OptionValues, context: OptionValues = {}): O[] {
  const all = { ...context, ...values };
  return options.filter((o) => !o.when || o.when.in.includes(all[o.when.id] as string | number | boolean));
}

/** Options in parts, each ending at one with a note - which a form shows right under its row (Settings, Chemistry) - and the rest after. */
export function notedParts<O extends Option>(options: readonly O[]): O[][] {
  const parts: O[][] = [[]];
  for (const o of options) {
    parts[parts.length - 1].push(o);
    if (o.note) parts.push([]);
  }
  return parts.filter((p) => p.length);
}

/** What the chosen choice of a choice option is, in its declaration's own words: its description; none where it has none, or is no choice. */
export function chosenDescription(o: Option, values: OptionValues): string | undefined {
  if (o.type !== "choice") return undefined;
  const v = values[o.id] ?? o.default;
  return o.choices.find((c) => c.value === v)?.description || undefined;
}

/** How many choices are shown side by side, each to pick; more, and they are a list to pick from. */
export const MANY_CHOICES = 5;

/** A role's options' values, by their ids. */
export type OptionValues = Record<string, string | number | boolean>;

/** Of the options shown (`shownOptions`), the first number that holds no value - one the chemist gives, a window: what a card opened to ask for what it needs focuses. None where each holds one. */
export function firstUnset(shown: readonly Option[], values: OptionValues): string | undefined {
  return shown.find((o) => o.type === "number" && !Number.isFinite(Number(values[o.id] ?? o.default)))?.id;
}

/** An option's value, where `v` is one it takes; else none. */
function fitting(o: Option, v: unknown): string | number | boolean | undefined {
  switch (o.type) {
    case "choice":
      return typeof v === "string" && o.choices.some((c) => c.value === v) ? v : undefined;
    case "number":
      return typeof v === "number" && Number.isFinite(v) && (o.min == null || v >= o.min) && (o.max == null || v <= o.max) && (!o.whole || Number.isInteger(v)) ? v : undefined;
    case "text":
    case "lines":
    case "atoms":
      return typeof v === "string" ? v : undefined;
    case "switch":
      return typeof v === "boolean" ? v : undefined;
  }
}

/**
 * `options`, each one's default the value `remembered` holds for it where
 * that still fits it - and it is not one that starts from what is written
 * (`from`), nor a step's own atoms: so that whatever has no value of its own
 * for an option takes the remembered one, else the option's own default.
 */
export function defaultsFrom(options: readonly Option[], remembered: Readonly<Record<string, unknown>> | undefined): Option[] {
  return options.map((o) => {
    if (!remembered || o.type === "atoms" || ((o.type === "number" || o.type === "text") && o.from)) return o;
    const v = fitting(o, remembered[o.id]);
    return v === undefined ? o : ({ ...o, default: v } as Option);
  });
}

/**
 * The values of `options`: an option that starts from what Meno knows of
 * what is written, that (`known`); else those remembered, where each still
 * fits its option; else each one's default.
 */
export function valuesOf(
  options: readonly Option[],
  remembered: Readonly<Record<string, unknown>> = {},
  known: Partial<Record<Known, string | number>> = {},
): OptionValues {
  return Object.fromEntries(
    options.map((o) => {
      const from = o.type === "number" || o.type === "text" ? o.from : undefined;
      if (from) return [o.id, fitting(o, known[from]) ?? o.default];
      return [o.id, fitting(o, remembered[o.id]) ?? o.default];
    }),
  );
}

/** The values to remember of `values`: all but those that start from what is written (`Known`). */
export function rememberable(options: readonly Option[], values: OptionValues): OptionValues {
  const fresh = new Set(options.filter((o) => ((o.type === "number" || o.type === "text") && o.from) || o.type === "atoms").map((o) => o.id));
  return Object.fromEntries(Object.entries(givenOnly(values)).filter(([id]) => !fresh.has(id)));
}

/** `values` without a number that is none (NaN, or infinite): an option left empty - one whose default is none - holds nothing, never a number that is none. */
export function givenOnly(values: OptionValues): OptionValues {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => typeof v !== "number" || Number.isFinite(v)));
}

/** Whether an option's default is none: a number the chemist gives, no default standing for it (`NumberOption`). */
export const noDefault = (o: Option): boolean => o.type === "number" && Number.isNaN(o.default);

const OPTION_ID = /^[a-z][a-z0-9-]{0,39}$/;
const KNOWN: readonly Known[] = ["charge", "multiplicity", "name"];
const label = (v: unknown, most: number): string | null => (typeof v === "string" && v.trim() && v.length <= most ? v.trim() : null);
/** What picking a choice fills in, read as data: other options' ids, each a value of a plain kind. */
function setsOf(v: unknown): Record<string, string | number | boolean> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 20)) {
    if (OPTION_ID.test(k) && (typeof x === "string" || typeof x === "boolean" || (typeof x === "number" && Number.isFinite(x)))) out[k] = x;
  }
  return Object.keys(out).length ? out : undefined;
}
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * Options as a plugin's manifest declares them, read as data - each in the
 * general form, its default one it takes - and those that do not read as
 * one left out: a plugin's options are drawn by Meno, never run.
 */
export function acceptOptions(raw: unknown): Option[] {
  if (!Array.isArray(raw)) return [];
  const out: Option[] = [];
  for (const r of raw.slice(0, 40) as Record<string, unknown>[]) {
    const id = typeof r?.id === "string" && OPTION_ID.test(r.id) ? r.id : null;
    const name = label(r?.label, 120);
    if (!id || !name || out.some((o) => o.id === id)) continue;
    const from = KNOWN.find((k) => k === r.from);
    const whenRaw = r.when as { id?: unknown; in?: unknown } | undefined;
    const whenId = typeof whenRaw?.id === "string" && OPTION_ID.test(whenRaw.id) ? whenRaw.id : null;
    const whenIn = Array.isArray(whenRaw?.in) ? (whenRaw!.in as unknown[]).filter((v): v is string | number | boolean => ["string", "number", "boolean"].includes(typeof v)).slice(0, 40) : [];
    const when = whenId && whenIn.length ? { when: { id: whenId, in: whenIn } } : {};
    const group = label(r.group, 60) ? { group: label(r.group, 60)! } : {};
    const section = (OPTION_SECTIONS as readonly unknown[]).includes(r.section) ? { section: r.section as OptionSection } : {};
    const brief = label(r.brief, 40) ? { brief: label(r.brief, 40)! } : {};
    const person = r.person === true ? { person: true as const } : {};
    let o: Option | null = null;
    if (r.type === "choice" && Array.isArray(r.choices)) {
      const choices = (r.choices as Record<string, unknown>[])
        .slice(0, 40)
        .map((c) => ({ value: label(c?.value, 80), label: label(c?.label, 120), sets: setsOf(c?.sets) }))
        .filter((c): c is { value: string; label: string; sets: Record<string, string | number | boolean> | undefined } => c.value != null && c.label != null)
        .map(({ sets, ...c }) => (sets ? { ...c, sets } : c));
      if (choices.length) o = { id, label: name, type: "choice", choices, default: String(r.default) };
    } else if (r.type === "number" && !(r.whole === true && num(r.step) !== undefined && !Number.isInteger(num(r.step)))) {
      // (a whole number alone with a step that is no whole number - its arrows would step onto numbers it refuses: none)
      o = {
        id,
        label: name,
        type: "number",
        default: num(r.default) ?? 0,
        ...(num(r.min) !== undefined ? { min: num(r.min) } : {}),
        ...(num(r.max) !== undefined ? { max: num(r.max) } : {}),
        ...(num(r.step) !== undefined ? { step: num(r.step) } : {}),
        ...(r.whole === true ? { whole: true as const } : {}),
        ...(label(r.unit, 20) ? { unit: label(r.unit, 20)! } : {}),
        ...(from ? { from } : {}),
        ...(num(r.unset) !== undefined ? { unset: num(r.unset) } : {}),
      };
    } else if (r.type === "text") {
      o = { id, label: name, type: "text", default: typeof r.default === "string" ? r.default.slice(0, 200) : "", ...(from ? { from } : {}) };
    } else if (r.type === "switch") o = { id, label: name, type: "switch", default: r.default === true };
    // (its default, one it takes: else it is none)
    if (o && fitting(o, o.default) !== undefined) out.push({ ...o, ...when, ...group, ...section, ...brief, ...person });
  }
  return out;
}
