/**
 * Which double bonds a name by descriptor says of an aromatic ring (P-31.1.4.2). Such a name - a bridged ring's (P-23.2), a spiro
 * system's (P-24.2) - says each double bond by its place, and the rule has a benzene ring "shown and described as a cyclohexatriene
 * corresponding to the Kekule structure", other aromatic rings alike. A structure has several, and the one drawn is the drawer's: of them
 * the name takes that with the fewest compound locants (a double bond between two places that do not follow one another), then the lowest
 * locants, those in parentheses ignored, then the lowest of all with them.
 */
import { huckelBonds, keepsSide } from "./aromatic";

/** A bond by the places of its two atoms in the numbering, from 0; `either`: an aromatic ring's, single or double as it is drawn. */
export type PlacedBond = { a: number; b: number; order: number; either?: boolean };

/** The most steps the search takes; past it the arrangement drawn is kept: the name is right then too, and hangs on the drawing. */
const STEPS = 200_000;

/**
 * The bonds an aromatic ring may have single or double, each by its atoms ("a,b", the lower first): those of Hueckel rings, but for a
 * double bond that says a side (`sided`, by index) and one between rings that a large ring runs across, which is no part of an aromatic
 * ring (`keepsSide`). The bonds of a cyclooctatetraene are none of them: turned, they are another compound.
 */
export function eitherWay(n: number, bonds: readonly { a: number; b: number; order: number }[], sided: (i: number) => boolean = () => false): Set<string> {
  if (bonds.filter((b) => b.order === 2).length < 3) return new Set();
  const keeps = keepsSide(n, bonds);
  // (a bond that stays as it is stands as one of no alternating ring)
  return huckelBonds(n, bonds.map((b, i) => (b.order === 2 && (sided(i) || keeps(b)) ? { ...b, order: 3 } : b)));
}

/** Of two arrangements with as many compound locants: the lower places of the double bonds as a set, then all the places that are said. */
function lower(p: readonly PlacedBond[], q: readonly PlacedBond[]): boolean {
  const first = (x: readonly PlacedBond[]) => x.map((b) => Math.min(b.a, b.b));
  const all = (x: readonly PlacedBond[]) => x.flatMap((b) => (Math.abs(b.a - b.b) === 1 ? [Math.min(b.a, b.b)] : [b.a, b.b]));
  for (const said of [first, all]) {
    const [x, y] = [said(p), said(q)].map((s) => s.sort((m, n) => m - n));
    const k = x.findIndex((v, i) => v !== y[i]);
    if (k >= 0) return x[k] < y[k];
  }
  return false;
}

/** The double and triple bonds of a numbered system in the arrangement its name says, `bonds` being all of its bonds as they are drawn. */
export function leastDoubles(bonds: readonly PlacedBond[]): PlacedBond[] {
  const drawn = bonds.filter((b) => b.order > 1);
  const turned = bonds.filter((b) => b.either);
  if (!turned.length) return drawn;
  // (from the lowest place on, each atom of such a ring is paired with one of a higher place: the next one, or by a compound locant)
  const up = new Map<number, number[]>();
  for (const b of turned) {
    const [low, high] = b.a < b.b ? [b.a, b.b] : [b.b, b.a];
    up.set(low, [...(up.get(low) ?? []), high]);
  }
  const places = [...new Set(turned.flatMap((b) => [b.a, b.b]))].sort((p, q) => p - q);
  let steps = 0;
  let best: PlacedBond[] | null = null;
  const pair = (i: number, compound: number, used: ReadonlySet<number>, taken: readonly PlacedBond[]): void => {
    while (i < places.length && used.has(places[i])) i++;
    if (i === places.length) {
      if (!best || lower(taken, best)) best = [...taken];
      return;
    }
    const at = places[i];
    for (const to of up.get(at) ?? []) {
      if (used.has(to) || (to !== at + 1 && !compound) || ++steps > STEPS) continue;
      pair(i + 1, compound - (to === at + 1 ? 0 : 1), new Set([...used, at, to]), [...taken, { a: at, b: to, order: 2 }]);
    }
  };
  for (let compound = 0; !best && compound <= places.length / 2; compound++) pair(0, compound, new Set(), []);
  return best && steps <= STEPS ? [...drawn.filter((b) => !b.either), ...(best as PlacedBond[])] : drawn;
}
