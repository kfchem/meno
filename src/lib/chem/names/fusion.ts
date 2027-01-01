/**
 * Rings fused together by a name that says of what: "furo[3,2-b]pyridine" (P-25.3.1.3). The ring or rings before the square brackets are put
 * on the sides of the last one that the letters in them say; one or two are read, each on the last ring itself, and the whole is
 * numbered by perception/locants (`fusionNumbering`). What is not read says so (`why`): a name half understood would be another compound.
 */
import { factsOf } from "../perception/facts";
import { outlineOf } from "../perception/locantFusion";
import { fusionNumbering } from "../perception/locants";
import * as say from "./refusals";
import { arrangements } from "./rings";
import { fragmentOf, rowOfFusion, type Row } from "./table";
import { TABLE } from "./table/index";
import { ANNULENE, CONTRACTED, HYDROCARBONS } from "./table/fusion";
import { STEMS } from "./table/rings";
import type { Words } from "./words";

/** A ring, or rings with a name of their own, to be fused: its atoms in the order of their locants. */
type Part = { els: string[]; locants: string[]; bonds: { a: number; b: number }[]; /** A single ring of carbon: where it is joined needs no saying. */ plain?: true };
type Named = { part: Part; end: number };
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
  /** Why rings that are begun to be fused here are not read, the first of them. */
  why: { said: string; at: number; to: number } | null = null;
  private readonly known = new Map<number, { row: Row; end: number; whole: boolean }[]>();
  constructor(
    private readonly words: () => Words,
    private readonly atoms: (at: number) => { end: number; atoms: Atoms }[],
    private readonly fits: (ending: Row, atoms: Atoms) => boolean,
  ) {}

  private get low() {
    return this.words().text.low;
  }

  /** Every fused system named from its parts at a place; `whole`: its last vowel is there. */
  at(place: number): { row: Row; end: number; whole: boolean }[] {
    const known = this.known.get(place);
    if (known) return known;
    const out: { row: Row; end: number; whole: boolean }[] = [];
    this.known.set(place, out);
    // (a name from parts has its brackets, and none begins without one of these words)
    if (!/[a-z]\([\d',a-z:-]+\)/.test(this.low.slice(place))) return out;
    const two = /^di(?=[a-z])/.test(this.low.slice(place)) ? [{ from: place + 2, n: 2 }] : /^(?:tri|tetra)benzo?\(/.test(this.low.slice(place)) ? [{ from: this.low.indexOf("benz", place), n: 3 }] : [];
    for (const { from, n } of [{ from: place, n: 1 }, ...two])
      for (const first of this.attached(from)) {
        const how = this.descriptor(first.end);
        if (!how) continue;
        const sides = how.said.split(n > 1 && !how.said.includes(":") ? "," : ":");
        // (rings of carbon alone need no letter: "benzo[7]annulene", P-25.3.8)
        if (n === 1 && first.part.plain && this.low.startsWith(ANNULENE, how.end)) {
          for (const base of this.base(first.end)) out.push(...this.fused(place, base, [{ part: first.part, side: "a" }], 1));
          continue;
        }
        // (the brackets may be the places of the next ring's atoms: "benzo[1,3]dioxole" says no side)
        if (!/[a-z]/.test(how.said)) {
          if (this.attached(how.end).some((next) => /[a-z]/.test(this.descriptor(next.end)?.said ?? ""))) this.stop(say.fusedTwice(this.low.slice(from, first.end)), place, how.end);
          continue;
        }
        if (n > 2) {
          for (const base of this.base(how.end)) this.stop(say.fusedMany(this.text(how.end, base.end)), place, base.end);
          continue;
        }
        if (n === 2) {
          for (const base of this.base(how.end)) out.push(...this.fused(place, base, sides.map((side) => ({ part: first.part, side })), n));
          continue;
        }
        for (const base of this.base(how.end)) out.push(...this.fused(place, base, [{ part: first.part, side: how.said }], 1));
        for (const second of this.attached(how.end)) {
          const on = this.descriptor(second.end);
          if (!on || !/[a-z]/.test(on.said)) continue;
          for (const base of this.base(on.end)) out.push(...this.fused(place, base, [{ part: first.part, side: how.said }, { part: second.part, side: on.said }], 2));
          for (const third of this.attached(on.end)) if (this.descriptor(third.end)) this.stop(say.fusedMany(this.text(place, third.end)), place, third.end);
        }
      }
    return out;
  }

  private text(from: number, to: number) {
    return this.words().text.as.slice(from, to).replace(/\(/g, "[").replace(/\)/g, "]");
  }

  private stop(said: string, at: number, to: number) {
    this.why = this.why ?? { said, at, to };
  }

  /** What stands in the brackets after a ring: "3,2-b". */
  private descriptor(at: number): { said: string; end: number } | null {
    const m = /^\(([\da-z',:-]+)\)/.exec(this.low.slice(at));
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
          if (ways.length === 1) return [{ part: ring(ways[0]), end: whole ? to + 1 : to, whole }];
          this.stop(say.fusedPlaces(this.text(from, whole ? to + 1 : to)), place, to);
          return [];
        }
        const at = key.split(",").map(Number);
        if (at.length !== els.length || new Set(at).size !== at.length || at.some((n) => n < 1 || n > size)) return [];
        const made = Array.from({ length: size }, () => "C");
        at.forEach((n, i) => (made[n - 1] = els[i]));
        return [{ part: ring(made), end: whole ? to + 1 : to, whole }];
      });
    });
  }

  private ofRow(row: Row, key: string | null, at: number, to: number): Part[] {
    if (key) return row.isomers?.[key] ? [partOf(row, row.isomers[key])] : [];
    if (row.structure || row.skeleton) return [partOf(row)];
    this.stop(say.fusedPlaces(this.text(at, to)), at, to);
    return [];
  }

  /** A ring that is fused to another: "[1,2,4]triazolo". */
  private attached(at: number): Named[] {
    const { key, from } = this.places(at);
    const words = (starting.get(this.low.slice(from, from + 2)) ?? []).filter((p) => this.low.startsWith(`${p.word}(`, from));
    const kept = words.flatMap((p) => {
      const end = from + p.word.length;
      return (p.size ? (key ? [] : [plain(p.size)]) : this.ofRow(p.row!, key, from, end)).map((part) => ({ part, end }));
    });
    return kept.length ? kept : this.byAtoms(from, key, "o", at);
  }

  /** The ring that others are fused to. */
  private base(at: number): (Named & { whole: boolean })[] {
    const { key, from } = this.places(at);
    if (key && this.low.startsWith(ANNULENE, from)) {
      const end = from + ANNULENE.length;
      return [{ part: plain(Number(key)), end, whole: true }];
    }
    const kept = this.words().at(from, "parent").filter((f) => f.row.mancude && !f.row.attached).flatMap((f) => this.ofRow(f.row, key, from, f.end).map((part) => ({ part, end: f.end, whole: !f.elided })));
    return kept.length ? kept : this.byAtoms(from, key, "", at);
  }

  private fused(place: number, base: Named & { whole: boolean }, on: { part: Part; side: string }[], n: number): { row: Row; end: number; whole: boolean }[] {
    const name = this.text(place, base.end);
    const stop = (said: string) => (this.stop(said, place, base.end), []);
    if (on.length !== n) return stop(say.fusedUnfit(on.map((o) => o.side).join(), name));
    const made = assembled(base.part, on);
    if (!made) return stop(say.fusedUnfit(on.map((o) => o.side).join(":"), name));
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

/** The rings put together: null where what is said does not fit them, or leaves more than one way. */
function assembled(base: Part, on: readonly { part: Part; side: string }[]): { els: string[]; bonds: { a: number; b: number }[] } | null {
  const edge = edgeOf(base);
  if (!edge) return null;
  const els = base.els.slice();
  const bonds = base.bonds.slice();
  const taken = new Set<number>();
  for (const [k, { part, side }] of on.entries()) {
    const m = /^(?:(\d+[a-z]?'*(?:,\d+[a-z]?'*)*)-)?([a-z]+)'*$/.exec(side);
    if (!m) return null;
    const letters = [...m[2]].map((c) => c.charCodeAt(0) - 97);
    if (letters.some((l, i) => l >= edge.length || (i > 0 && l !== letters[i - 1] + 1) || taken.has(l))) return null;
    letters.forEach((l) => taken.add(l));
    const sides = [...letters, letters[letters.length - 1] + 1].map((l) => edge[l % edge.length]);
    const ring = edgeOf(part);
    if (!ring || sides.length >= ring.length) return null;
    let run: number[];
    if (m[1]) {
      // (the second of two has primes, or the same word is used for both without: "2',3'")
      const said = m[1].split(",");
      if (said.some((l) => l.endsWith("''") || (k === 0 && l.endsWith("'")))) return null;
      const numbers = said.map((l) => l.replace(/'/g, ""));
      const runs = ring.flatMap((_, i) => [1, ring.length - 1].map((step) => sides.map((__, j) => ring[(i + j * step) % ring.length])));
      // (atoms that other rings of the part share need not be said, P-25.3.1.3)
      const fits = runs.filter((r) => [r, r.filter((a) => /^\d+$/.test(part.locants[a]))].some((s) => s.map((a) => part.locants[a]).join() === numbers.join()));
      if (fits.length !== 1) return null;
      run = fits[0];
    } else {
      if (!part.plain) return null;
      run = sides.map((_, i) => ring[i]);
    }
    // (an atom two rings share is named in both, P-25.3.2.5.1)
    const place = new Map(run.map((a, i) => [a, sides[i]]));
    if ([...place].some(([a, to]) => part.els[a] !== els[to])) return null;
    part.els.forEach((el, a) => {
      if (place.has(a)) return;
      place.set(a, els.length);
      els.push(el);
    });
    for (const b of part.bonds) {
      const [p, q] = [place.get(b.a)!, place.get(b.b)!];
      if (!bonds.some((x) => (x.a === p && x.b === q) || (x.a === q && x.b === p))) bonds.push({ a: p, b: q });
    }
  }
  // (two rings on neighbouring sides would give the atom between them a fourth ring bond)
  return els.every((_, i) => bonds.filter((b) => b.a === i || b.b === i).length < 4) ? { els, bonds } : null;
}
