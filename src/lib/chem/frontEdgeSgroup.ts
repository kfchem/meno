/**
 * The front edge of a ring bound to a metal face-on, in a MOL, SD or RXN file. A drawing says which face of the ring its metal is on by
 * that edge, drawn bold (./perception/faceHands), and with unlike groups on the ring each face is another compound; a file has no field
 * for a bond drawn so ("CTfile Formats", the bond block), and its ring is flat. So the ring's atoms in front are written as a data
 * Sgroup - its field named `RING_FIELD`, its data the word "front" - and read back into the edge, where they are still atoms of one ring
 * bound to a metal face-on. A reader that knows nothing of the field keeps the word as data on those atoms.
 *
 * Written for a structure with such a ring alone, and there for each of its rings bound face-on, so that its drawing is read back whole;
 * a ferrocene with no hand is written as ever.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import { structuresOf } from "./magnified2d";
import { COORDINATION_BOND, type SgroupMark } from "./molecule";
import { frontDrawn, overMiddle, ringsFaceOn, ringsUnlike, senseDrawn, type EdgeDrawn } from "./perception/faceHands";
import type { FaceOnBond } from "./perception/faceOn";
import { hydrogenCounts, type CountedAtom, type CountedBond } from "./perception/hydrogens";

/** The data field a ring's front edge is written under. */
export const RING_FIELD = "MENO_RING";
const FRONT = "front";

/** What a front edge's data Sgroup holds. */
export const frontField = (way: "+" | "-" | null): NonNullable<SgroupMark["field"]> => ({ name: RING_FIELD, data: [way ? `${FRONT} ${way}` : FRONT] });

/** Which way `ring` runs seen from its metal as it is drawn, told from its first atom in the file toward the earlier of the two beside it: what a reader that moves the atoms leaves as it was. */
function wayOf(ring: readonly number[], sense: 1 | -1 | null): "+" | "-" | null {
  if (sense == null) return null;
  const n = ring.length;
  const k = ring.indexOf(Math.min(...ring));
  return (ring[(k + 1) % n] < ring[(k + n - 1) % n] ? sense : -sense) > 0 ? "+" : "-";
}

type Said = { type: string; field?: { name: string; data: readonly string[] } };

/** Whether a data Sgroup, or the mark of one on an atom, is the word "front" under `RING_FIELD`. */
export const saysFront = (g: Said): boolean => g.type === "DAT" && g.field?.name.trim() === RING_FIELD && /^front( [+-])?$/.test(g.field.data.join("").trim());

/** The ring among `rings` whose front `atoms` can be: all of them its atoms, and not every one. */
export const ringInFront = (rings: readonly { ring: number[] }[], atoms: readonly number[]): number[] | null =>
  (atoms.length && rings.find(({ ring }) => atoms.length < ring.length && atoms.every((a) => ring.includes(a)))?.ring) || null;

type FrontAtom = CountedAtom & { x: number; y: number; z?: number | null; isotope?: number };
type FrontBond = CountedBond & FaceOnBond & EdgeDrawn;

/** Each ring's atoms in front, by their places among `atoms`, to be written of the structures that have a ring bound face-on whose drawing shows which of its two unlike faces its metal is on. */
export function frontsToWrite(atoms: readonly FrontAtom[], bonds: readonly FrontBond[]): { atoms: number[]; way: "+" | "-" | null }[] {
  const rings = ringsFaceOn(atoms, bonds);
  if (!rings.length) return [];
  const hs = hydrogenCounts(atoms, bonds);
  // (a star with the ring it stands for)
  const pi = new Map(bonds.flatMap((b) => (b.endpoints?.length ? [b.a, b.b].flatMap((i) => (atoms[i].el === "*" ? [[i, b.endpoints!] as const] : [])) : [])));
  const graph = {
    atoms: atoms.map((a, i) => ({ el: a.el, hs: hs[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(pi.has(i) ? { pi: [...pi.get(i)!] } : {}) })),
    bonds: bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  };
  const at = (i: number) => atoms[i];
  const shown = ringsUnlike(graph, rings).filter((r) => senseDrawn(r.ring, r.metal, at, bonds) != null);
  if (!shown.length) return [];
  const own = structuresOf(atoms.map((_, id) => ({ id })), bonds).filter((s) => shown.some((r) => s.includes(r.metal)));
  const out = new Map<string, { atoms: number[]; way: "+" | "-" | null }>();
  for (const r of rings) {
    if (!own.some((s) => s.includes(r.metal))) continue;
    // (one drawn with no edge in front, and kept in depth: what is nearer than its middle)
    const deep = shown.includes(r) ? overMiddle(r.ring, at) : [];
    const front = frontDrawn(r.ring, bonds) ?? new Set(r.ring.filter((_, k) => deep[k] > 0));
    if (front.size) out.set([...r.ring].sort((p, q) => p - q).join(), { atoms: r.ring.filter((a) => front.has(a)), way: wayOf(r.ring, senseDrawn(r.ring, r.metal, at, bonds)) });
  }
  return [...out.values()];
}

/** A bond of a ring's front edge as it is drawn: bold, both its atoms in front, or a wedge, narrow at the atom behind. */
export type FrontBondRead = { display: "bold" } | { display: "wedge"; narrow: number };

/**
 * What a file's Sgroups say of the front edges of its rings (`saysFront`): each bond of them as it is drawn, by its index, and the groups
 * read so. A group whose atoms are not of one ring bound face-on, changed by another program, is data as any other.
 */
export function frontsRead<G extends Said & { atoms: readonly number[] }>(
  groups: readonly G[],
  atoms: readonly { symbol: string; x: number; y: number }[],
  bonds: readonly { a1: number; a2: number; type: number; stereo?: string; endpoints?: number[]; attach?: "all" | "any" }[],
): { bonds: Map<number, FrontBondRead>; groups: Set<G> } {
  const read = { bonds: new Map<number, FrontBondRead>(), groups: new Set<G>() };
  const said = groups.filter(saysFront);
  if (!said.length) return read;
  const rings = ringsFaceOn(
    atoms.map((a) => ({ el: a.symbol })),
    bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.type <= 4 ? b.type : 1, ...(b.type === COORDINATION_BOND ? { coordination: true } : {}), ...(b.type === 10 ? { hydrogen: true } : {}), ...(b.endpoints?.length ? { endpoints: b.endpoints, attach: b.attach } : {}) })),
  );
  for (const g of said) {
    const ring = ringInFront(rings, g.atoms);
    if (!ring) continue;
    read.groups.add(g);
    const [own, front] = [new Set(ring), new Set(g.atoms)];
    // (its atoms moved by another program, so that the edge shows the metal on the other face, or on none: nothing is said of it)
    const way = /[+-]$/.exec(g.field!.data.join("").trim())?.[0];
    const metal = rings.find((r) => r.ring === ring)!.metal;
    const ways = [...ring].map((a, i) => ({ a, b: ring[(i + 1) % ring.length], display: front.has(a) && front.has(ring[(i + 1) % ring.length]) ? "bold" : front.has(a) || front.has(ring[(i + 1) % ring.length]) ? "wedge" : undefined, narrow: front.has(a) ? ring[(i + 1) % ring.length] : a }));
    if (way && wayOf(ring, senseDrawn(ring, metal, (a) => atoms[a], ways)) !== way) continue;
    bonds.forEach((b, k) => {
      // (a wedge the file has there is drawn as it is)
      if (b.endpoints?.length || b.stereo || !own.has(b.a1) || !own.has(b.a2)) return;
      const [p, q] = [front.has(b.a1), front.has(b.a2)];
      if (p && q) read.bonds.set(k, { display: "bold" });
      else if (p || q) read.bonds.set(k, { display: "wedge", narrow: p ? b.a2 : b.a1 });
    });
  }
  return read;
}
