/**
 * The answers a step's question draws, each laid on the question's own drawing (docs/WORKFLOWS.md, *A step that asks*): the atoms where
 * the row has them, so that what differs between the answers is all that differs between their drawings. A stereoisomer so drawn is
 * known for the answer it is by its identity (workflow/entries `drawnHash`); an answer that cannot be laid so is left out, and is drawn
 * as its SMILES is.
 */
import type { AskedQuestion, Atom, Bond, Model } from "../store/types";
import { degrees, narrowEnd } from "../chem/drawing";
import { carrierOpen } from "./carriersAsked";
import { drawnHash, drawnHashesAsked } from "./entries";

/** Of how many centres and double bonds together the ways are tried, two for each. */
const MOST_OPEN = 5;
/** How near two atoms not joined may come where one side of a double bond is turned over, in its length. */
const NEAREST = 0.5;
/** How many ways of matching the atoms of one structure on another's are looked at, at most. */
const MOST_STEPS = 20_000;

const across = (b: Pick<Bond, "a" | "b">, id: number): number => (b.a === id ? b.b : b.a);
const marked = (b: Bond): boolean => b.stereo === "up" || b.stereo === "down" || b.stereo === "wavy";
/** What an atom or a bond kept of the configuration it stated: of the row's, not of what it is drawn as here. */
const forgot = <T extends Atom | Bond>(x: T): T => {
  const { config: _was, ...rest } = x;
  void _was;
  return rest as T;
};

/** `row` with the centre `c` stated by one wedge, or one hash (`up`): its own turned where it has one, else on the bond out of it that says least of anything else. */
function centreAs(row: Model, c: number, up: boolean, centres: ReadonlySet<number>): Model | null {
  const degree = degrees(row.bonds);
  const own = row.bonds.filter((b) => (b.a === c || b.b === c) && marked(b) && narrowEnd(b, degree) === c);
  const stated = own.some((b) => b.stereo !== "wavy");
  if (stated) return up ? row : { ...row, bonds: row.bonds.map((b) => (own.includes(b) ? { ...b, stereo: b.stereo === "up" ? "down" : "up" } : b)) };
  const free = row.bonds.filter((b) => (b.a === c || b.b === c) && b.order === 1 && !b.dative && (!marked(b) || own.includes(b)));
  const cost = (b: Bond) => (centres.has(across(b, c)) ? 100 : 0) + (degree.get(across(b, c)) ?? 0);
  const on = [...free].sort((p, q) => cost(p) - cost(q))[0];
  if (!on) return null;
  return { ...row, bonds: row.bonds.map((b) => (b === on ? { ...b, stereo: up ? "up" : "down", narrow: c } : own.includes(b) ? { ...b, stereo: "none", narrow: undefined } : b)) };
}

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

/** `row` with what hangs on `q` over the double bond `p`=`q` turned over its line, or as it is: null where a ring holds both ends, or where atoms would lie on each other. */
function doubleAs(row: Model, [p, q]: readonly [number, number], over: boolean): Model | null {
  if (![p, q].every((id) => row.atoms.some((a) => a.id === id))) return null;
  const { atoms } = bentAt(bentAt(row, p, q), q, p);
  const at = new Map(atoms.map((a) => [a.id, a]));
  const [a, b] = [at.get(p)!, at.get(q)!];
  const ends = new Set([p, q]);
  const plain = row.bonds.map((x): Bond => (ends.has(x.a) && ends.has(x.b) ? { ...x, stereo: "none" } : x.stereo === "wavy" && (ends.has(x.a) || ends.has(x.b)) ? { ...x, stereo: "none", narrow: undefined } : x));
  if (!over) return { atoms, bonds: plain };
  const side = sideOf(plain, q, p);
  if (side.has(p)) return null;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy);
  const turned = atoms.map((o) => {
    if (!side.has(o.id)) return o;
    const off = (2 * ((o.x - a.x) * dy - (o.y - a.y) * dx)) / (length * length);
    return { ...o, x: o.x - off * dy, y: o.y + off * dx };
  });
  const [moved, stay] = [turned.filter((o) => side.has(o.id) && o.id !== q), turned.filter((o) => !side.has(o.id))];
  if (moved.some((m) => stay.some((s) => Math.hypot(m.x - s.x, m.y - s.y) < NEAREST * length))) return null;
  // (turned over, what points up points down)
  return { atoms: turned, bonds: plain.map((x) => (side.has(x.a) && side.has(x.b) && (x.stereo === "up" || x.stereo === "down") ? { ...x, stereo: x.stereo === "up" ? "down" : "up" } : x)) };
}

/** `row` in each way the centres and the double bonds asked about can be: none where they are too many. */
function waysOpen(row: Model, q: Pick<AskedQuestion, "atoms" | "bonds">): Model[] {
  if (q.atoms.length + q.bonds.length > MOST_OPEN) return [];
  const id = (place: number) => row.atoms[place]?.id;
  const centres = new Set(q.atoms.map(id));
  let ways: Model[] = [{ atoms: row.atoms.map(forgot), bonds: row.bonds.map(forgot) }];
  const each = (as: (m: Model, one: boolean) => Model | null) => {
    ways = ways.flatMap((m) => [true, false].flatMap((one) => as(m, one) ?? []));
  };
  for (const [p, o] of q.bonds) each((m, one) => doubleAs(m, [id(p), id(o)], !one));
  for (const c of centres) each((m, one) => centreAs(m, c, one, centres));
  return ways;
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
