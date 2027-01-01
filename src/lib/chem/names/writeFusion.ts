/**
 * The name of a fused system from its parts, where it has none of its own (P-25.3.1.3): which ring or rings are the last part (P-25.3.2.4), what
 * is put on them, and the letters and places as low as they can be (P-25.3.4.2.4). One order is written: a part fused to a part that is itself put
 * on the last is not, nor two last parts about one ring (P-25.3.7). `sure`: each choice was made by a rule of the text that is built.
 */
import { factsOf } from "../perception/facts";
import { longestRow, outlineOf } from "../perception/locantFusion";
import { fusedNumberings } from "../perception/locants";
import { monocycleWord } from "./rings";
import { CONTRACTED, HYDROCARBONS } from "./table/fusion";

type Bond = { a: number; b: number };
/** One numbering of a part: its atoms, the locant of each. */
type Way = { atoms: number[]; locants: string[] };
type Part = { rings: number[]; atoms: number[]; word: string; places: string; ways: Way[]; /** Carbon alone, one ring: no places said. */ plain: boolean; /** Benzene and a ring of other atoms (P-25.2.2.4). */ benzo: boolean };
type Put = { part: Part; letters: number[]; at: string[] };

/** The order of P-25.3.2.4 (a), and that of (f). */
const FIRST = ["N", "O", "S", "Se"];
const THEN = ["O", "S", "Se", "N"];
/** Contracted forms that the text keeps for other than preferred names (P-25.3.2.2.3). */
const GENERAL = new Set(["quinoline", "isoquinoline", "acenaphthylene", "perylene"]);
/** More rings than this are not tried. */
const MOST_RINGS = 7;

function order(p: readonly number[], q: readonly number[]): number {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (p[i] !== q[i]) return p[i] - q[i];
  return p.length - q.length;
}
const sorted = (p: readonly number[]) => p.slice().sort((a, b) => a - b);
const key = (l: string) => Number(/^\d+/.exec(l)![0]) * 100 + (/[a-z]/.test(l) ? l.charCodeAt(l.length - 1) - 96 : 0);
const whole = (word: string) => word.replace(/[()]/g, "");

/** `words`: the word of a fused system with a preferred name of its own, by its atoms in the order of their locants. */
export function fusionWord(els: readonly string[], bonds: readonly Bond[], words: (els: readonly string[], bonds: readonly Bond[]) => string | undefined, many: (n: number) => string): { word: string; sure: boolean } | null {
  const { rings } = factsOf({ atoms: els.map((el) => ({ el })), bonds: bonds.map((b) => ({ ...b, order: 1 })) });
  // (two rings of five atoms or more, P-52.2.4.1)
  if (rings.length > MOST_RINGS || rings.filter((r) => r.length > 4).length < 2) return null;
  const sides = rings.map((r) => new Set(r.map((a, i) => [a, r[(i + 1) % r.length]].sort((p, q) => p - q).join("-"))));
  const meet = rings.map((_, i) => rings.flatMap((__, j) => (j !== i && [...sides[i]].some((s) => sides[j].has(s)) ? [j] : [])));
  const kin = (from: readonly number[]): number[][] => {
    const left = new Set(from);
    const out: number[][] = [];
    for (const r of from) {
      if (!left.delete(r)) continue;
      const one = [r];
      for (let i = 0; i < one.length; i++) for (const n of meet[one[i]]) if (left.delete(n)) one.push(n);
      out.push(sorted(one));
    }
    return out;
  };

  const known = new Map<string, Part | null>();
  /** A ring, or rings with a name of their own. */
  const partOf = (set: number[]): Part | null => {
    const id = set.join();
    if (known.has(id)) return known.get(id)!;
    const made = set.length === 1 ? single(set[0]) : several(set);
    known.set(id, made);
    return made;
  };
  const single = (r: number): Part | null => {
    const ring = rings[r];
    const n = ring.length;
    const plain = ring.every((a) => els[a] === "C");
    const turns = ring.flatMap((_, t) => [ring.map((__, i) => ring[(t + i) % n]), ring.map((__, i) => ring[(t - i + n) % n])]);
    const named = turns.flatMap((atoms) => {
      const word = plain ? HYDROCARBONS.find((h) => h.size === n)?.word : monocycleWord(atoms.map((a) => els[a]), many);
      return word ? [{ atoms, word }] : [];
    });
    if (!named.length) return null;
    const [, places, word] = /^(?:([\d,]+)-)?(.*)$/.exec(named[0].word)!;
    return { rings: [r], atoms: [...ring], word, places: places ?? "", plain, benzo: false, ways: named.map(({ atoms }) => ({ atoms, locants: atoms.map((_, i) => String(i + 1)) })) };
  };
  const several = (set: number[]): Part | null => {
    const atoms = [...new Set(set.flatMap((r) => rings[r]))];
    const at = new Map(atoms.map((a, i) => [a, i]));
    const own = [...new Set(set.flatMap((r) => [...sides[r]]))].map((s) => s.split("-").map(Number)).map(([a, b]) => ({ a: at.get(a)!, b: at.get(b)!, order: 1 }));
    const ways = fusedNumberings({ atoms: atoms.map((a) => ({ el: els[a] })), bonds: own }) ?? [];
    for (const way of ways) {
      const name = words(way.atoms.map((i) => els[atoms[i]]), own.map((b) => ({ a: way.atoms.indexOf(b.a), b: way.atoms.indexOf(b.b) })));
      if (!name) continue;
      const [, places, word] = /^(?:([\d,]+)-)?(.*)$/.exec(name)!;
      return { rings: set, atoms, word, places: places ?? "", plain: false, benzo: /^benz/.test(word), ways: ways.map((w) => ({ atoms: w.atoms.map((i) => atoms[i]), locants: w.locants })) };
    }
    return null;
  };

  const sets: number[][] = [];
  for (let bits = 1; bits < 1 << rings.length; bits++) {
    const set = rings.flatMap((_, i) => (bits & (1 << i) ? [i] : []));
    if (set.length < rings.length && set.length < 6 && kin(set).length === 1) sets.push(set);
  }
  const all = sets.flatMap((s) => partOf(s) ?? []);
  const kept = all.filter((p) => p.rings.length > 1 && !p.benzo);
  const benzene = (r: number) => rings[r].length === 6 && rings[r].every((a) => els[a] === "C");
  // (benzene and the ring are one part where that benzene is in no part with a name of its own, P-25.3.5.4, and not one of two alike, P-25.3.5)
  const stands = (p: Part) => {
    if (!p.benzo) return true;
    const [ring, side] = benzene(p.rings[0]) ? [p.rings[1], p.rings[0]] : p.rings;
    return !kept.some((k) => k.rings.includes(side)) && !meet[ring].some((r) => r !== side && benzene(r) && meet[r].length === 1);
  };
  const parts = all.filter(stands);

  /** P-25.3.2.4 (a) to (i), the senior one lower. */
  const ranked = new Map<Part, number[][]>();
  const rank = (p: Part): number[][] => {
    if (!ranked.has(p)) ranked.set(p, rankOf(p));
    return ranked.get(p)!;
  };
  const rankOf = (p: Part): number[][] => {
    const has = p.atoms.map((a) => els[a]).filter((el) => el !== "C");
    const least = (kind: (el: string) => boolean) => p.ways.map((w) => sorted(w.atoms.flatMap((a, i) => (kind(els[a]) ? [key(w.locants[i])] : [])))).sort(order)[0];
    return [
      [Math.min(FIRST.length, ...has.map((el) => FIRST.indexOf(el)))],
      [-p.rings.length],
      p.rings.map((r) => -rings[r].length).sort((a, b) => a - b),
      [-has.length],
      [-new Set(has).size],
      THEN.map((el) => -has.filter((h) => h === el).length),
      // (one ring or two stand in a row always)
      [p.rings.length > 2 ? -longestRow(p.rings.map((r) => rings[r])) : 0],
      least((el) => el !== "C"),
      THEN.flatMap((el) => least((e) => e === el)),
    ];
  };
  const senior = (p: Part, q: Part) => {
    const [a, b] = [rank(p), rank(q)];
    return a.reduce((n, x, i) => n || order(x, b[i]), 0);
  };
  const called = (p: Part) => `${p.places} ${p.word}`;
  const bases = parts.slice().sort(senior);
  const top = bases[0];
  if (!top || (top.plain && rings[top.rings[0]].length < 7)) return null;
  const level = bases.filter((p) => senior(p, top) === 0);
  let sure = level.every((p) => called(p) === called(top));
  const same = level.filter((p) => called(p) === called(top));

  // (two of them about one part: another kind of name, P-25.3.7)
  const core = (p: Part) => (p.benzo ? p.rings.filter((r) => !benzene(r)) : p.rings);
  const twins = all.filter((p) => p.rings.length === core(top).length && partOf(core(top)) && called(p) === called(partOf(core(top))!));
  for (const p of twins)
    for (const q of twins) {
      if (p === q || p.rings.some((r) => q.rings.includes(r))) continue;
      for (const g of kin(rings.map((_, i) => i).filter((i) => !p.rings.includes(i) && !q.rings.includes(i)))) {
        if (![p, q].every((x) => g.some((r) => meet[r].some((m) => x.rings.includes(m))))) continue;
        if (!g.some((r) => called(partOf([r]) ?? p) === called(p))) return null;
        sure = false;
      }
    }

  const prefix = (p: Part) => {
    if (p.plain) return p.word;
    const word = whole(p.word);
    const fused = /^benzo(.+)$/.exec(word);
    if (p.benzo && fused && CONTRACTED[fused[1]]) return `benzo${CONTRACTED[fused[1]][0]}`;
    return (!GENERAL.has(word) && CONTRACTED[word]?.[0]) || `${word.replace(/e$/, "")}o`;
  };
  type Made = { text: string; puts: Put[]; order: number[][] };
  let best: Made | null = null;
  for (const base of same) {
    const on = kin(rings.map((_, i) => i).filter((i) => !base.rings.includes(i))).map((g) => parts.find((p) => p.rings.join() === g.join()));
    if (on.some((p) => !p)) continue;
    const alike = Math.max(...on.map((p) => on.filter((q) => called(q!) === called(p!)).length));
    for (const way of base.ways) {
      const edge = edgeOf(base, way, rings);
      if (!edge) return null;
      const puts = on.map((p) => putOn(p!, edge, sides));
      if (puts.some((p) => !p)) break;
      const cited = (puts as Put[]).sort((p, q) => (prefix(p.part) < prefix(q.part) ? -1 : prefix(p.part) > prefix(q.part) ? 1 : order(p.part.places.split(",").map(Number), q.part.places.split(",").map(Number)) || order(p.letters, q.letters)));
      const places = cited.map((p) => p.at.map(key));
      // (P-25.3.4.2.1 (c), (d), (f), then P-25.3.4.2.4 (a) to (d))
      const ranks = cited.map((p) => p.part).sort(senior).flatMap((p) => rank(p).reduce<number[]>((n, x) => [...n, ...x], []));
      const made = { text: textOf(cited, prefix), puts: cited, order: [[-cited.length], [-alike], ranks, sorted(cited.flatMap((p) => p.letters)), cited.flatMap((p) => p.letters), sorted(places.flat()), places.flat()] };
      const first = best ? made.order.reduce((n, x, i) => n || order(x, best!.order[i]), 0) : -1;
      if (first === 0 && made.text !== best!.text) sure = false;
      if (first < 0) best = made;
    }
  }
  if (!best || !best.text) return null;
  const last = top.plain ? `[${rings[top.rings[0]].length}]annulen(e)` : `${top.places ? `[${top.places}]` : ""}${top.word}`;
  const text = top.plain && best.puts.length === 1 && best.puts[0].part.plain ? best.puts[0].part.word : best.text;
  return { word: text + last, sure: sure && !doubted(els, rings, meet, sets.concat([rings.map((_, i) => i)]), (s) => !!partOf(s), top) };
}

/** The atoms round a part from its locant 1 toward 2 (P-25.3.1.3: side a is 1,2). */
function edgeOf(part: Part, way: Way, rings: readonly (readonly number[])[]): number[] | null {
  const edge = part.rings.length === 1 ? rings[part.rings[0]] : outlineOf(part.rings.map((r) => rings[r]));
  const from = edge ? edge.indexOf(way.atoms[way.locants.indexOf("1")]) : -1;
  if (!edge || from < 0) return null;
  const n = edge.length;
  const second = way.atoms[way.locants.indexOf("2")];
  return [1, n - 1].map((step) => edge.map((_, k) => edge[(from + k * step) % n])).find((w) => w[1] === second) ?? null;
}

/** Where a part stands on the edge of the last one, and the places it is joined by, in the direction of the letters; null where it is not one run. */
function putOn(part: Part, edge: readonly number[], sides: readonly ReadonlySet<string>[]): Put | null {
  const on = edge.flatMap((a, i) => (part.rings.some((r) => sides[r].has([a, edge[(i + 1) % edge.length]].sort((p, q) => p - q).join("-"))) ? [i] : []));
  const shared = part.atoms.filter((a) => edge.includes(a));
  if (!on.length || on.some((l, i) => i > 0 && l !== on[i - 1] + 1) || shared.length !== on.length + 1) return null;
  const run = [...on, on[on.length - 1] + 1].map((l) => edge[l % edge.length]);
  if (part.plain) return { part, letters: on, at: [] };
  const ways = part.ways.map((w) => run.map((a) => w.locants[w.atoms.indexOf(a)])).map((at) => (at.length > 2 ? at.filter((l) => /^\d+$/.test(l)) : at));
  const at = ways.sort((p, q) => order(sorted(p.map(key)), sorted(q.map(key))) || order(p.map(key), q.map(key)))[0];
  return { part, letters: on, at };
}

/** The parts before the last, alike ones together (P-25.3.4.2.3.2, P-25.3.6.1); empty where a word for several is not built. */
function textOf(cited: readonly Put[], prefix: (p: Part) => string): string {
  let text = "";
  for (let i = 0; i < cited.length; ) {
    const { part } = cited[i];
    const alike = cited.filter((p) => prefix(p.part) === prefix(part) && p.part.places === part.places);
    if (alike.length > 3 || (alike.length > 1 && part.places)) return "";
    const said = alike.map((p, k) => `${p.at.map((l) => l + "'".repeat(k)).join()}${p.at.length ? "-" : ""}${p.letters.map((l) => String.fromCharCode(97 + l)).join("")}`);
    text += `${["", "di", "tri"][alike.length - 1]}${part.places ? `[${part.places}]` : ""}${prefix(part)}[${said.join(part.plain ? "," : ":")}]`;
    i += alike.length;
  }
  return text;
}

/**
 * Whether the system, or rings in it, may have a name of their own that has no row (P-25.1.2, P-25.2.1, P-25.2.2.2): then another last part
 * could be the senior one. Carbon alone is sure only for benzene on a ring of seven; three rings of six only where they are none of these.
 */
function doubted(els: readonly string[], rings: readonly (readonly number[])[], meet: readonly number[][], sets: readonly number[][], named: (s: number[]) => boolean, top: Part): boolean {
  if (els.some((el) => !["C", ...FIRST].includes(el))) return true;
  if (els.every((el) => el === "C")) return !(top.plain && rings[top.rings[0]].length === 7 && rings.every((r, i) => i === top.rings[0] || (r.length === 6 && meet[i].length === 1)));
  return sets.some((s) => {
    if (s.length !== 3 || s.some((r) => rings[r].length !== 6) || named(s)) return false;
    const atoms = [...new Set(s.flatMap((r) => rings[r]))];
    const has = atoms.filter((a) => els[a] !== "C");
    // (perimidine; the phenanthrolines; thianthrene, oxanthrene and their kin)
    return has.length > 0 && (atoms.length < 14 || has.length === 2);
  });
}
