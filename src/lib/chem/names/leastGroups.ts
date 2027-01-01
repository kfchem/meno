/**
 * An AND or OR group names every centre of it in the drawing. Of the centres a name says both hands of, those belong to it that must turn to
 * give the other compound: atropine's two hands differ at the carbon of its acid alone, for its tropane is its own mirror image.
 */
import { identity, symmetryOrbits, type IdentityInput } from "../identity";

/** Centres of one group of which every set is tried; a group with more of them is left whole, which says the same compounds. */
const MOST_TRIED = 7;

const turned = (m: IdentityInput, set: ReadonlySet<number>): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => (a.tetra && set.has(i) ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });
const ones = (n: number): number => (n ? (n & 1) + ones(n >> 1) : 0);

/**
 * The structure with each group as small as it can be: the largest set of centres that turned alone gives the same compound stays out of it, and
 * a group that is so as a whole, a structure that is its own mirror image, is none.
 */
export function leastGroups(m: IdentityInput): IdentityInput {
  if (!m.groups?.length) return m;
  const { groups, ...drawn } = m;
  const { orbit } = symmetryOrbits({ atoms: m.atoms.map(({ tetra: _, ...a }) => a), bonds: m.bonds.map(({ stereo: _, ...b }) => b) });
  const like = (atoms: readonly number[]) => new Set(atoms.map((a) => orbit[a])).size < atoms.length;
  const own = identity(drawn).text;
  const same = (set: ReadonlySet<number>) => identity(turned(drawn, set)).text === own;
  const least = groups.flatMap((g) => {
    // (a centre that no symmetry of the bonds moves, and whose neighbours none changes round, turns into another compound in every set)
    const able = g.atoms.filter((c) => orbit.some((o, i) => i !== c && o === orbit[c]) || like(m.bonds.flatMap((b) => (b.a === c ? [b.b] : b.b === c ? [b.a] : []))));
    if (able.length === g.atoms.length && same(new Set(able))) return [];
    if (able.length > MOST_TRIED) return [g];
    const sets = Array.from({ length: Math.max(0, 2 ** able.length - 1) }, (_, k) => k + 1).sort((a, b) => ones(b) - ones(a) || a - b).map((k) => new Set(able.filter((_, i) => k & (1 << i))));
    const out = sets.find((set) => set.size < g.atoms.length && same(set));
    return [out ? { ...g, atoms: g.atoms.filter((a) => !out.has(a)) } : g];
  });
  return least.length ? { ...drawn, groups: least } : drawn;
}
