/**
 * The parent of a carotenoid at a place of a name, "beta,psi-caroten", "8'-apo-beta-caroten", "6,6'-diapocaroten", with its two end groups and what is
 * said of its chain (./table/carotenes). Each is one row with the rules' numbers, so that groups, endings, hydrogen and hands go on it as on any
 * other parent. All its double bonds are trans where the name does not say (Car-12.3).
 */
import { beforeVowel, type Found, type Row } from "./table";
import { ALL_TRANS, CAROTENE, CAROTENE_RULES, CHANGED, CIS, END_GROUPS, GREEK, ONE_LETTER } from "./table/carotenes";

const P = "\\d\\d?'?";
const LETTER = `(?:${[...Object.keys(GREEK), ...Object.values(GREEK)].join("|")})`;
const CHANGE = `${P}(?:,${P})*-(?:di|tri|tetra)?(?:${Object.values(CHANGED).join("|")})`;
/** All double bonds trans, or the cis ones by the lower place of each (Car-12.3). */
const PARENT = new RegExp(`(${ALL_TRANS}|${P}(?:,${P})*-(?:di-?|tri-?)?${CIS}|\\((?:${ALL_TRANS.slice(0, -1)}|${P}(?:,${P})*-?${CIS.slice(0, -1)})\\)-)?((?:${CHANGE}-?)*)(?:(${LETTER})(?:,(${LETTER}))?-)?${CAROTENE}`, "y");

const primed = (b: string) => b.replace(/\d+/g, "$&'");
const ONE_SIDE = ["6-7", "7=8", "8-9", "9=10", "10-11", "11=12", "12-13", "13=14", "14-15", "9-19", "13-20"];
const MAIN = Array.from({ length: 15 }, (_, i) => String(i + 1));
const CHAIN = [...MAIN, ...MAIN.slice().reverse().map(primed)];
/** What a methyl group is on. */
const METHYL_ON: Readonly<Record<string, number>> = { "16": 1, "17": 1, "18": 5, "19": 9, "20": 13 };

type Bond = { a: string; b: string; double: boolean };
type Change = { word: string; at: string[] };

/** Hydrogen on carbons of double bonds (Car-6): the double bonds of those left are set anew, in the one way there is. False where there is none. */
function hydrogen(bonds: readonly Bond[], at: readonly string[]): boolean {
  const left = new Set(bonds.filter((x) => x.double).flatMap((x) => [x.a, x.b]));
  for (const l of at) if (!left.delete(l)) return false;
  for (const x of bonds) x.double = false;
  while (left.size) {
    const open = (l: string) => bonds.filter((x) => (x.a === l && left.has(x.b)) || (x.b === l && left.has(x.a)));
    const end = Array.from(left).find((l) => open(l).length < 2);
    const bond = end && open(end)[0];
    if (!bond) return false;
    bond.double = true;
    left.delete(bond.a);
    left.delete(bond.b);
  }
  return true;
}

/** The row of a parent, or null where the chain has no such place or bond to change. */
function rowOf(word: string, ends: readonly [string, string], changes: readonly Change[], hydro: readonly string[], cis: readonly string[]): Row | null {
  const [one, two] = ends.map((e) => END_GROUPS[e]);
  const inRing = new Set([...MAIN.slice(0, one.ring), ...MAIN.slice(0, two.ring).map(primed)]);
  const texts = [...one.bonds, ...ONE_SIDE, "15=15'", ...[...two.bonds, ...ONE_SIDE].map(primed)];
  let bonds = texts.map((t): Bond => ({ a: t.split(/[-=]/)[0], b: t.split(/[-=]/)[1], double: t.includes("=") }));
  const between = (a: string, b: string) => bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  for (const { word: change, at } of changes) {
    if (change === CHANGED.apo) {
      for (const l of at) {
        const side = l.endsWith("'") ? "'" : "";
        const gone = (x: string) => x.endsWith("'") === !!side && (METHYL_ON[parseInt(x, 10)] ?? parseInt(x, 10)) < parseInt(l, 10);
        bonds = bonds.filter((x) => !gone(x.a) && !gone(x.b));
      }
    } else if (change === CHANGED.nor) {
      for (const l of at) {
        const on = bonds.filter((x) => x.a === l || x.b === l);
        if (!on.length || on.length > 2) return null;
        bonds = bonds.filter((x) => !on.includes(x));
        if (on.length === 2) bonds.push({ a: on[0].a === l ? on[0].b : on[0].a, b: on[1].a === l ? on[1].b : on[1].a, double: on[0].double || on[1].double });
      }
    } else {
      const [from, to] = at.map((l) => CHAIN.indexOf(l));
      if (at.length !== 2 || from < 0 || to < 0) return null;
      if (change === CHANGED.seco) {
        const cut = between(at[0], at[1]);
        if (!cut || !inRing.has(at[0]) || !inRing.has(at[1]) || at.map((l) => parseInt(l, 10)).sort().join() === "1,6") return null;
        bonds = bonds.filter((x) => x !== cut);
      } else {
        for (let i = Math.min(from, to); i < Math.max(from, to); i++) {
          const shifted = between(CHAIN[i], CHAIN[i + 1]);
          if (!shifted) return null;
          shifted.double = !shifted.double;
        }
      }
    }
  }
  if (hydro.length && !hydrogen(bonds, hydro)) return null;
  const near = (l: string) => bonds.filter((x) => x.a === l || x.b === l);
  const atoms = Array.from(new Set(bonds.flatMap((x) => [x.a, x.b])));
  if (atoms.some((l) => near(l).filter((x) => x.double).length > 1 || near(l).reduce((n, x) => n + (x.double ? 2 : 1), 0) > 4)) return null;
  // (an end cut off right beside a methyl group is two methyl groups alike: nothing is trans there until a group is on one)
  const inChain = (l: string, other: string) => near(l).some((x) => [x.a, x.b].every((n) => CHAIN.includes(n) && n !== other) && (near(l).length < 3 || near(x.a === l ? x.b : x.a).length > 1));
  const marks = bonds.filter((x) => x.double && !inRing.has(x.a) && !inRing.has(x.b) && inChain(x.a, x.b) && inChain(x.b, x.a)).map((x) => (parseInt(x.b, 10) < parseInt(x.a, 10) ? x.b : x.a));
  // (what is at such an end is told apart by the group put on it: "8'-apo-...-8'-al" is trans at 9', Car-12.3)
  const along = (l: string, other: string) => near(l).flatMap((x) => [x.a, x.b]).find((n) => n !== l && n !== other && CHAIN.includes(n));
  const across = bonds.flatMap((x) => {
    const [first, second, named] = [along(x.a, x.b), along(x.b, x.a), parseInt(x.b, 10) < parseInt(x.a, 10) ? x.b : x.a];
    return x.double && !inRing.has(x.a) && !inRing.has(x.b) && first && second && !marks.includes(named) ? [{ chain: [first, x.a, x.b, second] as const, cis: cis.includes(named), named }] : [];
  });
  if (cis.some((l) => !marks.includes(l) && !across.some((x) => x.named === l))) return null;
  return {
    word,
    kind: "parent",
    // (every atom by itself, each of its bonds a closure)
    structure: atoms.map((l) => `C${near(l).map((x) => `${x.double ? "=" : ""}%${10 + bonds.indexOf(x)}`).join("")}`).join("."),
    locants: atoms,
    marks: marks.map((l) => `${l}${cis.includes(l) ? "Z" : "E"}`).join(),
    marksYield: true,
    ...(across.length ? { across } : {}),
    rule: changes.some((c) => c.word === CHANGED.apo) ? CAROTENE_RULES.apo : CAROTENE_RULES.parent,
    status: "read",
    source: "calculated",
  };
}

function parentOf(word: string, cis: readonly string[], said: string, first?: string, second?: string): Row | null {
  const changes = Array.from(said.matchAll(new RegExp(CHANGE, "g")), ([c]): Change => ({ word: Object.values(CHANGED).find((w) => c.endsWith(w))!, at: c.slice(0, c.indexOf("-")).split(",") }));
  const apo = changes.filter((c) => c.word === CHANGED.apo).flatMap((c) => c.at);
  // (an end with more than five carbons cut off needs no letter, Car-10.2, and is the second where one letter is said)
  const short = (prime: boolean) => apo.some((l) => l.endsWith("'") === prime && parseInt(l, 10) > 5);
  const [a, b] = [first, second].map((l) => l && (GREEK[l] ?? l));
  const alone = a && !b && !apo.length ? ONE_LETTER[a] : undefined;
  const ends = alone ? alone.ends : ([a ?? (short(false) ? "psi" : ""), b ?? (short(true) ? "psi" : "")] as const);
  if (!END_GROUPS[ends[0]] || !END_GROUPS[ends[1]] || apo.some((l) => parseInt(l, 10) > 15)) return null;
  const row = rowOf(word, ends, changes, alone?.hydro ?? [], cis);
  if (row) withHydrogen.set(row, (at) => rowOf(`${at.join()}-hydro-${word}`, ends, changes, [...(alone?.hydro ?? []), ...at], cis));
  return row;
}

/** The parents of the words read last, the oldest let go first: a word holds its places, so that there is no end of them. */
const rows = new Map<string, Row | null>();
const ROWS_KEPT = 256;
const withHydrogen = new WeakMap<Row, (at: readonly string[]) => Row | null>();

/** The parent with hydrogen at these places, or null where it is no carotenoid's or has no such double bonds. */
export const hydratedCarotene = (row: Row, at: readonly string[]): Row | null => withHydrogen.get(row)?.(at) ?? null;

/** The carotenoid's parent that begins at `place`, whole and with its last "e" left out. */
export function caroteneAt(low: string, place: number): Found[] {
  PARENT.lastIndex = place;
  const m = low.includes(CAROTENE, place) ? PARENT.exec(low) : null;
  if (!m || (!m[2] && !m[3])) return [];
  const [word, bonds, said, first, second] = m;
  if (!rows.has(word)) rows.set(word, parentOf(word, bonds?.includes(CIS.slice(0, -1)) ? bonds.match(/\d+'*/g) ?? [] : [], said, first, second));
  if (rows.size > ROWS_KEPT) rows.delete(rows.keys().next().value!);
  const row = rows.get(word);
  if (!row) return [];
  const end = place + word.length;
  if (low[end] === "e") return [{ row, end: end + 1, elided: false }];
  return beforeVowel(low, end) ? [{ row, end, elided: true }] : [];
}
