import { isElementSymbol } from "../../../../lib/roles/molblock";
import { AROMATIC, aromaticForm } from "../../../../lib/chem/perception/aromatic";
import { aromaticIn } from "../../../../lib/chem/perception/flatRings";
import { smallestRings } from "../../../../lib/chem/perception/rings";
import { fiveBondNitrogen } from "../../../../lib/chem/smilesMeaning";
import { undrawnHydrogens } from "../../../../lib/layout/drawingOf";
import { labelsDrawnOut } from "../chem/identityOf";
import type { Model } from "../store/types";

/**
 * Whether a structure drawn otherwise than its signature says (./drawnLink `signatureOf`) is all the same the compound it was, of the same
 * atoms: its rings of 4n + 2 atoms drawn in their other Kekule form, a porphyrin's as a benzene's, an allene turned over, a plain H drawn
 * or left to its atom (Clean-up draws and drops them), a nitro group's or a carboxylate's =O and O- changed over, a group written by its
 * label or drawn out of it. By the signature alone, so that a
 * page saved before is read as one saved now, and at once, with no identity worked out.
 *
 * Narrower than a compound's identity (lib/chem/identity) on purpose: a molecule in 3D is tied to its drawing atom by atom, so two places
 * exchanged that leave the compound the same are a change here; and so is the bond shift of a cyclooctatetraene or a cyclobutadiene, one
 * identity for joins and duplicates, but two geometries.
 */

type Atom = Model["atoms"][number];
type SaidBond = { a: number; b: number; ends: string; order: string; wedge: string; binds: string };
/** A signature read: what it says of its atoms by id, its bonds, its configurations and repeat units (`rest`), and what else it says (`more`). */
type Said = { more: string; atoms: Map<number, string>; bonds: SaidBond[]; rest: string };
/** What this reads of a drawing's own module: a structure's signature, and a drawing under other ids. */
type By = { sign: (model: Model, ids: Iterable<number>) => string; renumbered: (part: Model, to: ReadonlyMap<number, number>) => Model };

/** How many atoms of groups written or drawn out are matched at most: past them the drawing is said to have changed. */
const GROUP_MOST = 80;
/** What a label left as it is stands as while another is drawn out: an element, so that it is not read. */
const LEFT = "Xe";

/** A signature that says a structure whole (./drawnLink `SAID_WHOLE`) read; null for one written before Meno said that much. */
function read(signature: string): Said | null {
  const m = /^2;([^;]*);(.*)$/s.exec(signature);
  if (!m) return null;
  const at = m[2].indexOf(",|");
  if (at < 0) return null;
  // (a label may hold a comma: an atom ends where the next one's id begins)
  const atoms = new Map([...m[2].slice(0, at).matchAll(/(-?\d+):(.*?:-?\d+:\d*)(?=,-?\d+:|$)/gs)].map((x) => [Number(x[1]), x[2]]));
  const [bonds, ...rest] = m[2].slice(at + 2).replace(/^,/, "").split(",|,");
  return {
    more: m[1],
    atoms,
    bonds: (bonds ? bonds.split(",") : []).map((text) => {
      const [ends, order, wedge, binds] = text.split(":");
      const [a, b] = ends.split("-").map(Number);
      return { a, b, ends, order, wedge, binds: binds ?? "" };
    }),
    rest: rest.join(",|,"),
  };
}

const elOf = (said: string) => said.replace(/:-?\d+:\d*$/, "");
const chargeOf = (said: string) => Number(/:(-?\d+):\d*$/.exec(said)?.[1] ?? 0);

/** Each bond's order, by its place among `bonds`: `AROMATIC` where the Kekule forms of an aromatic ring disagree on it, else as drawn. */
function orders(atoms: ReadonlyMap<number, string>, bonds: readonly Pick<SaidBond, "a" | "b" | "order">[]): string[] {
  const at = new Map([...atoms.keys()].map((id, i) => [id, i]));
  const within = bonds.flatMap((b, i) => (at.has(b.a) && at.has(b.b) ? [{ a: at.get(b.a)!, b: at.get(b.b)!, order: Number.parseInt(b.order, 10), i }] : []));
  const out = bonds.map((b) => b.order);
  if (!within.some((b) => b.order === 2)) return out;
  const graph = { atoms: [...atoms.values()].map((said) => ({ el: elOf(said), charge: chargeOf(said) })), bonds: within };
  const form = aromaticForm(graph).bonds;
  if (!form.some((b) => b.order === AROMATIC)) return out;
  const flat = aromaticIn(graph.atoms, within, smallestRings(atoms.size, within.map((b) => [b.a, b.b] as const)));
  form.forEach((b, k) => {
    if (b.order === AROMATIC && flat.has(b.a) && flat.has(b.b)) out[within[k].i] = "a";
  });
  return out;
}

/**
 * Atoms and bonds as they are said however their charges are written: an N of five bonds charge-separated, as Meno reads one in a SMILES (a
 * nitro group's N(=O)=O, an N-oxide's N=O), and where a double bond and a charge of -1 stand on two ends of one element on one atom - a nitro
 * group's O, a carboxylate's, a sulfonate's - neither of the ends the one: each said to share them, and how many are double. The electrons
 * are written elsewhere, and no atom has moved.
 */
function inOneForm(said: ReadonlyMap<number, string>, bonds: readonly SaidBond[]): { atoms: Map<number, string>; orders: string[] } {
  const ids = [...said.keys()];
  const at = new Map(ids.map((id, i) => [id, i]));
  const plain = bonds.flatMap((b, i) => (!b.binds && /^[123]$/.test(b.order) && at.has(b.a) && at.has(b.b) ? [{ a1: at.get(b.a)!, a2: at.get(b.b)!, order: Number(b.order), i }] : []));
  const on = ids.map(() => 0);
  for (const b of bonds) for (const i of [at.get(b.a), at.get(b.b)]) if (i != null) on[i]++;
  const atoms = ids.map((id) => ({ el: elOf(said.get(id)!), charge: chargeOf(said.get(id)!) }));
  fiveBondNitrogen(atoms, plain);
  const isotope = (i: number) => said.get(ids[i])!.replace(/^.*:/s, "");
  const text = atoms.map((a, i) => `${a.el}:${a.charge}:${isotope(i)}`);
  const separated = bonds.map((b) => ({ ...b }));
  for (const b of plain) separated[b.i].order = `${b.order}`;
  const as = orders(new Map(ids.map((id, i) => [id, text[i]])), separated);
  const ends = new Map<string, { b: (typeof plain)[number]; end: number }[]>();
  for (const b of plain)
    for (const [end, centre] of [[b.a1, b.a2], [b.a2, b.a1]]) {
      const shares = (b.order === 2 && atoms[end].charge === 0) || (b.order === 1 && atoms[end].charge === -1);
      if (shares && on[end] === 1) ends.set(`${centre}:${atoms[end].el}`, [...(ends.get(`${centre}:${atoms[end].el}`) ?? []), { b, end }]);
    }
  for (const group of ends.values()) {
    const double = group.filter(({ b }) => b.order === 2).length;
    for (const { b, end } of group) {
      as[b.i] = `${double} of ${group.length}`;
      text[end] = `${atoms[end].el}:shared:${isotope(end)}`;
    }
  }
  return { atoms: new Map(ids.map((id, i) => [id, text[i]])), orders: as };
}

/** What a signature says of the compound and its atoms, however drawn: its aromatic bonds one order, its charges in one form, and no wedge at the end of an axis whose sense it says. */
function compound(said: Said): string {
  const axes = new Set([...said.rest.matchAll(/(?:^|,)a(-?\d+)-(-?\d+):/g)].flatMap((m) => [Number(m[1]), Number(m[2])]));
  const { atoms, orders: as } = inOneForm(said.atoms, said.bonds);
  const bonds = said.bonds.map((b, i) => `${b.a > b.b ? `${b.b}-${b.a}` : b.ends}:${as[i]}:${(b.wedge === "up" || b.wedge === "down") && (axes.has(b.a) || axes.has(b.b)) ? "none" : b.wedge}:${b.binds}`);
  return JSON.stringify([said.more, [...atoms], bonds.sort(), said.rest]);
}

/**
 * `model` in the Kekule form `was` says, of those it is drawn in otherwise by rings of single and double bonds in turn of 4n + 2 atoms, however
 * large - the ring of a porphyrin on its metal, a phthalocyanine's; `now`, what it says. Told by the bonds that differ: each ring of them its
 * own. A ring of 4n stays as it is drawn (a cyclooctatetraene's), and so does any other bond that is another. So put back, not taken for
 * alike, for the sides of a large ring's double bonds are then read of the same bonds as they were.
 */
function inForm(was: Said, model: Model, now: Said): Model {
  const key = (b: { a: number; b: number }) => (b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`);
  const before = new Map(was.bonds.filter((b) => !b.binds).map((b) => [key(b), b.order]));
  const near = new Map<number, { to: number; order: string }[]>();
  for (const b of now.bonds) {
    const order = before.get(key(b));
    if (b.binds || order === b.order || !((order === "1" && b.order === "2") || (order === "2" && b.order === "1"))) continue;
    near.set(b.a, [...(near.get(b.a) ?? []), { to: b.b, order }]);
    near.set(b.b, [...(near.get(b.b) ?? []), { to: b.a, order }]);
  }
  const back = new Map<string, string>();
  const seen = new Set<number>();
  for (const start of near.keys()) {
    if (seen.has(start)) continue;
    const ring = [start];
    seen.add(start);
    let whole = true;
    for (let at = start; ; ) {
      const [p, q, ...more] = near.get(at)!;
      if (!q || more.length || p.order === q.order) whole = false;
      const next = near.get(at)!.find((n) => !seen.has(n.to));
      if (!next) break;
      at = next.to;
      seen.add(at);
      ring.push(at);
    }
    if (!whole || ring.length % 4 !== 2) continue;
    for (const a of ring) for (const n of near.get(a)!) back.set(key({ a, b: n.to }), n.order);
  }
  return back.size ? { ...model, bonds: model.bonds.map((b) => (!b.hydrogen && back.has(key(b)) ? { ...b, order: Number(back.get(key(b))) as 1 | 2 } : b)) } : model;
}

const PLAIN_H = "H:0:";
/** The plain H's a structure of `model` has drawn on its atoms `of`, each by a bond of its own and on nothing else, by id with the atom it is on. */
function hydrogensOn(model: Model, of: ReadonlySet<number>): Map<number, number> {
  const plain = new Set(model.atoms.flatMap((a) => (a.el === "H" && !a.charge && !a.isotope && !a.radical ? [a.id] : [])));
  if (!plain.size) return new Map();
  const on = new Map<number, number>();
  for (const b of model.bonds)
    for (const [h, p] of [[b.a, b.b], [b.b, b.a]]) {
      if (!plain.has(h)) continue;
      if (on.has(h) || b.hydrogen || b.order !== 1 || b.endpoints?.length || !of.has(p) || plain.has(p)) plain.delete(h);
      else on.set(h, p);
    }
  return new Map([...on].filter(([h]) => plain.has(h)));
}

/**
 * What each says without the plain H's the other does not draw, where the atom each is on has as many H's as it had: an H drawn, or left to
 * its atom, is the same H. On an atom that is given none for one not drawn - a metal's hydride taken away - it is another compound, and
 * both are as they were. No configuration names an H (./drawnLink `configurationsOf`), so nothing else they say is changed.
 */
function hydrogensAlike(was: Said, now: Said, model: Model): [Said, Said] {
  const own = hydrogensOn(model, new Set(now.atoms.keys()));
  const drawn = [...own].filter(([h]) => now.atoms.has(h) && !was.atoms.has(h));
  const gone = [...was.atoms].flatMap(([h, said]): [number, number][] => {
    if (said !== PLAIN_H || now.atoms.has(h)) return [];
    const on = was.bonds.filter((b) => b.a === h || b.b === h);
    const p = on.length === 1 && on[0].order === "1" && !on[0].binds ? (on[0].a === h ? on[0].b : on[0].a) : null;
    return p != null && now.atoms.has(p) ? [[h, p]] : [];
  });
  if (!drawn.length && !gone.length) return [was, now];
  const part = within(model, new Set(now.atoms.keys()));
  const place = new Map(part.atoms.map((a) => [a.id, a]));
  const taken = new Set(drawn.map(([h]) => h));
  const before: Model = {
    atoms: [...part.atoms.filter((a) => !taken.has(a.id)), ...gone.map(([h, p], i) => ({ id: h, el: "H", x: place.get(p)!.x + 1, y: place.get(p)!.y + i, r: 0.9 }))],
    bonds: [...part.bonds.filter((b) => !taken.has(b.a) && !taken.has(b.b)), ...gone.map(([h, p], i) => ({ id: -1 - i, a: p, b: h, order: 1 as const, stereo: "none" as const }))],
  };
  const [n, w] = [undrawnHydrogens(part), undrawnHydrogens(before)];
  const count = (of: readonly [number, number][], p: number) => of.filter(([, on]) => on === p).length;
  const strays = new Set([...drawn, ...gone].flatMap(([, p]) => ((n.get(p) ?? 0) + count(drawn, p) === (w.get(p) ?? 0) + count(gone, p) ? [] : [p])));
  const without = (said: Said, hs: readonly [number, number][]): Said => {
    const out = new Set(hs.flatMap(([h, p]) => (strays.has(p) ? [] : [h])));
    return { ...said, atoms: new Map([...said.atoms].filter(([id]) => !out.has(id))), bonds: said.bonds.filter((b) => !out.has(b.a) && !out.has(b.b)) };
  };
  return [without(was, gone), without(now, drawn)];
}

const isLabel = (a: Pick<Atom, "el" | "abbrev">) => !!a.abbrev || (a.el !== "*" && !isElementSymbol(a.el));
const saidOf = (a: Atom) => `${a.el}:${a.charge ?? 0}:${a.isotope ?? ""}`;
const within = (model: Model, ids: ReadonlySet<number>): Model => ({ atoms: model.atoms.filter((a) => ids.has(a.id)), bonds: model.bonds.filter((b) => !b.hydrogen && ids.has(b.a) && ids.has(b.b)) });

/** `part` with the labels at `heads` alone drawn out; `from` is told each new atom's label. */
function drawnOutAt(part: Model, heads: ReadonlySet<number>, from: Map<number, number>): Model {
  const kept = new Map(part.atoms.flatMap((a) => (isLabel(a) && !heads.has(a.id) ? [[a.id, a] as const] : [])));
  const out = labelsDrawnOut({ ...part, atoms: part.atoms.map((a) => (kept.has(a.id) ? { id: a.id, x: a.x, y: a.y, r: a.r, el: LEFT } : a)) }, from);
  return kept.size ? { ...out, atoms: out.atoms.map((a) => kept.get(a.id) ?? a) } : out;
}

/** Each atom of `to` for each of `of`, those of one id themselves: what each is, and its bonds with their orders, alike. Null where they are not one structure. */
function matched(of: Model, to: Model): Map<number, number> | null {
  if (of.atoms.length !== to.atoms.length || of.bonds.length !== to.bonds.length) return null;
  const graph = (m: Model) => {
    const { atoms: said, orders: as } = inOneForm(new Map(m.atoms.map((a) => [a.id, saidOf(a)])), m.bonds.map((b) => ({ a: b.a, b: b.b, ends: "", order: `${b.order}`, wedge: "", binds: "" })));
    const near = new Map<number, Map<number, string>>(m.atoms.map((a) => [a.id, new Map()]));
    m.bonds.forEach((b, i) => {
      near.get(b.a)?.set(b.b, as[i]);
      near.get(b.b)?.set(b.a, as[i]);
    });
    return { said, near };
  };
  const [p, q] = [graph(of), graph(to)];
  const at = new Map<number, number>();
  for (const id of p.said.keys()) if (q.said.has(id)) at.set(id, id);
  const taken = new Set(at.values());
  const left = p.said.size - at.size;
  if (left > GROUP_MOST) return null;
  const fits = (x: number, y: number) => {
    if (p.said.get(x) !== q.said.get(y) || p.near.get(x)!.size !== q.near.get(y)!.size) return false;
    for (const [n, order] of p.near.get(x)!) if (at.has(n) && q.near.get(y)!.get(at.get(n)!) !== order) return false;
    return true;
  };
  for (const [x, y] of at) if (!fits(x, y)) return null;
  const go = (): boolean => {
    if (at.size === p.said.size) return true;
    for (const [x, y] of at) {
      const next = [...p.near.get(x)!.keys()].find((n) => !at.has(n));
      if (next == null) continue;
      for (const c of q.near.get(y)!.keys()) {
        if (taken.has(c) || !fits(next, c)) continue;
        at.set(next, c);
        taken.add(c);
        if (go()) return true;
        at.delete(next);
        taken.delete(c);
      }
      return false;
    }
    return false;
  };
  return go() ? at : null;
}

/**
 * The structure as it is drawn now, `now`, with the groups written by their labels since drawn out, those drawn out since written, each atom
 * under the id `was` has it by - one drawn anew in another's place too: what `was` would say of the same drawing. Null where the groups are
 * not the ones the labels stand for.
 */
function asWritten(was: Said, model: Model, now: Said, by: By): Model | null {
  const at = new Map(model.atoms.flatMap((a) => (now.atoms.has(a.id) ? [[a.id, a] as const] : [])));
  const written = new Set<number>();
  const drawnOut = new Set<number>();
  for (const [id, a] of at) {
    const before = was.atoms.get(id);
    if (before == null || before === now.atoms.get(id)) continue;
    // (any other that says another thing - its charge, written another way, or another atom - is for `matched` to tell)
    if (isLabel(a)) written.add(id);
    else if (isLabel({ el: elOf(before) }) && !chargeOf(before)) drawnOut.add(id);
  }
  if (!written.size && !drawnOut.size && [...was.atoms.keys()].every((id) => at.has(id))) return null;
  const part = drawnOutAt(within(model, new Set(at.keys())), written, new Map());
  // (as it was: by what its signature says, each atom where it stands now, the way a label is read by its bonds)
  const from = new Map<number, number>();
  const before = drawnOutAt(
    {
      atoms: [...was.atoms].map(([id, said]) => ({ id, x: at.get(id)?.x ?? 0, y: at.get(id)?.y ?? 0, r: 0.9, el: elOf(said), ...(chargeOf(said) ? { charge: chargeOf(said) } : {}), ...(said.endsWith(":") ? {} : { isotope: Number(said.slice(said.lastIndexOf(":") + 1)) }) })),
      bonds: was.bonds.filter((b) => was.atoms.has(b.a) && was.atoms.has(b.b)).map((b, i) => ({ id: i + 1, a: b.a, b: b.b, order: Number.parseInt(b.order, 10) as 1 | 2 | 3, stereo: "none" as const })),
    },
    drawnOut,
    from,
  );
  const to = matched(part, before);
  if (!to) return null;
  const heads = new Map([...to].map(([id, was]) => [id, from.get(was) ?? was]));
  const anew = by.renumbered(part, heads);
  const label = (a: Atom): Atom => ({ id: a.id, x: a.x, y: a.y, r: a.r, el: elOf(was.atoms.get(a.id)!) });
  return {
    atoms: anew.atoms.flatMap((a, i) => (from.has(to.get(part.atoms[i].id)!) ? [] : [drawnOut.has(a.id) ? label(a) : a])),
    bonds: anew.bonds.filter((b) => b.a !== b.b),
  };
}

const answers = new Map<string, boolean>();
const ANSWERS_KEPT = 512;

/** Whether the structures of `ids`, whose signature is no longer `signature`, are the compounds it says with each atom drawn still: the first two ways alone, no group written or drawn out. */
export function drawnAnotherWayWhole(signature: string, model: Model, ids: Iterable<number>, by: Pick<By, "sign">): boolean {
  const of = [...ids];
  const [was, now] = [read(signature), read(by.sign(model, of))];
  if (!was || !now || was.atoms.size !== now.atoms.size || was.bonds.length !== now.bonds.length) return false;
  const is = compound(was);
  if (is === compound(now)) return true;
  const formed = inForm(was, model, now);
  return formed !== model && is === compound(read(by.sign(formed, of))!);
}

/** Whether the structure of `ids`, whose signature is no longer `signature`, is the compound it says, of the same atoms, drawn another way. */
export function drawnAnotherWay(signature: string, model: Model, ids: readonly number[], by: By): boolean {
  const was = read(signature);
  if (!was) return false;
  let text = by.sign(model, ids);
  let now = read(text)!;
  let of: ReadonlySet<number> = new Set(ids);
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  // (a label drawn out since - or written since and drawn out again, its atoms new ones: with the atoms drawn out of it, which hang from it
  //  and which its signature does not know)
  const gone = [...was.atoms.keys()].some((id) => !now.atoms.has(id));
  const reach = ids.filter((id) => now.atoms.has(id) && (gone || (now.atoms.get(id) !== was.atoms.get(id) && isLabel({ el: elOf(was.atoms.get(id) ?? "*") }))) && !isLabel(byId.get(id)!));
  if (reach.length) {
    const near = new Map<number, number[]>();
    for (const b of model.bonds) if (!b.hydrogen) for (const [x, y] of [[b.a, b.b], [b.b, b.a]]) near.set(x, [...(near.get(x) ?? []), y]);
    const all = new Set(ids);
    for (let x = reach.pop(); x != null && all.size <= ids.length + GROUP_MOST; x = reach.pop())
      for (const y of near.get(x) ?? [])
        if (!all.has(y) && !was.atoms.has(y)) {
          all.add(y);
          reach.push(y);
        }
    of = all;
    text = by.sign(model, all);
    now = read(text)!;
  }
  // (an H drawn on one of its atoms since: with the structure, which says no more than that a bond leaves it, and not always that)
  const hs = [...hydrogensOn(model, new Set(now.atoms.keys())).keys()].filter((h) => !now.atoms.has(h));
  if (hs.length) {
    of = new Set([...of, ...hs]);
    text = by.sign(model, of);
    now = read(text)!;
  }
  // (a label that holds its own group says so beside its text)
  const held = [...now.atoms.keys()].flatMap((id) => (byId.get(id)?.abbrev ? [`${id}${JSON.stringify(byId.get(id)!.abbrev)}`] : []));
  const asked = `${signature}\n${text}\n${held.join(";")}`;
  let alike = answers.get(asked);
  if (alike == null) {
    let [w, n] = hydrogensAlike(was, now, model);
    alike = compound(w) === compound(n);
    const formed = alike ? model : inForm(w, model, n);
    if (formed !== model) {
      [w, n] = hydrogensAlike(was, read(by.sign(formed, of))!, formed);
      alike = compound(w) === compound(n);
    }
    if (!alike) {
      const written = asWritten(w, formed, n, by);
      alike = !!written && compound(w) === compound(read(by.sign(written, written.atoms.map((a) => a.id)))!);
    }
    if (answers.size >= ANSWERS_KEPT) answers.clear();
    answers.set(asked, alike);
  }
  return alike;
}
