/** A steroid's parent as a name has it: its skeleton, numbers and hands, with atoms taken out (nor) and put in (homo) before it (P-101.3.1, P-101.3.2). */
import { CLASS_SKELETONS } from "../perception/classSkeletons";
import { AS_STEROIDS, BRIDGE_ENDS, DRAWN_SIDE, NATURAL_PARENTS, RINGS_OF } from "./table/naturalParents";
import { opened, openingAt, type Closed, type Opening } from "./openedSteroids";
import { NAMED_RINGS, NAMED_SKELETONS } from "./table/lactamsAndProstanes";
import { HAND_AS, IN_PLACE, LAST_OF_RING, OLDER_NUMBERS, PUT_IN, SIDES, STEROID_RINGS, TAKEN_OUT } from "./table/stereoparents";

/** Three neighbours of a centre and the sign of the volume they span; a neighbour that is not there is its hydrogen's place. */
export type Hand3 = { atom: number; neighbours: number[]; volume: 1 | -1; /** The side it has in the parent's figure, where no ring says it. */ side?: string };
export type Stereoparent = { els: string[]; locants: string[]; bonds: { a: number; b: number; order: number }[]; hands: Hand3[]; /** Anticlockwise, seen from the beta side. */ rings: number[][]; /** The ends of a bond "cyclo" makes. */ closed?: Closed[]; /** The atoms no side is said of: an opened ring's. */ open?: number[]; /** The ends of its bridge, turned together. */ ends?: readonly number[] };
export type Face = { locant: string; side: string };
/** What stands before the parent's word: the sides of its own atoms, atoms taken out and put in, and carbons that are another element. */
export type Change = { out: string } | { into: string } | { at: string; el: string } | Opening;

const SKELETONS = [...CLASS_SKELETONS, ...NAMED_SKELETONS];
const SIDE = "(?:-?(?:alpha|beta|xi)|[\u03b1\u03b2\u03be])";
export const sideOf = (s: string) => SIDES[s.replace("-", "")] ?? s;
/** "17beta", "17-beta" and "17\u03b2" are one place. */
export const withSides = (l: string) => l.replace(/^(\d+[a-z]?)-?(alpha|beta|xi)$/, (_, n: string, s: string) => n + SIDES[s]);

const FACES = new RegExp(`\\(?((?:\\d+a?${SIDE}|\\d+[ab])(?:,(?:\\d+a?${SIDE}|\\d+[ab]))*)\\)?-(?!${Object.keys(IN_PLACE).join("|")})`, "y");
// (not before "born": norbornane is a word of its own, whose numbers are its own; "8,9,10-trinorbornane" is bornane less three)
const CHANGE = new RegExp(`(?:([a-d])|(\\d+[a-z]?(?:,\\d+[a-z]?)*))-(?:di|tri|tetra)?(${TAKEN_OUT}(?!born)|(?<=tri)${TAKEN_OUT}|${PUT_IN}|${Object.keys(IN_PLACE).join("|")})-?`, "y");
export function beforeParent(low: string, at: number): { faces: Face[]; changes: Change[]; end: number } {
  const [faces, changes]: [Face[], Change[]] = [[], []];
  for (let end = at; ; ) {
    FACES.lastIndex = CHANGE.lastIndex = end;
    const o = openingAt(low, end);
    if (o) { changes.push(o.change); end = o.end; continue; }
    const f = FACES.exec(low);
    const c = f ? null : CHANGE.exec(low);
    if (f)
      for (const l of f[1].split(",")) {
        const m = new RegExp(`^(\\d+a??)(${SIDE}|[ab])$`).exec(l)!;
        faces.push({ locant: m[1], side: sideOf(m[2]) });
      }
    if (c) for (const l of c[1] ? [c[1]] : c[2].split(",")) changes.push(IN_PLACE[c[3]] ? { at: l, el: IN_PLACE[c[3]] } : c[3] === PUT_IN ? { into: l } : { out: l });
    if (!f && !c) return { faces, changes, end };
    end += (f ?? c)![0].length;
  }
}

/** Null where the change is not one that is read. */
export function stereoparentOf(name: string, changes: readonly Change[]): Stereoparent | null {
  const row = SKELETONS.find((r) => r[0] === name)!;
  const atoms = row[2].split(" ").map((a) => a.split(":"));
  const at = new Map(atoms.map(([l], i) => [l, i]));
  // (the table's volume is seen from the centre, the reader's from outside: the other sign)
  const handsOf = (r: (typeof CLASS_SKELETONS)[number]) => r[4].split(" ").filter(Boolean).map((h) => /^([^:]+):(.+)([+-])$/.exec(h)!).map(([, c, n, s]) => ({ centre: c, atom: at.get(c)!, neighbours: n.split(",").map((x) => at.get(x)!), volume: (s === "+" ? -1 : 1) as 1 | -1 }));
  const like = HAND_AS[name];
  let hands: Hand3[] = [...handsOf(row), ...(like ? handsOf(CLASS_SKELETONS.find((r) => r[0] === like.of)!).filter((h) => h.centre === like.centre) : [])].map(({ centre, atom, neighbours, volume }) => ({ atom, neighbours, volume, ...(DRAWN_SIDE[name]?.[centre] ? { side: DRAWN_SIDE[name][centre] } : {}) }));
  const locants = atoms.map(([l]) => (l.startsWith("?") ? "" : l));
  const els = atoms.map(([, el]) => el ?? "C");
  let bonds = row[3].split(" ").map((b) => /^(.+)([-=])(.+)$/.exec(b)!).map(([, a, o, b]) => ({ a: at.get(a)!, b: at.get(b)!, order: o === "=" ? 2 : 1 }));
  let rings = Object.values(RINGS_OF[name] ?? NAMED_RINGS[name] ?? (AS_STEROIDS.includes(name) || !NATURAL_PARENTS.some((r) => r.stereoparent === name) ? STEROID_RINGS : {})).map((r) => r.map((n) => at.get(String(n))!)).filter((r) => r.every((x, i) => bonds.some((b) => (b.a === x && b.b === r[(i + 1) % r.length]) || (b.b === x && b.a === r[(i + 1) % r.length]))));
  const near = (i: number) => bonds.flatMap(({ a, b }) => (a === i ? [b] : b === i ? [a] : []));
  const instead = (centre: number, was: number, now: number) => (hands = hands.map((h) => (h.atom === centre ? { ...h, neighbours: h.neighbours.map((n) => (n === was ? now : n)) } : h)));
  const gone: number[] = [];
  const open: number[] = [];
  let closed: Closed[] | undefined;
  for (const c of changes) {
    if ("at" in c) continue;
    if (!("out" in c || "into" in c)) {
      const now = opened({ els, locants, bonds, hands, rings, closed }, c, rings.length === 4 && !RINGS_OF[name]);
      if (!now) return null;
      ({ bonds, hands, rings, closed } = now);
      now.locants.forEach((l, i) => (locants[i] = l));
      gone.push(...now.gone);
      open.push(...now.open);
      continue;
    }
    const said = "out" in c ? c.out : c.into;
    const lettered = /^[a-d]$/.test(said);
    const last = lettered ? LAST_OF_RING[said as "a"] : 0;
    if ("out" in c) {
      const i = locants.indexOf(lettered ? String(last === 17 && near(locants.indexOf("17")).length > 2 ? 16 : last) : said);
      const n = i < 0 || open.includes(i) || closed ? [] : near(i);
      if (!n.length || n.length > 2 || els[i] !== "C") return null;
      bonds = bonds.filter((b) => b.a !== i && b.b !== i);
      if (n.length === 2) {
        bonds.push({ a: n[0], b: n[1], order: 1 });
        instead(n[0], i, n[1]);
        instead(n[1], i, n[0]);
      } else instead(n[0], i, -1);
      hands = hands.filter((h) => h.atom !== i);
      rings = rings.map((r) => r.filter((x) => x !== i));
      locants[i] = "";
      gone.push(i);
    } else {
      const after = lettered ? String(last) : said.replace(/[a-z]$/, "");
      const i = locants.indexOf(after);
      const locant = `${after}a`;
      if (i < 0 || open.includes(i) || closed || locants.includes(locant) || /[b-z]$/.test(said) && !lettered) return null;
      const k = els.push("C") - 1;
      locants.push(locant);
      const ring = rings.find((r) => r.includes(i) && r.filter((x) => near(i).includes(x)).length === 2 && near(i).filter((x) => rings.some((q) => q.includes(x))).length === 2);
      if (ring) {
        const [p, n] = [ring[(ring.indexOf(i) + ring.length - 1) % ring.length], ring[(ring.indexOf(i) + 1) % ring.length]];
        // (between it and the next of its ring: the one that does not come before it)
        const next = Number(locants[p]) === Number(after) - 1 ? n : p;
        bonds = [...bonds.filter((b) => !((b.a === i && b.b === next) || (b.b === i && b.a === next))), { a: i, b: k, order: 1 }, { a: k, b: next, order: 1 }];
        instead(i, next, k);
        instead(next, i, k);
        rings = rings.map((r) => (r === ring ? r.flatMap((x) => (x === (next === n ? i : next) ? [x, k] : [x])) : r));
      } else if (near(i).length === 1) bonds.push({ a: i, b: k, order: 1 });
      else return null;
    }
  }
  // (said before "D-homo" and "nor", and counted in the numbers after them: "17a-aza-D-homo")
  for (const c of changes) {
    if (!("at" in c)) continue;
    const i = locants.indexOf(c.at);
    // (a centre whose hand the parent implies has none to keep: no name says what becomes of it)
    if (i < 0 || els[i] === c.el || changes.some((d) => d !== c && "at" in d && d.at === c.at) || hands.some((h) => h.atom === i) || closed?.some((x) => x.atom === i)) return null;
    // (in place of another element only between two single bonds: no new centre, and no double bond to lose, P-101.4.3, P-101.4.5)
    if (els[i] !== "C" && (near(i).length !== 2 || bonds.some((b) => (b.a === i || b.b === i) && b.order !== 1))) return null;
    els[i] = c.el;
  }
  const kept = els.map((_, i) => i).filter((i) => !gone.includes(i));
  const to = (i: number) => kept.indexOf(i);
  return { els: kept.map((i) => els[i]), locants: kept.map((i) => locants[i]), bonds: bonds.map((b) => ({ a: to(b.a), b: to(b.b), order: b.order })), hands: hands.map((h) => ({ ...h, atom: to(h.atom), neighbours: h.neighbours.map(to) })), rings: rings.map((r) => r.map(to)), ...(open.length ? { open: open.map(to) } : {}), ...(BRIDGE_ENDS[name] && !changes.length ? { ends: BRIDGE_ENDS[name].map((l) => to(at.get(l)!)) } : {}), ...(closed ? { closed: closed.map((c) => ({ ...c, atom: to(c.atom), next: to(c.next) })) } : {}) };
}

/** Every way a place of the parent can be written, with the side it says: 17, "17\u03b2", "17b" where there is no atom 17b. */
export function placesOf({ locants }: Stereoparent): { places: [string, number][]; sides: Map<string, string> } {
  const places: [string, number][] = [];
  const sides = new Map<string, string>();
  const own = new Set(locants);
  locants.forEach((l, i) => {
    if (!l) return;
    for (const n of [l, OLDER_NUMBERS[l]]) if (n) for (const s of ["", "a", "b", "\u03b1", "\u03b2", "\u03be"]) {
      if (/[ab]/.test(s) && (/\D/.test(n) || own.has(n + s))) continue;
      places.push([n + s, i]);
      if (s) sides.set(n + s, sideOf(s));
    }
  });
  return { places, sides };
}

/** Of a parent's own groups at a centre, the one its letter is said of: where there are two, the one with the lower number ("13\u03b1-pimarane": 15, not the methyl 17). */
export const letterIsOf = (own: readonly number[], locantOf: (a: number) => string) => [...own].sort((p, q) => parseInt(locantOf(p)) - parseInt(locantOf(q)))[0];

/** What a side makes of a ring's centre: the neighbours before and after it in its ring, then what is on that side; or null off the rings A to D. */
export function handOfSide(rings: readonly number[][], atom: number, next: number, side: string, near: readonly number[]): Hand3 | null {
  const beside = (r: readonly number[]) => [r[(r.indexOf(atom) + r.length - 1) % r.length], r[(r.indexOf(atom) + 1) % r.length]];
  const ring = rings.find((r) => r.includes(atom) && !beside(r).includes(next));
  if (!ring) return null;
  const two = beside(ring);
  return { atom, neighbours: [...two, next, near.find((n) => n !== next && !two.includes(n)) ?? -1], volume: side === SIDES.beta ? -1 : 1 };
}
