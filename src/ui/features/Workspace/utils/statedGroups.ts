/**
 * What a PDF says a number's R groups are (docs/PDF.md, *A PDF's compounds
 * as a set*, *A family's generic drawing*): a family's generic drawing is
 * drawn once, with an R, and the PDF says beside each number what its R is -
 * on the number's own line ("4a, R = Me"), in the text ("4a (R = Me)"), or in
 * a table whose columns are the numbers and the R. Read here from a page's
 * letters, and put where the drawing has the R, one group at its place: the
 * drawing is then that compound's own, each part filled in marked as one to
 * check. What does not read as one group, whole, is never guessed: the
 * drawing stays the family's.
 *
 * Pure.
 */
import { abbreviationOf } from "../../../../lib/chem/abbreviations";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { FORMULA_VALENCE } from "../../../../lib/chem/perception/hydrogens";
import type { Box } from "../../../../lib/pdf/figures";
import { marksBetween, type PageText } from "../../../../lib/pdf/text";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { resolve } from "../chem/resolve";
import { emptyWorkspaceDocument, groupHeldAt, setAtomChemistry, type WorkspaceDocument } from "../document";
import type { Atom, Bond, Model } from "../store/types";
import { atomAs } from "./atomAs";
import { mentionAt } from "./compoundMentions";
import { filledSaid } from "./filledMarks";
import { readLabel } from "./labelTyping";
import { captionOf, familyOf, isVariableLabel, labelText } from "./pageStructures";

/** The groups a PDF says a number has, by the name of each place for one, as `nameOf` writes it: R -> Me, R1 -> OMe. */
export type Groups = ReadonlyMap<string, string>;

/** A number whose groups a page states: the number, where on the page it stands, and the groups. */
export type StatedAt = { label: string; box: Box; groups: Groups };

/** Letters as they are read here: superscripts and full-width letters plain, every dash "-", every prime "'". */
const plain = (s: string) => s.normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2032\u2019]/g, "'");

/** The name of a place for a group: R, R1, R', Ar, X. */
const NAME = "(?:R|Ar|X|Y|Z)(?:\\d{1,2}|'{1,2})?";
const NAME_ALONE = new RegExp(`^${NAME}$`);

/** The name of a place for a group a word is, alone, else none. */
function nameOf(word: string): string | null {
  const w = plain(word).replace(/\s+/g, "");
  return NAME_ALONE.test(w) ? w : null;
}

/** The elements a group stated may be, or begin with (OH, NH2). */
const STATED = new Set(["H", "D", "F", "Cl", "Br", "I", "O", "S", "Se", "N", "C"]);
/** The bonds such an element has, uncharged: what an R is worth is told by them. */
const bondsOf = (el: string): number => FORMULA_VALENCE[el === "D" ? "H" : el];

/** The element a text is with the hydrogens it is written with - H, Cl, OH, NH2, CH - and the bonds those leave it; none for any other. */
function elementOf(text: string): { el: string; bonds: number } | null {
  const m = /^([A-Z][a-z]?)(?:H(\d*))?$/.exec(text);
  if (!m || !STATED.has(m[1])) return null;
  const h = m[2] == null ? 0 : m[2] === "" ? 1 : Number(m[2]);
  return { el: m[1], bonds: bondsOf(m[1]) - h };
}

/** Whether a text names one group, by the reader of a group typed, in the very letters it is written in. */
function isGroup(text: string): boolean {
  if (text.includes("*") || isVariableLabel(text)) return false;
  const [read] = resolve(text, "group").readings;
  return read?.as === "label" && read.label === text;
}

/** A value as it is printed, read: the group, or the element with its hydrogens, it names - none where it names none. */
export function valueRead(printed: string): string | null {
  const t = plain(printed).trim().replace(/\.$/, "");
  // (a count set as a subscript may come with spaces about it: "CO 2 Me", "CF 3")
  for (const v of [t, t.replace(/(\S)\s+(?=\d)/g, "$1").replace(/(\d)\s+(?=\S)/g, "$1")]) if (v && !/\s/.test(v) && (elementOf(v) || isGroup(v))) return v;
  return null;
}

/** `text` to its first comma, semicolon or closing parenthesis that is none of a group's own - not a locant's comma (2,4-Cl2C6H3), nor the end of a parenthesis opened in it - and what ended it. */
function chunkOf(text: string): { chunk: string; end: string; rest: string } {
  let open = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") open++;
    else if (c === ")" && --open < 0) return { chunk: text.slice(0, i), end: c, rest: text.slice(i + 1) };
    else if (c === ";" || (c === "," && !(/[\d']/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? "")))) return { chunk: text.slice(0, i), end: c, rest: text.slice(i + 1) };
  }
  return { chunk: text, end: "", rest: "" };
}

const NAMED = new RegExp(`^\\s*(R|Ar|X|Y|Z)\\s?(\\d{1,2}|'{1,2})?\\s*=\\s*(.*)$`, "s");
/** What may stand among the groups after a number and say nothing of them: a yield, a ratio, a count of its own ("n = 1"). */
const PASSED = /^\s*(?:[<>~]?\d+(?:\.\d+)?\s*%.*|[<>~]?\d+(?:\.\d+)?\s*:\s*\d.*|[a-z]\s*=.*)$/s;
/** What may stand after a group before its comma: a yield, or something in parentheses. */
const AFTER_VALUE = /^(.*?)\s+(?:\(.*|[<>~]?\d+(?:\.\d+)?\s*%.*)$/s;

/**
 * The groups stated by what follows a number: ", R = Me", " (R1 = OMe, R2 =
 * H)", ": R = Me, 85%", "R1 = R2 = Me". Each name's value the one group
 * printed before what ends it; a name whose value does not read as one
 * group, or that lists several ("R = Me, Et"), is left out. Nothing, where
 * what follows the number is no such statement.
 */
export function statedAfter(after: string): Groups {
  const out = new Map<string, string>();
  let rest = plain(after).replace(/^[\s,:;(]+/, "");
  let last: string[] = [];
  while (rest) {
    const { chunk, end, rest: next } = chunkOf(rest);
    const names: string[] = [];
    let value = chunk;
    for (let m = NAMED.exec(value); m; m = NAMED.exec(value)) {
      names.push(`${m[1]}${m[2] ?? ""}`);
      value = m[3];
    }
    if (names.length) {
      const read = valueRead(value) ?? valueRead(AFTER_VALUE.exec(value)?.[1] ?? "");
      for (const n of names) {
        if (read && !out.has(n)) out.set(n, read);
        else out.delete(n);
      }
      last = names;
    } else if (!PASSED.test(chunk)) {
      // (another group after the comma: a list, and which of them is this number's is not said)
      if (valueRead(chunk)) for (const n of last) out.delete(n);
      break;
    }
    if (end === ")" || !end) break;
    rest = next;
  }
  return out;
}

/** The groups a number's caption, the words of its own line, states for it: none where it names another number, or none. */
export function statedInCaption(line: string, label: string): Groups {
  const c = captionOf(line);
  return c?.label === label ? statedAfter(line.slice(c.to)) : new Map();
}

/** A word of a page by its letters: what it says, and the box round them. */
type Word = { text: string; box: Box };

/** How wide a gap between two words of a line parts two cells of a table, in the words' heights. */
const CELL_GAP = 0.6;
/** How far under a table's row the next may stand, in the words' heights: further, and it is no row of it. */
const ROW_GAP = 4;
/** What heads a column of compounds' numbers - an entry's own number is no compound's. */
const NUMBERS_HEAD = /^(?:compounds?|compd|cmpd|cpds?|products?|prod|substrates?)\b/i;
const ENTRY_HEAD = /^(?:entry|entries|run|#)/i;

const middle = (b: Box) => (b[1] + b[3]) / 2;
const tall = (b: Box) => b[3] - b[1];
const across = (p: Box, q: Box) => Math.min(p[2], q[2]) - Math.max(p[0], q[0]);
const round = (p: Box, q: Box): Box => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])];

/** A page's words by where its letters lie: parted at its spaces, and where the next letter stands apart from the last. */
function wordsOf(t: PageText): Word[] {
  const out: Word[] = [];
  let word: Word | null = null;
  for (let i = 0; i < t.codes.length; i++) {
    const box: Box = [t.boxes[i * 4], t.boxes[i * 4 + 1], t.boxes[i * 4 + 2], t.boxes[i * 4 + 3]];
    const ch = String.fromCodePoint(t.codes[i]);
    if (!(box[2] > box[0]) || !ch.trim()) {
      word = null;
      continue;
    }
    const gap: number = word ? box[0] - word.box[2] : 0;
    if (word && gap < CELL_GAP * tall(word.box) && gap > -tall(word.box) && middle(box) > word.box[1] - tall(box) / 2 && middle(box) < word.box[3] + tall(box) / 2) {
      word.text += ch;
      word.box = round(word.box, box);
    } else out.push((word = { text: ch, box }));
  }
  return out;
}

/** The words of one line, left to right, as a table's cells: those set near each other one cell. */
function cellsOf(words: readonly Word[]): Word[] {
  const out: Word[] = [];
  for (const w of [...words].sort((p, q) => p.box[0] - q.box[0])) {
    const last = out[out.length - 1];
    if (last && w.box[0] - last.box[2] < CELL_GAP * Math.max(tall(last.box), tall(w.box))) {
      last.text += ` ${w.text}`;
      last.box = round(last.box, w.box);
    } else out.push({ ...w });
  }
  return out;
}

/** A page's words as its lines, from the top: those whose middles lie level. */
function linesDown(words: readonly Word[]): Word[][] {
  const out: { at: Box; words: Word[] }[] = [];
  for (const w of [...words].sort((p, q) => middle(p.box) - middle(q.box))) {
    const line = out[out.length - 1];
    if (line && Math.abs(middle(w.box) - middle(line.at)) <= 0.4 * Math.max(tall(w.box), tall(line.at))) line.words.push(w);
    else out.push({ at: w.box, words: [w] });
  }
  return out.map((l) => cellsOf(l.words));
}

/**
 * The numbers whose groups a page's tables state: a line that names a place
 * for a group over a column (R, R1, Ar) and the compounds over another
 * (Product, Compound), and under it, row by row, the number in the one and
 * the group in the other - each the one cell of its row under its heading
 * alone. A row with none there, or two, states nothing; nor does a heading
 * that names a place twice, a table set in two halves.
 */
function statedInTables(t: PageText): StatedAt[] {
  const out: StatedAt[] = [];
  const lines = linesDown(wordsOf(t));
  lines.forEach((head, h) => {
    const names = head.flatMap((c) => (nameOf(c.text) ? [{ name: nameOf(c.text)!, box: c.box }] : []));
    if (!names.length || new Set(names.map((n) => n.name)).size < names.length || head.some((c) => c.text.includes("="))) return;
    let above = head[0].box;
    for (const row of lines.slice(h + 1)) {
      if (middle(row[0].box) - middle(above) > ROW_GAP * tall(above) || row.some((c) => nameOf(c.text))) break;
      above = row[0].box;
      // (the one cell of the row under a heading, and under no other)
      const under = (heading: Box) => {
        const cells = row.filter((c) => across(c.box, heading) > 0);
        return cells.length === 1 && head.filter((c) => across(c.box, cells[0].box) > 0).length === 1 ? cells[0] : null;
      };
      const groups = new Map<string, string>();
      for (const n of names) {
        const value = valueRead(under(n.box)?.text ?? "");
        if (value) groups.set(n.name, value);
      }
      if (!groups.size) continue;
      for (const c of head) {
        if (nameOf(c.text) || ENTRY_HEAD.test(c.text)) continue;
        const cell = under(c.box);
        const label = cell && labelText(cell.text);
        // (a number with no letter of a member - "12" - only where its column is said to be the compounds')
        if (cell && label && (familyOf(label) || NUMBERS_HEAD.test(c.text))) out.push({ label, box: cell.box, groups });
      }
    }
  });
  return out;
}

/** How many letters after a number are looked at for its groups. */
const AFTER_REACH = 160;

/** Every number whose groups a page's text states, just after it or in a table. */
export function statedOn(t: PageText): StatedAt[] {
  const out: StatedAt[] = [];
  for (let i = 0; i < t.codes.length; i++) {
    // (an "=" first: a page with none has no such statement, and most have few)
    if (t.codes[i] !== 0x3d) continue;
    // (the number whose statement this "=" is in: the nearest before it that a statement follows)
    for (let k = i - 1; k >= Math.max(0, i - AFTER_REACH); k--) {
      const m = mentionAt(t, k) ?? memberAt(t, k);
      if (!m) continue;
      const after = String.fromCodePoint(...t.codes.subarray(m.end, m.end + AFTER_REACH)).replace(/[\r\n]+/g, " ");
      // (cut off in the middle of a word: that word is not read)
      const groups = statedAfter(m.end + AFTER_REACH < t.codes.length ? after.replace(/\S*$/, "") : after);
      const [box] = marksBetween(t, m.start, m.end);
      if (groups.size && box && !out.some((s) => s.label === m.label && s.box.join() === box.join())) out.push({ label: m.label, box, groups });
      break;
    }
  }
  return [...out, ...statedInTables(t)];
}

/** A member of a family - a number with its letter - at a letter of a page, however it is set: what follows says whether it is one. */
function memberAt(t: PageText, i: number) {
  const m = mentionAt(t, i, true);
  return m && familyOf(m.label) ? m : null;
}

/** A label with a place for a group in it: the name of the place, and what is written before and after it - none for a label it cannot be told in. */
function placeIn(label: string): { name: string; before: string; after: string } | null {
  const l = plain(label);
  if (NAME_ALONE.test(l)) return { name: l, before: "", after: "" };
  // (OR, SR, NHR, CO2R; RO, RHN, RO2C - not NR2, whose 2 may be how many)
  const end = /^((?:.*[^A-Za-z]|.*[A-Z)])?)(R'{0,2})$/.exec(l) ?? /^(.*(?:O2?|S|NH))(R\d{1,2})$/.exec(l);
  if (end && !/R/.test(end[1])) return { name: end[2], before: end[1], after: "" };
  const start = /^(R'{0,2})([A-Z(].*)$/.exec(l) ?? /^(R\d{1,2})((?:O|S|HN).*)$/.exec(l);
  return start && !/R/.test(start[2]) ? { name: start[1], before: "", after: start[2] } : null;
}

/** An atom's label made what `text` says, where its bonds are the ones that takes: none where they are not. */
function labelled(doc: WorkspaceDocument, a: Atom, bonds: readonly Bond[], text: string): WorkspaceDocument | null {
  const el = elementOf(text);
  if (el) return el.bonds === bonds.reduce((n, b) => n + b.order, 0) ? setAtomChemistry(doc, a.id, el.el === "D" ? { el: "H", isotope: 2 } : { el: el.el }) : null;
  if (bonds.length !== 1 || bonds[0].order !== 1 || !isGroup(text)) return null;
  // (a group named as an element is - Ac, Pr, Ts - held as the group)
  const held = readLabel(text, isElementSymbol).kind === "element" && abbreviationOf(text) ? groupHeldAt(doc, a.id, text) : undefined;
  return setAtomChemistry(doc, a.id, { el: text, ...(held ? { abbrev: held } : {}) });
}

/**
 * A family's generic drawing with the groups a number is stated to have,
 * each at the place that has its name, marked as filled in from page `page`
 * (from 1) - what its R was marked with, as no group, gone with it - and
 * everything else as it is drawn: that number's own structure. None where a
 * place has no group stated, or one that cannot stand there - never half of
 * it.
 */
export function withGroupsStated(model: Model, groups: Groups, page: number): Model | null {
  let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model };
  const filled = new Map<number, string>();
  for (const a of model.atoms) {
    if (!isVariableLabel(a.el)) continue;
    const place = placeIn(a.el);
    const value = place && groups.get(place.name);
    const bonds = model.bonds.filter((b) => (b.a === a.id || b.b === a.id) && ofTheStructure(b));
    if (!place || !value || a.charge || a.radical || bonds.some((b) => b.endpoints?.length)) return null;
    // (a lower-case letter after a capital would be read with it: S and iPr are not Si and Pr)
    const joins = place.before.slice(-1) + value.slice(0, 1);
    if (/^[A-Z][a-z]$/.test(joins) && isElementSymbol(joins)) return null;
    // (a group whose name begins with a figure cannot follow a letter: O4-MeC6H4)
    if (place.before && /^\d/.test(value)) return null;
    const next = labelled(doc, a, bonds, `${place.before}${value}${place.after}`.replace(/^HHN/, "H2N").replace(/HH$/, "H2"));
    if (!next) return null;
    doc = next;
    filled.set(a.id, filledSaid(place.name, value, page));
  }
  if (!filled.size) return null;
  return { ...doc.model, atoms: doc.model.atoms.map((a) => (filled.has(a.id) ? { ...a, unsure: { said: [filled.get(a.id)!], as: atomAs(a, doc.model.bonds) } } : a)) };
}
