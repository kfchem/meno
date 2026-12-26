import { isElementSymbol } from "../../../../lib/roles/molblock";
import { AROMATIC, aromaticForm } from "../../../../lib/chem/perception/aromatic";
import { aromaticIn } from "../../../../lib/chem/perception/flatRings";
import { smallestRings } from "../../../../lib/chem/perception/rings";
import { labelsDrawnOut } from "../chem/identityOf";
import type { Model } from "../store/types";

/**
 * Whether a structure drawn otherwise than its signature says (./drawnLink `signatureOf`) is all the same the compound it was, of the same
 * atoms: its aromatic rings drawn in their other Kekule form, an allene turned over, a group written by its label or drawn out of it. By
 * the signature alone, so that a page saved before is read as one saved now, and at once, with no identity worked out.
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

/** What a signature says of the compound and its atoms, however drawn: its aromatic bonds one order, and no wedge at the end of an axis whose sense it says. */
function compound(said: Said): string {
  const axes = new Set([...said.rest.matchAll(/(?:^|,)a(-?\d+)-(-?\d+):/g)].flatMap((m) => [Number(m[1]), Number(m[2])]));
  const as = orders(said.atoms, said.bonds);
  const bonds = said.bonds.map((b, i) => `${b.a > b.b ? `${b.b}-${b.a}` : b.ends}:${as[i]}:${(b.wedge === "up" || b.wedge === "down") && (axes.has(b.a) || axes.has(b.b)) ? "none" : b.wedge}:${b.binds}`);
  return JSON.stringify([said.more, [...said.atoms], bonds.sort(), said.rest]);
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
    const said = new Map(m.atoms.map((a) => [a.id, saidOf(a)]));
    const near = new Map<number, Map<number, string>>(m.atoms.map((a) => [a.id, new Map()]));
    const as = orders(said, m.bonds.map((b) => ({ a: b.a, b: b.b, order: `${b.order}` })));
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
    if (isLabel(a)) written.add(id);
    else if (isLabel({ el: elOf(before) }) && !chargeOf(before)) drawnOut.add(id);
    else return null;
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
  const [was, now] = [read(signature), read(by.sign(model, ids))];
  return !!was && !!now && was.atoms.size === now.atoms.size && was.bonds.length === now.bonds.length && compound(was) === compound(now);
}

/** Whether the structure of `ids`, whose signature is no longer `signature`, is the compound it says, of the same atoms, drawn another way. */
export function drawnAnotherWay(signature: string, model: Model, ids: readonly number[], by: By): boolean {
  const was = read(signature);
  if (!was) return false;
  let text = by.sign(model, ids);
  let now = read(text)!;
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
    text = by.sign(model, all);
    now = read(text)!;
  }
  // (a label that holds its own group says so beside its text)
  const held = [...now.atoms.keys()].flatMap((id) => (byId.get(id)?.abbrev ? [`${id}${JSON.stringify(byId.get(id)!.abbrev)}`] : []));
  const asked = `${signature}\n${text}\n${held.join(";")}`;
  let alike = answers.get(asked);
  if (alike == null) {
    const is = compound(was);
    alike = is === compound(now);
    if (!alike) {
      const written = asWritten(was, model, now, by);
      alike = !!written && is === compound(read(by.sign(written, written.atoms.map((a) => a.id)))!);
    }
    if (answers.size >= ANSWERS_KEPT) answers.clear();
    answers.set(asked, alike);
  }
  return alike;
}
