/**
 * Primes on the places of a group in brackets, "1-(4'-hydroxyphenyl)ethanol": older names keep the group's numbers apart from the parent's so, where the
 * rules have them plain in its brackets (P-14.3.1, P-16.5.1.1). They are read without them where every number the group itself has is primed alike and the
 * group is none with them, and there are no more of them than the name has parts to keep apart: in "(4'-chloro[1,1'-biphenyl]-4-yl)" they are the second ring's.
 */
import type { NameRead } from "./read";

const PRIMES = "['\u2032\u2019]";
const NUMBER = new RegExp(`(?<![a-z^\\d])\\d+(${PRIMES}*)`, "gi");
/** Letters of the configuration, which go with the numbers of what they stand in. */
const HANDS = new RegExp(`^(?:\\d+${PRIMES}*[RSEZ],?)+$`, "i");
/** What has a second set of numbers in itself. */
const OWN_PRIMES = /bi(?:phenyl|pyrid|thio|naph|indol|cyclo)|ter(?:phenyl|pyrid|thio)|spiro|osin|idin-?\d*'?-?yl.*os|nucleo|adenyl|stilben|azobenz|chalcon|flav/i;

/** The brackets of a name, those inside others first. */
function brackets(name: string): [number, number][] {
  const open: number[] = [];
  const all: [number, number][] = [];
  [...name].forEach((c, i) => {
    if ("([{".includes(c)) open.push(i);
    else if (")]}".includes(c) && open.length) all.push([open.pop()!, i]);
  });
  return all;
}

/** The numbers said at the level of `group` itself, those of its hands with them, and where brackets inside it begin and end. */
function ownNumbers(group: string): { numbers: RegExpMatchArray[]; own: (at: number) => boolean } {
  const inner = brackets(group).filter(([a, b]) => !HANDS.test(group.slice(a + 1, b)));
  const own = (at: number) => !inner.some(([a, b]) => a < at && at < b);
  return { numbers: [...group.matchAll(NUMBER)].filter((m) => own(m.index!)), own };
}
/** The most primes that keep the numbers of a name's parts apart: as many as it has groups in brackets, and one more for a parent with two sets of its own or a group without brackets. */
const most = (name: string) => brackets(name).filter(([a, b]) => !HANDS.test(name.slice(a + 1, b))).length + 1;

/** `group` without the primes of its own numbers, where all of them have the same and no more than `many`; null where it has none such. */
function unprimed(group: string, many: number): string | null {
  const { numbers, own } = ownNumbers(group);
  const primes = numbers[0]?.[1];
  if (!primes || primes.length > many || numbers.some((m) => m[1] !== primes) || OWN_PRIMES.test(group)) return null;
  return group.replace(NUMBER, (m, its: string, at: number) => (own(at) ? m.slice(0, m.length - its.length) : m));
}

/** What is said on a parent without the primes a longer name's numbers have, "1',2'-dipalmitoyl", at each level where every number has the same. */
export function withoutLikePrimes(said: string): string {
  const many = most(said);
  let now = unprimed(said, many) ?? said;
  for (let k = 0; k < brackets(now).length; k++) {
    const [from, to] = brackets(now)[k];
    const plain = unprimed(now.slice(from + 1, to), many);
    if (plain !== null) now = now.slice(0, from + 1) + plain + now.slice(to);
  }
  return now;
}

/** The name without the primes that only keep a group's numbers apart; null where it has none such. */
export function primesMeant(name: string, read: (text: string) => NameRead): string | null {
  let now = name;
  const many = most(name);
  for (let k = 0; k < brackets(name).length; k++) {
    const [from, to] = brackets(now)[k];
    const group = now.slice(from + 1, to);
    const plain = unprimed(group, many);
    if (plain === null) continue;
    const reads = (g: string) => !("stopped" in read(`(${g})benzene`));
    if (!reads(group) && reads(plain)) now = now.slice(0, from + 1) + plain + now.slice(to);
  }
  return now === name ? null : now;
}
