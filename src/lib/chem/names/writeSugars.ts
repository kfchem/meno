/**
 * The name of a carbohydrate (P-102, and the carbohydrate recommendations of 1996): the unbranched chains that are sugars, the sides of their
 * centres in the Fischer projection, the ring and the anomer, and what stands in place of H or OH. Groups are named by ./write.
 *
 * A name of a kept sugar is made where each of its centres is there; where deoxy took one away, the prefix is that of the centres that remain
 * (P-102.5.3.4). The chain is the one a name numbers, open ones, glycals, lactones and anhydro sugars too: wider than the sugar unit of
 * ../perception/sugars, which is a saturated ring that stands alone. Of an alditol's two directions the one chosen has the first name by the alphabet, D before L, and the lowest places (P-102.4).
 */
import type { IdentityInput } from "../identity";
import { threeFirst } from "../perception/classLocants";
import * as say from "./refusals";
import { ANHYDRO, AT_ANOMER, CHAINS, IN_PLACE_OF_O, KEPT_SUGARS, PREFIXES, SUGAR_RINGS, TRIOSE_WORD, WITHOUT_O } from "./table/sugars";
import { ACETAL_WORDS, ANOMERS, ARROW, KEPT_ALDITOLS, MESO, NEU5AC, SUGAR_ENDS as END } from "./table/sugarEnds";

type Part = { text: string; plain: boolean; grouped: boolean };
/** What ./write gives: a group's name, the words for a number of them, brackets, and a name's letters for the alphabet. */
export type Groups = { part: (x: number, from: number) => Part; times: (n: number, grouped: boolean) => string; bracketed: (text: string) => string; letters: (p: Part) => string; /** E or Z of the double bond of two atoms, null where it has none. */ side: (a: number, b: number) => string | null };

class NoSugar extends Error {}
const none = (said: string): never => {
  throw new NoSugar(said);
};

type Kind = "ose" | "itol" | "onic";
/** A chain that is a sugar: its atoms by their places (from 1), its anomeric or carbonyl place (0, none), the place its ring closes at (0, a chain). */
type Unit = { at: number[]; kind: Kind; carbonyl: number; closes: number; ringAtom: number; exo: number | null; uronic: boolean; /** A second aldehyde group at the other end (2-Carb-9). */ dial: boolean; /** The place of a second ketone group, in the chain of a 2-ketose (2-Carb-11; 0, none). */ oxo: number; /** The acid of a ketose, COOH at 1 and the anomeric centre at 2. */ ulosonic: boolean; /** The lower place of its one double bond (0, none). */ en: number };
type Item = { places: number[]; word: string; on: "O" | ""; part: Part; pairs?: boolean };

const THIO = Object.keys(IN_PLACE_OF_O).find((w) => IN_PLACE_OF_O[w] === "S")!;
const ringWord = (size: number) => `o${Object.keys(SUGAR_RINGS).find((w) => SUGAR_RINGS[w] === size)!}`;
const chainWord = (n: number) => Object.keys(CHAINS).find((w) => CHAINS[w] === n)!;
const turned = (sides: string) => [...sides].map((s) => (s === "R" ? "L" : "R")).join("");
const before = (p: readonly (number | string)[], q: readonly (number | string)[]) => p.map((x, i) => (x < q[i] ? -1 : x > q[i] ? 1 : 0)).find((d) => d) ?? 0;

/** The names a carbohydrate can go out with, the best first; why it has none; null where nothing in the structure is a sugar. */
export function sugarDrafted(m: IdentityInput, groups: () => Groups): { names: string[] } | { none: string } | null {
  const near: { to: number; order: number }[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const units = chains(m, near).flatMap((c) => {
    const ways = [c, [...c].reverse()].flatMap((at) => unitOf(m, near, [-1, ...at]) ?? []);
    return ways.length ? [ways] : [];
  });
  if (!units.length) return null;
  const drafted = (of: Unit[][]): { names: string[] } | { none: string } => {
    try {
      return { names: new Sugars(m, near, of, groups()).names() };
    } catch (e) {
      if (e instanceof NoSugar) return { none: e.message };
      throw e;
    }
  };
  const made = drafted(units);
  // (where a row has no name with the acids of ketoses in it, or one that does not read back, these are groups on the other sugars)
  const others = units.filter(([u]) => !u.ulosonic);
  const second = others.length && others.length < units.length ? drafted(others) : made;
  if (second === made || "none" in second) return made;
  return "none" in made ? second : { names: [...made.names, ...second.names] };
}

/** What stands on a nucleoside's sugar, by the places of its ring without their primes, and whether it is the D-ribose of the kept names, joined beta. `m` has OH for the base. */
export function furanoseAt(m: IdentityInput, anomer: number, groups: () => Groups): { at: number[]; items: Item[]; ribo: boolean } | { none: string } | null {
  const near: { to: number; order: number }[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  const units = chains(m, near).flatMap((c) => [c, [...c].reverse()].flatMap((at) => unitOf(m, near, [-1, ...at]) ?? []));
  const u = units.find((w) => w.at[1] === anomer && w.closes === 4 && w.at.length === 6 && !w.uronic && w.carbonyl === 1 && m.atoms[w.ringAtom].el === "O");
  if (!u) return null;
  try {
    return { at: u.at, ...new Sugars(m, near, [[u]], groups()).ribose(u) };
  } catch (e) {
    if (e instanceof NoSugar) return { none: e.message };
    throw e;
  }
}

/** The rows of three to nine carbon atoms that no other carbon is joined to. */
function chains(m: IdentityInput, near: readonly { to: number }[][]): number[][] {
  const carbons = (a: number) => near[a].map((n) => n.to).filter((x) => m.atoms[x].el === "C");
  return m.atoms.flatMap((a, i) => {
    if (a.el !== "C" || carbons(i).length !== 1) return [];
    const row = [i];
    for (let next: number | undefined = carbons(i)[0]; next !== undefined && row.length < 10; next = carbons(next).find((x) => !row.includes(x))) {
      if (carbons(next).length > 2) return [];
      row.push(next);
    }
    return row.length > 2 && row.length < 10 && row[0] < row[row.length - 1] ? [row] : [];
  });
}

/** What sugar a row is when it is numbered so, or null. */
function unitOf(m: IdentityInput, near: readonly { to: number; order: number }[][], at: number[]): Unit | null {
  const n = at.length - 1;
  const off = (i: number) => near[at[i]].filter((x) => !at.includes(x.to));
  const place = (x: number, not: number) => at.findIndex((a, i) => i > 0 && i !== not && near[x].some((y) => y.to === a));
  const acid = (i: number) => off(i).length === 2 && off(i).some((x) => x.order === 2 && m.atoms[x.to].el === "O") && off(i).some((x) => x.order === 1);
  const carbonyl = (i: number) => !acid(i) && (off(i).length === 2 || (off(i).length === 1 && off(i)[0].order === 2 && m.atoms[off(i)[0].to].el === "O"));
  const inner = at.slice(1).map((_, i) => i + 1);
  const bare = inner.filter((i) => !off(i).length).length;
  const multiple = inner.flatMap((i) => near[at[i]].filter((x) => i < n && x.to === at[i + 1] && x.order !== 1).map((x) => ({ i, order: x.order })));
  if (multiple.length > 1 || multiple.some((x) => x.order !== 2)) return null;
  const en = multiple.length ? multiple[0].i : 0;
  // (a chain with a double bond that no ring of its own holds is a sugar where two OH groups or more stand on centres of it; ordinary compounds have such chains too)
  const centres = inner.filter((i) => i > 1 && i < n && i !== en && i !== en + 1 && off(i).length === 1 && off(i)[0].order === 1 && m.atoms[off(i)[0].to].el === "O").length;
  const bridged = (i: number, j: number) => off(i).some((x) => m.atoms[x.to].el === "O" && place(x.to, i) === j);
  const made = { at, closes: 0, ringAtom: -1, exo: null, uronic: false, dial: false, oxo: 0, ulosonic: false, en };
  const groups = inner.filter((i) => carbonyl(i) || acid(i));
  // (a second ketone group of a 2-ketose or of its acid; where no more than one OH group stands on a centre, it is an ordinary compound)
  const last = groups[groups.length - 1];
  const oxo = groups.length === (acid(1) ? 3 : 2) && groups[groups.length - 2] === 2 && last < n && off(last).length === 1 && centres > 1 ? last : 0;
  const rest = groups.filter((i) => i !== oxo);
  const ulosonic = n > 5 && rest.length === 2 && acid(1) && rest[1] === 2;
  const most = (n > 4 ? 1 : 0) + (en ? 1 : 0);
  if (n > 8 && !ulosonic && !(en && acid(1))) return null;
  // (an alditol with a double bond is one of a ring here, 2-Carb-17.2: 1,5-anhydro, from either end of the chain)
  if (!rest.length) return n > 3 && bare <= most && (!en || inner.some((i) => bridged(i, i + 4) && en >= i - 1 && en <= i + 4)) ? { ...made, kind: "itol", carbonyl: 0 } : null;
  if (rest.length === 1 && acid(1)) return n > 3 && bare <= most && (!en || centres > 1) ? { ...made, kind: "onic", carbonyl: 0 } : null;
  const c = ulosonic ? 2 : rest[0];
  if (!carbonyl(c) || c > 2 || (c === 2 && n < 4) || bare > n - 3 || (rest.length > 1 && !ulosonic && (rest.length > 2 || c !== 1 || !(acid(n) || off(n).length === 1)))) return null;
  const dial = rest.length > 1 && !ulosonic && !acid(n);
  const uronic = rest.length > 1 && !ulosonic && !dial;
  if (off(c).length === 1) return ulosonic || (en && centres < 2) ? null : { ...made, kind: "ose", carbonyl: c, uronic, dial, oxo };
  // (a ring of six before one of five, where a bridge leaves both)
  for (const size of [4, 3]) {
    const ring = off(c).find((x) => /^[OS]$/.test(m.atoms[x.to].el) && place(x.to, c) === c + size);
    if (ring) return { ...made, kind: "ose", carbonyl: c, uronic, dial, oxo, ulosonic, closes: c + size, ringAtom: ring.to, exo: off(c).find((x) => x !== ring)!.to };
  }
  return null;
}

class Sugars {
  constructor(private readonly m: IdentityInput, private readonly near: { to: number; order: number }[][], private readonly units: Unit[][], private readonly say: Groups) {}
  private readonly named = new Set<Unit[]>();

  private unitAt(a: number): Unit[] | undefined {
    return this.units.find((u) => u[0].at.includes(a));
  }
  private beyond(x: number, from: number): number[] {
    return this.near[x].map((n) => n.to).filter((y) => y !== from);
  }
  /** The other sugar that the oxygen at a unit's anomeric place is on, and where. */
  private onto(u: Unit): { unit: Unit[]; atom: number } | null {
    if (u.exo === null || this.m.atoms[u.exo].el !== "O") return null;
    const [atom] = this.beyond(u.exo, u.at[u.carbonyl]);
    const unit = atom === undefined ? undefined : this.unitAt(atom);
    return unit && unit[0] !== u ? { unit, atom } : null;
  }

  names(): string[] {
    const roots = this.units.filter((ways) => !ways.some((u) => this.onto(u)));
    let names: string[];
    if (roots.length > 1) return none(say.onAglycone);
    if (roots.length) names = this.best(roots[0]);
    else {
      // (two anomeric places on one oxygen)
      const [a, b] = this.units.filter(([u]) => { const o = this.onto(u)!; return o.unit[0].at[o.unit[0].carbonyl] === o.atom; }).map(([u]) => u);
      if (!a || !b) return none(say.sugarsInRing);
      const key = (u: Unit) => { const s = this.word(u); return [this.donors(u).length, u.carbonyl, -u.at.length, s.stem, s.hand, this.anomer(u), -this.items(u).length]; };
      const [main, other] = before(key(a), key(b)) <= 0 ? [a, b] : [b, a];
      if (main.uronic || main.ulosonic) none(say.sugarGroup);
      names = [`${this.linked(other)}${this.residue(other)} ${this.core(main, END.oside)}`];
    }
    if (this.named.size !== this.units.length) none(say.onAglycone);
    return names;
  }

  /** A unit's names, of the direction that the rules take. */
  private best(ways: Unit[]): string[] {
    this.named.add(ways);
    const [u] = ways;
    if (u.closes && (u.dial || u.oxo === u.at.length - 2)) {
      // (numbered from its other end it may come first by the alphabet, 2-Carb-2.2.2, its ring then "6,2-pyranose": that form is not written)
      const end = { ...u, at: [-1, ...u.at.slice(1).reverse()], closes: 0, ringAtom: -1, exo: null };
      const key = (s: ReturnType<Sugars["word"]>) => [s.far.slice(2) + s.stem, s.far, s.hand];
      if (before(key(this.word(end)), key(this.word(u))) < 0) none(say.sugarGroup);
    }
    if (ways.length === 1 || (u.kind !== "itol" && !u.dial && !u.oxo)) return this.whole(u);
    const made = ways.map((u) => {
      const items = this.items(u);
      const s = this.word(u);
      const places = items.flatMap((i) => i.places).sort((p, q) => p - q);
      const kept = KEPT_ALDITOLS.includes(s.stem);
      return { u, s, items, key: [kept ? 0 : 1, s.stem.replace(END.en(u.en), ""), s.hand, -places.length, ...places, ...items.flatMap((i) => i.places)] };
    }).sort((p, q) => before(p.key, q.key));
    const [first, second] = made;
    const meso = !first.items.length && first.s.stem === second.s.stem && first.s.hand !== second.s.hand && !first.s.far;
    if (!meso) return this.whole(first.u);
    if (first.u.oxo) return [`${MESO}${first.s.stem}${END.diulo(first.u.carbonyl, first.u.oxo)}${END.ose.replace("%", "")}`];
    return [first.s.stem + (first.u.dial ? END.ose.replace("%", END.dialdo(0)) : END.itol)];
  }

  /** The side each centre has in the Fischer projection: R on the right. */
  private sides(u: Unit): string {
    let sides = "";
    for (let i = u.carbonyl + 1 || 1; i < u.at.length - 1; i++) {
      const a = u.at[i];
      const off = this.near[a].filter((x) => !u.at.includes(x.to));
      if (i === 1 || i === u.oxo || (u.en && (i === u.en || i === u.en + 1)) || !off.length) continue;
      if (off.length > 1 || off[0].order !== 1) none(say.sugarGroup);
      const t = this.m.atoms[a].tetra;
      const v = t ? threeFirst(t, [u.at[i - 1], -1, off[0].to]) : null;
      if (v === null) return none(say.openSugar(i));
      sides += v > 0 ? "R" : "L";
    }
    return sides;
  }

  /** The sugar's own word: its stem, D or L, and the prefix of the centres past the first four. */
  private word(u: Unit): { stem: string; hand: string; far: string; made: boolean; kept: number[] } {
    const sides = this.sides(u);
    const n = u.at.length - 1;
    const c = u.carbonyl || 1;
    const sets = [sides.slice(0, 4), sides.slice(4)].filter((s) => s);
    if (!sets.length) none(say.sugarGroup);
    const [near, far] = sets.map((s) => {
      const d = s.endsWith("R");
      return { hand: d ? "D" : "L", prefix: Object.keys(PREFIXES).find((p) => PREFIXES[p] === (d ? s : turned(s)))! };
    });
    const rows = Object.entries(KEPT_SUGARS).filter(([, r]) => r.prefix === near.prefix && r.chain === n && r.carbonyl === c && !u.en && !u.dial && !u.oxo);
    const end = rows.find(([w, r]) => r.deoxy?.length === 1 && r.deoxy[0] === n && !this.near[u.at[n]].some((x) => x.to !== u.at[n - 1]) && (u.kind === "ose" || KEPT_ALDITOLS.includes(w)));
    const row = end ?? rows.find(([, r]) => !r.deoxy);
    const extra = far ? `${far.hand}-${far.prefix}-` : "";
    return row ? { stem: row[0], hand: near.hand, far: extra, made: false, kept: row[1].deoxy ? [...row[1].deoxy] : [] } : { stem: `${near.prefix}-${chainWord(n)}${u.en ? END.en(u.en) : ""}`, hand: near.hand, far: extra, made: true, kept: [] };
  }

  /** Alpha where the anomeric atom's own oxygen is on the side of the reference centre's (P-102.3.4.2.2), beta on the other; nothing where it is open. */
  private anomer(u: Unit): string {
    if (u.exo === null) return "";
    const a = u.at[u.carbonyl];
    const t = this.m.atoms[a].tetra;
    const v = t ? threeFirst(t, [u.exo, u.carbonyl === 1 ? -1 : u.at[u.carbonyl - 1], u.ringAtom]) : null;
    if (v === null) return "";
    const sides = this.sides(u).slice(0, 4);
    return v < 0 === sides.endsWith("R") ? ANOMERS.alpha : ANOMERS.beta;
  }

  ribose(u: Unit): { items: Item[]; ribo: boolean } {
    return { items: this.items(u), ribo: /^R+$/.test(this.sides(u)) && this.anomer(u) === ANOMERS.beta };
  }

  /** The sugars whose anomeric oxygen is on this one, at places that are not anomeric. */
  private donors(u: Unit): { unit: Unit[]; place: number }[] {
    return this.units.flatMap((w) => {
      const o = this.onto(w[0]);
      const place = o ? u.at.indexOf(o.atom) : -1;
      return o && place > 0 && place !== u.carbonyl ? [{ unit: w, place }] : [];
    });
  }

  /** What the name says before the sugar, in the order of the alphabet. */
  private items(u: Unit): Item[] {
    const { m, near } = this;
    const n = u.at.length - 1;
    const kept = this.word(u).kept;
    const loose: Item[] = [];
    const word = (text: string): Part => ({ text, plain: true, grouped: false });
    const add = (places: number[], on: Item["on"], part: Part, pairs = false) => {
      const same = loose.find((i) => i.on === on && i.part.text === part.text && !!i.pairs === pairs);
      if (same) same.places.push(...places);
      else loose.push({ places, word: part.text, on, part, pairs });
    };
    const done = new Set<number>([u.ringAtom]);
    if (u.closes && m.atoms[u.ringAtom].el === "S") add([u.closes], "", word(THIO));
    for (let i = 1; i <= n; i++) {
      const a = u.at[i];
      const off = near[a].filter((x) => !u.at.includes(x.to));
      if (!off.length) {
        if (!kept.includes(i)) add([i], "", word(WITHOUT_O));
        continue;
      }
      if (i === u.carbonyl && u.exo === null) {
        if (m.atoms[off[0].to].el !== "O") none(say.sugarGroup);
        continue;
      }
      if (off.some((x) => x.order === 2)) {
        // (an acid's own, said at the end of the name; a lactone's oxygen is no other bridge)
        for (const x of off) if (near[x.to].filter((y) => u.at.includes(y.to)).length > 1) done.add(x.to);
        continue;
      }
      for (const { to } of off) {
        if (done.has(to)) continue;
        const el = m.atoms[to].el;
        if (m.atoms[to].charge && el !== "N") none(say.sugarGroup);
        const anomeric = i === u.carbonyl;
        if (el !== "O" && el !== "S") {
          if (anomeric) continue;
          add([i], "", word(WITHOUT_O));
          add([i], "", this.say.part(to, a));
          continue;
        }
        const [r] = this.beyond(to, a);
        if (el === "S") {
          add([i], "", word(THIO));
          if (r !== undefined && !anomeric) none(say.sugarGroup);
          continue;
        }
        if (r === undefined) continue;
        if (u.at.includes(r)) {
          done.add(to);
          add([i, u.at.indexOf(r)], "", word(ANHYDRO), true);
          continue;
        }
        if (this.unitAt(r)) continue;
        const back = near[r].find((x) => x.to !== to && near[x.to].some((y) => u.at.includes(y.to)));
        if (back) {
          const j = u.at.findIndex((x, k) => k > 0 && near[back.to].some((y) => y.to === x));
          const rest = near[r].filter((x) => x.to !== to && x.to !== back.to);
          if (m.atoms[r].el !== "C" || m.atoms[back.to].el !== "O" || rest.some((x) => x.order !== 1)) none(say.sugarGroup);
          if (m.atoms[r].tetra) none(say.sugarAcetal);
          done.add(back.to);
          const on = rest.map((x) => this.say.part(x.to, r).text).sort();
          const own = ACETAL_WORDS[on.join(" ")] ?? (on.length === 1 && /phenyl$/.test(on[0]) ? on[0].replace(/phenyl$/, ACETAL_WORDS.phenyl) : none(say.sugarGroup));
          add([i, j], "O", { text: own, plain: /^[a-z]+$/.test(own), grouped: !/^[a-z]+$/.test(own) }, true);
          continue;
        }
        if (anomeric && !this.acylOn(r)) continue;
        add([i], "O", this.say.part(r, to));
      }
    }
    const letters = (i: Item) => this.say.letters(i.part);
    return loose.sort((p, q) => (letters(p) < letters(q) ? -1 : letters(p) > letters(q) ? 1 : p.places[0] - q.places[0]));
  }

  /** Whether what is on an anomeric oxygen is said as a group on it: an acyl group, or one that is not joined by carbon. */
  private acylOn(r: number): boolean {
    return this.m.atoms[r].el !== "C" || this.near[r].some((x) => x.order === 2 && /^[OSN]$/.test(this.m.atoms[x.to].el));
  }

  private said(items: readonly Item[]): string {
    return items.map(({ places, on, part, pairs }) => {
      const number = pairs ? places.length / 2 : places.length;
      const at = pairs ? Array.from({ length: number }, (_, i) => places.slice(2 * i, 2 * i + 2).sort((p, q) => p - q).join(",")).join(":") : places.join(",");
      const text = part.plain ? part.text : this.say.bracketed(part.text);
      const many = this.say.times(number, part.grouped);
      return `${at}-${many}${on ? `${many ? "-" : ""}O-` : ""}${text}-`;
    }).join("");
  }

  /** How many sugars the longest row has that ends at this one. */
  private depth(u: Unit): number {
    return 1 + Math.max(0, ...this.donors(u).map((d) => this.depth(d.unit[0])));
  }

  /** The sugars on this one, each with its links: the longest row first, of two alike that on the lower place, and the others in square brackets (2-Carb-37.3), these by their places. */
  private linked(u: Unit): string {
    const rows = this.donors(u).map(({ unit: [d], place }) => ({ d, place, depth: this.depth(d) })).sort((p, q) => q.depth - p.depth || p.place - q.place);
    const [main, ...branches] = rows;
    if (!main) return "";
    return [main, ...branches.sort((p, q) => p.place - q.place)].map(({ d, place }) => {
      const row = `${this.linked(d)}${this.residue(d)}-(${d.carbonyl}${ARROW}${place})`;
      return d === main.d ? `${row}-` : `[${row}]-`;
    }).join("");
  }

  /** A sugar as a group, without those on it: an acid has the word of its acid after the group's, with its ester's group before, the whole in brackets (2-Carb-22.2, 2-Carb-37.2). */
  private residue(u: Unit): string {
    if (u.kind !== "ose" || u.exo === null) none(say.sugarGroup);
    if (!u.uronic && !u.ulosonic) return this.own(u, END.osyl);
    const { amide, ester } = this.acid(u);
    if (amide || ester) {
      const end = u.uronic ? (amide ? END.osyluronamide : END.osyluronate) : amide ? END.osylonamide : END.osylonate;
      return this.say.bracketed(`${ester && `${ester} `}${this.own(u, end)}`);
    }
    return this.neuraminic(u, NEU5AC.group) ?? this.say.bracketed(this.own(u, u.uronic ? END.osyluronicAcid : END.osylonicAcid));
  }

  /** The kept name of N-acetylneuraminic acid with nothing else on it (2-Carb-14.2), or null. */
  private neuraminic(u: Unit, end: string): string | null {
    const name = this.own(u, "");
    const anomer = this.anomer(u);
    if (!anomer || !u.ulosonic || u.closes !== 6 || name !== NEU5AC.rule(anomer)) return null;
    return NEU5AC.before + anomer + end;
  }

  /** What an acid's other atom than =O is, and the group on it. */
  private acid(u: Unit): { own: number | null; amide: boolean; on: number | undefined; ester: string } {
    const { m, near } = this;
    const acidAt = u.kind === "onic" || u.ulosonic ? u.at[1] : u.uronic ? u.at[u.at.length - 1] : null;
    const own = acidAt === null ? null : near[acidAt].find((x) => !u.at.includes(x.to) && x.order === 1)!.to;
    const amide = own !== null && m.atoms[own].el === "N";
    if (own !== null && ((amide && this.beyond(own, acidAt!).length) || !/^[ON]$/.test(m.atoms[own].el))) none(say.sugarGroup);
    const on = own === null ? undefined : this.beyond(own, acidAt!)[0];
    return { own, amide, on, ester: on === undefined || u.at.includes(on) ? "" : this.say.part(on, own!).text };
  }

  /** The name with one of the ends, `%` in it the ring's word, and the sugars on it. */
  private core(u: Unit, end: string): string {
    return this.linked(u) + this.own(u, end);
  }

  private own(u: Unit, end: string): string {
    this.named.add(this.units.find((w) => w.includes(u))!);
    const s = this.word(u);
    const closed = u.closes ? ringWord(u.closes - u.carbonyl) : "";
    const ring = u.dial ? END.dialdo(u.closes) + closed.slice(1) : u.oxo && closed ? `${closed[0]}-${u.carbonyl},${u.closes}-${closed.slice(1)}` : closed;
    const stem = s.stem + (u.oxo ? END.diulo(u.carbonyl, u.oxo) : s.made && u.carbonyl === 2 ? END.ulose : "");
    // (the nearest four centres have the anomer's letter before them, P-102.5.1.1.2)
    const side = u.en ? this.say.side(u.at[u.en], u.at[u.en + 1]) : null;
    return `${side ? `(${side})-` : ""}${this.said(this.items(u))}${s.far}${this.anomer(u)}${s.hand}-${stem}${end.replace("%", ring)}`;
  }

  private whole(u: Unit): string[] {
    const { m, near } = this;
    const n = u.at.length - 1;
    const { amide, on, ester } = this.acid(u);
    if (u.kind === "itol") return [this.core(u, END.itol)];
    if (u.kind === "onic") {
      if (on !== undefined && u.at.includes(on)) return [this.core(u, END.lactone(u.at.indexOf(on)))];
      return [`${ester && `${ester} `}${this.core(u, amide ? END.onamide : ester ? END.onate : END.onicAcid)}`];
    }
    if (u.exo === null) {
      if (u.uronic) none(say.sugarGroup);
      if (n === 3) return [`${this.said(this.items(u))}${this.word(u).hand}-${TRIOSE_WORD}`];
      const plain = this.core(u, END.ose);
      return u.dial ? [plain] : [plain, END.open[u.carbonyl - 1] + plain];
    }
    const el = m.atoms[u.exo].el;
    const azide = el === "N" && near[u.exo].some((x) => x.order === 2 && m.atoms[x.to].el === "N");
    const ion = Object.keys(AT_ANOMER).find((w) => (azide ? AT_ANOMER[w].startsWith("N(=[N+]") : AT_ANOMER[w] === el));
    if (ion) return u.uronic || u.ulosonic ? none(say.sugarGroup) : [`${this.core(u, END.osyl)} ${ion}`];
    if (el !== "O" && el !== "S") return none(el === "N" ? say.nitrogenOnSugar : say.sugarGroup);
    const [r] = this.beyond(u.exo, u.at[u.carbonyl]);
    const free = r === undefined || u.at.includes(r) || this.acylOn(r) || near[r].some((x) => x.to !== u.exo && near[x.to].some((y) => u.at.includes(y.to)));
    if (free) {
      if (el === "S" && r !== undefined) none(say.sugarGroup);
      if (u.ulosonic) {
        const kept = amide || ester ? null : this.neuraminic(u, NEU5AC.acid);
        return [...(kept ? [this.linked(u) + kept] : []), `${ester && `${ester} `}${this.core(u, amide ? END.osonamide : ester ? END.osonate : END.osonicAcid)}`];
      }
      if (!u.uronic) return [this.core(u, END.ose)];
      return [`${ester && `${ester} `}${this.core(u, amide ? END.uronamide : ester ? END.uronate : END.uronicAcid)}`];
    }
    const aglycone = this.aglycone(r, u);
    if (!u.uronic && !u.ulosonic) return [`${aglycone} ${this.core(u, END.oside)}`];
    if (ester) return [`${ester} ${this.say.bracketed(`${aglycone} ${this.core(u, END.osid)}`)}${u.uronic ? END.uronateAfter : END.onate}`];
    if (u.ulosonic) return [`${aglycone} ${this.core(u, amide ? END.osidonamide : END.osidonicAcid)}`];
    return [`${aglycone} ${this.core(u, amide ? END.osiduronamide : END.osiduronicAcid)}`];
  }

  /**
   * The group a glycoside is named with: no larger than the sugars, and without a class senior to a hydroxy compound (P-102.6.1.2). A uronic
   * acid is senior itself to all but another acid, and a group of any size stands before its name (2-Carb-22.1, P-41).
   */
  private aglycone(r: number, u: Unit): string {
    const held = [r];
    for (const x of held) for (const y of this.near[x]) if (y.to !== u.exo && !held.includes(y.to)) held.push(y.to);
    const { amide, ester } = this.acid(u);
    const acid = (u.uronic || u.ulosonic) && !amide && !ester;
    const to = (x: number, multiple: boolean) => this.near[x].some((y) => y.order > 1 === multiple && /^[ONS]$/.test(this.m.atoms[y.to].el) && (multiple || !this.beyond(y.to, x).length));
    const senior = (x: number) => (acid ? to(x, true) && to(x, false) && this.m.atoms[x].el !== "N" : this.m.atoms[x].el === "C" && to(x, true));
    const size = 2 * this.units.reduce((k, w) => k + w[0].at.length - 1, 0);
    if ((held.length > size && !acid) || held.some((x) => senior(x) || this.unitAt(x))) none(say.onAglycone);
    return this.say.part(r, u.exo!).text;
  }
}
