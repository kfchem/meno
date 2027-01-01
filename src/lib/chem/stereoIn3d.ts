/**
 * Which stereoisomer a molecule in 3D is, by Meno's own reading of where its atoms are (docs/WORKFLOWS-FOUNDATION.md, *The entry*): what of
 * it could be otherwise (`elements`), each given by its places or not, and one key, which two of the same atoms and bonds share exactly
 * where they are one stereoisomer - whatever order their atoms are in, however they stand, whichever conformer they are, and whichever
 * mesomer of an ion each one's bond lengths are nearest (`ordersLeftOut`).
 *
 * Read as a drawing of it is (./drawingFrom3d): its centres, those of three bonds and a lone pair among them, its double bonds, its allenes
 * and longer cumulenes; and, which a drawing does not say,
 *
 * - a helicene of six rings or more, by the way its inner rim climbs, and a trans double bond in a ring of eight, by the side its chain
 *   passes on. (E)-Cyclononene, [5]helicene and 1,1'-binaphthyl turn over at room temperature or little above: one compound each;
 * - round a metal and round an atom of five or six bonds, how its donors stand (./arrangement), and the face of a ring or chain it is on,
 *   where the two differ (./heldIn3d `facesOf`): a ferrocene with two different groups on one ring is one of two.
 *
 * Which way the two ends of a single bond are turned, a biaryl's or an anilide's, is read only where the drawing it was made from states that
 * axis (`stated`): its places alone state none, for every biaryl is twisted in 3D, and whether its two hands keep apart is not worked out. BINOL drawn flat is one compound
 * in every conformer; drawn with its axis, one of two.
 *
 * A side that moves with a hydrogen, an amidine's, is none. Where its places do not show one of them clearly, that one is said not to be
 * given: never guessed. Refused, saying why, where the orders of its bonds are not known and one of them may be a double bond with sides.
 * Pure: no plugin, no page.
 */
import { arrangementDecides, arrangementKey, arrangementsIn3d, shapedIn3d } from "./arrangement";
import { drawingFrom3d, type SolidAtom, type SolidBond } from "./drawingFrom3d";
import { hydrogensFolded, identity, identityKey, type IdentityInput } from "./identity";
import { plainHydrogenAtoms } from "./perception/fold";
import { inSmallRing } from "./perception/stereo/candidates";
import { clearTurnAt, type Place } from "./perception/stereo/from3d";
import { signedVolume } from "./perception/stereo/geometry";
import type { Axial } from "./perception/stereo/types";
import { unreadHands } from "./unreadHands";

/** One such element, as an entry keeps it (lib/entry `StereoElement`): its atoms by the molecule's own numbers. */
export type ElementIn3d = { kind: "centre" | "double" | "axis" | "cumulene" | "other"; atoms: number[]; specified: boolean };
export type StereoIn3d = { elements: ElementIn3d[]; key: string } | { error: string };

export const ORDERS_NOT_KNOWN = "The orders of its bonds are not known, and one of them may be a double bond with two sides";

/** The atoms two rings share on the inner rim of a helicene that keeps its hand: five, of six rings (its hands change places over some 36 kcal/mol; those of five rings, over some 24). */
const RIM = 5;
/** The largest ring whose trans double bond keeps its hand: trans-cyclooctene's hands change places over some 36 kcal/mol, trans-cyclononene's over some 20. */
const TRANS_RING = 8;

/** `stated`: the single bonds the drawing it was made from states an axis at, each by its two atoms' numbers here. */
export function stereoIn3d(atoms: readonly SolidAtom[], bonds: readonly SolidBond[], xyz: readonly number[], stated: readonly (readonly [number, number])[] = []): StereoIn3d {
  const d = drawingFrom3d(atoms, bonds, xyz);
  const moving = new Set(d.standing);
  const standing: IdentityInput = { ...d.input, bonds: d.input.bonds.map((b, k) => (moving.has(k) ? { ...b, stereo: undefined } : b)) };
  // (a hydrogen drawn to say such a side is counted on its atom again)
  const plain = plainHydrogenAtoms(standing);
  const from = d.atoms.flatMap((a, k) => (plain[k] ? [] : [a.from]));
  const input = hydrogensFolded(standing) as IdentityInput;
  const places = from.map((i): Place => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]]);
  if (d.ordersUnknown && mayBeDouble(input, places)) return { error: ORDERS_NOT_KNOWN };

  const joined = ordersLeftOut(input);
  const hands = handsHeld(input, places);
  const [own, runs] = [input.axes ?? [], input.cumulated ?? []];
  const at = new Map(from.map((i, k) => [i, k]));
  const turned = axesTurned(input, places, stated.map(([a, b]) => [at.get(a) ?? -1, at.get(b) ?? -1] as const));
  const key = identityKey({ ...joined, axes: [...own, ...turned.map((x) => x.axis), ...hands] });
  const faces = d.unsaid.faces.map((x) => ({ metal: at.get(d.atoms[x.metal].from)!, atoms: x.atoms.map((k) => at.get(d.atoms[k].from)!) }));
  const charge = input.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0);
  const metals = arrangementKey(atoms, bonds, xyz);
  const arranged = metals == null ? [] : arrangementsIn3d(atoms, bonds, xyz);
  const { shaped, unread } = metals == null ? { shaped: [], unread: [] } : shapedIn3d(atoms, bonds, xyz, arranged);
  // (a centre whose donors' places do not show how they stand, where that could be another compound: arrangementKey says so)
  const open = metals?.includes("|not read at ") ? unread : [];

  const of = (kind: ElementIn3d["kind"], specified: boolean) => (ks: readonly number[]): ElementIn3d => ({ kind, atoms: [...ks], specified });
  const named = (ks: readonly number[]) => ks.map((k) => from[k]);
  return {
    elements: [
      ...input.atoms.flatMap((a, k) => (a.tetra ? [of("centre", true)([from[k]])] : [])),
      ...d.unread.centres.map((i) => of("centre", false)([i])),
      ...input.bonds.flatMap((b) => (b.stereo ? [of("double", true)(named([b.a, b.b]))] : [])),
      ...d.unread.doubles.map(of("double", false)),
      ...own.map((x) => of("axis", true)(named(x.atoms))),
      ...d.unread.axes.map(of("axis", false)),
      ...turned.map((x) => of("axis", x.clear)(named(x.axis.atoms))),
      ...hands.map((x) => of("other", true)(named(x.atoms))),
      ...runs.map((x) => of("cumulene", true)(named(x.atoms))),
      ...[...new Set([...arranged, ...shaped].map((x) => x.metal))].filter((m) => !open.includes(m)).map((m) => of("other", true)([m])),
      ...open.map((m) => of("other", false)([m])),
      ...faces.map((x) => of("other", true)(named(x.atoms))),
    ],
    key: `${key}${faces.length ? `|f${facedKey(joined, places, faces)}` : ""}${charge ? `|q${charge}` : ""}`,
  };
}

/**
 * What decides which stereoisomer a molecule in 3D is and a toolkit's key may hold nothing of, unsaid: an axis - of a single bond, where the
 * drawing states it (`stated`), and an allene's - a longer cumulene, a metal's arrangement where another is another compound
 * (./arrangement `arrangementDecides`), the hand of a helicene or of a trans double bond in a ring of eight, and the face of a ring a metal
 * is on. Only which of them it has: a plugin asked which stereoisomer it is that does not name one of these has not told it.
 */
export function oftenUntold(...[atoms, bonds, xyz, stated]: Parameters<typeof stereoIn3d>): ElementIn3d[] {
  const read = stereoIn3d(atoms, bonds, xyz, stated);
  const named = "error" in read ? [] : read.elements.filter((el) => el.kind === "axis" || el.kind === "cumulene" || (el.kind === "other" && el.atoms.length > 1));
  return [...named, ...arrangementDecides(atoms, bonds, xyz).map((m): ElementIn3d => ({ kind: "other", atoms: [m], specified: true }))];
}

/**
 * `input` as its key is made of it: its atoms and their hydrogens, how they are joined, and its configuration, but not the orders of its
 * bonds nor which of its atoms has a charge. Where a file gives neither, they are read from each geometry's own bond lengths, and an ion
 * whose charge several atoms share - a guanidinium, an imidazolium, a tetrazolate - reads as one mesomer in one conformer and as another in
 * the next: one compound all the same. An order stays where it holds a configuration: at a double bond with sides, and in an allene.
 */
function ordersLeftOut(input: IdentityInput): IdentityInput {
  const doubles = input.atoms.map(() => 0);
  for (const { a, b, order } of input.bonds) if (order === 2 && input.atoms[a].el === "C" && input.atoms[b].el === "C") for (const i of [a, b]) doubles[i]++;
  return {
    ...input,
    atoms: input.atoms.map(({ charge: _charge, radical: _radical, ...a }) => a),
    bonds: input.bonds.map((b) => (b.stereo || doubles[b.a] > 1 || doubles[b.b] > 1 ? b : { ...b, order: 1 })),
  };
}

/**
 * The axes at the single bonds of `stated`, each with the way its places turn it - `clear` false where its two ends lie too near one plane to
 * show it, the sense then no answer - where one way is another molecule than the other.
 */
function axesTurned(input: IdentityInput, places: readonly Place[], stated: readonly (readonly [number, number])[]): { axis: Axial; clear: boolean }[] {
  const near = aroundIn(input);
  const found = stated.flatMap(([a, b]): { axis: Axial; clear: boolean }[] => {
    if (!input.bonds.some((x) => x.order === 1 && ((x.a === a && x.b === b) || (x.a === b && x.b === a)))) return [];
    const [p, q] = [near[a].find((x) => x !== b), near[b].find((x) => x !== a)];
    if (p == null || q == null) return [];
    const { sense } = clearTurnAt(places[a], places[b], places[p], places[q]);
    return [{ axis: { atoms: [a, b], refs: [p, q], sense: sense || 1 }, clear: sense !== 0 }];
  });
  const text = (over: number) => identityKey({ ...input, axes: [...(input.axes ?? []), ...found.map(({ axis }, k) => (k === over ? { ...axis, sense: axis.sense > 0 ? (-1 as const) : (1 as const) } : axis))] });
  const as = found.length ? text(-1) : "";
  return found.filter((_, k) => text(k) !== as);
}

/** The hands its shape keeps besides (./unreadHands), each as an axis with its sense: a long helicene's, across the bonds of its inner rim, and a small ring's trans double bond's. */
function handsHeld(input: IdentityInput, places: readonly Place[]): Axial[] {
  const near = aroundIn(input);
  const trans = input.atoms.map(() => -1);
  for (const b of input.bonds) if (b.order === 2 && b.stereo) [trans[b.a], trans[b.b]] = [b.b, b.a];
  const out: Axial[] = [];
  for (const h of unreadHands(near, input.atoms.map((a) => a.el), places, trans)) {
    if (!h.sense || h.kind !== "helicene" || h.atoms.length < RIM) continue;
    for (let k = 1; k + 2 < h.atoms.length; k++) out.push({ atoms: [h.atoms[k], h.atoms[k + 1]], refs: [h.atoms[k - 1], h.atoms[k + 2]], sense: h.sense });
  }
  // (a trans double bond in a ring of eight: which way the ring goes round it)
  input.bonds.forEach((b) => {
    if (b.order !== 2 || !b.stereo) return;
    for (const p of near[b.a]) for (const q of near[b.b]) {
      if (p === b.b || q === b.a || steps(near, p, q, [b.a, b.b]) !== TRANS_RING - 3) continue;
      const { cis } = clearTurnAt(places[b.a], places[b.b], places[p], places[q]);
      const { sense } = clearTurnAt(places[b.a], places[b.b], places[p], places[q], 0.1);
      if (cis === false && sense) out.push({ atoms: [b.a, b.b], refs: [p, q], sense });
    }
  });
  return out;
}

/** The key of its centres and of the faces its metals are on, as one: each atom of such a ring or chain a centre, the metal its fourth neighbour. Its bonds all single, for a double bond's end is no centre. */
function facedKey(input: IdentityInput, places: readonly Place[], faces: readonly { metal: number; atoms: readonly number[] }[]): string {
  const near = aroundIn(input);
  const metals = new Set(faces.map((x) => x.metal));
  const seen = new Map(faces.flatMap(({ metal, atoms }) => atoms.flatMap((c) => {
    const [p, q, r = -1] = near[c].filter((x) => !metals.has(x));
    if (q == null) return [];
    const to = (x: number) => places[x].map((v, k) => v - places[c][k]) as unknown as Place;
    return [[c, { neighbours: [p, q, r, metal], volume: signedVolume(to(p), to(q), to(metal)) > 0 ? (1 as const) : (-1 as const) }] as const];
  })));
  return identityKey({ atoms: input.atoms.map((a, i) => (seen.has(i) ? { ...a, tetra: seen.get(i)! } : a)), bonds: input.bonds.map((b) => ({ a: b.a, b: b.b, order: 1 })) });
}

/** Each atom's neighbours. */
function aroundIn(input: IdentityInput): number[][] {
  const near: number[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  return near;
}

/** The fewest bonds from one atom to another through none of `not`. */
function steps(near: readonly (readonly number[])[], from: number, to: number, not: readonly number[]): number {
  const far = new Map([[from, 0], ...not.map((i) => [i, -1] as const)]);
  const walk = [from];
  for (const i of walk) for (const j of near[i]) if (!far.has(j)) { far.set(j, far.get(i)! + 1); walk.push(j); }
  return far.get(to) ?? Infinity;
}

/** Whether a bond of a molecule whose orders are not known stands as a double bond with two sides may: two flat ends in one plane, in no small ring, the one side another compound than the other. */
function mayBeDouble(input: IdentityInput, places: readonly Place[]): boolean {
  const near = aroundIn(input);
  const bare = (i: number) => near[i].length + (input.atoms[i].hs ?? 0) <= 3 && near[i].length > 1 && ["C", "N"].includes(input.atoms[i].el);
  return input.bonds.some((b, k) => {
    if (!bare(b.a) || !bare(b.b) || inSmallRing(input, k)) return false;
    const refs: [number, number] = [near[b.a].find((x) => x !== b.b)!, near[b.b].find((x) => x !== b.a)!];
    if (clearTurnAt(places[b.a], places[b.b], places[refs[0]], places[refs[1]]).cis == null) return false;
    const side = (cis: boolean) => identity({ ...input, bonds: input.bonds.map((x, j) => (j === k ? { ...x, order: 2, stereo: { refs, cis } } : x)) }).text;
    return side(true) !== side(false);
  });
}
