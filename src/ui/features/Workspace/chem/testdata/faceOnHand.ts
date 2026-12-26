// Ligands bound to a metal face-on, drawn by hand each way they are drawn, for tests.
import { createWorkspaceDocument } from "../../document";
import { connectStoreToDocument, createEditorStore } from "../../store";
import type { Bond, Model } from "../../store/types";

type Atom = Model["atoms"][number];
/** A line from the metal to each atom, one bond to their middle, or an arrow to each. */
export type How = "lines" | "middle" | "arrows";
export const CP: Bond["order"][] = [2, 1, 2, 1, 1];
export const ONES: Bond["order"][] = [1, 1, 1, 1, 1];

/** A drawing by hand, atom by atom: ids from 1, bonds from 1001. */
export class FaceOnHand {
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
  /** A ring of these bonds over (or under) a metal, `y` from it. */
  ring(metal: number, orders: readonly Bond["order"][], y: number): number[] {
    const [m, n] = [this.atoms[metal - 1], orders.length];
    const ids = orders.map((_, i) => this.at("C", m.x + 1.6 * Math.cos((2 * Math.PI * i) / n + 0.2), m.y + y + 0.5 * Math.sin((2 * Math.PI * i) / n + 0.2)));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % n], o));
    return ids;
  }
  chain(metal: number, orders: readonly Bond["order"][], y: number): number[] {
    const m = this.atoms[metal - 1];
    const ids = [0, ...orders].map((_, i) => this.at("C", m.x + (i - orders.length / 2) * 1.4, m.y + y + (i % 2) * 0.6));
    orders.forEach((o, i) => this.bond(ids[i], ids[i + 1], o));
    return ids;
  }
  bound(metal: number, ids: readonly number[], how: How): this {
    if (how !== "middle") {
      for (const i of ids) this.bond(metal, i, 1, how === "arrows" ? { dative: true } : {});
      return this;
    }
    const on = ids.map((i) => this.atoms[i - 1]);
    const star = this.at("*", on.reduce((s, a) => s + a.x, 0) / on.length, on.reduce((s, a) => s + a.y, 0) / on.length);
    return this.bond(metal, star, 1, { coordination: true, endpoints: [...ids], attach: "all" });
  }
  /** With labels written at these atoms, as they are typed on the page. */
  labelled(labels: Readonly<Record<number, string>>): Model {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("add structure", (d) => ({ ...d, model: this.model, nextId: 5000 }));
    for (const [id, label] of Object.entries(labels)) store.getState().writeLabel([Number(id)], label);
    return doc.getState().model;
  }
  get model(): Model {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}

/** Two cyclopentadienyls on a metal: the ring's bonds, the ring atoms with a methyl (of either ring), those of the second ring that are bound, and what the metal and an atom of the first ring carry. */
export function metallocene(el: string, how: How, { orders = CP, methyls = [[], []], on, metal = {}, ring = {} }: { orders?: Bond["order"][]; methyls?: [number[], number[]]; on?: number[]; metal?: Partial<Atom>; ring?: Partial<Atom> } = {}): Model {
  const h = new FaceOnHand();
  const m = h.at(el, 0, 0, metal);
  const rings = [h.ring(m, orders, 2), h.ring(m, orders, -2)];
  Object.assign(h.atoms[rings[0][4] - 1], ring);
  h.bound(m, rings[0], how).bound(m, on ? on.map((k) => rings[1][k]) : rings[1], how);
  methyls.forEach((at, r) =>
    at.forEach((k) => {
      const c = h.atoms[rings[r][k] - 1];
      const y = r ? -2 : 2;
      h.bond(c.id, h.at("C", c.x * 1.8, y + (c.y - y) * 3));
    }),
  );
  return h.model;
}

/** An atom typed with this label, and one bonded to it for each of these. */
export function typed(el: string, labels: readonly string[]): Model {
  const h = new FaceOnHand();
  h.at(labels.length ? el : "C", 0, 0);
  labels.forEach((_, i) => h.bond(1, h.at("C", 1.5 * Math.cos((2 * Math.PI * i) / labels.length + 0.3), 1.5 * Math.sin((2 * Math.PI * i) / labels.length + 0.3))));
  return h.labelled(labels.length ? Object.fromEntries(labels.map((l, i) => [i + 2, l])) : { 1: el });
}
