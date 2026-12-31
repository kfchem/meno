/**
 * The answers a step's question draws, each laid on the question's own drawing (docs/WORKFLOWS.md, *A step that asks*): the atoms where
 * the row has them, so that what differs between the answers is all that differs between their drawings. A stereoisomer so drawn is
 * known for the answer it is by its identity (workflow/entries `drawnHash`); an answer that cannot be laid so is left out, and is drawn
 * as its SMILES is.
 */
import type { AskedQuestion, Atom, Bond, Model } from "../store/types";
import { isomerOn, type StatedOn } from "../chem/isomersOnDrawing";
import { carrierOpen } from "./carriersAsked";
import { drawnHash, drawnHashesAsked } from "./entries";

/** Of how many centres and double bonds together the ways are tried, two for each. */
const MOST_OPEN = 5;
/** How many ways of matching the atoms of one structure on another's are looked at, at most. */
const MOST_STEPS = 20_000;

const across = (b: Pick<Bond, "a" | "b">, id: number): number => (b.a === id ? b.b : b.a);
/** What an atom or a bond kept of the configuration it stated: of the row's, not of what it is drawn as here. */
const forgot = <T extends Atom | Bond>(x: T): T => {
  const { config: _was, ...rest } = x;
  void _was;
  return rest as T;
};

/** The atoms on `end`'s side of its double bond to `other`, `end` with them. */
function sideOf(bonds: readonly Bond[], end: number, other: number): Set<number> {
  const side = new Set([end]);
  for (const id of side) for (const x of bonds) if ((x.a === id || x.b === id) && !(across(x, id) === other && id === end)) side.add(across(x, id));
  return side;
}

/** `m` with what hangs on `end` of its double bond to `other` at 120 degrees to it, where it is drawn straight on, as one not known cis or trans is; else as it is. */
function bentAt(m: Model, end: number, other: number): Model {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const on = m.bonds.flatMap((b) => ((b.a === end || b.b === end) && across(b, end) !== other ? [across(b, end)] : []));
  const [e, o] = [at.get(end)!, at.get(other)!];
  if (on.length !== 1) return m;
  const s = at.get(on[0])!;
  const [ux, uy, vx, vy] = [e.x - o.x, e.y - o.y, s.x - e.x, s.y - e.y];
  if (Math.abs(ux * vy - uy * vx) > 0.2 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return m;
  const side = sideOf(m.bonds, end, other);
  if (side.has(other)) return m;
  const [cos, sin] = [0.5, Math.sqrt(3) / 2];
  return { ...m, atoms: m.atoms.map((a) => (side.has(a.id) ? { ...a, x: e.x + cos * (a.x - e.x) - sin * (a.y - e.y), y: e.y + sin * (a.x - e.x) + cos * (a.y - e.y) } : a)) };
}

/**
 * `row` in each way the centres and the double bonds asked about can be, each on its drawing as *Stereoisomers* puts one down (chem/isomersOnDrawing
 * `isomerOn`: only its wedges changed, the smaller side of a double bond turned over) - but a double bond drawn straight on, which a step lays
 * out anew, bent here where the row has it. None where they are too many.
 */
function waysOpen(row: Model, q: Pick<AskedQuestion, "atoms" | "bonds">): Model[] {
  if (q.atoms.length + q.bonds.length > MOST_OPEN) return [];
  const id = (place: number) => row.atoms[place]?.id;
  if ([...q.atoms, ...q.bonds.flat()].some((place) => id(place) == null)) return [];
  const pairs = q.bonds.map(([p, o]) => [id(p), id(o)] as const);
  const drawn = pairs.reduce((m, [p, o]) => bentAt(bentAt(m, p, o), o, p), row);
  const near = (at: number, besides?: number) => row.bonds.flatMap((b) => ((b.a === at || b.b === at) && across(b, at) !== besides ? [across(b, at)] : []));
  if (pairs.some(([p, o]) => !near(p, o).length || !near(o, p).length)) return [];
  // (each centre one way and the other, each double bond's first two groups on one side and on the other: which is which is asked of its identity)
  let ways: StatedOn[] = [{ centres: new Map(), doubles: [] }];
  for (const ends of pairs) ways = ways.flatMap((w) => [true, false].map((cis) => ({ ...w, doubles: [...w.doubles, { ends, refs: [near(ends[0], ends[1])[0], near(ends[1], ends[0])[0]] as const, cis }] })));
  for (const c of new Set(q.atoms.map(id))) ways = ways.flatMap((w) => ([1, -1] as const).map((volume) => ({ ...w, centres: new Map([...w.centres, [c, { neighbours: near(c), volume }]]) })));
  return ways.flatMap((w) => isomerOn(drawn, w) ?? []);
}

/**
 * Which of `row`'s atoms each of `answer`'s is, by element and by what is joined to what, whatever the orders and the charges: of the
 * ways there are, the one that changes fewest of them. Null where they are not the same atoms so joined.
 */
export function sameAtoms(answer: Model, row: Model): Map<number, number> | null {
  if (answer.atoms.length !== row.atoms.length || answer.bonds.length !== row.bonds.length) return null;
  const joins = (m: Model) => {
    const out = new Map(m.atoms.map((a) => [a.id, new Map<number, Bond>()]));
    for (const b of m.bonds) {
      out.get(b.a)?.set(b.b, b);
      out.get(b.b)?.set(b.a, b);
    }
    return out;
  };
  const [mine, theirs] = [joins(answer), joins(row)];
  const el = new Map(row.atoms.map((a) => [a.id, a]));
  // (each atom after one it is joined to)
  const order: Atom[] = [];
  const been = new Set<number>();
  const byId = new Map(answer.atoms.map((a) => [a.id, a]));
  for (const start of answer.atoms) {
    const next = been.has(start.id) ? [] : [start.id];
    been.add(start.id);
    for (const id of next) {
      order.push(byId.get(id)!);
      for (const n of mine.get(id)!.keys()) {
        if (been.has(n)) continue;
        been.add(n);
        next.push(n);
      }
    }
  }
  let best: Map<number, number> | null = null;
  let least = Infinity;
  let steps = 0;
  const at = new Map<number, number>();
  const used = new Set<number>();
  const go = (k: number, changed: number) => {
    if (changed >= least || ++steps > MOST_STEPS) return;
    if (k === order.length) {
      best = new Map(at);
      least = changed;
      return;
    }
    const a = order[k];
    const known = [...mine.get(a.id)!].filter(([n]) => at.has(n));
    const could = known.length ? [...theirs.get(at.get(known[0][0])!)!.keys()] : row.atoms.map((x) => x.id);
    for (const id of could) {
      const o = el.get(id)!;
      if (used.has(id) || o.el !== a.el || theirs.get(id)!.size !== mine.get(a.id)!.size) continue;
      const on = known.map(([n, b]) => [b, theirs.get(at.get(n)!)!.get(id)] as const);
      if (on.some(([, b]) => !b)) continue;
      at.set(a.id, id);
      used.add(id);
      go(k + 1, changed + (a.charge === o.charge ? 0 : 1) + on.filter(([b, was]) => b.order !== was!.order).length);
      at.delete(a.id);
      used.delete(id);
    }
  };
  go(0, 0);
  return best;
}

/** `answer`'s atoms and bonds where `row` has them, with `row`'s wedges. */
function laidOnto(answer: Model, row: Model): Model | null {
  const is = sameAtoms(answer, row);
  if (!is) return null;
  const at = new Map(row.atoms.map((a) => [a.id, a]));
  const was = new Map(row.bonds.map((b) => [`${Math.min(b.a, b.b)}-${Math.max(b.a, b.b)}`, b]));
  return {
    atoms: answer.atoms.map((a) => ({ ...forgot(a), id: is.get(a.id)!, x: at.get(is.get(a.id)!)!.x, y: at.get(is.get(a.id)!)!.y })),
    bonds: answer.bonds.map((b): Bond => {
      const [p, q] = [is.get(b.a)!, is.get(b.b)!];
      const had = was.get(`${Math.min(p, q)}-${Math.max(p, q)}`)!;
      return had.order === b.order ? forgot(had) : { id: had.id, a: had.a, b: had.b, order: b.order, stereo: "none" };
    }),
  };
}

/** What a drawing is, whoever draws it: its identity, asked for and waited for. */
async function identityOf(m: Model): Promise<string | undefined> {
  const ids = m.atoms.map((a) => a.id);
  await drawnHashesAsked(m, [ids]);
  return drawnHash(m, ids);
}

/** Each of the choices of `q`, asked of `row`, that can be laid on its drawing, by its SMILES; `laid` draws one as its SMILES is. */
export async function answersOn(row: Model, q: Pick<AskedQuestion, "kind" | "atoms" | "bonds" | "choices">, laid: (smiles: string) => Promise<Model>): Promise<Map<string, Model>> {
  const out = new Map<string, Model>();
  if (q.kind === "carrier") {
    const open = await carrierOpen(row);
    if (open && open !== "too many") for (const c of q.choices) if (open.drawn.has(c)) out.set(c, open.drawn.get(c)!);
    return out;
  }
  if (q.kind === "hydrogens") {
    for (const c of q.choices) {
      // (made of the answer's own atoms and bonds: the row gives their places, and the configuration a form says nothing of)
      const on = laidOnto(await laid(c), row);
      if (on) out.set(c, on);
    }
    return out;
  }
  if (q.kind !== "stereo" && q.kind !== "half") return out;
  const ways = new Map<string, Model>();
  for (const m of waysOpen(row, q)) {
    const is = await identityOf(m);
    if (is != null && !ways.has(is)) ways.set(is, m);
  }
  if (ways.size) {
    for (const c of q.choices) {
      const on = ways.get((await identityOf(await laid(c))) ?? "");
      if (on) out.set(c, on);
    }
  }
  return out;
}
