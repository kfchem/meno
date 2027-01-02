/** A steroid's kept name, with its groups, esters and salts, said as the semisystematic name it stands for (3S-4.3, 3S-4.9): the text the reader then reads. */
import { CHANGES_PARENT, ESTER_WORDS, GROUPS, INVERTED, MANY, OLDER_SPELLING, PLACED_ESTER, STEROID_ACIDS, STEROID_NAMES, STERYLS, type SteroidName } from "./table/steroidNames";
import { TAKEN_OUT } from "./table/stereoparents";

const longest = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).map((w) => w.replace(/[()]/g, "\\$&")).join("|");
const SIDE = "(?:alpha|beta)";
const NAMES = new RegExp(`^(\\S*?)(${longest(STEROID_NAMES)})(?: (.+))?$`);
const ACIDS = new RegExp(`^((?:\\S+ )*?)(\\S*?)(${longest(STEROID_ACIDS)})(ic acid(?: .+)?|ate)$`);
const STERYL_WORDS = new RegExp(`(^|[ (\\[-])(${longest(STERYLS)})(?![a-z])`, "g");
const INVERT = new RegExp(`^(\\d+)-${INVERTED}-?`);
const LESS = new RegExp(`^(\\d+(?:,\\d+)*-(?:di|tri)?${TAKEN_OUT})-?`);
/** "3-O-acetyl", "17-O-methyl": the group on the oxygen at a place. */
const ON_OXYGEN = /^(\d+)-o-(\((?:[^()]+)\)|[a-z]+yl)-?/;

/** Groups on a place, outside brackets: "11alpha-hydroxy", "3,7-dimethoxy", "3-acetoxy". */
const ON_PLACE = /(\d+[a-z]*(?:,\d+[a-z]*)*)-[a-z]*oxy(?![a-z]*(?:phenyl|ethyl|propyl|butyl))/g;
/** "3-sulfo" where the steroid has its hydroxy group: the carbon has no room, and the ester of sulfuric acid is meant. */
const SULFO = new RegExp(`^(\\d+)${SIDE}?-${GROUPS.acid}-?`);

const PUT_ON = new RegExp(`(?<=^|-)(\\d+${SIDE}?)-${GROUPS.oh}(?:-|$)`, "g");

const group = (places: readonly string[], word: string) => (places.length ? `${places.join(",")}-${MANY[places.length]}${word}-` : "");
const number = (place: string) => String(parseInt(place, 10));

/** A place that has a hydroxy group by the kept name itself, where the name puts another group on oxygen. */
type Taken = { taken: string; of: string };

/** The semisystematic name of a name with a kept one in it; null where it has none, or none that is read; "unclear" where it leaves open where an ester is. */
export function steroidSaid(typed: string): string | "unclear" | Taken | null {
  const low = typed.trim().toLowerCase().replace(/\u03b1/g, "alpha").replace(/\u03b2/g, "beta").replace(/\s+/g, " ").replace(...OLDER_SPELLING).replace(/\b(estradiol) (?=17-?(?:alpha|beta)$)/, "$1-");
  const name = NAMES.exec(low);
  if (name) return taken(STEROID_NAMES[name[2]], name[1], name[2]) ?? said(STEROID_NAMES[name[2]], name[1], name[3] ?? null);
  const acid = ACIDS.exec(low);
  if (acid) {
    const full = taken(STEROID_ACIDS[acid[3]], acid[2], acid[3] + acid[4]);
    if (full) return full;
    const of = said(STEROID_ACIDS[acid[3]], acid[2], null, acid[4]);
    return of && acid[1] + of;
  }
  const sterol = (word: string) => said(STEROID_NAMES[STERYLS[word]], "", "")!;
  const as = low.replace(STERYL_WORDS, (_, before: string, word: string, at: number) => before + (at || before ? `(${sterol(word)})` : sterol(word)));
  return as === low ? null : as;
}

/** Two hydroxy groups on one carbon are a ketone's hydrate, which no such name means: "11alpha-hydroxycorticosterone" has its epimer or nothing in mind. */
function taken(of: SteroidName, before: string, word: string): Taken | null {
  let outside = before;
  while (/\([^()]*\)|\[[^[\]]*\]/.test(outside)) outside = outside.replace(/\([^()]*\)|\[[^[\]]*\]/g, "");
  for (const [, places] of outside.matchAll(ON_PLACE)) {
    const at = places.split(",").map(number).find((p) => of.hydroxy.some((h) => number(h) === p));
    if (at) return { taken: at, of: word };
  }
  return null;
}

const SIDE_AT_5 = /\b5-?(?:alpha|beta)-$/;
/** `ester`: the words after the name, "" for the group at its one OH; `end`: an acid's ending. */
function said(of: SteroidName, typedBefore: string, ester: string | null, end?: string): string | "unclear" | null {
  // (the side at 5 said again before the word, or the other one said, stands for the word's own: "5alpha-campestanol")
  const side = of.before && SIDE_AT_5.test(of.before) ? SIDE_AT_5.exec(typedBefore) : null;
  let [before, hydroxy, less, onOxygen] = [side ? typedBefore.slice(0, side.index) : typedBefore, [...of.hydroxy], "", ""];
  for (;;) {
    const invert = INVERT.exec(before);
    const nor = LESS.exec(before);
    const on = ON_OXYGEN.exec(before);
    const sulfo = SULFO.exec(before);
    const m = invert ?? nor ?? on ?? (sulfo && hydroxy.some((h) => number(h) === sulfo[1]) ? sulfo : null);
    if (!m) break;
    const at = !nor ? hydroxy.findIndex((h) => number(h) === m[1]) : -1;
    if (invert) {
      if (at < 0 || !new RegExp(SIDE).test(hydroxy[at])) return null;
      hydroxy[at] = hydroxy[at].replace(new RegExp(SIDE), (s) => (s === "alpha" ? "beta" : "alpha"));
    } else if (nor) less += `${nor[1]}`;
    else {
      if (at < 0) return null;
      onOxygen += `${hydroxy[at]}-(${m === on ? m[2].replace(/^\((.*)\)$/, "$1") : GROUPS.acid}oxy)-`;
      hydroxy = hydroxy.filter((_, i) => i !== at);
    }
    before = before.slice(m[0].length);
  }
  // (an OH the name puts on is one the ester can be of: "17alpha-hydroxyprogesterone caproate")
  if (ester) before = before.replace(PUT_ON, (_, place: string) => (hydroxy.push(place), ""));
  if (before && (!/^[\d(]/.test(before) || CHANGES_PARENT.test(before))) return null;
  if (of.lead && (less || (before && !of.takes?.test(before)))) return null;
  const groups = before ? `${before.replace(/-$/, "")}-` : "";
  const made = (left: readonly string[], tail: string) => `${of.lead ?? ""}${groups}${onOxygen}${group(left, GROUPS.oh)}${group(of.oxo ?? [], GROUPS.o)}${side?.[0] ?? of.before ?? ""}${less}${of.parent}${tail}`;
  if (end) return made(hydroxy, end);
  if (ester == null) return made(hydroxy, /an$|en$/.test(of.parent) && !/^spiro/.test(of.parent) ? "e" : "");
  const words = /^(?:(\d+)(?:alpha|beta)?-)?(di|tri)?(?=.)([a-z0-9,()' -]*(?:ate|ite))$/.exec(ester);
  if (ester && (!words || / \d/.test(ester))) return null;
  let at = hydroxy;
  if (words?.[1]) at = hydroxy.filter((h) => number(h) === words[1]);
  else if (words?.[2] && MANY[hydroxy.length] !== words[2]) return "unclear";
  else if (!words?.[2] && hydroxy.length > 1) at = ester === PLACED_ESTER && of.acetate ? [of.acetate] : [];
  if (!at.length) return "unclear";
  const many = words?.[1] && words[2] ? null : at.length;
  if (!many) return null;
  const tail = many > 1 ? `e-${at.join(",")}-${MANY[many]}yl` : `-${at[0]}-yl`;
  return made(hydroxy.filter((h) => !at.includes(h)), tail) + (ester ? ` ${words?.[2] ?? ""}${ESTER_WORDS[words![3]] ?? words![3]}` : "");
}
