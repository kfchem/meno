/**
 * Rings fused together by a name that says of what: "furo[3,2-b]pyridine" (P-25.3.1.3). The ring or rings before the square brackets are put
 * on the sides of the last one that the letters in them say; one or two are read, or three alike, each on the last ring itself, or one on a
 * ring that is (P-25.3.4.1.1); or the first is the one in the middle, with two or more last ones alike about it (P-25.3.7.1). The whole is
 * numbered by perception/locants (`fusionNumbering`). What is not read says so (`why`): a name half understood would be another compound.
 */
import { factsOf } from "../perception/facts";
import { outlineOf } from "../perception/locantFusion";
import { fusionNumbering } from "../perception/locants";
import * as say from "./refusals";
import { arrangements } from "./rings";
import { beforeVowel, fragmentOf, rowOfFusion, type Row } from "./table";
import { TABLE } from "./table/index";
import { ANNULENE, CONTRACTED, HYDROCARBONS } from "./table/fusion";
import { STEMS } from "./table/rings";
import type { Words } from "./words";

/** A ring, or rings with a name of their own, to be fused: its atoms in the order of their locants. */
type Part = { els: string[]; locants: string[]; bonds: { a: number; b: number }[]; /** A single ring of carbon: where it is joined needs no saying. */ plain?: true };
type Named = { part: Part; end: number; /** By its atoms and its size, no name of its own. */ byAtoms?: true; /** By its own parts. */ fused?: true };
/** Several alike from a place on; `closed`: the name is in brackets; `one`: the word with its "di" is also one ring by its atoms ("dioxole"). */
type Several = { from: number; n: number; closed: boolean; one: boolean };
/** Rings put together. */
type Made = { els: string[]; bonds: { a: number; b: number }[]; /** Where rings of one part meet: a ring of another may be put beside it. */ meet?: number[] };
/** A part on a side of the last ring, and a part on it in turn: "benzo[4,5]imidazo[1,2-a]". */
type On = { part: Part; side: string; outer?: { part: Part; side: string } };
type Atoms = { row: Row; n: number; locants: string[] | null }[];

const ring = (els: string[]): Part => ({ els, locants: els.map((_, i) => String(i + 1)), bonds: els.map((_, i) => ({ a: i, b: (i + 1) % els.length })) });
const plain = (size: number): Part => ({ ...ring(Array.from({ length: size }, () => "C")), plain: true });

function partOf(row: Row, structure?: string): Part {
  const f = fragmentOf(row, structure);
  return { els: f.atoms.map((a) => a.el), locants: f.atoms.map((a) => a.locant), bonds: f.bonds.map(({ a, b }) => ({ a, b })) };
}

/** What a ring is called before the one it is fused to (P-25.3.2.2.2, P-25.3.2.2.3): "pyrazolo", "furo". */
const prefixes: { word: string; row?: Row; size?: number }[] = [
  ...HYDROCARBONS.flatMap(({ word, size }) => [{ word, size }, { word: word.slice(0, -1), size }]),
  ...TABLE.filter((r) => r.kind === "parent" && r.mancude && !r.attached).flatMap((row) => {
    const whole = row.word.replace(/[()]/g, "");
    const own = CONTRACTED[whole];
    // (the ring beside benzene is shortened too: "[1]benzofuro", P-25.3.5.4)
    const beside = /^benzo(.+)$/.exec(whole);
    const short = [...(own ?? []), ...((beside && CONTRACTED[beside[1]]) ?? []).map((word) => `benzo${word}`)];
    return [{ word: whole.replace(/e$/, "") + "o", row }, ...short.map((word) => ({ word, row }))];
  }),
];
const starting = new Map<string, typeof prefixes>();
for (const p of prefixes) starting.set(p.word.slice(0, 2), [...(starting.get(p.word.slice(0, 2)) ?? []), p]);

export class Fusions {
  private readonly stops: { said: string; at: number; to: number }[] = [];
  private readonly known = new Map<number, { row: Row; end: number; whole: boolean }[]>();
  constructor(
    private readonly words: () => Words,
    private readonly atoms: (at: number) => { end: number; atoms: Atoms }[],
    private readonly fits: (ending: Row, atoms: Atoms) => boolean,
  ) {}

  /** Why rings that are begun to be fused here are not read, the first of them that is no part of a longer name that is ("benzo[b,f]thiepin" in "dibenzo[b,f]thiepin"). */
  get why(): { said: string; at: number; to: number } | null {
    const inside = (s: { at: number; to: number }) => [...this.known].some(([place, all]) => place < s.at && all.some((f) => f.end >= s.to));
    return this.stops.find((s) => !inside(s)) ?? null;
  }

  private get low() {
    return this.words().text.low;
  }

  /** Every fused system named from its parts at a place; `whole`: its last vowel is there. */
  at(place: number): { row: Row; end: number; whole: boolean }[] {
    const known = this.known.get(place);
    if (known) return known;
    const out: { row: Row; end: number; whole: boolean }[] = [];
    this.known.set(place, out);
    out.push(...this.alone(place));
    // (a name from parts has its brackets, and none begins without one of these words)
    if (!/[a-z]\)?\([\d',a-z:;-]+\)/.test(this.low.slice(place))) return out;
    for (const { from, n, closed, one } of [{ from: place, n: 1, closed: false, one: false }, ...this.several(place)])
      for (const first of this.attached(from, closed)) {
        if (one && (n > 2 || first.byAtoms)) continue;
        const how = this.descriptor(first.end);
        if (!how) continue;
        // (rings of carbon alone need no letter: "benzo[7]annulene", P-25.3.8)
        if (n === 1 && first.part.plain && this.annulene(how.end)) {
          for (const base of this.base(first.end)) out.push(...this.fused(place, base, [{ part: first.part, side: "a" }], 1));
          continue;
        }
        // (the brackets may be the places of the next ring's atoms: "benzo[1,3]dioxole" says no side)
        if (!/[a-z]/.test(how.said)) {
          for (const next of this.attached(how.end)) {
            const on = this.descriptor(next.end);
            if (!on) continue;
            const bases = n === 1 && /[a-z]/.test(on.said) ? this.base(on.end) : [];
            for (const base of bases) out.push(...this.fused(place, base, [{ part: next.part, side: on.said, outer: { part: first.part, side: how.said } }], 1));
            if (!bases.length) this.stop(say.fusedTwice(this.text(place, first.end)), place, how.end);
          }
          continue;
        }
        if (n > 1) {
          const sides = how.said.split(how.said.includes(":") ? ":" : ",");
          for (const base of [...this.base(how.end), ...this.whole(how.end)]) out.push(...this.fused(place, base, sides.map((side) => ({ part: first.part, side })), n));
          continue;
        }
        if (how.said.includes(":")) {
          out.push(...this.about(place, first.part, how));
          continue;
        }
        for (const base of this.base(how.end)) out.push(...this.fused(place, base, [{ part: first.part, side: how.said }], 1));
        for (const second of this.attached(how.end)) {
          const on = this.descriptor(second.end);
          if (!on || !/[a-z]/.test(on.said)) continue;
          for (const base of this.base(on.end)) out.push(...this.fused(place, base, [{ part: first.part, side: how.said }, { part: second.part, side: on.said }], 2));
          for (const third of this.attached(on.end)) if (this.descriptor(third.end)) this.stop(say.fusedMany(this.text(place, third.end)), place, third.end);
        }
        // (both on the last ring, P-25.3.4.1.1, goes before the one on the two together)
        if (!out.length) for (const base of this.whole(how.end)) out.push(...this.fused(place, base, [{ part: first.part, side: how.said }], 1));
      }
    return out;
  }

  /** Several rings alike (P-25.3.6.1, P-25.3.7.1): "di" before the name; "bis" before it in brackets or, in older names, without them. */
  private several(at: number): Several[] {
    return this.words().times(at).flatMap(({ n, end, compound }) => {
      if (!compound) return [{ from: end, n, closed: false, one: this.oneByAtoms(at) }];
      return [{ from: end, n, closed: false, one: false }, ...(this.low[end] === "(" ? [{ from: end + 1, n, closed: true, one: false }] : [])];
    });
  }

  /** Whether one ring by its atoms and its size begins here (P-22.2.2): "dithiazole" may be one, "difuran" is two. */
  private oneByAtoms(at: number): boolean {
    return this.atoms(at).some(({ atoms, end }) => STEMS.some((s) => !s.full && this.fits(s, atoms) && this.low.startsWith(s.word.replace(/\(e\)$/, ""), end)));
  }

  /** Last parts alike about one in the middle (P-25.3.7.1): "benzo[1,2-b:4,5-b']difuran". */
  private about(place: number, middle: Part, how: { said: string; end: number }): { row: Row; end: number; whole: boolean }[] {
    const sides = how.said.split(":");
    const out = this.several(how.end).flatMap(({ from, n, closed, one }) => {
      if (one) return [];
      const bases = this.base(from).flatMap((b) => (!closed ? [b] : b.whole && this.low[b.end] === ")" ? [{ ...b, end: b.end + 1 }] : []));
      return bases.flatMap((base) => this.numbered(place, base, how.said, n === sides.length ? around(middle, base.part, sides) : null, true));
    });
    for (const base of this.base(how.end)) this.stop(say.fusedUnfit(how.said, this.text(place, base.end)), place, base.end);
    return out;
  }

  private text(from: number, to: number) {
    // (round ones stay about a name: "bis([1,3]dioxole)")
    return this.words().text.as.slice(from, to).replace(/\(([^()]*)\)/g, (all, said: string) => (/[a-z]{5}/i.test(said) ? all : `[${said}]`));
  }

  private stop(said: string, at: number, to: number) {
    this.stops.push({ said, at, to });
  }

  /** What stands in the brackets after a ring: "3,2-b". */
  private descriptor(at: number): { said: string; end: number } | null {
    const m = /^\(([\da-z',:;-]+)\)/.exec(this.low.slice(at));
    return m ? { said: m[1], end: at + m[0].length } : null;
  }

  /** The places of a ring's own atoms, in brackets before it. */
  private places(at: number): { key: string | null; from: number } {
    const m = /^\((\d+(?:,\d+)*)\)/.exec(this.low.slice(at));
    return m ? { key: m[1], from: at + m[0].length } : { key: null, from: at };
  }

  /** A ring named by its atoms and its size (P-22.2.2), `ending` what its name ends with after the stem. */
  private byAtoms(from: number, key: string | null, ending: "o" | "", place: number): (Named & { whole: boolean })[] {
    return this.atoms(from).flatMap(({ atoms, end }) => {
      if (atoms[0].locants) return [];
      const els = atoms.flatMap((a) => Array.from({ length: a.n }, () => fragmentOf(a.row).atoms[0].el));
      return STEMS.filter((s) => !s.full && this.fits(s, atoms)).flatMap((s) => {
        const stem = s.word.replace(/\(e\)$/, "");
        const size = s.value!;
        if (!this.low.startsWith(stem + ending, end)) return [];
        const to = end + stem.length + ending.length;
        const whole = !ending && this.low[to] === "e";
        if (!key) {
          const ways = arrangements(size, els);
          if (ways.length === 1) return [{ part: ring(ways[0]), end: whole ? to + 1 : to, whole, byAtoms: true as const }];
          this.stop(say.fusedPlaces(this.text(from, whole ? to + 1 : to)), place, to);
          return [];
        }
        const at = key.split(",").map(Number);
        if (at.length !== els.length || new Set(at).size !== at.length || at.some((n) => n < 1 || n > size)) return [];
        const made = Array.from({ length: size }, () => "C");
        at.forEach((n, i) => (made[n - 1] = els[i]));
        return [{ part: ring(made), end: whole ? to + 1 : to, whole, byAtoms: true as const }];
      });
    });
  }

  private ofRow(row: Row, key: string | null, at: number, to: number): Part[] {
    if (key) return row.isomers?.[key] ? [partOf(row, row.isomers[key])] : [];
    if (row.structure || row.skeleton) return [partOf(row)];
    this.stop(say.fusedPlaces(this.text(at, to)), at, to);
    return [];
  }

  /** A ring that is fused to another: "[1,2,4]triazolo"; `closed`: a bracket ends its name, "bis([1,3]dioxolo)". */
  private attached(at: number, closed = false): Named[] {
    const { key, from } = this.places(at);
    const after = closed ? 1 : 0;
    const words = (starting.get(this.low.slice(from, from + 2)) ?? []).filter((p) => this.low.startsWith(`${p.word}${closed ? ")" : ""}(`, from));
    const kept = words.flatMap((p) => {
      const end = from + p.word.length;
      return (p.size ? (key ? [] : [plain(p.size)]) : this.ofRow(p.row!, key, from, end)).map((part) => ({ part, end: end + after }));
    });
    return kept.length ? kept : this.byAtoms(from, key, "o", at).flatMap((n) => (!closed ? [n] : this.low[n.end] === ")" ? [{ ...n, end: n.end + 1 }] : []));
  }

  /** A ring system by its own name or by its parts, to be bridged (./bridgedFused). */
  system(at: number): { part: Part; end: number; whole: boolean }[] {
    return [...this.base(at).filter(({ part }) => part.bonds.length > part.els.length), ...this.at(at).map(({ row, end, whole }) => ({ part: partOf(row), end, whole }))];
  }

  /** One ring of alternate double bonds by itself (P-22.1.2): "[18]annulene", and "1H-[7]annulene" of an odd number. How its double bonds stand the name does not say. */
  private alone(at: number): { row: Row; end: number; whole: boolean }[] {
    const { key, from } = this.places(at);
    const size = Number(key);
    const annulene = Number.isInteger(size) && size > 5 && size < 100 ? this.annulene(from) : null;
    if (!annulene) return [];
    const odd = size % 2 === 1;
    const structure = `C1${odd ? "" : "=C"}${"C=C".repeat(Math.floor((size - 1) / 2))}1`;
    return [{ row: { word: this.text(at, annulene.end), kind: "parent", structure, mancude: true, locants: Array.from({ length: size }, (_, i) => String(i + 1)), ...(odd ? { hydrogen: "1" } : {}), rule: "P-22.1.2", status: "general", source: "calculated" }, ...annulene }];
  }

  /** The word "annulene" at `at`, or what is left of it before a vowel (P-16.7). */
  private annulene(at: number): { end: number; whole: boolean } | null {
    const end = at + ANNULENE.length;
    if (this.low.startsWith(ANNULENE, at)) return { end, whole: true };
    return this.low.startsWith(ANNULENE.slice(0, -1), at) && beforeVowel(this.low, end - 1) ? { end: end - 1, whole: false } : null;
  }

  /** The ring that others are fused to. */
  private base(at: number): (Named & { whole: boolean })[] {
    const { key, from } = this.places(at);
    const annulene = key ? this.annulene(from) : null;
    if (annulene) return [{ part: plain(Number(key)), ...annulene }];
    const kept = this.words().at(from, "parent").filter((f) => f.row.mancude && !f.row.attached).flatMap((f) => this.ofRow(f.row, key, from, f.end).map((part) => ({ part, end: f.end, whole: !f.elided })));
    return kept.length ? kept : this.byAtoms(from, key, "", at);
  }

  /** A fused system by its name from parts, where others are fused to the whole of it, its sides by its own numbers: "dinaphtho[2,3-b:2',3'-f]thieno[3,2-b]thiophene". */
  private whole(at: number): (Named & { whole: boolean })[] {
    // (of two names only: of more, which are on which is not said)
    const two = (end: number) => (this.low.slice(at, end).match(/[a-z]\)?\([\d',:;-]*[a-z]+[\d',a-z:;-]*\)/g) ?? []).length === 1;
    return this.at(at).filter((f) => two(f.end)).map(({ row, end, whole }) => ({ part: partOf(row), end, whole, fused: true as const }));
  }

  private fused(place: number, base: Named & { whole: boolean }, on: On[], n: number): { row: Row; end: number; whole: boolean }[] {
    // (of a part on a part, the bracket that does not fit)
    const [{ part, side, outer }] = on;
    const said = outer ? (/\d/.test(side) && assembled(base.part, [{ part, side }]) ? outer.side : side) : on.map((o) => o.side).join(on.every((o) => !o.side.includes("-")) ? "," : ":");
    return this.numbered(place, base, said, on.length === n ? assembled(base.part, on, !outer && !base.fused) : null);
  }

  /** The rings put together, by the numbers of the whole; `middle`: about one in the middle. */
  private numbered(place: number, base: Named & { whole: boolean }, said: string, made: Made | null, middle = false): { row: Row; end: number; whole: boolean }[] {
    const name = this.text(place, base.end);
    const stop = (why: string) => (this.stop(why, place, base.end), []);
    if (!made) return stop(say.fusedUnfit(said, name));
    // (two rings on neighbouring sides give the atom between them a fourth ring bond: about one in the middle there are such names, P-25.3.7.1.
    // a ring on a side that ends where the other's own rings meet is ortho-fused like any other, P-25.3.1.1.1)
    if (made.els.some((_, i) => made.bonds.filter((b) => b.a === i || b.b === i).length > (made.els[i] === "C" && made.meet?.includes(i) ? 4 : 3))) return stop(middle ? say.fusedUnnumbered(name) : say.fusedUnfit(said, name));
    const way = fusionNumbering({ atoms: made.els.map((el) => ({ el })), bonds: made.bonds.map((b) => ({ ...b, order: 1 })) }, name);
    if (!way) return stop(say.fusedUnnumbered(name));
    if (way === "own") return stop(say.fusedOwn(name));
    const at = (i: number) => way.atoms.indexOf(i);
    const skeleton = { atoms: way.atoms.map((i, k) => ({ el: made.els[i], charge: 0, h: 0, locant: way.locants[k] })), bonds: made.bonds.map((b) => ({ a: at(b.a), b: at(b.b), order: 1 })), joins: [] };
    return [{ row: rowOfFusion(name, skeleton), end: base.end, whole: base.whole }];
  }
}

/** The atoms round the edge of a part, from its lowest locant toward the next (P-25.3.1.3: side a is 1,2, side b 2,3). */
function edgeOf(part: Part): number[] | null {
  const { rings } = factsOf({ atoms: part.els.map((el) => ({ el })), bonds: part.bonds.map((b) => ({ ...b, order: 1 })) });
  const edge = outlineOf(rings);
  const first = part.locants.indexOf("1");
  const second = part.locants.indexOf("2");
  if (!edge || !edge.includes(first)) return null;
  const from = edge.indexOf(first);
  const n = edge.length;
  const way = [1, n - 1].map((step) => edge.map((_, k) => edge[(from + k * step) % n])).find((w) => w[1] === second);
  return way ?? null;
}

/** The atoms of a part along the sides that letters say, one after the other (P-25.3.1.3). */
function sideOf(part: Part, said: string): number[] | null {
  const edge = edgeOf(part);
  const letters = [...said].map((c) => c.charCodeAt(0) - 97);
  if (!edge || letters.some((l, i) => l >= edge.length || (i > 0 && l !== letters[i - 1] + 1))) return null;
  return [...letters, letters[letters.length - 1] + 1].map((l) => edge[l % edge.length]);
}

/** The atoms of a part that numbers say, `length` of them in a row round its edge; null where that is no row, or more than one. */
function rowOf(part: Part, said: string, length: number): number[] | null {
  const edge = edgeOf(part);
  if (!edge || length >= edge.length) return null;
  const numbers = said.replace(/'/g, "");
  const rows = edge.flatMap((_, i) => [1, edge.length - 1].map((step) => Array.from({ length }, (__, j) => edge[(i + j * step) % edge.length])));
  // (atoms that other rings of the part share need not be said, P-25.3.1.3)
  const fits = rows.filter((r) => [r, r.filter((a) => /^\d+$/.test(part.locants[a]))].some((s) => s.map((a) => part.locants[a]).join() === numbers));
  return fits.length === 1 ? fits[0] : null;
}

/** The one side of a single ring whose two atoms are these, where its two ways on give one compound: then its places need no saying ("oxireno[e]chromene", P-25.3.1.3). */
function onlySide(part: Part, els: readonly string[]): number[] | null {
  const n = part.els.length;
  if (part.bonds.length !== n || els.length !== 2) return null;
  const fits = part.els.flatMap((_, i) => [[i, (i + 1) % n], [(i + 1) % n, i]]).filter(([a, b]) => part.els[a] === els[0] && part.els[b] === els[1]);
  const [row] = fits;
  // (turned round on that side the ring is the same)
  return fits.length === 2 && part.els.every((el, k) => el === part.els[(row[0] + row[1] - k + 2 * n) % n]) ? row : null;
}

/** A part put on rings that are there, the atoms of `row` on those of `onto`: where each of its atoms is then, null where two that meet differ. */
function put(made: Made, part: Part, row: number[], onto: number[]): number[] | null {
  // (an atom two rings share is named in both, P-25.3.2.5.1)
  if (row.some((a, i) => part.els[a] !== made.els[onto[i]])) return null;
  const place = part.els.map((el, a) => (row.includes(a) ? onto[row.indexOf(a)] : made.els.push(el) - 1));
  for (const b of part.bonds) {
    const [p, q] = [place[b.a], place[b.b]];
    if (!made.bonds.some((x) => (x.a === p && x.b === q) || (x.a === q && x.b === p))) made.bonds.push({ a: p, b: q });
  }
  return place;
}

const NUMBERS = "\\d+[a-z]?'*(?:,\\d+[a-z]?'*)*";
/** What the brackets say: "3,2-b", and of a part on a part "3',2':4,5", or "4,5" for a ring of carbon. */
const SIDE = new RegExp(`^(?:(${NUMBERS})-)?([a-z]+)$`);
const ABOUT = new RegExp(`^(${NUMBERS})-([a-z]+)('*)$`);
const PART_ON_PART = new RegExp(`^(?:(${NUMBERS}):)?(${NUMBERS})$`);

/** Whether each number has so many primes: they say which part it is a place of (P-25.3.4.1.1, P-25.3.6.1). */
const primed = (said: string, n: number) => said.split(",").every((l) => l.length - l.replace(/'/g, "").length === n);

/** The atoms of a part where its own rings meet. */
const meeting = (part: Part) => part.els.flatMap((_, i) => (part.bonds.filter((b) => b.a === i || b.b === i).length > 2 ? [i] : []));

/** The rings put together: null where what is said does not fit them, or leaves more than one way; `beside`: whether two sides next to each other may be taken where rings meet. */
function assembled(base: Part, on: readonly On[], beside = false): Made | null {
  const made: Made = { els: base.els.slice(), bonds: base.bonds.slice(), ...(beside ? { meet: meeting(base) } : {}) };
  for (const [k, { part, side, outer }] of on.entries()) {
    const m = SIDE.exec(side);
    const onto = m && sideOf(base, m[2]);
    if (!m || !onto) return null;
    // (the second has primes and the third two, or the same word is used for all without: "2',3'")
    const only = m[1] || part.plain ? null : onlySide(part, onto.map((i) => made.els[i]));
    if (m[1] ? !primed(m[1], 0) && !primed(m[1], k) : !only && (!part.plain || onto.length >= part.els.length)) return null;
    const row = m[1] ? rowOf(part, m[1], onto.length) : only ?? onto.map((_, i) => i);
    const place = row && put(made, part, row, onto);
    if (!place) return null;
    made.meet?.push(...meeting(part).map((a) => place[a]));
    if (!outer) continue;
    // (a ring of carbon at the end needs no places of its own, the ring between all of them: P-25.3.8.2, P-25.3.8.3)
    const o = PART_ON_PART.exec(outer.side);
    if (!o || !m[1] || !primed(m[1], 0) || !primed(o[2], 0) || (o[1] ? !primed(o[1], 1) : !outer.part.plain)) return null;
    const there = rowOf(part, o[2], 2);
    const own = o[1] ? rowOf(outer.part, o[1], 2) : [0, 1];
    if (!there || !own || !put(made, outer.part, own, there.map((a) => place[a]))) return null;
  }
  return made;
}

/** The last parts put about the one in the middle, each where its own numbers and letters say (P-25.3.7.1); null as above. */
function around(middle: Part, last: Part, sides: readonly string[]): Made | null {
  const made: Made = { els: middle.els.slice(), bonds: middle.bonds.slice() };
  for (const [k, side] of sides.entries()) {
    // (the first has no primes, the letters of the second one, of the third two)
    const m = ABOUT.exec(side);
    if (!m || m[3].length !== k || !primed(m[1], 0)) return null;
    const own = sideOf(last, m[2]);
    const onto = own && rowOf(middle, m[1], own.length);
    if (!onto || own.length >= last.els.length || !put(made, last, own, onto)) return null;
  }
  return made;
}
