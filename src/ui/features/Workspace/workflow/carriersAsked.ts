/**
 * What *Check structures* asks of a structure with an H on an aromatic ring
 * that its file does not place (docs/WORKFLOWS.md, *A step that asks*;
 * lib/chem/perception/kekule `hCould`): which atom carries it, each way it
 * can be as a drawing. The drawing itself says one of them, and its mark the
 * others that could (Atom `unsure.or`) for as long as the atom is as it was
 * read: one the chemist has drawn otherwise is settled, and not asked about.
 */
import { drawnSmiles } from "../chem/drawnSmiles";
import type { AskedAnswer, Atom, Bond, Model } from "../store/types";
import { atomAs } from "../utils/atomAs";
import { chosenBy } from "./answers";
import type { Open } from "./asked";
import { drawnHash, drawnHashesAsked, type DrawnEntry } from "./entries";
import { madeFrom } from "./entriesMade";

/** The property a structure has whose H the person placed: how it is drawn since, and who chose it. */
export const CARRIER_CHOSEN = "carrier_chosen";
/** The most answers a question draws, and the most ways gone through to find them. */
export const MOST_CARRIERS = 24;
const MOST_WAYS = 256;
/** The longest way round its rings an H is moved, in pairs of bonds: past a porphine's. */
const MOST_PAIRS = 12;

/** The ring systems of a structure with an H its file does not place: the atoms of each drawn with one, and all that could carry it. */
function systemsOpen({ atoms, bonds }: Model): { on: number[]; all: number[] }[] {
  const there = new Set(atoms.map((a) => a.id));
  const out = new Map<string, { on: number[]; all: number[] }>();
  for (const a of atoms) {
    const or = (a.unsure?.or ?? []).filter((id) => there.has(id));
    if (!or.length || a.unsure!.as !== atomAs(a, bonds)) continue;
    const had = out.get(or.join()) ?? { on: [], all: or };
    out.set(or.join(), { on: [...had.on, a.id], all: [...had.all, a.id] });
  }
  return [...out.values()];
}

/** The bonds, single and double in turn, by which `from`, with an H and no double bond, and `to`, with one and no H, change places: the fewest, by index; none where there are none. */
function wayBetween(bonds: readonly Bond[], from: number, to: number): number[] {
  const at = new Map<number, number[]>();
  bonds.forEach((b, k) => {
    if (b.dative || b.order === 3) return;
    for (const id of [b.a, b.b]) at.set(id, [...(at.get(id) ?? []), k]);
  });
  const across = (k: number, id: number) => (bonds[k].a === id ? bonds[k].b : bonds[k].a);
  const go = (id: number, been: readonly number[], way: readonly number[], pairs: number): number[] | null => {
    if (id === to) return [...way];
    if (!pairs) return null;
    for (const k of at.get(id) ?? []) {
      const x = across(k, id);
      if (bonds[k].order !== 1 || been.includes(x)) continue;
      for (const l of at.get(x)!) {
        const y = across(l, x);
        const found = bonds[l].order === 2 && !been.includes(y) ? go(y, [...been, x, y], [...way, k, l], pairs - 1) : null;
        if (found) return found;
      }
    }
    return null;
  };
  for (let pairs = 1; pairs <= MOST_PAIRS; pairs++) {
    const found = go(from, [from], [], pairs);
    if (found) return found;
  }
  return [];
}

/** Every way the H that a structure's file does not place can lie, each as the structure drawn so, the one it is drawn in first: the rest of the drawing as it is. Or that they are too many. */
function waysDrawn(drawn: Model, systems: ReturnType<typeof systemsOpen>): Model[] | "too many" {
  const settled = new Set(systems.flatMap((s) => s.on));
  const atoms = drawn.atoms.map((a): Atom => {
    if (!settled.has(a.id)) return a;
    const { unsure: _placed, ...rest } = a;
    return rest;
  });
  const ways = [{ on: systems.map((s) => s.on), bonds: drawn.bonds }];
  const seen = new Set([JSON.stringify(ways[0].on)]);
  // (each way found is gone on from in its turn: `ways` grows as it is read)
  for (const way of ways) {
    for (const [s, { all }] of systems.entries()) {
      for (const from of way.on[s]) {
        for (const to of all) {
          if (way.on[s].includes(to)) continue;
          const on = way.on.map((ids, k) => (k === s ? ids.map((id) => (id === from ? to : id)).sort((p, q) => p - q) : ids));
          const moved = seen.has(JSON.stringify(on)) ? null : new Set(wayBetween(way.bonds, from, to));
          if (!moved?.size) continue;
          seen.add(JSON.stringify(on));
          // (which side a double bond's second line is on was of the bond it was)
          ways.push({ on, bonds: way.bonds.map((b, k): Bond => (moved.has(k) ? { id: b.id, a: b.a, b: b.b, order: b.order === 2 ? 1 : 2, stereo: "none", ...(b.color ? { color: b.color } : {}) } : b)) });
        }
      }
    }
    if (ways.length > MOST_WAYS) return "too many";
  }
  return ways.map(({ bonds }) => ({ ...drawn, atoms, bonds }));
}

/** What is asked of a structure, and it as each answer draws it. */
export type CarrierOpen = { open: Open; drawn: ReadonlyMap<string, Model> };

/**
 * What `drawn` leaves open of an H its file does not place, each compound it
 * may be once, by its SMILES: none where nothing is, or where it is the one
 * compound whichever atom carries it - imidazole's N1 or N3, a
 * benzimidazole's with nothing on it. Or that it can be drawn in too many
 * ways to ask.
 */
export async function carrierOpen(drawn: Model): Promise<CarrierOpen | "too many" | null> {
  const systems = systemsOpen(drawn);
  if (!systems.length) return null;
  const ways = waysDrawn(drawn, systems);
  if (ways === "too many") return ways;
  const ids = drawn.atoms.map((a) => a.id);
  const compounds = new Set<string>();
  const each = new Map<string, Model>();
  for (const m of ways) {
    await drawnHashesAsked(m, [ids]);
    const smiles = drawnSmiles(m);
    // (one whose identity is not worked out is told from the others by how it is written)
    const is = drawnHash(m, ids) ?? smiles;
    if (compounds.has(is) || each.has(smiles)) continue;
    compounds.add(is);
    each.set(smiles, m);
  }
  if (each.size < 2) return null;
  if (each.size > MOST_CARRIERS) return "too many";
  const could = new Set(systems.flatMap((s) => s.all));
  const els = [...new Set(drawn.atoms.flatMap((a) => (could.has(a.id) ? [a.el] : [])))].join(", ");
  return { open: { kind: "carrier", said: `an H on an aromatic ring's ${els}: on which one, the file does not say`, atoms: drawn.atoms.flatMap((a, i) => (could.has(a.id) ? [i] : [])), bonds: [], choices: [...each.keys()], every: 0 }, drawn: each };
}

/** Why one is set aside for it: as answered, or as it cannot be asked about. */
export const CARRIER_KIND = "H not placed";
export const CARRIER_ASIDE = "an H on an aromatic ring that the file does not place: which atom carries it was not chosen";
export const CARRIER_TOO_MANY = "an H on an aromatic ring that the file does not place, in too many ways to choose from here: draw it on the page";

/**
 * A structure as answered: drawn with its H where the person says (`now`),
 * and that they did on its record. Drawn as it was, it is itself; drawn
 * otherwise it is another structure, and what was worked out of the one it
 * came in as is that one's (entriesMade `madeFrom`).
 */
export function carrierPlaced(e: DrawnEntry, now: Model, given: AskedAnswer): DrawnEntry {
  const chosen = { [CARRIER_CHOSEN]: { value: `${given.choice}, ${chosenBy(given)}`, unit: "none" as const, label: true as const, status: "computed" as const } };
  if (now.bonds === e.drawn.bonds) return { ...e, drawn: now, record: { ...e.record, properties: { ...e.record?.properties, ...chosen } } };
  const from = e.record?.from;
  return { ...e, drawn: now, record: { ...(from?.length ? { from } : {}), properties: { ...Object.fromEntries(madeFrom(e.record)), ...chosen } } };
}
