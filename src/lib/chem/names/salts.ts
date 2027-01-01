/**
 * The names of salts (P-65.6.2, P-77.1): the cations, each a word, then the anion, and how many there are of each, their charges cancelling;
 * or a base by its unaltered name and the acid of a halogen beside it. Each ion is read as a name of its own and the parts are set side by side.
 */
import type { IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import type { Row } from "./table";
import * as say from "./refusals";
import { textOf, Words } from "./words";

export type Role = "compound" | "cation" | "anion";
type Stop = { said: string; at: number; to: number };
type Part = { n: number; counted: boolean; ways: IdentityInput[]; kind: string };
export type Salt = { ways: IdentityInput[] } | { stopped: Stop };

export const chargeOf = (m: IdentityInput) => m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0);

export function structureOf(row: Row): IdentityInput {
  const s = readSmiles(row.structure!);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: s.orders[i] })) };
}

/** Structures side by side as one. */
export function beside(all: readonly IdentityInput[]): IdentityInput {
  const out = { atoms: [] as IdentityInput["atoms"][number][], bonds: [] as IdentityInput["bonds"][number][], groups: [] as NonNullable<IdentityInput["groups"]>[number][] };
  for (const m of all) {
    const k = out.atoms.length;
    out.atoms.push(...m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((n) => (n < 0 ? n : n + k)) } } : a)));
    out.bonds.push(...m.bonds.map((b) => ({ ...b, a: b.a + k, b: b.b + k, ...(b.stereo ? { stereo: { ...b.stereo, refs: [b.stereo.refs[0] + k, b.stereo.refs[1] + k] as [number, number] } } : {}) })));
    out.groups.push(...(m.groups ?? []).map((g) => ({ ...g, atoms: g.atoms.map((a) => a + k) })));
  }
  const { groups, ...rest } = out;
  return groups.length ? { ...rest, groups } : rest;
}

const MOST_WAYS = 64;
const across = (parts: readonly Part[]): IdentityInput[] =>
  parts.reduce<IdentityInput[][]>((all, p) => all.flatMap((a) => p.ways.map((w) => [...a, ...Array.from({ length: p.n }, () => w)])).slice(0, MOST_WAYS), [[]]).map(beside);

/** The salt a name is of, or null where it is no salt's name. `read`: a name on its own, with the structures it can be of. */
export function saltRead(name: string, read: (text: string, role: Role, whole?: true) => { ways: IdentityInput[] } | { stopped: Stop }): Salt | null {
  const text = textOf(name).as;
  const last = text.lastIndexOf(" ") + 1;
  if (!last) return null;
  /** A word that is a row's, with its number before it. */
  const rowAt = (from: number, to: number, kind: "salt" | "hydrohalide"): Part | null => {
    const words = new Words(textOf(name.slice(from, to)));
    for (const t of [{ n: 1, end: 0 }, ...words.times(0)]) {
      const held = t.n > 1 && name[from + t.end] === "(" && name[to - 1] === ")" ? 1 : 0;
      const f = words.at(t.end + held, kind).find((x) => x.end === to - from - held && !(x.row.apart && t.n > 1 && !held));
      if (f) return { n: t.n, counted: t.end > 0, ways: [structureOf(f.row)], kind: f.row.ion ?? kind };
    }
    return null;
  };
  const acid = rowAt(last, name.length, "hydrohalide");
  if (acid) {
    const base = read(name.slice(0, last - 1), "compound");
    if ("stopped" in base) return base;
    return { ways: across([{ n: 1, counted: false, ways: base.ways, kind: "base" }, acid]) };
  }
  /** An ion by its name, or its number and its name: in brackets where it has groups of its own. */
  const ionAt = (from: number, to: number, role: "cation" | "anion"): Part | { stopped: Stop } => {
    const row = rowAt(from, to, "salt");
    if (row) return row.kind === role ? row : { stopped: { said: say.notAnIon(name.slice(from, to), role), at: from, to } };
    const one = read(name.slice(from, to), role);
    if (!("stopped" in one)) return { n: 1, counted: false, ways: one.ways, kind: role };
    for (const t of new Words(textOf(name.slice(from, to))).times(0)) {
      const held = name[from + t.end] === "(" && name[to - 1] === ")" ? 1 : 0;
      const many = read(name.slice(from + t.end + held, to - held), role, ...(held ? [] : [true as const]));
      if (!("stopped" in many)) return { n: t.n, counted: true, ways: many.ways, kind: role };
    }
    return { stopped: { ...one.stopped, at: one.stopped.at + from, to: one.stopped.to + from } };
  };
  const cations: Part[] = [];
  let at = 0;
  for (let end = text.indexOf(" "); end >= 0; end = text.indexOf(" ", at)) {
    const c = ionAt(at, end, "cation");
    if ("stopped" in c) break;
    cations.push(c);
    at = end + 1;
  }
  if (!cations.length) return null;
  const anion = ionAt(at, name.length, "anion");
  if ("stopped" in anion) return anion;
  const parts = [...cations, anion];
  // (where no number is given and there is one kind of each, the charges alone say how many: "calcium acetate")
  if (cations.length === 1 && !parts.some((p) => p.counted)) {
    const [plus, minus] = parts.map((p) => Math.abs(chargeOf(p.ways[0])));
    for (let k = 1; k <= plus; k++)
      if (minus && (k * minus) % plus === 0) {
        [cations[0].n, anion.n] = [(k * minus) / plus, k];
        break;
      }
  }
  const ways = across(parts).filter((m) => chargeOf(m) === 0);
  const ions = parts.every((p) => p.ways.every((w) => (p === anion ? chargeOf(w) < 0 : chargeOf(w) > 0)));
  return ways.length && ions ? { ways } : { stopped: { said: say.unbalanced, at: 0, to: name.length } };
}
