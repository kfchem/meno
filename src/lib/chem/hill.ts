/** A structure's formula, as Hill writes one: C, then H, then the rest by their symbols; none of them, every element by its symbol. */
export function formulaOf(atoms: readonly { el: string }[]): string {
  const n = new Map<string, number>();
  for (const a of atoms) n.set(a.el, (n.get(a.el) ?? 0) + 1);
  const els = [...n.keys()].sort();
  const order = n.has("C") ? ["C", ...(n.has("H") ? ["H"] : []), ...els.filter((e) => e !== "C" && e !== "H")] : els;
  return order.map((e) => `${e}${n.get(e)! > 1 ? n.get(e) : ""}`).join("");
}
