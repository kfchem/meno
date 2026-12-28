import { layout2D, type Layout2D } from "../layout/engine";
import { key, perceive, type LayoutInput } from "../layout/perceive";
import { placeStereo } from "../layout/stereo";
import { bondsFromRight } from "../layout/names";
import { pairingDrawn, pairsDrawnAcross } from "./arrangement";
import { contractGraph, contractionTrials, hiddenIn, type Contraction } from "./contract";
import type { GroupStructure, StructureBond } from "./ligands";
import { kekuleOrders } from "./kekulize";
import { elementBeside, readAlone, readBetween, readOnBonds, type BondOut, type Labelled, type OnBonds } from "./labelOnBonds";
import { placedBetween } from "./labelBetween";
import { turnedOnBond } from "./labelTurned";
import { metal, takesPairGroup13 } from "./perception/elements";
import { implicitHydrogens, setValenceOrder, valenceOrder, type AbbreviationStructure, type AtomChem } from "./molecule";
import { LABEL_VALENCES, type ValenceBond } from "./perception/hydrogens";
import { readSmiles, type SmilesAtom } from "./smiles";
import { movedAtom, movedBond } from "./structureBonds";
import * as ownMath from "../ownMath";

type P = { x: number; y: number };

/** Where an atom a label is bonded to is, from the label's atom, the bond to it - a single one where none is said - and what it is. */
export type WayOut = P & BondOut;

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
 * The atoms and bonds an abbreviation stands for as `placedAbbreviation` gives them, but not laid out - every atom at the label's own -
 * for what counts a drawing and draws nothing: a large complex's formula (Pd(PPh3)4) takes the engine long, its atoms no time. The H the
 * engine would draw to carry a wedge is one of its atom's own here.
 */
export function unplacedAbbreviation(label: Labelled, neighbour: WayOut | readonly WayOut[] | null): AbbreviationStructure | null {
  const ways = waysOf(neighbour);
  const s = labelRead(label, ways);
  if (!s) return null;
  const said = drawnAsSaid(s, ways);
  const nowhere = said.atoms.map(() => 0);
  return placedFrom(s, said, { x: nowhere, y: [...nowhere], depth: [], solid: [], bold: [], hydrogens: [], wedges: [], dashed: [], toward: [] }, neighbour, 1);
}

/**
 * The group a label drawn on these bonds stands for (./labelOnBonds): as it
 * is written, or, read outward from a bond on its right - PhHC, BocN,
 * MeO2C - the group written the other way round. Only there: its bonded atom
 * is the symbol at the bond's end (IUPAC GR-2.1.6), and NCO right of its
 * bond is no cyanate. Between two atoms, a piece of a chain by both its ends
 * (OCH2O). On no bond, what the label stands for alone. Null for
 * a label that says nothing there: a CHOH alone, whose two bonds are gone.
 */
export function labelRead(label: Labelled, ways: readonly WayOut[]): GroupStructure | null {
  return ways.length ? (labelOnBonds(label, ways)?.s ?? null) : readAlone(label);
}

/** A label drawn on these bonds, with how many it takes (`labelRead`); null for one on none, or that says nothing on them. */
export function labelOnBonds(label: Labelled, ways: readonly WayOut[]): OnBonds | null {
  if (!ways.length) return null;
  // (the one test of a label's side, the page's names' and the figure reader's)
  const read = readOnBonds(label, ways) ?? readBetween(label, ways);
  if (read || !bondsFromRight(ways)) return read;
  // (turned round only into the same group: ./labelTurned)
  for (const el of turnedOnBond(typeof label === "string" ? label : label.el)) {
    const turned = readOnBonds(typeof label === "string" ? el : { ...label, el }, ways);
    if (turned) return turned;
  }
  return null;
}

/** The ways out of a label, one, several or none. */
const waysOf = (neighbour: WayOut | readonly WayOut[] | null): readonly WayOut[] => (Array.isArray(neighbour) ? neighbour : neighbour ? [neighbour as WayOut] : []);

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

/** The metals of `s` whose donors lie across from each other, laid out so, as its name says (`GroupStructure.arrangements`): one drawn otherwise is not among them. */
function arrangedAsSaid(s: GroupStructure, laid: Layout2D): number[] {
  return (s.arrangements ?? []).flatMap(({ metal: at, pairs }) => {
    const donors = pairs.flat();
    const angle = donors.map((d) => ownMath.atan2(laid.y[d] - laid.y[at], laid.x[d] - laid.x[at]));
    const partner = pairingDrawn(angle);
    // (the donors pair by pair in `donors`: each one's partner the other of its two)
    return partner?.every((j, i) => j === (i ^ 1)) && pairsDrawnAcross(angle, partner) ? [at] : [];
  });
}

/**
 * `laid` with the donors of each metal of four across from each other as its name says (`GroupStructure.arrangements`), where the layout, to
 * which four ligands of a donor each are alike, has set them otherwise: two of them change places, each turned about the metal with all it
 * carries, so that every mark on it says what it said. As it is where a donor to be moved is not a ligand's one donor: a chelate's.
 */
function donorsSetAcross(s: GroupStructure, laid: Layout2D): Layout2D {
  for (const { metal: at, pairs } of s.arrangements ?? []) {
    if (pairs.length !== 2) continue;
    const donors = pairs.flat();
    const partner = pairingDrawn(donors.map((d) => ownMath.atan2(laid.y[d] - laid.y[at], laid.x[d] - laid.x[at])));
    // (the first's own is the second: what is across from the first now changes places with it)
    if (!partner || partner[0] === 1) continue;
    const branch = (d: number): number[] => {
      const all = [d];
      for (const i of all) for (const b of s.bonds) for (const [p, q] of [[b.a1, b.a2], [b.a2, b.a1]]) if (p === i && q !== at && !all.includes(q)) all.push(q);
      return all;
    };
    const [p, q] = [donors[1], donors[partner[0]]];
    const [mine, other] = [branch(p), branch(q)];
    if ([mine, other].some((atoms) => donors.filter((d) => atoms.includes(d)).length !== 1)) continue;
    const by = ownMath.atan2(laid.y[q] - laid.y[at], laid.x[q] - laid.x[at]) - ownMath.atan2(laid.y[p] - laid.y[at], laid.x[p] - laid.x[at]);
    const turned = (v: P, turn: number): P => {
      const [x, y] = [v.x - laid.x[at], v.y - laid.y[at]];
      return { x: laid.x[at] + x * ownMath.cos(turn) - y * ownMath.sin(turn), y: laid.y[at] + x * ownMath.sin(turn) + y * ownMath.cos(turn) };
    };
    const turnOf = (i: number) => (mine.includes(i) ? by : other.includes(i) ? -by : 0);
    const to = Array.from(laid.x, (x, i) => turned({ x, y: laid.y[i] }, turnOf(i)));
    laid = { ...laid, x: to.map((v) => v.x), y: to.map((v) => v.y), hydrogens: laid.hydrogens.map((h) => ({ ...h, at: turned(h.at, turnOf(h.on)) })) };
  }
  return laid;
}

/** A structure placed as `placedStructure` places it, from the engine's layout of it (`inputFor`). */
function placedFrom(
  given: GroupStructure,
  s: ReturnType<typeof drawnAsSaid>,
  asLaid: Layout2D,
  neighbour: P | readonly P[] | null,
  bondLength: number,
): AbbreviationStructure {
  const laid = donorsSetAcross(s, asLaid);
  const around = waysOf(neighbour).filter((d) => ownMath.hypot(d.x, d.y) > 1e-9);
  const stars = new Map((s.haptic ?? []).map((h) => [h.star, h.atoms]));
  const head = s.attach[0] ?? 0;
  const from = s.atoms.length;
  // each star at its pi system's centre
  for (const [star, ring] of stars) {
    laid.x[star] = ring.reduce((t, k) => t + laid.x[k], 0) / ring.length;
    laid.y[star] = ring.reduce((t, k) => t + laid.y[k], 0) / ring.length;
  }
  const arranged = arrangedAsSaid(s, laid);
  // (in perspective: each atom's depth, and the centres the drawing itself shows)
  const atoms: { el: string; at: P; chem: Omit<Said, "hs" | "tetra" | "aromatic" | "cls">; depth?: number; shown?: boolean }[] =
    s.atoms.map((a, i) => {
      const { hs: _hs, tetra: _tetra, aromatic: _aromatic, cls: _cls, ...chem } = a;
      return {
        el: a.el,
        at: { x: laid.x[i], y: laid.y[i] },
        chem,
        ...(laid.depth[i] != null ? { depth: laid.depth[i]! } : {}),
        ...(laid.solid[i] && a.tetra ? { shown: true } : {}),
      };
    });
  const bonds: AbbreviationStructure["bonds"] = s.bonds.map((b) => ({
    a1: b.a1,
    a2: b.a2,
    order: (b.coordination ? 1 : b.order) as 1 | 2 | 3,
    ...(b.coordination ? { coordination: true } : {}),
    ...(b.quadruple ? { quadruple: true as const } : {}),
    ...(b.endpoints ? { endpoints: b.endpoints, attach: "all" as const } : {}),
  }));
  // a ring seen in perspective: its near edges bold (a double bond's where
  // it is drawn as a single one - a ring face-on to its metal, drawn with
  // its circle)
  for (const [u, v] of laid.bold) {
    const b = bonds.find((x) => (x.a1 === u && x.a2 === v) || (x.a1 === v && x.a2 === u));
    if (b) b.display = "bold";
  }
  // a stereocentre's H the engine draws to carry its wedge
  const hydrogenOn = new Map<number, number>();
  for (const h of laid.hydrogens) {
    atoms.push({ el: "H", at: h.at, chem: { el: "H" } });
    hydrogenOn.set(h.on, atoms.length - 1);
    bonds.push({ a1: h.on, a2: atoms.length - 1, order: 1 });
  }
  // each wedge on its bond, its narrow end at its centre
  for (const w of laid.wedges) {
    const to = w.to === -1 ? hydrogenOn.get(w.from) : w.to;
    const b = bonds.find((x) => !x.endpoints && ((x.a1 === w.from && x.a2 === to) || (x.a1 === to && x.a2 === w.from)));
    if (!b) continue;
    b.stereo = w.stereo;
    b.narrow = w.from;
  }
  // and a ring's bond toward the viewer, a wedge narrow at its far end
  // a cluster's metals in contact, dashed
  for (const [u, v] of laid.dashed) {
    const b = bonds.find((x) => (x.a1 === u && x.a2 === v) || (x.a1 === v && x.a2 === u));
    if (b) b.display = "dashed";
  }
  for (const [far, nearer] of laid.toward) {
    const b = bonds.find((x) => (x.a1 === far && x.a2 === nearer) || (x.a1 === nearer && x.a2 === far));
    if (!b) continue;
    b.display = "wedge";
    b.narrow = far;
  }

  // (laid out with no carbon for a bond out - bonded to nothing - not turned: any way at all)
  const into = from < laid.x.length ? { x: laid.x[head] - laid.x[from], y: laid.y[head] - laid.y[from] } : { x: 1, y: 0 };
  // attached through a pi system: its centre as far again from the bond's
  // other end as the system is wide, so that its atoms keep clear of it
  const pi = stars.get(head);
  const reach = pi && around.length ? Math.max(...pi.map((k) => ownMath.hypot(laid.x[k] - laid.x[head], laid.y[k] - laid.y[head]))) : 0;
  const away = ownMath.hypot(into.x, into.y) || 1;
  // attached by nothing: its middle where the label was
  const xs = atoms.map((a) => a.at.x);
  const ys = atoms.map((a) => a.at.y);
  const at = s.attach.length
    ? { x: laid.x[head] - (into.x / away) * reach, y: laid.y[head] - (into.y / away) * reach }
    : { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  // the way the bond runs now: from the neighbour to the label's atom - or,
  // bonded at that atom to more than one, the way its own bonds there go
  // together, into the widest opening between those (bonded at more than
  // one of its atoms: on from all of them together)
  const among = around.length > 1 && s.attach.length === 1;
  const own = among ? ownWay(bonds, atoms, head) ?? into : into;
  const back = around.length > 1 ? together(around) ?? around[0] : around[0];
  const want = among ? widestOpening(around) : back && s.attach.length ? { x: -back.x, y: -back.y } : into;
  const turn = s.attach.length ? ownMath.atan2(want.y, want.x) - ownMath.atan2(own.y, own.x) : 0;
  const cos = ownMath.cos(turn) * bondLength;
  const sin = ownMath.sin(turn) * bondLength;
  return {
    atoms: atoms.map(({ at: p, chem, depth, shown }) => {
      const dx = p.x - at.x;
      const dy = p.y - at.y;
      return {
        ...chem,
        x: dx * cos - dy * sin,
        y: dx * sin + dy * cos,
        ...(depth != null ? { z: depth * bondLength } : {}),
        ...(shown ? { stereoCentre: true } : {}),
      };
    }),
    bonds,
    attach: s.attach,
    ...(s.haptic?.length ? { haptic: s.haptic } : {}),
    ...(given.lends?.some(Boolean) ? { lends: given.lends } : {}),
    ...(arranged.length ? { arranged } : {}),
  };
}

/** The way an atom's bonds go together, from it (`together`). */
function ownWay(bonds: AbbreviationStructure["bonds"], atoms: readonly { at: P }[], at: number): P | null {
  const p = atoms[at].at;
  const out = bonds.flatMap((b) => {
    if (b.endpoints || (b.a1 !== at && b.a2 !== at)) return [];
    const q = atoms[b.a1 === at ? b.a2 : b.a1].at;
    return ownMath.hypot(q.x - p.x, q.y - p.y) > 1e-9 ? [{ x: q.x - p.x, y: q.y - p.y }] : [];
  });
  return together(out);
}

/** These directions together: the sum of them each as long as the other, or nothing where they cancel. */
function together(ds: readonly P[]): P | null {
  const sum = ds.reduce((t, d) => {
    const l = ownMath.hypot(d.x, d.y);
    return { x: t.x + d.x / l, y: t.y + d.y / l };
  }, { x: 0, y: 0 });
  return ownMath.hypot(sum.x, sum.y) > 1e-6 ? sum : null;
}

/** The bisector of the widest opening between these directions. */
function widestOpening(ds: readonly P[]): P {
  const t = ds.map((d) => ownMath.atan2(d.y, d.x)).sort((a, b) => a - b);
  let widest = -1;
  let at = 0;
  t.forEach((a, k) => {
    const gap = (k + 1 < t.length ? t[k + 1] : t[0] + 2 * Math.PI) - a;
    if (gap > widest + 1e-9) [widest, at] = [gap, a + gap / 2];
  });
  return { x: ownMath.cos(at), y: ownMath.sin(at) };
}

/** An atom of a structure, with what a drawing needs said of it besides. */
type Said = SmilesAtom & Pick<AtomChem, "radical" | "valence">;

/**
 * A structure as a drawing will show it, its atoms' hydrogens counted as
 * a drawing counts them (molecule.valenceOrder, implicitHydrogens): one
 * that says more than that - Bu3SnH's tin, a metal's hydride - has the
 * rest drawn as atoms; one that says fewer is a radical where it is one
 * short and bonded to nothing outside (TEMPO's oxygen, the ring of a Cp*
 * alone), and else keeps the valence it has (a carbene's carbon). Not the
 * odd carbon of a pi system bound to a metal face-on, within it or by a bond
 * out - an allyl's end, a ring's fifth carbon: that one it gives to the
 * bond, as one drawn there by hand does (./perception/faceOn), and has no
 * mark. With each atom's H as drawn.
 *
 * `ways`, the bonds out as they are drawn, in order - those past the atoms
 * it is attached by at the first of them - each a single one where none is
 * given: an atom says its H, and its bonds take their orders beside them
 * (CHPh on a double bond, in a chain). Bonds that leave no place for the H
 * it says - CHPh2 on a double bond, CHO between two - leave it them: the
 * atom has too many, as it is drawn.
 */
export function drawnAsSaid(s: GroupStructure, ways: readonly BondOut[] = []): GroupStructure & { atoms: Said[]; hs: number[] } {
  const atoms: Said[] = s.atoms.map((a) => ({ ...a }));
  const bonds: StructureBond[] = [...s.bonds];
  // (and `set`, as a valence set on an atom counts them: ./molecule `setValenceOrder`)
  const sum = atoms.map(() => 0);
  const set = atoms.map(() => 0);
  const count = (i: number, b: Parameters<typeof setValenceOrder>[0]) => {
    sum[i] += valenceOrder(b, atoms[i].el);
    set[i] += setValenceOrder(b, atoms[i].el);
  };
  for (const b of bonds) for (const i of [b.a1, b.a2]) count(i, b);
  // (a bond out: a coordination bond where the atom lends its pair)
  const singly = [...sum];
  s.attach.forEach((at, k) => {
    // (a pair it lends, with nothing there to take it, is its own still: IMes alone is the carbene, no CH2)
    if (s.lends?.[k] && !ways.length) return;
    const pair = { order: 1, coordination: true };
    singly[at] += s.lends?.[k] ? valenceOrder(pair, atoms[at].el) : 1;
    count(at, s.lends?.[k] ? pair : { order: 1, ...ways[k] });
  });
  if (s.attach.length) for (const b of ways.slice(s.attach.length)) count(s.attach[0], { order: 1, ...b });
  const outside = new Set(s.attach);
  // (a pi system's atom one short: the ring's unpaired electron, of a Cp* alone, drawn as its circle is - or, bound to a metal, what the
  //  metal has of it)
  const pi = new Set((s.haptic ?? []).flatMap((h) => h.atoms));
  const onMetal = (star: number) =>
    s.bonds.some((b) => (b.a1 === star && metal.has(atoms[b.a2].el)) || (b.a2 === star && metal.has(atoms[b.a1].el))) ||
    ways.some((b, k) => metal.has(elementBeside(b) ?? "") && (s.attach[k] ?? s.attach[0]) === star);
  const toMetal = new Set((s.haptic ?? []).flatMap((h) => (onMetal(h.star) ? h.atoms : [])));
  // (what the label's bonds to metals take of it: a P or an S is lifted to a higher valence by none of those)
  const metals = ways.reduce((n, b) => n + (b.to && metal.has(b.to.el) && s.attach.length ? valenceOrder({ order: 1, ...b }, atoms[s.attach[0]].el) : 0), 0);
  const usualOf = (i: number, bondsOf: number, radical?: Said["radical"]) => implicitHydrogens(atoms[i].el, bondsOf, atoms[i].charge ?? 0, radical, i === s.attach[0] && ways.length ? metals : undefined);
  const n = atoms.length;
  for (let i = 0; i < n; i++) {
    const a = atoms[i];
    if (a.hs == null || a.el === "*") continue;
    const usual = usualOf(i, sum[i]);
    if (a.hs > usual) {
      // (more than it takes by single bonds, drawn; those its bonds out as drawn leave no place for - or a pair a boron's H leave
      //  one for: BH3 on an amine; or that a higher valence of it holds: PH3 on a double bond - kept on it)
      const holds = outside.has(i) && (takesPairGroup13.has(a.el) || (ways.length > 0 && !!LABEL_VALENCES[a.el]?.includes(sum[i] + a.hs)));
      const own = holds ? a.hs : Math.min(a.hs, Math.max(usual, usualOf(i, singly[i])));
      for (let k = own; k < a.hs; k++) {
        atoms.push({ el: "H", hs: 0 });
        bonds.push({ a1: i, a2: atoms.length - 1, order: 1 });
        sum[i]++;
        set[i]++;
      }
      if (own !== usualOf(i, sum[i])) atoms[i] = { ...a, valence: set[i] + own };
    } else if (a.hs < usual) {
      if (usual - a.hs === 1 && a.el === "C" && toMetal.has(i)) sum[i]++;
      else if (usual - a.hs === 1 && !outside.has(i) && (a.el !== "C" || pi.has(i))) atoms[i] = { ...a, radical: "doublet" };
      else atoms[i] = { ...a, valence: set[i] + a.hs };
    }
  }
  const hs = atoms.map((a, i) => (a.el === "*" ? 0 : a.valence != null ? Math.max(0, a.valence - (set[i] ?? 0)) : usualOf(i, sum[i] ?? 0, a.radical)));
  return { ...s, atoms, bonds, hs };
}

/**
 * The ways out of an atom of `page`: where the atoms it is bonded to stand from it, in the order of its bonds, each by its id, what it
 * is and the bond to it. Which way a label's bonds go out, by which a group it holds is turned (`heldAsItLies`), and what a label reads
 * as on them (`labelRead`). The one function that says so for all that draw labels out, one after the
 * other - a structure's identity, *Expand abbreviation*, the files, a file's groups put under their labels. `page` is the drawing with
 * every label on it, and not the one being drawn out: a label drawn out already is left by another of its atoms, which may lie elsewhere
 * than the label stood. Its bonds are gone through once, when first asked.
 */
export function standingBeside(page: {
  atoms: readonly (P & { id: number } & NonNullable<BondOut["to"]>)[];
  bonds: readonly (Partial<ValenceBond> & { a: number; b: number })[];
}): (id: number) => (WayOut & { id: number })[] {
  let read: { at: Map<number, (typeof page.atoms)[number]>; to: Map<number, { k: number; b: (typeof page.bonds)[number] }[]> } | null = null;
  return (id) => {
    if (!read) {
      read = { at: new Map(page.atoms.map((a) => [a.id, a])), to: new Map(page.atoms.map((a) => [a.id, []])) };
      for (const b of page.bonds) {
        read.to.get(b.a)?.push({ k: b.b, b });
        read.to.get(b.b)?.push({ k: b.a, b });
      }
    }
    const { at, to } = read;
    const from = at.get(id);
    if (!from) return [];
    return to.get(id)!.flatMap(({ k, b }) => {
      const o = at.get(k);
      if (!o) return [];
      return [{ id: k, x: o.x - from.x, y: o.y - from.y, order: b.order, ...(b.dative ? { dative: true } : {}), ...(b.coordination ? { coordination: true } : {}), ...(b.hydrogen ? { hydrogen: true } : {}), to: o }];
    });
  };
}

/**
 * A group a label holds as it was drawn, as it lies now: turned with the bond
 * out of it, which went `toward` when the group was put under its label and
 * goes to `now` - from the label's atom to the first it is bonded to (`standingBeside`). As it was
 * where it does not say which way that bond went, or has no bond out. The one
 * way to read where a held group's atoms are: *Expand abbreviation*, a
 * structure's identity and the files all take it from here.
 */
export function heldAsItLies(held: AbbreviationStructure, now: P | null | undefined): AbbreviationStructure {
  if (!held.toward || !now) return held;
  const turn = ownMath.atan2(now.y, now.x) - ownMath.atan2(held.toward.y, held.toward.x);
  if (!turn) return held;
  const [cos, sin] = [ownMath.cos(turn), ownMath.sin(turn)];
  return { ...held, atoms: held.atoms.map((a) => ({ ...a, x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos })), toward: { x: now.x, y: now.y } };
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
