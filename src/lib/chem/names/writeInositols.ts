/**
 * The name of an inositol (P-104; cyclitols of 1973, I-1, I-4, I-7, I-10): a ring of six carbon atoms, each with its OH, or with O-, N- or another group in
 * place of it. The prefix is that whose set of places stands on the side of place 1 (I-1.1). Of the numberings that leave it so, the one with the
 * lowest places for what is no plain OH, then for the group first by the alphabet (I-4 iv, v); D or L by the side of the centre at 1 (I-10), and neither where
 * the compound is its own mirror image. Phosphates of myo-inositol alone are numbered as 1D, as biochemists do ("Numbering of atoms in myo-inositol", 3.1), the acids and their ions alike.
 * Rings closed over two places (acetals, cyclic phosphates, anhydro) and ketones have no name here.
 */
import type { IdentityInput } from "../identity";
import { threeFirst } from "../perception/classLocants";
import { smallestRings } from "../perception/rings";
import { AS_ESTERS, INOSITOL, INOSITOLS, PLAIN_INOSITOL } from "./table/cyclitols";
import { WITHOUT_O } from "./table/sugars";
import { nearOf } from "./writeMultiplied";
import { partWith } from "./writeNucleosides";
import type { Groups } from "./writeSugars";

type Part = ReturnType<Groups["part"]>;
type Near = readonly { to: number; order: number }[][];
/** A group by its places; `on`, what it stands on where that is said; `after`, an ester said after the name. */
type Item = { places: number[]; on: "" | "O" | "C"; part: Part; after: boolean; phosphate?: boolean };
type Way = { kind: string; hand: "D" | "L"; items: Item[]; key: (string | number)[] };

const KINDS = Object.entries(INOSITOLS);

/** The name an inositol can go out with, or null where the structure is none that is named so here. */
export function inositolDrafted(m: IdentityInput, groups: (m: IdentityInput) => Groups): { names: string[] } | null {
  const near = nearOf(m);
  const rings = inositolRings(m, near);
  if (rings.length !== 1) return null;
  // (the groups are named without the phosphates, which are said after the name)
  const ester = (o: number, p: number) => m.atoms[p].el === "P" && near[o].some((n) => rings[0].includes(n.to)) && !!esterOf(m, near, p, o);
  const say = groups(partWith(m, rings[0][0], (b) => ester(b.a, b.b) || ester(b.b, b.a)));
  const ways = rings[0].flatMap((_, from, ring) => [1, 5].flatMap((step) => wayOf(m, near, ring.map((_, i) => ring[(from + i * step) % 6]), say) ?? []));
  const best = (hand: "D" | "L") => ways.filter((w) => w.hand === hand).sort((p, q) => before(p.key, q.key))[0] as Way | undefined;
  const [d, l] = [best("D"), best("L")];
  const one = d && l && before(d.key, l.key) > 0 && !(d.kind === PLAIN_INOSITOL && d.items.every((i) => i.phosphate)) ? l : d ?? l;
  if (!one) return null;
  const meso = !!d && !!l && before(d.key, l.key) === 0;
  return { names: [named(one, meso, say)] };
}

/** The rings of six carbon atoms, all bonds single, each atom with an atom of another element on it. */
function inositolRings(m: IdentityInput, near: Near): number[][] {
  const fits = (i: number) => m.atoms[i].el === "C" && !m.atoms[i].charge && near[i].every((n) => n.order === 1) && near[i].some((n) => m.atoms[n.to].el !== "C");
  return smallestRings(m.atoms.length, m.bonds.map((b) => [b.a, b.b] as const)).filter((ring) => ring.length === 6 && ring.every(fits));
}

const before = (p: readonly (string | number)[], q: readonly (string | number)[]) => {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (p[i] !== q[i]) return p[i] < q[i] ? -1 : 1;
  return p.length - q.length;
};

/** The ring numbered so, where its sides are those of an inositol by this numbering; null where they are not, or are not stated, or a group has no place in such a name. */
function wayOf(m: IdentityInput, near: Near, at: number[], say: Groups): Way | null {
  const items: Item[] = [];
  const add = (place: number, on: Item["on"], part: Part, after = false, phosphate = after) => {
    const same = items.find((i) => i.on === on && i.after === after && i.part.text === part.text);
    if (same) same.places.push(place);
    else items.push({ places: [place], on, part, after, phosphate });
  };
  const signs: number[] = [];
  for (let i = 0; i < 6; i++) {
    const off = near[at[i]].map((n) => n.to).filter((x) => !at.includes(x));
    const [x, ...more] = off.filter((o) => m.atoms[o].el !== "C");
    const t = m.atoms[at[i]].tetra;
    const v = !more.length && t ? threeFirst(t, [at[(i + 1) % 6], at[(i + 5) % 6], x]) : null;
    if (v === null || m.atoms[x].charge) return null;
    signs.push(v);
    for (const c of off) if (c !== x) add(i + 1, "C", say.part(c, at[i]));
    if (m.atoms[x].el !== "O") {
      add(i + 1, "", { text: WITHOUT_O, plain: true, grouped: false });
      add(i + 1, "", say.part(x, at[i]));
      continue;
    }
    const r = near[x].find((n) => n.to !== at[i])?.to;
    if (r === undefined) continue;
    const ester = esterOf(m, near, r, x);
    if (ester) add(i + 1, "O", { text: ester, plain: true, grouped: true }, true);
    else add(i + 1, "O", say.part(r, x), false, phosphateAt(m, near, r, x));
  }
  const side = signs.flatMap((v, i) => (v === signs[0] ? [i + 1] : [])).join("");
  const kind = KINDS.find(([, set]) => set === side)?.[0];
  // (I-7.1: one, two or three OH can be replaced)
  const replaced = items.find((i) => i.part.text === WITHOUT_O);
  if (!kind || (replaced && replaced.places.length > 3)) return null;
  const letters = (i: Item) => say.letters(i.part);
  items.sort((p, q) => before([letters(p), p.places[0]], [letters(q), q.places[0]]));
  const cited = items.filter((i) => i !== replaced);
  const places = [...new Set(cited.flatMap((i) => i.places))].sort();
  return { kind, hand: signs[0] > 0 ? "D" : "L", items, key: [...places, ...cited.flatMap((i) => [...i.places, i.on + i.part.text])] };
}

/** The word of an ester of phosphoric or diphosphoric acid with its other OH free, at phosphorus `p` from the oxygen `from`. */
function esterOf(m: IdentityInput, near: Near, p: number, from: number): string | null {
  const acid = (a: number, not: number): string => {
    const on = near[a].filter((n) => n.to !== not).map(({ to, order }) => {
      const next = near[to].find((n) => n.to !== a)?.to;
      if (m.atoms[to].el !== "O" || m.atoms[to].charge) return "?";
      return next === undefined ? (order === 2 ? "=" : "~") : m.atoms[next].el === "P" && not === from ? `(${acid(next, to)})` : "?";
    });
    return on.sort().join("");
  };
  if (m.atoms[p].el !== "P") return null;
  const found = acid(p, from);
  return found === "=~~" ? AS_ESTERS[0] : found === "(=~~)=~" ? AS_ESTERS[1] : null;
}

/** Whether nothing but phosphorus and oxygen hangs at `p` from the oxygen `from`: a phosphate or a chain of them, with or without its hydrogens. */
function phosphateAt(m: IdentityInput, near: Near, p: number, from: number): boolean {
  const seen = new Set([from, p]);
  for (const x of seen) if (x !== from) near[x].forEach((n) => seen.add(n.to));
  return m.atoms[p].el === "P" && [...seen].every((x) => /^[OP]$/.test(m.atoms[x].el));
}

function named({ kind, hand, items }: Way, meso: boolean, say: Groups): string {
  const front = items.filter((i) => !i.after).map(({ places, on, part }) => {
    const many = say.times(places.length, part.grouped);
    return `${places.join(",")}-${many}${on ? `${many ? "-" : ""}${on}-` : ""}${part.plain ? part.text : say.bracketed(part.text)}-`;
  });
  // (six alike need no places: "myo-inositol hexakisphosphate")
  const after = items.filter((i) => i.after).map(({ places, part }) => ` ${places.length < 6 ? `${places.join(",")}-` : ""}${say.times(places.length, true)}${part.text}`);
  return `${meso ? "" : `1${hand}-`}${front.join("")}${kind}-${INOSITOL}${after.join("")}`;
}
