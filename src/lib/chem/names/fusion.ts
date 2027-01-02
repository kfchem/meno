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
import { beforeVowel, fragmentOf, rowOfFusion, structuresOf, type Row } from "./table";
import { TABLE } from "./table/index";
import { ANNULENE, CONTRACTED, HYDROCARBONS, LARGE_STEMS, NUMBERED_TWO_WAYS } from "./table/fusion";
import { STEMS } from "./table/rings";
import type { Words } from "./words";

/** A ring, or rings with a name of their own, to be fused: its atoms in the order of their locants. */
type Part = { els: string[]; locants: string[]; bonds: { a: number; b: number }[]; /** A single ring of carbon: where it is joined needs no saying. */ plain?: true };
type Named = { part: Part; end: number; /** By its atoms and its size, no name of its own. */ byAtoms?: true };
/** Several alike from a place on; `closed`: the name is in brackets; `one`: the word with its "di" is also one ring by its atoms ("dioxole"). */
type Several = { from: number; n: number; closed: boolean; one: boolean };
/** Rings put together. */
type Made = { els: string[]; bonds: { a: number; b: number }[]; /** The bonds two of them share, each between its lower and its higher atom. */ shared: Set<string> };
/** A part on a side of the last ring. */
type On = { part: Part; side: string };
/** A ring of a name, or `n` alike, and what its brackets say: "3,2-b", on the last ring; "3',2':4,5", on one named after it. */
type Item = { part: Part; n: number; said: string };
/** More rings than this before the last one are not tried. */
const MOST_PARTS = 6;
type Atoms = { row: Row; n: number; locants: string[] | null }[];

const ring = (els: string[]): Part => ({ els, locants: els.map((_, i) => String(i + 1)), bonds: els.map((_, i) => ({ a: i, b: (i + 1) % els.length })) });
const plain = (size: number): Part => ({ ...ring(Array.from({ length: size }, () => "C")), plain: true });

function partOf(row: Row, structure?: string): Part {
  const f = fragmentOf(row, structure);
  return { els: f.atoms.map((a) => a.el), locants: f.atoms.map((a) => a.locant), bonds: f.bonds.map(({ a, b }) => ({ a, b })) };
}

const BENZENE = TABLE.find((r) => r.kind === "parent" && r.structure === "C1=CC=CC=C1");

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
/** What ends the name of a ring by its atoms and its size. */
const ENDS = [...STEMS.filter((s) => !s.full).map((s) => ({ row: s, word: s.word.replace(/\(e\)$/, ""), size: s.value! })), ...LARGE_STEMS.map((s) => ({ row: null, ...s }))];
/** Of these the large ones, which beside benzene have no row of their own in the table. */
const LARGE_ENDS = ENDS.filter((s) => !s.row);

const starting = new Map<string, typeof prefixes>();
for (const p of prefixes) starting.set(p.word.slice(0, 2), [...(starting.get(p.word.slice(0, 2)) ?? []), p]);

export class Fusions {
  private readonly stops: { said: string; at: number; to: number }[] = [];
  /** Why rings that are begun to be fused here are not read, the first of them that is no part of a longer name that is ("benzo[b,f]thiepin" in "dibenzo[b,f]thiepin"). */
  get why(): { said: string; at: number; to: number } | null {
    const inside = (s: { at: number; to: number }) => [...this.known].some(([place, all]) => place < s.at && all.some((f) => f.end >= s.to));
    return this.stops.find((s) => !inside(s)) ?? null;
  }
  private readonly known = new Map<number, { row: Row; end: number; whole: boolean }[]>();
  /** The rings of the name being read whose places are not said, and how many ways each can be; `taken`: the way now tried. */
  private open = new Map<string, number>();
  private taken: { word: string; way: number } | null = null;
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
    const { open, taken } = this;
    const stops = this.stops.length;
    this.open = new Map();
    this.taken = null;
    out.push(...this.read(place));
    // ("dithiolo[4,3-b]pyrrole": a ring without its places is read where only one way of them fits the sides and atoms that are said)
    if (!out.length && this.open.size === 1) {
      const [[word, n]] = this.open;
      const ways = Array.from({ length: n }, (_, way) => ((this.taken = { word, way }), this.read(place))).filter((w) => w.length);
      if (ways.length === 1) {
        out.push(...ways[0]);
        this.stops.length = stops;
      }
    }
    this.open = open;
    this.taken = taken;
    return out;
  }

  private read(place: number): { row: Row; end: number; whole: boolean }[] {
    const out = this.alone(place);
    for (const { part, end, whole } of this.placedFirst(place, true)) {
      const skeleton = { atoms: part.els.map((el, i) => ({ el, charge: 0, h: 0, locant: part.locants[i] })), bonds: part.bonds.map((b) => ({ ...b, order: 1 })), joins: [] };
      out.push({ row: rowOfFusion(this.text(place, end), skeleton), end, whole });
    }
    // (a name from parts has its brackets, and none begins without one of these words)
    if (!/[a-z]\)?\([\d',a-z:;-]+\)/.test(this.low.slice(place))) return out;
    // (each on the last ring or on one named after it goes before the one on all the others together, P-25.3.4.1.1)
    out.push(...this.branched(place));
    if (out.length) return out;
    for (const { from, n, first, how } of this.begun(place)) {
      // (rings of carbon alone need no letter: "benzo[7]annulene", P-25.3.8)
      if (n === 1 && first.part.plain && this.annulene(how.end)) {
        for (const base of this.base(first.end)) out.push(...this.fused(place, base, [{ part: first.part, side: "a" }], 1));
        continue;
      }
      // (the brackets may be the places of the next ring's atoms: "benzo[1,3]dioxole" says no side)
      if (!onLast(how.said)) continue;
      if (n > 1) {
        const sides = how.said.split(how.said.includes(":") ? ":" : ",").map((side) => ({ part: first.part, side }));
        for (const base of this.base(how.end)) out.push(...this.fused(place, base, sides, n));
        for (const base of this.whole(how.end)) out.push(...this.fused(place, base, sides, n, true));
        continue;
      }
      if (how.said.includes(":")) {
        out.push(...this.about(place, first.part, how));
        continue;
      }
      for (const base of this.base(how.end)) out.push(...this.fused(from, base, [{ part: first.part, side: how.said }], 1));
      if (!out.length) for (const base of this.whole(how.end)) out.push(...this.fused(from, base, [{ part: first.part, side: how.said }], 1, true));
    }
    return out;
  }

  /** What can begin a name from parts at a place: a ring or several alike, and the brackets after it. */
  private begun(place: number): { from: number; n: number; first: Named; how: { said: string; end: number } }[] {
    return [{ from: place, n: 1, closed: false, one: false }, ...this.several(place)].flatMap(({ from, n, closed, one }) =>
      this.attached(from, closed).flatMap((first) => {
        const how = one && (n > 2 || first.byAtoms) ? null : this.descriptor(first.end);
        return how ? [{ from, n, first, how }] : [];
      }),
    );
  }

  /** Every row of rings with their brackets from a place on, `end` where the last one's are closed. */
  private rows(place: number, most = MOST_PARTS): { items: Item[]; end: number }[] {
    return this.begun(place).flatMap(({ n, first, how }) => {
      const item = { part: first.part, n, said: how.said };
      return [{ items: [item], end: how.end }, ...(most > 1 ? this.rows(how.end, most - 1).map((r) => ({ items: [item, ...r.items], end: r.end })) : [])];
    });
  }

  /** Two or more different rings before the last one, each on it or on one of the others (P-25.3.4.1.1): "cyclopropa[4,5]cyclopenta[1,2-c]furan". */
  private branched(place: number): { row: Row; end: number; whole: boolean }[] {
    return this.rows(place).filter((r) => r.items.length > 1).flatMap(({ items, end }) =>
      this.base(end).flatMap((base) => {
        // (a ring of carbon alone at the end needs no letter: "cyclopenta[1,3]cyclopropa[1,2]benzene", P-25.3.8)
        const [near] = items.slice(-1);
        const bare = near.n === 1 && !onLast(near.said) && base.part.bonds.length === base.part.els.length && base.part.els.every((el) => el === "C");
        const made = grown(base.part, bare ? [...items.slice(0, -1), { ...near, said: `${near.said}-a` }] : items);
        return this.numbered(place, base, "failed" in made ? made.failed : "", "failed" in made ? null : made);
      }),
    );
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
    const text = this.words().text.as.slice(from, to).replace(/\(([^()]*)\)/g, (all, said: string) => (/[a-z]{5}/i.test(said) ? all : `[${said}]`));
    return text.replace(/(^|[\])]-?)(\d+(?:,\d+)*)-(?=[a-z])/gi, (_, before: string, said: string) => `${before.slice(0, 1)}[${said}]`);
  }

  private stop(said: string, at: number, to: number) {
    if (!this.taken) this.stops.push({ said, at, to });
  }

  /** A ring whose places are not said, between `at` and `to`: the one there is, or the one now tried. */
  private unsaid(ways: Part[], at: number, to: number, place = at): Part[] {
    const word = this.low.slice(at, to).replace(/[eo]$/, "");
    if (ways.length === 1) return ways;
    if (this.taken) return this.taken.word === word ? ways.slice(this.taken.way, this.taken.way + 1) : [];
    this.stop(say.fusedPlaces(this.text(at, to)), place, to);
    this.open.set(word, ways.length);
    return [];
  }

  /** What stands in the brackets after a ring: "3,2-b". */
  private descriptor(at: number): { said: string; end: number } | null {
    const m = /^\(([\da-z',:;-]+)\)/.exec(this.low.slice(at));
    return m ? { said: m[1], end: at + m[0].length } : null;
  }

  /** The places of a ring's own atoms before it: in brackets, or as they stand before the ring by itself, "1,2,4-triazolo[3,4-b]", "[4,5-g]-1-benzopyran". */
  private places(at: number): { key: string | null; from: number } {
    const m = /^(?:\((\d+(?:,\d+)*)\)|-?(\d+(?:,\d+)*)-(?=[a-z]))/.exec(this.low.slice(at));
    return m ? { key: m[1] ?? m[2], from: at + m[0].length } : { key: null, from: at };
  }

  /** A ring named by its atoms and its size (P-22.2.2), `ending` what its name ends with after the stem. */
  private byAtoms(from: number, key: string | null, ending: "o" | "", place: number): (Named & { whole: boolean })[] {
    return this.atoms(from).flatMap(({ atoms, end }) => {
      if (atoms[0].locants) return [];
      const els = atoms.flatMap((a) => Array.from({ length: a.n }, () => fragmentOf(a.row).atoms[0].el));
      return ENDS.filter((s) => !s.row || this.fits(s.row, atoms)).flatMap(({ word: stem, size }) => {
        if (!this.low.startsWith(stem + ending, end)) return [];
        const to = end + stem.length + ending.length;
        const whole = !ending && this.low[to] === "e";
        if (!key) return this.unsaid(arrangements(size, els).map(ring), from, whole ? to + 1 : to, place).map((part) => ({ part, end: whole ? to + 1 : to, whole, byAtoms: true as const }));
        const at = key.split(",").map(Number);
        if (at.length !== els.length || new Set(at).size !== at.length || at.some((n) => n < 1 || n > size)) return [];
        const made = Array.from({ length: size }, () => "C");
        at.forEach((n, i) => (made[n - 1] = els[i]));
        return [{ part: ring(made), end: whole ? to + 1 : to, whole, byAtoms: true as const }];
      });
    });
  }

  /** A ring of more than ten atoms beside benzene (P-25.2.2.4): "benzoxacyclotetradecine", `key` the places of its atoms in the two together. */
  private besideBenzene(from: number, key: string): (Named & { whole: boolean })[] {
    const places = key.split(",").map(Number);
    return ["benzo", "benz"].filter((w) => this.low.startsWith(w, from)).flatMap((w) => this.atoms(from + w.length)).flatMap(({ atoms, end }) =>
      LARGE_ENDS.filter((s) => !atoms[0].locants && this.low.startsWith(s.word, end)).flatMap(({ word, size }) => {
        const own = atoms.flatMap((a) => Array.from({ length: a.n }, () => fragmentOf(a.row).atoms[0].el));
        if (places.length !== own.length || new Set(places).size !== own.length || places.some((n) => n < 1 || n > size - 2)) return [];
        const to = end + word.length;
        const whole = this.low[to] === "e";
        // (the large ring from the atom beside benzene on, then the two they share, then the rest of benzene)
        const els = Array.from({ length: size + 4 }, (_, i) => own[places.indexOf(i + 1)] ?? "C");
        const bonds = [...els.slice(1).map((_, i) => ({ a: i, b: i + 1 })), { a: size - 1, b: 0 }, { a: els.length - 1, b: size - 2 }];
        const way = fusionNumbering({ atoms: els.map((el) => ({ el })), bonds: bonds.map((b) => ({ ...b, order: 1 })) }, this.text(from, to));
        if (!way || way === "own") return [];
        const at = (i: number) => way.atoms.indexOf(i);
        // (the places said are those the rule gives, or the name is not read)
        if (places.some((n, k) => els[way.atoms[way.locants.indexOf(String(n))]] !== own[k])) return [];
        return [{ part: { els: way.atoms.map((i) => els[i]), locants: way.locants, bonds: bonds.map(({ a, b }) => ({ a: at(a), b: at(b) })) }, end: whole ? to + 1 : to, whole }];
      }),
    );
  }

  private ofRow(row: Row, key: string | null, at: number, to: number): Part[] {
    if (key) return row.isomers?.[key] ? [partOf(row, row.isomers[key])] : [];
    if (row.structure || row.skeleton) return [partOf(row)];
    return this.unsaid(row.late ? [] : structuresOf(row).map((s) => partOf(row, s)), at, to);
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
    return [...this.base(at).filter(({ part }) => part.bonds.length > part.els.length), ...this.placedFirst(at, false), ...this.at(at).map(({ row, end, whole }) => ({ part: partOf(row), end, whole }))];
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
    const kept = this.words().at(from, "parent").filter((f) => (f.row.mancude || f.row === BENZENE) && !f.row.attached).flatMap((f) => this.ofRow(f.row, key, from, f.end).map((part) => ({ part, end: f.end, whole: !f.elided })));
    if (kept.length) return kept;
    const beside = key ? this.besideBenzene(from, key) : [];
    return beside.length ? beside : this.byAtoms(from, key, "", at);
  }

  /** A ring beside benzene with the places of its atoms before the whole word and no brackets about them (P-25.2.2.4): "1-benzoxepine"; `large`: of more than ten atoms only. */
  private placedFirst(at: number, large: boolean): (Named & { whole: boolean })[] {
    const m = /^(\d+(?:,\d+)*)-(?=benz)/.exec(this.low.slice(at, at + 60));
    if (!m) return [];
    const from = at + m[0].length;
    const kept = large ? [] : this.words().at(from, "parent").filter((f) => f.row.mancude && f.row.isomers && !f.row.attached).flatMap((f) => this.ofRow(f.row, m[1], from, f.end).map((part) => ({ part, end: f.end, whole: !f.elided })));
    return [...kept, ...this.besideBenzene(from, m[1])];
  }

  /** A fused system by its name from parts, where others are fused to the whole of it, its sides by its own numbers: "dinaphtho[2,3-b:2',3'-f]thieno[3,2-b]thiophene". */
  private whole(at: number): (Named & { whole: boolean })[] {
    // (of two names only: of more, which are on which is not said)
    const two = (end: number) => (this.low.slice(at, end).match(/[a-z]\)?\([\d',:;-]*[a-z]+[\d',a-z:;-]*\)/g) ?? []).length === 1;
    return this.at(at).filter((f) => two(f.end)).map(({ row, end, whole }) => ({ part: partOf(row), end, whole }));
  }

  private fused(place: number, base: Named & { whole: boolean }, on: On[], n: number, onWhole = false): { row: Row; end: number; whole: boolean }[] {
    const said = on.map((o) => o.side).join(on.every((o) => !o.side.includes("-")) ? "," : ":");
    const made = on.length === n ? assembled(base.part, on) : null;
    // (four ring bonds on a carbon are said by one ring on its side alone: of two alike on neighbouring sides, or on a whole by its own numbers, another name is meant)
    return this.numbered(place, base, said, made && mostHeld(made) > 3 && (onWhole || neighbours(on.map((o) => o.side))) ? null : made);
  }

  /** The rings put together, by the numbers of the whole; `middle`: about one in the middle. */
  private numbered(place: number, base: Named & { whole: boolean }, said: string, made: Made | null, middle = false): { row: Row; end: number; whole: boolean }[] {
    const name = this.text(place, base.end);
    const stop = (why: string) => (this.stop(why, place, base.end), []);
    if (!made) return stop(say.fusedUnfit(said, name));
    // (rings on neighbouring sides give the atom between them a fourth ring bond, "cyclopenta[c]pentalene": a carbon has room for it, and no more; about one in the middle there are such names too, P-25.3.7.1, whose numbers are not read yet)
    const held = made.els.map((el, i) => ({ el, n: made.bonds.filter((b) => b.a === i || b.b === i).length }));
    if (held.some(({ el, n }) => n > (el === "C" && !middle ? 4 : 3))) return stop(middle ? say.fusedUnnumbered(name) : say.fusedUnfit(said, name));
    if (NUMBERED_TWO_WAYS.has(name.toLowerCase())) return stop(say.fusedUnnumbered(name));
    const way = fusionNumbering({ atoms: made.els.map((el) => ({ el })), bonds: made.bonds.map((b) => ({ ...b, order: 1 })) }, name);
    if (!way) return stop(say.fusedUnnumbered(name));
    if (way === "own") return stop(say.fusedOwn(name));
    const { atoms, locants } = insideAsSaid(way, this.low);
    const at = (i: number) => atoms.indexOf(i);
    const skeleton = { atoms: atoms.map((i, k) => ({ el: made.els[i], charge: 0, h: 0, locant: locants[k] })), bonds: made.bonds.map((b) => ({ a: at(b.a), b: at(b.b), order: 1 })), joins: [] };
    return [{ row: rowOfFusion(name, skeleton), end: base.end, whole: base.whole }];
  }
}

/**
 * The places with the one atom inside by the letter after the last at the edge, "14b" (rule A-22.2 of 1979), where the name has that letter and not
 * the superscript of P-25.3.3.3.1. Two atoms inside or more are not read so: their order is another matter.
 */
function insideAsSaid(way: { atoms: number[]; locants: string[] }, low: string): { atoms: number[]; locants: string[] } {
  const inside = way.locants.findIndex((l) => l.includes("^"));
  const edge = way.locants.filter((l) => !l.includes("^"));
  if (inside < 0 || edge.length !== way.locants.length - 1) return way;
  const [, n, letter] = /^(\d+)([a-z]?)$/.exec(edge[edge.length - 1])!;
  const older = n + (letter ? String.fromCharCode(letter.charCodeAt(0) + 1) : "a");
  if (!new RegExp(`(?<![\\da-z])${older}(?:[rsh]|xi)?(?![a-z])`).test(low)) return way;
  return { atoms: [...way.atoms.filter((_, k) => k !== inside), way.atoms[inside]], locants: [...edge, older] };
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

/** A part put on rings that are there, the atoms of `row` on those of `onto`: where each of its atoms is then, null where two that meet differ. */
function put(made: Made, part: Part, row: number[], onto: number[]): number[] | null {
  // (an atom two rings share is named in both, P-25.3.2.5.1)
  if (row.some((a, i) => part.els[a] !== made.els[onto[i]])) return null;
  // (a bond is of two rings and no more: "benzo[2,3]thieno[2,3-b]pyridine" says three)
  const shared = onto.slice(1).map((a, i) => [Math.min(a, onto[i]), Math.max(a, onto[i])].join("-"));
  if (shared.some((b) => made.shared.has(b))) return null;
  for (const b of shared) made.shared.add(b);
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

/** The rings put together: null where what is said does not fit them, or leaves more than one way. */
function assembled(base: Part, on: readonly On[]): Made | null {
  const made: Made = { els: base.els.slice(), bonds: base.bonds.slice(), shared: new Set() };
  for (const [k, { part, side }] of on.entries()) if (!beside(made, base, part, side, k)) return null;
  return made;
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

/** A part put on a side of the last ring, its own numbers without primes or with `primes`: where its atoms are then, null where it does not fit. */
function beside(made: Made, base: Part, part: Part, side: string, primes: number): number[] | null {
  const m = SIDE.exec(side);
  const onto = m && sideOf(base, m[2]);
  if (!m || !onto) return null;
  // (the second has primes and the third two, or the same word is used for all without: "2',3'")
  const only = m[1] || part.plain ? null : onlySide(part, onto.map((i) => made.els[i]));
  if (m[1] ? !primed(m[1], 0) && !primed(m[1], primes) : !only && (!part.plain || onto.length >= part.els.length)) return null;
  const row = m[1] ? rowOf(part, m[1], onto.length) : only ?? onto.map((_, i) => i);
  return row && put(made, part, row, onto);
}

/** The most ring bonds an atom has. */
const mostHeld = (made: Made) => Math.max(...made.els.map((_, i) => made.bonds.filter((b) => b.a === i || b.b === i).length));

/** Whether two of the sides that several alike are on follow each other, "a,b". */
const neighbours = (sides: readonly string[]) => {
  const at = sides.map((s) => [...(SIDE.exec(s)?.[2] ?? "")].map((c) => c.charCodeAt(0)));
  return at.some((p, i) => at.some((q, j) => i !== j && p.some((x) => q.includes(x + 1))));
};

/** Whether what the brackets say has letters, sides of the last ring, and not places of another one alone ("1',8a'"). */
const onLast = (said: string) => /(?:^|[-,:])[a-z]+'*(?=$|[,:])/.test(said);
const primesOf = (said: string) => /'*$/.exec(said)![0].length;

/**
 * The rings of a name put together from the last one back (P-25.3.4.1.1): those with letters on it, each other on the nearest one after it
 * whose own numbers have as many primes as the places it is on. `failed`: the brackets that do not fit what is there.
 */
function grown(base: Part, items: readonly Item[]): Made | { failed: string } {
  const made: Made = { els: base.els.slice(), bonds: base.bonds.slice(), shared: new Set() };
  const there: { part: Part; place: number[]; primes: number }[] = [];
  let unsaid: string | null = null;
  let order = items.filter((i) => onLast(i.said)).length;
  for (const { part, n, said } of items.slice().reverse()) {
    const failed = { failed: said };
    const last = onLast(said);
    if (last) order--;
    const each = n === 1 ? [said] : said.split(said.includes(";") ? ";" : said.includes(":") ? ":" : ",");
    if (each.length !== n) return failed;
    const put: typeof there = [];
    for (const [k, one] of each.entries()) {
      if (last) {
        const m = SIDE.exec(one);
        const place = m && beside(made, base, part, one, m[1] && order + k > 0 ? primesOf(m[1]) : 0);
        if (!place || neighbours(each)) return failed;
        if (m[1]) put.push({ part, place, primes: primesOf(m[1]) });
        else unsaid = said;
        continue;
      }
      const o = PART_ON_PART.exec(one);
      const on = o && there.find((t) => t.primes === primesOf(o[2]));
      const place = on && outward(made, part, o[1] ?? null, on, o[2]);
      // (a ring that others are on needs its own places said: of "benzo[5,6]cyclohepta[b]pyridine" it is the "b" that leaves it open)
      if (!place) return { failed: on ? said : (unsaid ?? said) };
      if (o[1]) put.push({ part, place, primes: primesOf(o[1]) });
    }
    there.unshift(...put);
  }
  return made;
}

/** A part put on one that is there, `own` its places and `theirs` the other's, in the same order; a ring of carbon needs none of its own (P-25.3.8.2, P-25.3.8.3). */
function outward(made: Made, part: Part, own: string | null, on: { part: Part; place: number[] }, theirs: string): number[] | null {
  const count = (said: string) => said.split(",").length;
  if (!primed(theirs, primesOf(theirs)) || (own ? !primed(own, primesOf(own)) || primesOf(own) === primesOf(theirs) : !part.plain)) return null;
  // (the atoms that rings of a part share need not be said: a row may be longer than what is)
  const least = Math.max(count(theirs), own ? count(own) : 0);
  for (const length of own ? [least, least + 1, least + 2] : [least]) {
    const there = rowOf(on.part, theirs, length);
    const row = own ? rowOf(part, own, length) : length < part.els.length ? Array.from({ length }, (_, i) => i) : null;
    if (there && row) return put(made, part, row, there.map((a) => on.place[a]));
  }
  return null;
}

/** The last parts put about the one in the middle, each where its own numbers and letters say (P-25.3.7.1); null as above. */
function around(middle: Part, last: Part, sides: readonly string[]): Made | null {
  const made: Made = { els: middle.els.slice(), bonds: middle.bonds.slice(), shared: new Set() };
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
