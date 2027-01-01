/**
 * A bond dragged out of an atom of a projection - a chair, a Haworth ring, a Newman pair (docs/EDITOR-2D.md, *Projections*: groups are drawn by extension): it goes to
 * one of that atom's free positions as the projection solids give them (lib/chem/perception/projection), seen as the solid is seen - the one whose seen direction is nearest the pointer's - and
 * nowhere between, so that nothing a projection is extended with is left unread. Pure: the model in, where the bond ends and what the place is called out.
 */
import type { Atom, Bond } from "../store/types";
import { placeHeld, seenPlaces, snapTo, turnedWith, type SeenPlace } from "./chair";
import { apart, newmanExtension, newmansIn, nextSpoke, setOf, spokeAngles, type FoundNewman } from "./newman";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { projectionsIn, sixRingsAt, type FoundProjection } from "./rings";
import { cageWord } from "./cageTip";

/** Where a bond out of `tip` ends, and what the place is called ("axial", "equatorial", "up", "down"): "" where its rings do not agree. */
export type ChairExtension = { end: { x: number; y: number }; name: string };


/**
 * The place a bond dragged out of atom `tip` to `pointer` takes, where `tip` is an atom of a projection of the tool's: the nearer of its free
 * positions that no group holds already. None where `tip` is on no such ring, or both its places are held, and the stroke goes as any.
 */
export function chairExtension(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, tip: number, pointer: { x: number; y: number }): ChairExtension | null {
  const atoms = model.atoms as Atom[];
  const bonds = model.bonds as Bond[];
  // (a Newman pair: the front atom's spokes and the back's, a bond length from the centre)
  const spoke = newmanExtension({ atoms, bonds }, tip, pointer);
  if (spoke) return spoke;
  // (an atom of a ring of a bridged system drawn as a chair: the free places of every chair through it, the nearest the pointer's)
  const cage = cagePlaces({ atoms, bonds }, tip);
  if (cage) {
    const here = atoms.find((a) => a.id === tip)!;
    const best = nearestTo(cage, here, pointer);
    // (named by the solid the cage is, where the whole of it is drawn in perspective; a bridge drawn by hand across a chair of the tool's has none)
    return best ? { end: best.end, name: cageWord(model, tip, best.end) ?? best.name ?? "" } : null;
  }
  for (const found of projectionsIn({ atoms, bonds })) {
    if (!found.ring.includes(tip)) continue;
    const d = found.drawing;
    const k = found.index.get(tip)!;
    const here = atoms.find((a) => a.id === tip)!;
    const taken = heldKinds({ atoms, bonds }, found.ring, tip, d, k);
    const place = snapTo(d, k, { x: pointer.x - here.x + d.atoms[k].x, y: pointer.y - here.y + d.atoms[k].y }, taken);
    if (!place) return null;
    // (the new atom where the free position says, as the ring's own atoms are: the seen vector of that bond, not a bond's length along it)
    return { end: { x: here.x + place.place.x - d.atoms[k].x, y: here.y + place.place.y - d.atoms[k].y }, name: place.free.kind };
  }
  return null;
}

/**
 * The free positions of ring atom `k` of a found projection's drawing `d` (atom `tip` on the page) that a group holds already: a neighbour off the
 * ring standing at one of them, by kind. A group drawn elsewhere by hand holds none.
 */
function heldKinds(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, ring: readonly number[], tip: number, d: FoundProjection["drawing"], k: number): SeenPlace["free"]["kind"][] {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const here = byId.get(tip)!;
  const taken: SeenPlace["free"]["kind"][] = [];
  for (const b of model.bonds) {
    const other = b.a === tip ? b.b : b.b === tip ? b.a : null;
    if (other == null || ring.includes(other)) continue;
    const g = byId.get(other);
    if (!g) continue;
    const held = placeHeld(d, k, here, g);
    if (held) taken.push(held.free.kind);
  }
  return taken;
}

/** A free place of an atom of a ring of a bridged system: where the bond ends, what it is, and the name shown (none where its rings disagree). */
type CagePlace = { end: { x: number; y: number }; kind: SeenPlace["free"]["kind"]; name?: string };

/**
 * The free places of atom `tip` where it is an atom of a ring of a bridged system drawn as a chair (./rings `bridgedRing`): the places of every
 * chair through it, each less those its bonds hold - each bond of the atom that is not a bond of that ring holds the place nearest its seen
 * direction, a group standing on one or a bond of the cage drawn off it (`heldByBonds`). A place is named only where every six-ring through
 * the atom is drawn as a chair and each gives the place nearest it the same kind. None where `tip` is on no such ring.
 */
function cagePlaces(model: { atoms: Atom[]; bonds: Bond[] }, tip: number): CagePlace[] | null {
  const chairs = projectionsIn(model).filter((f) => f.kind === "chair" && f.ring.includes(tip));
  if (!chairs.some((f) => f.bridged)) return null;
  const here = model.atoms.find((a) => a.id === tip)!;
  const placesOf = (f: FoundProjection) => {
    const d = f.drawing;
    const k = f.index.get(tip)!;
    return seenPlaces(d, k).map((p) => ({ end: { x: here.x + p.place.x - d.atoms[k].x, y: here.y + p.place.y - d.atoms[k].y }, kind: p.free.kind }));
  };
  const angle = (p: { x: number; y: number }) => Math.atan2(p.y - here.y, p.x - here.x);
  const apartBy = (p: number, q: number) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
  // (every six-ring through the atom drawn as a chair: else no name is given)
  const six = sixRingsAt(model, tip);
  const allChairs = six.every((r) => chairs.some((f) => f.ring.length === r.length && f.ring.every((id) => r.includes(id))));
  const out: CagePlace[] = [];
  for (const f of chairs) {
    const held = heldByBonds(model, f.ring, tip, placesOf(f));
    for (const p of placesOf(f)) {
      if (held.includes(p.kind)) continue;
      const agreed =
        allChairs &&
        chairs.every((g) => {
          if (g === f) return true;
          const theirs = placesOf(g).sort((a, b) => apartBy(angle(a.end), angle(p.end)) - apartBy(angle(b.end), angle(p.end)))[0];
          return theirs?.kind === p.kind;
        });
      out.push({ ...p, ...(agreed ? { name: p.kind } : {}) });
    }
  }
  return out;
}

/**
 * The places of `tip` on ring `ring` that its bonds hold: each bond of the atom that is not a bond of the ring (`except` left out) holds the place
 * nearest its seen direction, the nearest pairs first, one place to a bond.
 */
function heldByBonds(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, ring: readonly number[], tip: number, places: { end: { x: number; y: number }; kind: SeenPlace["free"]["kind"] }[], except?: number): SeenPlace["free"]["kind"][] {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const here = byId.get(tip)!;
  const at = ring.indexOf(tip);
  const inRing = new Set([ring[(at + 1) % ring.length], ring[(at + ring.length - 1) % ring.length]]);
  const angle = (p: { x: number; y: number }) => Math.atan2(p.y - here.y, p.x - here.x);
  const pairs: { bond: number; kind: SeenPlace["free"]["kind"]; off: number }[] = [];
  for (const b of model.bonds) {
    const other = b.a === tip ? b.b : b.b === tip ? b.a : null;
    if (other == null || other === except || inRing.has(other)) continue;
    const g = byId.get(other);
    if (!g) continue;
    for (const p of places) pairs.push({ bond: b.id, kind: p.kind, off: Math.abs(Math.atan2(Math.sin(angle(g) - angle(p.end)), Math.cos(angle(g) - angle(p.end)))) });
  }
  const held: SeenPlace["free"]["kind"][] = [];
  const used = new Set<number>();
  for (const pair of pairs.sort((p, q) => p.off - q.off)) {
    if (used.has(pair.bond) || held.includes(pair.kind)) continue;
    used.add(pair.bond);
    held.push(pair.kind);
  }
  return held;
}

/** Of `places`, the one whose direction from `here` is nearest the pointer's. */
function nearestTo<P extends { end: { x: number; y: number } }>(places: readonly P[], here: { x: number; y: number }, pointer: { x: number; y: number }): P | null {
  const want = Math.atan2(pointer.y - here.y, pointer.x - here.x);
  const off = (p: P) => Math.abs(Math.atan2(Math.sin(Math.atan2(p.end.y - here.y, p.end.x - here.x) - want), Math.cos(Math.atan2(p.end.y - here.y, p.end.x - here.x) - want)));
  return [...places].sort((p, q) => off(p) - off(q))[0] ?? null;
}

/**
 * Where a ring-fusion atom's group let go changes the junction (`projectionDrop`): on the bond into the other ring, from this part of its
 * length from the ring-fusion atom to this part (a little past the atom it leads to), no further from it than this part of its length.
 */
const JUNCTION_FROM = 0.3;
const JUNCTION_TO = 1.25;
const JUNCTION_BY = 0.35;

/** The order a double-click fills an atom's free positions in: a chair's equatorial before its axial, a Haworth ring's up before its down. */
const FILL_ORDER: readonly SeenPlace["free"]["kind"][] = ["equatorial", "axial", "up", "down"];

/**
 * Where the one bond a double-click adds to atom `tip` ends, where `tip` is an atom of a projection of the tool's (docs/EDITOR-2D.md,
 * *Projections*): a chair's or a Haworth ring's atom at its first free position by `FILL_ORDER`, at the length the drawing gives it; a Newman
 * pair's atom at the next free spoke of its own set (`nextSpoke`). `"full"` where `tip` is such an atom and has no free position - nothing is
 * added, never a bond between two positions - and none where `tip` is no such atom, and the bond goes as any.
 */
export function projectionBond(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, tip: number): { x: number; y: number } | "full" | null {
  const spoke = nextSpoke(model, tip);
  if (spoke) return spoke;
  // (an atom of a ring of a bridged system drawn as a chair: its first free place of every chair through it)
  const cage = cagePlaces({ atoms: model.atoms as Atom[], bonds: model.bonds as Bond[] }, tip);
  if (cage) {
    const first = [...cage].sort((p, q) => FILL_ORDER.indexOf(p.kind) - FILL_ORDER.indexOf(q.kind))[0];
    return first ? first.end : "full";
  }
  for (const found of projectionsIn({ atoms: model.atoms as Atom[], bonds: model.bonds as Bond[] })) {
    if (!found.ring.includes(tip)) continue;
    const d = found.drawing;
    const k = found.index.get(tip)!;
    const here = model.atoms.find((a) => a.id === tip)!;
    const taken = heldKinds(model, found.ring, tip, d, k);
    const free = seenPlaces(d, k)
      .filter((p) => !taken.includes(p.free.kind))
      .sort((p, q) => FILL_ORDER.indexOf(p.free.kind) - FILL_ORDER.indexOf(q.free.kind))[0];
    if (!free) return "full";
    return { x: here.x + free.place.x - d.atoms[k].x, y: here.y + free.place.y - d.atoms[k].y };
  }
  return null;
}

/** What hangs from `first`, a neighbour of `stem`, `first` itself the first of it; none where it comes back to `stem` - by a ring it is in, or one drawn on. */
function hanging(bonds: readonly Bond[], stem: number, first: number): number[] | null {
  const out = [first];
  const seen = new Set([stem, first]);
  for (let h = 0; h < out.length; h++) {
    for (const b of bonds) {
      const v = b.a === out[h] ? b.b : b.b === out[h] ? b.a : null;
      if (v == null) continue;
      if (v === stem && out[h] !== first) return null;
      if (seen.has(v)) continue;
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

/**
 * The rest of a projection's group that goes with its first atom, dragged: the ring atom `stem` it hangs from, its atoms but the first
 * (`ids`), and whether they turn with its bond, as *Flip chair* turns a group - or go by its step alone, a chair or another projection among
 * them, which reads as drawn only as it stands.
 */
export type Carried = { stem: number; ids: number[]; turns: boolean };

/**
 * What goes with atom `moving` where it is the first atom of a longer group on a ring atom of a chair or a Haworth ring of the tool's. None
 * where it has one bond, where it is itself in such a ring or hangs from two of them (which of the two stays?), where what hangs from it comes back to
 * the ring, and where the group stands off both its atom's places with no other free (`projectionDrop`): then it goes as any atom, alone.
 */
export function carriedWith(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, moving: number): Carried | null {
  const carried = groupOn(model, moving);
  const here = model.atoms.find((a) => a.id === moving);
  return carried && here && projectionDrop(model, moving, here) ? carried : null;
}

function groupOn(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, moving: number): Carried | null {
  const next = model.bonds.flatMap((b) => (b.a === moving ? [b.b] : b.b === moving ? [b.a] : []));
  if (next.length < 2) return null;
  const rings = projectionsIn({ atoms: model.atoms as Atom[], bonds: model.bonds as Bond[] }).map((f) => f.ring);
  // (or a Newman pair's: its front or its back atom)
  const pairs = newmansIn({ atoms: model.atoms as Atom[], bonds: model.bonds as Bond[] });
  const inPair = (id: number) => pairs.some((p) => p.front === id || p.back === id);
  const stems = next.filter((id) => rings.some((r) => r.includes(id)) || inPair(id));
  if (stems.length !== 1 || rings.some((r) => r.includes(moving)) || inPair(moving)) return null;
  const all = hanging(model.bonds, stems[0], moving);
  return all && { stem: stems[0], ids: all.slice(1), turns: !rings.some((r) => all.includes(r[0])) };
}

/**
 * The first atom of the one group of a projection the atoms `taken` are, all of it and nothing more: joined to the rest of the drawing by one
 * bond, to an atom of a chair, a Haworth ring or a Newman pair. None where they are anything else, or one atom, which is dragged by itself.
 */
export function wholeGroup(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, taken: ReadonlySet<number>): number | null {
  if (taken.size < 2) return null;
  const out = model.bonds.filter((b) => taken.has(b.a) !== taken.has(b.b));
  if (out.length !== 1) return null;
  const first = taken.has(out[0].a) ? out[0].a : out[0].b;
  const group = groupOn(model, first);
  return group && group.ids.length + 1 === taken.size && group.ids.every((id) => taken.has(id)) ? first : null;
}

/** Where the atoms that go with `moving` are, it being at `to`. */
export function carriedTo(model: { atoms: readonly Atom[] }, moving: number, { stem, ids, turns }: Carried, to: { x: number; y: number }): { id: number; x: number; y: number }[] {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const [root, here] = [byId.get(stem), byId.get(moving)];
  if (!root || !here) return [];
  const placed = turns ? turnedWith(root, here, root, to) : (p: { x: number; y: number }) => ({ x: p.x + to.x - here.x, y: p.y + to.y - here.y });
  return ids.flatMap((id) => (byId.has(id) ? [{ id, ...placed(byId.get(id)!) }] : []));
}

/**
 * Where a projection's group comes to rest when its first atom is dragged and let go at `pointer` (docs/EDITOR-2D.md, *Projections*), where `moving`
 * is that atom: of one bond, to a ring atom of a chair or a Haworth ring of the tool's or to an atom of a Newman pair, or with more hanging from
 * it on such a ring atom, which goes with it (`carriedWith`). In page units, the same at every zoom.
 * - A chair's or a Haworth ring's group standing at one of its atom's two positions: the position whose seen direction is nearest the pointer's,
 *   its own or the other; the other held by a group, the two change places (`swap`: that group's first atom to where the dragged one stood, the
 *   rest of it turned with its bond, as the dragged one's is). Never between two, never two groups at one. The other held by a bond of a ring - what
 *   holds it comes back to the ring, as a ring drawn on the chair by hand does - it is no group to change places with: the dragged one rests
 *   at its own position, and nothing else moves.
 * - The lone group at a ring-fusion atom of a pair of chairs the tool fused, which has one position: the position, or the place the other
 *   ring's bond holds there, as drawn now, at the group's own length - the latter only with the pointer on that bond (`JUNCTION_FROM`...),
 *   and its seen direction nearer the pointer's. Let go on the bond's, the ring junction changes (`junction`: that atom, the change
 *   projections/junction's); the bond of a ring drawn by hand there has no drawing of the tool's, and the group rests at its own position.
 * - Such a group standing at neither (drawn by hand): the nearest FREE position; both held, none (the drag goes as any).
 * - A Newman pair's group off every spoke of its atom's set (the set its other groups stand on, or the tool's default): the nearest free spoke of
 *   it, a bond length from the centre; one on a spoke is turned with its set instead (utils/newmanTurn), and none is free, none.
 * None where `moving` is no such group.
 */
export function projectionDrop(
  model: { atoms: readonly Atom[]; bonds: readonly Bond[] },
  moving: number,
  pointer: { x: number; y: number },
): { to: { x: number; y: number }; swap?: Map<number, { x: number; y: number }>; junction?: number } | null {
  const atoms = model.atoms as Atom[];
  const bonds = model.bonds as Bond[];
  const own = bonds.filter((b) => b.a === moving || b.b === moving);
  const carried = groupOn(model, moving);
  if (own.length !== 1 && !carried) return null;
  const stem = carried ? carried.stem : own[0].a === moving ? own[0].b : own[0].a;
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const here = byId.get(moving);
  const root = byId.get(stem);
  if (!here || !root) return null;
  const pair = newmansIn(model).find((f) => f.front === stem || f.back === stem);
  if (pair) return spokeDrop(pair, moving, pointer);
  const want = Math.atan2(pointer.y - root.y, pointer.x - root.x);
  const all = projectionsIn({ atoms, bonds });
  for (const found of all) {
    if (!found.ring.includes(stem) || found.ring.includes(moving)) continue;
    const d = found.drawing;
    const k = found.index.get(stem)!;
    const places = seenPlaces(d, k).map((p) => ({ kind: p.free.kind, at: { x: root.x + p.place.x - d.atoms[k].x, y: root.y + p.place.y - d.atoms[k].y } }));
    const placeOf = (a: { x: number; y: number }) => {
      const held = placeHeld(d, k, root, a);
      return held && places.find((p) => p.kind === held.free.kind);
    };
    // (the positions the atom's other groups hold, by kind)
    const holders = new Map<string, number>();
    for (const b of bonds) {
      const g = b.a === stem ? b.b : b.b === stem ? b.a : null;
      if (g == null || g === moving || found.ring.includes(g)) continue;
      const p = placeOf(byId.get(g)!);
      if (p) holders.set(p.kind, g);
    }
    // (a ring of a bridged system: a place a bond of the cage holds, drawn off it, is no place to rest at)
    const blocked = found.bridged ? heldByBonds(model, found.ring, stem, places.map((p) => ({ end: p.at, kind: p.kind })), moving).filter((kind) => !holders.has(kind)) : [];
    const open = places.filter((p) => !blocked.includes(p.kind));
    const off = (p: (typeof places)[number]) => Math.abs(Math.atan2(Math.sin(Math.atan2(p.at.y - root.y, p.at.x - root.x) - want), Math.cos(Math.atan2(p.at.y - root.y, p.at.x - root.x) - want)));
    const nearest = (among: typeof places) => [...among].sort((p, q) => off(p) - off(q))[0];
    const mine = placeOf(here);
    if (!mine) {
      const free = open.filter((p) => !holders.has(p.kind));
      return free.length ? { to: nearest(free).at } : null;
    }
    // (a ring-fusion atom of a pair the tool fused: its one position, or the place the other ring's bond holds, toward the atom it leads to)
    const second = places.length === 1 ? all.find((f) => f !== found && f.kind === "chair" && f.ring.includes(stem)) : undefined;
    const across = second && bonds.map((b) => (b.a === stem ? b.b : b.b === stem ? b.a : null)).find((v) => v != null && second.ring.includes(v) && !found.ring.includes(v));
    if (across != null) {
      const n = byId.get(across)!;
      const scale = Math.hypot(mine.at.x - root.x, mine.at.y - root.y) / Math.hypot(n.x - root.x, n.y - root.y);
      const held = { kind: mine.kind, at: { x: root.x + (n.x - root.x) * scale, y: root.y + (n.y - root.y) * scale } };
      // (only let go on that bond - by it, past its first part, out to a little beyond the atom it leads to: the junction changes by no drop
      //  that merely points that way, on the page around)
      const length = Math.hypot(n.x - root.x, n.y - root.y);
      const along = ((pointer.x - root.x) * (n.x - root.x) + (pointer.y - root.y) * (n.y - root.y)) / (length * length);
      const aside = Math.abs((pointer.x - root.x) * (n.y - root.y) - (pointer.y - root.y) * (n.x - root.x)) / length;
      if (along >= JUNCTION_FROM && along <= JUNCTION_TO && aside <= JUNCTION_BY * length && off(held) < off(mine)) return { to: held.at, junction: stem };
    }
    const target = nearest(open) ?? mine;
    const other = holders.get(target.kind);
    if (target.kind === mine.kind || other == null) return { to: target.at };
    // (the two groups change places: the other one, with all that hangs from it, its first atom to the dragged one's place)
    const [dx, dy] = [mine.at.x - target.at.x, mine.at.y - target.at.y];
    // (what holds the place comes back to the ring - a ring drawn on it by hand, a chain closed onto it: a bond of a ring, no group, and
    //  carried across it would pull the ring out of shape; the dragged group rests at its own place)
    const theirs = hanging(bonds, stem, other);
    if (!theirs) return { to: mine.at };
    const swap = new Map(theirs.map((id) => [id, { x: byId.get(id)!.x + dx, y: byId.get(id)!.y + dy }]));
    // (and turned with its bond, as the dragged one is: moved alone, its second atom would come to lie by the ring atom, and a centre in it
    //  could read as its other hand)
    const rest = groupOn(model, other);
    if (rest) for (const { id, x, y } of carriedTo(model, other, rest, swap.get(other)!)) swap.set(id, { x, y });
    swap.set(moving, target.at);
    if (carried) for (const { id, x, y } of carriedTo(model, moving, carried, target.at)) swap.set(id, { x, y });
    return { to: target.at, swap };
  }
  return null;
}

/** `projectionDrop` for a group of a Newman pair: the nearest free spoke of its atom's set, where it lies off every one of them. */
function spokeDrop(pair: FoundNewman, moving: number, pointer: { x: number; y: number }): { to: { x: number; y: number } } | null {
  const back = pair.groups.back.some((g) => g.id === moving);
  const mine = back ? pair.groups.back : pair.groups.front;
  const me = mine.find((g) => g.id === moving);
  if (!me) return null;
  const rest = mine.filter((g) => g.id !== moving);
  // (the set its atom's other groups stand on; the front's read first, as the back's offset follows it; none of them, the tool's default)
  const frontGroups = back ? pair.groups.front : rest;
  const front = setOf(frontGroups, false, null);
  if (frontGroups.length && !front) return null;
  const frontSet = front?.set ?? "A";
  let angles: number[];
  if (back) {
    const b = setOf(rest, true, frontSet);
    if (rest.length && !b) return null;
    angles = spokeAngles(b?.set ?? (frontSet === "A" ? "B" : "A"), true, b?.eclipsed ?? false);
  } else angles = spokeAngles(frontSet, false, false);
  if (angles.some((a) => apart(a, me.angle) < 1e-3)) return null;
  const want = (((Math.atan2(pointer.y - pair.at.y, pointer.x - pair.at.x) * 180) / Math.PI) % 360 + 360) % 360;
  const free = angles.filter((a) => !rest.some((g) => apart(g.angle, a) < 1e-3)).sort((p, q) => apart(p, want) - apart(q, want));
  if (!free.length) return null;
  const rad = (free[0] * Math.PI) / 180;
  return { to: { x: pair.at.x + NOMINAL_BOND_LENGTH * Math.cos(rad), y: pair.at.y + NOMINAL_BOND_LENGTH * Math.sin(rad) } };
}

/**
 * Where the bond after a projection's group goes, out of `tip`, its first atom - an atom whose one bond is to an atom of a projection of the
 * tool's, standing at one of that atom's free positions: 120 degrees from that bond, to the side nearer the pointer, `length` long. Never on
 * along the group's own line: two bonds in one line hide the atom between them, and a CH2OH drawn straight up reads as one bond to an OH
 * (docs/EDITOR-2D.md, *Projections*). None where `tip` is no such atom, and the stroke goes as any.
 */
export function groupBend(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, tip: number, pointer: { x: number; y: number }, length: number): { end: { x: number; y: number }; from: number } | null {
  const atoms = model.atoms as Atom[];
  const bonds = model.bonds as Bond[];
  const own = bonds.filter((b) => b.a === tip || b.b === tip);
  if (own.length !== 1) return null;
  const stem = own[0].a === tip ? own[0].b : own[0].a;
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const here = byId.get(tip);
  const root = byId.get(stem);
  if (!here || !root) return null;
  for (const found of projectionsIn({ atoms, bonds })) {
    if (!found.ring.includes(stem) || found.ring.includes(tip)) continue;
    const d = found.drawing;
    const k = found.index.get(stem)!;
    // (the group stands at one of the ring atom's free positions: a bond drawn elsewhere by hand is the chemist's own)
    const at = placeHeld(d, k, root, here) != null;
    if (!at) return null;
    const back = Math.atan2(root.y - here.y, root.x - here.x);
    const want = Math.atan2(pointer.y - here.y, pointer.x - here.x);
    const off = (a: number) => Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want)));
    const turns = [back + (2 * Math.PI) / 3, back - (2 * Math.PI) / 3];
    const angle = off(turns[0]) <= off(turns[1]) ? turns[0] : turns[1];
    return { end: { x: here.x + length * Math.cos(angle), y: here.y + length * Math.sin(angle) }, from: back };
  }
  return null;
}

/**
 * A projection's group whose first atom is made linear by its bonds - a triple bond, or two double bonds, at an atom of two bonds: a nitrile,
 * an alkyne, an isocyanide on a ring atom of the tool's - drawn straight on, its two bonds in one line (GR-4.1.1), as the bend out of a
 * group's atom (`groupBend`) cannot draw it, the order being set after the stroke. What lies beyond the atom is turned about it, as drawn,
 * until its next atom is straight on from the ring atom; nothing where `atom` is no such group, is straight already, or what lies beyond
 * comes round to the ring. The new places, by atom id.
 */
export function straightenedGroup(model: { atoms: readonly Atom[]; bonds: readonly Bond[] }, atom: number): Map<number, { x: number; y: number }> | null {
  const atoms = model.atoms as Atom[];
  const bonds = model.bonds as Bond[];
  const own = bonds.filter((b) => b.a === atom || b.b === atom);
  if (own.length !== 2) return null;
  const linear = own.some((b) => b.order === 3) || own.every((b) => b.order === 2);
  if (!linear) return null;
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const here = byId.get(atom);
  if (!here) return null;
  for (const stemBond of own) {
    const stem = stemBond.a === atom ? stemBond.b : stemBond.a;
    const root = byId.get(stem);
    if (!root) continue;
    const found = projectionsIn({ atoms, bonds }).find((f) => f.ring.includes(stem) && !f.ring.includes(atom));
    if (!found) continue;
    const d = found.drawing;
    const k = found.index.get(stem)!;
    const at = placeHeld(d, k, root, here) != null;
    if (!at) return null;
    const onBond = own.find((b) => b !== stemBond)!;
    const far = onBond.a === atom ? onBond.b : onBond.a;
    const next = byId.get(far);
    if (!next) return null;
    const want = Math.atan2(here.y - root.y, here.x - root.x);
    const now = Math.atan2(next.y - here.y, next.x - here.x);
    const turn = Math.atan2(Math.sin(want - now), Math.cos(want - now));
    if (Math.abs(turn) < 1e-6) return null;
    // (what lies beyond: every atom reached from the next one without going back through `atom`; none of the ring's)
    const beyond = new Set([far]);
    const todo = [far];
    while (todo.length) {
      const u = todo.pop()!;
      for (const b of bonds) {
        const v = b.a === u ? b.b : b.b === u ? b.a : null;
        if (v == null || v === atom || beyond.has(v)) continue;
        if (found.ring.includes(v) || v === stem) return null;
        beyond.add(v);
        todo.push(v);
      }
    }
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const moved = new Map<number, { x: number; y: number }>();
    for (const id of beyond) {
      const p = byId.get(id)!;
      const [dx, dy] = [p.x - here.x, p.y - here.y];
      moved.set(id, { x: here.x + dx * c - dy * s, y: here.y + dx * s + dy * c });
    }
    return moved;
  }
  return null;
}
