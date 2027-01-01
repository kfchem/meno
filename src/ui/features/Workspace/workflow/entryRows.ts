/**
 * An entry in 3D as a row a step asks about (docs/WORKFLOWS.md, *A step
 * that asks*; workflow/asked): what it is known by, and as the card draws
 * it.
 */
import type { EntryStereo } from "../../../../lib/entry";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { AskedQuestion, Model } from "../store/types";
import { bondChangeRows, type BondChangeRow } from "../../../../lib/chem/reactionMap";
import { principalTurn } from "../utils/align3d";
import type { Open } from "./asked";
import { keyOf } from "./configurations";
import { hash, type SetEntry } from "./entries";

type Entry = Pick<SetEntry, "atoms" | "bonds" | "xyz">;

/** What an entry in 3D is known by: its atoms, bonds and places - not the molecule on the page it is of, which a step before it that runs again makes anew -, so that an answer holds while the geometry is the same one. */
export function entryRow(e: Entry): string {
  const text = keyOf(e);
  return `3d-${hash(text).toString(36)}-${hash(text, 0x01000193).toString(36)}`;
}

/** The atoms of an entry the card draws, by their places in it: all but the hydrogens on carbon, those of `also` among them. */
function drawnPlaces(e: Entry, also?: ReadonlySet<number>): number[] {
  const onCarbon = new Set(e.bonds.flatMap((b) => [[b.a1, b.a2], [b.a2, b.a1]]).filter(([h, c]) => e.atoms[h].el === "H" && e.atoms[c].el === "C").map(([h]) => h));
  return e.atoms.flatMap((_a, i) => (onCarbon.has(i) && !also?.has(i) ? [] : [i]));
}

/**
 * An entry as the card draws it: its own geometry seen from its broad side
 * (utils/align3d `principalTurn`), as lines and letters. No wedge is put on
 * it: which stereoisomer it is is what is not known. `also`: hydrogens on
 * carbon drawn all the same, by their places in it.
 */
export function entryDrawn(e: Entry, also?: ReadonlySet<number>): Model {
  const places = drawnPlaces(e, also);
  const [x, y, z, w] = principalTurn(places.flatMap((i) => [0, 1, 2].map((k) => e.xyz[3 * i + k]))) ?? [0, 0, 0, 1];
  // (a point turned by a quaternion: its x and y alone)
  const seen = places.map((i) => {
    const [px, py, pz] = [0, 1, 2].map((k) => e.xyz[3 * i + k]);
    const [tx, ty, tz] = [2 * (y * pz - z * py), 2 * (z * px - x * pz), 2 * (x * py - y * px)];
    return { x: px + w * tx + y * tz - z * ty, y: py + w * ty + z * tx - x * tz };
  });
  const at = new Map(places.map((i, k) => [i, k]));
  const bonds = e.bonds.filter((b) => at.has(b.a1) && at.has(b.a2));
  const long = bonds.map((b) => Math.hypot(...[0, 1, 2].map((k) => e.xyz[3 * b.a1 + k] - e.xyz[3 * b.a2 + k])));
  const scale = long.length ? (NOMINAL_BOND_LENGTH * long.length) / long.reduce((sum, l) => sum + l, 0) : 1;
  return {
    atoms: places.map((i, k) => ({ id: k + 1, el: e.atoms[i].el, x: seen[k].x * scale, y: seen[k].y * scale, ...(e.atoms[i].charge ? { charge: e.atoms[i].charge } : {}) })),
    bonds: bonds.map((b, k) => ({ id: k + 1, a: at.get(b.a1)! + 1, b: at.get(b.a2)! + 1, order: b.order === 2 || b.order === 3 ? b.order : 1 })),
  } as Model;
}

/** What is open in an entry whose stereoisomer is not known, `why` in plain words: the centres and double bonds left unspecified, where it was perceived, by their places in its drawing (`entryDrawn`). Nothing to pick from. */
export function isomerOpen(e: Entry & { stereo?: EntryStereo }, why: string): Open {
  const at = new Map(drawnPlaces(e).map((i, k) => [i, k]));
  const open = e.stereo?.perceived ? e.stereo.elements.filter((el) => !el.specified).flatMap((el) => el.atoms) : [];
  const atoms = [...new Set(open.flatMap((i) => at.get(i) ?? []))].sort((p, q) => p - q);
  return { kind: "isomer", said: why, atoms, bonds: [], choices: [], every: 0 };
}

/** An entry that comes into a step (workflow/flow `entriesIn`): itself, as its set names it, and drawn. */
export type EntryIn = { entry: Entry; name: string; drawn: () => Model };
/** What a choice that is no SMILES is called, and drawn as. */
export type ChoiceDrawn = { name: string; drawn: () => Model };

/** Entries side by side as one structure: their atoms and bonds one after another. */
export function asOne(entries: readonly Entry[]) {
  let from = 0;
  const all = { atoms: [] as { el: string; charge?: number; x: number; y: number; z: number }[], bonds: [] as Entry["bonds"][number][] };
  for (const e of entries) {
    all.atoms.push(...e.atoms.map((a, i) => ({ ...a, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2] })));
    all.bonds.push(...e.bonds.map((b) => ({ ...b, a1: b.a1 + from, a2: b.a2 + from })));
    from += e.atoms.length;
  }
  return all;
}

/** The bonds a map changes: what each is, and beside it the map numbers of its atoms, which its drawing shows (`pairDrawn`) - never a symbol and a number in one, as "C9" reads as the ninth carbon: "C-O (1-3) and O-H (3-4) formed, C-Br (1-2) broken". */
function changesSaid(rows: readonly BondChangeRow[]): string {
  const by = new Map<string, string[]>();
  for (const r of rows) {
    const is = r.change === "order" ? "changed" : r.change;
    by.set(is, [...(by.get(is) ?? []), `${r.element1}-${r.element2} (${r.a1 + 1}-${r.a2 + 1})`]);
  }
  return [...by].map(([is, bonds]) => `${bonds.length > 1 ? `${bonds.slice(0, -1).join(", ")} and ${bonds[bonds.length - 1]}` : bonds[0]} ${is}`).join(", ");
}

/** How far apart the entries of a pair are drawn, in bonds. */
const PAIR_GAP = 1.5;

/**
 * A map on its pair: what it goes onto, then the side mapped, each entry as
 * the card draws one (`entryDrawn`) and each atom with its map number beside
 * it, as the page writes them - the place, from 1, of the atom it is in what
 * it goes onto. A hydrogen on carbon whose bonds the map changes is drawn.
 */
export function pairDrawn(onto: readonly Entry[], side: readonly Entry[], order: readonly number[], changes: readonly BondChangeRow[]): Model {
  const moved = new Set(changes.flatMap((c) => [c.a1, c.a2]));
  const is = new Map(order.map((j, r) => [j, r]));
  const out: { atoms: Model["atoms"]; bonds: Model["bonds"] } = { atoms: [], bonds: [] };
  let x = 0;
  const put = (entries: readonly Entry[], numberOf: (i: number) => number) => {
    let from = 0;
    for (const e of entries) {
      const also = new Set(e.atoms.flatMap((_a, i) => (moved.has(numberOf(from + i)) ? [i] : [])));
      const places = drawnPlaces(e, also);
      const m = entryDrawn(e, also);
      const [xs, ys] = [m.atoms.map((a) => a.x), m.atoms.map((a) => a.y)];
      const [left, middle] = [Math.min(...xs), (Math.min(...ys) + Math.max(...ys)) / 2];
      const ids = out.atoms.length;
      out.atoms.push(...m.atoms.map((a, k) => ({ ...a, id: a.id + ids, x: a.x - left + x, y: a.y - middle, numberText: { base: String(numberOf(from + places[k]) + 1) } })));
      out.bonds.push(...m.bonds.map((b) => ({ ...b, id: out.bonds.length + b.id, a: b.a + ids, b: b.b + ids })));
      x += Math.max(...xs) - left + PAIR_GAP * NOMINAL_BOND_LENGTH;
      from += e.atoms.length;
    }
  };
  put(onto, (i) => i);
  put(side, (j) => is.get(j) ?? j);
  return out as Model;
}

/**
 * What the choices of a question that are no SMILES are called and drawn as,
 * of the entries that come into the step now, by their `entryRow`: `mine`, by
 * its first input, `others`, by the rest. `undefined` for a question whose
 * choices are SMILES; `null` where an entry it is about comes in no more.
 */
export function choicesDrawn(q: AskedQuestion, mine: ReadonlyMap<string, EntryIn>, others: ReadonlyMap<string, EntryIn>): Map<string, ChoiceDrawn> | null | undefined {
  if (q.kind === "match") return q.choices.every((c) => others.has(c)) ? new Map(q.choices.map((c) => [c, others.get(c)!])) : null;
  if (q.kind !== "map" || !q.pair) return undefined;
  const [side, onto] = [q.pair.side.map((id) => mine.get(id)?.entry), q.pair.onto.map((id) => others.get(id)?.entry)];
  if (![...side, ...onto].every((e) => e != null)) return null;
  const [s, o] = [side as Entry[], onto as Entry[]];
  const [before, after] = [asOne(o), asOne(s)];
  return new Map(
    q.choices.map((choice, k) => {
      const order = q.pair!.orders[k];
      const map: number[] = [];
      order.forEach((j, r) => (map[j] = r));
      const changes = bondChangeRows(before, after, map);
      let drawn: Model | undefined;
      return [choice, { name: `Map ${k + 1}${changes.length ? `: ${changesSaid(changes)}` : ""}`, drawn: () => (drawn ??= pairDrawn(o, s, order, changes)) }];
    }),
  );
}
