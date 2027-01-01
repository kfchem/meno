type Atom = { el: string; charge?: number; hs?: number };

/**
 * The bonding number of a ring's atom that is not its usual one, by what is on it outside the ring (P-14.1.3): 4 or 6 of sulfur with one O or two
 * and nothing else (P-64.4.2), 5 of phosphorus with one O or S and one group or hydrogen more (P-65.6.3.5.4). 0 for any other atom.
 */
export function oxoBonding(atoms: readonly Atom[], a: number, near: readonly { to: number; order: number }[]): number {
  const { el, charge, hs = 0 } = atoms[a];
  const twice = near.filter((n) => n.order === 2).map((n) => atoms[n.to].el);
  if (charge || !twice.length || near.some((n) => n.order > 2)) return 0;
  if (el === "S") return !hs && near.length === twice.length + 2 && twice.every((e) => e === "O") ? 2 + 2 * twice.length : 0;
  return el === "P" && twice.length === 1 && /^(O|S)$/.test(twice[0]) && near.length + hs === 4 ? 5 : 0;
}
