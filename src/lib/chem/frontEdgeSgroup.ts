/**
 * The front edge of a ring bound to a metal face-on, in a MOL, SD or RXN file. A drawing says which face of the ring its metal is on by
 * that edge, drawn bold (./perception/faceHands), and with unlike groups on the ring each face is another compound; a file has no field
 * for a bond drawn so ("CTfile Formats", the bond block), and its ring is flat. So the ring's atoms in front are written as a data
 * Sgroup - its field named `RING_FIELD`, its data the word "front" - and read back into the edge, where they are still atoms of one ring
 * bound to a metal face-on. A reader that knows nothing of the field keeps the word as data on those atoms.
 *
 * Written for a structure with such a ring alone, and there for each of its rings bound face-on, so that its drawing is read back whole;
 * a ferrocene with no hand is written as ever. A ring fused to one - an indenyl's six-membered ring - is drawn in depth with it: its own
 * atoms in front are a second group, the word "front beside", read back beside the first alone.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import { structuresOf } from "./magnified2d";
import { COORDINATION_BOND, type SgroupMark } from "./molecule";
import { frontDrawn, overMiddle, ringsFaceOn, ringsUnlike, senseDrawn, type EdgeDrawn } from "./perception/faceHands";
import type { FaceOnBond } from "./perception/faceOn";
import { hydrogenCounts, type CountedAtom, type CountedBond } from "./perception/hydrogens";
import { fusedSetsOf, smallestRings, type Edge } from "./perception/rings";

/** The data field a ring's front edge is written under. */
export const RING_FIELD = "MENO_RING";
const FRONT = "front";
const BESIDE = "front beside";

/** What the data Sgroup of the rings fused to one bound face-on holds. */
const BESIDE_FIELD: NonNullable<SgroupMark["field"]> = { name: RING_FIELD, data: [BESIDE] };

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

/** Whether a data Sgroup, or the mark of one on an atom, says "front" of the rings fused to one bound face-on. */
export const saysBeside = (g: Said): boolean => g.type === "DAT" && g.field?.name.trim() === RING_FIELD && g.field.data.join("").trim() === BESIDE;

type Joined = { a: number; b: number; endpoints?: readonly number[] };
type FaceOn = { metal: number; ring: number[] };
/** Rings fused one to another and to those bound face-on `to`: the bonds of theirs by index, but for those of any ring bound face-on, and the atoms those join. */
type Beside = { to: FaceOn[]; bonds: number[]; atoms: Set<number> };

/** The rings fused to those bound face-on (`rings`, all of the structure's), an indenyl's six-membered ring. No bond of a metal is in one: a line from it to each atom of a ring closes none. */
export function besideFaceOn(count: number, bonds: readonly Joined[], rings: readonly FaceOn[]): Beside[] {
  if (!rings.length) return [];
  const metals = new Set(rings.map((r) => r.metal));
  const plain = bonds.flatMap((b, k) => (b.endpoints?.length || metals.has(b.a) || metals.has(b.b) ? [] : [{ k, a: b.a, b: b.b }]));
  const found = smallestRings(count, plain.map((p): Edge => [p.a, p.b]));
  const inOne = (a: number, b: number) => rings.some(({ ring }) => ring.includes(a) && ring.includes(b));
  return fusedSetsOf(found).flatMap((set) => {
    const to = rings.filter(({ ring }) => set.some((r) => found[r].length === ring.length && found[r].every((a) => ring.includes(a))));
    const own = new Set(set.flatMap((r) => found[r].map((a, i) => edgeKey(a, found[r][(i + 1) % found[r].length]))));
    const beside = plain.filter(({ a, b }) => own.has(edgeKey(a, b)) && !inOne(a, b));
    return to.length && beside.length ? [{ to, bonds: beside.map((p) => p.k), atoms: new Set(beside.flatMap((p) => [p.a, p.b])) }] : [];
  });
}
const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const ringKey = (ring: readonly number[]) => [...ring].sort((p, q) => p - q).join();

/** How a bond between `a` and `b` is drawn, the atoms of `front` in front: bold, a wedge narrow at the one behind, or plain. */
function shownBy(front: ReadonlySet<number>, a: number, b: number): FrontBondRead | null {
  const [p, q] = [front.has(a), front.has(b)];
  return p && q ? { display: "bold" } : p || q ? { display: "wedge", narrow: p ? b : a } : null;
}

/** The ring among `rings` whose front `atoms` can be: all of them its atoms, and not every one. */
export const ringInFront = (rings: readonly { ring: number[] }[], atoms: readonly number[]): number[] | null =>
  (atoms.length && rings.find(({ ring }) => atoms.length < ring.length && atoms.every((a) => ring.includes(a)))?.ring) || null;

type FrontAtom = CountedAtom & { x: number; y: number; z?: number | null; isotope?: number };
type FrontBond = CountedBond & FaceOnBond & EdgeDrawn;

/**
 * The atoms in front, by their places among `atoms`, and the word on them, to be written of the structures that have a ring bound face-on whose
 * drawing shows which of its two unlike faces its metal is on: each such ring's, and those of the rings fused to it, where the atoms alone say
 * how each of their bonds is drawn.
 */
export function frontsToWrite(atoms: readonly FrontAtom[], bonds: readonly FrontBond[]): { atoms: number[]; field: NonNullable<SgroupMark["field"]> }[] {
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
  const out = new Map<string, { atoms: number[]; field: NonNullable<SgroupMark["field"]> }>();
  for (const r of rings) {
    if (!own.some((s) => s.includes(r.metal))) continue;
    // (one drawn with no edge in front, and kept in depth: what is nearer than its middle)
    const deep = shown.includes(r) ? overMiddle(r.ring, at) : [];
    const front = frontDrawn(r.ring, bonds) ?? new Set(r.ring.filter((_, k) => deep[k] > 0));
    if (front.size) out.set(ringKey(r.ring), { atoms: r.ring.filter((a) => front.has(a)), field: frontField(wayOf(r.ring, senseDrawn(r.ring, r.metal, at, bonds))) });
  }
  // (none of the rings fused to them drawn with an edge, as most are not: none is looked for)
  const face = (a: number, b: number) => rings.some((r) => r.ring.includes(a) && r.ring.includes(b));
  const edged = (b: FrontBond) => b.display === "bold" || b.display === "wedge";
  if (!bonds.some((b) => edged(b) && !face(b.a, b.b))) return [...out.values()];
  const beside = besideFaceOn(atoms.length, bonds, rings).flatMap(({ to, bonds: of }) => {
    if (!to.some((r) => out.has(ringKey(r.ring)))) return [];
    const front = new Set(of.flatMap((k) => (edged(bonds[k]) ? [bonds[k].a, bonds[k].b].filter((a) => bonds[k].display === "bold" || a !== (bonds[k].narrow ?? bonds[k].a)) : [])));
    const asDrawn = of.every((k) => {
      const [b, shown] = [bonds[k], shownBy(front, bonds[k].a, bonds[k].b)];
      // (one with a wedge that states a centre, which the file has, and is read by)
      if (b.stereo && b.stereo !== "none") return true;
      return shown?.display === (edged(b) ? b.display : undefined) && (shown?.display !== "wedge" || shown.narrow === (b.narrow ?? b.a));
    });
    return front.size && asDrawn ? [{ atoms: [...front].sort((p, q) => p - q), field: BESIDE_FIELD }] : [];
  });
  return [...out.values(), ...beside];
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
  // (a wedge the file has there is drawn as it is)
  const draw = (k: number, front: ReadonlySet<number>) => {
    const b = bonds[k];
    const shown = b.endpoints?.length || b.stereo ? null : shownBy(front, b.a1, b.a2);
    if (shown) read.bonds.set(k, shown);
  };
  const rings = ringsFaceOn(
    atoms.map((a) => ({ el: a.symbol })),
    bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.type <= 4 ? b.type : 1, ...(b.type === COORDINATION_BOND ? { coordination: true } : {}), ...(b.type === 10 ? { hydrogen: true } : {}), ...(b.endpoints?.length ? { endpoints: b.endpoints, attach: b.attach } : {}) })),
  );
  /** Each ring a group names, and whether its edge is read. */
  const named = new Map<FaceOn, boolean>();
  for (const g of said) {
    const ring = ringInFront(rings, g.atoms);
    if (!ring) continue;
    read.groups.add(g);
    const [own, front] = [new Set(ring), new Set(g.atoms)];
    // (its atoms moved by another program, so that the edge shows the metal on the other face, or on none: nothing is said of it)
    const way = /[+-]$/.exec(g.field!.data.join("").trim())?.[0];
    const faceOn = rings.find((r) => r.ring === ring)!;
    const metal = faceOn.metal;
    named.set(faceOn, false);
    const ways = [...ring].map((a, i) => ({ a, b: ring[(i + 1) % ring.length], display: front.has(a) && front.has(ring[(i + 1) % ring.length]) ? "bold" : front.has(a) || front.has(ring[(i + 1) % ring.length]) ? "wedge" : undefined, narrow: front.has(a) ? ring[(i + 1) % ring.length] : a }));
    if (way && wayOf(ring, senseDrawn(ring, metal, (a) => atoms[a], ways)) !== way) continue;
    named.set(faceOn, true);
    bonds.forEach((b, k) => {
      if (own.has(b.a1) && own.has(b.a2)) draw(k, front);
    });
  }
  // (and the rings fused to one, read where that ring's edge is, and left out with it)
  const besides = groups.filter(saysBeside);
  if (!besides.length) return read;
  const near = besideFaceOn(atoms.length, bonds.map((b) => ({ a: b.a1, b: b.a2, endpoints: b.endpoints })), rings);
  for (const g of besides) {
    const of = near.find((n) => g.atoms.length > 0 && g.atoms.every((a) => n.atoms.has(a)) && n.to.some((r) => named.has(r)));
    if (!of) continue;
    read.groups.add(g);
    if (of.to.some((r) => named.get(r))) of.bonds.forEach((k) => draw(k, new Set(g.atoms)));
  }
  return read;
}
