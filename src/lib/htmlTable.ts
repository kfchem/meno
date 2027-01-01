/**
 * The table in a piece of HTML another program put on the clipboard: its cells, and which of their letters are bold, in italics, raised or
 * lowered - and nothing else of it (docs/EDITOR-2D.md, *A table*). HTML from outside is data here, read letter by letter: no document is
 * made of it, so that nothing in it is run, fetched or followed. What scripts, styles, forms and pictures hold is passed over; a link's
 * words are words. A stylesheet is looked at for the four looks alone, as a spreadsheet says there which cells are bold.
 *
 * Pure: no document, no network. Its reading goes once through the text, whatever that is.
 */
import type { WordsStyle } from "./chem/captions";
import { CELL_BREAK } from "./chem/tableWords";

/** The most letters of HTML read: with more, there is no table in it (src-tauri/src/clipboard.rs `MOST_HTML`, in bytes, before it is handed over). */
export const MOST_HTML = 4_000_000;
/** How many elements may stand in one another: with more, there is no table in it. */
const DEEPEST = 512;
/** The most columns, and rows, one cell is merged over, as HTML has it. */
const WIDEST = 1000;
const TALLEST = 65534;

/** A cell with a letter in it: its place, its words - a line break in them `CELL_BREAK` -, and how each letter is set. */
export type HtmlCell = { row: number; column: number; text: string; styles: (WordsStyle | undefined)[] };
/** A table read: how many rows it has, and columns that a cell begins in; its cells - none, where there are more places than were asked for; and how many of its rows it says are its head (`thead`), where it says so of the first and not of all. */
export type HtmlTable = { rows: number; columns: number; cells: HtmlCell[]; head?: number };

/** What an element says of the letters in it: only what it says. */
type Look = { bold?: boolean; italic?: boolean; script?: "sup" | "sub"; typed?: boolean; hidden?: true };
/** How the letters in an open element are: `typed`, their spaces and line ends as they stand. */
type State = { bold: boolean; italic: boolean; script?: "sup" | "sub"; typed: boolean; hidden: boolean; style: WordsStyle | undefined };
/** What waits to be written before the next letter: a line break, or a space set as `style` says. */
type Waits = "break" | { style: WordsStyle | undefined } | null;

const PLAIN: State = { bold: false, italic: false, typed: false, hidden: false, style: undefined };

/** Elements whose content is no HTML, and is passed over. */
const RAW: ReadonlySet<string> = new Set(["script", "style", "title", "textarea", "xmp", "iframe", "noembed", "noframes", "noscript"]);
/** Elements that hold no words of the page's own: pictures, what is played, what is chosen from. */
const UNSEEN: ReadonlySet<string> = new Set(["svg", "object", "applet", "video", "audio", "canvas", "select", "datalist", "template"]);
/** Elements with no content, and no end. */
const EMPTY: ReadonlySet<string> = new Set(["area", "base", "basefont", "bgsound", "br", "col", "embed", "frame", "hr", "img", "input", "keygen", "link", "meta", "param", "source", "track", "wbr"]);
/** Elements that begin and end a line. */
const BLOCKS: ReadonlySet<string> = new Set("address article aside blockquote caption center dd div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table tr ul".split(" "));
const CELLS: ReadonlySet<string> = new Set(["td", "th"]);
const ROWS: ReadonlySet<string> = new Set(["tr"]);
const GROUPS: ReadonlySet<string> = new Set(["thead", "tbody", "tfoot"]);
const TABLE_PARTS: ReadonlySet<string> = new Set(["table", "caption", "colgroup", ...GROUPS, ...ROWS, ...CELLS]);

/** How an element's letters look where nothing says otherwise. */
const LOOKS: ReadonlyMap<string, Look> = new Map<string, Look>([
  ...["b", "strong", "th", "h1", "h2", "h3", "h4", "h5", "h6"].map((t): [string, Look] => [t, { bold: true }]),
  ...["i", "em", "cite", "var", "dfn", "address"].map((t): [string, Look] => [t, { italic: true }]),
  ["sup", { script: "sup" }],
  ["sub", { script: "sub" }],
  ["pre", { typed: true }],
]);

/** The letters with a name in HTML 4 that chemistry's tables are likely to hold, by their place in Unicode: runs of them, each from its first. */
const NAMED: ReadonlyMap<string, string> = new Map(
  (
    [
      [0xa0, "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest"],
      [0xc0, "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig"],
      [0xe0, "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml"],
      [0x391, "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho"],
      [0x3a3, "Sigma Tau Upsilon Phi Chi Psi Omega"],
      [0x3b1, "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf sigma tau upsilon phi chi psi omega"],
      [0x2002, "ensp emsp"],
      [0x2009, "thinsp"],
      [0x2013, "ndash mdash"],
      [0x2018, "lsquo rsquo sbquo"],
      [0x201c, "ldquo rdquo bdquo"],
      [0x2020, "dagger Dagger bull"],
      [0x2026, "hellip"],
      [0x2030, "permil"],
      [0x2032, "prime Prime"],
      [0x20ac, "euro"],
      [0x2122, "trade"],
      [0x2190, "larr uarr rarr darr harr"],
      [0x2212, "minus"],
      [0x221a, "radic"],
      [0x221e, "infin"],
      [0x2248, "asymp"],
      [0x2260, "ne equiv"],
      [0x2264, "le ge"],
      [0x22, "quot"],
      [0x26, "amp apos"],
      [0x3c, "lt"],
      [0x3e, "gt"],
    ] as const
  ).flatMap(([from, names]) => names.split(" ").map((name, i): [string, string] => [name, String.fromCharCode(from + i)])),
);

/** A text of HTML with its letters written as references - `&deg;`, `&#176;`, `&#xB0;` - as those letters; a name not known, as it stands. */
function lettersOf(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(/&(?:#(?:[xX]([0-9a-fA-F]+)|(\d+));?|([a-zA-Z][a-zA-Z0-9]*);)/g, (all, hex?: string, decimal?: string, name?: string) => {
    if (name) return NAMED.get(name) ?? all;
    const code = parseInt(hex ?? decimal!, hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\ufffd";
  });
}

/** What a list of declarations - a `style`, or a rule's of a stylesheet - says of the four looks, of spaces, and whether it is seen. */
function lookSaid(declarations: string): Look {
  const look: Look = {};
  for (const one of declarations.split(";")) {
    const colon = one.indexOf(":");
    if (colon < 0) continue;
    const name = one.slice(0, colon).trim().toLowerCase();
    const said = one.slice(colon + 1).replace(/!\s*important\s*$/i, "").trim().toLowerCase();
    if (name === "font-weight") {
      if (/^(bold|bolder|[6-9]\d\d|1000)$/.test(said)) look.bold = true;
      else if (/^(normal|lighter|[1-5]\d\d)$/.test(said)) look.bold = false;
    } else if (name === "font-style") {
      if (/^(italic|oblique)/.test(said)) look.italic = true;
      else if (said === "normal") look.italic = false;
    } else if (name === "vertical-align") {
      if (said === "super") look.script = "sup";
      else if (said === "sub") look.script = "sub";
    } else if (name === "white-space") look.typed = /^(pre|pre-wrap|break-spaces)$/.test(said);
    else if ((name === "display" && said === "none") || (name === "mso-hide" && said === "all")) look.hidden = true;
  }
  return look;
}

/** A stylesheet without its comments: one that does not end takes the rest with it. */
function uncommented(sheet: string): string {
  const parts: string[] = [];
  for (let at = 0; ; ) {
    const from = sheet.indexOf("/*", at);
    parts.push(sheet.slice(at, from < 0 ? sheet.length : from));
    const to = from < 0 ? -1 : sheet.indexOf("*/", from + 2);
    if (to < 0) return parts.join(" ");
    at = to + 2;
  }
}

/** The rules of a stylesheet for an element, a class or an element of a class, put into `rules` by that name; any other is passed over. */
function rulesSaid(sheet: string, rules: Map<string, Look>): void {
  const css = uncommented(sheet.replace(/<!--|-->/g, " "));
  for (let at = 0; ; ) {
    const from = css.indexOf("{", at);
    const to = css.indexOf("}", from);
    if (from < 0 || to < 0) return;
    const look = lookSaid(css.slice(from + 1, to));
    if (Object.keys(look).length) {
      for (const one of css.slice(at, from).split(",")) {
        const name = one.trim();
        if (!/^(?:[a-z][a-z0-9]*)?(?:\.[\w-]+)?$/i.test(name) || !name) continue;
        const dot = name.indexOf(".");
        const key = dot < 0 ? name.toLowerCase() : name.slice(0, dot).toLowerCase() + name.slice(dot);
        rules.set(key, { ...rules.get(key), ...look });
      }
    }
    at = to + 1;
  }
}

/** The state of an element in one of state `had`, given what it says of itself, the later said over the earlier. */
function stateIn(had: State, tag: string, looks: readonly (Look | undefined)[]): State {
  // (what stands round a table is not said of its cells; and a cell's own level is where its words stand in it, not of them)
  const from: State = tag === "table" ? { ...PLAIN, hidden: had.hidden } : had;
  let { bold, italic, script, typed, hidden } = from;
  for (const l of looks) {
    if (!l) continue;
    bold = l.bold ?? bold;
    italic = l.italic ?? italic;
    script = l.script ?? script;
    typed = l.typed ?? typed;
    hidden = hidden || !!l.hidden;
  }
  if (TABLE_PARTS.has(tag)) script = undefined;
  if (UNSEEN.has(tag)) hidden = true;
  if (bold === from.bold && italic === from.italic && script === from.script && typed === from.typed && hidden === from.hidden) return from;
  const style = bold || italic || script ? { ...(bold ? { bold: true as const } : {}), ...(italic ? { italic: true as const } : {}), ...(script ? { script } : {}) } : undefined;
  return { bold, italic, script, typed, hidden, style };
}

const isSpace = (c: string) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";

/** A tag's parts read here: its name, what it says of itself, and where it ends - none, where it does not. */
type Tag = { name: string; said: Partial<Record<"style" | "class" | "colspan" | "rowspan", string>>; end: number };

/** The tag that begins at `from`, the first letter of its name. */
function tagAt(html: string, from: number): Tag | null {
  const n = html.length;
  let i = from;
  while (i < n && !isSpace(html[i]) && html[i] !== "/" && html[i] !== ">") i++;
  const tag: Tag = { name: html.slice(from, i).toLowerCase(), said: {}, end: n };
  for (;;) {
    while (i < n && (isSpace(html[i]) || html[i] === "/")) i++;
    if (i >= n) return null;
    if (html[i] === ">") return { ...tag, end: i + 1 };
    const at = i++;
    while (i < n && !isSpace(html[i]) && html[i] !== "/" && html[i] !== ">" && html[i] !== "=") i++;
    const name = html.slice(at, i).toLowerCase();
    while (i < n && isSpace(html[i])) i++;
    let value = "";
    if (html[i] === "=") {
      i++;
      while (i < n && isSpace(html[i])) i++;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const to = html.indexOf(quote, i + 1);
        if (to < 0) return null;
        value = html.slice(i + 1, to);
        i = to + 1;
      } else {
        const begins = i;
        while (i < n && !isSpace(html[i]) && html[i] !== ">") i++;
        value = html.slice(begins, i);
      }
    }
    if (name === "style" || name === "class" || name === "colspan" || name === "rowspan") tag.said[name] ??= lettersOf(value);
  }
}

/** How many places a cell is merged over, as `said`: one, where it says no number. */
function spanOf(said: string | undefined, most: number): number {
  const n = parseInt(said ?? "", 10);
  return n >= 1 ? Math.min(n, most) : 1;
}

/**
 * The table in `html`; none where it holds none, holds more than one, or has words beside it - those would be lost -, or is longer than is
 * read. A cell merged over others fills the first of its places, the others empty. With more than `most` places the table is counted, and
 * no cell of it given.
 */
export function htmlTable(html: string, most: number): HtmlTable | null {
  const n = html.length;
  if (n > MOST_HTML) return null;
  const rules = new Map<string, Look>();
  const looks = new Map<string, Look>();
  const open: { tag: string; state: State }[] = [];
  /** How many tables are open, one in another; how many were begun that stand in none; and whether there are words in no cell. */
  let [depth, tables, beside] = [0, 0, false];
  let cells: HtmlCell[] = [];
  let cell: (HtmlCell & { waits: Waits; typed: boolean }) | null = null;
  /** The row cells go in now, whether one of its own has begun it, and the next place in it. */
  let [row, begun, next] = [-1, false, 0];
  let [rows, columns, over] = [0, 0, false];
  /** Whether the rows that begin now are the table's head, and how many of its first are. */
  let [heading, head] = [false, 0];
  /** By column, the row a cell merged down from above no longer reaches. */
  let taken: number[] = [];

  const state = () => (open.length ? open[open.length - 1].state : PLAIN);

  /** The piece that was copied begins here: what came before is only what it stands in. */
  const beginHere = () => {
    [tables, beside, cells, taken, over] = [depth ? 1 : 0, false, [], [], false];
    [row, begun, next, rows, columns] = cell ? [0, true, 1, 1, 1] : [-1, false, 0, 0, 0];
    head = cell && heading ? 1 : 0;
    if (cell) cell = { row: 0, column: 0, text: "", styles: [], waits: null, typed: cell.typed };
  };

  const put = (c: string, style: WordsStyle | undefined) => {
    cell!.text += c;
    for (let k = 0; k < c.length; k++) cell!.styles.push(style);
  };
  /** Puts what waits, before a letter or a line break. */
  const putWaiting = (spaces: boolean) => {
    const waits = cell!.waits;
    cell!.waits = null;
    if (waits === "break") put(CELL_BREAK, undefined);
    else if (waits && spaces) put(" ", waits.style);
  };
  const say = (words: string) => {
    const st = state();
    if (st.hidden) return;
    if (!cell) {
      beside ||= /\S/.test(words);
      return;
    }
    if (over) return;
    for (const c of words) {
      if (c === "\0" || (st.typed && c === "\r")) continue;
      if (isSpace(c) && !st.typed) {
        // (spaces one after another are one, and none at a line's beginning)
        if (!cell.waits && cell.text && !cell.text.endsWith(CELL_BREAK)) cell.waits = { style: st.style };
        continue;
      }
      putWaiting(true);
      put(c === "\n" ? CELL_BREAK : isSpace(c) ? " " : c, st.style);
    }
  };
  /** A line ends here, if there is anything in it. */
  const lineEnds = () => {
    if (cell && cell.text && !cell.text.endsWith(CELL_BREAK)) cell.waits = "break";
  };

  /** What the end of an element does, said or not. */
  const ended = ({ tag, state: st }: { tag: string; state: State }) => {
    if (st.hidden) return;
    if (depth === 1 && CELLS.has(tag) && cell) {
      if (!over) {
        // (the spaces that only hold a place open, and a break with nothing after it, are none of its words)
        const from = cell.typed ? 0 : cell.text.length - cell.text.trimStart().length;
        const to = cell.typed ? cell.text.length : Math.max(from, cell.text.trimEnd().length);
        if (to > from) cells.push({ row: cell.row, column: cell.column, text: cell.text.slice(from, to), styles: cell.styles.slice(from, to) });
      }
      cell = null;
      return;
    }
    if (depth === 1 && tag === "tr") {
      // (a row with no cell of its own is one where cells from above reach into it)
      if (!begun && taken.some((to) => to > row + 1)) rows = ++row + 1;
      begun = false;
      return;
    }
    if (depth === 1 && tag === "thead") heading = false;
    if (tag === "table") depth--;
    if (BLOCKS.has(tag)) lineEnds();
  };
  const endFrom = (at: number) => {
    while (open.length > at) ended(open.pop()!);
  };
  /** Ends the nearest open element of `tags`, and all in it - of this table, and of this cell where it is no part of a table. */
  const endNearest = (tags: ReadonlySet<string>, part: boolean) => {
    for (let k = open.length - 1; k >= 0; k--) {
      if (tags.has(open[k].tag)) return endFrom(k);
      if (open[k].tag === "table" || (!part && CELLS.has(open[k].tag))) return;
    }
  };

  const beginCell = (tag: Tag, typed: boolean) => {
    if (!begun) [row, begun, next] = [row + 1, true, 0];
    while (taken[next] > row) next++;
    const column = next;
    const wide = spanOf(tag.said.colspan, WIDEST);
    next += wide;
    rows = row + 1;
    if (heading && head === row) head = rows;
    columns = Math.max(columns, column + 1);
    over ||= rows * columns > most;
    cell = { row, column, text: "", styles: [], waits: null, typed };
    if (over) {
      cells = [];
      return;
    }
    const tall = /^\s*0+\s*$/.test(tag.said.rowspan ?? "") ? TALLEST : spanOf(tag.said.rowspan, TALLEST);
    if (tall > 1) for (let k = column; k < next; k++) taken[k] = row + tall;
  };

  /** What an element begun does; whether it may be read on. */
  const begins = (tag: Tag): boolean => {
    const { name } = tag;
    if (CELLS.has(name)) endNearest(CELLS, true);
    else if (ROWS.has(name)) endNearest(ROWS, true);
    else if (GROUPS.has(name)) endNearest(GROUPS, true);
    else if (name === "p" || name === "li") endNearest(new Set([name]), false);
    else if (name === "table" && depth && !cell) endNearest(new Set(["table"]), true);
    const classes = tag.said.class?.split(/\s+/).filter(Boolean) ?? [];
    let own: Look | undefined;
    if (tag.said.style) {
      own = looks.get(tag.said.style);
      if (!own) looks.set(tag.said.style, (own = lookSaid(tag.said.style)));
    }
    const st = stateIn(state(), name, [LOOKS.get(name), rules.get(name), ...classes.flatMap((c) => [rules.get(`.${c}`), rules.get(`${name}.${c}`)]), own]);
    if (!st.hidden) {
      if (name === "br") {
        if (cell && !over) {
          putWaiting(false);
          put(CELL_BREAK, st.style);
        }
      } else if (name === "thead" && depth === 1) heading = true;
      else if (ROWS.has(name) && depth === 1) begun = false;
      else if (CELLS.has(name) && depth === 1) beginCell(tag, st.typed);
      else if (CELLS.has(name) && cell && depth > 1) {
        if (cell.text && !cell.waits && !cell.text.endsWith(CELL_BREAK)) cell.waits = { style: undefined };
      } else if (BLOCKS.has(name)) lineEnds();
      if (name === "table" && depth++ === 0) {
        tables++;
        [row, begun, next, taken, heading, head] = [-1, false, 0, [], false, 0];
      }
    }
    if (!EMPTY.has(name)) open.push({ tag: name, state: st });
    return open.length <= DEEPEST;
  };

  for (let i = 0; i < n; ) {
    const lt = html.indexOf("<", i);
    if (lt !== i) say(lettersOf(html.slice(i, lt < 0 ? n : lt)));
    if (lt < 0) break;
    const c = html[lt + 1] ?? "";
    if (html.startsWith("<!--", lt)) {
      const to = html.indexOf("-->", lt + 2);
      if (to < 0) break;
      const said = html.slice(lt + 4, Math.max(lt + 4, to)).trim();
      if (said === "StartFragment") beginHere();
      else if (said === "EndFragment") break;
      i = to + 3;
    } else if (/[a-zA-Z]/.test(c)) {
      const tag = tagAt(html, lt + 1);
      if (!tag) break;
      i = tag.end;
      if (RAW.has(tag.name)) {
        const end = new RegExp(`</${tag.name}`, "gi");
        end.lastIndex = i;
        const to = end.exec(html)?.index ?? n;
        if (tag.name === "style") rulesSaid(html.slice(i, to), rules);
        i = to;
      } else if (!begins(tag)) return null;
    } else if (c === "/" || c === "!" || c === "?") {
      const to = html.indexOf(">", lt);
      if (to < 0) break;
      const name = c === "/" ? (/^[a-zA-Z][^\s/>]*/.exec(html.slice(lt + 2, Math.min(to, lt + 40)))?.[0].toLowerCase() ?? "") : "";
      if (name) endNearest(new Set([name]), TABLE_PARTS.has(name));
      i = to + 1;
    } else {
      say("<");
      i = lt + 1;
    }
  }
  endFrom(0);
  return tables === 1 && !beside && rows > 0 ? { rows, columns, cells: rows * columns > most ? [] : cells, ...(head && head < rows ? { head } : {}) } : null;
}
