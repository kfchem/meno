/**
 * Numbers in words that could name a compound, read (docs/EDITOR-2D.md,
 * *Numbers in words read as compounds'*): digits, a letter or two after them
 * or none, that are a compound's number in use and that nothing about them
 * says to be anything else - an amount, a count, a locant, a table's or an
 * entry's number - and those read together: 3a-c, 3a,b, compounds 1-4. Only ever offered to the chemist, never changed: in doubt a
 * number is not read, and can still be tied by hand. Pure.
 */
import type { WordsStyle } from "./captions";
import { numberParts, RANGE_SIGNS, type Mention, type NumberParts } from "./compoundMentions";
import { cellsOf } from "./tableWords";

/** Words before a number that make it something's number, or an amount: Table 3, entry 3, ref. 3, about 3. */
const BEFORE: ReadonlySet<string> = new Set(
  (
    "table tables tab figure figures fig figs scheme schemes chart entry entries ref refs reference references eq eqs eqn eqns equation equations step steps stage stages chapter section sections sect part parts page pages p pp " +
    "note notes footnote footnotes example examples ex exp experiment experiments no nos number numbers method methods route routes path pathway run runs day days week weeks lot batch batches fraction fractions peak peaks position positions " +
    "carbon carbons nitrogen oxygen atom atoms residue residues ring group period grade class type phase level version vol volume issue line lines row rows column columns spot spots condition conditions procedure protocol cycle cycles generation set " +
    "series model site appendix box trial trials ph about ca circa approx approximately nearly around roughly over than least most every all these those first last next another additional only just times " +
    "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec"
  ).split(" "),
);
/** The same in Japanese: they stand straight before the number, or a space off. */
const BEFORE_JA = /(?:表|図|式|例|第|注|項|章|節|段|頁|スキーム|文献|工程|段階|手順|操作|方法|条件|条|エントリー|ステップ|ページ|番号|実験|試験|試料|ロット|バッチ|グループ|サンプル|ルート|経路|位置|炭素|窒素|酸素|約|各|計|全|およそ|最大|最小|少なくとも|さらに|法|群|系)\s*$/;
/** "a total of 3", "up to 3". */
const AMOUNT_BEFORE = /\b(?:(?:total|sum|factor|excess|ratio|number|order|average|mean|maximum|minimum|out|mixture|yield) of|up to)\s*$/i;

/** Units, as they are written, and words that count: after a number, they make it an amount. */
const UNITS: ReadonlySet<string> = new Set(
  (
    "h hr hrs min mins s sec secs d wk yr mol mmol umol nmol pmol M mM uM nM N mL ml uL ul L l dL mg g kg ug ng pg A nm mm cm m um pm km K C F Hz kHz MHz GHz T V mV kV W mW kW mA bar mbar atm psi Pa kPa MPa GPa hPa Torr torr mmHg " +
    "eq eqs equiv equivs equivalent equivalents wt vol ppm ppb kcal kJ cal J eV meV Da kDa rpm rt am pm x fold mer e " +
    "hour minute second day week month year time step example compound isomer drop portion part more other others different new separate successive consecutive further additional of times dozen half " +
    "January February March April May June July August September October November December"
  ).split(" "),
);
/** Words ending in s that are no count of things: what a compound does, or is. */
const NOT_THINGS: ReadonlySet<string> = new Set(
  (
    "is was has does as vs versus plus thus gives affords forms reacts shows undergoes adopts exists contains serves acts crystallizes crystallises crystallised remains becomes provides furnishes leads binds inhibits decomposes possesses bears requires " +
    "delivers dissolves melts converts displays exhibits results proceeds cyclizes cyclises rearranges behaves differs stands follows represents includes across towards"
  ).split(" "),
);
/** What may follow a compound's number in Japanese, straight on or a space off: anything else counts, or measures. */
const AFTER_JA = /^(?:を|の|は|が|に|へ|と|で|から|まで|より|も|や|及び|および|または|又は|[、。，．）」』・])/;
const JA = /[\u3001\u3002\u300c-\u300f\u3005\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;

const N = "\\d+(?:\\.\\d+)?[a-z]{0,2}['\\u2032]*";
const JOIN = "(?:\\s*(?:,|&|[-\\u2010-\\u2015\\u2212]|\\u301c|\\uff5e|\\u3001|と|から|または|および|及び)\\s*|\\s+(?:and|or|to)\\s+|\\s*,\\s*(?:and|or)\\s+)";
/** Numbers before this one, joined to it: Tables 1, 2 and 3. */
const JOINED_BEFORE = new RegExp(`(?<![A-Za-z\\d.,])${N}${JOIN}(?:(?:${N}|[a-z](?![A-Za-z\\d]))${JOIN})*$`);
/** Numbers after it, joined to it, of which the last is measured: 2 or 3 h; 1, 2 and 3 equiv. A comma alone joins nothing: 1 to 2, 3 h. */
const JOINED_AFTER = new RegExp(`^(?:\\s*,\\s*${N})*\\s*,?\\s*(?:and\\b|or\\b|to\\b|[-\\u2010-\\u2015\\u2212\\u301c\\uff5e]|と|から|または|および|及び)\\s*${N}(?:\\s*[${RANGE_SIGNS}]\\s*${N})?`);

/** Whether what follows a number measures it, or counts. */
function measured(after: string): boolean {
  const s = after.trimStart();
  if (/^[%\u2030\u00b0\u2103\uff05$\u20ac\u00a5\u00c5\u212b]/.test(s)) return true;
  if (JA.test(s[0] ?? "")) return !AFTER_JA.test(s);
  const word = /^[A-Za-z\u00b5\u03bc]+/.exec(s)?.[0].replace(/^[\u00b5\u03bc]/, "u");
  if (!word) return false;
  const low = word.toLowerCase();
  return UNITS.has(word) || (word.length > 2 && UNITS.has(low)) || (low.length > 3 && low.endsWith("s") && !low.endsWith("ss") && !NOT_THINGS.has(low));
}

/** Whether a number with `before` and `after` it on its line stands as a compound's would. */
function standsAlone(before: string, after: string): boolean {
  // (what touches it)
  const [left, right] = [before.slice(-1), after[0] ?? ""];
  if (left && !/[\s("'\u201c\u2018\u2192;]/.test(left) && !JA.test(left) && !/(?:^|[\s(])(?:ent|epi|rac|dia)-$/i.test(before)) return false;
  if (left === "(" && /[A-Za-z\d)\]]$/.test(before.slice(0, -1))) return false;
  if (right && !/[\s),;.:?!"'\u201d\u2019\u2192]/.test(right) && !JA.test(right) && !/^[\u00b7\u2022][A-Z]/.test(after)) return false;
  if (/^[.,:][A-Za-z\d]/.test(after)) return false;
  // (signs about it: 3 x 10 mL, n = 3, 3 : 1, 3 - 5, [3 + 2])
  if (/[=<>\u2264\u2265~\u2248\u00b1/#]\s*$/.test(before) || /(?:^|[\s\d])[x\u00d7*]\s*$/.test(before) || /\d[a-z]?(?:\s*[-\u2010-\u2015\u2212\u301c\uff5e]|\s+:|\s+of)\s*$/.test(before)) return false;
  if (/^\s*(?:[=<>\u2264\u2265~\u2248\u00b1/]|[x\u00d7*](?![A-Za-z])|\s:\s*\d|[-\u2010-\u2015\u2212]\s*\d)/.test(after)) return false;
  if (before.lastIndexOf("[") > before.lastIndexOf("]")) return false;
  // (a list's own: 3. Filter; 3) wash; (1) NaH, (2) MeI)
  if (!before.trim() && /^\.\s+\S/.test(after)) return false;
  if (right === ")" && before.lastIndexOf("(") <= before.lastIndexOf(")")) return false;
  if (right === ")" && left === "(" && /(?:^|[;,\u3001])\s*$/.test(before.slice(0, -1)) && /^\)\s*\S/.test(after)) return false;
  // (the words about it, past the numbers joined to it: Tables 1, 2 and 3; C3 and 4; 2 or 3 h)
  if (/(?<![A-Za-z\d])[CNOH]\d+['\u2032]?\s*(?:,|&|and|or|to)\s*$/.test(before)) return false;
  const head = before.replace(JOINED_BEFORE, "");
  const word = /([A-Za-z]+)\.?\s*$/.exec(head)?.[1].toLowerCase();
  if ((word && BEFORE.has(word)) || BEFORE_JA.test(head) || AMOUNT_BEFORE.test(head)) return false;
  const joined = JOINED_AFTER.exec(after)?.[0];
  return !measured(after) && !(joined && measured(after.slice(joined.length)));
}

/** Letters that are a unit, or a count, after digits too: 2h, 5g, 3x. A compound's only where another of its family stands in the same words. */
const UNIT_LETTER = /^[dghlmnstx]$/;
/** What a column is headed where its bare numbers are compounds'. */
const COMPOUNDS_HEAD = /\b(?:compounds?|cpds?|cmpds?|products?|substrates?|reactants?|starting materials?|ligands?|catalysts?|alcohols?|ketones?|amines?|amides?|esters?|acids?)\b|化合物|生成物|基質|原料|配位子|触媒/i;
/** What makes a head's numbers amounts, a compound's word in it or not: catalyst (mol%), ligand loading, product ratio. */
const AMOUNTS_HEAD = /[%\u2030\uff05]|\b(?:mol|mmol|mg|equivs?|equivalents?|eqs?|loadings?|amounts?|ratios?|yields?|conversions?|concentrations?|conc|ee|er|dr)\b|当量|収率|比/i;
const headsCompounds = (head: string) => COMPOUNDS_HEAD.test(head) && !AMOUNTS_HEAD.test(head);

/** Words after which bare numbers a hyphen joins are compounds, not locants or an amount: compounds 1-4, synthesis of 5-7. */
const COMPOUNDS_BEFORE = new RegExp(`(?:${COMPOUNDS_HEAD.source}|\\b(?:alkenes|alkynes|dienes|aldehydes|lactones|lactams|halides|nitriles|epoxides|analogues|analogs|derivatives|intermediates|structures|targets)\\b|\\b(?:synthes[ie]s|preparation|conversion|structures) of(?: the)?)\\s*[:(]?\\s*$`, "i");
/** What heads a column that numbers its rows, each word with or without a point: entry, run, no., #, example, exp., trial, case, step; Entry no. */
const ENTRIES_HEAD = /^\s*(?:(?:#|(?:entry|entries|runs?|nos?|numbers?|examples?|ex|exps?|expts?|experiments?|trials?|cases?|steps?)\b)\.?(?:\s*(?:#|nos?\b\.?|numbers?\b))?|(?:実験|実施例|工程)(?:番号)?|番号|エントリー)\s*:?\s*$/i;
/** What stands in a column under its head, no sentence: 1; 2 (no base); control. */
const isCell = (line: string) => line.length <= 24 && line.split(/\s+/).length <= 3;
/** The number a column's line is, bare or as a list's: 3, 3., (3); none, where it is more than that. */
const bareNumber = (line: string) => Number(/^\(?(\d+)[.)]?$/.exec(line)?.[1] ?? NaN);

/**
 * Whether words of several lines are a column that numbers rows, so that
 * none of its numbers is a compound's: headed as one is (`ENTRIES_HEAD`), or
 * bare numbers from 1 up, one by one, with no head or with one that is not
 * a compound's word. (compound, 1, 2, 3 are compounds.)
 */
function numbersRows(words: string): boolean {
  const lines = words.split("\n").map((l) => l.trim()).filter(Boolean);
  const [head, ...under] = lines;
  if (!under.length) return false;
  if (ENTRIES_HEAD.test(head)) return under.every(isCell);
  if (headsCompounds(head)) return false;
  const rows = bareNumber(head) === 1 ? lines : under;
  return rows.length > 1 && rows.every((l, i) => bareNumber(l) === i + 1);
}

/** A number of those read together: where it stands in its line, its digits and letters, and whether only its letters stand there. */
type Part = NumberParts & { from: number; to: number; alone?: true };
const FURTHER = new RegExp(`^(\\s?[${RANGE_SIGNS}]\\s?|\\s?,\\s?|,?\\s(?:and|or|to)\\s)(\\d*)([a-z]{0,2}['\\u2032]*)(?![A-Za-z\\d])`);

/**
 * The numbers read together that begin with `first` in `line`, as far as they
 * go: one family's, each letter after the one before it (3a-c, 4a-4d, 3a,b,
 * 3a, b and c), or bare numbers a hyphen joins (1-4), two and no more. One
 * alone where nothing is joined to it so.
 */
function readTogether(line: string, first: Part): Part[] {
  const out = [first];
  for (;;) {
    const last = out[out.length - 1];
    const m = FURTHER.exec(line.slice(last.to));
    if (!m) return out;
    const [, join, digits, letters] = m;
    const range = new RegExp(`[${RANGE_SIGNS}]`).test(join);
    const at = last.to + join.length;
    if (!last.suffix) return out.length === 1 && range && digits && !letters && Number(digits) > last.digits ? [...out, { digits: Number(digits), suffix: "", from: at, to: at + digits.length }] : out;
    // (3a, 3b and 5: each a number by itself)
    if (!letters || (digits ? !range || digits !== String(last.digits) : false) || letters <= last.suffix) return out;
    out.push({ digits: last.digits, suffix: letters, from: at, to: at + digits.length + letters.length, ...(digits ? {} : { alone: true as const }) });
  }
}

/** A number read in words: where it stands, the compound it could name, and that compound's number. */
export type NumberRead = Mention & { number: string };

/**
 * The numbers in words that could name a compound, in order. `inUse`: the
 * atom that names the compound a number is of, or null. A number with a letter
 * no compound has - 4a, where 4 is drawn - is read by its digits, its
 * letter left as typed. Numbers read together (3a-c, 3a,b, compounds 1-4) are
 * read all or not: each end a compound's; those between need not be. In a table a bare number is read only in a column
 * headed as compounds are, and in a column that numbers rows - a table's, or words of several lines (`numbersRows`) - none
 * is; letters raised or lowered, and those tied, said
 * to be words, or that keep what they read as before (`WordsStyle.maybe`: their
 * number may be another compound's by now), never.
 */
export function numbersRead(text: string, styles: readonly (WordsStyle | undefined)[], inUse: (number: string) => number | null, table = false): NumberRead[] {
  const out: NumberRead[] = [];
  const read = (from: number, to: number, head = "") => {
    const line = text.slice(from, to);
    let done = 0;
    for (const m of line.matchAll(/\d+[a-z]{0,2}['\u2032]*/g)) {
      const [said, at] = [m[0], from + m.index];
      const parts = numberParts(said);
      const free = (i: number) => {
        const st = styles[i];
        return !st?.script && st?.of == null && st?.maybe == null;
      };
      if (m.index < done || !parts || !said.startsWith(String(parts.digits)) || !free(at)) continue;
      const family = new RegExp(`(?<![\\w.,-])${parts.digits}[a-cefi-k](?!\\w)`).test(text);
      const before = line.slice(0, m.index);
      // (as many as are read together, or fewer, down to the one)
      const run = readTogether(line, { ...parts, from: m.index, to: m.index + said.length });
      for (let n = run.length; n > 0; n--) {
        const its = run.slice(0, n);
        const end = its[n - 1].to;
        if (!standsAlone(before, line.slice(end)) || !its.every((p) => free(from + p.from))) continue;
        if (its.every((p) => UNIT_LETTER.test(p.suffix)) && !family) continue;
        if (n > 1 && !parts.suffix && !headsCompounds(head) && !COMPOUNDS_BEFORE.test(before.replace(JOINED_BEFORE, ""))) continue;
        // (each its own compound's; or, letters no compound has, that of their digits, and the letters stay as typed)
        const own = its.map((p) => inUse(`${p.digits}${p.suffix}`));
        const generic = own.includes(null) && its.every((p) => /^[a-z]$/.test(p.suffix)) ? inUse(String(parts.digits)) : null;
        if (own.includes(null) && generic == null) continue;
        its.forEach((p, i) => {
          const number = generic == null ? `${p.digits}${p.suffix}` : String(p.digits);
          if (generic == null || !p.alone) out.push({ from: from + p.from, to: from + (generic == null ? p.to : p.from + number.length), of: generic ?? own[i]!, number, ...(p.alone ? { suffix: true as const } : {}) });
        });
        done = end;
        break;
      }
    }
  };
  // (a head's or a line's own words: a note's raised letter left out)
  const plain = (from: number, to: number) => text.slice(from, to).split("").filter((_, k) => !styles[from + k]?.script).join("");
  if (!table) {
    if (numbersRows(plain(0, text.length))) return out;
    let at = 0;
    for (const line of text.split("\n")) {
      read(at, at + line.length);
      at += line.length + 1;
    }
    return out;
  }
  const rows = cellsOf(text);
  for (const [r, row] of rows.entries())
    for (const cell of row) {
      const said = text.slice(cell.from, cell.to).trim();
      const head = rows[0].find((c) => c.column === cell.column);
      const headed = head && r > 0 ? plain(head.from, head.to) : "";
      if (ENTRIES_HEAD.test(headed) || (/^\d+$/.test(said) && !headsCompounds(headed))) continue;
      read(cell.from, cell.to, headed);
    }
  return out;
}
