import { layout2D, type Layout2D } from "../layout/engine";
import { key, perceive, type LayoutInput } from "../layout/perceive";
import { placeStereo } from "../layout/stereo";
import { contractGraph, contractionTrials, hiddenIn, type Contraction } from "./contract";
import type { GroupStructure } from "./ligands";
import { kekuleOrders } from "./kekulize";
import type { Labelled } from "./labelOnBonds";
import { placedBetween } from "./labelBetween";
import { drawnAsSaid, labelRead, placedFrom, waysOf, type WayOut } from "./labelRead";
import type { AbbreviationStructure } from "./molecule";
import { readSmiles, type SmilesAtom } from "./smiles";
import { movedAtom, movedBond } from "./structureBonds";

// (what reads a label and lays nothing out: ./labelRead)
export { drawnAsSaid, heldAsItLies, labelOnBonds, labelRead, standingBeside, unplacedAbbreviation, type WayOut } from "./labelRead";

/**
 * The atoms an abbreviation stands for, placed: laid out by Meno's own
 * engine, `bondLength` apart, and turned so that the bond into it runs on
 * from `neighbour` - where the atom it is bonded to is, from the label's
 * atom - through the label's atom, where its first attachment sits. Given
 * where each of two or more atoms it is bonded to is, all at that one atom
 * (an NMe in a chain, an NBoc in a ring), its own bonds there are set in
 * the widest opening between those, on its bisector, as a drawn
 * substituent's are (IUPAC GR-4.1.2).
 * Positions are from that atom (for one attached by nothing - a reagent, a
 * complex - from the middle of the whole), as an abbreviation from a file
 * has them. A pi system's star is set at its centre; a stereocentre is
 * drawn as Clean-up draws it, by the same engine. Nothing, for a label Meno
 * does not know.
 *
 * What the bonds out are counts too: the CH of CHPh has its one H on a
 * double bond, on a single one and between two (`drawnAsSaid`).
 *
 * `laid`: the engine's layout of it bonded to nothing (`aloneInput`), where
 * that was made off this thread; else made here.
 */
export function placedAbbreviation(
  label: Labelled,
  neighbour: WayOut | readonly WayOut[] | null,
  bondLength: number,
  goesOn = true,
  laid?: Layout2D,
): AbbreviationStructure | null {
  const s = labelRead(label, waysOf(neighbour));
  // (one compound of several metals whose formula does not say what holds them: words, never drawn as so many compounds)
  return s && !s.untold ? placedStructure(s, neighbour, bondLength, goesOn, laid) : null;
}

/**
 * A structure laid out as `placedAbbreviation` lays out an abbreviation's: as the molecule it is part of, Clean-up's drawing of
 * that molecule. Its bond out goes on into more of it (`goesOn`, a group on a skeleton: a tert-butyl's methyls fanned away from
 * the skeleton as a trident), or to an atom bonded to nothing else (a tert-butyl on the O of tert-butanol: four ends, the
 * molecule's upright cross). Given no neighbour at all - an empty list: a label bonded to nothing, drawn out as the molecule it
 * makes with an H where it would be attached - no room is kept for a bond out that is not there (a tert-butyl alone is
 * isobutane, three methyls 120 degrees apart). Given none said (`null`: a group pictured by itself), its bond out goes on.
 *
 * A stereocentre it is attached by has that carbon for its neighbour outside, and the H that stands there where it is bonded to
 * nothing (*[C@H](C)CC alone is butane: no centre). Bonded to several atoms at that one, it states nothing there: which of them
 * its SMILES's "*" was, nothing says.
 */
export function placedStructure(given: GroupStructure, neighbour: WayOut | readonly WayOut[] | null, bondLength: number, goesOn = true, laid?: Layout2D): AbbreviationStructure {
  const said = drawnAsSaid(given, waysOf(neighbour));
  // (a piece of a chain, from the one of its two neighbours to the other: ./labelBetween)
  const ways = waysOf(neighbour);
  if (given.chain && ways.length === 2) {
    const laid = placedBetween({ ...given, chain: given.chain }, ways[0], ways[1], bondLength);
    return {
      atoms: said.atoms.map(({ hs: _hs, tetra: _tetra, aromatic: _aromatic, cls: _cls, ...chem }, i) => ({ ...chem, ...laid[i] })),
      bonds: said.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order as 1 | 2 | 3 })),
      attach: said.attach,
    };
  }
  const out = Array.isArray(neighbour) && neighbour.length === 0 ? "none" : goesOn ? "on" : "end";
  // (the carbon `inputFor` puts after its atoms, an H, or no one atom)
  const outside = Array.isArray(neighbour) && neighbour.length > 1 ? undefined : out === "none" ? -1 : said.atoms.length;
  const { s, input } = askedOf(said, out, outside);
  return placedFrom(given, s, markedWithin(input, laid ?? layout2D(input), said.atoms.length), neighbour, bondLength);
}

/** A structure as it is drawn (`drawnAsSaid`), and what the engine is given for it. */
function askedOf(said: ReturnType<typeof drawnAsSaid>, out: "on" | "end" | "none", outside: number | undefined) {
  const s = { ...said, atoms: said.atoms.map((a) => movedAtom(a, (i) => i, outside)) };
  return { s, input: inputFor(s, out) };
}

/** What the engine is given for the molecule a label bonded to nothing stands for, as `placedAbbreviation` gives it: to be laid out off the drawing's thread, and given back to it as `laid`. */
export const aloneInput = (given: GroupStructure): LayoutInput => askedOf(drawnAsSaid(given, []), "none", -1).input;

/**
 * A group's layout with every wedge on a bond of its own. The bond out is the drawing's, not the group's - it may hold a wedge of the
 * atom at its other end - so a centre the engine marked on it, to `from`, is marked anew where it stands, on another of its bonds or on
 * an H drawn for it: a wedge left there would be on no bond of the group, and the centre would say nothing.
 */
function markedWithin(input: LayoutInput, laid: Layout2D, from: number): Layout2D {
  const at = laid.wedges.find((w) => w.to === from)?.from;
  const tetra = at == null ? undefined : input.atoms[at].tetra;
  if (at == null || !tetra) return laid;
  const wedges = laid.wedges.filter((w) => w.from !== at);
  const hydrogens = laid.hydrogens.filter((h) => h.on !== at);
  const pos = new Map(laid.x.map((x, i) => [i, { x, y: laid.y[i] }]));
  const anew = placeStereo(perceive(input), pos, new Map([[at, tetra]]), new Set([key(at, from)]), { stereo: { wedges, hydrogens } });
  return { ...laid, wedges: [...wedges, ...anew.wedges], hydrogens: [...hydrogens, ...anew.hydrogens] };
}

/**
 * A structure as the dictionary pictures it: laid out as `placedStructure`
 * lays it out - a whole molecule (a reagent, a complex) with the groups a
 * chemist would write by name written so, as Clean-up writes them
 * (./contract): Grubbs I's phosphines as PCy3, not at a stereocentre or an
 * axis. A group or a ligand, attached to something, is its own picture,
 * drawn out.
 */
export function picturedStructure(given: GroupStructure, bondLength: number): AbbreviationStructure {
  // (a ligand's own picture has a star where it is bound)
  const bound = given.atoms.some((a, i) => a.el === "*" && !given.haptic?.some((h) => h.star === i));
  if (given.attach.length || bound) return placedStructure(given, null, bondLength);
  // (a double bond's ends and refs too, as an axis's: its cis or trans never folded into a label)
  const keep = new Set([
    ...given.atoms.flatMap((a, i) => (a.tetra || a.isotope ? [i] : [])),
    ...(given.axes ?? []).flatMap((ax) => [...ax.atoms, ...ax.refs]),
    ...given.bonds.flatMap((b) => (b.cisTrans ? [b.a1, b.a2, ...b.cisTrans.refs.filter((r) => r >= 0)] : [])),
  ]);
  const trials = contractionTrials(contractGraph(given.atoms, given.bonds), keep);
  let best: { given: GroupStructure; s: ReturnType<typeof drawnAsSaid>; laid: Layout2D; hidden: number } | null = null;
  for (let trial = trials.next(); !trial.done; ) {
    const written = writtenShort(given, trial.value);
    const s = drawnAsSaid(written);
    const input = inputFor(s, "on");
    const laid = layout2D(input);
    const hidden = hiddenIn(input, laid);
    if (!best || hidden < best.hidden) best = { given: written, s, laid, hidden };
    trial = trials.next(hidden);
  }
  return placedFrom(best!.given, best!.s, best!.laid, null, bondLength);
}

/** A structure with these of its groups written as their labels: each one atom, where it was attached. */
function writtenShort(given: GroupStructure, cs: readonly Contraction[]): GroupStructure {
  if (!cs.length) return given;
  const groupOf = new Map<number, number>();
  cs.forEach((c, k) => c.atoms.forEach((a) => groupOf.set(a, k)));
  const label = new Map(cs.map((c) => [c.at, c.label]));
  const kept = given.atoms.map((_, i) => i).filter((i) => !groupOf.has(i) || label.has(i));
  const at = new Map(kept.map((i, k) => [i, k]));
  const to = (i: number) => at.get(i)!;
  return {
    atoms: kept.map((i): SmilesAtom => {
      if (label.has(i)) return { el: label.get(i)!, hs: 0 };
      return movedAtom(given.atoms[i], (n) => at.get(n));
    }),
    bonds: given.bonds
      .filter((b) => !(groupOf.has(b.a1) && groupOf.get(b.a1) === groupOf.get(b.a2)))
      .map((b) => movedBond(b, (i) => at.get(i))),
    attach: given.attach.map(to),
    ...(given.haptic ? { haptic: given.haptic.map((h) => ({ star: to(h.star), atoms: h.atoms.map(to) })) } : {}),
    ...(given.lends ? { lends: given.lends } : {}),
    ...(given.axes
      ? {
          axes: given.axes.map((ax) => ({
            ...ax,
            atoms: [to(ax.atoms[0]), to(ax.atoms[1])] as const,
            refs: [to(ax.refs[0]), to(ax.refs[1])] as const,
          })),
        }
      : {}),
    // (a donor written in its group's label is that label's atom: PCy3's P)
    ...(given.arrangements
      ? { arrangements: given.arrangements.filter((x) => [x.metal, ...x.pairs.flat()].every((i) => at.has(i))).map((x) => ({ metal: to(x.metal), pairs: x.pairs.map(([p, q]): [number, number] => [to(p), to(q)]) })) }
      : {}),
  };
}

/**
 * What the engine is given for a structure as a drawing shows it: its
 * atoms, their H and bonds, a carbon after them for its bond out where it
 * is attached - one the structure goes on through (`onward`), or an end
 * bonded to nothing else, as `out` says; none for a structure bonded to
 * nothing - and its axes.
 */
function inputFor(s: ReturnType<typeof drawnAsSaid>, out: "on" | "end" | "none"): LayoutInput {
  const bondOut = s.attach.length > 0 && out !== "none";
  const stars = new Map((s.haptic ?? []).map((h) => [h.star, h.atoms]));
  const head = s.attach[0] ?? 0;
  const from = s.atoms.length;
  // (a star given its pi system: the engine draws a ring of it face-on to
  // its metal, as Clean-up's does)
  return {
    atoms: [
      ...s.atoms.map((a, i) => ({
        el: a.el,
        ...(a.charge ? { charge: a.charge } : {}),
        hs: s.hs[i],
        ...(a.tetra ? { tetra: a.tetra } : {}),
        ...(stars.has(i) ? { pi: stars.get(i)! } : {}),
      })),
      // (the carbon for its bond out: the structure it goes on into, no end of it - or the end it is on)
      ...(out === "none" ? [] : [{ el: "C", ...(out === "on" ? { onward: true as const } : {}) }]),
    ],
    bonds: [
      // (a double bond's cis or trans, as the engine places a drawing's: a ref to the atom outside, the carbon for its bond out)
      ...s.bonds.map((b) => {
        const refs = b.cisTrans?.refs.map((r) => (r === -1 ? (bondOut ? from : null) : r));
        const stereo = b.cisTrans && refs && refs[0] != null && refs[1] != null ? { refs: [refs[0], refs[1]] as [number, number], cis: b.cisTrans.cis } : null;
        return { a: b.a1, b: b.a2, order: b.coordination ? 1 : b.order, ...(stereo ? { stereo } : {}) };
      }),
      ...(bondOut ? [{ a: from, b: head, order: 1 }] : []),
    ],
    ...(s.axes?.length ? { axes: s.axes } : {}),
    ...(s.arrangements?.length ? { arrangements: s.arrangements } : {}),
  };
}

/**
 * A structure in SMILES drawn out by Meno's own engine, `bondLength` apart -
 * an abbreviation's, its "*" where it is attached - for a picture of it, an
 * aromatic ring's bonds in Kekulé form: its centres wedged and its double
 * bonds cis or trans by what draws the group out on the page
 * (`placedStructure`), no wedge on the bond to its "*", as there none is on
 * the bond out. Null for SMILES that does not read.
 */
export function drawnSmiles(smiles: string, bondLength: number): AbbreviationStructure | null {
  let read: ReturnType<typeof readSmiles>;
  try {
    read = readSmiles(smiles);
  } catch {
    return null;
  }
  if (!read.atoms.length) return null;
  const orders = kekuleOrders(read.atoms, read.bonds);
  const atoms = read.atoms.map(({ aromatic: _aromatic, cls: _cls, ...a }) => a);
  const bonds = read.bonds.map((b, i) => ({ ...b, order: orders[i] as 1 | 2 | 3 }));
  // (the H of its centres alone, which a wedge may need: counted on every atom, they would turn the pictures of all the others)
  const s = { atoms, bonds, attach: [], hs: atoms.map((a, i) => (a.tetra ? read.hydrogens[i] : 0)), ...(read.axes?.length ? { axes: read.axes } : {}) };
  // (the "*" laid out as a carbon would be)
  const star = atoms.findIndex((a) => a.el === "*");
  const input = inputFor({ ...s, atoms: atoms.map((a) => (a.el === "*" ? { ...a, el: "C" } : a)) }, "none");
  const laid = layout2D(input);
  return placedFrom(s, s, star < 0 ? laid : markedWithin(input, laid, star), null, bondLength);
}
