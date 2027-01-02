/**
 * The name of a fused system from its parts, where it has none of its own (P-25.3.1.3): which ring or rings are the last part (P-25.3.2.4), what
 * is put on them, and the letters and places as low as they can be (P-25.3.4.2.4). Written too: last parts alike about one in the middle
 * (P-25.3.7.1), and one part on a part that is itself on the last (P-25.3.4.1.1); neither with more rings beside them. `sure`: each choice was made by a rule of the text that is built.
 */
import { factsOf } from "../perception/facts";
import { longestRow, outlineOf } from "../perception/locantFusion";
import { fusedNumberings } from "../perception/locants";
import { monocycleWord } from "./rings";
import { CONTRACTED, CONTRACTED_ELSE, HYDROCARBONS } from "./table/fusion";
import { TABLE } from "./table/index";

type Bond = { a: number; b: number };
/** One numbering of a part: its atoms, the locant of each. */
type Way = { atoms: number[]; locants: string[] };
type Part = { rings: number[]; atoms: number[]; word: string; places: string; ways: Way[]; /** Carbon alone, one ring: no places said. */ plain: boolean; /** Benzene and a ring of other atoms (P-25.2.2.4). */ benzo: boolean };
/** `outer`: a part on this one in turn, the places it is joined by, and those of this one it is joined to. */
/** `bare`: a place at an end of the run is a fusion carbon atom's and is not said (P-25.3.8.4). */
type Put = { part: Part; letters: number[]; at: string[]; bare?: boolean; outer?: { part: Part; at: string[]; on: string[] } };
type Made = { text: string; puts: Put[]; order: number[][] };

/** The order of P-25.3.2.4 (a) and (b), and that of (f): table 2.4, with nitrogen first in the one and in its own place in the other. */
const AFTER = ["Te", "P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B", "Al", "Ga", "In", "Tl"];
const FIRST = ["N", "O", "S", "Se", ...AFTER];
const THEN = ["O", "S", "Se", "Te", "N", ...AFTER.slice(1)];
/** Atoms whose systems with a name of their own all have a row. */
const PROVED = ["C", "N", "O", "S", "Se"];
/** More rings than this are not tried. */
const MOST_RINGS = 7;

function order(p: readonly number[], q: readonly number[]): number {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (p[i] !== q[i]) return p[i] - q[i];
  return p.length - q.length;
}
const sorted = (p: readonly number[]) => p.slice().sort((a, b) => a - b);
const key = (l: string) => Number(/^\d+/.exec(l)![0]) * 100 + (/[a-z]/.test(l) ? l.charCodeAt(l.length - 1) - 96 : 0);
const whole = (word: string) => word.replace(/[()]/g, "");
const inOrder = (p: readonly number[][], q: readonly number[][]) => p.reduce((n, x, i) => n || order(x, q[i]), 0);
/** "Bis" and "tris", before a name that begins with its places (P-25.3.4.1.3). */
const timesOf = (n: number) => TABLE.find((r) => r.kind === "times" && r.value === n)?.word;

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
    // (by its orientation too where the table of numbers has it not: tetraphene, s-indacene; only the numberings its word goes with)
    const named = (way: Way) => words(way.atoms.map((i) => els[atoms[i]]), own.map((b) => ({ a: way.atoms.indexOf(b.a), b: way.atoms.indexOf(b.b) })));
    const ways = (fusedNumberings({ atoms: atoms.map((a) => ({ el: els[a] })), bonds: own }, true) ?? []).filter(named);
    for (const way of ways) {
      const name = named(way)!;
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
  // (benzene and the ring are one part where that benzene is a part alone in the name made without such parts, P-25.2.2.4 and P-25.3.5.4, and where that name has no more parts alike, P-25.3.6.1)
  const sideOf = (p: Part) => p.rings.find(benzene)!;
  const apart = all.filter((p) => !p.benzo);
  const without = from(apart);
  if (apart.length === all.length || without?.twins) return without && { word: without.word, sure: without.sure };
  // (where no name is made without them: a benzene in no part with a name of its own, and not one of two alike)
  const inKept = (p: Part) => kept.some((k) => k.rings.includes(sideOf(p)));
  const alone = (r: number, ring: number) => benzene(r) && meet[r].length === 1 && meet[ring].includes(r);
  const ofTwo = (p: Part) => p.rings.some((ring) => !benzene(ring) && alone(sideOf(p), ring) && meet[ring].some((r) => r !== sideOf(p) && alone(r, ring)));
  const parts = all.filter((p) => !p.benzo || (without ? without.alone.includes(sideOf(p)) : !inKept(p) && !ofTwo(p)));
  const joined = parts.length > apart.length ? from(parts) : null;
  if (without && (!joined || without.alike > joined.alike)) return { word: without.word, sure: without.sure && (parts.length === apart.length || !!joined) };
  return joined && { word: joined.word, sure: joined.sure && (without ? without.sure : !all.some((p) => p.benzo && inKept(p))) };

  /** The name from these parts; `alone`: the benzene rings that are parts of it by themselves, `alike`: the most parts alike on the last one, `twins`: several last parts. */
  function from(parts: readonly Part[]): { word: string; sure: boolean; alone: number[]; alike: number; twins: boolean } | null {

  /** Whether the row of a part that was ranked is not known: what is chosen then may be another one's place, and no name is said to be the preferred one. */
  let rowOpen = false;
  /** P-25.3.2.4 (a) to (i), the senior one lower. */
  const ranked = new Map<Part, number[][]>();
  const rank = (p: Part): number[][] => {
    if (!ranked.has(p)) ranked.set(p, rankOf(p));
    return ranked.get(p)!;
  };
  const rankOf = (p: Part): number[][] => {
    // (one ring or two stand in a row always)
    const row = p.rings.length > 2 ? longestRow(p.rings.map((r) => rings[r])) : 0;
    if (row === null) rowOpen = true;
    const has = p.atoms.map((a) => els[a]).filter((el) => el !== "C");
    const least = (kind: (el: string) => boolean) => p.ways.map((w) => sorted(w.atoms.flatMap((a, i) => (kind(els[a]) ? [key(w.locants[i])] : [])))).sort(order)[0];
    return [
      [Math.min(FIRST.length, ...has.map((el) => FIRST.indexOf(el)))],
      [-p.rings.length],
      p.rings.map((r) => -rings[r].length).sort((a, b) => a - b),
      [-has.length],
      [-new Set(has).size],
      THEN.map((el) => -has.filter((h) => h === el).length),
      [-(row ?? 0)],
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

  const prefix = (p: Part) => {
    if (p.plain) return p.word;
    const word = whole(p.word);
    const fused = /^benzo(.+)$/.exec(word);
    if (p.benzo && fused && CONTRACTED[fused[1]]) return `benzo${CONTRACTED[fused[1]][0]}`;
    return (!CONTRACTED_ELSE.has(word) && CONTRACTED[word]?.[0]) || `${word.replace(/e$/, "")}o`;
  };
  const doubt = (last: Part) => doubted(els, rings, meet, sets.concat([rings.map((_, i) => i)]), (s) => !!partOf(s), last);

  // (last parts alike about one in the middle come first, and a benzene ring is then no part of them: P-25.3.5.3, P-25.3.7)
  const core = partOf(top.benzo ? top.rings.filter((r) => !benzene(r)) : top.rings);
  const twins = core ? all.filter((p) => p.rings.length === core.rings.length && called(p) === called(core)) : [];
  const about = twinsAbout(twins, rings.map((_, i) => i), meet, kin);
  if (about.length) {
    const most = Math.max(...about.map((a) => a.last.length));
    // (the most last parts, then the senior one in the middle: P-25.3.7.1, P-25.3.4.2.1 (e))
    const built = about.flatMap(({ last, middle }) => {
      const part = last.length === most && middle ? partOf(middle) : null;
      return part ? [{ last, part }] : [];
    }).sort((p, q) => senior(p.part, q.part));
    if (!built.length) {
      if (about.some((a) => !a.like)) return null;
      sure = false;
    } else {
      if (core!.plain) return null;
      const made = built.filter((m) => senior(m.part, built[0].part) === 0).flatMap(({ last, part }) => multiparent(last, part, rings, sides) ?? []);
      made.sort((p, q) => inOrder(p.order, q.order));
      if (!made.length) return null;
      const { part } = built[0];
      const named = core!.places ? `${timesOf(most)}([${core!.places}]${whole(core!.word)})` : `${many(most)}${core!.word}`;
      const said = (m: Made) => `${part.places ? `[${part.places}]` : ""}${prefix(part)}${m.text}`;
      const other = made.some((m) => inOrder(m.order, made[0].order) === 0 && m.text !== made[0].text) || built.some((m) => senior(m.part, part) === 0 && called(m.part) !== called(part));
      const first = all.filter((p) => !p.benzo).sort(senior)[0];
      // (pairs with more between them than one part, P-25.3.7.3, are not built)
      const more = about.some((a) => a.last.length === most && !(a.middle && partOf(a.middle))) || about.some((a) => a.last.length < most && !built.some((m) => a.last.every((p) => m.last.includes(p))));
      return { word: said(made[0]) + named, sure: !other && !more && !part.benzo && called(first) === called(core!) && !rowOpen && !doubt(core!), alone: [], alike: most, twins: true };
    }
  }

  let best: Made | null = null;
  // (of a part on a part: the first by P-25.3.4.2.1 and P-25.3.4.2.2 in the other order the text can be read in)
  const deep: { made: Made; where: string; other: number[][] }[] = [];
  let further = false;
  for (const base of same) {
    const groups = kin(rings.map((_, i) => i).filter((i) => !base.rings.includes(i)));
    const on = groups.map((g) => parts.find((p) => p.rings.join() === g.join()));
    if (on.some((p) => !p)) {
      const made = groups.length === 1 ? onPart(base, groups[0]) : [];
      if (!made.length) further = true;
      deep.push(...made);
      continue;
    }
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
      const made: Made = { text: textOf(cited, prefix, many), puts: cited, order: [[0], [-cited.length], [-alike], ranks, sorted(cited.flatMap((p) => p.letters)), cited.flatMap((p) => p.letters), sorted(places.flat()), places.flat()] };
      const first = best ? inOrder(made.order, best.order) : -1;
      if (first === 0 && made.text !== best!.text) sure = false;
      if (first < 0) best = made;
    }
  }
  // (no part on a part where there is a way without, P-25.3.4.2.1 (b))
  if (!best && deep.length) {
    const least = (by: (d: (typeof deep)[number]) => number[][]) => deep.slice().sort((p, q) => inOrder(by(p), by(q)))[0];
    best = least((d) => d.made.order).made;
    const at = (w: string) => deep.filter((d) => d.where === w).sort((p, q) => inOrder(p.made.order, q.made.order))[0];
    const kinds = [...new Set(deep.map((d) => d.where))].map(at).sort((p, q) => inOrder(p.other, q.other));
    const ties = deep.some((d) => inOrder(d.made.order, best!.order) === 0 && d.made.text !== best!.text);
    if (further || ties || kinds[0].made.text !== best.text) sure = false;
  }
  if (!best || !best.text) return null;
  const last = top.plain ? `[${rings[top.rings[0]].length}]annulen(e)` : `${top.places ? `[${top.places}]` : ""}${top.word}`;
  const text = top.plain && best.puts.length === 1 && best.puts[0].part.plain ? best.puts[0].part.word : best.text;
  // (the text shows a place left out between two others only, P-25.3.8.4; and a hyphen between a bracket and "s-indacene", P-25.3.4.2.3.1, which is not read yet)
  const placed = best.puts.flatMap((p) => [p.part, ...(p.outer ? [p.outer.part] : [])]);
  const alike = Math.max(...best.puts.map(({ part }) => best!.puts.filter((q) => called(q.part) === called(part)).length));
  return { word: text + last, sure: sure && !rowOpen && !doubt(top) && !best.puts.some((p) => p.bare) && !/\](?:as|s)-/.test(text + last), alone: placed.flatMap((p) => (p.rings.length === 1 && benzene(p.rings[0]) ? p.rings : [])), alike, twins: false };

  /** Every way the senior part of a group is on the last one and the rest of the group, one part, on it (P-25.3.4.2.2); none where that is not built. */
  function onPart(base: Part, group: readonly number[]) {
    const beside = parts.filter((p) => p.rings.length < group.length && p.rings.every((r) => group.includes(r)) && p.rings.some((r) => meet[r].some((m) => base.rings.includes(m)))).sort(senior);
    return beside.filter((p) => senior(p, beside[0]) === 0).flatMap((inner) => {
      const rest = group.filter((r) => !inner.rings.includes(r));
      const outer = parts.find((p) => p.rings.join() === rest.join());
      const both = outer ? inner.atoms.filter((a) => outer.atoms.includes(a)) : [];
      if (!outer || both.length !== 2 || outer.atoms.some((a) => base.atoms.includes(a))) {
        further = true;
        return [];
      }
      if (called(inner) !== called(beside[0])) sure = false;
      return base.ways.flatMap((way) => inner.ways.flatMap((mine) => {
        const edge = edgeOf(base, way, rings);
        const put = edge && putOn(inner, edge, sides, [mine], true);
        if (!put) return [];
        return [both, both.slice().reverse()].flatMap((pair) => outer.ways.map((theirs) => {
          const [on, at] = [mine, theirs].map((w) => pair.map((a) => w.locants[w.atoms.indexOf(a)]));
          const text = `${outer.places ? `[${outer.places}]` : ""}${prefix(outer)}[${outer.plain ? "" : `${at.map((l) => `${l}'`).join()}:`}${on.join()}]${inner.places ? `[${inner.places}]` : ""}${prefix(inner)}[${put.at.join()}-${put.letters.map((l) => String.fromCharCode(97 + l)).join("")}]`;
          const [first, second] = [inner, outer].map((p) => rank(p).reduce<number[]>((n, x) => [...n, ...x], []));
          const letters = [sorted(put.letters), put.letters];
          const [own, here, there] = [put.at, on, outer.plain ? [] : at].map((l) => [sorted(l.map(key)), l.map(key)]);
          // (P-25.3.4.2.1 (f), then P-25.3.4.2.4 (a) to (h); `other`: P-25.3.4.2.2 (b) and (c) before the part on it and the letters)
          return { made: { text, puts: [{ ...put, outer: { part: outer, at, on } }], order: [[1], [-1], [-1], first, second, ...letters, ...own, ...here, ...there] }, where: `${base.rings.join()} ${inner.rings.join()}`, other: [first, ...own, second, ...letters, ...here, ...there] };
        }));
      }));
    });
  }
}
}

/**
 * Last parts alike, two or three, that do not meet and have the same rings between them (P-25.3.7): `middle`, those rings where nothing else is
 * left; `like`: one between them is the same again.
 */
function twinsAbout(twins: readonly Part[], all: readonly number[], meet: readonly number[][], kin: (from: readonly number[]) => number[][]): { last: Part[]; middle?: number[]; like: boolean }[] {
  const apart = (p: Part, q: Part) => !p.rings.some((r) => q.rings.includes(r) || meet[r].some((m) => q.rings.includes(m)));
  const pairs = twins.flatMap((p, i) => twins.slice(i + 1).filter((q) => apart(p, q)).map((q) => [p, q]));
  const threes = pairs.flatMap(([p, q]) => twins.slice(twins.indexOf(q) + 1).filter((t) => apart(p, t) && apart(q, t)).map((t) => [p, q, t]));
  return [...pairs, ...threes].flatMap((last) => {
    const rest = kin(all.filter((r) => !last.some((p) => p.rings.includes(r))));
    return rest.filter((g) => last.every((p) => g.some((r) => meet[r].some((m) => p.rings.includes(m))))).map((g) => ({ last, middle: rest.length === 1 ? g : undefined, like: twins.some((p) => p.rings.every((r) => g.includes(r))) }));
  });
}

/** The places and letters of last parts about one in the middle, as low as they can be (P-25.3.4.2.4 (a) to (d)); null where one is not on a side. */
function multiparent(last: readonly Part[], middle: Part, rings: readonly (readonly number[])[], sides: readonly ReadonlySet<string>[]): Made | null {
  let best: Made | null = null;
  for (const way of middle.ways) {
    const each = last.map((p) => p.ways.flatMap((own) => {
      const edge = edgeOf(p, own, rings);
      // (the letters are those of the last part, the places those of the middle one)
      return (edge && putOn(middle, edge, sides, [way], true)) || [];
    }));
    for (const puts of each.reduce<Put[][]>((all, some) => all.flatMap((a) => some.map((p) => [...a, p])), [[]])) {
      const cited = puts.slice().sort((p, q) => order(p.letters, q.letters) || order(p.at.map(key), q.at.map(key)));
      const [letters, at] = [cited.flatMap((p) => p.letters), cited.flatMap((p) => p.at.map(key))];
      const text = `[${cited.map((p, k) => `${p.at.join()}-${p.letters.map((l) => String.fromCharCode(97 + l) + "'".repeat(k)).join("")}`).join(":")}]`;
      const made: Made = { text, puts: cited, order: [sorted(letters), letters, sorted(at), at] };
      if (!best || inOrder(made.order, best.order) < 0) best = made;
    }
  }
  return best;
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

/** Where a part stands on the edge of the last one, and the places it is joined by (`said`), in the direction of the letters; null where it is not one run. */
function putOn(part: Part, edge: readonly number[], sides: readonly ReadonlySet<string>[], by: readonly Way[] = part.ways, said = !part.plain): Put | null {
  const on = edge.flatMap((a, i) => (part.rings.some((r) => sides[r].has([a, edge[(i + 1) % edge.length]].sort((p, q) => p - q).join("-"))) ? [i] : []));
  const shared = part.atoms.filter((a) => edge.includes(a));
  if (!on.length || on.some((l, i) => i > 0 && l !== on[i - 1] + 1) || shared.length !== on.length + 1) return null;
  const run = [...on, on[on.length - 1] + 1].map((l) => edge[l % edge.length]);
  if (!said) return { part, letters: on, at: [] };
  const ways = by.map((w) => run.map((a) => w.locants[w.atoms.indexOf(a)])).map((all) => ({ at: all.length > 2 ? all.filter((l) => /^\d+$/.test(l)) : all, bare: all.length > 2 && [all[0], all[all.length - 1]].some((l) => !/^\d+$/.test(l)) }));
  const { at, bare } = ways.sort((p, q) => order(sorted(p.at.map(key)), sorted(q.at.map(key))) || order(p.at.map(key), q.at.map(key)))[0];
  return { part, letters: on, at, bare };
}

/** The parts before the last, alike ones together (P-25.3.4.2.3.2, P-25.3.6.1); empty where a word for several is not built. */
function textOf(cited: readonly Put[], prefix: (p: Part) => string, many: (n: number) => string): string {
  let text = "";
  for (let i = 0; i < cited.length; ) {
    const { part } = cited[i];
    const alike = cited.filter((p) => prefix(p.part) === prefix(part) && p.part.places === part.places);
    if (alike.length > 3) return "";
    const said = alike.map((p, k) => `${p.at.map((l) => l + "'".repeat(k)).join()}${p.at.length ? "-" : ""}${p.letters.map((l) => String.fromCharCode(97 + l)).join("")}`);
    const name = `${part.places ? `[${part.places}]` : ""}${prefix(part)}`;
    text += `${alike.length === 1 ? name : part.places ? `${timesOf(alike.length)}(${name})` : many(alike.length) + name}[${said.join(part.plain ? "," : ":")}]`;
    i += alike.length;
  }
  return text;
}

/**
 * Whether the system, or rings in it, may have a name of their own that has no row (P-25.1.2, P-25.2.1, P-25.2.2.2): then another last part
 * could be the senior one. Carbon alone is sure only for benzene on a ring of seven; three rings of six only where they are none of these.
 */
function doubted(els: readonly string[], rings: readonly (readonly number[])[], meet: readonly number[][], sets: readonly number[][], named: (s: number[]) => boolean, top: Part): boolean {
  if (els.some((el) => !PROVED.includes(el))) return true;
  // (benzene on a ring of eight or more with two other atoms, and more rings: which way such a system is numbered is not proved, P-25.3.3.1)
  const benzene = (r: readonly number[]) => r.length === 6 && r.every((a) => els[a] === "C");
  if (rings.some((r, i) => r.length > 7 && r.filter((a) => els[a] !== "C").length > 1 && meet[i].some((k) => benzene(rings[k])))) return true;
  if (els.every((el) => el === "C")) return !(top.plain && rings[top.rings[0]].length === 7 && rings.every((r, i) => i === top.rings[0] || (r.length === 6 && meet[i].length === 1)));
  return sets.some((s) => {
    if (s.length !== 3 || s.some((r) => rings[r].length !== 6) || named(s)) return false;
    const atoms = [...new Set(s.flatMap((r) => rings[r]))];
    const has = atoms.filter((a) => els[a] !== "C");
    // (perimidine; the phenanthrolines; thianthrene, oxanthrene and their kin)
    return has.length > 0 && (atoms.length < 14 || has.length === 2);
  });
}
