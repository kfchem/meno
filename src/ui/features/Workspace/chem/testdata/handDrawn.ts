/** A complex drawn by hand, atom by atom, for tests: ids from 1, bonds from 1001. */
import type { Model } from "../../store/types";
import { undrawnHydrogens } from "../drawing";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];

export class Hand {
  atoms: Atom[] = [];
  bonds: Bond[] = [];
  at(el: string, x: number, y: number, more: Partial<Atom> = {}): number {
    this.atoms.push({ id: this.atoms.length + 1, x, y, r: 0.9, el, ...more });
    return this.atoms.length;
  }
  bond(a: number, b: number, order: Bond["order"] = 1, more: Partial<Bond> = {}): this {
    this.bonds.push({ id: 1001 + this.bonds.length, a, b, order, ...more });
    return this;
  }
  /** A ring of these bonds, `y` over `metal`; its atoms carbon, or as `els` says. */
  ring(metal: number, orders: readonly Bond["order"][], y: number, els: Record<number, string> = {}): number[] {
    const m = this.atoms[metal - 1];
    const n = orders.length;
    const ids = orders.map((_, i) => this.at(els[i] ?? "C", m.x + 1.6 * Math.cos((2 * Math.PI * i) / n + 0.2), m.y + y + 0.5 * Math.sin((2 * Math.PI * i) / n + 0.2)));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % n], o));
    return ids;
  }
  /** Bound to `metal`: a line to each of `ids`, or, `middle`, one bond to their middle. */
  on(metal: number, ids: readonly number[], middle: boolean, more: Partial<Bond> = {}): this {
    if (!middle) for (const i of ids) this.bond(metal, i, 1, more);
    else {
      const on = ids.map((i) => this.atoms[i - 1]);
      const star = this.at("*", on.reduce((s, a) => s + a.x, 0) / on.length, on.reduce((s, a) => s + a.y, 0) / on.length);
      this.bond(metal, star, 1, { coordination: true, endpoints: [...ids], attach: "all" });
    }
    return this;
  }
  get model(): Model {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}

/** A drawing's formula, its atoms and their hydrogens as the page counts them: C and H first, the rest by letter, then the charge. */
export function formulaByHand(m: Model): string {
  const n = new Map<string, number>([["C", 0], ["H", 0]]);
  const hs = undrawnHydrogens(m);
  for (const a of m.atoms) {
    if (a.el !== "*") n.set(a.el, (n.get(a.el) ?? 0) + 1);
    n.set("H", n.get("H")! + (hs.get(a.id) ?? 0));
  }
  const q = m.atoms.reduce((s, a) => s + (a.charge ?? 0), 0);
  const els = ["C", "H", ...[...n.keys()].filter((el) => el !== "C" && el !== "H").sort()];
  return els.map((el) => (n.get(el) ? `${el}${n.get(el)! > 1 ? n.get(el) : ""}` : "")).join("") + (q ? `${q > 0 ? "+" : "-"}${Math.abs(q) > 1 ? Math.abs(q) : ""}` : "");
}
