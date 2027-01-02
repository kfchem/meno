/**
 * Esters and ethers said after a compound's own name: by their places, "morphine 3-acetate", "quercetin 3,3'-dimethyl ether", or by their number alone,
 * "quercetin pentabenzyl ether", "hydroquinone monomethyl ether". A number alone is read where every choice of so many hydroxy groups is the one compound.
 * The letters the name has are its own compound's: the groups are put on once they are set.
 */
import { identity, type IdentityInput } from "../identity";
import { NotBuilt } from "./build";
import { A_STEROID, acidic, alcoholic, condensed } from "./derive";
import * as say from "./refusals";
import { beside } from "./salts";
import { ALCOHOL } from "./table/everyday";
import { ACID_OF, ALCOHOLS_ACIDS } from "./table/ketals";
import { BY_RULE, ETHER, MOST_CHOICES, NUMBERED_ALIKE, ONE, OWN_NUMBERS, PLACE } from "./table/onHydroxy";
import { textOf, Words } from "./words";

type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };
type Group = { of: IdentityInput; lost: number };
/** A group for the hydroxy groups at places of a name's own compound. */
export type OnHydroxy = { at: readonly string[]; group: Group; of: string };

const SAID = new RegExp(`^(.+?)[ -](${PLACE}(?:,${PLACE})*)-(?:O-)?(\\S+ate|\\S.* ${ETHER})$`, "i");
const WITH_A_NUMBER = new RegExp(`^(?:\\S+ate\\)?|\\S+(?: \\S+)? ${ETHER})$`, "i");
export const saysPlaces = (name: string) => SAID.test(name);

const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
const put = (m: IdentityInput, oxygens: readonly number[], { of, lost }: Group) => oxygens.reduce((made, o) => condensed(beside([made, of]), [o, made.atoms.length + lost]), m);
/** A nitrogen that takes a proton: an acid's word after such a base can be that of its salt. */
const basic = (m: IdentityInput) => m.atoms.some((a, i) => a.el === "N" && !a.charge && !near(m, i).some((b) => near(m, b.to).some((c) => c.order === 2 && m.atoms[c.to].el === "O")));

const bareOf = (word: string) => {
  const ether = word.toLowerCase().endsWith(` ${ETHER}`);
  return { ether, bare: (ether ? word.slice(0, -ETHER.length - 1) : word).replace(/^\((.*)\)(ate)?$/, "$1$2") };
};
/** The acid or the alcohol a word is the group of. */
function wholeOf(word: string, read: (text: string) => Read): Read {
  const { ether, bare } = bareOf(word);
  return read(ether ? `${bare} ${ALCOHOL}` : ALCOHOLS_ACIDS[bare.toLowerCase()] ?? `${bare.replace(/ate\)?$/i, "")}${ACID_OF}`);
}

/** The group a word stands for, with the oxygen it loses: an acid's or an alcohol's. */
function groupOf(word: string, read: (text: string) => Read): Group | null {
  const { ether, bare } = bareOf(word);
  const r = wholeOf(word, read);
  if ("stopped" in r || r.ways.length !== 1) return null;
  const [of] = r.ways;
  const all = of.atoms.flatMap((a, i) => (a.el === "O" && a.hs === 1 && !a.charge ? [i] : []));
  const ends = ether || ALCOHOLS_ACIDS[bare.toLowerCase()] ? all : acidic(of);
  return ends.length === 1 || ALCOHOLS_ACIDS[bare.toLowerCase()] ? { of, lost: ends[0] } : null;
}

/** Each way the words may be cut in a number and a group: "dimethyl ether" is two of methyl, "trimethylsilyl ether" one of a group that has a number in it. */
const counted = (word: string): { n: number; group: string; unsaid?: boolean }[] => [
  ...(/ ether$/i.test(word) ? [{ n: 1, group: word }] : []),
  ...(word.toLowerCase().startsWith(ONE) ? [{ n: 1, group: word.slice(ONE.length).replace(/^-/, "") }] : []),
  ...new Words(textOf(word)).times(0).map((t) => ({ n: t.n, group: word.slice(t.end).replace(/^-/, "") })),
  { n: 1, group: word, unsaid: !/ ether$/i.test(word) },
];

/**
 * "dichloroacetate": two of chloroacetic acid, or one of dichloroacetic acid; "trimethylsilyl ether": one of trimethylsilyl. A number that can be the group's own is
 * not the number of groups (P-16.3.5 has "bis" and brackets for that), and is not read as it.
 */
export function sayable(word: string, n: number, read: (text: string) => Read): boolean {
  const whole = n < 2 ? null : wholeOf(word, read);
  return !whole || "stopped" in whole || !whole.ways[0].atoms.some((a) => a.el === "C");
}

/** The groups on the hydroxy groups of a compound whose letters are set, by the places of its name. */
export function onPlaces(m: IdentityInput, places: ReadonlyMap<string, number>, { at: said, group, of }: OnHydroxy, name: string): IdentityInput {
  const oxygens = said.map((l) => {
    const at = places.get(l);
    const there = at == null ? [] : near(m, at).filter((n) => m.atoms[n.to].el === "O" && m.atoms[n.to].hs === 1 && !acidic(m).includes(n.to));
    if (there.length !== 1) throw new NotBuilt(say.noHydroxyAt(l, of), 0, name.length);
    return there[0].to;
  });
  return put(m, oxygens, group);
}

/** An acid's word after a cation's name is the ion that makes the salt with it, not its ester (P-72.2.2.2.1, P-73.1). */
const ionOf = (word: string, ways: readonly IdentityInput[]) => !/ ether$/i.test(word) && ways.some((m) => m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0) > 0);

const choices = (all: readonly number[], n: number): number[][] => (n === 0 ? [[]] : all.flatMap((o, i) => choices(all.slice(i + 1), n - 1).map((rest) => [o, ...rest])));
const howMany = (of: number, n: number): number => (n === 0 ? 1 : (howMany(of - 1, n - 1) * of) / n);

/** The groups at places said, in the numbers of the compound's own name. */
function onSaidPlaces(name: string, read: (text: string) => Read, named: (word: string) => string | null, placed: (of: string, on: OnHydroxy) => Read): Read | null {
  const [, word, places, after] = SAID.exec(name) ?? [];
  if (!word) return null;
  const at = places.split(",").map((p) => p.replace(/alpha|beta/i, ""));
  const made = counted(after).find((c) => c.n === at.length && groupOf(c.group, read) && sayable(after, c.n, read));
  if (!made || new Set(at).size !== at.length) return null;
  // (what stands before the places is a compound by itself: not the group of "ethyl 2-chloroacetate", nor a metal with the compound after it)
  const base = read(word);
  if ("stopped" in base || !base.ways.every((m) => alcoholic(m).length) || ionOf(after, base.ways)) return null;
  const group = groupOf(made.group, read)!;
  const as = named(word);
  const own = OWN_NUMBERS[word.toLowerCase()];
  // (a name that is read as one with other numbers does not say which are meant)
  if (as && !own && !NUMBERED_ALIKE.test(as) && !A_STEROID.test(as)) return null;
  const by = as ?? BY_RULE[word.toLowerCase()] ?? word;
  return placed(by, { at: at.map((p) => own?.[p] ?? p), group, of: word });
}

/** What a name of this kind is of, or null where it is none. `named`: the name a kept one is read as; `placed`: a compound's name read with groups on it. */
export function onHydroxy(name: string, read: (text: string) => Read, named: (word: string) => string | null, placed: (of: string, on: OnHydroxy) => Read): Read | null {
  const atPlaces = onSaidPlaces(name, read, named, placed);
  if (atPlaces && "ways" in atPlaces) return atPlaces;
  let why: Read | null = null;
  // (the last words that are a group: what stands before them is the compound, "ethylene glycol monomethyl ether")
  for (let k = name.lastIndexOf(" "); k > 0; k = name.lastIndexOf(" ", k - 1)) {
    const [of, said] = [name.slice(0, k), name.slice(k + 1)];
    if (!WITH_A_NUMBER.test(said)) continue;
    for (const { n, group: text, unsaid } of counted(said)) {
      const group = sayable(said, n, read) ? groupOf(text, read) : null;
      const base = group && read(of);
      if (!base || "stopped" in base || ionOf(said, base.ways)) continue;
      const has = Math.min(...base.ways.map((m) => alcoholic(m).length));
      // (of a base one acid may be its salt's, and "diphosphate" the one ester of diphosphoric acid)
      if (!has || ((n < 2 || n > has || /phosphate$/i.test(text)) && !/ether$/i.test(said) && base.ways.some(basic))) continue;
      // (an acid without a number, on a compound with several, is not said to be one only: "ethane-1,2-diol acetate")
      const ways = has < n || (unsaid && has > 1) || howMany(has, n) > MOST_CHOICES ? [] : base.ways.flatMap((m) => {
        const made = choices(alcoholic(m), n).map((o) => put(m, o, group));
        return made.every((x) => identity(x).text === identity(made[0]).text) ? [made[0]] : [];
      });
      if (ways.length === base.ways.length) return { ways };
      why = why ?? { stopped: { said: has < n ? say.fewerHydroxy(of, has, n) : say.notOnAll(of, has, n), at: 0, to: name.length } };
    }
  }
  return atPlaces ?? why;
}
