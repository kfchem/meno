/**
 * Two drawings' atoms told by all that is about them, and a core the two share grown by it (./morph `commonAtoms`): how far around two
 * atoms, bond by bond, the one drawing is as the other, says of nearly every atom of a large molecule which it is, however many like it
 * there are - a peptide's every C=O. Atoms so alike are laid on each other first, so the first core grown is the whole of what the two
 * share, or nearly, where a search that tries one way after another is still at the first few atoms. Pure.
 */

/** A drawing's bonds between its atoms other than hydrogens: the order of one, if there is one, and who is beside whom. */
export type Joined = { bond: (p: number, q: number) => number | undefined; near: readonly (readonly number[])[] };

/** How far each atom of `A` is alike each of `B` (`far`, in bonds and one more; 0: not alike at all), and the pairs that are, the farthest alike first. */
export type AlikeFar = { far: (i: number, j: number) => number; pairs: [number, number][] };

/**
 * How far around each two atoms the drawings are one: `kindA` and `kindB` say what each atom is itself (null: none that is matched). Two
 * are alike by n bonds more where they are by n, and what is beside each is so, bonded alike. It ends where no two are alike any more, or
 * one more bond tells no more of them apart.
 */
export function alikeFar(A: Joined, B: Joined, kindA: readonly (string | null)[], kindB: readonly (string | null)[]): AlikeFar {
  const names = new Map<string, number>();
  const named = (s: string) => names.get(s) ?? (names.set(s, names.size), names.size - 1);
  let [a, b] = [kindA, kindB].map((kinds) => kinds.map((k) => (k === null ? -1 : named(k))));
  const further = (g: Joined, at: readonly number[]) =>
    at.map((own, i) =>
      own < 0
        ? -1
        : named(
            `${own}:${g.near[i]
              .map((k) => `${g.bond(i, k)} ${at[k]}`)
              .sort()
              .join(",")}`,
          ),
    );
  const n = kindB.length;
  const far = new Uint16Array(kindA.length * n);
  let live = a.flatMap((x, i) => (x < 0 ? [] : b.flatMap((y, j) => (x === y ? [i * n + j] : []))));
  const apart: number[][] = [];
  for (let kinds = 0; live.length; ) {
    for (const p of live) far[p]++;
    names.clear();
    [a, b] = [further(A, a), further(B, b)];
    if (names.size === kinds) break;
    kinds = names.size;
    const [still, gone]: [number[], number[]] = [[], []];
    for (const p of live) (a[Math.floor(p / n)] === b[p % n] ? still : gone).push(p);
    apart.push(gone);
    live = still;
  }
  apart.push(live);
  return { far: (i, j) => far[i * n + j], pairs: apart.reverse().flatMap((ps) => ps.map((p): [number, number] => [Math.floor(p / n), p % n])) };
}

/**
 * A core grown from the pair `seed`, an atom at a time along the bonds: of the pairs beside it that may join, always the one alike the
 * farthest, and of those the one `nearer` says (the least first), so that a ring lies as the rest does. A pair joins where every bond
 * between it and the core is one in both, bonded alike. Which atom of `B` each of `A`'s is, -1 for none.
 */
export function coreGrown(A: Joined, B: Joined, { far }: AlikeFar, seed: readonly [number, number], nearer: (i: number, j: number) => number = () => 0): number[] {
  const of = new Array<number>(A.near.length).fill(-1);
  const back = new Array<number>(B.near.length).fill(-1);
  const joins = (i: number, j: number) => {
    let bonds = 0;
    for (const k of A.near[i])
      if (of[k] >= 0) {
        if (B.bond(j, of[k]) !== A.bond(i, k)) return false;
        bonds++;
      }
    for (const l of B.near[j]) if (back[l] >= 0) bonds--;
    return bonds === 0;
  };
  let beside: { i: number; j: number; off: number }[] = [{ i: seed[0], j: seed[1], off: 0 }];
  while (beside.length) {
    const next = beside.reduce((x, y) => ((far(y.i, y.j) - far(x.i, x.j) || x.off - y.off) > 0 ? y : x));
    const { i, j } = next;
    if (!joins(i, j)) {
      // (nor ever will: what the core has, it keeps)
      beside = beside.filter((x) => x !== next);
      continue;
    }
    of[i] = j;
    back[j] = i;
    beside = beside.filter((x) => x.i !== i && x.j !== j);
    for (const k of A.near[i]) if (of[k] < 0) for (const l of B.near[j]) if (back[l] < 0 && far(k, l) && A.bond(i, k) === B.bond(j, l)) beside.push({ i: k, j: l, off: nearer(k, l) });
  }
  return of;
}
