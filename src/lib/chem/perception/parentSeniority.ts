/**
 * The last two criteria by which like parents are told apart before their substituents are counted: P-44.4.1.11, the isotopes in the
 * parent, and P-44.4.1.12, its stereogenic double bonds and centres. A place counts where its configuration is drawn: a structure without
 * any is named by its groups alone, though one of its parents has such a centre (P-45.2.2, example 5). Where the text leaves room for more
 * than one reading - one parent with a centre and one without, how many each has, one drawn and one not - every reading is asked, and a
 * choice on which they differ is said to be open.
 */
import type { ChemAtom, ChemBond } from "./graph";
import { candidates } from "./stereo/candidates";
import { symmetryOrbits } from "./symmetry";

/** A locant as it is compared. */
type Key = readonly number[];
type Compare = (p: readonly Key[], q: readonly Key[]) => number;

/** A nuclide of a parent, at the locant of its atom; `ending`: in the group that is its suffix. */
export type NuclideAt = { z: number; mass: number; at: Key; ending?: boolean };
/** A place of a parent that has, or can have, a configuration: its descriptor where it is drawn; `perhaps`: whether it is one at all hangs on others not drawn. */
export type PlaceAt = { at: Key; is?: string; perhaps?: boolean };
export type ParentFacts = { nuclides: readonly NuclideAt[]; doubles: readonly PlaceAt[]; centres: readonly PlaceAt[] };

type Rule = (p: ParentFacts, q: ParentFacts) => number;

/** Two lists, each with the greatest first: the one greater at the first difference, or longer, is first. */
const greaterFirst = (p: readonly number[], q: readonly number[]): number => {
  for (let k = 0; k < Math.max(p.length, q.length); k++) {
    const d = (q[k] ?? -1) - (p[k] ?? -1);
    if (d) return d;
  }
  return 0;
};

/** P-44.4.1.11.1 to .6: more isotopically modified atoms; the heavier element, then the heavier nuclide; then their places, all, by element, by mass. */
function byNuclides(compare: Compare, ending: boolean): Rule[] {
  const of = (x: ParentFacts) => x.nuclides.filter((n) => ending || !n.ending).sort((p, q) => q.z - p.z || q.mass - p.mass);
  const classed = (key: (n: NuclideAt) => number): Rule => (p, q) => {
    for (const k of [...new Set(of(p).map(key))].sort((a, b) => b - a)) {
      const d = compare(of(p).filter((n) => key(n) === k).map((n) => n.at), of(q).filter((n) => key(n) === k).map((n) => n.at));
      if (d) return d;
    }
    return 0;
  };
  return [
    (p, q) => of(q).length - of(p).length,
    (p, q) => greaterFirst(of(p).map((n) => n.z), of(q).map((n) => n.z)),
    (p, q) => greaterFirst(of(p).map((n) => n.z * 1000 + n.mass), of(q).map((n) => n.z * 1000 + n.mass)),
    (p, q) => compare(of(p).map((n) => n.at), of(q).map((n) => n.at)),
    classed((n) => n.z),
    classed((n) => n.z * 1000 + n.mass),
  ];
}

type Reading = { /** Places not drawn count. */ undrawn: boolean; perhaps: boolean; /** More places before fewer; "some", only some before none; "alike", none: parents that differ in nothing but their descriptors are told apart, as in P-44.4.1.12.1 and .2. */ places: "more" | "some" | "alike"; /** All alike before more of R. */ like: boolean };

const READINGS: readonly Partial<Reading>[] = [{ undrawn: true }, { undrawn: true, perhaps: true }, { places: "more" }, { places: "alike" }, { like: false }];

/** P-44.4.1.12.1 to .3: Z, more and low; some double bond or centre that is stereogenic; then like hands, r before s, R before S. */
function byHands(compare: Compare, how: Reading): Rule[] {
  const counted = (x: PlaceAt) => !!x.is || (how.undrawn && (how.perhaps || !x.perhaps));
  const places = (of: (x: ParentFacts) => readonly PlaceAt[]) => (x: ParentFacts) => of(x).filter(counted).length;
  const [doubles, centres] = [places((x) => x.doubles), places((x) => x.centres)];
  const cis = (x: ParentFacts) => x.doubles.filter((d) => d.is === "Z").map((d) => d.at);
  const some = (of: (x: ParentFacts) => number): Rule => (p, q) => (how.places === "more" ? of(q) - of(p) : how.places === "some" ? Number(of(q) > 0) - Number(of(p) > 0) : 0);
  const sided = (rule: Rule): Rule => (p, q) => (how.places === "alike" && doubles(p) !== doubles(q) ? 0 : rule(p, q));
  const hands = (x: ParentFacts) => [...x.centres].filter((s) => s.is).sort((p, q) => compare([p.at], [q.at]));
  const R = (x: ParentFacts) => hands(x).filter((s) => s.is === "R").length;
  const whole = (x: ParentFacts) => hands(x).filter((s) => s.is === "R" || s.is === "S").length;
  const alike = (x: ParentFacts) => (whole(x) > 1 && (R(x) === 0 || R(x) === whole(x)) ? 1 : 0);
  const even = (rule: Rule): Rule => (p, q) => (hands(p).length === hands(q).length && whole(p) === whole(q) ? rule(p, q) : 0);
  const order = (x: ParentFacts) => hands(x).map((s) => (s.is === "R" || s.is === "r" ? 1 : 0));
  return [
    sided((p, q) => cis(q).length - cis(p).length),
    sided((p, q) => compare(cis(p), cis(q))),
    some((x) => doubles(x) + centres(x)),
    some(doubles),
    some(centres),
    ...(how.like ? [even((p, q) => alike(q) - alike(p))] : []),
    even((p, q) => hands(q).filter((s) => s.is === "r").length - hands(p).filter((s) => s.is === "r").length),
    even((p, q) => R(q) - R(p)),
    even((p, q) => greaterFirst(order(p), order(q))),
  ];
}

/** Those of `xs` that no other is before, rule by rule. */
function first<T>(xs: readonly T[], of: (x: T) => ParentFacts, rules: readonly Rule[]): T[] {
  let left = [...xs];
  for (const rule of rules) {
    if (left.length < 2) break;
    // (a rule may have nothing to say of two: each is asked against every other, so that their order makes no difference)
    const among = left;
    left = among.filter((x) => !among.some((y) => rule(of(y), of(x)) < 0));
  }
  return left;
}

/**
 * Of like parents the senior ones by P-44.4.1.11 and P-44.4.1.12, and `then` by what comes after (P-45.2); `open`: another reading of the
 * text takes others.
 */
export function seniorByHands<T>(xs: readonly T[], of: (x: T) => ParentFacts, compare: Compare, then: (left: T[]) => T[]): { left: T[]; open: boolean } {
  const read = (ending: boolean, how: Reading) => then(first(xs, of, [...byNuclides(compare, ending), ...byHands(compare, how)]));
  const main: Reading = { undrawn: false, perhaps: false, places: "some", like: true };
  // (two like centres before two unlike are the text's own example; of three and more it says nothing)
  const several = xs.some((x) => of(x).centres.filter((s) => s.is).length > 2);
  const drawn = xs.some((x) => [...of(x).doubles, ...of(x).centres].some((s) => s.is));
  const left = read(true, main);
  const others = [read(false, main), ...(drawn ? READINGS.filter((x) => x.like !== false || several) : []).map((x) => read(true, { ...main, ...x }))];
  return { left, open: others.some((o) => o.length !== left.length || o.some((x) => !left.includes(x))) };
}

/**
 * The places of a structure that are stereogenic without being drawn so: an atom no two of whose groups are alike, a double bond with two
 * unlike groups on each end (`orders`: each bond's, one that may be single or double as an aromatic one); `perhaps`, where two are alike and hold or close a ring with another such place.
 */
export function stereoPlaces(g: { atoms: readonly ChemAtom[]; bonds: readonly ChemBond[] }, orders: readonly number[]): { atoms: Map<number, "sure" | "perhaps">; bonds: Map<number, "sure" | "perhaps"> } {
  // (alike as they are built: the two ways round a ring are one way, whatever hands are drawn elsewhere)
  const orbits = symmetryOrbits({ atoms: g.atoms.map(({ tetra: _, ...a }) => a), bonds: g.bonds.map(({ a, b }, i) => ({ a, b, order: orders[i] })) }).orbit;
  const near = g.atoms.map((): number[] => []);
  for (const b of g.bonds) { near[b.a].push(b.b); near[b.b].push(b.a); }
  const found = candidates(g);
  const centres = new Set(found.flatMap((x) => (x.kind === "centre" ? [x.at] : [])));
  const doubles = new Set(found.flatMap((x) => (x.kind === "bond" ? [x.at] : [])));
  // (the pairs of like groups on `a`, the bond to `but` aside, each with the atoms that hang by them)
  const pairs = (a: number, but = -1) => {
    const on = near[a].filter((x) => x !== but);
    return on.flatMap((x, i) => on.slice(i + 1).flatMap((y) => (orbits[x] === orbits[y] ? [[x, y]] : []))).map((pair) => {
      const seen = new Set([a, ...pair]);
      for (const x of seen) if (x !== a) for (const n of near[x]) seen.add(n);
      seen.delete(a);
      return seen;
    });
  };
  const holds = (inside: ReadonlySet<number>, self: number) => [...centres].some((x) => inside.has(x)) || [...doubles].some((x) => x !== self && inside.has(g.bonds[x].a) && inside.has(g.bonds[x].b));
  for (let changed = true; changed; ) {
    changed = false;
    for (const a of centres) if (pairs(a).some((p) => !holds(p, -1))) { centres.delete(a); changed = true; }
    for (const i of doubles) { const { a, b } = g.bonds[i]; if ([pairs(a, b), pairs(b, a)].some((end) => end.some((p) => !holds(p, i)))) { doubles.delete(i); changed = true; } }
  }
  const kind = (ps: readonly unknown[]) => (ps.length ? "perhaps" : "sure");
  return { atoms: new Map([...centres].map((a) => [a, kind(pairs(a))])), bonds: new Map([...doubles].map((i) => [i, kind([...pairs(g.bonds[i].a, g.bonds[i].b), ...pairs(g.bonds[i].b, g.bonds[i].a)])])) };
}
