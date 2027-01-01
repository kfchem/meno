/**
 * Of two enantiomers, which one the page makes, and which it gives as the
 * other's mirror image (docs/WORKSPACE.md, *3D structures*): so that a
 * structure and its mirror image, drawn apart or asked for apart, come to
 * the page with the same conformers - each the other's reflection - and the
 * same shares. Which is made is Meno's choice, not the plugin's (the plugin
 * boundary, 2026-10-31): the one whose identity with its configuration
 * (lib/chem/identity) comes first - a choice either way would be as right,
 * this one fixed so that a pair is always made alike. The other is made as
 * that one's mirror image: its drawing's wedges turned over and its chosen
 * configuration turned with them, made by the plugin as asked, and each
 * conformer reflected through a plane - every x turned - and its R and S
 * turned.
 */
import { pairingIn3d, pairsOf } from "../../../../lib/chem/arrangement";
import { identityKey, tellingTogether, type IdentityInput } from "../../../../lib/chem/identity";
import { identitiesAsked } from "./identityOff";
import type { IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { readIn } from "./drawing";
import type { Conformers } from "../../../../lib/roles/client";
import type { WriterModel } from "../../../../lib/chem/molWriter";
import type { Model } from "../store/types";
import { arrangementMarked } from "../utils/arrangement";
import { facesShown } from "./facesDrawn";
import { identityInputOf } from "./identityOf";
import { placesSaid, type StructurePlace } from "./placesSaid";
import { senseAt } from "../../../../lib/chem/perception/stereo/from3d";
import { inSmallRing } from "../../../../lib/chem/perception/stereo/candidates";
import { movingCN } from "../../../../lib/chem/perception/stereo/movingCN";
import { symmetryOrbits } from "../../../../lib/layout/canonical";
import { axisHeld, elementsAsked, placeOf, runHeld, type AskedElement } from "./heldAsAsked";

/** A drawing seen in a mirror: each wedge turned over (up for down), each depth turned (a cage drawn in perspective). */
export function mirroredPart<M extends WriterModel>(part: M): M {
  return {
    ...part,
    atoms: part.atoms.map((a) => (a.z != null ? { ...a, z: -a.z } : a)),
    bonds: part.bonds.map((b) => (b.stereo === "up" ? { ...b, stereo: "down" as const } : b.stereo === "down" ? { ...b, stereo: "up" as const } : b)),
  };
}

/** A configuration seen in a mirror: each centre's sense turned; a double bond's cis or trans as it is. */
export function mirroredConfiguration<C extends IsomerConfiguration>(c: C): C {
  return { ...c, centres: c.centres.map((x) => ({ ...x, sense: x.sense > 0 ? -1 : 1 })) };
}

/**
 * Of a structure drawn (`part`, as its block is written: its atoms in
 * order, every one an element) and one of its stereoisomers (`isomer`: the
 * configuration chosen of what it leaves open), whether the page makes it
 * itself or as its mirror image's reflection: `mirror` where its mirror
 * image's identity comes first. Itself where they are one (no stereo, a
 * meso form), or where the drawing cannot be read whole - a wedge it does
 * not read, a label written out, a ring bound to a metal through a star, or
 * with its metal on one of two unlike faces, which no wedge says (chem/facesMade) -
 * so that nothing is taken for a mirror image that is not one; nor where the two identities did not come.
 */
export async function madeAs(part: Model, isomer: IsomerConfiguration): Promise<"itself" | "mirror"> {
  if (part.atoms.map(readIn(part)).some((el) => !isElementSymbol(el)) || part.bonds.some((b) => b.endpoints?.length)) return "itself";
  const { input, unread } = identityInputOf(part);
  if (unread.length || facesShown(part).length) return "itself";
  const own = withConfiguration(input, isomer);
  if (!own) return "itself";
  // (the two identities worked out off the drawing thread - chem/identityOff)
  const [text, mirror] = await identitiesAsked([own, turned(own)]);
  return !text.late && !mirror.late && mirror.text < text.text ? "mirror" : "itself";
}

/** `input` with `isomer`'s centres and double bonds given their configurations - none where one names an atom or bond it does not have. */
export function withConfiguration(input: IdentityInput, isomer: IsomerConfiguration): IdentityInput | null {
  const atoms = input.atoms.map((a) => ({ ...a }));
  for (const c of isomer.centres) {
    const a = atoms[c.atom];
    if (!a) return null;
    // (an H not drawn as an atom the fourth, last: the sense is the first three's)
    const neighbours = c.neighbours.length === 3 && (a.hs ?? 0) === 1 ? [...c.neighbours, -1] : [...c.neighbours];
    atoms[c.atom] = { ...a, tetra: { neighbours, volume: c.sense } };
  }
  const bonds = input.bonds.map((b) => ({ ...b }));
  for (const d of isomer.doubles) {
    const b = bonds[d.bond];
    if (!b) return null;
    const bondedTo = (x: number, end: number) => input.bonds.some((o) => (o.a === x && o.b === end) || (o.b === x && o.a === end));
    const [p, q] = d.ends;
    const refs: [number, number] | null = bondedTo(p, b.a) && bondedTo(q, b.b) ? [p, q] : bondedTo(q, b.a) && bondedTo(p, b.b) ? [q, p] : null;
    if (!refs) return null;
    bonds[d.bond] = { ...b, stereo: { refs, cis: d.cis } };
  }
  return { ...input, atoms, bonds };
}

/** `input` seen in a mirror: each centre's sense and each axis's turned. */
function turned(input: IdentityInput): IdentityInput {
  return {
    ...input,
    atoms: input.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: a.tetra.volume > 0 ? -1 : 1 } } : a)),
    ...(input.axes ? { axes: input.axes.map((x) => ({ ...x, sense: x.sense > 0 ? -1 : 1 })) } : {}),
  };
}

/** A SMILES seen in a mirror: each @ and @@ turned (a SMILES of the mirror image, not written as any toolkit would write it). */
const turnedSmiles = (s: string) => s.replace(/@@|@/g, (m) => (m === "@@" ? "@" : "@@"));

/**
 * Conformers made of a stereoisomer's mirror image, given as the
 * stereoisomer's own: each frame reflected through the plane x = 0 - their
 * R and S read from it after (chem/openStereo `withOwnCip`).
 */
export function reflectedConformers<C extends Omit<Conformers, "chosen">>(c: C): C {
  return {
    ...c,
    frames: c.frames.map((f) => f.map((v, k) => (k % 3 === 0 ? -v : v))),
    smiles: turnedSmiles(c.smiles),
  };
}

/**
 * Whether conformers have every configuration a stereoisomer asks for - its
 * chosen centres and double bonds (`isomer`), and those its drawing shows
 * (`drawn`, identity's input of it) - in every frame: a centre's the sign
 * of the volume its first three neighbours span, a double bond's cis or
 * trans by the side of its line an atom on each end stands
 * (lib/chem/perception/stereo/from3d `senseAt`, `cisAt`). A conformer that has not
 * (a reflection that did not give the stereoisomer after all) says it is
 * to be made itself.
 */
export function hasConfiguration(c: Pick<Conformers, "frames">, part: Model, isomer: IsomerConfiguration): boolean {
  const missed = notKept(c, part, isomer);
  return missed != null && !missed.length;
}

/**
 * Where conformers do not have a configuration a stereoisomer asks for, or its drawing shows (`hasConfiguration`), in any frame:
 * each such centre by its atom, and each double bond, axis and run by its two ends, their places in the drawing (said in words by
 * chem/placesSaid) - none where every one is kept; null where `isomer` names an atom or a bond the structure has not. So what was
 * asked and not made in 3D is said, never passed by: a bridgehead N whose given sense the toolkit drops (Troeger's base's).
 */
export function notKept(c: Pick<Conformers, "frames">, part: Model, isomer: IsomerConfiguration): StructurePlace[] | null {
  return elementsOf(part, isomer)?.flatMap((x) => (c.frames.every((f) => x.held(f)) ? [] : [x.place])) ?? null;
}

/**
 * All that is asked of the conformers of a stereoisomer drawn as `part` (chem/heldAsAsked `elementsAsked`), its atoms by their place in the
 * drawing; null where `isomer` names an atom or a bond the structure has not. A wedge at a centre that is none - two methyls of one carbon,
 * one on a wedge and one on a hash, a cyclohexanol's OH - asks nothing: either way round is the same molecule (`tellsNothing`).
 */
export function elementsOf(part: Model, isomer: IsomerConfiguration): AskedElement[] | null {
  const own = withConfiguration(identityInputOf(part).input, isomer);
  if (!own) return null;
  // (with the axes and runs chosen of it, which tell the two sides of a centre between them apart)
  const none = tellsNothing({ ...own, axes: [...(own.axes ?? []), ...(isomer.axes ?? [])], cumulated: [...(own.cumulated ?? []), ...(isomer.cumulated ?? [])] });
  return elementsAsked(none.size ? { ...own, atoms: own.atoms.map((a, i) => (none.has(i) ? { ...a, tetra: undefined } : a)) } : own, isomer);
}

/**
 * The centres of `own` given a configuration that says nothing, by place: two of their neighbours alike, and the structure's identity the same
 * without it - and without those of all the others that are so (lib/chem/identity `tellingTogether`).
 */
function tellsNothing(own: IdentityInput): Set<number> {
  const out = new Set<number>();
  if (!own.atoms.some((a) => a.tetra)) return out;
  // (alike by constitution: the configuration itself told one from the other)
  const { orbit } = symmetryOrbits({ atoms: own.atoms.map((a) => ({ ...a, tetra: undefined })), bonds: own.bonds.map((b) => ({ ...b, stereo: undefined })) });
  const alike = own.atoms.flatMap((a, i) => (a.tetra && new Set(a.tetra.neighbours.map((n) => (n < 0 ? -1 : orbit[n]))).size < a.tetra.neighbours.length ? [i] : []));
  if (!alike.length) return out;
  try {
    const key = identityKey(own);
    for (const i of alike) if (identityKey({ ...own, atoms: own.atoms.map((a, k) => (k === i ? { ...a, tetra: undefined } : a)) }) === key) out.add(i);
  } catch {
    // (an identity that cannot be worked out tells of none: every centre is asked, as drawn)
  }
  for (const i of tellingTogether(own, [...out])) out.delete(i);
  return out;
}

/**
 * The metals (`arrangedCentre`) whose donors conformers do not have across from each other as their drawing gives them, in any frame
 * (`otherwise`), and those of which it says nobody gave which are (`open`: utils/arrangement) - what was made is one of the ways they can
 * be, and nobody's choice. By their places in the drawing.
 */
export function arrangementsMade(c: Pick<Conformers, "frames">, part: Model): { otherwise: number[]; open: number[] } {
  const { input } = identityInputOf(part);
  const said = (pairs: readonly (readonly [number, number])[]) => pairs.map(([p, q]) => (p < q ? `${p}-${q}` : `${q}-${p}`)).sort().join(" ");
  const kept = (f: number[], x: { metal: number; pairs: readonly (readonly [number, number])[] }) => {
    const donors = x.pairs.flat();
    const partner = pairingIn3d(placeOf(f, x.metal), donors.map((i) => placeOf(f, i)));
    return !!partner && said(pairsOf(donors, partner)) === said(x.pairs);
  };
  return {
    otherwise: (input.arrangements ?? []).filter((x) => !c.frames.every((f) => kept(f, x))).map((x) => x.metal),
    open: part.atoms.flatMap((a, i) => (arrangementMarked(a, part.atoms, part.bonds) ? [i] : [])),
  };
}

/**
 * The C=N of `part` that are asked about nowhere, their E and Z being none of their own (perception/stereo/movingCN: an imine's N-H, an
 * amidine's), and that the drawing gives no side of - its H not drawn, or drawn in line: what is made in 3D stands on one side all the
 * same, and nobody chose it. By their two atoms' places in the drawing; none in a small ring, nor with two groups alike at an end.
 */
export function sidesNotGiven(part: Model): [number, number][] {
  const { input } = identityInputOf(part);
  const hs = (i: number) => input.atoms[i].hs ?? 0;
  let orbit: number[] | null = null;
  const twoSided = (end: number, other: number) => {
    const on = input.bonds.flatMap((b) => (b.a === end && b.b !== other ? [b.b] : b.b === end && b.a !== other ? [b.a] : []));
    if (on.length === 2) {
      orbit ??= symmetryOrbits(input).orbit;
      return orbit[on[0]] !== orbit[on[1]];
    }
    return on.length + hs(end) > 0 && hs(end) < 2;
  };
  return [...movingCN(input.atoms, input.bonds).keys()].flatMap((k): [number, number][] => {
    const { a, b, stereo } = input.bonds[k];
    return stereo || inSmallRing(input, k) || !twoSided(a, b) || !twoSided(b, a) ? [] : [[a, b]];
  });
}

/**
 * Of conformers made of a stereoisomer that gives an axis, an odd run, or a centre of three bonds and a lone pair its configuration -
 * an axis's and a run's Meno's own, never the plugin's to give; a cage's bridgehead N's or a ring's N the toolkit's embedding does not
 * hold, Troeger's base's - those whose frames have it, each frame kept or not with its
 * energies, and how many were set aside and where, said; null where none has it: that stereoisomer cannot be made in 3D (Troeger's
 * base given in,out never comes back so). `c` itself where it gives none. A centre of three is only ever one the candidates hold, so an
 * amine's N, which inverts, is never one (the chemistry check's ruling). `part`, where given, numbers the atoms
 * said in its own order, a haptic bond's star left out (chem/placesSaid).
 */
export function bySense<T extends Pick<Conformers, "frames" | "energies" | "modelEnergies" | "how">>(c: T, isomer: IsomerConfiguration, part?: Model): T | null {
  const pyramids = isomer.centres.filter((x) => x.neighbours.length === 3);
  if (!isomer.axes?.length && !isomer.cumulated?.length && !pyramids.length) return c;
  const pyramidHeld = (f: readonly number[], x: (typeof pyramids)[number]) =>
    senseAt(placeOf(f, x.atom), [placeOf(f, x.neighbours[0]), placeOf(f, x.neighbours[1]), placeOf(f, x.neighbours[2])]) === x.sense;
  const turned = c.frames.map((f) => (isomer.axes ?? []).every((x) => axisHeld(f, x)) && (isomer.cumulated ?? []).every((x) => runHeld(f, x)));
  const pyramided = c.frames.map((f) => pyramids.every((x) => pyramidHeld(f, x)));
  const keep = c.frames.map((_, k) => turned[k] && pyramided[k]);
  const kept = keep.filter(Boolean).length;
  if (!kept) return null;
  const pick = <V,>(xs: readonly V[] | undefined) => xs && xs.filter((_, k) => keep[k]);
  const offTurned = turned.filter((t) => !t).length;
  const offPyramid = c.frames.filter((_, k) => turned[k] && !pyramided[k]).length;
  const at = pyramids.filter((x) => c.frames.some((f) => !pyramidHeld(f, x))).map((x): StructurePlace => ({ of: "atom", atoms: [x.atom] }));
  return {
    ...c,
    frames: pick(c.frames)!,
    ...(c.energies ? { energies: pick(c.energies) } : {}),
    ...(c.modelEnergies ? { modelEnergies: pick(c.modelEnergies) } : {}),
    how: [
      ...(c.how ?? []),
      ...(offTurned ? [{ label: "Stereo", text: `${offTurned} of ${c.frames.length} embedded with the other configuration at its axis or run: set aside` }] : []),
      ...(offPyramid ? [{ label: "Stereo", text: `${offPyramid} of ${c.frames.length} came out as the mirror form at ${placesSaid(at, part)}: set aside` }] : []),
    ],
  };
}
