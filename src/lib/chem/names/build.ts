/**
 * A tree of ./grammar made into structures: every way its places allow where the name leaves one out (P-14.3.4), none chosen. Parent first,
 * then double and triple bonds, suffix or free valence (P-31.1.4), then the groups on it.
 */
import { fragmentOf, type Row } from "./table";
import type { Ending, Group, Item, Whole } from "./grammar";
import * as say from "./refusals";

export type Atom = { el: string; charge: number; h: number };
export type Bond = { a: number; b: number; order: number };
/** What a name says of a configuration, for the atoms from `from` to `to`; `atom` and `next` where it gives the place. */
export type Mark = { label: string; locant: string; atom?: number; next?: number; from: number; to: number };
/**
 * How a structure goes against the rules its name was read by: a place left out that had a choice, brackets left out, a place where groups
 * would have made the parent's chain longer (P-44.3), a ketone at a chain's end (P-64.1.1, P-66.6.1).
 */
export type Fault = "place" | "bracket" | "longer" | "ketone";
export type Piece = {
  atoms: Atom[];
  bonds: Bond[];
  /** The atoms of each locant. */
  places: Map<string, number>;
  /** The parent's own atoms in the order of their locants: where a group without one may go. */
  open: number[];
  join: { atom: number; order: number } | null;
  /** An unbranched chain held by its end: its length. */
  tail: number;
  /** The parent is a chain: its length. */
  chain: number;
  faults: ReadonlySet<Fault>;
  marks: Mark[];
  /** The oxygen atoms that take an ester's groups, and the locants of its acid groups. */
  esters: { atom: number; locant: string }[];
  /** A ketone's carbon whose place was not given. */
  ketones: number[];
};

export const MOST_PIECES = 256;
/** What stopped the building, with the place in the name. */
export class NotBuilt extends Error {
  constructor(said: string, readonly at: number, readonly to: number) {
    super(said);
  }
}

const withFault = (f: ReadonlySet<Fault>, ...more: Fault[]): ReadonlySet<Fault> => (more.length ? new Set([...f, ...more]) : f);
const copy = (p: Piece): Piece => ({ ...p, atoms: p.atoms.map((a) => ({ ...a })), bonds: p.bonds.slice(), places: new Map(p.places), marks: p.marks.slice(), esters: p.esters.slice(), ketones: p.ketones.slice() });

/** Every way `n` alike go on places that hold `room` of them each, in order. */
function choices(room: number[], n: number, from = 0): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i < room.length && out.length <= MOST_PIECES; i++)
    if (room[i] > 0) for (const rest of choices(room.map((r, k) => (k === i ? r - 1 : r)), n - 1, i)) out.push([i, ...rest]);
  return out;
}

export class Builder {
  constructor(private readonly name: string) {}

  private said(from: number, to: number) {
    return this.name.slice(from, to);
  }

  private stop(said: string, x: { from: number; to: number }): never {
    throw new NotBuilt(said, x.from, x.to);
  }

  whole({ groups, name }: Whole): Piece[] {
    let out = this.group(name);
    if (!groups.length) return out;
    const all = groups.reduce((n, g) => n + g.n, 0);
    const on = { from: name.core.from, to: name.core.to };
    out = out.flatMap((p) => {
      if (p.esters.length !== all) this.stop(say.groupsForAcids(all, p.esters.length), { from: groups[0].from, to: groups[groups.length - 1].to });
      let ways: { p: Piece; left: number[] }[] = [{ p, left: p.esters.map((_, i) => i) }];
      for (const item of groups)
        ways = ways.flatMap(({ p: q, left }) => {
          const free = left.slice();
          const named = item.locants?.map((l) => {
            const k = free.findIndex((i) => q.esters[i].locant === l);
            return k < 0 ? this.stop(say.noPlace(l, this.said(on.from, on.to)), item) : free.splice(k, 1)[0];
          });
          if (named && named.length !== item.n) this.stop(say.nowhere(this.said(item.from, item.to), this.said(on.from, on.to)), item);
          const picks = named ? [named] : choices(left.map(() => 1), item.n).map((c) => c.map((k) => left[k]));
          return picks.flatMap((pick) => this.group(item.group).map((g) => ({ p: this.joined(q, g, pick.map((i) => q.esters[i].atom), item, picks.length > 1 ? ["place"] : []), left: left.filter((i) => !pick.includes(i)) })));
        });
      return ways.map((w) => w.p);
    });
    return this.few(out);
  }

  group(g: Group): Piece[] {
    let out = this.core(g);
    if (g.loose) out = out.map((p) => ({ ...p, faults: withFault(p.faults, g.loose!) }));
    // (the places that are given first, so that one left out is sought among those still free)
    for (const item of [...g.items.filter((i) => i.locants), ...g.items.filter((i) => !i.locants)]) out = this.few(out.flatMap((p) => this.item(p, item, g)));
    return out.map((p) => {
      const scope = { from: 0, to: p.atoms.length };
      const marks = g.stereo.map((s): Mark => {
        if ("word" in s) return { label: s.word, locant: "", ...scope };
        const atom = s.locant ? p.places.get(s.locant) : undefined;
        if (s.locant && atom == null) this.stop(say.noPlace(s.locant, this.said(g.core.from, g.core.to)), g.core);
        return { label: s.label, locant: s.locant, ...scope, ...(atom != null ? { atom, next: p.places.get(String(Number(s.locant) + 1)) } : {}) };
      });
      const aldehyde = p.ketones.some((a) => p.atoms[a].h > 0 && p.atoms.length > 2);
      return { ...p, marks: [...p.marks, ...marks], ketones: [], faults: withFault(p.faults, ...(aldehyde ? (["ketone"] as const) : [])) };
    });
  }

  private few<T>(all: T[]): T[] {
    if (all.length > MOST_PIECES) throw new NotBuilt(say.overBudget, 0, this.name.length);
    return all;
  }

  private item(p: Piece, item: Item, g: Group): Piece[] {
    const on = this.said(g.core.from, g.core.to);
    const pieces = this.group(item.group);
    if (item.locants) {
      if (item.locants.length !== item.n) this.stop(say.nowhere(this.said(item.from, item.to), on), item);
      const at = item.locants.map((l) => p.places.get(l) ?? this.stop(say.noPlace(l, on), item));
      return pieces.map((q) => this.joined(p, q, at, item, [], item.locants!));
    }
    return pieces.flatMap((q) => {
      const order = q.join!.order;
      const ways = choices(p.open.map((a) => Math.floor(p.atoms[a].h / order)), item.n);
      if (!ways.length) this.stop(say.nowhere(this.said(item.from, item.to), on), item);
      return this.few(ways).map((w) => {
        // (a chain on a chain that would have been counted with it: the longest one is the parent, P-44.3)
        const longer = q.tail > 0 && p.chain > 0 && w.some((k) => Math.max(k + 1, p.chain - k) + q.tail > p.chain);
        return this.joined(p, q, w.map((k) => p.open[k]), item, [...(ways.length > 1 ? (["place"] as const) : []), ...(longer ? (["longer"] as const) : [])]);
      });
    });
  }

  /** `q` on each of the atoms `at` of `p`. */
  private joined(p: Piece, q: Piece, at: number[], where: { from: number; to: number }, faults: Fault[], locants: string[] = []): Piece {
    const out = copy(p);
    at.forEach((a, k) => {
      const from = out.atoms.length;
      const { atom, order } = q.join!;
      this.take(out, a, order, where, locants[k] ?? "");
      out.atoms.push(...q.atoms.map((x) => ({ ...x })));
      out.bonds.push(...q.bonds.map((b) => ({ a: b.a + from, b: b.b + from, order: b.order })), { a, b: atom + from, order });
      out.marks.push(...q.marks.map((m) => ({ ...m, from: m.from + from, to: m.to + from, ...(m.atom != null ? { atom: m.atom + from } : {}), ...(m.next != null ? { next: m.next + from } : {}) })));
    });
    return { ...out, faults: withFault(withFault(p.faults, ...q.faults), ...faults) };
  }

  /** `n` hydrogens of an atom given up for bonds. */
  private take(p: Piece, atom: number, n: number, where: { from: number; to: number }, locant: string) {
    const a = p.atoms[atom];
    if (a.h < n) this.stop(say.noRoom(a.el, locant || ([...p.places].find(([, i]) => i === atom)?.[0] ?? "")), where);
    a.h -= n;
  }

  private core({ core }: Group): Piece[] {
    const { base } = core;
    let out: Piece[];
    if ("row" in base) out = [this.ofRow(base.row)];
    else {
      const { size, ring } = base;
      if (ring && size < 3) this.stop(say.ringTooSmall(size), core);
      const atoms = Array.from({ length: size }, () => ({ el: "C", charge: 0, h: 4 }));
      const bonds = Array.from({ length: ring ? size : size - 1 }, (_, i) => ({ a: i, b: (i + 1) % size, order: 1 }));
      for (const b of bonds) for (const x of [b.a, b.b]) atoms[x].h--;
      const open = atoms.map((_, i) => i);
      out = [{ atoms, bonds, places: new Map(open.map((i) => [String(i + 1), i])), open, join: null, tail: 0, chain: ring ? 0 : size, faults: new Set(), marks: [], esters: [], ketones: [] }];
      const suffix = core.end?.row.kind === "suffix" || core.end?.row.kind === "ester";
      for (const e of core.unsaturated) out = this.few(out.flatMap((p) => this.unsaturated(p, e, core, ring && !suffix && core.unsaturated.length === 1)));
    }
    return core.end ? this.few(out.flatMap((p) => this.ended(p, core.end!, core))) : out;
  }

  private ofRow(row: Row): Piece {
    const f = fragmentOf(row);
    const places = new Map<string, number>();
    f.atoms.forEach((a, i) => a.locant && a.locant !== "*" && places.set(a.locant, i));
    const open = f.atoms.flatMap((a, i) => (a.locant ? [i] : []));
    return { atoms: f.atoms.map(({ el, charge, h }) => ({ el, charge, h })), bonds: f.bonds.slice(), places, open, join: f.joins[0] ?? null, tail: 0, chain: 0, faults: new Set(), marks: [], esters: [], ketones: [] };
  }

  /** Double or triple bonds; `first`: the one of a ring without a suffix is at 1 (P-31.1.3.1). */
  private unsaturated(p: Piece, e: Ending, core: { from: number; to: number }, first: boolean): Piece[] {
    const more = e.row.value! - 1;
    const raised = (bonds: number[], faults: Fault[]) => {
      const out = copy(p);
      for (const i of bonds) {
        const b = out.bonds[i];
        this.take(out, b.a, more, core, "");
        this.take(out, b.b, more, core, "");
        out.bonds[i] = { ...b, order: b.order + more };
      }
      return { ...out, faults: withFault(out.faults, ...faults) };
    };
    if (e.locants)
      return [
        raised(
          e.locants.map((l) => {
            const m = /^(\d+)(?:\((\d+)\))?$/.exec(l);
            const [a, b] = m ? [Number(m[1]) - 1, m[2] ? Number(m[2]) - 1 : Number(m[1]) % p.open.length] : [-1, -1];
            const i = p.bonds.findIndex((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
            return i < 0 ? this.stop(say.noPlace(l, this.said(core.from, core.to)), core) : i;
          }),
          [],
        ),
      ];
    if (first && e.n === 1) return [raised([0], [])];
    const ways = this.few(choices(p.bonds.map(() => 1), e.n)).filter((w) => p.atoms.every((a, i) => a.h >= more * w.filter((k) => p.bonds[k].a === i || p.bonds[k].b === i).length));
    if (!ways.length) this.stop(say.nowhere(e.row.word.replace(/[()]/g, ""), this.said(core.from, core.to)), core);
    return ways.map((w) => raised(w, ways.length > 1 ? ["place"] : []));
  }

  private ended(p: Piece, e: Ending, core: Group["core"]): Piece[] {
    const on = this.said(core.from, core.to);
    const valence = e.row.kind === "valence";
    const f = e.row.structure ? fragmentOf(e.row) : null;
    const need = valence ? e.row.value! : f!.joins.reduce((n, j) => n + j.order, 0);
    const ring = !p.chain && p.open.length > 1;
    let ways: number[][];
    if (e.locants) ways = [e.locants.map((l) => p.places.get(l) ?? this.stop(say.noPlace(l, on), core))];
    // (a chain's free valence is at its end, P-29.3.2.1, and a ring's one suffix or valence at 1: P-14.3.4.2 (c), P-31.1.4)
    else if (e.n === 1 && (e.row.at === "end" || ring || (valence && !core.onWhole))) ways = [[p.open[0]]];
    else if (e.row.at === "end") ways = e.n === 2 && p.open.length > 1 ? [[p.open[0], p.open[p.open.length - 1]]] : [];
    else ways = this.few(choices(p.open.map((a) => Math.floor(p.atoms[a].h / need)), e.n)).map((w) => w.map((k) => p.open[k]));
    if (!ways.length) this.stop(say.nowhere(e.row.word, on), core);
    return ways.map((way) => {
      const out = copy(p);
      const fault: Fault[] = ways.length > 1 ? ["place"] : [];
      way.forEach((a, k) => {
        const locant = String(p.open.indexOf(a) + 1);
        this.take(out, a, need, core, locant);
        if (!f || valence) {
          const at = f ? out.atoms.push({ el: f.atoms[0].el, charge: f.atoms[0].charge, h: f.atoms[0].h - need }) - 1 : a;
          if (f) out.bonds.push({ a, b: at, order: 1 });
          out.join = { atom: at, order: need };
          out.tail = !f && p.chain && a === p.open[0] ? p.chain : 0;
          return;
        }
        const from = out.atoms.length;
        out.atoms.push(...f.atoms.map(({ el, charge, h }) => ({ el, charge, h })));
        out.bonds.push(...f.bonds.map((b) => ({ a: b.a + from, b: b.b + from, order: b.order })), ...f.joins.map((j) => ({ a, b: j.atom + from, order: j.order })));
        if (e.row.kind === "ester") out.esters.push({ atom: from + f.atoms.findIndex((x) => x.el === "O" && x.h > 0), locant });
        // (the suffix's own atoms have letter locants: N, N' for a second, and with the parent's locant, N1: P-62.2.4.1.2)
        f.atoms.forEach((x, i) => {
          if (x.el === "C" || x.h === 0) return;
          const key = x.el + "'".repeat(k);
          if (!out.places.has(key)) out.places.set(key, from + i);
          if (!out.places.has(x.el + locant)) out.places.set(x.el + locant, from + i);
        });
        if (!e.locants && !ring && e.row.at === "within") out.ketones.push(a);
      });
      return { ...out, faults: withFault(out.faults, ...fault) };
    });
  }
}
