/**
 * Words on the page - a reaction's reagents and conditions over its arrow,
 * or anything else (docs/EDITOR-2D.md, *Text*): set as the drawing sets a
 * label, a formula's counts low and a prefix's t- in italics, the rest as
 * typed; line under line, each centred - or to the left, to the right, or
 * spread to both edges, as it is set - broken into lines as wide as it is
 * made, where it is given a width; and, put near an arrow, set over it or
 * under it, clear of it, to go where it goes.
 */
import { abbreviationOf, apartAtCounts, customAbbreviations, italicUnits, labelRuns, labelUnitNames, labelUnits, longestUnits, unitRuns } from "./abbreviations";
import { anionCharge, chargeFigures, chargeWritten, elementHasCharge } from "./chargeWritten";
import { ELEMENTS } from "./elements";
import { metal } from "./perception/elements";
import { ACS_LABEL_SET, automaticBaseline, inTypeface, labelBox, runsPlaces, runsWidth, type LabelSet, type TextItem, type TextRun } from "./layout2d";
import { drawnOutFor, headsOf, wordsHead, wordsLines, type LaidArrow } from "./arrowBranches";
import { wordsLine, type SchemeArrow } from "./reactionScheme";
import { smilesWord } from "./smilesWords";
import { nameLineStarts } from "./names/italics";
import { letterStarts } from "../text/editing";
import { labelFont } from "./labelFonts";
import { tablePlaces, tableSet, type CellSpan, type Rule, type WordsGrid } from "./tableWords";

/** How far apart a caption's lines are, baseline to baseline, in ems: single spacing. */
export const CAPTION_LINE = 1.25;

/** The line spacings words on the page are offered in, as multiples of single spacing (`CAPTION_LINE`). */
export const WORDS_SPACINGS: readonly number[] = [1, 1.15, 1.5, 2];
/** The least and the most line spacing a box may have, as a multiple of single spacing. */
export const WORDS_SPACING_RANGE: readonly [number, number] = [0.5, 4];

/**
 * A word space at `fontSize` in the label set's font: the font's own space, as wide as it sets between two words - between the words of a
 * caption, and the least between two labels on one row of text that are to read as two (a Haworth ring's labels).
 */
export function wordSpace(fontSize: number, set: LabelSet): number {
  return runsWidth([{ text: " " }], fontSize, set);
}

/** How far apart words' lines are, baseline to baseline, in ems: single spacing, or as many times it as their own spacing says. */
export function wordsLineEms(c: { lines?: number }): number {
  return c.lines != null && c.lines > 0 ? c.lines * CAPTION_LINE : CAPTION_LINE;
}

/**
 * The size words on the page are set at: their own, in points - a title's
 * 28, say (docs/EDITOR-2D.md, *Text*) - or, given none, the drawing's
 * labels' (`fontPx`, in the drawing's units, as `pointPx` is a point).
 */
export function wordsFontPx(c: { size?: number }, opts: { fontPx: number; pointPx?: number }): number {
  return c.size != null && c.size > 0 && opts.pointPx != null ? c.size * opts.pointPx : opts.fontPx;
}

/** The sizes words on the page are offered in, in points: points alone, no names by purpose (the maintainer's ruling). */
export const WORDS_SIZE_CHIPS: readonly number[] = [8, 10, 12, 14, 18, 24];
/** The least and the most a size of their own may be given as, in points. */
export const WORDS_SIZE_RANGE: readonly [number, number] = [4, 288];
/** The least and the most one is read back as: past those that are given, as a change of the drawing style's bonds changes it by their ratio (Workspace/restyle `wordsBy`). */
export const WORDS_SIZE_READ: readonly [number, number] = [WORDS_SIZE_RANGE[0] / 10, WORDS_SIZE_RANGE[1] * 10];
/** The sizes Ctrl/Cmd+Shift+> and < go up and down through, in points. */
export const WORDS_STEPS: readonly number[] = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 44, 54, 66, 80, 96];

/**
 * A word of a caption as a formula is set (lib/chem/abbreviations
 * `labelRuns`): K2CO3 with its counts low, Pd2(dba)3 likewise, t-BuOK with
 * its t in italics, a sign at its end - NH4+ - a charge. A prefix is only
 * one at the word's start, or after a bracket: the o of co-solvent is no
 * ortho. Words with no letter in them - 60, +, (1:1) - stay as typed; so
 * does a word that is no formula (`formulaUnits`), one of the few written
 * like one (`AS_TYPED_WORDS`), and an element's symbol with a number after
 * it alone (P450, H1, C18) but for an element's own molecules (H2, S8); and
 * so does a SMILES (./smilesWords).
 */
function readWord(word: string): TextRun[] {
  if (!/\p{L}/u.test(word) || AS_TYPED_WORDS.has(word) || /^pH[\d.]+$/.test(word) || isSmiles(word)) return [{ text: word }];
  // (a name of the list within brackets, before a stop or a comma, or before a hyphen - (SN2), SN2., SN2-type: as typed, what follows the hyphen as any word)
  const [, open, inner, close] = /^([([]*)(.*?)([)\].,:;!?]*)$/u.exec(word)!;
  const head = inner.split("-")[0];
  if (AS_TYPED_WORDS.has(head) && (open || close || head !== inner)) {
    const after = inner.slice(head.length + 1);
    return [{ text: open + head + (head !== inner ? "-" : "") }, ...(after ? wordRuns(after) : []), ...(close ? [{ text: close }] : [])];
  }
  // (the electron, and electrons counted: e-, 2e-)
  const electron = /^(\d*e)[−-]$/.exec(word);
  if (electron) return [{ text: electron[1] }, { text: "−", sup: true }];
  // (its charge in parentheses, or its sign as often as it counts: Fe(3+), SO4(2-), Fe+++)
  const apart = /^(.+?)(\([1-9]\d?[+−-]\)|\+{2,}|[−-]{2,})$/.exec(word);
  if (apart && takesCharge(apart[1], word.slice(apart[1].length))) return [...wordRuns(apart[1]), { text: apart[2].replace(/-/g, "−"), sup: true }];
  const signed = /[a-zA-Z0-9)\]][+−-]$/.test(word);
  let body = signed ? word.slice(0, -1) : word;
  const units = captionUnits(body);
  const formula = formulaUnits(units);
  const lone = /^(\p{Lu}\p{Ll}?)(\d+)$/u.exec(body);
  // (a sign at its end is a charge only on a formula, or an element's symbol: H+, Cl-, NH4+ - never ortho-, TS1-)
  const charged = signed && ((formula && units.some((u) => /^[\p{Lu}([]/u.test(u))) || SYMBOLS.has(body) || GENERIC.has(body));
  if (signed && !charged) return [{ text: word }];
  if (!signed && lone && (SYMBOLS.has(lone[1]) || GENERIC.has(lone[1])) && !ELEMENTS_AS_MOLECULES.has(body)) return [{ text: word }];
  // (the digits that go with the sign: ./chargeWritten `chargeFigures`)
  let charge = "";
  if (charged) {
    const sign = word.slice(-1).replace("-", "−");
    const digits = chargeFigures(body);
    body = body.slice(0, body.length - digits.length);
    charge = digits + sign;
  }
  const parts = charge && body !== word.slice(0, -1) ? captionUnits(body) : units;
  const italic = italicUnits(parts).map((it, k) => it && (k === 0 || /[([,]$/.test(parts[k - 1])));
  let runs = unitRuns(parts, italic, heldRuns);
  // (a name - AB1_CD002, TS1, Fig2 - is no formula: its digits stay as typed)
  if (!formula) runs = runs.map(({ sub: _, ...r }) => r);
  if (charge) runs.push({ text: charge, sup: true });
  return runs;
}

/** A charge with its figure written behind a space, and what ends a sentence or a bracket after it: SO4 2-, (Cu(NH3)4 2+). */
const CHARGE_APART = /^([1-9]\d?[+−-])([.):!?]*)$/;

/**
 * Whether what is written behind `word` as `charge` - 2-, (3+), +++, ` 2-` - is its charge: behind an element that has that one as an ion, M or
 * Ln, what square brackets hold, a formula Meno reads as that ion, or a metal with its ligands not stated (PdL2 2+). Anything else is
 * words: a step's 2+, C++, a dash.
 */
function takesCharge(word: string, charge: string): boolean {
  const body = word.replace(/^\((?!.*\))/, "");
  const said = chargeWritten(body + (/^\d/.test(charge) ? " " : "") + charge);
  if (said?.body !== body) return false;
  if (metal.has(body)) return said.charge > 0 && elementHasCharge(body, said.charge);
  if (SYMBOLS.has(body)) return anionCharge(body) === said.charge;
  if (body === "M" || body === "Ln" || /^\[.*\]$/.test(body)) return true;
  if (abbreviationOf(`${body} ${Math.abs(said.charge)}${said.charge > 0 ? "+" : "-"}`)?.ions) return true;
  const units = captionUnits(body);
  return units.some((u) => /^[LX]\d*$/.test(u)) && units.some((u) => metal.has(u.replace(/\d+$/, ""))) && formulaUnits(units);
}

/**
 * A caption's word split into its units, as Meno reads it (lib/chem/abbreviations `labelUnits`), a whole molecule too: Os-Bu is O and s-Bu, Pt-Bu3
 * P and t-Bu3. But tin and silicon before a hyphen stand for themselves - Sn-Bu3, Si-Pr - since butyl on sulfur is written S-n-Bu, with a hyphen
 * of its own. What stands before it is split apart from it, R=Os-Bu and cis- (whose s is no prefix), and what ends a sentence or a bracket begun
 * words before is no part of it: Os-Bu).
 */
function captionUnits(word: string): string[] {
  const apart = /^(?:(?:cis|trans)-|.*=)/i.exec(word)?.[0];
  if (apart) return [...longestUnits(apart), ...captionUnits(word.slice(apart.length))];
  const end = (word.includes("(") ? /[.:!?]+$/ : /[.:!?)]+$/).exec(word)?.[0] ?? "";
  const body = word.slice(0, word.length - end.length);
  return [...(/S[ni]-[\p{Lu}(]/u.test(body) ? longestUnits(body) : labelUnits(body, true)).flatMap(apartAtCounts), ...end];
}

// (each word read once for as long as the chemist's own groups stay as they are: the same words are set again and again, as their lines are broken
//  anew and as a table is typed in)
const wordsRead = { groups: null as ReturnType<typeof customAbbreviations> | null, by: new Map<string, readonly TextRun[]>() };
const MOST_WORDS_READ = 20000;

// (and each asked once whether it is a SMILES: ./smilesWords)
const smilesAsked = new Map<string, boolean>();
function isSmiles(word: string): boolean {
  let is = smilesAsked.get(word);
  if (is == null) {
    if (smilesAsked.size >= MOST_WORDS_READ) smilesAsked.clear();
    smilesAsked.set(word, (is = smilesWord(word)));
  }
  return is;
}

/** `readWord`, or what it read before. */
function wordRuns(word: string): readonly TextRun[] {
  if (wordsRead.groups !== customAbbreviations() || wordsRead.by.size >= MOST_WORDS_READ) {
    wordsRead.groups = customAbbreviations();
    wordsRead.by.clear();
  }
  let runs = wordsRead.by.get(word);
  if (!runs) wordsRead.by.set(word, (runs = readWord(word)));
  return runs;
}

/** What a caption's brackets hold as it is set: split as its words are, in brackets within them too. */
const heldRuns = (held: string): TextRun[] => labelRuns(held, captionUnits, heldRuns);

/**
 * Words written as a formula would be that are none: the names of
 * mechanisms, set as typed (docs/EDITOR-2D.md, *Text*).
 */
export const AS_TYPED_WORDS: ReadonlySet<string> = new Set(["SN1", "SN2", "SN2'", "SN2′", "SNi", "SRN1", "E1", "E2", "E1cB", "E1cb"]);

/** An element's own molecules: an element's symbol and a count that is a formula, where a symbol and a number alone are a name. */
const ELEMENTS_AS_MOLECULES: ReadonlySet<string> = new Set(["H2", "D2", "N2", "O2", "O3", "F2", "Cl2", "Br2", "I2", "S8", "P4", "C60", "C70", "X2"]);

/** Element symbols, deuterium's D (CDCl3, D2O), and the single capitals a formula writes for a group: R2NH, R3SiCl, ArX. */
const SYMBOLS: ReadonlySet<string> = new Set([...ELEMENTS.map((e) => e.symbol), "D", "R", "X"]);
/**
 * What a formula writes for a ligand, a metal and a lanthanide: L2Pd, ML2,
 * M(CO)6, Ln(OTf)3. Read so only where one of them is counted or holds a
 * bracket, and the word has a metal or nothing else written in capitals -
 * so that B3LYP, PM6, MP2, IL6 and HL60 stay names.
 */
const GENERIC: ReadonlySet<string> = new Set(["L", "M", "Ln"]);
/** What may stand between a formula's units: brackets, a dot of a hydrate or an adduct, a bond, a prime. */
const JOINER = /^[()[\]·•.\-−+=≡*'′″]$/;
/** The names Meno knows, as a set - made again only when they change (the user's own abbreviations). */
let knownNames: { from: readonly string[]; names: ReadonlySet<string> } | null = null;
/** Whether Meno knows `name` as a group, ligand or reagent. */
function isName(name: string): boolean {
  const from = labelUnitNames();
  if (knownNames?.from !== from) knownNames = { from, names: new Set(from) };
  return knownNames.names.has(name);
}

/**
 * Whether a word's units read as a formula, so that its counts are set low:
 * each that has a count after it, or begins with a capital, an element's
 * symbol or a group, ligand or reagent Meno knows (lib/chem/abbreviations
 * `labelUnitNames`, the user's own with them), what a bracket holds read
 * the same way, and nothing else between them but brackets, dots and
 * bonds - and a deuterated solvent's d and count after a hyphen
 * (DMSO-d6). K2CO3, Pd2(dba)3, Et3N, BF3·OEt2 are formulae; AB1_CD002 (A is
 * no symbol, and _ is in no formula), TS1, Fig2 and Run12 are names. A
 * locant written as one - C7-H - reads as a formula: the rule cannot tell.
 */
function formulaUnits(units: readonly string[]): boolean {
  const flat = (us: readonly string[]): string[] => us.flatMap((u) => (/^\(.*\)\d*$/.test(u) ? [u, ...flat(labelUnits(u.replace(/^\((.*)\)\d*$/, "$1")).flatMap(apartAtCounts))] : [u]));
  const all = flat(units);
  const cores = all.map((u) => u.replace(/\d+$/, ""));
  const generic =
    all.some((u, k) => GENERIC.has(cores[k]) && (u !== cores[k] || all[k + 1]?.startsWith("("))) &&
    (cores.some((c) => metal.has(c)) || units.every((u) => !/^\p{Lu}/u.test(u) || GENERIC.has(u.replace(/\d+$/, ""))));
  const reads = (us: readonly string[]): boolean =>
    us.every((u, k) => {
      if (/^d\d+$/.test(u) && us[k - 1] === "-") return true;
      const group = /^\((.*)\)\d*$/.exec(u);
      if (group) return reads(labelUnits(group[1]).flatMap(apartAtCounts));
      const core = u.replace(/\d+$/, "");
      if (!/\p{L}/u.test(core)) return core === "" || JOINER.test(core);
      if (core !== u || /^\p{Lu}/u.test(core)) return SYMBOLS.has(core) || isName(core) || (generic && GENERIC.has(core));
      return true;
    });
  return reads(units);
}

/**
 * How some of a caption's letters are set otherwise than the rest, as the
 * chemist marked them: bold, in italics, in a colour, raised or lowered
 * (docs/EDITOR-2D.md, *Text*), or in a typeface of their own (`font`, by
 * its name; none, the words' own). A formula's counts stay low, and its
 * prefixes in italics, whatever is marked. `of`: they are a compound's
 * number, tied to it by the chemist - the compound by one of its atoms, as
 * words that belong to a structure name it - and follow it
 * (./compoundMentions, ui/features/Workspace/utils/mentions); `shows`: of
 * that number only its letters, the d of 4a-d. `maybe`, on letters not
 * tied: the compound they read as when the compounds were numbered again and
 * they were left as they were - or "lost", their compound deleted, or "words",
 * said by the chemist to be no compound's number. Set as any other letters.
 */
export type WordsStyle = { bold?: true; italic?: true; color?: string; script?: "sup" | "sub"; font?: string; of?: number; shows?: "suffix"; maybe?: number | "lost" | "words" };
/** Letters `[from, to)` of a caption's text set as `WordsStyle` says: a caption's marks, apart and in order. */
export type WordsMark = WordsStyle & { from: number; to: number };

/** Whether letters look the same: what they are tied to aside, which is not seen. */
const sameLook = (a: WordsStyle | undefined, b: WordsStyle | undefined) =>
  !!a?.bold === !!b?.bold &&
  !!a?.italic === !!b?.italic &&
  (a?.color ?? null) === (b?.color ?? null) &&
  (a?.script ?? null) === (b?.script ?? null) &&
  (a?.font ?? null) === (b?.font ?? null);
const sameStyle = (a: WordsStyle | undefined, b: WordsStyle | undefined) => sameLook(a, b) && (a?.of ?? null) === (b?.of ?? null) && (a?.shows ?? null) === (b?.shows ?? null) && (a?.maybe ?? null) === (b?.maybe ?? null);
const looksPlain = (s: WordsStyle | undefined) => !s || (!s.bold && !s.italic && !s.color && !s.script && !s.font);
const isPlain = (s: WordsStyle | undefined) => looksPlain(s) && s?.of == null && s?.maybe == null;

/** A letter's style without the compound it was tied to, or read as: it looks as it did. */
export function untied(s: WordsStyle | undefined): WordsStyle | undefined {
  if (s?.of == null && s?.maybe == null) return s;
  const { of: _of, shows: _shows, maybe: _maybe, ...look } = s;
  return Object.keys(look).length ? look : undefined;
}

/** Each letter's style, by its place in a text `length` letters long, as `marks` mark them. */
export function stylesOf(length: number, marks: readonly WordsMark[] | undefined): (WordsStyle | undefined)[] {
  const out: (WordsStyle | undefined)[] = new Array(length).fill(undefined);
  for (const m of marks ?? []) {
    const { from, to, ...style } = m;
    for (let i = Math.max(0, from); i < Math.min(length, to); i++) out[i] = { ...(out[i] ?? {}), ...style };
  }
  return out;
}

/** The marks that set letters as `styles` says: one for each run of letters set alike, and none for those set plainly. */
export function marksOf(styles: readonly (WordsStyle | undefined)[]): WordsMark[] {
  const out: WordsMark[] = [];
  for (let i = 0; i < styles.length; i++) {
    const st = styles[i];
    if (isPlain(st)) continue;
    const last = out[out.length - 1];
    if (last && last.to === i && sameStyle(last, st)) last.to = i + 1;
    else
      out.push({
        from: i,
        to: i + 1,
        ...(st!.bold ? { bold: true } : {}),
        ...(st!.italic ? { italic: true } : {}),
        ...(st!.color ? { color: st!.color } : {}),
        ...(st!.script ? { script: st!.script } : {}),
        ...(st!.font ? { font: st!.font } : {}),
        ...(st!.of != null ? { of: st!.of, ...(st!.shows ? { shows: st!.shows } : {}) } : {}),
        ...(st!.of == null && st!.maybe != null ? { maybe: st!.maybe } : {}),
      });
  }
  return out;
}

/** A style with one of its sides turned on or off - or, `color` or `font` null, its colour or its own typeface taken off. */
export type Restyle = { bold?: boolean; italic?: boolean; script?: "sup" | "sub" | null; color?: string | null; font?: string | null };

/** `s` restyled as `r` says, none where nothing is left of it. */
export function restyled(s: WordsStyle | undefined, r: Restyle): WordsStyle | undefined {
  const out: WordsStyle = { ...(s ?? {}) };
  if (r.bold !== undefined) {
    if (r.bold) out.bold = true;
    else delete out.bold;
  }
  if (r.italic !== undefined) {
    if (r.italic) out.italic = true;
    else delete out.italic;
  }
  if (r.script !== undefined) {
    if (r.script) out.script = r.script;
    else delete out.script;
  }
  if (r.color !== undefined) {
    if (r.color) out.color = r.color;
    else delete out.color;
  }
  if (r.font !== undefined) {
    if (r.font) out.font = r.font;
    else delete out.font;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * The typeface letters set as `styles` are show in, words set in `face`:
 * each its own, or the words' - one for them all, or null where they are
 * set in more than one (or there are none).
 */
export function faceOf(styles: readonly (WordsStyle | undefined)[], face: string): string | null {
  let one: string | null = null;
  for (const s of styles) {
    const f = s?.font ?? face;
    if (one === null) one = f;
    else if (f !== one) return null;
  }
  return one;
}

/**
 * Words whose every letter is set in one typeface of its own, `font`,
 * set in it as a whole instead: that typeface the words' (`font`), and
 * the letters' marks without it. Words in more than one, or in none of
 * their letters' own, as they are. What words keep when the chemist is
 * done with them, so that a typeface chosen for all their letters is the
 * words' own, as one chosen for the whole box is.
 */
export function oneFace(text: string, styles: readonly (WordsStyle | undefined)[]): { font: string; styles: (WordsStyle | undefined)[] } | null {
  let one: string | undefined;
  let any = false;
  for (let i = 0; i < text.length; i++) {
    // (a line's end shows in no typeface)
    if (text[i] === "\n") continue;
    const f = styles[i]?.font;
    if (!f || (one !== undefined && f !== one)) return null;
    one = f;
    any = true;
  }
  if (!any || !one) return null;
  return { font: one, styles: styles.map((s) => restyled(s, { font: null })) };
}

/**
 * What a toggle of `side` does to letters set as `styles` are: on, unless
 * every one of them has it already - then off. `script` toggles a raised
 * or lowered setting.
 */
export function toggled(styles: readonly (WordsStyle | undefined)[], side: "bold" | "italic" | "sup" | "sub"): Restyle {
  if (side === "sup" || side === "sub") return { script: styles.length && styles.every((s) => s?.script === side) ? null : side };
  return { [side]: !(styles.length && styles.every((s) => s?.[side])) };
}

/**
 * A line of a caption as the drawing sets it: each word as a formula is,
 * what is between them as typed - and, given each letter's style
 * (`styles`, by its place in the line), those letters set as they were
 * marked.
 */
export function captionRuns(line: string, styles?: readonly (WordsStyle | undefined)[], cut?: Cut): TextRun[] {
  const runs: TextRun[] = [];
  const push = (r: TextRun) => {
    const last = runs[runs.length - 1];
    if (
      last &&
      !!last.sub === !!r.sub &&
      !!last.sup === !!r.sup &&
      !!last.italic === !!r.italic &&
      !!last.bold === !!r.bold &&
      (last.color ?? null) === (r.color ?? null) &&
      (last.family ?? null) === (r.family ?? null) &&
      !last.mark &&
      !r.mark
    )
      last.text += r.text;
    else runs.push({ ...r });
  };
  const formula: TextRun[] = [];
  // (with what is left of a word broken on the line before, and the part of one broken after it: each part of a word as it is set whole - its hyphen no charge, a locant no count, a formula's counts low)
  const [before, after] = [cut?.before ?? "", cut?.after ?? ""];
  const pieces = partsOf(before + line + after);
  // (a charge behind its formula and a space, raised with that space: SO4 2-)
  const charges = pieces.map((p, k) => (k % 2 === 0 && pieces[k - 1] === " " ? CHARGE_APART.exec(p) : null)).map((m, k) => (m && takesCharge(pieces[k - 2], m[1]) ? m : null));
  pieces.forEach((piece, k) => {
    if (!piece || charges[k + 1]) return;
    const charge = charges[k];
    if (charge) {
      formula.push({ text: ` ${charge[1].replace("-", "−")}`, sup: true }, ...(charge[2] ? [{ text: charge[2] }] : []));
      return;
    }
    if (k % 2 === 1) formula.push({ text: piece });
    else formula.push(...wordRuns(piece));
  });
  const set = before || after ? runsWithin(formula, before.length, before.length + line.length) : formula;
  if (!styles?.some((st) => !looksPlain(st))) {
    for (const r of set) push(r);
    return runs;
  }
  // (each run cut where the letters' styles change, each piece set as its letters were marked)
  let at = 0;
  for (const r of set) {
    let k = 0;
    while (k < r.text.length) {
      const st = styles[at + k];
      let j = k + 1;
      while (j < r.text.length && sameLook(styles[at + j], st)) j++;
      const raised = st?.script === "sup";
      const lowered = st?.script === "sub";
      push({
        ...r,
        text: r.text.slice(k, j),
        ...(raised ? { sup: true, sub: false } : lowered ? { sub: true, sup: false } : {}),
        ...(st?.italic ? { italic: true } : {}),
        ...(st?.bold ? { bold: true } : {}),
        ...(st?.color ? { color: st.color } : {}),
        ...(st?.font ? { family: st.font } : {}),
      });
      k = j;
    }
    at += r.text.length;
  }
  return runs;
}

/** The parts of a line's words, each read by itself, and - every other one, from the second on - what parts them: a slash too, but in a SMILES, whose bond's side it says. */
function partsOf(text: string): string[] {
  return text.split(/([\s,;]+)/).flatMap((word, k) => (k % 2 === 0 && word.includes("/") && !isSmiles(word) ? word.split(/(\/+)/) : [word]));
}

/** The letters `[from, to)` of runs, as they are set among them. */
function runsWithin(runs: readonly TextRun[], from: number, to: number): TextRun[] {
  let at = 0;
  return runs.flatMap((r) => {
    const [a, b] = [Math.max(from - at, 0), Math.min(to - at, r.text.length)];
    at += r.text.length;
    return a < b ? [{ ...r, text: r.text.slice(a, b) }] : [];
  });
}

/** A number - or a range - and a unit after one: kept together on a line, as 60 °C, 12 h, 2 equiv, 10 mol%, 0–25 °C are. */
const NUMBER = /^[−-]?\d+([.,]\d+)?([–-][−-]?\d+([.,]\d+)?)?$/;
const UNIT = /^(°\S*|[\p{L}%µ][\p{L}%µ]{0,4}[.,;)]?)$/u;

/** How a caption's lines lie in its width: to its left edge, about its middle, to its right edge, or spread to both - each line a typed line ends, to the left. */
export type CaptionAlign = "left" | "center" | "right" | "justify";

/**
 * A list's item: a typed line that begins - after a tab for each level it
 * is in - with a bullet or a number and a space (docs/EDITOR-2D.md,
 * *Text*). Its lines after the first hang under its words.
 */
const ITEM = /^(\t*)([•◦▪–]|\d{1,3}[.)])( +)/u;
/** How far in a level of a list is, in ems of the words. */
export const LIST_INDENT = 1.5;

/** A typed line's list item, if it is one: how many levels in, and how long its bullet or number is with the space after it. */
export function listItem(line: string): { level: number; mark: string; head: number } | null {
  const m = ITEM.exec(line);
  return m ? { level: m[1].length, mark: m[2], head: m[1].length + m[2].length + m[3].length } : null;
}

/**
 * A line of a caption as it is laid: its letters as they are set - its
 * words as many spaces apart as were typed - each letter's place in the caption's text
 * (`src`), whether a typed line ends with it, and how far in from the
 * width's edge it begins (`indent`: a list's level, and under an item's
 * first line, its bullet; the spaces it was typed with before its first
 * letter, `blanksBefore`).
 */
type Laid = { text: string; src: number[]; ends: boolean; indent: number; cut?: Cut; hang?: number };

/**
 * Where a line's words were broken (the maintainer, 2026-10-13): what of
 * its first word's part (`partsOf`) is on the lines before, and what of its
 * last's on those after - each set as it is in the word whole
 * (captionRuns).
 */
export type Cut = { before?: string; after?: string };

/** Of a line's letters `[from, to)`, the ends of a broken word they hold: none, if they hold neither end of the line's words. */
function cutOf(l: { text: string; cut?: Cut }, from: number, to: number): Cut | undefined {
  if (!l.cut) return undefined;
  const lead = l.text.search(/\S/);
  const end = l.text.trimEnd().length;
  return { ...(lead >= 0 && from <= lead && to > lead ? { before: l.cut.before } : {}), ...(to >= end && from < end ? { after: l.cut.after } : {}) };
}

/** A typed line's words as they are kept on a line - a number with the unit after it as one - each with where it begins in the caption's text. */
function unbreakable(para: string, at: number): { text: string; src: number[] }[] {
  const out: { text: string; src: number[] }[] = [];
  for (const m of para.matchAll(/\S+/g)) {
    const word = m[0];
    const from = at + m.index!;
    const src: number[] = [];
    // (each code unit's place: a letter of two code units, both)
    for (let k = 0; k < word.length; k++) src.push(from + k);
    const last = out[out.length - 1];
    const [before] = last ? last.text.split(/\s+/).slice(-1) : [""];
    // (and a formula with its charge behind a space: SO4 2-)
    if (last && ((NUMBER.test(before) && UNIT.test(word)) || (last.src[last.src.length - 1] === from - 2 && takesCharge(before, CHARGE_APART.exec(word)?.[1] ?? "")))) {
      // (the spaces between them, as many as were typed)
      const gap = spacesBetween(para, at, last.src[last.src.length - 1] + 1, from);
      last.text = `${last.text}${gap.text}${word}`;
      last.src = [...last.src, ...gap.src, ...src];
    } else out.push({ text: word, src });
  }
  return out;
}

/** The spaces typed between two words of a typed line (`para`, from `at` in the caption's text): from `from` up to `to`, each with its place. */
function spacesBetween(para: string, at: number, from: number, to: number): { text: string; src: number[] } {
  const src: number[] = [];
  for (let k = from; k < to; k++) src.push(k);
  // (a tab among them as a space: set as one)
  return { text: para.slice(from - at, to - at).replace(/[^\S ]/g, " "), src };
}

/**
 * How wide the spaces a typed line begins with are, before its first letter: as many word spaces as were typed, where the lines lie to the
 * left - each begins as far in as it was typed. None where they are centred or lie to the right: there the letters are what is laid, the
 * spaces hung before them. None of a list's item, whose tabs are its level.
 */
function blanksBefore(typed: string, fontSize: number, set: LabelSet, align: CaptionAlign | undefined): number {
  if ((align !== "left" && align !== "justify") || listItem(typed)) return 0;
  const n = typed.search(/\S/);
  return n > 0 ? n * wordSpace(fontSize, set) : 0;
}

/** Where a word too wide for its line may be broken, as a chemical name is: after a hyphen, a comma or a closing bracket, or before an opening one. */
const BREAKS_AFTER = /[-\u2010,)\]}]/u;
const BREAKS_BEFORE = /[([{]/u;

/** How willingly a word is broken at a place: the less, the sooner (0, as a name is) - at a formula's groups by how deep in its brackets they stand, from 1 -, or, where none of those fits: */
const AT_BRACKET = 96;
const BEFORE_ATOM = 97;
const IN_GROUP = 98;
const AT_EDGE = 99;
const NEVER = Infinity;

/** Whether two units of a formula side by side are groups of their own, `after` what follows them: K2 and CO3 but not CO and O3, Pd and (OAc)2, BF3 and OEt2. */
function groupsApart(prev: string, u: string, after: string | undefined): boolean {
  const [had, core] = [prev.replace(/\d+$/, ""), u.replace(/\d+$/, "")];
  if (/^[([]$/.test(prev) || !had) return false;
  if (/^[([]/.test(u)) return true;
  if (!core || JOINER.test(core)) return !core && JOINER.test(prev);
  if (JOINER.test(had) || had.endsWith(")")) return true;
  // (what is counted on an atom goes with it, and an oxygen with the group after it; an alkali metal's hydrogen with the anion it is of: NaHCO3)
  const alkali = /^(Li|Na|K|Rb|Cs)$/;
  if (core === "H" || core === "D") return alkali.test(had) && after != null;
  if (prev === "H" || (prev === "O" && !SYMBOLS.has(core)) || (had === "C" && core === "N")) return false;
  if (!/^(O|F|Cl|Br|I)$/.test(core) || !SYMBOLS.has(had)) return true;
  return u === core && (metal.has(had) || (prev !== had && had === "H")) && (core !== "O" || after != null);
}

/** Whether a word's part is a formula through and through: of two units or more, each an element, a group Meno knows or one counted - not a name with a formula's letters in it. */
function allFormula(units: readonly string[]): boolean {
  const said = units.filter((u) => /\p{L}/u.test(u));
  return said.length > 0 && units.length > 1 && said.some((u) => /^[\p{Lu}(]/u.test(u)) && said.every((u) => /^[\p{Lu}(]|\d$/u.test(u) || isName(u)) && formulaUnits(units);
}
/** Whether a word is a formula of two units or more, as words are set: NaH, PPh3, K2CO3 - not THF, and no SMILES. */
export function isFormula(word: string, units: readonly string[] = captionUnits(word)): boolean {
  return units.join("") === word && allFormula(units) && !isSmiles(word);
}

/**
 * How willingly a word is broken before each of its letters (the ranks above): first where a name is, or between two of its parts one of
 * which is a formula; a formula's own part only where nothing else fits, between its groups or at a bracket, the outermost first - before
 * an atom of a group where that alone does not fit either. Never before a count or a charge, a closing bracket's or a formula's symbol's
 * second letter, nor after its opening bracket - nor, in any word, before a comma, a colon, a stop or a closing bracket.
 */
function breakRanks(text: string): number[] {
  const ranks = Array.from({ length: text.length }, (_, k): number => (k > 0 && (text[k] === " " || BREAKS_AFTER.test(text[k - 1]) || BREAKS_BEFORE.test(text[k])) ? 0 : AT_EDGE));
  const pieces = partsOf(text);
  let start = 0;
  let wasFormula = false;
  pieces.forEach((piece, i) => {
    const from = start;
    start += piece.length;
    if (i % 2 === 1 || !piece) return;
    const units = captionUnits(piece);
    const formula = isFormula(piece, units);
    if (from > 0 && (formula || wasFormula)) ranks[from] = 0;
    wasFormula = formula;
    if (formula) {
      for (let k = from + 1; k < start; k++) ranks[k] = /[([]/.test(text[k - 1]) || /[)\]]/.test(text[k]) ? NEVER : /[([]/.test(text[k]) ? AT_BRACKET : /\p{Lu}/u.test(text[k]) ? BEFORE_ATOM : IN_GROUP;
      const group = (us: readonly string[], at: number, deep: number): void => {
        us.forEach((u, k) => {
          if (k > 0 && groupsApart(us[k - 1], u, us[k + 1])) ranks[at] = deep;
          else if (k > 0 && /^\d*$/.test(us[k - 1])) ranks[at] = NEVER;
          const held = /^\((.*)\)\d*$/.exec(u);
          if (held) {
            const inner = captionUnits(held[1]);
            if (inner.join("") === held[1]) group(inner, at + 1, deep + 1);
          } else if (SYMBOLS.has(u.replace(/\d+$/, "")) || /^\d+$/.test(u)) ranks.fill(NEVER, at + 1, at + u.length);
          at += u.length;
        });
      };
      group(units, from, 1);
    }
    let at = from;
    for (const r of wordRuns(piece)) {
      if (r.sub || r.sup) ranks.fill(NEVER, at, at + r.text.length);
      at += r.text.length;
    }
  });
  // (no line begins with a comma, a stop, a colon or a closing bracket: each stays with the letter before it - "(5 mol%)," - save one of a
  // row of the same, as dots typed for a rule)
  for (let k = 1; k < text.length; k++) if (/[,;:.)\]}]/.test(text[k]) && !/\s/.test(text[k - 1]) && text[k] !== text[k - 1]) ranks[k] = NEVER;
  return ranks;
}

/**
 * Where to break a word - or a number and its unit, or a bullet and its
 * first word - too wide for the `room` its line has (the maintainer,
 * 2026-10-13), what is left of it from `from` on: as late as its letters
 * fit, of the places after `keep` letters where it is broken most willingly
 * (`ranks`: at the space between a number and its unit, after a hyphen, a
 * comma or a closing bracket, or before an opening one; a formula at its
 * groups) - else at the room's edge; never before its first letter. `ends`
 * are the ends of the word's letters, as the reader sees them - an emoji
 * with its modifiers, a letter with its accents, one. The place in its
 * text, and whether the break is at a space, which goes.
 */
function breakIn(text: string, from: number, ends: readonly number[], room: number, wide: (to: number) => number, keep: number, ranks: readonly number[]): { at: number; space: boolean } {
  // (the first letter's end past `from`)
  let lo = 0;
  let hi = ends.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ends[mid] > from) hi = mid;
    else lo = mid + 1;
  }
  const first = lo;
  hi = ends.length - 1;
  // (as many letters as fit - one at least)
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (wide(ends[mid]) <= room) lo = mid;
    else hi = mid - 1;
  }
  let best = AT_EDGE;
  let there = -1;
  for (let k = lo; k >= first && best > 0; k--) {
    const at = ends[k];
    if (at > from + keep && at < text.length && ranks[at] < best) [best, there] = [ranks[at], at];
  }
  if (there >= 0) return { at: there, space: text[there] === " " };
  // (what is never parted: the letter before goes on with it, or - where none does - as far as it goes, wider than the room)
  for (let k = lo; ranks[ends[lo]] === NEVER && k >= first; k--) if (ends[k] > from + keep && ranks[ends[k]] === AT_EDGE) lo = k;
  while (ranks[ends[lo]] === NEVER) lo++;
  const fits = ends[lo];
  // (at the edge - where that falls at a space, or just after one, the space going with the break: no line of a space alone, nor one ending in it)
  if (text[fits] === " ") return { at: fits, space: true };
  if (fits > from + 1 && text[fits - 1] === " ") return { at: fits - 1, space: true };
  return { at: fits, space: false };
}

/**
 * How wide letters `[from, to)` of a word come to on a line, each as it is
 * set in the word whole: for a word broken again and again, its letters
 * measured once. Added up otherwise than one measure is, it may differ from
 * that in the last bits.
 */
function lettersWide(w: { text: string; src: readonly number[] }, styles: readonly (WordsStyle | undefined)[], fontSize: number, set: LabelSet): (from: number, to: number) => number {
  const at = [0];
  let start = 0;
  for (const p of partsOf(w.text)) {
    const places = runsPlaces(captionRuns(p, w.src.slice(start, start + p.length).map((k) => styles[k])), fontSize, set);
    const before = at[at.length - 1];
    for (let j = 1; j <= p.length; j++) at.push(before + places[Math.min(j, places.length - 1)]);
    start += p.length;
  }
  return (from, to) => at[to] - at[from];
}

/** Where a name's word may be broken, and nowhere else: one with no such place in the width runs over it (./names/italics `nameLineStarts`). */
function nameRanks(text: string): number[] {
  const starts = new Set(nameLineStarts(text));
  return Array.from({ length: text.length }, (_, k) => (starts.has(k) ? 0 : NEVER));
}

/** A caption's lines as they are laid: as typed - or, given a `width`, each typed line broken into lines no wider than it, or given `breaks`, where lines begin besides the typed ones - and each letter's style, by its place in the text. */
function linesOf(text: string, fontSize: number, set: LabelSet, width: number | undefined, styles: readonly (WordsStyle | undefined)[], breaks?: Breaks, align?: CaptionAlign): Laid[] {
  if (breaks !== "name" && breaks?.length && !(width != null && width > 0)) return linesBroken(text, fontSize, set, breaks, align);
  const out: Laid[] = [];
  const runsOf = (t: string, src: readonly number[]) => captionRuns(t, src.map((i) => styles[i]));
  let at = 0;
  for (const typed of text.split("\n")) {
    const item = listItem(typed);
    const level = item ? item.level * LIST_INDENT * fontSize : 0;
    const words = unbreakable(typed, at);
    // (an item's bullet and the space after it: its first word, and the room its lines after the first hang in)
    let hang = 0;
    if (item && words.length) {
      const head = words[0];
      hang = runsWidth(runsOf(`${head.text} `, [...head.src, head.src[head.src.length - 1] + 1]), fontSize, set);
    }
    const blanks = blanksBefore(typed, fontSize, set, align);
    const wraps = width != null && width > 0;
    let line: { text: string; src: number[] } | null = null;
    let first = true;
    // (the line begins with what is left of a word broken on the line before: what of its part is there)
    let tail: string | null = null;
    // (a list's level and hang no more than half the width: its lines in it, however deep the list)
    const inset = (isFirst: boolean) => {
      const i = level + (isFirst ? blanks : hang);
      return wraps ? Math.min(i, width! / 2) : i;
    };
    const flush = (ends: boolean, after?: string) => {
      out.push({ text: line?.text ?? "", src: line?.src ?? [], ends, indent: inset(first), ...(tail || after ? { cut: { before: tail ?? "", after } } : {}), ...(item && first ? { hang } : {}) });
      first = false;
      tail = null;
      line = null;
    };
    const room = () => width! - inset(first);
    const wide = (l: { text: string; src: readonly number[] }, to = l.text.length, cut?: Cut) => runsWidth(captionRuns(l.text.slice(0, to), l.src.slice(0, to).map((i) => styles[i]), cut), fontSize, set);
    // (how wide the line is, measured whole as it was begun, and kept on as words go on it)
    let lineW = 0;
    // (a line begun with a word - or a bullet and its word, kept together for `keep` letters - too wide for its room: broken, a line for each piece but the last, which the line goes on from)
    const begin = (w: { text: string; src: number[] }, keep = 0) => {
      // (what is left of it, from here on)
      let from = 0;
      // (a word too wide: its letters measured, their ends found, and where it is broken, once for all its breaks - what is left of it measured whole only where that comes to the room's edge, so that each break falls where that would put it)
      let lettersIn: ReturnType<typeof lettersWide> | undefined;
      let ends: number[] = [];
      let ranks: number[] = [];
      /** What of its part (`partsOf`) there is before a place in it, and after. */
      let parts: string[] | undefined;
      const partAt = (at: number): [number, number] => {
        let end = 0;
        for (const p of at > 0 && at < w.text.length ? (parts ??= partsOf(w.text)) : []) {
          const start = end;
          end += p.length;
          if (at <= end) return at < end ? [start, end] : [at, at];
        }
        return [at, at];
      };
      const before = (at: number) => w.text.slice(partAt(at)[0], at);
      const after = (at: number) => w.text.slice(at, partAt(at)[1]);
      const wideOf = (to: number) => {
        const x = lettersIn ? lettersIn(from, to) : NaN;
        if (Number.isFinite(x) && Math.abs(x - room()) > 1e-9 * Math.max(1, Math.abs(room()))) return x;
        return wide({ text: w.text.slice(from), src: w.src.slice(from) }, to - from, { before: before(from), after: after(to) });
      };
      while (wraps && (lineW = wideOf(w.text.length)) > room()) {
        if (!lettersIn) {
          lettersIn = lettersWide(w, styles, fontSize, set);
          ends = [...letterStarts(w.text).slice(1), w.text.length];
          ranks = breaks === "name" ? nameRanks(w.text) : breakRanks(w.text);
        }
        const cut = breakIn(w.text, from, ends, room(), wideOf, keep, ranks);
        // (a letter alone too wide, or what is never parted: a line of its own, as it is)
        if (cut.at >= w.text.length) break;
        line = { text: w.text.slice(from, cut.at), src: w.src.slice(from, cut.at) };
        flush(false, after(cut.at));
        from = cut.at + (cut.space ? 1 : 0);
        tail = before(from);
        keep = 0;
      }
      line = { text: w.text.slice(from), src: w.src.slice(from) };
    };
    for (const w of words) {
      if (!line) {
        begin(w);
        continue;
      }
      const was: { text: string; src: number[] } = line;
      // (the spaces between them as they were typed: a run of them as wide as it is, not one)
      const gap = spacesBetween(typed, at, was.src[was.src.length - 1] + 1, w.src[0]);
      const next = () => ({ text: `${was.text}${gap.text}${w.text}`, src: [...was.src, ...gap.src, ...w.src] });
      // (an item's bullet stays with its first word)
      const bulletAlone = item && first && was.src.length && was.src[was.src.length - 1] < at + item.head;
      if (bulletAlone) {
        begin(next(), was.text.length + 1);
        continue;
      }
      // (the line with the word on it: the line's width and the space and word's; measured whole only where that comes to the room's edge, so that it is the same to the last bit, and as long a line costs no more)
      let withW = 0;
      if (wraps) {
        withW = lineW + wide({ text: `${gap.text}${w.text}`, src: [...gap.src, ...w.src] });
        if (Math.abs(withW - room()) <= 1e-9 * Math.max(1, Math.abs(room()))) withW = wide(next(), undefined, { before: tail ?? "" });
      }
      if (!wraps || withW <= room()) {
        was.text += `${gap.text}${w.text}`;
        was.src.push(...gap.src, ...w.src);
        lineW = withW;
      } else {
        flush(false);
        begin(w);
      }
    }
    flush(true);
    at += typed.length + 1;
  }
  return out;
}

/** A caption's typed lines, each broken where a line begins (`breaks`): what is on each, without the spaces at its ends, and how far in it begins. */
function linesBroken(text: string, fontSize: number, set: LabelSet, breaks: readonly number[], align?: CaptionAlign): Laid[] {
  const out: Laid[] = [];
  let at = 0;
  for (const typed of text.split("\n")) {
    const indent = (listItem(typed)?.level ?? 0) * LIST_INDENT * fontSize;
    const blanks = blanksBefore(typed, fontSize, set, align);
    const starts = [0, ...breaks.map((b) => b - at).filter((b) => b > 0 && b < typed.length)];
    starts.forEach((from, k) => {
      const part = typed.slice(from, starts[k + 1]);
      const first = at + from + (part.length - part.trimStart().length);
      const said = part.trim();
      out.push({ ...spacesSet(said, first), ends: k === starts.length - 1, indent: indent + (k ? 0 : blanks) });
    });
    at += typed.length + 1;
  }
  return out;
}

/** Letters as they are set - a tab as a space - each with its place, the first at `first`. */
const spacesSet = (said: string, first: number) => ({ text: said.replace(/[^\S ]/g, " "), src: Array.from({ length: said.length }, (_, k) => first + k) });

/**
 * A caption's lines: as typed - or, given a `width`, each typed line broken
 * at its spaces into lines no wider than it, as many words on each as fit,
 * a number never parted from the unit after it but where the two are wider
 * than it; a word wider than it broken at its edge - after a hyphen, a
 * comma or a closing bracket, or before an opening one, where one fits; a
 * formula between its groups (breakIn). `align`: how they lie, where that is known.
 */
export function captionLines(text: string, fontSize: number, set: LabelSet = ACS_LABEL_SET, width?: number, breaks?: Breaks, align?: CaptionAlign): string[] {
  return linesOf(text, fontSize, set, width, [], breaks, align).map((l) => l.text);
}

/** A caption set: its lines - or words - each a text the drawing draws as it draws a label, and how far its ink reaches either way of its middle; and a table's lines (./tableWords). */
export type CaptionSet = { items: TextItem[]; halfW: number; halfH: number; rules?: Rule[] };

/** A caption set word by word: each word where it lies in its line, as `captionSet` sets the line, and where it starts and how far it runs. */
export type CaptionWords = CaptionSet & { words: { x: number; y: number; w: number }[] };

/**
 * A caption's text set about (x, y), its middle: line under line
 * `lineEms` apart - `CAPTION_LINE`, unless its own spacing says - at
 * `fontSize` - a label's size, or its own - in the typeface `set` measures
 * in, broken into lines as wide as `width` where it is given one; each line
 * lying in that width - or the widest line's - as `align` says, a list's
 * lines in from its edge; its letters set as `marks` mark them. Blank lines
 * keep their room. Without a width, lines begin where `breaks` say, too.
 */
export function captionSet(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
  width?: number,
  align: CaptionAlign = "center",
  marks?: readonly WordsMark[],
  lineEms = CAPTION_LINE,
  breaks?: Breaks,
  apart?: Apart,
): CaptionSet {
  const { items, halfW, halfH } = setWords(text, x, y, fontSize, set, width, align, false, marks, lineEms, breaks, apart);
  return { items, halfW, halfH };
}

/**
 * A caption set as `captionSet` sets it, but each word a text of its own,
 * where it falls in its line: for words that move on their own as they come
 * (components/WordsFlight). Each word's start, its line's middle and how far
 * it runs are said with it.
 */
export function captionWords(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
  width?: number,
  align: CaptionAlign = "center",
  marks?: readonly WordsMark[],
  lineEms = CAPTION_LINE,
  breaks?: Breaks,
  apart?: Apart,
): CaptionWords {
  return setWords(text, x, y, fontSize, set, width, align, true, marks, lineEms, breaks, apart);
}

/** Each laid line's letters across: where each place in it lies - before each letter, and at its end - and where it begins, as `align` lays it in `box` about `x`. */
function across(laid: readonly Laid[], x: number, box: number, fontSize: number, set: LabelSet, align: CaptionAlign, styles: readonly (WordsStyle | undefined)[]): number[][] {
  const runsOf = (l: Laid, from: number, to: number) => captionRuns(l.text.slice(from, to), l.src.slice(from, to).map((i) => styles[i]), cutOf(l, from, to));
  const wide = (l: Laid, from = 0, to = l.text.length) => runsWidth(runsOf(l, from, to), fontSize, set);
  return laid.map((l) => {
    const words = [...l.text.matchAll(/\S+/g)];
    const w = wide(l);
    // (a list's lines, and one typed with spaces before it, in from the width's edge - where they lie to the left)
    const inset = align === "left" || align === "justify" ? l.indent : 0;
    const lineStart = align === "left" || align === "justify" ? x - box / 2 + inset : align === "right" ? x + box / 2 - w : x - w / 2;
    let starts: number[];
    // (the line's places as it is set whole - each space between its words its own: none where its words are spread)
    let along: number[] | null = null;
    if (align === "justify" && !l.ends && words.length > 1) {
      const widths = words.map((m) => wide(l, m.index!, m.index! + m[0].length));
      // (a list item's bullet where its line begins, the words after it spread from where its lines hang)
      const lead = l.hang != null && words.length > 2 ? 1 : 0;
      const hung = lead ? l.hang! : 0;
      const gap = (box - inset - hung - widths.slice(lead).reduce((a, b) => a + b, 0)) / (words.length - lead - 1);
      let at = lineStart + hung;
      starts = [
        ...(lead ? [lineStart] : []),
        ...widths.slice(lead).map((ww) => {
          const st = at;
          at += ww + gap;
          return st;
        }),
      ];
    } else {
      // (each word where the line set whole has it: the line's places found once, not the line up to each word measured anew)
      along = runsPlaces(runsOf(l, 0, l.text.length), fontSize, set);
      starts = words.map((m) => lineStart + (m.index ? along![m.index] : 0));
    }
    const xs: (number | undefined)[] = new Array(l.text.length + 1);
    words.forEach((m, k) => {
      const places = runsPlaces(runsOf(l, m.index!, m.index! + m[0].length), fontSize, set);
      for (let j = 0; j <= m[0].length; j++) xs[m.index! + j] = starts[k] + (places[j] ?? places[places.length - 1]);
    });
    // (what lies between them: where the line set whole has it - spread, on from the word before; an empty line, where it begins)
    for (let c = 0; c < xs.length; c++) xs[c] ??= along && along[c] != null ? lineStart + along[c] : c === 0 ? lineStart : xs[c - 1];
    return xs as number[];
  });
}

/** How wide the caption's lines lie: as wide as it was made, or as its widest line reaches. */
function boxOf(laid: readonly Laid[], fontSize: number, set: LabelSet, width: number | undefined, styles: readonly (WordsStyle | undefined)[]): number {
  if (width != null && width > 0) return width;
  // (the widest - as many lines as there are, not spread into a call)
  return laid.reduce((most, l) => Math.max(most, l.indent + runsWidth(captionRuns(l.text, l.src.map((i) => styles[i]), l.cut), fontSize, set)), 0);
}

/**
 * A caption's lines in two parts, as words over an arrow go on under it (ui/features/Workspace/utils/arrowWords): the first `over`
 * lines, and the rest, `x` further across and `y` further down than they would follow - the caption's middle still halfway between its
 * first line's and its last's.
 */
export type Apart = { over: number; x: number; y: number };

/** Where the lines of a caption lie, `step` apart, about `y`: how far up from it the first of `n` is, and each line. */
function linesAt(y: number, n: number, step: number, apart?: Apart): { top: number; at: (i: number) => number } {
  const top = ((n - 1) / 2) * step + (apart?.y ?? 0) / 2;
  return { top, at: (i) => y + top - i * step - (apart && i >= apart.over ? apart.y : 0) };
}

/** The lines' letters across (`across`), each part's (`Apart`) about its own middle. */
const acrossApart = (xs: number[][], apart?: Apart): number[][] => (apart?.x ? xs.map((l, i) => l.map((x) => x + (i < apart.over ? -apart.x : apart.x) / 2)) : xs);

function setWords(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  set: LabelSet,
  width: number | undefined,
  align: CaptionAlign,
  byWord: boolean,
  marks?: readonly WordsMark[],
  lineEms = CAPTION_LINE,
  breaks?: Breaks,
  apart?: Apart,
): CaptionWords {
  const styles = stylesOf(text.length, marks);
  const lines = linesOf(text, fontSize, set, width, styles, breaks, align);
  const { top, at: lineAt } = linesAt(y, lines.length, fontSize * lineEms, apart);
  const box = boxOf(lines, fontSize, set, width, styles);
  const xs = acrossApart(across(lines, x, box, fontSize, set, align, styles), apart);
  // (how far it reaches: half a line's height at the least, half its width, and its ink - a subscript's drop, a capital's height)
  let halfW = (box + Math.abs(apart?.x ?? 0)) / 2;
  let halfH = fontSize / 2 + top;
  const items: TextItem[] = [];
  const words: { x: number; y: number; w: number }[] = [];
  // (from Hangul on: the East Asian letters, emoji and signs a typeface may not have)
  const rare = /[\u1100-\uFFFF]/.test(text);
  const put = (l: Laid, from: number, to: number, start: number, lineY: number) => {
    const t = l.text.slice(from, to);
    const runs = captionRuns(t, l.src.slice(from, to).map((i) => styles[i]), cutOf(l, from, to));
    if (!runs.length) return;
    words.push({ x: start, y: lineY, w: runsWidth(runs, fontSize, set) });
    // (placeLabel centres the first letter on x: the start, and half of it)
    const first = runsWidth([{ ...runs[0], text: [...runs[0].text][0] ?? " " }], fontSize, set);
    const item: TextItem = { x: start + first / 2, y: lineY, text: t, fontPx: fontSize, runs, anchorRun: 0, ...(rare && t.length < text.length ? { among: { text, at: l.src[from] } } : {}) };
    const ink = labelBox(item, fontSize, set);
    halfW = Math.max(halfW, x - (item.x - ink.left), item.x + ink.right - x);
    halfH = Math.max(halfH, item.y + ink.top - y, y - (item.y - ink.bottom));
    items.push(item);
  };
  lines.forEach((line, i) => {
    const lineY = lineAt(i);
    const ms = [...line.text.matchAll(/\S+/g)];
    // spread to both edges, or word by word: each word where it falls
    if ((align === "justify" && !line.ends && ms.length > 1) || byWord) {
      for (const m of ms) put(line, m.index!, m.index! + m[0].length, xs[i][m.index!], lineY);
      return;
    }
    if (ms.length) put(line, 0, line.text.length, xs[i][0], lineY);
  });
  return { items, halfW, halfH, words };
}

/**
 * Words on the page as a caption keeps them: their text, where their middle is, how wide and how they lie, their own size, typeface and
 * line spacing, and their letters' marks. `breaks`: where lines begin besides the typed ones, as words over an arrow are laid in the
 * room they have (ui/features/Workspace/utils/arrowWords), and `apart`, those that go on under it - worked out as they are drawn, in no
 * caption kept. `grid`: they are a table (./tableWords).
 */
/** Where lines begin besides the typed ones; or that the words are a structure's name, whose lines end, in a width, only where a name's may. */
export type Breaks = readonly number[] | "name";
/** How the lines of `c` are broken: as it says, or as a name's. */
export const breaksOf = (c: Pick<Words, "breaks" | "name">): Breaks | undefined => c.breaks ?? (c.name ? "name" : undefined);
export type Words = { text: string; x: number; y: number; width?: number; align?: CaptionAlign | "center"; size?: number; font?: string; lines?: number; marks?: readonly WordsMark[]; breaks?: readonly number[]; apart?: Apart; grid?: WordsGrid; /** A structure's name, by the key of that (ui/features/Workspace/utils/nameFollows). */ name?: { of: string } };

/** The way words are set: the drawing's labels' (`set`), in their own typeface where they have one. */
export function wordsLabelSet(c: { font?: string }, set: LabelSet): LabelSet {
  return c.font ? inTypeface(set, c.font) : set;
}

/**
 * Words on the page set as they are kept - at their own size or the
 * labels' (`wordsFontPx`), in their own typeface or the labels', their
 * lines as far apart as their spacing says, their letters as marked -
 * about their middle, or `at`; each text told its size and, where it is
 * its own, its typeface, so that pictures set it so (layout2d
 * `TextItem.fontPx`, `TextItem.family`).
 */
export function wordsSet(c: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet = ACS_LABEL_SET, at?: { x: number; y: number }): CaptionSet {
  const { grid } = c;
  const s = grid ? tableSet({ ...c, grid }, sizes, set, at) : captionSet(c.text, at?.x ?? c.x, at?.y ?? c.y, wordsFontPx(c, sizes), wordsLabelSet(c, set), c.width, c.align, c.marks, wordsLineEms(c), breaksOf(c), c.apart);
  return c.font ? { ...s, items: s.items.map((t) => ({ ...t, family: c.font })) } : s;
}

/**
 * Where words start, as `wordsSet` sets them: the left end of their first
 * line's baseline, any spaces it begins with before it - of a table, its first cell's.
 */
export function wordsStart(c: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet = ACS_LABEL_SET): { x: number; y: number } {
  const size = wordsFontPx(c, sizes);
  const own = wordsLabelSet(c, set);
  const line = () => {
    if (!c.grid) {
      const { at, lines } = captionPlaces(c.text, c.x, c.y, size, own, c.width, c.align, c.marks, wordsLineEms(c), breaksOf(c), c.apart);
      return { x0: at[0].x, y: lines[0].y };
    }
    const { halfW, halfH } = wordsSet(c, sizes, set);
    return tablePlaces({ ...c, grid: c.grid }, size, own, { x: c.x - halfW, y: c.y + halfH }).lines[0];
  };
  const { x0, y } = line();
  return { x: x0, y: y - size * (own.baseline ?? automaticBaseline(labelFont(own.fontFamily).capHeight)) };
}

/**
 * Words as they are kept once typed: without the spaces they hang at their
 * lines' ends - after a line's last letter, and before its first but where
 * the lines lie to the left (`align`), which begin as far in as typed (a list
 * item's tabs stay: its level) - nor blank lines before and after them, so that
 * what is kept is what was drawn; each letter kept with its own style.
 */
export function keptWords(text: string, styles: readonly (WordsStyle | undefined)[], align?: CaptionAlign): { text: string; styles: (WordsStyle | undefined)[] } {
  const lines: { text: string; styles: (WordsStyle | undefined)[] }[] = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const from = align === "left" || align === "justify" ? 0 : line.length - line.replace(/^ +/, "").length;
    // (an item with nothing after its bullet yet: still one)
    const to = Math.max(line.replace(/\s+$/, "").length, listItem(line)?.head ?? 0);
    lines.push({ text: line.slice(from, Math.max(from, to)), styles: styles.slice(at + from, at + Math.max(from, to)) });
    at += line.length + 1;
  }
  while (lines.length && !lines[0].text) lines.shift();
  while (lines.length && !lines[lines.length - 1].text) lines.pop();
  return { text: lines.map((l) => l.text).join("\n"), styles: lines.flatMap((l, i) => (i ? [undefined, ...l.styles] : l.styles)) };
}

/**
 * Where each place in a caption's text lies as `captionSet` sets it - the
 * places a caret stands at, before each of its letters and at its end:
 * the line it falls on, as the lines are broken and laid, and how far
 * across; and each line's middle, and where it begins and ends across.
 * Spaces between words are set as typed, each its own place, and those
 * before a line's first letter where the lines lie to the left; those it
 * leaves off a line's ends - after its last letter, before its first where
 * it is centred or to the right, and where a line is broken - hang there, a space apart, as many as were
 * typed; a list item's tabs, where its line begins. `cells`: a table's,
 * each with the room it has on the page (./tableWords `tablePlaces`).
 */
export type CaptionPlaces = { at: { line: number; x: number; inside?: true }[]; lines: { y: number; x0: number; x1: number }[]; cells?: (CellSpan & { x0: number; y0: number; x1: number; y1: number })[] };

export function captionPlaces(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
  width?: number,
  align: CaptionAlign = "center",
  marks?: readonly WordsMark[],
  lineEms = CAPTION_LINE,
  breaks?: Breaks,
  apart?: Apart,
): CaptionPlaces {
  const styles = stylesOf(text.length, marks);
  const laid = linesOf(text, fontSize, set, width, styles, breaks, align);
  const { at: lineAt } = linesAt(y, laid.length, fontSize * lineEms, apart);
  const box = boxOf(laid, fontSize, set, width, styles);
  const xsOf = acrossApart(across(laid, x, box, fontSize, set, align, styles), apart);
  const lines = laid.map((l, i) => ({ y: lineAt(i), x0: xsOf[i][0], x1: xsOf[i][l.text.length] }));
  // (each letter set: on its line, where its place is)
  const before = new Map<number, { line: number; j: number }>();
  laid.forEach((l, li) => l.src.forEach((s, j) => before.set(s, { line: li, j })));
  const at: { line: number; x: number; inside?: true }[] = [];
  // (the places between letters as the reader sees them - an emoji with its modifiers one, a letter of two code units one: no caret goes inside one)
  const between = new Set([...letterStarts(text), text.length]);
  const space = wordSpace(fontSize, set);
  let li = 0;
  let from = 0;
  for (const typed of text.split("\n")) {
    // (the laid lines this typed line was laid on: from `li`, to the one it ends with)
    const firstLine = li;
    while (li < laid.length - 1 && !laid[li].ends) li++;
    let last: { line: number; j: number; b: number } | null = null;
    // (spaces before its first letter set hang before it, one space wide each - a list item's tabs, where its line begins)
    let first = from;
    while (first < from + typed.length && !before.has(first)) first++;
    const lead = first < from + typed.length && !listItem(typed);
    for (let b = from; b <= from + typed.length; b++) {
      const here = b < from + typed.length ? before.get(b) : undefined;
      if (here) {
        at.push({ line: here.line, x: xsOf[here.line][here.j] });
        last = { ...here, b };
      } else if (last) {
        // (past a letter set: after it, a space wide for each space not set since - those at a line's end, as they were typed)
        at.push({ line: last.line, x: xsOf[last.line][last.j + 1] + (b - last.b - 1) * space });
      } else at.push({ line: firstLine, x: xsOf[firstLine][0] - (lead ? (first - b) * space : 0) });
    }
    from += typed.length + 1;
    li = Math.min(li + 1, laid.length - 1);
  }
  at.forEach((a, k) => {
    if (!between.has(k)) a.inside = true;
  });
  return { at, lines };
}

/** The place in a caption's text nearest a point, as `captionPlaces` lays its places: on the line nearest it, the place nearest across; in a table, in the cell it is in, or nearest. */
export function captionPlaceAt(p: CaptionPlaces, q: { x: number; y: number }): number {
  if (p.cells?.length) {
    const off = (c: { x0: number; y0: number; x1: number; y1: number }) => Math.max(c.x0 - q.x, 0, q.x - c.x1) + Math.max(c.y0 - q.y, 0, q.y - c.y1);
    const cell = p.cells.reduce((a, b) => (off(b) < off(a) ? b : a));
    // (its own lines and places alone, as those of words)
    const at = p.at.slice(cell.from, cell.to + 1);
    const [first, last] = [at[0].line, at[at.length - 1].line];
    return cell.from + captionPlaceAt({ at: at.map((a) => ({ ...a, line: a.line - first })), lines: p.lines.slice(first, last + 1) }, q);
  }
  let line = 0;
  p.lines.forEach((l, i) => {
    if (Math.abs(l.y - q.y) < Math.abs(p.lines[line].y - q.y)) line = i;
  });
  let best = -1;
  p.at.forEach((a, k) => {
    if (a.line === line && !a.inside && (best < 0 || Math.abs(a.x - q.x) < Math.abs(p.at[best].x - q.x))) best = k;
  });
  return Math.max(0, best);
}

/** How near an arrow a caption put down is taken to be its: within this many ems of it, across. */
const ARROW_REACH = 2.5;
/** How far a caption over or under an arrow stands clear of it - its ink, of the arrow's line - in ems. */
export const ARROW_CLEAR = 0.5;

/**
 * Whether words whose middle is at `at`, reaching `half` either way of it,
 * are within reach of the arrow `a` (its straight line: `wordsLine`): along
 * it, within its length; across it, within `ARROW_REACH` ems - near enough
 * to be put over it or under it, or to stay its words.
 */
export function inArrowReach(at: { x: number; y: number }, half: { w: number; h: number }, a: SchemeArrow, fontSize: number): boolean {
  const ux = Math.cos(a.angle);
  const uy = Math.sin(a.angle);
  const along = (at.x - a.x) * ux + (at.y - a.y) * uy;
  const across = -(at.x - a.x) * uy + (at.y - a.y) * ux;
  return Math.abs(along) <= a.length / 2 && Math.abs(across) <= ARROW_REACH * fontSize + half.h;
}

/** How far either way of an arrow's middle its middle part reaches, as a share of the length it was made: words standing there are laid in the room by it (ui/features/Workspace/utils/arrowWords). */
export const MIDDLE_SHARE = 1 / 6;

/**
 * Whether words whose middle is at `at` stand on the middle part of the
 * arrow `a` (its straight line, as it was made: `wordsLine`): along it,
 * within `MIDDLE_SHARE` of its length either way of its middle - across
 * it, anywhere.
 */
export function onArrowMiddle(at: { x: number; y: number }, a: SchemeArrow): boolean {
  const along = (at.x - a.x) * Math.cos(a.angle) + (at.y - a.y) * Math.sin(a.angle);
  return Math.abs(along) <= MIDDLE_SHARE * a.length;
}

/**
 * Where a caption put down at `at` - reaching `half` either way of its
 * middle - goes: near an arrow, within its length and `ARROW_REACH` ems
 * across, over it or under it on that side, centred on its middle and
 * clear of it - beyond any caption already there on that side (`others`,
 * by where each stands and how far it reaches) - and the arrow's; else
 * where it was put. `seen`, an arrow as it is drawn, where that is longer
 * than it was made: near it is near that.
 */
export function captionPlace(
  at: { x: number; y: number },
  half: { w: number; h: number },
  arrows: readonly (LaidArrow & { id: number })[],
  fontSize: number,
  others: readonly { x: number; y: number; arrow?: number; halfW: number; halfH: number }[] = [],
  seen: (a: LaidArrow & { id: number }) => LaidArrow = (a) => a,
): { x: number; y: number; arrow?: number } {
  let best: { a: SchemeArrow & { id: number }; of: LaidArrow; across: number } | null = null;
  // (each over the straight line its words go by: an arrow that turns, its longest stretch; one with several heads, the shaft's or a head's own)
  for (const of of arrows) {
    const made = wordsLines(of);
    for (const [i, l] of wordsLines(seen(of)).entries()) {
      if (!inArrowReach(at, half, l, fontSize)) continue;
      const across = -(at.x - l.x) * Math.sin(l.angle) + (at.y - l.y) * Math.cos(l.angle);
      if (!best || Math.abs(across) < Math.abs(best.across)) best = { a: made[i], of, across };
    }
  }
  if (!best) return { x: at.x, y: at.y };
  const { a, of } = best;
  const head = wordsHead(of, a);
  // (the side of the arrow it was put on: over it, where it was on the line itself)
  const side = best.across < 0 ? -1 : 1;
  const nx = -Math.sin(a.angle) * side;
  const ny = Math.cos(a.angle) * side;
  const reach = (w: number, h: number) => Math.abs(nx) * w + Math.abs(ny) * h;
  let out = ARROW_CLEAR * fontSize + reach(half.w, half.h);
  // (beyond any caption already over it, or under it, on that side)
  for (const o of others) {
    if (o.arrow !== a.id || wordsHead(of, o) !== head) continue;
    const there = (o.x - a.x) * nx + (o.y - a.y) * ny;
    if (there <= 0) continue;
    out = Math.max(out, there + reach(o.halfW, o.halfH) + 0.25 * fontSize + reach(half.w, half.h));
  }
  return { x: a.x + nx * out, y: a.y + ny * out, arrow: a.id };
}

/** How far an arrow drawn out for its words reaches past those over it or under it, at either end, in ems. */
export const ARROW_PAST_WORDS = 0.75;

/** Words over or under an arrow (`arrow`), where their middle is and how far they reach either way of it; `em`, the size they are set at, where it is not the labels'. */
export type ArrowWords = { arrow?: number; x: number; y: number; halfW: number; halfH: number; em?: number };

/**
 * How long each arrow's words need it to be, by its id: long enough, its
 * middle where it is, to reach `ARROW_PAST_WORDS` of their ems past the words over it
 * and under it at either end - each word's reach along it - counting only
 * words that stand on its middle part (`onArrowMiddle`, measured on the
 * arrows as they were made, `arrows`, so that part does not grow with the
 * words). Words of an arrow standing elsewhere along it stay its words but
 * need nothing of it; an arrow with no words on its middle part needs
 * nothing, and is not named.
 */
export function wordsNeed(
  arrows: readonly (LaidArrow & { id: number })[],
  words: readonly ArrowWords[],
  fontSize: number,
): Map<number, number> {
  const need = new Map<number, number>();
  for (const a of arrows.map(wordsLine)) {
    const ux = Math.cos(a.angle);
    const uy = Math.sin(a.angle);
    for (const w of words) {
      if (w.arrow !== a.id || !onArrowMiddle(w, a)) continue;
      const along = Math.abs((w.x - a.x) * ux + (w.y - a.y) * uy) + Math.abs(ux) * w.halfW + Math.abs(uy) * w.halfH;
      need.set(a.id, Math.max(need.get(a.id) ?? 0, 2 * (along + ARROW_PAST_WORDS * (w.em ?? fontSize))));
    }
  }
  return need;
}

/**
 * The arrows drawn out for their words, as pages of an earlier form had them
 * (ui/features/Workspace/utils/arrowsOpened) and a drawing laid out anew may:
 * each as long as it was made, or - its words needing more - as long as they
 * need (`wordsNeed`), its middle where it is.
 */
export function withWordsNeed<A extends LaidArrow & { id: number }>(arrows: readonly A[], need: ReadonlyMap<number, number>): A[] {
  return arrows.map((a) => {
    const n = need.get(a.id) ?? 0;
    // (an arrow that turns grows as a whole, until the stretch its words go by is as long as they need)
    const along = wordsLine(a).length;
    return n > along && along > 0 ? { ...a, length: (a.length * n) / along } : a;
  });
}

/**
 * The arrows drawn out for `words` over them and under them: each
 * as long as they need (`wordsNeed`, `withWordsNeed`), and one with several
 * heads drawn out along its shaft for the words of each of its lines
 * (lib/chem/arrowBranches `drawnOutFor`), by the same rule.
 */
export function drawnOutForWords<A extends LaidArrow & { id: number }>(arrows: readonly A[], words: readonly ArrowWords[], fontSize: number): A[] {
  const need = wordsNeed(arrows.filter((a) => headsOf(a) === 1), words, fontSize);
  return withWordsNeed(arrows, need).map((a) => (headsOf(a) > 1 ? drawnOutFor(a, words.filter((w) => w.arrow === a.id), (w) => ARROW_PAST_WORDS * (w.em ?? fontSize), onArrowMiddle) : a));
}

/**
 * The arrows as they are drawn with their words as `captionSet` sets them,
 * in the labels' size `fontSize` and their set `set` (`drawnOutForWords`).
 */
export function arrowsWithWords<A extends LaidArrow & { id: number }>(
  arrows: readonly A[],
  captions: readonly (Words & { arrow?: number })[],
  fontSize: number,
  set: LabelSet = ACS_LABEL_SET,
  pointPx?: number,
): A[] {
  if (!arrows.length || !captions.some((c) => c.arrow != null)) return arrows.slice();
  const words = captions
    .filter((c) => c.arrow != null)
    .map((c) => {
      const s = wordsSet(c, { fontPx: fontSize, pointPx }, set);
      return { arrow: c.arrow, x: c.x, y: c.y, halfW: s.halfW, halfH: s.halfH };
    });
  return drawnOutForWords(arrows, words, fontSize);
}

/** Words in lines as two parts, each by itself about the same middle: the first `over` of their lines, and the rest. */
export function wordsParts(c: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet, over: number): [CaptionSet, CaptionSet] {
  const typed = [...c.text.matchAll(/\n/g)].map((m) => m.index + 1);
  const cut = [...typed, ...(c.breaks ?? [])].sort((p, q) => p - q)[over - 1];
  const styles = stylesOf(c.text.length, c.marks);
  const part = (from: number, to: number) =>
    wordsSet({ ...c, text: c.text.slice(from, to), marks: marksOf(styles.slice(from, to)), breaks: c.breaks?.filter((b) => b > from && b < to).map((b) => b - from), apart: undefined }, sizes, set, { x: 0, y: 0 });
  return [part(0, typed.includes(cut) ? cut - 1 : cut), part(cut, c.text.length)];
}

/** How wide the part of words from one place in their text up to another is, set as they are (`wordsSet`), on a line of its own. */
export function partWide(c: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet = ACS_LABEL_SET): (from: number, to: number) => number {
  const styles = stylesOf(c.text.length, c.marks);
  const [fs, own] = [wordsFontPx(c, sizes), wordsLabelSet(c, set)];
  return (from, to) => runsWidth(captionRuns(c.text.slice(from, to), styles.slice(from, to)), fs, own);
}

/** Words' marks with all their letters set as `r` says: bold, italics, a colour, raised or lowered - or (toggled) off where all have it. */
export function marksAll(text: string, marks: readonly WordsMark[] | undefined, r: Restyle): WordsMark[] {
  return marksOf(stylesOf(text.length, marks).map((st) => restyled(st, r)));
}
