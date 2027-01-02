/**
 * Primes on the places of a group in brackets, "1-(4'-hydroxyphenyl)ethanol": older names keep the group's numbers apart from the parent's so, where the
 * rules have them plain in its brackets (P-14.3.1, P-16.5.1.1). They are read without them where every number the group itself has is primed alike and the
 * group is none with them: in "(4'-chloro[1,1'-biphenyl]-4-yl)" they are the second ring's.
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

/** The name without the primes that only keep a group's numbers apart; null where it has none such. */
export function primesMeant(name: string, read: (text: string) => NameRead): string | null {
  let now = name;
  for (let k = 0; k < brackets(name).length; k++) {
    const [from, to] = brackets(now)[k];
    const group = now.slice(from + 1, to);
    const inner = brackets(group).filter(([a, b]) => !HANDS.test(group.slice(a + 1, b)));
    const own = (at: number) => !inner.some(([a, b]) => a < at && at < b);
    const numbers = [...group.matchAll(NUMBER)].filter((m) => own(m.index!));
    if (!numbers.length || !numbers[0][1] || numbers.some((m) => m[1] !== numbers[0][1]) || OWN_PRIMES.test(group)) continue;
    const plain = group.replace(NUMBER, (m, primes: string, at: number) => (own(at) ? m.slice(0, m.length - primes.length) : m));
    const reads = (g: string) => !("stopped" in read(`(${g})benzene`));
    if (!reads(group) && reads(plain)) now = now.slice(0, from + 1) + plain + now.slice(to);
  }
  return now === name ? null : now;
}
