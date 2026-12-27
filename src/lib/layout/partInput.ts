/**
 * Some of a structure's atoms as an input of their own, with every bond among them and all that is given of them - configurations,
 * axes, a metal's arrangement, faces - each told by its new places: the i-th of `atoms` is its atom i. What is told by an atom left out
 * is left out with it. What the layout is asked (`LayoutInput.sugarsFlat` and the like) is asked of it too.
 */
import type { LayoutInput } from "./perceive";

export function partInput(input: LayoutInput, atoms: readonly number[]): LayoutInput {
  const { atoms: all, bonds, axes, cumulated, arrangements, faces, ...asked } = input;
  const place = new Map(atoms.map((a, i) => [a, i]));
  // (an implicit H, -1 in a configuration, is no atom: it stays as it is)
  const has = (a: number) => a < 0 || place.has(a);
  const to = (a: number) => (a < 0 ? a : place.get(a)!);
  const pair = (r: readonly [number, number]) => [to(r[0]), to(r[1])] as const;
  const run = <T extends { atoms: readonly [number, number]; refs: readonly [number, number] }>(xs: readonly T[]): T[] =>
    xs.filter((x) => [...x.atoms, ...x.refs].every(has)).map((x) => ({ ...x, atoms: pair(x.atoms), refs: pair(x.refs) }));
  return {
    atoms: atoms.map((a) => {
      const { tetra, pi, ...atom } = all[a];
      return {
        ...atom,
        ...(tetra?.neighbours.every(has) ? { tetra: { ...tetra, neighbours: tetra.neighbours.map(to) } } : {}),
        ...(pi?.every(has) ? { pi: pi.map(to) } : {}),
      };
    }),
    bonds: bonds
      .filter((b) => has(b.a) && has(b.b))
      .map(({ stereo, ...b }) => ({ ...b, a: to(b.a), b: to(b.b), ...(stereo?.refs.every(has) ? { stereo: { ...stereo, refs: pair(stereo.refs) } } : {}) })),
    ...(axes ? { axes: run(axes) } : {}),
    ...(cumulated ? { cumulated: run(cumulated) } : {}),
    ...(arrangements
      ? { arrangements: arrangements.filter((x) => [x.metal, ...x.pairs.flat()].every(has)).map((x) => ({ metal: to(x.metal), pairs: x.pairs.map(pair) })) }
      : {}),
    ...(faces ? { faces: faces.filter((f) => [f.metal, ...f.ring].every(has)).map((f) => ({ ...f, metal: to(f.metal), ring: f.ring.map(to) })) } : {}),
    ...asked,
  };
}
