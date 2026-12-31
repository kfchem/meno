/** What the field is asked with: every hydrogen an atom, a bond by its atoms' indices and its order as drawn, the charges as drawn. */
export type MmffAtom = { el: string; charge?: number; radical?: string };
export type MmffBond = { a: number; b: number; order: number; dative?: boolean; endpoints?: readonly number[] };
export type MmffMolecule = { atoms: readonly MmffAtom[]; bonds: readonly MmffBond[] };

/** A bond as one of its atoms sees it. */
export type Link = { to: number; order: number };
/** A molecule in one form for each group that can be drawn in several, with each atom's bonds beside it. */
export type Drawn = { el: readonly string[]; charge: number[]; links: Link[][] };

const other = (d: Drawn, i: number, j: number): Link => d.links[i].find((l) => l.to === j)!;
function setOrder(d: Drawn, i: number, j: number, order: number): void {
  other(d, i, j).order = order;
  other(d, j, i).order = order;
}
export const bondOrders = (d: Drawn, i: number): number => d.links[i].reduce((s, l) => s + l.order, 0);

/**
 * One form for each of these, whichever was drawn, as the types' own valences have it (table 5: a nitro nitrogen four, an azide's middle one four):
 * - a nitrogen of five bonds (N(=O)=O, N=N#N) gives one to its end atom: N+ and O- or N-;
 * - a nitrogen's minus beside a sulfur's or phosphorus's plus (S+ N-) is a double bond (S=N);
 * - a triple bond at the end of an azide or a diazo group (N- N+#N, C- N+#N) is written N=N+=N-, C=N+=N-.
 */
export function oneForm(m: MmffMolecule): Drawn {
  const d: Drawn = { el: m.atoms.map((a) => a.el), charge: m.atoms.map((a) => a.charge ?? 0), links: m.atoms.map(() => []) };
  for (const b of m.bonds) {
    d.links[b.a].push({ to: b.b, order: b.order });
    d.links[b.b].push({ to: b.a, order: b.order });
  }
  const end = (i: number) => d.links[i].length === 1;
  d.el.forEach((el, n) => {
    if (el !== "N") return;
    const plus = d.charge[n] < 0 && d.links[n].length === 2 && d.links[n].find((l) => l.order === 1 && (d.el[l.to] === "S" || d.el[l.to] === "P") && d.charge[l.to] > 0);
    if (plus) {
      setOrder(d, n, plus.to, 2);
      d.charge[n]++;
      d.charge[plus.to]--;
    }
    for (const l of d.links[n]) {
      if (bondOrders(d, n) < 5) break;
      if (l.order === 1 || !end(l.to)) continue;
      setOrder(d, n, l.to, l.order - 1);
      d.charge[n]++;
      d.charge[l.to]--;
    }
    const last = d.links[n].length === 2 && d.links[n].find((l) => l.order === 3 && end(l.to) && d.el[l.to] === "N");
    const first = last && d.links[n].find((l) => l !== last && l.order === 1 && d.charge[l.to] < 0);
    if (!last || !first) return;
    setOrder(d, n, last.to, 2);
    setOrder(d, n, first.to, 2);
    d.charge[last.to]--;
    d.charge[first.to]++;
  });
  return d;
}
