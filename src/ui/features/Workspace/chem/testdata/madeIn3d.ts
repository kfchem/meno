// A structure drawn, roughly in space as a plugin answers it, each ring bound face-on with its metal on the face asked.
import { elementsOf } from "../pageMirror";
import type { Conformers } from "../../../../../lib/roles/client";
import type { Model } from "../../store/types";
import { facesDrawn } from "../facesDrawn";

type P = [number, number, number];

/** The places of `part`'s atoms, in its order: a metal at the origin, each ring of two unlike faces flat over it or under it - `hands`, by ring, 1 with the metal on the face drawn, -1 on the other - and each other atom clear of the rest; `k` tells one from another. */
export function frameOf(part: Model, hands: readonly (1 | -1)[], k = 0): number[] {
  // (two atoms on one atom 1.9 apart or more, and any others not bonded 2.4: what a made structure's checks let stand)
  // (and its centres as they are drawn: a frame of another stereoisomer is set aside for that alone - chem/heldAsAsked)
  const asked = elementsOf(part, { centres: [], doubles: [] }) ?? [];
  for (let spin = k; spin < k + 40; spin += 0.37) {
    const { frame, least } = laidOut(part, hands, spin);
    if (least > 1 && asked.every((x) => x.held(frame))) return frame;
  }
  throw new Error("no such places: a ring drawn flat, or too crowded");
}

function laidOut(part: Model, hands: readonly (1 | -1)[], k: number): { frame: number[]; least: number } {
  let least = Infinity;
  const at = new Map<number, P>();
  // (a ring of like groups on the other side of its metal, whichever way it runs)
  const drawn = facesDrawn(part);
  const like = part.bonds.flatMap((b) => {
    if ((b.endpoints?.length ?? 0) < 5 || drawn.some((f) => b.endpoints!.includes(f.ring[0]))) return [];
    const beside = (id: number) => part.bonds.flatMap((x) => (x.endpoints?.length ? [] : x.a === id ? [x.b] : x.b === id ? [x.a] : [])).filter((o) => b.endpoints!.includes(o));
    const ring = [b.endpoints![0]];
    while (ring.length < b.endpoints!.length) ring.push(beside(ring[ring.length - 1]).find((o) => !ring.includes(o))!);
    return [{ metal: part.atoms.find((a) => a.id === b.a)!.el === "*" ? b.b : b.a, ring, sense: 1 as const }];
  });
  [...drawn, ...like].forEach(({ metal, ring, sense }, j) => {
    const up = j % 2 ? -1 : 1;
    // (over the metal and against the clock as seen from above: with the clock as seen from the metal)
    const way = -up * sense! * (hands[j] ?? 1);
    at.set(metal, [0, 0, 0]);
    ring.forEach((id, i) => at.set(id, [1.2 * Math.cos((way * 2 * Math.PI * i) / ring.length), 1.2 * Math.sin((way * 2 * Math.PI * i) / ring.length), 1.65 * up]));
  });
  // (each star at the middle of what it binds; every other atom 1.5 from the one it hangs from, the way that keeps it furthest from the rest)
  const ways = Array.from({ length: 60 }, (_, i): P => {
    const [z, t] = [1 - (2 * i + 1) / 60, 2.4 * i + k];
    return [1.5 * Math.sqrt(1 - z * z) * Math.cos(t), 1.5 * Math.sqrt(1 - z * z) * Math.sin(t), 1.5 * z];
  });
  const from = [...at.keys()].reverse();
  while (from.length) {
    const id = from.shift()!;
    for (const b of part.bonds) {
      const next = b.a === id ? b.b : b.b === id ? b.a : null;
      if (next == null || at.has(next) || b.endpoints?.length) continue;
      const own = at.get(id)!;
      const near = new Set(part.bonds.flatMap((x) => (x.a === id ? [x.b] : x.b === id ? [x.a] : [])));
      const clear = (w: P) => Math.min(...[...at].flatMap(([o, p]) => (o === id ? [] : [Math.hypot(...own.map((x, c) => x + w[c] - p[c])) / (near.has(o) ? 1.9 : 2.4)])));
      const best = ways.map((w) => ({ w, d: clear(w) })).sort((p, q) => q.d - p.d)[0];
      least = Math.min(least, best.d);
      at.set(next, [own[0] + best.w[0], own[1] + best.w[1], own[2] + best.w[2]]);
      from.push(next);
    }
  }
  for (const b of part.bonds) {
    const star = part.atoms.find((a) => a.el === "*" && (a.id === b.a || a.id === b.b));
    const of = (b.endpoints ?? []).flatMap((id) => (at.has(id) ? [at.get(id)!] : []));
    if (star && of.length) at.set(star.id, [0, 1, 2].map((c) => of.reduce((t, p) => t + p[c], 0) / of.length) as P);
  }
  return { frame: part.atoms.flatMap((a, i) => at.get(a.id) ?? [20 + 2 * i, 5, Math.sin(k + i)]), least };
}

/** A plugin's answer of `frames` of `part`, each of its own energy, in the order given. */
export const answerOf = (part: Model, frames: number[][]) =>
  ({
    atoms: part.atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0 })),
    bonds: part.bonds.filter((b) => !b.endpoints?.length).map((b) => ({ a1: part.atoms.findIndex((a) => a.id === b.a), a2: part.atoms.findIndex((a) => a.id === b.b), order: b.order as 1 | 2 | 3 })),
    stars: part.atoms.flatMap((a, i) => (a.el === "*" ? [i] : [])),
    frames,
    energies: frames.map((_, i) => -1 + i * 1e-4),
    field: "UFF",
    how: [{ label: "Conformers", text: `${frames.length} embedded` }],
    cip: { atoms: {}, bonds: {} },
    smiles: "",
  }) as unknown as Omit<Conformers, "chosen">;

/** Which face each ring of `part` has its metal on in a frame, 1 the one drawn: by its first two atoms, its middle and the metal. */
export const handsIn = (part: Model, frame: readonly number[]): number[] =>
  facesDrawn(part).map(({ metal, ring, sense }) => {
    const p = (id: number): P => { const i = part.atoms.findIndex((a) => a.id === id); return [frame[3 * i], frame[3 * i + 1], frame[3 * i + 2]]; };
    const mid = [0, 1, 2].map((c) => ring.reduce((s, id) => s + p(id)[c], 0) / ring.length);
    const [u, v, m] = [p(ring[0]), p(ring[1]), p(metal)].map((q) => q.map((x, c) => x - mid[c]));
    return Math.sign((u[1] * v[2] - u[2] * v[1]) * m[0] + (u[2] * v[0] - u[0] * v[2]) * m[1] + (u[0] * v[1] - u[1] * v[0]) * m[2]) * sense!;
  });
