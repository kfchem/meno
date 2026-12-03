/**
 * Which of a six-ring's two chairs is drawn, as a function of the structure and its stated configuration (docs/EDITOR-2D.md,
 * *Projections*; docs/LAYOUT-2D.md, *Sugars and nucleosides*) - no drawing asked. *Draw as chair* asks it of the configuration its flat
 * drawing states; Clean-up asks it of a sugar unit, and asks too whether the chair is known (`knownChair`).
 *
 * The choice is no rule of any text: it is Meno's convention, by the KIND of each axial group - the atom bound to the ring
 * (`groupKind`), ordered after published conformational energies (A-values), with no value of them here - the first of: fewer axial
 * tertiary alkyl groups; fewer groups axial; the axial groups' kinds, largest first, the smaller axial; their sizes by their
 * non-hydrogen atoms; and, only where a caller names one, its group (the lowest by canonical rank) equatorial.
 *
 * A chair is named by its side: in chair `s`, the axial bond at the ring's atom `i` (as the ring is listed) points to the face the ring
 * runs clockwise from where `(i + s)` is even, to the other face where it is odd. A group's face is read from its centre's configuration.
 */
import type { ChemGraph } from "./graph";
import type { Tetrahedral } from "./stereo/types";
import { factsOf } from "./facts";
import { aromaticIn } from "./flatRings";
import { implicitHydrogens } from "./hydrogens";
import { candidates } from "./stereo/candidates";
import type { SugarUnit } from "./sugars";

/**
 * A group's kind on a ring, by the atom X bound to the ring (`x`, its ring atom `ring`): 5, a carbon of four single bonds and no H
 * (tert-butyl, CF3); 4, a carbon of four single bonds and one H, an aromatic carbon, Si, an S carrying two S=O; 3, a carbon of four
 * single bonds and two or three H; 2, a carbon with a double bond, an N with single bonds only or a nitro N, an S with one S=O - and any
 * atom not named here (P, B, Se, an azide's N, an aromatic N: that default has no measured basis); 1, an O, an S with no S=O; 0, a
 * halogen, a carbon with a triple bond, an N whose one other neighbour is a carbon bound to it by a double or a triple bond (NC, NCO,
 * NCS), Hg. A charged atom takes its element's kind. Ordered after published conformational energies (A-values): only the order here.
 * A carbon's H: its own (`hs`), else as many as its bonds leave, and each H bonded to it as an atom.
 */
export function groupKind(g: ChemGraph, x: number, ring: number, aromatic: ReadonlySet<number>): number {
  const a = g.atoms[x];
  if (!a) return 2;
  const f = factsOf(g);
  const links = f.bondsAt[x].map((k) => ({ to: g.bonds[k].a === x ? g.bonds[k].b : g.bonds[k].a, order: g.bonds[k].order }));
  const other = links.filter((l) => l.to !== ring);
  const toO = (order: number) => other.filter((l) => l.order === order && g.atoms[l.to]?.el === "O").length;
  switch (a.el) {
    case "F":
    case "Cl":
    case "Br":
    case "I":
    case "Hg":
      return 0;
    case "O":
      return 1;
    case "Si":
      return 4;
    case "S": {
      const so = toO(2);
      return so >= 2 ? 4 : so === 1 ? 2 : 1;
    }
    case "N": {
      // (one other neighbour, a carbon, bound by a double or a triple bond: an isocyanide, an isocyanate, an isothiocyanate)
      if (other.length === 1 && other[0].order >= 2 && g.atoms[other[0].to]?.el === "C") return 0;
      return 2;
    }
    case "C": {
      if (links.some((l) => l.order === 3)) return 0;
      if (aromatic.has(x)) return 4;
      if (links.some((l) => l.order !== 1)) return 2;
      const hs = (a.hs ?? implicitHydrogens("C", links.length, a.charge ?? 0)) + links.filter((l) => g.atoms[l.to]?.el === "H").length;
      return hs === 0 ? 5 : hs === 1 ? 4 : 3;
    }
    default:
      return 2;
  }
}

/** Whether an axial group counts first, before the count of axial groups: a tertiary alkyl - kind 5, its three other neighbours carbons. */
export function tertiaryAlkyl(g: ChemGraph, x: number, ring: number, aromatic: ReadonlySet<number>): boolean {
  if (groupKind(g, x, ring, aromatic) !== 5) return false;
  const others = factsOf(g).around[x].filter((o) => o !== ring);
  return others.length === 3 && others.every((o) => g.atoms[o]?.el === "C");
}

/** What a chair puts where: at each ring atom, its group on the equatorial place and its group on the axial one (-1 or none: an H not drawn). */
export type ChairWay = {
  /** 0 or 1: see the module. */
  side: 0 | 1;
  places: ReadonlyMap<number, { eq?: number; ax?: number }>;
  /** The groups on an axial place, H drawn as atoms among them. */
  axial: ReadonlySet<number>;
  /** The groups of centres left open: equatorial, on a wavy bond. */
  wavy: readonly number[];
  /** The rule's four keys, in order: axial tertiary alkyl groups, axial groups, their kinds and their sizes, largest first, six each. */
  key: readonly number[];
  /** 1 where the group the caller named lowest is axial. */
  tie: number;
};

/** A ring's configuration as the chair is asked it: each ring atom's that is stated, and the centres left open. */
export type RingConfiguration = { centres: ReadonlyMap<number, Tetrahedral>; open?: ReadonlySet<number> };

/** The sign of a permutation of `to`'s entries into `from`'s order: 1 even, -1 odd, 0 where they are not the same entries. */
function parity(from: readonly number[], to: readonly number[]): number {
  if (from.length !== to.length) return 0;
  const p = to.map((x) => from.indexOf(x));
  if (p.some((i) => i < 0) || new Set(p).size !== p.length) return 0;
  let sign = 1;
  const seen = new Array<boolean>(p.length).fill(false);
  for (let i = 0; i < p.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = p[j]) {
      seen[j] = true;
      len++;
    }
    if (len % 2 === 0) sign = -sign;
  }
  return sign;
}

/**
 * Whether group `x` of the centre at ring atom `r` - between ring atoms `before` and `after`, as the ring is listed - lies on the face
 * the ring runs clockwise from, as its configuration `t` says: none where `t` does not name them all.
 */
export function onClockwiseFace(t: Tetrahedral, before: number, after: number, x: number): boolean | null {
  const round = t.neighbours.length === 3 ? [...t.neighbours, -2] : [...t.neighbours];
  const rest = round.filter((n) => n !== before && n !== after && n !== x);
  if (rest.length !== 1) return null;
  const sign = parity(round, [before, after, x, rest[0]]);
  if (!sign) return null;
  // (the volume the three span, from the centre, is positive just where the third lies on the face the first two run clockwise from)
  return t.volume * sign > 0;
}

/**
 * The two chairs of a six-ring `ring` (atoms in order round it) of `g`, as its configuration `conf` puts its groups: none where the
 * configuration cannot be put on a chair. `aromatic`: the aromatic atoms, for the groups' kinds; `lowest`: a group to keep equatorial
 * on a last tie.
 */
export function chairWays(g: ChemGraph, ring: readonly number[], conf: RingConfiguration, opts: { aromatic?: ReadonlySet<number>; lowest?: number } = {}): [ChairWay, ChairWay] | null {
  if (ring.length !== 6) return null;
  const f = factsOf(g);
  const inRing = new Set(ring);
  const aromatic = opts.aromatic ?? aromaticIn(g.atoms, g.bonds, f.rings);
  const groups = new Map(ring.map((r) => [r, f.around[r].filter((n) => !inRing.has(n))]));
  // (what hangs from a group's first atom, the ring left out: its size, all atoms; its heavy atoms, all but H)
  const hanging = (from: number, first: number): number[] => {
    const out = [first];
    const seen = new Set([from, first]);
    for (let h = 0; h < out.length; h++) {
      for (const n of f.around[out[h]]) {
        if (seen.has(n) || inRing.has(n)) continue;
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  };
  const size = (r: number, x: number) => hanging(r, x).length;
  const heavy = (r: number, x: number) => hanging(r, x).filter((h) => g.atoms[h].el !== "H").length;
  const way = (side: 0 | 1): ChairWay | null => {
    const places = new Map<number, { eq?: number; ax?: number }>();
    const axial = new Set<number>();
    const wavy: number[] = [];
    const kinds: number[] = [];
    const sizes: number[] = [];
    let count = 0;
    let tertiary = 0;
    for (let i = 0; i < 6; i++) {
      const r = ring[i];
      const gs = groups.get(r)!;
      const axialUp = (i + side) % 2 === 0;
      let eq: number | undefined;
      let ax: number | undefined;
      const t = conf.centres.get(r);
      if (t && gs.length >= 1) {
        const up = onClockwiseFace(t, ring[(i + 5) % 6], ring[(i + 1) % 6], gs[0]);
        if (up == null) return null;
        [eq, ax] = up === axialUp ? [gs[1], gs[0]] : [gs[0], gs[1]];
      } else if (conf.open?.has(r)) {
        // (a centre left open: its group equatorial, on a wavy bond; the other place its H)
        [eq, ax] = [gs[0], gs[1]];
        if (gs[0] != null) wavy.push(gs[0]);
      } else if (gs.length === 1) eq = gs[0];
      else if (gs.length === 2) [eq, ax] = size(r, gs[0]) >= size(r, gs[1]) ? [gs[0], gs[1]] : [gs[1], gs[0]];
      places.set(r, { ...(eq != null ? { eq } : {}), ...(ax != null ? { ax } : {}) });
      if (ax == null) continue;
      axial.add(ax);
      if (g.atoms[ax].el === "H") continue;
      count++;
      sizes.push(heavy(r, ax));
      kinds.push(groupKind(g, ax, r, aromatic));
      if (tertiaryAlkyl(g, ax, r, aromatic)) tertiary++;
    }
    const padded = (xs: number[]) => [...xs.sort((p, q) => q - p), -1, -1, -1, -1, -1, -1].slice(0, 6);
    const tie = opts.lowest != null && axial.has(opts.lowest) ? 1 : 0;
    return { side, places, axial, wavy, key: [tertiary, count, ...padded(kinds), ...padded(sizes)], tie };
  };
  const a = way(0);
  const b = way(1);
  return a && b ? [a, b] : null;
}

/**
 * Which chair a ring on a picture is (`ChairWay.side`): `ring` its atoms' places in space, in the ring's order (x right, y up, z toward
 * the viewer), and the direction of the axial bond at its first atom.
 */
export function sideOnPicture(ring: readonly { x: number; y: number; z: number }[], axialAtFirst: { x: number; y: number; z: number }): 0 | 1 {
  const n = ring.length;
  const c = ring.reduce((m, p) => ({ x: m.x + p.x / n, y: m.y + p.y / n, z: m.z + p.z / n }), { x: 0, y: 0, z: 0 });
  // (the normal the ring runs counterclockwise round, seen from its tip)
  const normal = { x: 0, y: 0, z: 0 };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % n];
    const [u, v] = [
      { x: p.x - c.x, y: p.y - c.y, z: p.z - c.z },
      { x: q.x - c.x, y: q.y - c.y, z: q.z - c.z },
    ];
    normal.x += u.y * v.z - u.z * v.y;
    normal.y += u.z * v.x - u.x * v.z;
    normal.z += u.x * v.y - u.y * v.x;
  });
  const toward = axialAtFirst.x * normal.x + axialAtFirst.y * normal.y + axialAtFirst.z * normal.z;
  return toward < 0 ? 0 : 1;
}

/** Of two keys, -1 where the first is the smaller, 1 where the second is, 0 where they are equal. */
export function byKey(p: readonly number[], q: readonly number[]): number {
  for (let i = 0; i < Math.max(p.length, q.length); i++) if ((p[i] ?? 0) !== (q[i] ?? 0)) return (p[i] ?? 0) < (q[i] ?? 0) ? -1 : 1;
  return 0;
}

/** The chair the rule chooses of two: by its four keys, then by the named group (see the module); `ways[0]` where even that ties. */
export function chosenChair(ways: readonly [ChairWay, ChairWay]): ChairWay {
  const [a, b] = ways;
  return byKey([...b.key, b.tie], [...a.key, a.tie]) < 0 ? b : a;
}

/**
 * Which chair a sugar unit is drawn in by Clean-up, where that is known; none where it is not. Known where all four hold: K1, the unit is
 * a six-ring; K2, every ring carbon that is a centre has its configuration stated - C1 alone may be open, where K3 and K4 name the same
 * chair for both its configurations, its group then equatorial on a wavy bond (`open`); K3, the two chairs differ on one of the rule's
 * four keys (the rule names the chair by chemistry, not by a tie); K4, where C5 carries a carbon, the chair named has it equatorial.
 * The ring as `chairWays` takes it: the unit's atoms, C1 first.
 */
export function knownChair(g: ChemGraph, unit: SugarUnit): { way: ChairWay; open: number | null } | null {
  const ring = unit.atoms;
  if (ring.length !== 6) return null;
  const f = factsOf(g);
  const centre = new Set(candidates(g).flatMap((c) => (c.kind === "centre" ? [c.at] : [])));
  const stated = new Map(ring.flatMap((r): [number, Tetrahedral][] => (g.atoms[r].tetra ? [[r, g.atoms[r].tetra!]] : [])));
  const unstated = ring.filter((r) => centre.has(r) && !stated.has(r));
  if (unstated.length > 1 || (unstated.length === 1 && unstated[0] !== unit.c1)) return null;
  const aromatic = aromaticIn(g.atoms, g.bonds, f.rings);
  const carbonsOf5 = f.around[unit.c5].filter((b) => !ring.includes(b) && g.atoms[b].el === "C");
  const named = (centres: ReadonlyMap<number, Tetrahedral>, open?: ReadonlySet<number>): ChairWay | null => {
    const ways = chairWays(g, ring, { centres, open }, { aromatic });
    if (!ways || byKey(ways[0].key, ways[1].key) === 0) return null;
    const way = chosenChair(ways);
    return carbonsOf5.some((c) => way.axial.has(c)) ? null : way;
  };
  if (!unstated.length) {
    const way = named(stated);
    return way && { way, open: null };
  }
  // (C1 open: each of its configurations given in turn - the same chair named by both, or none)
  const c1 = unit.c1;
  const gs = f.around[c1].filter((b) => !ring.includes(b));
  const round = [ring[5], ring[1], ...gs, ...(gs.length < 2 ? [-1] : [])];
  if (round.length !== 4) return null;
  const sides = ([1, -1] as const).map((volume) => named(new Map([...stated, [c1, { neighbours: round, volume }]])));
  if (!sides[0] || !sides[1] || sides[0].side !== sides[1].side) return null;
  const ways = chairWays(g, ring, { centres: stated, open: new Set([c1]) }, { aromatic });
  if (!ways) return null;
  return { way: ways[sides[0].side], open: c1 };
}
