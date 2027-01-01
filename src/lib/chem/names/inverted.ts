/**
 * A name of an index, turned round so that its parent comes first: "benzoic acid, 4-methyl-, ethyl ester", "propanoic acid, 2-hydroxy-, (S)-".
 * After the parent, each behind a comma and a space: the groups on it, which end in a hyphen; what is made of it (an ester, a salt, a hydrochloride, an oxime);
 * its configuration. The parts are put back in front of the parent and the name so made is read as any other. Anything else with commas is no such name: null.
 */
import { identity, type IdentityInput } from "../identity";
import { partsOf } from "../perception/parts";
import type { NameRead, Reading } from "./read";
import * as say from "./refusals";
import { chargeOf } from "./salts";
import { ACID_TO_ION, BY_ANION, EDITIONS, ESTER, GREEK_BETWEEN_DOTS, HANDS_ALONE, LEFT, MADE_OF, SALT, TIMES_THE_PARENT } from "./table/inverted";
import { textOf, Words } from "./words";

type Parts = { parent: string; groups: string[]; hands: string[]; made: { word: string; ratio: number[] | null }[] };

/** The text at its commas with a space outside brackets. */
function atCommas(text: string): string[] {
  const out: string[] = [];
  let [depth, from] = [0, 0];
  for (let i = 0; i < text.length; i++) {
    if ("([{".includes(text[i])) depth++;
    else if (")]}".includes(text[i])) depth--;
    else if (text[i] === "," && text[i + 1] === " " && !depth) {
      out.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  return [...out, text.slice(from).trim()];
}

function cut(name: string): Parts | null {
  const [parent, ...rest] = atCommas(name.replace(EDITIONS, "").replace(GREEK_BETWEEN_DOTS, "$1"));
  if (!rest.length || !/[a-z]{3}/i.test(parent)) return null;
  const parts: Parts = { parent: parent.replace(/^[A-Z](?=[a-z]{2})/, (c) => c.toLowerCase()), groups: [], hands: [], made: [] };
  for (const part of rest) {
    const [, word, a, b] = /^(.*?)(?: \((\d+):(\d+)\))?$/.exec(part)!;
    if (HANDS_ALONE.test(part)) parts.hands.push(part);
    else if (part.endsWith("-")) {
      if (parts.made.length) return null;
      parts.groups.push(part.slice(0, -1));
    } else if (new RegExp(` (?:${ESTER}|${SALT})$`, "i").test(word) || MADE_OF.test(word) || (BY_ANION.test(word) && (a || parts.groups.length || /^\d/.test(word)))) {
      // (an anion's word alone after a comma is as well the next of a list: "calcium, phosphate")
      parts.made.push({ word, ratio: a ? [Number(a), Number(b)] : null });
    } else return null;
  }
  return parts;
}

/** The parent with the groups in front of it, each way it may be written, the plain one first. */
function joined(groups: string, parent: string): string[] {
  if (!groups) return [parent];
  if (TIMES_THE_PARENT.test(groups)) return [`${groups}(${parent})`];
  // (a place, a hand or a letter before the parent's own word keeps its hyphen, and so does what is only that: "gamma-", "m-")
  return /^(?:[^a-z]|[a-z]{1,5}-)/i.test(parent) ? [`${groups}-${parent}`] : [`${groups}${parent}`, `${groups}-${parent}`];
}

const alcohol = ({ atoms, bonds }: IdentityInput): boolean => {
  const near = (i: number) => bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  return atoms.some((a, i) => a.el === "O" && a.hs === 1 && near(i).every(({ to }) => atoms[to].el === "C" && !near(to).some((n) => atoms[n.to].el === "O" && n.order === 2)));
};

/** One way to put the groups and what is made of the compound back: the names to ask, and what has to be true of an answer. */
function put(parts: Parts, groups: string): { names: string[]; fits: (r: Reading) => boolean } {
  const [first, ...more] = parts.made;
  const after = more.map((m) => ` ${m.word}`).join("");
  const hands = parts.hands.join("");
  // (small letters of a name typed all in small ones are R, S, E and Z where r and s, which only a few centres have, cannot be: P-91.2.1.1)
  const large = hands.replace(/\([^()]*\)/g, (b) => (/alpha|beta/i.test(b) ? b : b.toUpperCase()));
  const whole = [...new Set([hands, large])].flatMap((h) => joined(groups, parts.parent).map((w) => h + w));
  if (!first) return { names: whole, fits: () => true };
  const of = new RegExp(` (${ESTER}|${SALT})$`, "i").exec(first.word);
  const ending = of && ACID_TO_ION.find(([acid]) => acid.test(parts.parent));
  const before = of ? first.word.slice(0, of.index) : "";
  const ester = of?.[1].toLowerCase() === ESTER;
  const number = new Words(textOf(before)).times(0).filter((t) => t.end < before.length);
  const many = /^mono/i.test(before) ? 1 : number.length ? Math.max(...number.map((t) => t.n)) : null;
  // ("phosphoric acid, monosodium salt": what the metal leaves of the acid's hydrogen is said)
  const left = ester || many == null ? [""] : ["", ...LEFT];
  const ions = ending ? left.flatMap((h) => whole.map((w) => `${before.replace(/^mono/i, "")} ${h}${w.replace(...ending)}${after}`)) : [];
  const names = !of || ester ? [...whole.map((w) => `${w} ${first.word}${after}`), ...ions] : ions;
  return {
    names,
    fits: ({ input }) => {
      const alone = partsOf(input).map((p) => p.own);
      const pieces = alone.map((m) => identity(m).text);
      if (of && (chargeOf(input) || (ester && !more.length ? pieces.length > 1 : pieces.length < 2))) return false;
      if (of && !ester && many != null && alone.filter((m) => chargeOf(m) > 0).length !== many) return false;
      // (an acid's word after a base with a hydroxy group is its salt's or its ester's, and only a place or the numbers of both say which)
      if (!first.ratio && !of && !MADE_OF.test(first.word) && pieces.length > 1 && alcohol(input)) return false;
      if (!first.ratio) return true;
      const each = [...new Set(pieces)].map((p) => pieces.filter((q) => q === p).length);
      return each.sort().join() === [...first.ratio].sort().join();
    },
  };
}

/** The one compound such a name is of, or why it is none that can be told; null where it is no such name. */
export function invertedRead(name: string, read: (text: string) => NameRead): NameRead | null {
  const parts = cut(name);
  if (!parts) return null;
  const stopped = (said: string): NameRead => ({ stopped: { said, at: 0, to: name.length } });
  const { groups } = parts;
  const ways = groups.length > 2 ? [] : groups.length === 2 ? [groups.join("-"), [groups[1], groups[0]].join("-")] : [groups.join("")];
  let found: { name: string; readings: Reading[] } | null = null;
  let why: string | null = null;
  let unfit = false;
  for (const way of ways) {
    const { names, fits } = put(parts, way);
    for (const text of names) {
      const r = read(text);
      if ("stopped" in r) {
        why = why ?? r.stopped.said;
        continue;
      }
      const readings = r.readings.filter(fits);
      unfit = unfit || !readings.length;
      if (!readings.length) continue;
      // (put back in two ways that are two compounds, it says neither)
      if (found && found.readings[0].identity !== readings[0].identity) return stopped(say.twoWaysBack(found.name, text));
      found = found ?? { name: text, readings };
      break;
    }
  }
  return found ? { readings: found.readings } : stopped(unfit || !why ? say.notPutBack(name) : why);
}
