/**
 * Which face of a ring its metal is on, read from the page and given by a structure's text (lib/chem/perception/faceHands;
 * docs/LAYOUT-2D.md, section 7, *Which face the metal is on*): what Clean-up keeps of it, and the front edge of such a ring turned over.
 */
import { backDrawn, depthAgainstEdge, frontDrawn, ringsFaceOn, ringsUnlike, roundRing, senseDrawn, senseInSpace, senseMarked, type FaceHand } from "../../../../lib/chem/perception/faceHands";
import { boundAt } from "../../../../lib/chem/perception/faceOn";
import { readStereo } from "../../../../lib/layout/drawn";
import { isMetal, type LayoutInput } from "../../../../lib/layout/perceive";
import type { ConfiguredCentre } from "../../../../lib/chem/stereoOpen";
import { greatest } from "../../../../lib/chem/lists";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Bond, Model } from "../store/types";
import { drawingOf, readAs } from "./drawing";
import { tetraOfGiven } from "./givenConfiguration";

/** Whether any of these atoms is a metal: without one, no ring is bound face-on. */
export const holdsMetal = (atoms: Model["atoms"]): boolean => atoms.some((a) => isMetal(readAs(a)));

/** The rings of `m` bound face-on through all their atoms, each in order round, by the atoms' places in it. */
function faceOnIn(m: Model): { metal: number; ring: number[] }[] {
  if (!holdsMetal(m.atoms)) return [];
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  const bonds = m.bonds.map((b) => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)!, ...boundAt(b, index) }));
  return ringsFaceOn(m.atoms.map((a) => ({ el: readAs(a) })), bonds);
}

/** The rings of `m` bound face-on through all their atoms, each in order round, by atom id. */
export const ringsBound = (m: Model): number[][] => faceOnIn(m).map((r) => r.ring.map((i) => m.atoms[i].id));

/**
 * The atoms of `m`'s rings bound face-on with no wedge drawn from them out of the ring, by id: a wedge on the ring's own bond, or a depth, is
 * how the ring lies and no configuration of an atom of it - which face its metal is on is the ring's to say (`facesDrawn`), or nobody's.
 */
export function onlyInRing(m: Model): Set<number> {
  const rings = ringsBound(m);
  if (!rings.length) return new Set();
  const out = new Set(m.bonds.flatMap((b) => ((b.stereo === "up" || b.stereo === "down") && !rings.some((r) => r.includes(b.a) && r.includes(b.b)) ? [b.narrow ?? b.a] : [])));
  return new Set(rings.flat().filter((id) => !out.has(id)));
}

const placeOf = (m: Model) => (i: number) => m.atoms[i];

/**
 * Each ring of `m` bound face-on whose groups make its two faces unlike, by atom id: the face its metal is on as the drawing shows it, or
 * null where it shows none - the ring drawn flat, with no edge in front.
 */
export function facesDrawn(m: Model): { metal: number; ring: number[]; sense: 1 | -1 | null }[] {
  const rings = faceOnIn(m);
  if (!rings.length) return [];
  const index = new Map(m.atoms.map((a, i) => [a.id, i]));
  const drawn = drawingOf(m);
  // (a star with the ring it stands for)
  const pi = new Map(m.bonds.flatMap((b) => [b.a, b.b].flatMap((id) => (b.endpoints?.length && m.atoms[index.get(id)!].el === "*" ? [[index.get(id)!, b.endpoints.flatMap((e) => index.get(e) ?? [])] as const] : []))));
  const unlike = ringsUnlike(
    { atoms: drawn.atoms.map((a, i) => ({ el: a.el ?? "", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(pi.has(i) ? { pi: pi.get(i)! } : {}) })), bonds: drawn.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })) },
    rings,
  );
  if (!unlike.length) return [];
  const edges = m.bonds.map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, display: b.display, stereo: b.stereo, narrow: b.narrow == null ? undefined : index.get(b.narrow) }));
  const id = (i: number) => m.atoms[i].id;
  return unlike.map(({ metal, ring }) => ({ metal: id(metal), ring: ring.map(id), sense: senseDrawn(ring, metal, placeOf(m), edges) }));
}

/** Those of them the drawing shows. */
export const facesShown = (m: Model): FaceHand[] => facesDrawn(m).flatMap((f) => (f.sense ? [{ ...f, sense: f.sense }] : []));

/**
 * What the drawing says of each such ring, as text, the same however it lies: its metal, its lowest atom, and which way it runs from there
 * toward the lower of the two beside it - for a structure's key (workflow/entries `drawnKey`). None of a ring drawn flat.
 */
export const facesText = (m: Model): string[] =>
  facesShown(m).map((f) => {
    const [n, k] = [f.ring.length, f.ring.indexOf(Math.min(...f.ring))];
    const lower = f.ring[(k + 1) % n] < f.ring[(k + n - 1) % n];
    return `f${f.metal}-${f.ring[k]}:${lower === (f.sense === 1) ? "+" : "-"}`;
  });

/** Those of them by its atoms' places in space (`at`, by atom id): a molecule in 3D's drawing, not yet laid out. None of a ring with an atom that has no place. */
export function facesInSpace(m: Model, at: (id: number) => { x: number; y: number; z: number } | null): FaceHand[] {
  return facesDrawn(m).flatMap(({ metal, ring }) => {
    if (![metal, ...ring].every((id) => at(id))) return [];
    const sense = senseInSpace(ring, metal, (id) => at(id)!);
    return sense ? [{ metal, ring, sense }] : [];
  });
}

/** `m` with each metal and the atoms it is bound to face-on (`centres`, by atom id) joined by one bond to their middle, where nothing drawn joins them yet. */
export function boundToMiddles(m: Model, centres: readonly { metal: number; atoms: readonly number[] }[]): Model {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const joined = (p: number, q: number) => m.bonds.some((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p));
  const open = centres.filter((c) => c.atoms.length > 1 && [c.metal, ...c.atoms].every((id) => at.has(id)) && !c.atoms.some((id) => joined(c.metal, id)));
  if (!open.length) return m;
  let next = Math.max(greatest(m.atoms.map((a) => a.id)), greatest(m.bonds.map((b) => b.id))) + 1;
  const added = open.map((c) => {
    const [star, bond] = [next++, next++];
    const mean = (of: "x" | "y") => c.atoms.reduce((s, id) => s + at.get(id)![of], 0) / c.atoms.length;
    return {
      star: { id: star, x: mean("x"), y: mean("y"), r: 0.9, el: "*" } satisfies Model["atoms"][number],
      bond: { id: bond, a: c.metal, b: star, order: 1, coordination: true, endpoints: [...c.atoms], attach: "all" } satisfies Bond,
    };
  });
  return { ...m, atoms: [...m.atoms, ...added.map((x) => x.star)], bonds: [...m.bonds, ...added.map((x) => x.bond)] };
}

/**
 * The faces a structure's text gives (`centres`: a SMILES's marks at the ring's atoms, each with its metal among its neighbours), for the
 * rings `input` has bound face-on - by its atoms. A ring whose marks do not agree is given none.
 */
export function facesGiven(input: LayoutInput, centres: readonly ConfiguredCentre[]): FaceHand[] {
  const rings = input.atoms.flatMap((a, star) => {
    const metal = a.pi && a.pi.length > 3 ? input.bonds.flatMap((b) => (b.a === star ? [b.b] : b.b === star ? [b.a] : [])) : [];
    const ring = metal.length ? roundRing(a.pi!, (x) => input.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : []))) : null;
    return ring ? metal.map((m) => ({ metal: m, ring })) : [];
  });
  const marked = rings.filter((r) => centres.some((c) => r.ring.includes(c.atom) && c.neighbours.includes(r.metal)));
  if (!marked.length) return [];
  const unlike = new Set(ringsUnlike(input, rings));
  return marked.flatMap((of) => {
    if (!unlike.has(of)) return [];
    const { metal, ring } = of;
    const senses = new Set(centres.flatMap((c) => senseMarked(ring, metal, c.atom, tetraOfGiven(c)) ?? []));
    return senses.size === 1 ? [{ metal, ring, sense: [...senses][0] }] : [];
  });
}

/**
 * `m` with each ring bound face-on of a structure whose drawing shows which face of such a ring its metal is on (`shown`) bound atom by atom,
 * as a SMILES has to have it to say so: a line from the metal to each of the ring's atoms in place of the one to its middle, the ring's own
 * bonds single, so that no atom of it has a bond too many. `marks` holds what each of those rings' atoms is then marked by: the atom before
 * it round the ring, the one after, the metal and its own group, or its hydrogen (-1), and the volume they span. `left` are the rings shown
 * and not to be written so: one with a charge on it or a double bond out of it, or with no atom of four neighbours. Null where none is.
 */
export function boundByAtoms(m: Model, shown: readonly FaceHand[], hydrogens: (id: number) => number): { model: Model; ringAtoms: Set<number>; marks: Map<number, { neighbours: number[]; volume: 1 | -1 }>; left: number[][] } | null {
  if (!shown.length) return null;
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const id = (i: number) => m.atoms[i].id;
  const own = structuresOf(m.atoms, m.bonds).filter((s) => shown.some((f) => s.some((i) => id(i) === f.metal))).map((s) => new Set(s.map(id)));
  const rings = faceOnIn(m).map((r) => ({ metal: id(r.metal), ring: r.ring.map(id) })).filter((r) => own.some((s) => s.has(r.metal)));
  const beside = (a: number) => m.bonds.flatMap((b) => (b.endpoints?.length || b.hydrogen ? [] : b.a === a ? [{ to: b.b, b }] : b.b === a ? [{ to: b.a, b }] : []));
  const sayable = ({ ring }: { ring: number[] }) =>
    ring.every((a) => !at.get(a)!.charge && !at.get(a)!.radical && isElementSymbol(at.get(a)!.el) && beside(a).every(({ to, b }) => b.order === 1 || ring.includes(to)));
  const written = rings.filter(sayable);
  const same = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((a) => q.includes(a));
  const of = (metal: number, ring: readonly number[]) => written.some((r) => r.metal === metal && same(r.ring, ring));
  const gone = new Set<number>();
  let next = -1;
  const inRing = (b: Bond) => written.some((r) => r.ring.includes(b.a) && r.ring.includes(b.b));
  const line = (b: Bond) => written.some((r) => (r.metal === b.a && r.ring.includes(b.b)) || (r.metal === b.b && r.ring.includes(b.a)));
  const bonds = m.bonds.flatMap((b): Bond[] => {
    const [star, metal] = at.get(b.a)?.el === "*" ? [b.a, b.b] : [b.b, b.a];
    if (b.endpoints?.length && of(metal, b.endpoints)) {
      gone.add(star);
      return b.endpoints.map((a) => ({ id: next--, a: metal, b: a, order: 1 as const }));
    }
    return inRing(b) || line(b) ? [{ id: b.id, a: b.a, b: b.b, order: 1 }] : [b];
  });
  for (const b of bonds) [b.a, b.b].forEach((a) => gone.delete(a));
  const marks = new Map<number, { neighbours: number[]; volume: 1 | -1 }>();
  const model: Model = { ...m, atoms: m.atoms.filter((a) => !gone.has(a.id)), bonds };
  const left = shown.flatMap(({ metal, ring, sense }) => {
    if (!of(metal, ring)) return [ring];
    let marked = false;
    ring.forEach((a, k) => {
      const [before, after] = [ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]];
      const others = bonds.flatMap((b) => (b.hydrogen || b.endpoints?.length ? [] : b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((o) => o !== before && o !== after && o !== metal);
      if (others.length + hydrogens(a) !== 1) return;
      // (`facesGiven` reads it so: below nought where the ring runs against the clock from the metal)
      marks.set(a, { neighbours: [before, after, metal, others[0] ?? -1], volume: sense === 1 ? -1 : 1 });
      marked = true;
    });
    return marked ? [] : [ring];
  });
  return { model, ringAtoms: new Set(written.flatMap((r) => r.ring)), marks, left };
}

/** Whether `now` shows each of `was`, by atom id, its metal on the same face. */
export function facesHeld(was: readonly FaceHand[], now: Model): boolean {
  if (!was.length) return true;
  const index = new Map(now.atoms.map((a, i) => [a.id, i]));
  const edges = now.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ a: index.get(b.a)!, b: index.get(b.b)!, display: b.display, stereo: b.stereo, narrow: b.narrow == null ? undefined : index.get(b.narrow) }] : []));
  return was.every((f) => {
    if (![f.metal, ...f.ring].every((id) => index.has(id))) return false;
    return senseDrawn(f.ring.map((id) => index.get(id)!), index.get(f.metal)!, placeOf(now), edges) === f.sense;
  });
}

/** Whether a wedge or hashes on `ring`'s own bonds state the axis of a bond out of it, as the drawing is read. */
function statesAxis(m: Model, ring: readonly number[]): boolean {
  const { atoms, bonds, index } = drawingOf(m);
  const own = new Set(ring.map((id) => index.get(id)!));
  const at = new Set(bonds.flatMap((b) => (b.wedge && own.has(b.a) && own.has(b.b) ? [b.wedge.narrow] : [])));
  return at.size > 0 && readStereo(atoms, bonds).axes.some((x) => x.atoms.some((e) => at.has(e)) && !x.atoms.every((e) => own.has(e)));
}

/** How a bond of a ring's edge is drawn once the ring is turned over: its front edge, and its own wedge or hashes taken off where it had any. */
type EdgeOver = Pick<Bond, "id"> & Partial<Pick<Bond, "display" | "narrow" | "stereo">>;

/**
 * The bonds of each ring bound face-on and drawn with its front edge, as they are drawn once `turned` is turned over: what was behind is in
 * front, so that the edge drawn bold is the other one, and the drawing the same compound seen from its other side. An edge drawn by hand,
 * of wedges, is one as well (faceHands `frontDrawn`), and hashes in the ring are its edge behind (`backDrawn`). One at the ring's end,
 * neither toward the metal nor away from it, shows no face, and shows none turned over: it stays on its bonds, but where it states the axis
 * of the ring's bond to another (lib/chem/perception/stereo/from2d `heldByGroups`): turned over as any axis's wedge, the axis is what it was.
 */
export function frontEdgesOver(m: Model, turned: ReadonlySet<number>): EdgeOver[] {
  const out = new Map<number, EdgeOver>();
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const rings = faceOnIn(m).map((r) => ({ metal: r.metal, ring: r.ring.map((i) => m.atoms[i].id) }));
  // (a wedge or hashes on a bond of such a ring are of its edge; on one of what is fused to it, they state a centre)
  const ofEdge = (b: Bond) => rings.some(({ ring }) => ring.includes(b.a) && ring.includes(b.b));
  for (const { metal, ring } of rings) {
    if (!ring.every((id) => turned.has(id))) continue;
    // (the ring, and what is fused to it and drawn in depth with it: an indenyl's)
    const own = new Set(ring);
    for (const todo = [...ring]; todo.length; ) {
      const a = todo.pop()!;
      for (const b of m.bonds) {
        const o = b.a === a ? b.b : b.b === a ? b.a : null;
        // (not on into another ring bound face-on, a biferrocene's: that one has an edge of its own)
        if (o == null || own.has(o) || rings.some((r) => r.ring.includes(o) && !r.ring.includes(a)) || b.endpoints?.length || at.get(o)?.z == null || at.get(o)!.el === "*" || b.coordination || (b.display == null && at.get(a)!.z == null)) continue;
        if (!turned.has(o) || Math.abs(at.get(o)!.z!) < 1e-6) continue;
        own.add(o);
        todo.push(o);
      }
    }
    const edges = m.bonds.filter((b) => own.has(b.a) && own.has(b.b) && !b.endpoints?.length);
    const ofRings = edges.map((b) => (ofEdge(b) ? b : { ...b, stereo: undefined }));
    const front = frontDrawn([...own], ofRings);
    // (one drawn by its hashes at the back: what is behind is in front once turned over)
    const back = backDrawn([...own], ofRings);
    const shown = front ?? back;
    if (!shown) continue;
    const place = (a: number) => at.get(a)!;
    if ((frontDrawn(ring, edges) ?? backDrawn(ring, edges)) && senseDrawn(ring, m.atoms[metal].id, place, edges) == null) {
      // (its wedges and hashes drawn by hand too. With no depth to speak, one in a ring bound by a line to each atom is turned as a centre's)
      const byLines = m.bonds.some((b) => ring.includes(b.a) !== ring.includes(b.b) && [b.a, b.b].includes(m.atoms[metal].id));
      // (nor is one of the edge that states the axis of the ring's bond to another, held by the groups beside it: turned over as an axis's is)
      if ((!byLines || senseDrawn(ring, m.atoms[metal].id, place, []) != null) && !statesAxis(m, ring)) for (const b of edges) if ((b.stereo === "up" || b.stereo === "down") && ofEdge(b)) out.set(b.id, { id: b.id, stereo: b.stereo, narrow: b.narrow });
      continue;
    }
    const mid = { x: ring.reduce((s, a) => s + at.get(a)!.x, 0) / ring.length, y: ring.reduce((s, a) => s + at.get(a)!.y, 0) / ring.length };
    // (how near each is as it lies: its depth, or, with none, its place along the line to the metal, which the ring is square to, from the
    //  edge drawn in front)
    const line = { x: m.atoms[metal].x - mid.x, y: m.atoms[metal].y - mid.y };
    const along = (a: number) => (at.get(a)!.x - mid.x) * line.x + (at.get(a)!.y - mid.y) * line.y;
    const toward = [...shown].reduce((s, a) => s + along(a), 0) > 0 === !!front ? 1 : -1;
    const deep = ring.every((a) => at.get(a)!.z != null) && ring.some((a) => Math.abs(at.get(a)!.z!) > 1e-6);
    // (a depth that says otherwise than the edge drawn is taken the other way: what the page shows is what is turned over)
    const way = depthAgainstEdge(ring, m.atoms[metal].id, (a) => at.get(a)!, edges) ? -1 : 1;
    const depth = (a: number) => (deep ? way * (at.get(a)!.z ?? 0) : toward * along(a));
    const least = 1e-3 * greatest(ring.map((a) => Math.abs(depth(a))));
    const nearAfter = (a: number) => depth(a) < -least;
    for (const b of edges) {
      const [p, q] = [nearAfter(b.a), nearAfter(b.b)];
      const next: Partial<Pick<Bond, "display" | "narrow">> = p && q ? { display: "bold" } : p !== q ? { display: "wedge", narrow: p ? b.b : b.a } : { display: undefined };
      const wedged = b.stereo && b.stereo !== "none" && ofEdge(b);
      out.set(b.id, { id: b.id, narrow: undefined, ...(wedged ? { stereo: "none" as const } : {}), ...next });
    }
  }
  return [...out.values()];
}
