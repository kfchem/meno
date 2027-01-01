/**
 * What text a plugin that looks names up takes (docs/PLUGINS.md, *Roles*:
 * `accepts`, the names role's): declared in its manifest, as data, so that
 * Meno asks each plugin only what it takes, and asks every one that takes
 * it. Two things may be declared, either or both:
 *
 * - `characters`: the kinds of character its names are written in, from
 *   Meno's list (`CHARACTER_KINDS`) - and, with them, `alongside`: kinds
 *   they may hold besides, none of which alone makes a name its. A text
 *   fits where each of its letters and digits is of a kind of either list -
 *   spaces, punctuation and symbols aside, which any name may hold - and
 *   one at least is of a kind of `characters`. So a plugin of Japanese
 *   names takes kana and kanji, Latin letters and digits alongside: ビタミンC
 *   and 2-ブタノール are its, aspirin is not.
 * - `pattern`: the form the whole text has - a CAS number's, say,
 *   `\d{2,7}-\d{2}-\d` - in a small part of the syntax of regular
 *   expressions: characters, classes and how many of each, no groups and
 *   no choice (`|`). Meno matches it itself, in time that grows only with
 *   the text: it is tested as the text is typed, and a pattern that could
 *   take long would hold the page up (lib/plugins/manifest, of marks).
 *
 * Declared both, a text fits where it fits both. Declared neither - no
 * `accepts` - every name is the plugin's, as before any plugin declared
 * anything. Plain, to be tested without a page.
 */

/** The kinds of character a plugin may say its names are written in, each with its name as Settings says it. */
export const CHARACTER_KINDS = {
  latin: "Latin letters",
  greek: "Greek letters",
  cyrillic: "Cyrillic letters",
  digits: "digits",
  kana: "kana",
  kanji: "kanji",
  hangul: "Hangul",
} as const;

export type CharacterKind = keyof typeof CHARACTER_KINDS;

const isKind = (v: unknown): v is CharacterKind => typeof v === "string" && Object.prototype.hasOwnProperty.call(CHARACTER_KINDS, v);

/** What a plugin says it takes: the kinds of character its names are written in (with those they may hold besides), the form the whole text has, or both. */
export type AcceptsDecl = { characters?: CharacterKind[]; alongside?: CharacterKind[]; pattern?: string };

/** The longest pattern taken. */
export const PATTERN_MOST = 200;

/** Each letter or digit's kind, tried in this order; one of none of them is of a kind no plugin can declare. */
const KINDS: readonly [CharacterKind, RegExp][] = [
  ["digits", /^[0-9]$/u],
  ["kana", /^[\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]$/u],
  ["kanji", /^\p{Script_Extensions=Han}$/u],
  ["latin", /^\p{Script=Latin}$/u],
  ["greek", /^\p{Script=Greek}$/u],
  ["cyrillic", /^\p{Script=Cyrillic}$/u],
  ["hangul", /^\p{Script_Extensions=Hangul}$/u],
];
const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;

/**
 * The kinds of character a text's letters and digits are, and whether any
 * is of none of them (`other`). Each is judged in its compatibility form
 * (NFKC): a full-width Ａ is a Latin letter, a full-width ５ or a ² a digit,
 * a half-width ｱ kana, µ the Greek mu. Spaces, punctuation (a hyphen, a
 * comma, brackets, the Japanese ・), symbols and marks are of no kind: any
 * name may hold them. The long-vowel mark ー is kana, 々 kanji.
 */
export function characterKindsOf(text: string): { kinds: Set<CharacterKind>; other: boolean } {
  const kinds = new Set<CharacterKind>();
  let other = false;
  for (const ch of text.normalize("NFKC")) {
    if (!LETTER_OR_DIGIT.test(ch)) continue;
    const kind = KINDS.find(([, re]) => re.test(ch))?.[0];
    if (kind) kinds.add(kind);
    else other = true;
  }
  return { kinds, other };
}

/** One part of a pattern: a character of a set, from `least` to `most` times. */
type Item = { fits: (ch: string) => boolean; least: number; most: number };

/** The most a part of a pattern may say it repeats. */
const REPEAT_MOST = 1000;

/** The characters `\d` and `\s` stand for. */
const DIGIT = (ch: string) => ch >= "0" && ch <= "9";
const SPACE = (ch: string) => /^\s$/u.test(ch);
/** What `.` does not stand for, as in the browser's own engine: the ends of lines. */
const LINE_END = new Set(["\n", "\r", "\u2028", "\u2029"]);
/** What a backslash may stand before as itself. */
const ESCAPED = new Set([..."\\[](){}.*+?|^$-/"]);

/**
 * A pattern read (`AcceptsDecl.pattern`): its parts in order - each a
 * character (`a`, `\-` for one of `\[](){}.*+?|^$-/`), a class (`[A-Z0-9]`,
 * `[^.]`, ranges, `\d` and `\s` inside), `\d` (a digit 0-9), `\s` (a
 * space) or `.` (any character but a line's end), and after it how many: `?`, `*`, `+`,
 * `{n}`, `{n,}` or `{n,m}`, at most 1000. Null where it is anything else -
 * a group, a choice (`|`), an anchor, a lazy `?` - or longer than
 * PATTERN_MOST: then it is no pattern Meno takes.
 */
export function patternRead(pattern: string): Item[] | null {
  if (!pattern.length || pattern.length > PATTERN_MOST) return null;
  const cs = Array.from(pattern);
  const items: Item[] = [];
  let i = 0;
  /** A character after a backslash, in or out of a class: what it stands for; null where it is no escape taken. */
  const escape = (ch: string | undefined): ((c: string) => boolean) | null => {
    if (ch === "d") return DIGIT;
    if (ch === "s") return SPACE;
    if (ch !== undefined && ESCAPED.has(ch)) return (c) => c === ch;
    return null;
  };
  while (i < cs.length) {
    const ch = cs[i];
    let fits: ((c: string) => boolean) | null;
    if (ch === "\\") {
      fits = escape(cs[i + 1]);
      i += 2;
    } else if (ch === "[") {
      const read = classRead(cs, i + 1, escape);
      if (!read) return null;
      fits = read.fits;
      i = read.next;
    } else if (ch === ".") {
      fits = (c) => !LINE_END.has(c);
      i += 1;
    } else if ("](){}*+?|^$".includes(ch)) {
      return null;
    } else {
      fits = (c) => c === ch;
      i += 1;
    }
    if (!fits) return null;
    const many = repeatRead(cs, i);
    if (!many) return null;
    items.push({ fits, least: many.least, most: many.most });
    i = many.next;
  }
  return items;
}

/** A class's characters, from just after its `[`: what it holds, and where the pattern goes on; null where it does not close or holds what is not taken. */
function classRead(cs: readonly string[], from: number, escape: (ch: string | undefined) => ((c: string) => boolean) | null): { fits: (c: string) => boolean; next: number } | null {
  let i = from;
  const not = cs[i] === "^";
  if (not) i += 1;
  const parts: ((c: string) => boolean)[] = [];
  /** One character of the class as itself, or null where it stands for a set (`\d`) or is none. */
  const single = (): { ch: string | null; fits: (c: string) => boolean } | null => {
    if (cs[i] === "\\") {
      const at = cs[i + 1];
      const fits = escape(at);
      i += 2;
      if (!fits) return null;
      return { ch: at === "d" || at === "s" ? null : at, fits };
    }
    const ch = cs[i];
    if (ch === undefined || ch === "[") return null;
    i += 1;
    return { ch, fits: (c) => c === ch };
  };
  while (i < cs.length && cs[i] !== "]") {
    const first = single();
    if (!first) return null;
    // (a range, its ends single characters, the first not after the last: a hyphen first or last is itself)
    if (cs[i] === "-" && cs[i + 1] !== undefined && cs[i + 1] !== "]") {
      i += 1;
      const last = single();
      if (!last || first.ch === null || last.ch === null) return null;
      const lo = first.ch.codePointAt(0)!;
      const hi = last.ch.codePointAt(0)!;
      if (lo > hi) return null;
      parts.push((c) => c.codePointAt(0)! >= lo && c.codePointAt(0)! <= hi);
    } else parts.push(first.fits);
  }
  if (cs[i] !== "]" || !parts.length) return null;
  return { fits: (c) => parts.some((p) => p(c)) !== not, next: i + 1 };
}

/** How many times a part may come, from where its quantifier would stand: once where none does; null where one is not as taken. */
function repeatRead(cs: readonly string[], from: number): { least: number; most: number; next: number } | null {
  const ch = cs[from];
  const plain = (least: number, most: number, next: number) => (cs[next] === "?" || cs[next] === "+" || cs[next] === "*" || cs[next] === "{" ? null : { least, most, next });
  if (ch === "?") return plain(0, 1, from + 1);
  if (ch === "*") return plain(0, REPEAT_MOST, from + 1);
  if (ch === "+") return plain(1, REPEAT_MOST, from + 1);
  if (ch !== "{") return { least: 1, most: 1, next: from };
  const close = cs.indexOf("}", from);
  if (close < 0) return null;
  const m = /^(\d{1,4})(,(\d{0,4}))?$/.exec(cs.slice(from + 1, close).join(""));
  if (!m) return null;
  const least = Number(m[1]);
  const most = m[2] === undefined ? least : m[3] === "" ? REPEAT_MOST : Number(m[3]);
  if (most < least || most > REPEAT_MOST || most === 0) return null;
  return plain(least, most, close + 1);
}

/**
 * Whether a whole text has a pattern's form (`patternRead`): matched by
 * the places each part can end at, part by part - in time that grows with
 * the text times the parts, never more.
 */
export function patternFits(items: readonly Item[], text: string): boolean {
  const cs = Array.from(text);
  const n = cs.length;
  let at = new Uint8Array(n + 1);
  at[0] = 1;
  for (const item of items) {
    // (how many characters from each place the part's set holds, in a row)
    const run = new Uint32Array(n + 1);
    for (let p = n - 1; p >= 0; p--) run[p] = item.fits(cs[p]) ? run[p + 1] + 1 : 0;
    // (each place reached, and from it every end the part can have: as a difference, summed once)
    const ends = new Int32Array(n + 2);
    for (let p = 0; p <= n; p++) {
      if (!at[p]) continue;
      const far = Math.min(item.most, run[p]);
      if (far < item.least) continue;
      ends[p + item.least] += 1;
      ends[p + far + 1] -= 1;
    }
    const next = new Uint8Array(n + 1);
    let open = 0;
    for (let q = 0; q <= n; q++) {
      open += ends[q];
      if (open > 0) next[q] = 1;
    }
    at = next;
  }
  return at[n] === 1;
}

/** Patterns read, by their text: each read once. */
const readPatterns = new Map<string, Item[] | null>();
const patternOf = (pattern: string) => {
  if (!readPatterns.has(pattern)) readPatterns.set(pattern, patternRead(pattern));
  return readPatterns.get(pattern)!;
};

/** A list of kinds as a manifest gives it: 1 to 20 strings, those this Meno knows kept; null where it is not such a list. */
function kindsOf(v: unknown): CharacterKind[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 20 || !v.every((c) => typeof c === "string")) return null;
  return [...new Set(v.filter(isKind))];
}

/**
 * A plugin's `accepts` as Meno takes it, or null where it is amiss: an
 * object with `characters` - a list of 1 to 20 kinds, each a string, and
 * with it, if it likes, `alongside`, another - or `pattern` - one Meno
 * reads (`patternRead`) - or both. A kind this Meno does not know (a later
 * Meno's) is left out, never taken as any kind: a declaration none of
 * whose `characters` it knows fits nothing.
 */
export function acceptsOf(v: unknown): AcceptsDecl | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  const out: AcceptsDecl = {};
  if (r.characters !== undefined) {
    const kinds = kindsOf(r.characters);
    if (!kinds) return null;
    out.characters = kinds;
  }
  if (r.alongside !== undefined) {
    const kinds = kindsOf(r.alongside);
    if (!kinds || !out.characters) return null;
    const more = kinds.filter((k) => !out.characters!.includes(k));
    if (more.length) out.alongside = more;
  }
  if (r.pattern !== undefined) {
    if (typeof r.pattern !== "string" || !patternOf(r.pattern)) return null;
    out.pattern = r.pattern;
  }
  return out.characters || out.pattern !== undefined ? out : null;
}

/**
 * Whether a plugin that says it takes `accepts` is asked a text: its
 * letters and digits each of a kind declared - of `characters` or of
 * `alongside` - one at least of `characters`, and none of a kind it does
 * not know; the whole of it of the pattern's form. A plugin that declares
 * nothing (`accepts` none) is asked every text; no plugin is asked an
 * empty one. The text is taken as sent: its ends' spaces aside.
 */
export function fits(text: string, accepts: AcceptsDecl | undefined): boolean {
  const t = text.trim();
  if (!t) return false;
  if (!accepts) return true;
  if (accepts.characters) {
    const { kinds, other } = characterKindsOf(t);
    const may = [...accepts.characters, ...(accepts.alongside ?? [])];
    if (other || [...kinds].some((k) => !may.includes(k)) || ![...kinds].some((k) => accepts.characters!.includes(k))) return false;
  }
  if (accepts.pattern !== undefined) {
    const items = patternOf(accepts.pattern);
    if (!items || !patternFits(items, t)) return false;
  }
  return true;
}

/** Names in words: "a", "a and b", "a, b and c". */
const listSaid = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Names in words, the last after "or": "a", "a or b", "a, b or c". */
const orSaid = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`);

/**
 * What a plugin takes, in words, as Settings says it: "Any name"; "Names
 * in Latin letters, Greek letters and digits"; "Names with kana or kanji,
 * and perhaps Latin letters or digits"; with a pattern, "of a form of its
 * own" - the pattern itself is the plugin's, not shown.
 */
export function acceptsSaid(accepts: AcceptsDecl | undefined): string {
  if (!accepts) return "Any name";
  const form = accepts.pattern !== undefined ? "of a form of its own" : "";
  if (!accepts.characters) return `Names ${form}`;
  if (!accepts.characters.length) return "None: its names are in characters this Meno does not know";
  const said = (ks: readonly CharacterKind[]) => ks.map((k) => CHARACTER_KINDS[k]);
  const kinds = accepts.alongside ? `with ${orSaid(said(accepts.characters))}, and perhaps ${orSaid(said(accepts.alongside))}` : `in ${listSaid(said(accepts.characters))}`;
  return `Names ${kinds}${form ? `, ${form}` : ""}`;
}

/**
 * The plugins that fill a role each asked what it takes (`can`, in Meno's order), as their rows under it in Settings say them: each by
 * its name, what it takes in words, and "Not added" where it is not (`away`: taken away, or being taken away).
 */
export function takersSaid(
  role: string,
  can: readonly { id: string; name: string; roleAccepts?: Readonly<Partial<Record<string, AcceptsDecl>>> }[],
  away: (id: string) => boolean,
): { id: string; name: string; takes: string }[] {
  return can.map((p) => ({ id: p.id, name: p.name, takes: [acceptsSaid(p.roleAccepts?.[role]), ...(away(p.id) ? ["Not added"] : [])].join(" \u00b7 ") }));
}
