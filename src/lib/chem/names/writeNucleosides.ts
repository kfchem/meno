/**
 * The name of a nucleoside or nucleotide on its kept name (P-105, P-106): the base is laid on the rows of ./table/nucleosides, what stands on the
 * sugar comes from ./writeSugars with primes on its places, and all the prefixes stand in one row by the alphabet. A phosphate alone makes the
 * "5'-adenylic acid" of P-106.1; any other is said after the nucleoside (P-106.2).
 */
import type { IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import * as say from "./refusals";
import { BASES, CYCLIC, HYDROGENS, NUCLEOSIDES, NUCLEOTIDE_ACID, NUCLEOTIDE_SALT, NUCLEOTIDES, PHOSPHATES, RING_WORDS, SUGAR_IN_ESTER, THIO } from "./table/nucleosides";
import { WITHOUT_O } from "./table/sugars";
import { furanoseAt, sugarDrafted, type Groups } from "./writeSugars";

type Near = { to: number; order: number }[][];
type Prefix = { places: string[]; on: string; part: ReturnType<Groups["part"]>; pairs: boolean };
type Phosphate = { places: number[]; n: number; ring: boolean; on: string };

const HALOGEN = /^(F|Cl|Br|I)$/;
const SULFUR = new RegExp(`^(\\d)-${THIO}`);
/** The bases that a kept nucleoside has, the largest first: thymine before the uracil that is in it. */
const LAID = Object.entries(NUCLEOSIDES).flatMap(([word, n]) =>
  BASES.flatMap((row) => {
    const name = row.word.replace(/\((\w)\)/g, "$1");
    if (!row.locants || name.replace(SULFUR, "") !== n.base) return [];
    return [{ word, deoxy: n.deoxy ?? [], thio: SULFUR.exec(name)?.[1], locants: row.locants, from: row.locants.indexOf(n.at), s: readSmiles(row.structure!) }];
  }),
).sort((p, q) => q.s.atoms.length - p.s.atoms.length);
type Base = (typeof LAID)[number];

const wordOf = (words: Readonly<Record<string, number>>, n: number) => Object.keys(words).find((w) => words[w] === n)!;
const numbered = (place: string): number => (place.startsWith("N") ? 0 : parseInt(place, 10) + (place.endsWith("'") ? 0.5 : 0));

export function nearOf(m: IdentityInput): Near {
  const near: Near = m.atoms.map(() => []);
  for (const b of m.bonds) {
    near[b.a].push({ to: b.b, order: b.order });
    near[b.b].push({ to: b.a, order: b.order });
  }
  return near;
}

/** The base's atoms in the structure, `x` the one the sugar is on. A ring's double bonds are not compared (the name is read back), those out of it are. */
function laidOn(base: Base, m: IdentityInput, near: Near, x: number, sugar: number): number[] | null {
  const beside = nearOf({ atoms: base.s.atoms.map((a) => ({ el: a.el })), bonds: base.s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) });
  const order = [base.from];
  for (const i of order) for (const n of beside[i]) if (!order.includes(n.to)) order.push(n.to);
  const on = base.s.atoms.map(() => -1);
  const fits = (i: number, a: number) => m.atoms[a].el === base.s.atoms[i].el && !on.includes(a) && a !== sugar
    && beside[i].every((n) => on[n.to] < 0 || near[a].some((y) => y.to === on[n.to] && ((beside[i].length > 1 && beside[n.to].length > 1) || y.order === n.order)));
  const next = (k: number): boolean => {
    if (k === order.length) return true;
    const i = order[k];
    const held = beside[i].find((n) => on[n.to] >= 0);
    for (const a of held ? near[on[held.to]].map((n) => n.to) : [x]) {
      if (!fits(i, a)) continue;
      on[i] = a;
      if (next(k + 1)) return true;
      on[i] = -1;
    }
    return false;
  };
  return next(0) ? on : null;
}

/** The structure with only what hangs together with `a`, the bonds of `cut` taken out; the other atoms keep their numbers and are nothing. */
export function partWith(m: IdentityInput, a: number, cut: (b: IdentityInput["bonds"][number]) => boolean): IdentityInput {
  const bonds = m.bonds.filter((b) => !cut(b));
  const near = nearOf({ ...m, bonds });
  const held = new Set([a]);
  for (const x of held) for (const n of near[x]) held.add(n.to);
  return { ...m, atoms: m.atoms.map((a, i) => (held.has(i) ? a : { el: "C", hs: 4 })), bonds: bonds.filter((b) => held.has(b.a)) };
}

/** The name before it is read back; why there is none; null where no base is on a ring that is such a sugar. */
export function nucleosideDrafted(m: IdentityInput, groupsIn: (m: IdentityInput) => Groups): { names: string[] } | { none: string } | null {
  const near = nearOf(m);
  const acid = m.atoms.map((a, i) => a.el === "P" && near[i].length === 4 && near[i].every((n) => m.atoms[n.to].el === "O") && near[i].filter((n) => n.order === 2).length === 1);
  const ester = (p: number, o: number) => acid[p] && near[o].some((n) => m.atoms[n.to].el === "C");
  const bare = (b: IdentityInput["bonds"][number]) => ester(b.a, b.b) || ester(b.b, b.a);
  // (a carbon of the sugar with two halogens is first read as one without OH, "2'-deoxy-2',2'-difluoro-")
  const halogens = (i: number) => near[i].filter((n) => HALOGEN.test(m.atoms[n.to].el)).map((n) => n.to);
  const twice = new Map(m.atoms.flatMap((a, i): [number, number[]][] => (a.el === "C" && near[i].length === 4 && halogens(i).length === 2 ? [[i, halogens(i)]] : [])));
  const pair = (b: IdentityInput["bonds"][number]) => !!twice.get(b.a)?.includes(b.b) || !!twice.get(b.b)?.includes(b.a);
  let refused: { none: string } | null = null;
  for (const base of LAID) for (const b of m.bonds) for (const [c, x] of [[b.a, b.b], [b.b, b.a]]) {
    if (b.order !== 1 || m.atoms[c].el !== "C" || !near[c].some((n) => m.atoms[n.to].el === "O")) continue;
    const on = laidOn(base, m, near, x, c);
    if (!on) continue;
    // (the groups are named where neither phosphorus nor a base's sulfur is, whose own classes have no names)
    const groups = () => groupsIn(partWith({ ...m, atoms: m.atoms.map((a, i) => (base.thio && on.includes(i) && a.el === "S" ? { ...a, el: "O" } : a)) }, c, bare));
    const alone = partWith({ ...m, atoms: m.atoms.map((a, i) => (i === x ? { el: "O", hs: 1 } : twice.has(i) ? { ...a, hs: 2 } : a)) }, c, (y) => bare(y) || pair(y) || (y !== b && (y.a === x || y.b === x)));
    const sugar = furanoseAt(alone, c, groups);
    if (!sugar) continue;
    if ("none" in sugar) { refused = sugar; continue; }
    if (base.deoxy.some((i) => near[sugar.at[i]].some((n) => !sugar.at.includes(n.to)))) continue;
    if (!sugar.ribo) return { none: say.nucleosideHands };
    const phosphates = phosphatesOf(m, near, acid, sugar.at, (a) => sugarDrafted(partWith(m, a, bare), () => groupsIn(partWith(m, a, bare))));
    if (!phosphates) return { none: say.nucleotideOther };
    const say1 = groups();
    const all: Prefix[] = sugar.items.map((i) => ({ places: i.places.filter((p) => i.word !== WITHOUT_O || !base.deoxy.includes(p)).map((p) => `${p}'`), on: i.on, part: i.part, pairs: !!i.pairs })).filter((i) => i.places.length);
    const add = (place: string, part: Prefix["part"]) => {
      const same = all.find((i) => !i.on && !i.pairs && i.part.text === part.text);
      if (same) same.places.push(place);
      else all.push({ places: [place], on: "", part, pairs: false });
    };
    sugar.at.forEach((a, i) => { for (const f of twice.get(a) ?? []) add(`${i}'`, say1.part(f, a)); });
    if (base.thio) add(base.thio, { text: THIO, plain: true, grouped: false });
    for (let i = 0; i < on.length; i++) for (const n of near[on[i]]) {
      if (n.to === c || on.includes(n.to)) continue;
      if (!base.locants[i]) return { none: say.nucleosideOnOxygen };
      add(base.locants[i], say1.part(n.to, on[i]));
    }
    return { names: [named(base.word, all, hydrosOn(base, on, near, say1), phosphates, say1)] };
  }
  return refused;
}

/**
 * The hydrogens that the base has more than its name says, "7,8-dihydro" (P-31.2.2): said too where they make room for an oxo group, which takes two
 * from a carbon atom that has one. They stand straight before the name, after all that go by the alphabet (P-31.2.1).
 */
function hydrosOn(base: Base, on: readonly number[], near: Near, groups: Groups): string {
  const inside = base.s.bonds.filter((b) => b.order === 2 && base.locants[b.a1] && base.locants[b.a2]).flatMap((b) => [b.a1, b.a2]);
  const gone = inside.filter((i) => !near[on[i]].some((n) => n.order === 2 && on.some((a, j) => a === n.to && base.locants[j]))).map((i) => base.locants[i]);
  return gone.length ? `${gone.sort((p, q) => numbered(p) - numbered(q)).join(",")}-${groups.times(gone.length, false)}${RING_WORDS.hydro}` : "";
}

/** The phosphates on the sugar; null where one is joined to what has no word here. */
function phosphatesOf(m: IdentityInput, near: Near, acid: readonly boolean[], at: readonly number[], sugarAt: (a: number) => ReturnType<typeof sugarDrafted>): Phosphate[] | null {
  const found: Phosphate[] = [];
  const done = new Set<number>();
  for (const place of [2, 3, 5]) for (const o of near[at[place]]) for (const first of near[o.to]) {
    if (!acid[first.to] || done.has(first.to)) continue;
    const row = new Set([first.to]);
    const ends: number[] = [];
    for (const p of row) for (const { to } of near[p]) for (const y of near[to]) {
      if (acid[y.to]) row.add(y.to);
      else if (to !== o.to) ends.push(y.to);
    }
    for (const p of row) done.add(p);
    const n = row.size;
    const back = ends.length === 1 ? at.indexOf(ends[0]) : -1;
    if (ends.length > 1 || n > 3 || (back > 0 && n > 1)) return null;
    if (!ends.length || back > 0) {
      found.push({ places: back > 0 ? [place, back] : [place], n, ring: back > 0, on: "" });
      continue;
    }
    const made = sugarAt(ends[0]);
    const anomeric = near[ends[0]].filter((y) => m.atoms[y.to].el === "O").length === 2;
    if (!made || "none" in made || !anomeric || !SUGAR_IN_ESTER.free.test(made.names[0])) return null;
    found.push({ places: [place], n, ring: false, on: made.names[0].replace(SUGAR_IN_ESTER.free, SUGAR_IN_ESTER.group) });
  }
  return found;
}

function named(nucleoside: string, all: readonly Prefix[], hydros: string, phosphates: readonly Phosphate[], groups: Groups): string {
  const letters = (p: Prefix) => groups.letters(p.part);
  for (const p of all) if (!p.pairs) p.places.sort((a, b) => numbered(a) - numbered(b));
  const rows = [...all].sort((p, q) => (letters(p) < letters(q) ? -1 : letters(p) > letters(q) ? 1 : numbered(p.places[0]) - numbered(q.places[0]))).map(({ places, on, part, pairs }) => {
    const many = groups.times(pairs ? places.length / 2 : places.length, part.grouped);
    return `${places.join(",")}-${many}${on ? `${many ? "-" : ""}${on}-` : ""}${part.plain ? part.text : groups.bracketed(part.text)}`;
  });
  const front = [...rows, ...(hydros ? [hydros] : [])].join("-");
  const [one] = phosphates;
  const stem = Object.keys(NUCLEOTIDES).find((w) => NUCLEOTIDES[w] === nucleoside);
  if (phosphates.length === 1 && one.n === 1 && !one.ring && !one.on && stem) return `${front && `${front}-`}${one.places[0]}'-${stem}${NUCLEOTIDE_ACID}`;
  // (the acids by the alphabet, as the acetate before the diphosphate in the example of P-106.3.1; the same on several places once)
  const words = new Map<string, number[]>();
  for (const p of phosphates) {
    const acid = `${p.on && `${p.on} `}${wordOf(HYDROGENS, p.n + (p.ring || p.on ? 0 : 1))} ${wordOf(PHOSPHATES, p.n)}`;
    const key = `${p.ring ? `${CYCLIC}-` : ""}%-|${acid}`;
    words.set(key, [...(words.get(key) ?? []), ...p.places]);
  }
  const after = [...words].map(([key, places]) => {
    const [head, acid] = key.split("|");
    const times = head.startsWith(CYCLIC) || places.length === 1 ? "" : groups.times(places.length, true);
    return { acid: acid.split(" ").pop()!, text: ` ${head.replace("%", places.map((p) => `${p}'`).join(","))}${times}${groups.bracketed(acid)}` };
  }).sort((p, q) => (p.acid < q.acid ? -1 : 1));
  return `${front}${nucleoside}${after.map((a) => a.text).join("")}`;
}

const ACID = new RegExp(`^(?:(.*)-)?(\\d'-)(${Object.keys(NUCLEOTIDES).join("|")})${NUCLEOTIDE_ACID}$`);
const SAID = new RegExp(`[([{](.* )?(${Object.keys(HYDROGENS).join("|")}) (${Object.keys(PHOSPHATES).join("|")})([)\\]}])$`);
/** The name of a nucleotide's ion, `charge` of the hydrogens it says taken from it; null where it says no hydrogens or fewer. */
export function withoutHydrogens(name: string, charge: number): string | null {
  const acidic = ACID.exec(name);
  if (acidic && charge === 2) return name.slice(0, -NUCLEOTIDE_ACID.length) + NUCLEOTIDE_SALT;
  if (acidic) return charge === 1 ? `${acidic[1] ? `${acidic[1]}-` : ""}${NUCLEOTIDES[acidic[3]]} ${acidic[2]}(${wordOf(HYDROGENS, 1)} ${wordOf(PHOSPHATES, 1)})` : null;
  const m = SAID.exec(name);
  const left = m ? HYDROGENS[m[2]] - charge : -1;
  if (!m || left < 0) return null;
  const acid = `${m[1] ?? ""}${left ? `${wordOf(HYDROGENS, left)} ` : ""}${m[3]}`;
  return name.slice(0, m.index) + (acid.includes(" ") ? name[m.index] + acid + m[4] : acid);
}
