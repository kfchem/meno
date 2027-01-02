/**
 * Single rings: where atoms that are not carbon stand in them (P-22.2.2.1.3), and where the double bonds of a ring with as many as it can have
 * go, by the hydrogen that is given (P-14.7, P-31.2.2).
 */
import { leastLeft, mostPairs } from "../perception/matching";
import { fragmentOf, type Row } from "./table";
import { LARGE_STEMS } from "./table/fusion";
import { ATOMS, LAMBDA, RINGS, STEMS } from "./table/rings";
import { smallestRings } from "../perception/rings";

const ORDER = ATOMS.map((r) => fragmentOf(r).atoms[0].el);
const BONDS = new Map(ATOMS.map((r, i) => [ORDER[i], r.value!]));
/** The bonds an atom has in its standard state. */
export const bondsOf = (el: string): number => BONDS.get(el) ?? 4;

/** What has been said of a ring of up to ten atoms (`numberedByRule`): each name asks the same few of every word it has. */
const numbered = new Map<string, boolean>();
/** Whether the numbering is the one the rules give: lowest locants to all such atoms together, then to each kind in the order of table 2.4. */
function numberedByRule(ring: string[]): boolean {
  if (ring.length > 10) return numberedNow(ring);
  const own = ring.join();
  const known = numbered.get(own) ?? numberedNow(ring);
  numbered.set(own, known);
  return known;
}
function numberedNow(ring: string[]): boolean {
  const key = (r: string[]) => [...r.flatMap((el, i) => (el === "C" ? [] : [i])), ...ORDER.flatMap((o) => r.flatMap((el, i) => (el === o ? [i] : [])))];
  const senior = ORDER.find((o) => ring.includes(o));
  if (ring[0] !== senior) return false;
  const own = key(ring);
  const lower = (a: number[]) => {
    const k = a.findIndex((x, i) => x !== own[i]);
    return k >= 0 && a[k] < own[k];
  };
  return ring.every((_, turn) => {
    const turned = [...ring.slice(turn), ...ring.slice(0, turn)];
    return [turned, [turned[0], ...turned.slice(1).reverse()]].every((r) => r[0] !== senior || !lower(key(r)));
  });
}

/** Every ring of `size` with these atoms and no locants given, each numbered by the rules. */
export function arrangements(size: number, els: string[]): string[][] {
  const out: string[][] = [];
  const put = (ring: string[], left: string[], from: number) => {
    if (!left.length) {
      if (numberedByRule(ring)) out.push(ring);
      return;
    }
    for (let i = from; i < size; i++) {
      if (ring[i] !== "C") continue;
      const next = ring.slice();
      next[i] = left[0];
      put(next, left.slice(1), left[1] === left[0] ? i + 1 : 0);
    }
  };
  if (els.length <= size) put(Array.from({ length: size }, () => "C"), els, 0);
  return out;
}

/** Double bonds that leave none of the atoms `on` without one: the first such set, or null. */
export function paired(on: ReadonlySet<number>, bonds: readonly { a: number; b: number }[]): number[] | null {
  const left = new Set(on);
  let mates = mostPairs(left, bonds);
  if (mates.size < left.size) return null;
  const out: number[] = [];
  for (const a of on) {
    if (!left.delete(a)) continue;
    for (let i = 0; i < bonds.length; i++) {
      const b = bonds[i].a === a ? bonds[i].b : bonds[i].b === a ? bonds[i].a : -1;
      if (!left.delete(b)) continue;
      // (the pairs known already say so where these two are one of them)
      const rest = mates.get(a) === b ? mates : mostPairs(left, bonds);
      if (rest === mates || rest.size === left.size) {
        mates = rest;
        out.push(i);
        break;
      }
      left.add(b);
    }
  }
  return out;
}

/** Rings by their atoms and bonds; `able`: the bonds that can be double, where the last of them join rings. */
type Joined = { atoms: readonly { el: string }[]; bonds: readonly { a: number; b: number }[]; able?: number };
const LENDS = /^(N|P|As|O|S|Se|Te)$/;

/**
 * The forms of a fused system that are meant where its name leaves out the place of its hydrogen, the first meant first. Those with the most rings
 * whole by themselves: six atoms with three double bonds, or five with two and an atom that lends its pair, each in some way of setting the
 * double bonds of the whole. Of these one with the hydrogen on nitrogen goes before one with it on carbon, then the lower place. After them the
 * forms that are aromatic only as a whole, 4n + 2 electrons with the hydrogen on no carbon: 2H-indazole. Any other has to be stated.
 */
export function understood<W extends { without: ReadonlySet<number>; doubled: readonly number[] }>(r: Joined, ways: W[]): W[] {
  const bonds = r.bonds.slice(0, r.able);
  const fused = bonds.length > r.atoms.length;
  const rings = smallestRings(r.atoms.length, bonds.map((b): [number, number] => [b.a, b.b]));
  const lends = (i: number) => LENDS.test(r.atoms[i].el);
  const whole = (on: ReadonlySet<number>) => mostPairs(on, bonds).size === on.size;
  const all = ways.map((way) => {
    const on = new Set(way.doubled.flatMap((i) => [bonds[i].a, bonds[i].b]));
    const many = rings.filter((ring) => {
      const own = ring.filter((i) => !on.has(i));
      return (ring.length === 6 ? !own.length : ring.length === 5 && own.length === 1 && lends(own[0])) && whole(new Set([...on].filter((i) => !ring.includes(i))));
    }).length;
    const own = r.atoms.flatMap((_, i) => (on.has(i) ? [] : [i]));
    return { way, whole: many, onCarbon: [...way.without].filter((i) => !lends(i)).length, aromatic: own.every(lends) && (on.size + 2 * own.length) % 4 === 2 };
  });
  // (rings of one ring each, joined: no more than aromatic forms before the others)
  if (!fused) return all.some((x) => x.aromatic) && r.bonds.length > r.atoms.length ? all.filter((x) => x.aromatic).map((x) => x.way) : ways;
  const most = Math.max(...all.map((x) => x.whole));
  return [...all.filter((x) => x.whole === most).sort((a, b) => a.onCarbon - b.onCarbon), ...all.filter((x) => x.whole < most && x.aromatic)].map((x) => x.way);
}

/** A ring's name by the rules: its hydrogen (`before`), its word, the hydrogen added for a suffix, and whether the choice of hydrogen is settled. */
export type RingWord = { before: string; word: string; added: string[] | null; sure: boolean };

export const HYDRO = RINGS.find((r) => r.kind === "hydrogenation")!.word;
const elided = (w: string) => w.replace(/\(\w\)$/, "");
const whole = (w: string) => w.replace(/[()]/g, "");
/** Words put together, a vowel in brackets left out before another (P-16.7.1). */
const together = (words: readonly string[]) => words.reduce((text, w) => (/^[aeiou]/.test(w) ? elided(text) : whole(text)) + w);

/** The atoms that are not carbon, senior first, as words with how many there are. */
function atomWords(ring: readonly string[], many: (n: number) => string): { at: number[]; words: string[] }[] {
  return ORDER.flatMap((el, k) => {
    const at = ring.flatMap((e, i) => (e === el ? [i] : []));
    return at.length ? [{ at, words: [...(at.length > 1 ? [many(at.length)] : []), ATOMS[k].word] }] : [];
  });
}

/** In a large ring, and wherever atoms stand for carbon, each kind has its own places before it (P-22.2.3): `alone`, one atom without its place; `high`, bonding numbers by atom; `places` where they are not 1, 2, 3. */
export const replacing = (ring: readonly string[], many: (n: number) => string, alone: boolean, high: ReadonlyMap<number, number> = new Map(), places?: readonly string[]): string =>
  atomWords(ring, many).map(({ at, words }, _, all) => (alone && all.length === 1 && at.length === 1 ? "" : `${at.map((i) => (places?.[i] ?? i + 1) + (high.has(i) ? LAMBDA + high.get(i) : "")).join(",")}-`) + words.map(whole).join("")).join("-");

/**
 * The word of a ring of up to ten atoms, numbered from 1 in the order of `ring`: a kept one, or one of table 2.5. `single`: the
 * atoms that could have a double bond in the ring and have none; `held`: those of them that a suffix or free valence keeps without one;
 * `high`: the bonding numbers that are not the usual ones (P-14.1.3).
 */
export function ringWord(ring: readonly string[], single: readonly number[], held: readonly number[], many: (n: number) => string, high: ReadonlyMap<number, number> = new Map()): RingWord | null {
  const size = ring.length;
  if (size > 10 || ring.some((el) => el !== "C" && !BONDS.has(el)) || !numberedByRule([...ring])) return null;
  const able = ring.flatMap((el, i) => (bondsOf(el) > 2 || high.has(i) ? [i] : []));
  const saturated = single.length === able.length;
  const plain = nameOf(ring, saturated, many);
  const word = plain && (high.size ? bonded(plain, ring, high) : plain);
  if (!word) return null;
  if (saturated) return { before: "", word, added: null, sure: true };
  return hydrogenOf({ word, able, single, held, many, locants: ring.map((_, i) => String(i + 1)), bonds: ring.map((_, i) => ({ a: i, b: (i + 1) % size })) });
}

/** A ring's word with the bonding numbers at the places of its atoms; null where the word would need places it has not got. */
function bonded(word: string, ring: readonly string[], high: ReadonlyMap<number, number>): string | null {
  const numbers = new Map([...high].map(([i, n]) => [String(i + 1), n]));
  // (a kept word has one numbering, so that its places need not be said: "1\u03bb6-thiomorpholine")
  return /^\d/.test(word) || ring.filter((el) => el !== "C").length === 1 || RINGS.some((r) => r.word === word && r.status === "preferred") ? withNumbers(word, numbers) : null;
}

/** A word with bonding numbers by place: each after its atom's place where the word says that, else all before it (P-25.6): "1\u03bb6,2-benzothiazole", "1\u03bb6-benzothiophene", "7\u03bb4-[1,2]dithiolo[5,1-e][1,2]dithiole". */
export function withNumbers(word: string, high: ReadonlyMap<string, number>): string {
  const said = (l: string) => `${l}${high.has(l) ? LAMBDA + high.get(l) : ""}`;
  const places = /^([\d,]+)-/.exec(word);
  const own = places?.[1].split(",") ?? [];
  return [...high.keys()].every((l) => own.includes(l)) ? `${own.map(said).join(",")}-${word.slice(places![0].length)}` : `${[...high.keys()].map(said).join(",")}-${word}`;
}

/** A single ring's word, its double bonds as many as it can have or (`saturated`) none: a kept one, or one of table 2.5. */
function nameOf(ring: readonly string[], saturated: boolean, many: (n: number) => string): string | null {
  const size = ring.length;
  const kept = RINGS.find((r) => r.status === "preferred" && !r.attached && !r.mancude === saturated && r.kind === "parent" && sameAtoms(r, ring));
  if (kept) return kept.word;
  const word = builtWord(ring, saturated, many);
  if (!word) return null;
  const places = atomWords(ring, many).flatMap((k) => k.at);
  // (no places where the atoms can stand in one way only: P-22.2.2.1.4; a ring of more than ten atoms says them always, "[1]azacycloundecine")
  const only = size <= 10 && arrangements(size, places.map((i) => ring[i])).length === 1;
  return (only ? "" : `${places.map((i) => i + 1).join(",")}-`) + word;
}

/** The word of table 2.5 for a ring by its size and its atoms, wherever they stand, without places; of more than ten atoms the one it has as a part of fused rings, where each "a" stays (P-25.2.2.1.2). */
function builtWord(ring: readonly string[], saturated: boolean, many: (n: number) => string): string | null {
  const size = ring.length;
  const kinds = atomWords(ring, many);
  const large = saturated || !kinds.length ? undefined : LARGE_STEMS.find((s) => s.size === size);
  if (large) return `${kinds.flatMap((k) => k.words).map(whole).join("")}${large.word}(e)`;
  const els = kinds.map((k) => ring[k.at[0]]);
  const nitrogen = (n: Row["nitrogen"]) => !n || (n === "some" ? els.includes("N") : n === "none" ? !els.includes("N") : (els.length === 1 && els[0] === "N") === (n === "alone"));
  const ending = STEMS.find((r) => r.value === size && !!r.full === saturated && nitrogen(r.nitrogen) && (!r.last || r.last.includes(els[els.length - 1])));
  if (!ending) return null;
  return together([...kinds.flatMap((k) => k.words), ending.word]);
}

/** A ring's word with as many double bonds as it can have, its places before it; null where its atoms do not stand in the order of its locants. */
export const monocycleWord = (ring: readonly string[], many: (n: number) => string): string | null => (numberedByRule([...ring]) ? nameOf(ring, false, many) : null);

/** A ring fused to benzene (P-25.2.2.4): "benzo" and the ring's word without its places; `side`: its atoms between the two it shares. */
export function benzoWord(side: readonly string[], many: (n: number) => string): string | null {
  const ring = [...side, "C", "C"];
  const turns = ring.flatMap((_, t) => [ring.map((_, i) => ring[(t + i) % ring.length]), ring.map((_, i) => ring[(t - i + ring.length) % ring.length])]);
  const own = turns.find((r) => numberedByRule(r));
  const word = own && nameOf(own, false, many)?.replace(/^[\d,]+-/, "");
  return word ? together(["benz(o)", word]) : null;
}
/** The same for a ring that has no kept name: where its atoms stand makes no difference to the word. */
export function benzoBuiltWord(side: readonly string[], many: (n: number) => string): string | null {
  const word = builtWord([...side, "C", "C"], false, many);
  return word ? together(["benz(o)", word]) : null;
}
/** The places of a ring's atoms that are not carbon, in the order the name cites them: "3,1" in 3,1-benzoxazine. */
export const placesOf = (els: readonly string[], locants: readonly string[]): string => atomWords(els, () => "").flatMap((k) => k.at.map((i) => locants[i])).join();

type Hydrogens = { word: string; able: readonly number[]; single: readonly number[]; held: readonly number[]; many: (n: number) => string; locants: readonly string[]; bonds: readonly { a: number; b: number }[]; fused?: boolean };

/** A ring system's hydrogen, the atoms by index in the order of their `locants`: indicated, added for a suffix or free valence, and by `hydro` prefixes. */
export function hydrogenOf({ word, able, single, held, many, locants, bonds, fused }: Hydrogens): RingWord | null {
  const every = new Set(able);
  const own = leastLeft(every, able, bonds)!.length;
  const free = single.filter((i) => !held.includes(i));
  // (what the suffix asks for comes first, the ring's own hydrogen at the suffix where it can be: P-14.4)
  const asked = held.length ? leastLeft(new Set(able.filter((i) => !held.includes(i))), free, bonds) : [];
  if (!asked) return null;
  const pool = held.length ? [...held, ...asked].sort((a, b) => a - b) : single;
  // (in a single ring those that are asked for before the suffix's own)
  const first = fused ? pool : [...pool].sort((a, b) => Number(asked.includes(b)) - Number(asked.includes(a)));
  const indicated = leastLeft(every, first, bonds)?.sort((a, b) => a - b);
  if (!indicated) return null;
  const added = asked.filter((i) => !indicated.includes(i));
  const hydro = single.filter((i) => !indicated.includes(i) && !added.includes(i) && !held.includes(i));
  if (hydro.length % 2) return null;
  const h = (s: readonly number[]) => s.map((i) => `${locants[i]}H`);
  // (no places where every atom has hydrogen that can: decahydronaphthalene, P-14.4)
  const all = !!fused && single.length === able.length;
  return {
    before: (hydro.length ? `${all ? "" : `${hydro.map((i) => locants[i]).join(",")}-`}${whole(many(hydro.length))}${HYDRO}${own || /^(?:\d|a?s-)/.test(word) ? "-" : ""}` : "") + (own ? `${h(indicated).join(",")}-` : ""),
    word,
    added: added.length ? h(added) : null,
    // (one of each, in fused rings: 1H-isoindole-1,3(2H)-dione; more, and how they are shared out is not settled here)
    sure: !(own && added.length) || (!!fused && own === 1 && added.length === 1),
  };
}

function sameAtoms(row: Row, ring: readonly string[]): boolean {
  const { atoms } = fragmentOf(row);
  return atoms.length === ring.length && atoms.every((a, i) => a.el === ring[i]);
}

/** The rings of six carbon atoms with a double bond at every other side, each in order round. */
export function benzenes(els: readonly string[], bonds: readonly { a: number; b: number; order: number }[]): number[][] {
  const near = els.map((_, i) => bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : [])));
  const out: number[][] = [];
  const walk = (way: number[]) => {
    const order = way.length % 2 ? 2 : 1;
    for (const n of near[way[way.length - 1]]) {
      if (n.order !== order || els[n.to] !== "C") continue;
      // (each once: from its first atom, whose double bond gives the way round)
      if (way.length === 6 ? n.to === way[0] : n.to > way[0] && !way.includes(n.to)) {
        if (way.length === 6) out.push(way);
        else walk([...way, n.to]);
      }
    }
  };
  els.forEach((el, i) => el === "C" && walk([i]));
  return out;
}
