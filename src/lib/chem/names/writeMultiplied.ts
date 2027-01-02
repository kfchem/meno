/**
 * Two or more parents all alike about one group (P-15.3, P-51.3): where a structure is cut into them and what stands between, and the parts
 * that a middle of several is made of, from its centre out (P-15.3.1.2.2). The words are put together in write.ts.
 */
import { identity, symmetryOrbits, type IdentityInput } from "../identity";

export type Near = readonly (readonly { to: number; order: number }[])[];
/** The bond a like part hangs by: `x` its own atom, `y` the one of the middle. */
export type Link = { x: number; y: number };

export const nearOf = (m: IdentityInput): { to: number; order: number }[][] => {
  const near: { to: number; order: number }[][] = m.atoms.map(() => []);
  for (const b of m.bonds) { near[b.a].push({ to: b.b, order: b.order }); near[b.b].push({ to: b.a, order: b.order }); }
  return near;
};

/** The atoms on the side of `x` when its bond to `y` is cut; null where a ring keeps them together. */
function sideOf(near: Near, x: number, y: number): Set<number> | null {
  const side = new Set([x]);
  for (const a of side) for (const n of near[a]) if (!(a === x && n.to === y)) { if (n.to === y) return null; side.add(n.to); }
  return side;
}

/** The elements a link is held by while its parent is named alone: one that the parent does not have. */
const MARKS = ["I", "Br", "Cl", "F"];
/** An amine is held by a methyl group instead, and a cation of one atom too: with a halogen on its nitrogen or phosphorus it is of another class. */
const MARK_ON_AMINE = "C";

/** The first of like parts as a compound of its own, a halogen (its last atom) where the middle was; `from`: the atom of the whole each is. */
export type Half = IdentityInput & { from: readonly number[]; linked: number };

/** One part with a halogen on its atom `x`. */
function halfOf(m: IdentityInput, side: ReadonlySet<number>, x: number, mark: string): Half {
  const from = m.atoms.flatMap((_, i) => (side.has(i) ? [i] : []));
  const at = new Map(from.map((a, i) => [a, i]));
  // (of the middle a part has one atom beside it, and that is the halogen now)
  const to = (i: number) => (i < 0 ? i : at.get(i) ?? from.length);
  return {
    atoms: [...from.map((i) => { const a = m.atoms[i]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a; }), { el: mark, hs: mark === MARK_ON_AMINE ? 3 : 0 }],
    bonds: [...m.bonds.filter((b) => side.has(b.a) && side.has(b.b)).map((b) => ({ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [to(b.stereo.refs[0]), to(b.stereo.refs[1])] as [number, number] } } : {}) })), { a: to(x), b: from.length, order: 1 }],
    from, linked: to(x),
  };
}

/** Like parts with a parent each, two at the least, the first one alone, and what is left between them. */
export type Split = { half: Half; links: Link[]; middle: Set<number> };

/**
 * Every way to cut like parts from a structure, each with a parent of `units` and its groups (P-15.3.1.1): the parts are alike by themselves, whatever the middle is (P-15.3.3.1),
 * and the more of them come first (P-15.3.3.2.1, P-51.3.2.1). Of parts that are not all at one place of the middle those that are make a way of their own.
 * `charged`: the parts are ions.
 */
export function likeParts(m: IdentityInput, units: readonly { atoms: readonly number[]; groups: readonly number[] }[], charged = false): Split[] {
  if (m.axes?.length || m.cumulated?.length || m.arrangements?.length || m.shaped?.length || m.groups?.length) return [];
  const near = nearOf(m);
  const kindOf = (side: ReadonlySet<number>) => [...side].map((a) => m.atoms[a].el + m.atoms[a].hs).sort().join();
  const splits: Split[] = [], seen = new Set<string>();
  for (const unit of units) {
    const own = new Set([...unit.atoms, ...unit.groups]);
    for (const x of own) for (const { to: y, order } of near[x]) {
      if (order !== 1 || own.has(y) || (!unit.atoms.includes(x) && m.atoms[x].el !== "N") || seen.has(`${x} ${y}`)) continue;
      const side = sideOf(near, x, y);
      const amine = m.atoms[x].el === "N" && !unit.atoms.includes(x) && near[x].every((n) => n.order === 1 && near[n.to].every((o) => o.order === 1 || m.atoms[o.to].el === "C"));
      const mark = side && (amine || (charged && unit.atoms.length === 1 && m.atoms[x].charge) ? MARK_ON_AMINE : MARKS.find((el) => ![...side].some((a) => m.atoms[a].el === el)));
      if (!side || !mark || ![...own].every((a) => side.has(a)) || !charged && [...side].some((a) => m.atoms[a].charge && near[a].every((n) => !m.atoms[n.to].charge))) continue;
      const half = halfOf(m, side, x, mark), { text } = identity(half), kind = kindOf(side);
      const links: Link[] = [{ x, y }], sides = [side];
      for (const b of m.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) {
        if (b.order !== 1 || m.atoms[p].el !== m.atoms[x].el || sides.some((o) => o.has(p))) continue;
        const s = sideOf(near, p, q);
        if (!s || s.size !== side.size || kindOf(s) !== kind || sides.some((o) => [...s].some((a) => o.has(a))) || identity(halfOf(m, s, p, mark)).text !== text) continue;
        sides.push(s);
        links.push({ x: p, y: q });
      }
      for (const l of links) seen.add(`${l.x} ${l.y}`);
      const { orbit } = links.length > 2 ? symmetryOrbits(m) : { orbit: [] };
      const sets = [links, ...[...new Set(links.map((l) => l.y))].map((at) => links.filter((l) => l.y === at)), ...[...new Set(links.map((l) => orbit[l.y]))].map((at) => links.filter((l) => orbit[l.y] === at))];
      for (const [k, of] of sets.entries()) {
        const left = new Set(m.atoms.flatMap((_, i) => (sides.some((s, n) => of.includes(links[n]) && s.has(i)) ? [] : [i])));
        const same = (o: readonly Link[]) => o.length === of.length && o.every((l) => of.includes(l));
        if (of.length < 2 || of.some((l) => !left.has(l.y)) || sets.slice(0, k).some(same)) continue;
        const first = of.includes(links[0]) ? half : halfOf(m, sides[links.indexOf(of[0])], of[0].x, mark);
        splits.push({ half: first, links: of, middle: left });
      }
    }
  }
  return splits.sort((p, q) => q.links.length - p.links.length);
}

/**
 * Whether like parts hang on different atoms of one chain of carbon or of one ring, by single bonds: the preferred name multiplies them however
 * the group between them is numbered, "1,1'-(propane-1,2-diyl)dibenzene" (P-15.3.3.1), and where each is held by a like arm,
 * "1,1',1''-[benzene-1,2,4-triyltri(propane-3,1-diyl)]tris(4-methylbenzene)" (P-51.3.1). Parts about two groups of different kinds, -CH2-NH-, are not meant (P-15.3.4.1.1).
 */
export function aboutOneGroup(whole: IdentityInput, parent: readonly number[], groups: readonly number[]): boolean {
  const m = { atoms: whole.atoms.map(({ el, hs, charge, isotope }) => ({ el, hs, charge, isotope })), bonds: whole.bonds.map(({ a, b, order }) => ({ a, b, order })) } as IdentityInput;
  // (the same with a mark on what has a hand drawn: two parts may be said to differ in their hands only where both are drawn at the same places)
  const turned = new Set(whole.bonds.flatMap((b) => (b.stereo ? [b.a, b.b] : [])));
  const drawn = { ...m, atoms: m.atoms.map((a, i) => (whole.atoms[i].tetra || turned.has(i) ? { ...a, isotope: 900 + (a.isotope ?? 0) } : a)) } as IdentityInput;
  const near = nearOf(m);
  const own = new Set([...parent, ...groups]);
  const ring = (x: number, y: number) => !sideOf(near, x, y);
  // (the part behind `x`, held by `y`: a like one on the same group as it, or a like one with its arm on the group the arm leads to)
  const about = (x: number, y: number): boolean => {
    const side = sideOf(near, x, y);
    const mark = side && [...own].every((a) => side.has(a)) ? MARKS.find((el) => ![...side].some((a) => m.atoms[a].el === el)) : null;
    if (!side || !mark) return false;
    // (the one group: the ring y is in, or the chain of carbon it is in)
    const inRing = near[y].some((n) => ring(y, n.to));
    const one = new Set([y]);
    const between = !inRing && m.atoms[y].el !== "C";
    if (!between) for (const a of one) for (const n of near[a]) if (!side.has(n.to) && ring(a, n.to) === inRing && (inRing || (m.atoms[n.to].el === "C" && !near[n.to].some((k) => ring(n.to, k.to))))) one.add(n.to);
    const leaving = [...one].flatMap((q) => near[q].filter((n) => n.order === 1 && m.atoms[n.to].el !== "H" && !side.has(n.to) && !one.has(n.to)).map((n) => ({ p: n.to, q })));
    const like = (of: IdentityInput, l: { p: number; q: number }) => identity(halfOf(of, side, x, mark)).text === identity(halfOf(of, sideOf(near, l.p, l.q)!, l.p, mark)).text;
    const others = leaving.filter((l) => sideOf(near, l.p, l.q)?.size === side.size && like(m, l));
    // (two parts alike but for their hands, R and S, are not multiplied: one is the parent and the other a group on it, P-45.6.2. With a third nothing is settled)
    const byHands = others.length === 1 && like(drawn, others[0]) && !like(whole, others[0]);
    if (others.length && !byHands && (!between || !others.every((l) => like(whole, l)))) return true;
    return leaving.some(({ p, q }) => about(q, p));
  };
  return parent.some((x) => near[x].some(({ to: y, order }) => order === 1 && !own.has(y) && m.atoms[y].el !== "H" && about(x, y)));
}

/** A part of a middle on the way from its centre to a parent: one atom with the oxygens it holds, a chain of so many CH2, or a benzene ring by the place its inner bond is on. */
export type Step = { atom: string } | { chain: number } | { phenylene: string };

/** One atom of a middle with the oxygens it holds, as the table of centres writes it: "S(=O)(=O)"; null where it holds anything else, or `free` is not its number of bonds to others. */
export function centreKey(m: IdentityInput, near: Near, a: number, free: number): string | null {
  const oxygens = near[a].filter((n) => n.order === 2 && m.atoms[n.to].el === "O" && near[n.to].length === 1);
  const { el, charge, hs } = m.atoms[a];
  if (charge || near[a].length !== oxygens.length + free || near[a].some((n) => n.order !== 1 && !oxygens.includes(n))) return null;
  if (el === "N" ? oxygens.length || hs !== 3 - free : el === "C" ? oxygens.length !== 1 || hs : hs) return null;
  return el + "(=O)".repeat(oxygens.length);
}

/** The first step from a parent inwards at every link, all alike, and the links that are left; null where there is none, or the links meet in it. */
export function stepInwards(m: IdentityInput, near: Near, links: readonly Link[]): { step: Step; links: Link[]; gone: Set<number> } | null {
  const walked = links.map(({ x, y }): { step: Step; link: Link; gone: number[] } | null => {
    const key = centreKey(m, near, y, 2);
    if (key) {
      const on = near[y].find((n) => n.to !== x && n.order === 1)!.to;
      // (a carbonyl group on carbon is part of an acyl group, whose word holds both)
      if (key.startsWith("C") && m.atoms[on].el === "C") return null;
      return { step: { atom: key }, link: { x: y, y: on }, gone: [y, ...near[y].filter((n) => n.order === 2).map((n) => n.to)] };
    }
    if (m.atoms[y].el !== "C") return null;
    const row = [y];
    for (let before = x; ; ) {
      const a = row[row.length - 1];
      if (m.atoms[a].hs !== 2 || near[a].length !== 2) { row.pop(); break; }
      const next = near[a].find((n) => n.to !== before)!.to;
      if (m.atoms[next].el !== "C" || row.includes(next) || links.some((l) => l.x === next)) break;
      before = a;
      row.push(next);
    }
    if (row.length) {
      const last = row[row.length - 1];
      const before = row[row.length - 2] ?? x;
      return { step: { chain: row.length }, link: { x: last, y: near[last].find((n) => n.to !== before)!.to }, gone: row };
    }
    // (a benzene ring with its other bond to the middle: its place 1 is the one by the parent, P-15.3.1.2.2.4)
    const ring = [y];
    for (const a of ring) for (const n of near[a]) if (m.atoms[n.to].el === "C" && m.atoms[n.to].hs !== 3 && n.to !== x && !ring.includes(n.to) && ring.length < 7 && sideOf(near, a, n.to) === null) ring.push(n.to);
    const out = ring.flatMap((a) => near[a].filter((n) => !ring.includes(n.to) && !(a === y && n.to === x)).map((n) => ({ a, to: n.to })));
    if (ring.length !== 6 || out.length !== 1 || ring.some((a) => near[a].filter((n) => ring.includes(n.to)).length !== 2 || !near[a].some((n) => n.order !== 1 && ring.includes(n.to)))) return null;
    const far = new Map([[y, 0]]);
    for (const [a, d] of far) for (const n of near[a]) if (ring.includes(n.to) && !far.has(n.to)) far.set(n.to, d + 1);
    return { step: { phenylene: `${far.get(out[0].a)! + 1},1` }, link: { x: out[0].a, y: out[0].to }, gone: ring };
  });
  const first = walked[0];
  if (!first || walked.some((w) => !w || JSON.stringify(w.step) !== JSON.stringify(first.step))) return null;
  const all = walked.flatMap((w) => w!.gone);
  const gone = new Set(all);
  if (gone.size !== all.length || walked.some((w) => gone.has(w!.link.y))) return null;
  return { step: first.step, links: walked.map((w) => w!.link), gone };
}
