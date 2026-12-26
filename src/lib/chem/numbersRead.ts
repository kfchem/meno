/**
 * Numbers in words that could name a compound, read (docs/EDITOR-2D.md,
 * *Numbers in words read as compounds'*): digits, a letter or two after them
 * or none, that are a compound's number in use and that nothing about them
 * says to be anything else - an amount, a count, a locant, a table's or an
 * entry's number. Only ever offered to the chemist, never changed: in doubt a
 * number is not read, and can still be tied by hand. Pure.
 */
import type { WordsStyle } from "./captions";
import { numberParts, type Mention } from "./compoundMentions";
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
const JOINED_BEFORE = new RegExp(`(?<![A-Za-z\\d.,])(?:${N}${JOIN})+$`);
/** Numbers after it, joined to it, of which the last is measured: 2 or 3 h; 1, 2 and 3 equiv. A comma alone joins nothing: 1 to 2, 3 h. */
const JOINED_AFTER = new RegExp(`^(?:\\s*,\\s*${N})*\\s*,?\\s*(?:and\\b|or\\b|to\\b|[-\\u2010-\\u2015\\u2212\\u301c\\uff5e]|と|から|または|および|及び)\\s*${N}`);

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
  if (/[=<>\u2264\u2265~\u2248\u00b1/#]\s*$/.test(before) || /(?:^|[\s\d])[x\u00d7*]\s*$/.test(before) || /\d[a-z]?(?:\s*[\-\u2010-\u2015\u2212]|\s+:|\s+of)\s*$/.test(before)) return false;
  if (/^\s*(?:[=<>\u2264\u2265~\u2248\u00b1/]|[x\u00d7*](?![A-Za-z])|\s:\s*\d|[\-\u2010-\u2015\u2212]\s*\d)/.test(after)) return false;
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
/** What a table's column is headed where its bare numbers are compounds'. */
const COMPOUNDS_HEAD = /\b(?:compounds?|cpds?|cmpds?|products?|substrates?|reactants?|starting materials?|alcohols?|ketones?|amines?|amides?|esters?|acids?)\b|化合物|生成物|基質|原料/i;

/** A number read in words: where it stands, the compound it could name, and that compound's number. */
export type NumberRead = Mention & { number: string };

/**
 * The numbers in words that could name a compound, in order. `inUse`: the
 * atom that names the compound a number is of, or null. A number with a letter
 * no compound has - 4a, where 4 is drawn - is read by its digits, its
 * letter left as typed. In a table a bare number is read only in a column
 * headed as compounds are; letters raised or lowered, and those tied, said
 * to be words, or that keep what they read as before (`WordsStyle.maybe`: their
 * number may be another compound's by now), never.
 */
export function numbersRead(text: string, styles: readonly (WordsStyle | undefined)[], inUse: (number: string) => number | null, table = false): NumberRead[] {
  const out: NumberRead[] = [];
  const read = (from: number, to: number) => {
    const line = text.slice(from, to);
    for (const m of line.matchAll(/\d+[a-z]{0,2}['\u2032]*/g)) {
      const [said, at] = [m[0], from + m.index];
      const parts = numberParts(said);
      const st = styles[at];
      if (!parts || st?.script || st?.of != null || st?.maybe != null || !standsAlone(line.slice(0, m.index), line.slice(m.index + said.length))) continue;
      const digits = String(parts.digits);
      if (!said.startsWith(digits)) continue;
      if (UNIT_LETTER.test(parts.suffix) && !new RegExp(`(?<![\\w.,-])${digits}[a-cefi-k](?!\\w)`).test(text)) continue;
      const whole = inUse(said);
      const of = whole ?? (/^[a-z]$/.test(parts.suffix) ? inUse(digits) : null);
      if (of != null) out.push({ from: at, to: at + (whole != null ? said : digits).length, of, number: whole != null ? said : digits });
    }
  };
  if (!table) {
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
      if (/^\d+$/.test(said) && (r === 0 || !head || !COMPOUNDS_HEAD.test(text.slice(head.from, head.to)))) continue;
      read(cell.from, cell.to);
    }
  return out;
}
