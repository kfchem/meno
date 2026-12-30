/**
 * A structure laid out by Meno's own engine (lib/layout, docs/LAYOUT-2D.md):
 * what the engine is given - the graph, and the stereochemistry the drawing
 * shows, read out of it - and what its layout comes to as edits to the
 * drawing.
 *
 * The engine draws an H where a stereocentre needs one to carry its wedge,
 * and leaves it out elsewhere, so an H drawn on a stereocentre is taken as
 * that centre's H, not as an atom: laid out, it is kept if the engine draws
 * one there, and taken away if not. A cage comes out in perspective, its
 * atoms with a depth, its stereocentres shown by the drawing itself.
 *
 * The new drawing is read back before anything is changed: it has to say
 * the stereochemistry the old one said.
 */
import { facesShown } from "./facesDrawn";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { BOND_SEEN_LEAST, buildTextLabels, labelHulls, labelSetOf, labelTrims, layoutMolecule, showsLabel } from "../../../../lib/chem/layout2d";
import { chemistry } from "../../../../lib/chem/molecule";
import { rNumbersIn } from "../../../../lib/chem/rNumbers";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { straightEnds, unreadWhy, type DrawnStereo } from "../../../../lib/layout/drawn";
import { readStereoOnce } from "../../../../lib/layout/drawnOnce";
import { againstLowest, compared, saidOf, type Alike, type Difference, type Question, type Said, type SaidCentre } from "../../../../lib/chem/perception/stereo/compare";
import { keepsAny, keptAsDrawn, keptReading } from "../configuration/kept";
import { arrangedCentre, pairingDrawn, pairsDrawnAcross } from "../../../../lib/chem/arrangement";
import { lonePairCentres } from "../../../../lib/chem/lonePairCentres";
import { labelsClear, type Layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { etaBondedAtomByAtom, isMetal, perceive, squarePlanarMetal, type Arranged, type CisTrans } from "../../../../lib/layout/perceive";
import { byStructure } from "../../../../lib/layout/ranks";
import { crossedBehind, crossingsDrawn, type DrawnWedge } from "../../../../lib/chem/perception/projection/crossed";
import { drawnRoundMetal } from "../../../../lib/chem/perception/elements";
import { acrossIn, renumbered } from "../../../../lib/chem/perception/polyhedral";
import { shapeDrawn } from "../../../../lib/chem/perception/shapeDrawn";
import { spokesAt, shapesOfDrawing } from "./shapesOfDrawing";
import { shapeLaid, type ShapeToLay } from "./shapesLaid";
import { chelatesRoom, crownsRoom } from "./chelatesRoom";
import { crownBehind } from "./crownOnMetal";
import { metalPairEven } from "./metalPairEven";
import { alikeIn } from "./alikeGroups";
import { arrangementMarked } from "../utils/arrangement";
import { atOnce, type Steps } from "../utils/inTurns";
import { arrangementNotGiven, donorsRead, donorValence, viewOf } from "./arrangementsMarked";
import { allylCurve } from "../../../../lib/chem/allylArc";
import { allylChain } from "./eta";
import type { Tetrahedral } from "../../../../lib/layout/stereo";
import { emptyWorkspaceDocument } from "../emptyDocument";
import { relayout, type Relayout } from "./relayout";
import { lying, onEachOther } from "../utils/onEachOther";
import type { LaidGaps } from "./crossings";
import type { Bond, Model } from "../store/types";
import { degrees, drawingOf, linesStating, narrowEnd, readAs, readIn } from "./drawing";
import { allylEndsLaid, allylsBound } from "../../../../lib/chem/perception/allylEnds";
import { allylEndsDrawn, allylEndsKept, allylEndsStated, statedAt } from "./allylEnds";
import { atLabelOfSeveral, heldSaysMore, heldSaysOther } from "./heldGroup";
import { labelsDrawnOut } from "./identityOf";
import { labelsClearing } from "./labelsAtMetals";
import { plainHydrogensOf, stereoOf } from "./stereoOf";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { IN_LINE } from "../../../../lib/chem/perception/stereo/from2d";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { greatest } from "../../../../lib/chem/lists";
import { projectionsKept } from "./projectionKept";
import { hydrogensKept } from "./hydrogensAsked";
import { ringsAskedFlat } from "./perspectiveAsked";
import { BETWEEN_AXIAL_AND_EQUATORIAL, recognisedSaid, withRecognisedDepth } from "../../../../lib/chem/perception/projection/depth";
import { cageViews } from "../../../../lib/layout/recognised";
import { READ_AS_HAWORTH, READ_IN_PERSPECTIVE } from "../../../../lib/chem/perception/projection/recognise";
import * as ownMath from "../../../../lib/ownMath";

export type LayoutJob = {
  input: LayoutInput;
  /** A drawing nobody made - a plugin's (`laidOut`'s `asNew`): which donors of a metal lie opposite each other in it is not kept (`oppositesKept`), as it says nothing - */
  asNew?: true;
  /** - but at these metals, by id: those its input gave the arrangement of (a SMILES's mark at the metal as Meno's reader reads it, its `arrangements`), its form kept (`laidOut`) and so not marked. */
  arranged?: ReadonlySet<number>;
  /** The palladium precatalysts' metals, by input index, nobody gave the arrangement of: laid out as their crystals have it (./chelatePairs), however the page has their donors. */
  loose?: ReadonlySet<number>;
  /** The octahedra drawn with wedges (Brecher 2006, ST-2.11's first, third and fourth forms), by input index: each kept as drawn - every donor on its drawn spoke, every wedge on its bond (`octahedraKept`). */
  octahedra?: Octahedron[];
  /**
   * The other centres of five or six whose shape is stated whole, by input index: a drawing's wedge octahedron with a chelate, a trigonal
   * bipyramid, a square pyramid, or what the structure's source gives (`Given.shaped`) - each laid out in its form (./shapesLaid).
   */
  shapes?: ShapeToLay[];
  /** The model atom each of the input's atoms is - but the stars the engine is given for rings bound atom by atom, after them. */
  ids: number[];
  /** Each ring or chain bound so: its metal and its atoms, by id - made one bond to its centre as it is laid out. */
  bound?: { metal: number; atoms: number[] }[];
  /** The H atoms taken as their centre's own H, by the centre's input index. */
  folded: Map<number, number[]>;
  /** The hydrogen bonds of the drawing, by their two input atoms ("a,b", the smaller first): laid out as drawn, but no donor of the atom they reach (`oppositesKept`). */
  hydrogenBonds?: ReadonlySet<string>;
  /**
   * A ring in perspective the drawing gives no depth, its depth worked out (lib/chem/perception/projection/depth): each such atom's depth, by its input
   * index - so that Clean-up keeps it as drawn, as it keeps one drawn with depth, and stores no depth for it.
   */
  recognised?: Map<number, number>;
  /**
   * The atoms, by id, whose stored depth keeps no ring in perspective (chem/cleanUp, from projections/projection `sugarDepthLost`): a sugar's
   * ring in depth with an atom off its place, and Meno's own chair of the units where it is laid aside. Its depth states the configuration as
   * before.
   */
  depthLost?: ReadonlySet<number>;
  /** The atoms, by id, of Meno's own chair of the sugar units (projections/projection `sugarDepthLost`): not taken as in depth when the layout chooses chairs. */
  depthOwn?: ReadonlySet<number>;
  /** The axes and cumulenes of `input` are the structure's own text's, given in place of what its drawing says (`laidOut`): the drawing's reading of them is not to be kept. */
  given?: true;
  /**
   * `input`'s configuration - its centres, double bonds, axes and cumulenes - is the whole of what the structure states, given by where it
   * came from (a plugin's reading, beside its drawing: `laidOut`), not read from its drawing: the drawing laid out must state each of them as
   * given, and none more.
   */
  stated?: true;
  /**
   * The double bonds the structure's own text leaves without a configuration, drawn straight on so that they state none (`laidOut`), by their
   * atoms' ids ("a,b", the smaller first): what a plugin's drawing of them said is not to be kept.
   */
  opened?: readonly string[];
  /**
   * The structure is not drawn yet (`layoutJob`'s `unplaced`: a SMILES's): what it states is all `stated`. A double bond it leaves without
   * one that cannot be drawn so as to state none - not open (layout/drawn `openDoubleBonds`): a Huckel macrocycle's, porphine's meso
   * C=C - is laid out as the layout lays it, as a drawing of it shows it: no configuration gained (`stereoDiffers`).
   */
  unplaced?: true;
  /**
   * The centres, by id, whose wedges say no configuration (`unreadWedges`), laid out with none, each with why (`layoutJob`'s `unwedged`:
   * Clean-up of a drawing the chemist made) - each marked so (`relayoutFrom`, document `relayout`).
   */
  unwedged?: ReadonlyMap<number, string>;
};

/**
 * What the engine is given for `part`: its atoms (but for the H of its
 * stereocentres), their H, bonds and charges - none, as the editor has
 * none yet - and the stereochemistry the drawing shows.
 */
/** Each atom's bonds, by their places in `bonds`. */
function bondsAt(bonds: readonly { a: number; b: number }[]): Map<number, number[]> {
  const bondsOf = new Map<number, number[]>();
  bonds.forEach((b, k) => {
    bondsOf.set(b.a, [...(bondsOf.get(b.a) ?? []), k]);
    bondsOf.set(b.b, [...(bondsOf.get(b.b) ?? []), k]);
  });
  return bondsOf;
}

/** Whether two of the donors of atom `m` are joined other than through it. */
function chelated(bonds: readonly { a: number; b: number }[], m: number): boolean {
  const near = bondsAt(bonds);
  const others = (u: number) => (near.get(u) ?? []).map((k) => (bonds[k].a === u ? bonds[k].b : bonds[k].a));
  const donors = others(m);
  return donors.some((d) => {
    const seen = new Set([m, d]);
    for (const todo = [d]; todo.length; )
      for (const v of others(todo.pop()!)) {
        if (seen.has(v)) continue;
        if (donors.includes(v)) return true;
        seen.add(v);
        todo.push(v);
      }
    return false;
  });
}

/** An octahedron drawn with wedges: its metal and, for each donor, the way its spoke points (radians, the page's) and its bond's wedge. */
export type Octahedron = { at: number; donors: { d: number; angle: number; stereo?: "up" | "down" }[] };

/**
 * A six-bond metal drawn as one of the octahedron's wedge forms (Brecher 2006, ST-2.11: the first, three hashed or solid pairs on the
 * lines; the third, three solid and three hashed in turn; the fourth, a cross of plain bonds and a solid and a hashed wedge in one
 * line, upright or turned): six spokes on three lines through it - each spoke within 30 degrees of straight across from its
 * partner - each line two plain bonds or a solid wedge and a hashed one, every wedge narrow at the metal, at least one drawn. Its
 * pairs across are the lines; its hand the order round it with the wedges. Null for any other six bonds - a trigonal prism's
 * (ST-2.12), a line of two wedges alike - and for any other atom.
 */
export function wedgeOctahedron(drawing: ReturnType<typeof drawingOf>, at: number): Octahedron | null {
  if (!drawnRoundMetal.has(drawing.atoms[at].el ?? "")) return null;
  const mine = drawing.bonds.flatMap((b, k) => (b.a === at || b.b === at ? [k] : []));
  if (mine.length !== 6) return null;
  const c = drawing.atoms[at];
  const spokes = mine.map((k) => {
    const b = drawing.bonds[k];
    const d = b.a === at ? b.b : b.a;
    const w = b.wedge;
    return { d, angle: ownMath.atan2(drawing.atoms[d].y - c.y, drawing.atoms[d].x - c.x), stereo: w ? (w.narrow === at ? w.stereo : null) : undefined, order: b.order };
  });
  // (a wedge narrow at its donor, or on a bond of more than one order: none of the forms)
  if (spokes.some((s) => s.stereo === null || (s.stereo && s.order !== 1)) || !spokes.some((s) => s.stereo)) return null;
  // (the form it is drawn in, by the one table of them; each line within 30 degrees of straight)
  const drawn = shapeDrawn(spokesAt(drawing, at).map((s) => s.spoke));
  if (drawn?.shape !== "OC-6") return null;
  const off = (p: number, q: number) => Math.abs((((p - q) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
  if (acrossIn({ metal: at, ...drawn }).some(([i, j]) => off(spokes[i].angle, spokes[j].angle) > Math.PI / 6)) return null;
  const crossed = spokes.filter((s) => !s.stereo).length === 4;
  // (straightened as a whole onto its form's lines: 60 degrees apart for the first and third, 45 for the fourth - the set turned by the
  // middle one of how far each spoke is off them, so that one spoke drawn astray moves none of the others, each then put on the nearest)
  const step = crossed ? Math.PI / 4 : Math.PI / 3;
  const offGrid = (t: number) => t - step * Math.round(t / step);
  const offs = spokes.map((sp) => offGrid(sp.angle));
  const middle = offs.reduce((b, u) => (offs.reduce((t, v) => t + Math.abs(offGrid(v - u)), 0) < offs.reduce((t, v) => t + Math.abs(offGrid(v - b)), 0) ? u : b), offs[0]);
  // (and upright, as the text draws each form - a line straight up - where the set is drawn within 7.5 degrees of that)
  const upright = crossed ? 0 : Math.PI / 6;
  const turn = Math.abs(offGrid(middle - upright)) < Math.PI / 24 ? upright : middle;
  const straight = (t: number) => turn + step * Math.round((t - turn) / step);
  return { at, donors: spokes.map(({ d, angle, stereo }) => ({ d, angle: straight(angle), ...(stereo ? { stereo } : {}) })) };
}

/**
 * The atoms, by their places in the drawing, with a wedge that could make
 * them a stereocentre but says nothing that can be read: wedge and hashes
 * drawn opposite each other, or an atom of three bonds at which a wedge
 * states no configuration - an amine's N, a plain N-alkyl aziridine's, a B:
 * none whose lone pair
 * keeps one (lib/chem/lonePairCentres; a sulfoxide's S, a phosphine's P,
 * an aziridine's N are read, lib/layout/drawn); or an allene's end whose
 * wedge states no axis, its CH's as its CMe2's (lib/layout/drawn
 * `unreadWhy` says why).
 */
export function unreadWedges(drawing: ReturnType<typeof drawingOf>, stereo: DrawnStereo): number[] {
  // (the structure's bonds only, as the reader takes them: a hydrogen bond takes no place round an atom)
  const structure = drawing.bonds.filter(ofTheStructure);
  const bondsOf = bondsAt(structure);
  const out = new Set<number>();
  // (a centre by its lone pair drawn with two bonds, its H carried - a secondary phosphine's P: a centre its wedge cannot state)
  const keepsPyramid = lonePairCentres(drawing.atoms, structure);
  // (an allene's end: a double bond from it to an atom of two double bonds, the run's middle)
  const doubles = (x: number) => (bondsOf.get(x) ?? []).filter((k) => structure[k].order === 2);
  const otherEnd = (k: number, x: number) => (structure[k].a === x ? structure[k].b : structure[k].a);
  const endsARun = (x: number) => doubles(x).some((k) => doubles(otherEnd(k, x)).length === 2);
  for (const b of drawing.bonds) {
    const c = b.wedge?.narrow;
    // (an axis of chirality's end, either: its wedge says how the axis turns)
    if (c == null || stereo.tetra.has(c) || stereo.axes.some((ax) => ax.atoms.includes(c))) continue;
    // (an allene's end whose wedge states no axis - its other end of fewer than two different groups, an end of two alike
    //  groups, wedges at its two ends that disagree: unread whatever its count of bonds, its CH's as its CMe2's - nothing silent)
    if (endsARun(c)) {
      out.add(c);
      continue;
    }
    const n = bondsOf.get(c)?.length ?? 0;
    if ((n >= 3 && drawing.atoms[c].hs <= 1) || (n === 2 && drawing.atoms[c].hs === 1 && keepsPyramid(c))) out.add(c);
  }
  return [...out];
}

/** A label's words that begin with an atom that can be a stereocentre, and more after it: CF, COH, SiPh - not an element's symbol, Cs or Cl. */
const WORDS_CENTRE = /^(C|Si|Ge|Sn|P|S)(?![a-z])./;

/**
 * The wedges, by bond, of an atom of `model` with three bonds (`id`) that say, with its atoms where `now` puts them, what those it has say:
 * a wedge as it is where its three bonds go round it the same way, else the other kind. None where its bonds, before or now, do not
 * go all round it, each less than half a turn from the next (perception/stereo/from2d `IN_LINE`): there a wedge would say another thing.
 */
function wedgesOfWords(model: Model, id: number, now: (id: number) => { x: number; y: number }): Map<number, "up" | "down"> | null {
  const on = model.bonds.filter((b) => (b.a === id || b.b === id) && ofTheStructure(b));
  if (on.length !== 3) return null;
  const was = new Map(model.atoms.map((a) => [a.id, a]));
  const ends = on.map((b) => (b.a === id ? b.b : b.a));
  /** Which way round the three go: 1 anticlockwise, -1 clockwise, 0 where they leave half a turn free. */
  const round = (at: (id: number) => { x: number; y: number }) => {
    const c = at(id);
    const angles = ends.map((e) => ownMath.atan2(at(e).y - c.y, at(e).x - c.x));
    const gaps = angles.map((a, k) => (((angles[(k + 1) % 3] - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    if (gaps.every((g) => g < Math.PI - IN_LINE)) return 1;
    return gaps.every((g) => g > Math.PI + IN_LINE) ? -1 : 0;
  };
  const way = round((j) => was.get(j)!) * round(now);
  if (!way) return null;
  const degree = degrees(model.bonds);
  const own = on.flatMap((b) => ((b.stereo === "up" || b.stereo === "down") && narrowEnd(b, degree) === id ? [[b.id, way > 0 ? b.stereo : b.stereo === "up" ? "down" : "up"] as const] : []));
  return own.length ? new Map(own) : null;
}

/**
 * Each star at a haptic bond's end, by its place in `part`: the pi system
 * it stands for, its atoms by their places - which the engine draws round
 * it (a ring face-on to its metal), as it does a written-out label's.
 */
export function piSystems(part: Model, drawing: ReturnType<typeof drawingOf>): Map<number, number[]> {
  const pi = new Map<number, number[]>();
  for (const b of part.bonds) {
    if (!b.endpoints?.length || b.attach === "any") continue;
    const star = [b.a, b.b].map((id) => drawing.index.get(id)!).find((i) => i != null && part.atoms[i].el === "*");
    const atoms = b.endpoints.map((id) => drawing.index.get(id)).filter((i): i is number => i != null);
    if (star != null && atoms.length === b.endpoints.length) pi.set(star, atoms);
  }
  return pi;
}

/** Within how many degrees, all four bonds together, a metal lies as near to the X as to the upright cross: read as the X (`fourForms`), and so laid out. */
const FORM_TIE = 1e-6;

/**
 * The metals of `part` with four bonds, by their places in it, each kept as drawn - an upright cross or an X, whichever its bonds lie nearer
 * to: Clean-up never turns one into the other, for any metal (docs/LAYOUT-2D.md, *At an atom in no ring*).
 */
export function fourForms(part: Model, drawing = drawingOf(part), bondsOf = bondsAt(drawing.bonds)): Map<number, "x" | "cross"> {
  const fourForm = new Map<number, "x" | "cross">();
  part.atoms.forEach((a, i) => {
    // (a hydrogen bond to it is none of its donors: lib/chem/perception/graph `ofTheStructure`, as identity reads them)
    const mine = (bondsOf.get(i) ?? []).filter((k) => ofTheStructure(drawing.bonds[k]));
    if (!drawnRoundMetal.has(readAs(a)) || mine.length !== 4) return;
    // (not a chelate's metal - two of its donors, any two, joined other than through it: its own rules lay it out)
    const donors = mine.map((k) => (drawing.bonds[k].a === i ? drawing.bonds[k].b : drawing.bonds[k].a));
    const reached = new Set<number>();
    const joined = donors.some((from) => {
      if (reached.has(from)) return true;
      reached.add(from);
      for (const todo = [from]; todo.length; ) {
        const u = todo.pop()!;
        for (const k of bondsOf.get(u) ?? []) {
          const v = drawing.bonds[k].a === u ? drawing.bonds[k].b : drawing.bonds[k].a;
          if (v === i || reached.has(v)) continue;
          reached.add(v);
          todo.push(v);
        }
      }
      return false;
    });
    if (joined) return;
    // (bound to a pi system's centre or to another metal, it is laid out with its cross on any step of the lattice, 30 degrees apart, as
    //  `relayoutFrom` lets it be: read by those steps, so that the drawing Clean-up made is read as the form it was made in, and made
    //  the same again)
    const onSteps = donors.some((d) => readAs(part.atoms[d]) === "*" || drawnRoundMetal.has(readAs(part.atoms[d])));
    const off = (offset: number, step: number) =>
      donors.reduce((sum, d) => {
        const o = part.atoms[d];
        const t = (ownMath.atan2(o.y - a.y, o.x - a.x) * 180) / Math.PI - offset;
        return sum + Math.abs(t - step * Math.round(t / step));
      }, 0);
    // (as near to either: the X, whatever a rounding says - three donors a right angle apart 15 degrees off it, the fourth on the cross)
    fourForm.set(i, off(45, 90) < off(0, onSteps ? 30 : 90) + FORM_TIE ? "x" : "cross");
  });
  return fourForm;
}

/**
 * What the engine is given for `part`, read from its drawing (see above); at a centre whose configuration is given beside it (`given`, by
 * atom) a wedge is no reading of it. `unplaced`: a structure nobody has drawn yet - a SMILES as Meno's reader reads it, its atoms not laid
 * out (chem/fromSmiles `ownLaidOut`) - whose configuration is all given beside it: nothing is read from where its atoms lie but the form
 * of a metal its text marks the arrangement of, its donors set round it as the mark pairs them. A centre whose wedges say no
 * configuration refuses the layout - but `unwedged` (Clean-up of a drawing the chemist made, docs/LAYOUT-2D.md, *When the layout cannot
 * draw it right*): it is laid out with no wedge, as any atom that states nothing, and said so (`LayoutJob.unwedged`). `referred`: the
 * H's, by id, that something on the page refers to (chem/cleanUp `hydrogensReferredTo`) - each a centre's own is drawn there again.
 */
export function layoutJob(part: Model, given: ReadonlySet<number> = new Set(), unplaced = false, unwedged = false, referred: ReadonlySet<number> = new Set()): LayoutJob {
  const drawing = drawingOf(part);
  // (a structure not drawn yet - `unplaced`: its atoms where nothing has put them - states nothing by where they lie: what it states is
  //  given beside it, and it has no ring in perspective, no end drawn straight on, no wedge to read)
  const stereo: DrawnStereo = unplaced ? { tetra: new Map(), cisTrans: new Map(), axes: [], cumulated: [] } : readStereoOnce(drawing.atoms, drawing.bonds);
  // (the configuration laid out: what the drawing keeps, where it keeps any - part 15, phase 3: its looks drawn again from it - else what
  //  its marks say: configuration/kept)
  const { tetra, cisTrans, axes, cumulated } =
    !unplaced && keepsAny(part)
      ? keptAsDrawn(part, drawing, keptReading(part, saidOf(drawing.atoms, drawing.bonds, part.atoms.map((a) => a.id), () => false, stereo)).said)
      : stereo;
  // (a double bond drawn straight at an end, its configuration not given: that end kept straight - IUPAC 2006 ST-4.4 - so that
  //  what is laid out leaves it unsaid too, rather than saying one or the other)
  const straight = unplaced ? new Set<number>() : straightEnds(drawing.atoms, drawing.bonds);
  const bondsOf = bondsAt(drawing.bonds);
  const fourForm = fourForms(part, drawing, bondsOf);
  // A wedge at an atom that could be a stereocentre, but says nothing the
  // engine can take: laid out, it would be lost, so it is not laid out.
  // (an octahedron drawn in one of the text's wedge forms is read - its pairs across and its hand - and kept as drawn: its wedges
  // say no tetrahedral centre's configuration, and are no reason to refuse)
  const octahedra = drawing.atoms.flatMap((_, i) => {
    const o = wedgeOctahedron(drawing, i);
    return o && !chelated(drawing.bonds, i) && o.donors.filter((d) => !d.stereo).length !== 2 ? [o] : [];
  });
  // (and any other centre of five or six whose wedges say its shape whole - one with a chelate too - is laid out in its form)
  const shapes = unplaced
    ? []
    : shapesOfDrawing(part, drawing).flatMap((x): ShapeToLay[] =>
        octahedra.some((o) => o.at === x.metal) ? [] : [{ ...x, drawn: true, ...(x.shape === "OC-6" && spokesAt(drawing, x.metal).every(({ spoke }) => spoke.kind !== "plain") ? { propeller: true as const } : {}) }],
      );
  const octahedral = new Set([...octahedra.map((o) => o.at), ...shapes.map((x) => x.metal)]);
  // (and at a centre whose configuration is given beside the drawing - by atom, `given` - the wedge is no reading of it: what is given is)
  const unread = unreadWedges(drawing, stereo).filter((i) => !octahedral.has(i) && !given.has(i));
  // (in a drawing the chemist made, cleaned up: laid out with none of those wedges - they said nothing - each such centre said so, why
  //  with it; the drawing it was is one undo away)
  const lost = unwedged && unread.length ? { unwedged: new Map(unread.map((i) => [part.atoms[i].id, unreadWhy(drawing.atoms, drawing.bonds, i)])) } : {};
  if (unread.length && !unwedged) {
    throw new Error(
      `the wedges at ${part.atoms[unread[0]].el} do not say its configuration in a way Clean-up can keep ` +
        `(${unreadWhy(drawing.atoms, drawing.bonds, unread[0])}), so nothing was moved`,
    );
  }
  // an H on a stereocentre, bonded to nothing else: the centre's own - but an H that is more than an H (a 2H, a 3H), which folded
  // into its centre's count would be lost, and would leave the centre two H's alike where its groups differ only by isotope
  const foldedInto = new Map<number, number>();
  // (each bond of the drawing counted, a hydrogen bond too: an H drawn with one stays an atom here. Never into a metal of the d or f
  //  block: its H is an atom of its own, as identity keeps it - the core's test says so)
  const plain = plainHydrogensOf(part, drawing.bonds);
  part.atoms.forEach((_, h) => {
    if (!plain[h]) return;
    const b = drawing.bonds[bondsOf.get(h)![0]];
    const c = b.a === h ? b.b : b.a;
    if (tetra.has(c)) foldedInto.set(h, c);
  });
  const kept = part.atoms.map((_, i) => i).filter((i) => !foldedInto.has(i));
  const at = new Map(kept.map((i, k) => [i, k]));
  // (the octahedra drawn with wedges, by input index)
  const octs = octahedra.map((o) => ({ at: at.get(o.at)!, donors: o.donors.map((x) => ({ ...x, d: at.get(x.d)! })) }));
  const shapesAt = shapes.flatMap((x) => {
    const y = renumbered(x, (i) => at.get(i));
    return y ? [{ ...x, ...y }] : [];
  });
  const withOcts = { ...(octs.length ? { octahedra: octs } : {}), ...(shapesAt.length ? { shapes: shapesAt } : {}) };
  const folded = new Map<number, number[]>();
  for (const [h, c] of foldedInto) folded.set(at.get(c)!, [...(folded.get(at.get(c)!) ?? []), part.atoms[h].id]);
  // (a centre whose H the page refers to - an arrow to it: that H drawn whatever shows the centre, so that it is still there, the same
  //  atom, for what refers to it - lib/layout/perceive `LayoutAtom.hydrogenDrawn`)
  const keptH = new Set([...foldedInto].flatMap(([h, c]) => (referred.has(part.atoms[h].id) ? [c] : [])));

  const configuration = (c: number): Tetrahedral | undefined => {
    const t = tetra.get(c);
    if (!t) return undefined;
    const order = t.neighbours.map((n) => (n === -1 || foldedInto.has(n) ? -1 : at.get(n)!));
    // the H last, as the engine has it: each place it moves turns the sense
    const h = order.indexOf(-1);
    if (h < 0) return { neighbours: order, volume: t.volume };
    const moves = order.length - 1 - h;
    const neighbours = [...order.slice(0, h), ...order.slice(h + 1), -1];
    return { neighbours, volume: (moves % 2 ? -t.volume : t.volume) as 1 | -1 };
  };
  // a star at a haptic bond's end: the pi system it stands for (an H of a stereocentre is none of one)
  const pi = new Map<number, number[]>();
  for (const [star, atoms] of piSystems(part, drawing)) if (atoms.every((i) => at.has(i))) pi.set(star, atoms.map((i) => at.get(i)!));
  const el = readIn(part);
  const built: LayoutInput = {
    atoms: kept.map((i) => {
      const t = configuration(i);
      return {
        el: el(part.atoms[i]),
        ...(part.atoms[i].charge ? { charge: part.atoms[i].charge } : {}),
        hs: drawing.atoms[i].hs + (folded.get(at.get(i)!)?.length ?? 0),
        ...(t ? { tetra: t } : {}),
        ...(pi.has(i) ? { pi: pi.get(i)! } : {}),
        ...(straight.has(i) ? { linear: true } : {}),
        ...(fourForm.has(i) ? { fourForm: fourForm.get(i)! } : {}),
        // (the side its label runs to, where the chemist set it: room left for it there)
        ...(part.atoms[i].labelSide ? { labelSide: part.atoms[i].labelSide } : {}),
        // (the R atoms behind it, whose numbers say how it is written)
        ...(part.atoms[i].abbrev && rNumbersIn(part.atoms[i].el, part.atoms[i].abbrev) ? { behind: part.atoms[i].abbrev } : {}),
        ...(keptH.has(i) ? { hydrogenDrawn: true as const } : {}),
      };
    }),
    bonds: drawing.bonds.flatMap((b, k) => {
      if (foldedInto.has(b.a) || foldedInto.has(b.b)) return [];
      const ct = cisTrans.get(k);
      const stereo: CisTrans | undefined =
        ct && at.has(ct.refs[0]) && at.has(ct.refs[1])
          ? { refs: [at.get(ct.refs[0])!, at.get(ct.refs[1])!], cis: ct.cis }
          : undefined;
      return [{ a: at.get(b.a)!, b: at.get(b.b)!, order: b.order, ...(stereo ? { stereo } : {}) }];
    }),
    ...(axes.length
      ? {
          axes: axes.map((ax) => ({
            atoms: [at.get(ax.atoms[0])!, at.get(ax.atoms[1])!] as const,
            refs: [at.get(ax.refs[0])!, at.get(ax.refs[1])!] as const,
            sense: ax.sense,
          })),
        }
      : {}),
    ...(cumulated.length
      ? {
          cumulated: cumulated.map((x) => ({
            atoms: [at.get(x.atoms[0])!, at.get(x.atoms[1])!] as const,
            refs: [at.get(x.refs[0])!, at.get(x.refs[1])!] as const,
            cis: x.cis,
          })),
        }
      : {}),
  };
  // (a six-bond metal's tridentate meridional or facial as drawn: which donors are across, for the layout to put them so - a picture
  //  made by turning its units round the metal could not make the one of the other)
  const across = tridentatesDrawn(built, kept.map((i) => part.atoms[i]));
  const ids = kept.map((i) => part.atoms[i].id);
  // (which face its metal is on of each ring bound face-on with unlike groups on it, as the drawing shows it: chem/facesDrawn)
  const place = new Map(ids.map((id, k) => [id, k]));
  const faces = unplaced ? [] : facesShown(part).flatMap((f) => ([f.metal, ...f.ring].every((id) => place.has(id)) ? [{ ...f, metal: place.get(f.metal)!, ring: f.ring.map((id) => place.get(id)!) }] : []));
  const input: LayoutInput = across.length || faces.length ? { ...built, ...(across.length ? { arrangements: across } : {}), ...(faces.length ? { faces } : {}) } : built;
  // (a ring in perspective with no depth drawn: the depth the reading worked out, for Clean-up to keep it by)
  const seen = unplaced ? drawing.atoms : withRecognisedDepth(drawing.atoms, drawing.bonds, cageViews);
  // (and one taken for a ring in perspective but not read - its near and far not marked: kept where it is drawn too, since the words ask
  //  the chemist to mark it, by no depth of its own)
  const said = unplaced ? new Map<number, string>() : recognisedSaid(drawing.atoms, drawing.bonds, cageViews);
  const unreadRing = (i: number) => said.has(i) && said.get(i) !== READ_IN_PERSPECTIVE && said.get(i) !== READ_AS_HAWORTH;
  const recognisedAt = new Map(
    kept.flatMap((i, k) => (drawing.atoms[i].z != null ? [] : seen[i].z != null ? [[k, seen[i].z!] as const] : unreadRing(i) ? [[k, 0] as const] : [])),
  );
  const recognised = recognisedAt.size ? { recognised: recognisedAt } : {};
  // A ring bound to a metal atom by atom - ferrocene drawn by hand, a bond
  // from the iron to each carbon - or a chain of three or more (an allyl)
  // is given to the engine as a haptic bond's is, a star at its centre
  // bonded to the metal, and laid out face-on (the maintainer, 2026-10-13);
  // laid out, the bonds to its atoms become that one bond (chem/eta, the
  // maintainer, 2026-10-17).
  const bound = etaBondedAtomByAtom(input);
  const hBonds = new Set(drawing.bonds.flatMap((b) => (!ofTheStructure(b) && at.has(b.a) && at.has(b.b) ? [pairKey(at.get(b.a)!, at.get(b.b)!)] : [])));
  const hydrogen = hBonds.size ? { hydrogenBonds: hBonds } : {};
  const placed = unplaced ? { unplaced: true as const } : {};
  if (!bound.length) return { input, ids, folded, ...withOcts, ...recognised, ...hydrogen, ...placed, ...lost };
  const dropped = new Set(bound.flatMap((r) => r.bonds));
  const atoms = [...input.atoms];
  const bonds = input.bonds.filter((_, i) => !dropped.has(i));
  for (const r of bound) {
    atoms.push({ el: "*", hs: 0, pi: r.ring });
    bonds.push({ a: atoms.length - 1, b: r.metal, order: 1 });
  }
  const systems = bound.map((r) => ({ metal: ids[r.metal], atoms: r.ring.map((a) => ids[a]) }));
  return { input: { ...input, atoms, bonds }, ids, folded, bound: systems, ...withOcts, ...recognised, ...hydrogen, ...placed, ...lost };
}

const pairKey = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);

/**
 * `job` with its sugars laid out flat, where they are to be: this Clean-up asks it (`flat`: *Chairs* *Flat*, or *Draw flat* -
 * lib/chem/cleanUpOptions), or a sugar's ring of the part is drawn in perspective already - kept as it lies (chem/projectionKept), and not
 * drawn again as Meno's chair. A depth that holds no projection the chemist chose (`LayoutJob.depthLost`, `depthOwn`: a ring off its
 * places, Meno's own chair of every unit) keeps nothing. Else as it is: each sugar a chair where it is known which (lib/layout/sugarChairs).
 */
export function withSugarsAsAsked(job: LayoutJob, part: Model, flat = false): LayoutJob {
  // (in depth: a depth stored that still holds a projection, or a ring read as drawn in perspective with none - `LayoutJob.recognised`)
  const stored = (id: number) => part.atoms.find((a) => a.id === id)?.z != null && !job.depthLost?.has(id) && !job.depthOwn?.has(id);
  const inDepth = job.ids.flatMap((id, i) => (stored(id) || job.recognised?.has(i) ? [i] : []));
  const units = inDepth.length ? factsOf(job.input).sugars.unitAt : new Map<number, number>();
  const kept = inDepth.some((i) => units.has(i));
  return flat || kept ? { ...job, input: { ...job.input, sugarsFlat: true } } : job;
}

/**
 * The engine's layout of `job` as edits to `model`: the part where it was
 * - its middle kept - but laid out afresh, at the style's bond length;
 * its wedges, and only those, the ones the engine draws; each H the engine
 * draws the centre's own, where it had one, and new where not; the rest of
 * its H taken away. Given the drawing's `style`, a bond from a label to one
 * at a terminal atom is drawn long enough for the two (roomForLabels).
 * Throws, changing nothing, if the new drawing would not say the
 * stereochemistry the old one said. `flat`: a ring in perspective laid
 * out flat as well, none kept (a chair's *Draw flat*) - and with none asked, a ring system the engine was asked to lay flat
 * (`ringsAskedFlat`). `placed`: the
 * layout is where the drawing is already, at the page's scale over the
 * style's bond length (a part drawn between the rest's atoms, lib/layout
 * around), and is not moved to the part's middle.
 */
export const relayoutFrom = (model: Model, part: Model, job: LayoutJob, given: Layout2D, style?: DrawingStyle, flat = false, placed = false): Relayout => atOnce(relayingFrom(model, part, job, given, style, flat, placed));

/** `relayoutFrom`, a step at a time (utils/inTurns `Steps`), so that the page goes on while a large structure is taken on. */
export function* relayingFrom(model: Model, part: Model, job: LayoutJob, given: Layout2D, style?: DrawingStyle, flat = false, placed = false): Steps<Relayout> {
  const { input, ids } = job;
  // (the drawing's own atoms: the stars given for rings bound atom by atom are not)
  const n = ids.length;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  // (a four-bond metal's donors opposite each other as they were drawn: transplatin cleaned up is transplatin - but not a plugin's drawing, which gives none)
  const keptAsDrawn = job.asNew ? new Set(ids.flatMap((id, i) => (job.arranged?.has(id) ? [i] : []))) : job.loose?.size ? new Set(ids.flatMap((_, i) => (job.loose!.has(i) ? [] : [i]))) : undefined;
  // (with the drawing's style, its labels as they would be drawn where the layout puts them: what a crowded donor's groups must
  // keep clear of)
  const labels = style ? labelsDrawn(model, ids, style) : undefined;
  // (which way a metal's donors read is found again below, once they stand where they are drawn)
  const toMetals = new Set(input.bonds.flatMap(({ a, b }) => (isMetal(input.atoms[a].el) ? [b] : isMetal(input.atoms[b].el) ? [a] : [])));
  const unread = given.reads?.map((r, i) => (toMetals.has(i) ? undefined : r));
  const bare = given.reads?.some((r, i) => r && toMetals.has(i)) ? { ...given, reads: unread?.some(Boolean) ? unread : undefined } : given;
  // (one the layout was given the arrangement of, and shows it plainly, has nothing to be put right)
  const shown = new Set((input.arrangements ?? []).flatMap((x) => (x.pairs.length === 2 && shownAcross(bare, x) ? [x.metal] : [])));
  const opposite = shown.size ? new Set(ids.flatMap((_, i) => ((keptAsDrawn?.has(i) ?? true) && !shown.has(i) ? [i] : []))) : keptAsDrawn;
  yield;
  const places = ids.map((id) => byId.get(id)!);
  // (a ring that caps a metal, before the rest is asked how it lies: each of its donors across from the one it is drawn across from)
  const capped = crownsRoom(input, bare, (m, donors) => {
    if (opposite && !opposite.has(m)) return undefined;
    if (donors.some((d) => !places[d])) return undefined;
    const partner = pairingDrawn(donors.map((d) => ownMath.atan2(places[d].y - places[m].y, places[d].x - places[m].x)));
    return partner ? new Map(donors.map((d, i) => [d, donors[partner[i]]])) : undefined;
  });
  const lined = octahedraKept(job, opposite && !opposite.size ? capped : oppositesKept(places, input, capped, opposite, labels, job.hydrogenBonds));
  const shaped = shapesLaid(job, chelatesRoom(input, metalPairEven(input, lined)));
  const laid = shaped === bare ? given : labelsClear(input, shaped);
  yield;
  // (a six-bond metal with a tridentate - three of its donors in one ligand - laid out other than as three lines through it: the
  // layout cannot yet put a fused tridentate's metal on its spokes, and a picture off the lines can show two donors
  // side by side that are across - refused, saying so, rather than drawn so)
  for (const [i, a] of input.atoms.entries()) {
    // (a macrocycle's metal is no such case: its donors close round it, and it keeps the square they are drawn in - ringSystem metalHub)
    if (i >= n || !sixWithTridentate(input, i) || donorsCloseRound(input, i)) continue;
    const round = input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
    const ways = round.map((o) => ownMath.atan2(laid.y[o] - laid.y[i], laid.x[o] - laid.x[i]));
    const onLines = ways.every((t) => {
      const u = (t - ways[0]) / (Math.PI / 3);
      return Math.abs(u - Math.round(u)) * (Math.PI / 3) < (5 * Math.PI) / 180;
    });
    if (!onLines) throw new Error(`the ${a.el} with its tridentate could not be laid out as three lines through it, so nothing was moved`);
  }
  // (a metal's donors, asked for once: one written by its name - OMs, OAc, PPh3 - read as the group it stands for, as identity reads the
  //  drawing. A label has no valence of its own: a metal bound to one, its oxidation state not counted, would pass for one nothing is asked of)
  let donors: (ReturnType<typeof donorsRead> & { at: (i: number) => number }) | null = null;
  const read = () => {
    if (donors) return donors;
    const whole = labelsDrawnOut(part);
    const places = whole === part ? null : new Map(whole.atoms.map((a, j) => [a.id, j]));
    return (donors = places ? { ...donorsRead(whole), at: (i) => places.get(ids[i]) ?? i } : { input, view: viewOf(input), at: (i) => i });
  };
  // (a four-bond metal drawn in one form - the X or the upright cross, by the chemist, or a plugin's for an arrangement its input
  // gave - laid out in the other would say another thing of its arrangement: refused, saying so, its donors left as drawn; the X
  // grown as the X where its donors go on is backlog 118)
  for (const [i, a] of input.atoms.entries()) {
    if (!a.fourForm || i >= n) continue;
    const round = input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
    const off = (turn: number) =>
      round.reduce((sum, o) => {
        const t = (ownMath.atan2(laid.y[o] - laid.y[i], laid.x[o] - laid.x[i]) * 180) / Math.PI - turn;
        return sum + Math.abs(t - 90 * Math.round(t / 90));
      }, 0);
    // (not one bound to a pi system's centre or to another metal: its form is no X or cross)
    if (round.length !== 4 || round.some((o) => input.atoms[o].el === "*" || drawnRoundMetal.has(input.atoms[o].el))) continue;
    // (one its text gives the arrangement of, surely square planar, is as well drawn as the upright cross, which states its pairs there too:
    //  whether they are the text's is asked of the drawing, chem/fromSmiles `marksKept`)
    const eitherWay = !!job.arranged?.has(ids[i]) && !!squarePlanarMetal(read().view, read().at(i), donorValence, true)?.sure;
    if (a.fourForm === "x" && off(0) < off(45) - FORM_TIE && !eitherWay) throw new Error(`the ${a.el} drawn as an X could not be laid out as one, so nothing was moved`);
    if (a.fourForm === "cross" && off(45) < off(0) + FORM_TIE) throw new Error(`the ${a.el} drawn as an upright cross could not be laid out as one, so nothing was moved`);
  }
  // at the style's bond length, whatever the drawing's was - a structure put
  // down too large or too small, read from a figure at a wrong scale, comes
  // to the workspace's one style (the maintainer, 2026-10-27): the engine's
  // bond is 1
  const indexOf = new Map(ids.map((id, i) => [id, i]));
  const k = NOMINAL_BOND_LENGTH;
  const was = ids.map((id) => byId.get(id)!);
  const mid = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / (xs.length || 1);
  const ox = mid(was.map((a) => a.x));
  const oy = mid(was.map((a) => a.y));
  const nx = mid(laid.x.slice(0, n));
  const ny = mid(laid.y.slice(0, n));
  const place = placed ? (x: number, y: number) => ({ x: x * k, y: y * k }) : (x: number, y: number) => ({ x: ox + (x - nx) * k, y: oy + (y - ny) * k });

  // (a square-planar centre whose donors can lie round it more than one way, laid out with none given - not as the chemist drew
  // it, or drawn so and still marked: the upright cross, marked "which donors are next to each other is not given")
  const nbOf = input.atoms.map(() => [] as number[]);
  for (const b of input.bonds) {
    nbOf[b.a].push(b.b);
    nbOf[b.b].push(b.a);
  }
  const notGiven = (i: number) => arrangedCentre(input.atoms[i].el, nbOf[i].length + (input.atoms[i].hs ?? 0)) && arrangementNotGiven(read().input, read().view, read().at(i));
  const open = (i: number) => {
    const was = byId.get(ids[i]);
    const marked = arrangementMarked(was, model.atoms, model.bonds);
    // (a metal as the chemist drew it - four donors in their form, six on a chemist's spokes - or whose arrangement the input gave:
    // never marked, but where it was marked already and is still as it was)
    // (a chelated square-planar centre has no form of its own to keep: drawn so where it was not laid out anew, as six donors are)
    const chelated = nbOf[i].length === 4 && nbOf[i].some((d) => {
      // (any two of its donors joined other than through it)
      const seen = new Set([d, i]);
      for (const todo = [d]; todo.length; )
        for (const w of nbOf[todo.pop()!]) {
          if (seen.has(w)) continue;
          if (nbOf[i].includes(w)) return true;
          seen.add(w);
          todo.push(w);
        }
      return false;
    });
    // (and one with a hydrogen counted on it, not drawn: no drawing of it says where that hydrogen is)
    const drawnSo = !input.atoms[i].hs && (nbOf[i].length === 6 || chelated ? !job.asNew : !!input.atoms[i].fourForm);
    if ((drawnSo && !marked) || job.arranged?.has(ids[i])) return false;
    return notGiven(i);
  };
  // (laid flat, a chair drawn by hand: each centre whose group its reading could not place - drawn half way between its
  //  two places - left open, and why: lib/chem/perception/projection/depth)
  // (laid flat: every ring, or - *Perspective* *Flat* - the ring systems of two rings and more, a ring on its own kept)
  const asked = ringsAskedFlat(job);
  const laidFlat = (i: number) => flat || asked.has(i);
  const unplaced = new Map<number, string>();
  if (flat || asked.size) {
    const d = drawingOf(part);
    for (const [i, words] of recognisedSaid(d.atoms, d.bonds, cageViews)) if (words === BETWEEN_AXIAL_AND_EQUATORIAL && laidFlat(indexOf.get(part.atoms[i].id) ?? -1)) unplaced.set(part.atoms[i].id, words);
  }
  // (a centre said to be shown by nothing, and stated by nothing since: so still - projections/shownByPlace)
  const openStill = (i: number) => byId.get(ids[i])?.stereoCentre === false && !input.atoms[i].tetra;
  const atoms: Relayout["atoms"] = ids.map((id, i) => ({
    id,
    ...place(laid.x[i], laid.y[i]),
    ...(laid.depth[i] != null ? { z: laid.depth[i]! * k } : {}),
    ...(laid.solid[i] && input.atoms[i].tetra ? { stereoCentre: true } : openStill(i) ? { stereoCentre: false } : {}),
    ...(open(i) ? { arrangementOpen: true } : {}),
    ...(unplaced.has(id) ? { configurationOpen: unplaced.get(id)! } : {}),
    ...(job.unwedged?.has(id) ? { unwedged: job.unwedged.get(id)! } : {}),
  }));
  // a ring system the drawing shows in perspective, that the engine lays flat - a chair, a Haworth ring - kept where it is, depth and
  // all, and what is flat on it laid out onto it (chem/projectionKept; the maintainer, 2026-11-13)
  // - and a ring in perspective drawn with no depth, recognised as one (lib/chem/perception/projection/depth), kept so too, by the depth worked out for it:
  // the recognition changes nothing in the document, so no depth is stored for it, and its centres stay as the reading finds them
  const recognised = new Map([...(job.recognised ?? [])].filter(([i]) => !laidFlat(i)));
  yield;
  const kept = projectionsKept(
    input,
    was.map((a, i) => {
      // (laid out flat: no ring kept in perspective - none is given a depth to keep it by)
      if (i >= n || laidFlat(i)) return undefined;
      // (a depth that no longer holds a projection keeps no ring: `LayoutJob.depthLost`)
      const z = (job.depthLost?.has(a.id) ? undefined : a.z) ?? recognised.get(i);
      return { x: a.x, y: a.y, ...(z != null ? { z } : {}), ...(a.stereoCentre ? { stereoCentre: true } : openStill(i) ? { stereoCentre: false } : {}) };
    }),
    (i) => laid.depth[i] == null,
    (i) => place(laid.x[i], laid.y[i]),
    k,
  );
  for (const [i, spot] of kept.places) {
    // (a part drawn between the rest's atoms lies where it was put, the ring in perspective held with the rest)
    if (placed && !kept.projected.has(i)) continue;
    const stored = !recognised.has(i);
    atoms[i] = { id: ids[i], x: spot.x, y: spot.y, ...(stored && spot.z != null ? { z: spot.z } : {}), ...(stored && spot.stereoCentre != null ? { stereoCentre: spot.stereoCentre } : {}) };
  }
  // each label read the way the layout found runs into less - on an upright bond HO for OH, H2N for NH2 (lib/layout metrics
  // `readingsChosen`); one a bond ran through, on its row on a free side, NH or HN (lib/layout engine `readClear`) - as it was
  // measured: never one whose side the chemist set (that is the engine's input too), nor one on a ring kept in
  // perspective, whose labels keep their own rule (projections/haworthLabels), nor one on a cage drawn as a solid - one on a bridge
  // drawn across flat rings, in depth, reads as on a flat ring. And each label on a group of a sugar's chair the layout draws, read as
  // the chairs put it to where only that clears it of another, HO for OH (lib/layout/chairTurns). Every other reading Clean-up lets
  // go (`relayout`)
  const inPerspective = (a: number) => laid.solid[a] || !!laid.marked?.[a];
  if (laid.reads) {
    const chairs = new Set(
      laid.solid.some((s) => s)
        ? factsOf(input)
            .sugars.units.filter((u) => u.atoms.every((a) => inPerspective(a) && !kept.places.has(a)))
            .flatMap((u) => u.atoms)
        : [],
    );
    for (let i = 0; i < n; i++) {
      const read = laid.reads[i];
      if (!read || kept.places.has(i) || byId.get(ids[i])?.labelSide) continue;
      const onChair = !chairs.has(i) && nbOf[i].some((j) => chairs.has(j));
      if (!onChair && (laid.depth[i] != null || nbOf[i].some((j) => kept.places.has(j) || inPerspective(j)))) continue;
      atoms[i] = { ...atoms[i], reads: read };
    }
  }
  // each star at its pi system's centre, as a written-out label's: cod's
  // C=C, as well as a ring
  input.atoms.forEach((a, i) => {
    if (i < n && a.pi?.length) atoms[i] = { ...atoms[i], x: mid(a.pi.map((j) => atoms[j].x)), y: mid(a.pi.map((j) => atoms[j].y)) };
  });
  // the H the engine draws: a centre's own where it had one - and, drawn though *Hydrogens* *None* asked for none, marked so (chem/hydrogensAsked)
  const spare = new Map([...job.folded].map(([c, hs]) => [c, [...hs]]));
  const hydrogenOf = new Map<number, number | { added: number }>();
  const added: NonNullable<Relayout["added"]> = [];
  const unasked = hydrogensKept(job, laid);
  for (const h of laid.hydrogens) {
    // (a centre of a projection says its configuration by the drawing: no H drawn to carry a wedge, and those it has stay as they are)
    if (kept.projected.has(h.on)) continue;
    const own = spare.get(h.on)?.shift();
    const p = place(h.at.x, h.at.y);
    const marked = unasked.has(h.on) ? { hydrogenKept: true as const } : {};
    if (own != null) {
      atoms.push({ id: own, ...p, ...marked });
      hydrogenOf.set(h.on, own);
    } else {
      hydrogenOf.set(h.on, { added: added.length });
      added.push({ ...p, on: ids[h.on], stereo: "none", ...marked });
    }
  }
  const removed = [...spare].filter(([c]) => !kept.projected.has(c)).flatMap(([, hs]) => hs);

  // the wedges: those the engine draws, and no others in the part
  const gone = new Set(removed);
  const inPart = new Set(part.atoms.map((a) => a.id));
  const wedgeOn = new Map<number, { stereo: "up" | "down"; narrow: number }>();
  for (const w of laid.wedges) {
    if (kept.projected.has(w.from)) continue;
    const from = ids[w.from];
    const to = w.to === -1 ? hydrogenOf.get(w.from)! : ids[w.to];
    if (typeof to === "object") {
      const h = added[to.added];
      h.stereo = w.stereo;
      h.narrow = from;
      continue;
    }
    const bond = model.bonds.find((b) => (b.a === from && b.b === to) || (b.a === to && b.b === from));
    // (a wedge on a single bond only: one put on a double or triple bond - at an atom with too many bonds, say - is no wedge)
    if (bond && bond.order === 1) wedgeOn.set(bond.id, { stereo: w.stereo, narrow: from });
  }
  // a ring in perspective (face-on to a metal, or turned on its bond): its
  // near edges bold, a bond toward the viewer a wedge narrow at its far
  // end, the rest of it plain
  const boldOnes = new Set(laid.bold.map(([u, v]) => pairKey(ids[u], ids[v])));
  // (and a cluster's metals in contact, dashed)
  const dashedOnes = new Set(laid.dashed.map(([u, v]) => pairKey(ids[u], ids[v])));
  const farEnd = new Map(laid.toward.map(([u, v]) => [pairKey(ids[u], ids[v]), ids[u]]));
  const display = (b: Bond): Pick<Bond, "display" | "narrow"> | null => {
    const u = indexOf.get(b.a);
    const v = indexOf.get(b.b);
    if (u == null || v == null || b.endpoints?.length) return null;
    if (laid.depth[u] == null || laid.depth[v] == null) {
      // (a look of depth - a Haworth ring's near edge, bold and wedge-shaped - on a bond whose two ends were drawn with depth, laid out
      //  flat (*Draw flat*): plain, since it stated only the depth that is gone, and wedge-shaped on a flat ring would read as a
      //  configuration. A look the chemist gave a flat bond stays)
      // (only where the structure is laid out flat - Draw flat: a projection Clean-up keeps keeps its depth and its looks)
      // (or drawn by hand with none, and read as drawn in perspective by those bold bonds: `LayoutJob.recognised`)
      const deep = (id: number) => byId.get(id)?.z != null || !!job.recognised?.has(indexOf.get(id)!);
      return laidFlat(u) && laidFlat(v) && (b.display === "bold" || b.display === "wedge") && deep(b.a) && deep(b.b) ? { display: undefined } : null;
    }
    const key = pairKey(b.a, b.b);
    const far = farEnd.get(key);
    if (far != null) {
      return b.display === "wedge" && b.narrow === far ? null : { display: "wedge", narrow: far };
    }
    const want = boldOnes.has(key) ? "bold" : dashedOnes.has(key) ? "dashed" : undefined;
    return want === b.display || (!want && b.display !== "bold" && b.display !== "wedge") ? null : { display: want };
  };
  // (a sugar's chair's centre left open: its group's bond wavy, as the chair tool draws one)
  const wavyOnes = new Set((laid.wavy ?? []).map(([u, v]) => pairKey(ids[u], ids[v])));
  // (a line - hashes drawn as a line, a bold line - read as the wedge it states at a centre the engine puts its own wedge on: plain, the
  //  engine's wedge stating that centre, so that no centre is stated twice: chem/drawing `linesStating`)
  const wedgedHere = new Set(laid.wedges.filter((w) => !kept.projected.has(w.from)).map((w) => ids[w.from]));
  const stated = linesStating(part);
  // (a label Meno reads as words - none that holds a group of its own -, on three bonds, its first letter a carbon's, say: what its wedge says of the group in it is the
  //  chemist's, and is kept as they drew it, the other way up where its three bonds now go round the other way)
  for (const id of job.unwedged?.keys() ?? []) {
    const i = indexOf.get(id);
    const own = i == null || byId.get(id)!.abbrev || !WORDS_CENTRE.test(byId.get(id)!.el) ? null : wedgesOfWords(model, id, (j) => atoms[indexOf.get(j)!]);
    if (!own) continue;
    for (const [bond, stereo] of own) wedgeOn.set(bond, { stereo, narrow: id });
    const { unwedged: _said, ...rest } = atoms[i!];
    atoms[i!] = rest;
  }
  const bonds: Relayout["bonds"] = model.bonds.flatMap((b): Relayout["bonds"] => {
    if (!inPart.has(b.a) || !inPart.has(b.b) || gone.has(b.a) || gone.has(b.b)) return [];
    const w = wedgeOn.get(b.id);
    const at = stated.get(b.id);
    const d = at != null && wedgedHere.has(at) ? { display: undefined } : display(b);
    if (w) return [{ id: b.id, stereo: w.stereo, narrow: w.narrow, ...d }];
    if (wavyOnes.has(pairKey(b.a, b.b))) return b.stereo === "wavy" && !d ? [] : [{ id: b.id, stereo: "wavy", ...d }];
    // (a wedge on a group of a projection's centre is read as it was drawn: out, behind)
    const onProjection = kept.projected.has(indexOf.get(b.a) ?? -1) || kept.projected.has(indexOf.get(b.b) ?? -1);
    if ((b.stereo === "up" || b.stereo === "down") && !onProjection) return [{ id: b.id, stereo: "none", ...d }];
    if (d) return [{ id: b.id, stereo: b.stereo, narrow: b.narrow, ...d }];
    return [];
  });
  // each η3-allyl posed as the maintainer draws one (2026-10-18): its
  // middle carbon away from its metal, its arc towards it
  const systems = [
    ...(job.bound ?? []),
    ...part.bonds.flatMap((b) => {
      if (!b.endpoints?.length || b.attach === "any") return [];
      const star = byId.get(b.b)?.el === "*" ? b.b : b.a;
      return [{ metal: star === b.b ? b.a : b.b, atoms: b.endpoints, star }];
    }),
  ];
  // (first each group on its ends on the side it was drawn on, or its text or its places in 3D state: chem/allylEnds)
  const drawn = drawingOf(part);
  const pi = piSystems(part, drawn);
  const placeIn = (i: number) => drawn.index.get(ids[i]) ?? -1;
  const told = job.unplaced ? allylEndsStated(part, drawn, pi, input.bonds.map((b) => ({ a: placeIn(b.a), b: placeIn(b.b), ...(b.stereo ? { stereo: { refs: [placeIn(b.stereo.refs[0]), placeIn(b.stereo.refs[1])] as const, cis: b.stereo.cis } } : {}), ...(b.allyl ? { allyl: b.allyl } : {}) }))) : undefined;
  const ends = allylEndsKept(atoms, added, part, drawn, pi, statedAt(input, placeIn), told);
  if (!ends) throw new Error("the structure could not be laid out keeping each group on its side of an allyl's end, so nothing was moved");
  // (and one no side is given of on a wavy bond)
  for (const look of ends) {
    const k = bonds.findIndex((b) => b.id === look.id);
    if (k < 0) bonds.push(look);
    else bonds[k] = { ...bonds[k], ...look };
  }
  // (what a wedge or a depth is on is not turned over: it would state the other hand)
  const handed = new Set([...laid.wedges.flatMap((w) => [ids[w.from], ids[w.to]]), ...atoms.flatMap((a) => (a.z ? [a.id] : []))]);
  const posed = poseAllyls(atoms, added, part, systems, style, handed);
  // each ring or chain bound to its metal atom by atom: one bond to its
  // centre - an allyl's, its arc's middle - for the bonds to its atoms (chem/eta)
  const eta: NonNullable<Relayout["eta"]> = [];
  if (job.bound?.length) {
    const placedAt = new Map(atoms.map((a) => [a.id, a]));
    for (const [i, sys] of job.bound.entries()) {
      const inSys = new Set(sys.atoms);
      const drop = part.bonds.filter((b) => (b.a === sys.metal && inSys.has(b.b)) || (b.b === sys.metal && inSys.has(b.a))).map((b) => b.id);
      const at = sys.atoms.map((id) => placedAt.get(id)!);
      const chain = allylChain({ endpoints: sys.atoms }, part.bonds);
      const metal = placedAt.get(sys.metal);
      const centre = chain && metal ? allylCurve(placedAt.get(chain[0])!, placedAt.get(chain[1])!, placedAt.get(chain[2])!).middle : { x: mid(at.map((a) => a.x)), y: mid(at.map((a) => a.y)) };
      // (in depth with its ring, as the engine's star is: Clean-up done again would else give it one, an undo step for nothing moved)
      const depth = laid.depth[n + i];
      eta.push({ metal: sys.metal, atoms: sys.atoms, bonds: drop, ...centre, ...(depth != null ? { z: depth * k } : {}) });
    }
  }
  const dropped = new Set(eta.flatMap((e) => e.bonds));
  const change: Relayout = { atoms, bonds: dropped.size ? bonds.filter((b) => !dropped.has(b.id)) : bonds, added, removed, ...(eta.length ? { eta } : {}) };
  yield;
  if (style) roomForLabels(part, change, style);
  yield;
  if (style && posed.length) allylLinesSeen(part, change, style, posed);
  if (part.atoms.some((a) => isMetal(readAs(a)))) yield* clearingAtMetals(part, change, style, placed);
  yield;
  // (its middle kept: what was moved since it was put there - a star to its pi system's centre, an allyl posed, a terminal atom set out for
  //  its label - moves the middle too, and Clean-up done again would move the whole by as much each time. Of the atoms it was put there by,
  //  the drawing's own, first in the list. A ring kept in perspective is where it was, and the rest is on it)
  if (!placed && !kept.places.size) {
    const now = change.atoms.slice(0, n);
    movedBy(change, ox - mid(now.map((a) => a.x)), oy - mid(now.map((a) => a.y)));
  }
  change.gaps = gapsOf(part, job, change, laid.wedges.filter((w) => w.to >= 0 && w.to < n && !kept.projected.has(w.from)));
  // (and never a layout with two atoms on each other, or an atom on a bond,
  // where the drawing had none: a picture that misstates the structure - a
  // bond hidden under another, its wedge with it - is worse than the old one.
  // Where it keeps the stereochemistry, it is refused carrying the layout,
  // each atom that lies on another marked: the least-faulty drawing there is,
  // which a structure placed takes - docs/LAYOUT-2D.md, *When the layout
  // cannot draw it right*)
  yield;
  if (overlapsMade(part, change).length) {
    throw stereoDiffers(part, change, job) ? new Error(OVERLAPS_REFUSED) : new OverlapsRefused(overlapsMarked(part, change));
  }
  yield;
  const differs = stereoDiffers(part, change, job);
  if (differs === "gained") {
    throw new Error("laid out, the structure would show a configuration its drawing does not state - a double bond drawn straight on, or with both groups of one end on one side of it, say - so nothing was moved");
  }
  if (differs) {
    throw new Error("the structure could not be laid out keeping its stereochemistry, so nothing was moved");
  }
  return change;
}

/**
 * What the engine is given of `job`, a layout of `part`: its input, with each allyl's end no side is given of as where its wavy bond goes
 * (lib/chem/perception/allylEnds `allylEndsLaid`). The sides are the drawing's, or what a structure not drawn yet states.
 */
export function inputLaid({ input, ids, unplaced }: LayoutJob, part: Model): LayoutInput {
  if (!allylsBound(input).length) return input;
  const { centres, doubles } = statedAt(input);
  const sides = new Map(input.bonds.flatMap((b, k) => (b.allyl ? [[k, b.allyl] as const] : [])));
  if (!unplaced) {
    const drawing = drawingOf(part);
    const drawn = new Map([...allylEndsDrawn(part, drawing, piSystems(part, drawing))].map(([k, side]) => [pairKey(part.atoms[drawing.bonds[k].a].id, part.atoms[drawing.bonds[k].b].id), side]));
    input.bonds.forEach((b, k) => {
      const side = drawn.get(pairKey(ids[b.a], ids[b.b]));
      if (side) sides.set(k, side);
    });
  }
  return allylEndsLaid(input, sides, centres, doubles);
}

/**
 * What `change` puts on each other in `part` that the drawing did not:
 * each two atoms closer than utils/onEachOther's ON_EACH_OTHER of a bond ("a|b"), and each atom
 * that close to a bond it is not an end of, along its middle ("a@b-c") - by
 * ids, an H the change adds by its place among `added`, negative. Stars of
 * haptic bonds, and haptic bonds, are left out: they lie over their pi
 * systems by design.
 */
export function overlapsMade(part: Model, change: Relayout): string[] {
  const { was, bondsWere, now, bondsNow } = drawnBothWays(part, change);
  const before = new Set(onEachOther(was, bondsWere));
  return onEachOther(now, bondsNow).filter((k) => !before.has(k));
}

/**
 * `part`'s atoms and plain bonds, by id, as drawn (`was`, `bondsWere`) and as `change` lays them out (`now`, `bondsNow`: an H it adds
 * by its place among `added`, negative) - stars of haptic bonds, and haptic bonds, left out: they lie over their pi systems by design.
 */
function drawnBothWays(part: Model, change: Relayout) {
  const gone = new Set(change.removed ?? []);
  const unbonded = new Set((change.eta ?? []).flatMap((e) => e.bonds));
  const star = new Set(part.atoms.filter((a) => a.el === "*").map((a) => a.id));
  const was = new Map(part.atoms.filter((a) => !star.has(a.id)).map((a) => [a.id, { x: a.x, y: a.y }]));
  const now = new Map([...was].filter(([id]) => !gone.has(id)));
  for (const a of change.atoms) if (now.has(a.id)) now.set(a.id, { x: a.x, y: a.y });
  (change.added ?? []).forEach((h, i) => now.set(-1 - i, { x: h.x, y: h.y }));
  const plain = part.bonds.filter((b) => !b.endpoints?.length && !star.has(b.a) && !star.has(b.b));
  const bondsWere = plain.map((b) => [b.a, b.b] as const);
  const bondsNow = [
    ...plain.filter((b) => !gone.has(b.a) && !gone.has(b.b) && !unbonded.has(b.id)).map((b) => [b.a, b.b] as const),
    ...(change.added ?? []).map((h, i) => [h.on, -1 - i] as const),
  ];
  return { was, bondsWere, now, bondsNow };
}

/**
 * The gaps of the layout `change` makes of `part`: where two of its bonds cross and their atoms do not all carry a depth, which passes behind,
 * from the configuration `job` gives and the wedges drawn (`wedges`, by the job's atoms) - lib/chem/perception/projection/crossed - and none
 * where these do not say. Every path a structure is laid out by comes through here, so each gives the same.
 */
function gapsOf(part: Model, job: LayoutJob, change: Relayout, wedges: readonly DrawnWedge[]): LaidGaps {
  const at = new Map(change.atoms.map((a) => [a.id, a]));
  const idOf = new Map(part.bonds.map((b) => [pairKey(b.a, b.b), b.id]));
  const gaps = { among: part.bonds.map((b) => b.id), behind: [] as { back: number; front: number }[] };
  const { atoms, bonds } = job.input;
  // (a star standing for a ring bound atom by atom is no atom of the drawing: at its ring's centre)
  const places = atoms.map((a, i): { x: number; y: number; z?: number } => {
    const own = i < job.ids.length ? at.get(job.ids[i]) : undefined;
    if (own) return own;
    const ring = (a.pi ?? []).flatMap((j) => at.get(job.ids[j]) ?? []);
    return { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length };
  });
  const id = (k: number) => (bonds[k].a < job.ids.length && bonds[k].b < job.ids.length ? idOf.get(pairKey(job.ids[bonds[k].a], job.ids[bonds[k].b])) : undefined);
  const deep = (k: number) => places[bonds[k].a].z != null && places[bonds[k].b].z != null;
  // (a bond to a pi system's centre goes into its ring, not over or under its edges: neither is broken for the other - lib/chem/layout2d)
  const drawn = (k: number) => id(k) != null && !part.bonds.find((b) => b.id === id(k))!.endpoints?.length;
  const asked = crossingsDrawn(bonds, places).filter(({ p, q }) => !(deep(p) && deep(q)) && drawn(p) && drawn(q));
  if (!asked.length) return gaps;
  const mol = perceive(job.input);
  const said = crossedBehind(mol, places, wedges, byStructure(mol), asked);
  // (a ring that caps a metal, its one bridge across the bond to the donor in the middle: ./crownOnMetal)
  const crowns = asked.filter(({ p, q }) => !said.some(({ back, front }) => (back === p && front === q) || (back === q && front === p))).flatMap(({ p, q }) => {
    const back = crownBehind(job.input, wedges, p, q);
    return back == null ? [] : [{ back, front: back === p ? q : p }];
  });
  for (const { back, front } of [...said, ...crowns]) gaps.behind.push({ back: id(back)!, front: id(front)! });
  return gaps;
}

/**
 * `change` with each atom that lies on another atom or on a bond in the layout it makes marked (`onAnother`) - an H it adds too: every
 * one, not only those `overlapsMade` finds new, so that a structure not drawn yet (its atoms all at one point) has each marked.
 */
function overlapsMarked(part: Model, change: Relayout): Relayout {
  const { now, bondsNow } = drawnBothWays(part, change);
  const on = new Set(onEachOther(now, bondsNow).flatMap(lying));
  return {
    ...change,
    atoms: change.atoms.map((a) => (on.has(a.id) ? { ...a, onAnother: true as const } : a)),
    added: (change.added ?? []).map((h, i) => (on.has(-1 - i) ? { ...h, onAnother: true as const } : h)),
  };
}

/**
 * A layout refused for putting an atom on another or on a bond where the drawing had none, its stereochemistry kept: the layout it would
 * have been, each atom lying on another marked (`change`) - what a structure placed is put down as, where it can be laid out no better
 * (chem/cleanUp `drawnAfresh`; docs/LAYOUT-2D.md, *When the layout cannot draw it right*). Its message is any such refusal's.
 */
export class OverlapsRefused extends Error {
  constructor(readonly change: Relayout) {
    super(OVERLAPS_REFUSED);
    this.name = "OverlapsRefused";
  }
}

/**
 * Each η3-allyl among `systems` (a metal and the atoms it binds as one -
 * three in a chain) posed as the maintainer draws one (2026-10-18): the
 * ligand it is part of - what is bonded to it, but for its metal - turned
 * whole about the middle of its end carbons so that its middle carbon
 * points away from its metal - its delocalisation curve (lib/chem/allylArc)
 * inside it, on the metal's side - and moved so that the metal's line is
 * seen `LINE_SEEN` of the allyl's own bond long, from past the metal's label
 * (as the style draws it, whichever way it reaches) to short of the
 * curve. A
 * ligand bonded to another metal too, or to its own by another way, is left
 * as it is laid out. `atoms` and `added` (hydrogens new to the drawing) are
 * moved in place.
 */
/** How long the metal's line to an η3-allyl's curve is seen after Clean-up, as a share of the allyl's bond. */
const LINE_SEEN = 0.7;
/** What an allyl's ligand keeps from what else is on its metal, as a share of the allyl's bond, where turning it over or setting the others back gives it. */
const ALLYL_ROOM = 0.8;

function poseAllyls(
  atoms: Relayout["atoms"],
  added: NonNullable<Relayout["added"]>,
  part: Model,
  systems: readonly { metal: number; atoms: readonly number[]; star?: number }[],
  style?: DrawingStyle,
  handed: ReadonlySet<number> = new Set(),
): Posed[] {
  const posed: Posed[] = [];
  if (!systems.length) return posed;
  // (where the metal's line starts, past its label, and where it stops, short of the curve: as the drawing will have them)
  const opts = style ? editorLayoutOptions(style, { minLinePx: 0, ownCuts: false }) : null;
  const zoom = style ? (style.bondLengthPt * 96) / 72 / NOMINAL_BOND_LENGTH : 1;
  const past = (metalEl: string, u: { x: number; y: number }) =>
    opts
      ? labelTrims([{ id: 0, x: 0, y: 0, el: metalEl }, { id: 1, x: u.x, y: u.y, el: "*" }], { a1: 0, a2: 1, order: 1, endpoints: [1] }, opts, zoom).a
      : null;
  const margin = opts ? (opts.labelMarginPx ?? opts.fontPx * 0.16) : 0;
  const el = new Map(part.atoms.map((a) => [a.id, readAs(a)]));
  const at = new Map(atoms.map((a, i) => [a.id, i]));
  for (const sys of systems) {
    const chain = allylChain({ endpoints: [...sys.atoms] }, part.bonds);
    const mi = at.get(sys.metal);
    if (!chain || mi == null || chain.some((id) => !at.has(id))) continue;
    // the ligand: what is bonded to the chain, not through a metal or a haptic bond
    const ligand = new Set<number>(chain);
    const queue = [...chain];
    let alone = true;
    while (queue.length && alone) {
      const u = queue.shift()!;
      for (const b of part.bonds) {
        if (b.endpoints?.length || (b.a !== u && b.b !== u)) continue;
        const v = b.a === u ? b.b : b.a;
        if (v === sys.metal || ligand.has(v)) continue;
        if (drawnRoundMetal.has(el.get(v) ?? "")) {
          alone = false;
          break;
        }
        ligand.add(v);
        queue.push(v);
      }
    }
    if (!alone) continue;
    const p = (id: number) => atoms[at.get(id)!];
    const [e1, m, e2] = chain.map(p);
    const metal = atoms[mi];
    const chord = ownMath.hypot(e2.x - e1.x, e2.y - e1.y);
    if (chord < 1e-9) continue;
    // (its own bond, as laid out)
    const bond = (ownMath.hypot(m.x - e1.x, m.y - e1.y) + ownMath.hypot(m.x - e2.x, m.y - e2.y)) / 2;
    const c = { x: (e1.x + e2.x) / 2, y: (e1.y + e2.y) / 2 };
    // (towards the ligand from its metal, and the way its middle carbon points now)
    const cx = (e1.x + m.x + e2.x) / 3 - metal.x;
    const cy = (e1.y + m.y + e2.y) / 3 - metal.y;
    const d = ownMath.hypot(cx, cy);
    if (d < 1e-9) continue;
    const u = { x: cx / d, y: cy / d };
    // (a chain laid out straight - cinnamyl's, its phenyl beside it - points no way by its middle carbon, which lies between its ends but
    //  for rounding: square to the chain then, on the side away from the metal, so that it is posed the same each time)
    const square = { x: (e1.y - e2.y) / chord, y: (e2.x - e1.x) / chord };
    const straight = ownMath.hypot(m.x - c.x, m.y - c.y) < 1e-6 * bond;
    const side = square.x * u.x + square.y * u.y < -1e-6 ? -1 : 1;
    const points = straight ? { x: side * square.x, y: side * square.y } : { x: m.x - c.x, y: m.y - c.y };
    const theta = ownMath.atan2(u.y, u.x) - ownMath.atan2(points.y, points.x);
    const cos = ownMath.cos(theta);
    const sin = ownMath.sin(theta);
    // (turned about the end carbons' middle; then moved so that the metal's line is seen LINE_SEEN of a bond long between
    // its label and the curve - a label reaching further one side than the other, Pd's "d", taken as drawn; with no style,
    // the curve's middle a bond and a half from the metal)
    const turn = (q: { x: number; y: number }) => {
      const x = q.x - c.x;
      const y = q.y - c.y;
      return { x: c.x + x * cos - y * sin, y: c.y + x * sin + y * cos };
    };
    const [t1, tm, t2] = [e1, m, e2].map(turn);
    // (the curve as the drawing will have it: a double bond's spacing in the style from the chain)
    const middle = allylCurve(t1, tm, t2, opts?.doubleOffsetPx).middle;
    const start = past(el.get(sys.metal) ?? "", u);
    const far = start == null ? 1.5 * bond : start + LINE_SEEN * bond + margin;
    const shift = { x: metal.x + u.x * far - middle.x, y: metal.y + u.y * far - middle.y };
    const move = (q: { x: number; y: number }) => {
      const r = turn(q);
      return { x: r.x + shift.x, y: r.y + shift.y };
    };
    for (const id of ligand) {
      const i = at.get(id);
      if (i != null) atoms[i] = { ...atoms[i], ...move(atoms[i]) };
    }
    for (const h of added) if (ligand.has(h.on)) Object.assign(h, move(h));
    // (a group on one end lying close on what else the metal holds: the ligand turned over about the metal's line, the group to that
    //  line's other side, and what else the metal holds set back from it, as little as gives room)
    const own = atoms.filter((a) => ligand.has(a.id));
    const rest = atoms.filter((a) => !ligand.has(a.id) && a.id !== sys.metal && a.id !== sys.star && el.get(a.id) !== "*");
    const two = besideAllyl(part, sys.metal, ligand);
    const same: Moved = (q) => q;
    const over: Moved = (q) => {
      const along = 2 * ((q.x - metal.x) * u.x + (q.y - metal.y) * u.y);
      return { x: 2 * metal.x + along * u.x - q.x, y: 2 * metal.y + along * u.y - q.y };
    };
    /** Each of the metal's two others turned about it by `by` towards the line's far end, one from either side of it. */
    const back = (by: number): ((id: number) => Moved) | null => {
      const sides = two?.map((side) => Math.sign(u.x * (p(side.root).y - metal.y) - u.y * (p(side.root).x - metal.x)));
      if (!sides || sides[0] * sides[1] !== -1) return null;
      const turned = sides.map((side): Moved => {
        const [cb, sb] = [ownMath.cos(side * by), ownMath.sin(side * by)];
        return (q) => ({ x: metal.x + (q.x - metal.x) * cb - (q.y - metal.y) * sb, y: metal.y + (q.x - metal.x) * sb + (q.y - metal.y) * cb });
      });
      return (id) => (two![0].all.has(id) ? turned[0] : two![1].all.has(id) ? turned[1] : same);
    };
    /** The least there is between the ligand and the rest, and between the metal's two others. */
    const room = (lig: Moved, others: (id: number) => Moved) => {
      const [l, r] = [own.map(lig), rest.map((a) => ({ ...others(a.id)(a), id: a.id }))];
      const apart = (x: { x: number; y: number }, y: { x: number; y: number }) => ownMath.hypot(x.x - y.x, x.y - y.y);
      return Math.min(...l.flatMap((x) => r.map((y) => apart(x, y))), ...(two ? r.flatMap((x) => (two[0].all.has(x.id) ? r.flatMap((y) => (two[1].all.has(y.id) ? [apart(x, y)] : [])) : [])) : []));
    };
    if (room(same, () => same) < ALLYL_ROOM * bond) {
      // (of each step back the roomier of the two ways round, so that Clean-up done again finds the same)
      const roomier = <W extends { room: number }>(ws: readonly W[]) => ws.reduce((x, y) => (y.room > x.room * 1.01 ? y : x));
      const ways = [0, 10, 20, 30, 40].flatMap((deg) => {
        const others = deg ? back((deg * Math.PI) / 180) : () => same;
        return others ? [roomier((own.some((a) => handed.has(a.id)) ? [same] : [same, over]).map((lig) => ({ lig, others, room: room(lig, others) })))] : [];
      });
      const best = ways.find((w) => w.room >= ALLYL_ROOM * bond) ?? roomier(ways);
      for (const a of [...own, ...rest]) atoms[at.get(a.id)!] = { ...a, ...(ligand.has(a.id) ? best.lig : best.others(a.id))(a) };
      for (const h of added) Object.assign(h, (ligand.has(h.on) ? best.lig : best.others(h.on))(h));
    }
    posed.push({ metal: sys.metal, chain, ligand: [...ligand, ...(sys.star != null ? [sys.star] : [])], u });
    if (sys.star != null && at.has(sys.star)) {
      const [f1, fm, f2] = chain.map(p);
      atoms[at.get(sys.star)!] = { ...atoms[at.get(sys.star)!], ...allylCurve(f1, fm, f2).middle };
    }
  }
  return posed;
}

type Moved = (q: { x: number; y: number }) => { x: number; y: number };

/**
 * What `metal` holds beside its allyl, `ligand`, where that is two things each on one bond and joined to nothing else of it - a chloride
 * and a phosphine, say: each the atom bonded to it, and all that hangs there. Null for anything else: a chelate, a bridge, a second ring.
 */
function besideAllyl(part: Model, metal: number, ligand: ReadonlySet<number>): { root: number; all: Set<number> }[] | null {
  const ends = part.bonds.filter((b) => (b.a === metal || b.b === metal) && !b.endpoints?.some((e) => ligand.has(e)));
  if (ends.some((b) => b.endpoints?.length)) return null;
  const roots = ends.map((b) => (b.a === metal ? b.b : b.a)).filter((id) => !ligand.has(id));
  if (roots.length !== 2) return null;
  const two = roots.map((root) => {
    const all = new Set([root]);
    for (const id of all) for (const b of part.bonds) for (const [x, y] of [[b.a, b.b], [b.b, b.a]]) if (x === id && y !== metal) all.add(y);
    return { root, all };
  });
  return two[0].all.has(roots[1]) || two.some(({ all }) => [...all].some((id) => ligand.has(id))) ? null : two;
}

/** An η3-allyl `poseAllyls` posed: its metal, its chain, the ligand it is part of - its star with it - and the way from the metal to it. */
type Posed = { metal: number; chain: number[]; ligand: number[]; u: { x: number; y: number } };

/**
 * Each allyl `poseAllyls` posed moved along its metal's line until that line
 * is seen `LINE_SEEN` of the allyl's bond long as `style` draws it: laid
 * out as the canvas draws it, the line measured from past the metal's label
 * - wherever the label's rules put it - to short of the curve.
 */
function allylLinesSeen(part: Model, change: Relayout, style: DrawingStyle, posed: readonly Posed[]): void {
  const after = relayout({ ...emptyWorkspaceDocument(), model: part, nextId: nextFree(part) }, change).model;
  const lay = drawnAs(after, style);
  const opts = editorLayoutOptions(style, { minLinePx: 0, ownCuts: false });
  const margin = opts.labelMarginPx ?? opts.fontPx * 0.16;
  const at = new Map(after.atoms.map((a) => [a.id, a]));
  const placed = new Map(change.atoms.map((a, i) => [a.id, i]));
  for (const { metal, chain, ligand, u } of posed) {
    const [e1, m, e2] = chain.map((id) => at.get(id));
    if (!e1 || !m || !e2 || !at.has(metal)) continue;
    const middle = allylCurve(e1, m, e2, opts.doubleOffsetPx).middle;
    const line = lay.lines.find((l) => Math.abs(ownMath.hypot(l.x2 - middle.x, l.y2 - middle.y) - margin) < 1e-6);
    if (!line) continue;
    const bond = (ownMath.hypot(m.x - e1.x, m.y - e1.y) + ownMath.hypot(m.x - e2.x, m.y - e2.y)) / 2;
    const by = LINE_SEEN * bond - ownMath.hypot(line.x2 - line.x1, line.y2 - line.y1);
    const shift = (q: { x: number; y: number }) => ({ x: q.x + u.x * by, y: q.y + u.y * by });
    const own = new Set(ligand);
    for (const id of ligand) {
      const i = placed.get(id);
      if (i != null) change.atoms[i] = { ...change.atoms[i], ...shift(change.atoms[i]) };
    }
    for (const h of change.added ?? []) if (own.has(h.on)) Object.assign(h, shift(h));
    for (const e of change.eta ?? []) if (e.metal === metal && e.atoms.every((id) => own.has(id))) Object.assign(e, shift(e));
  }
}

/** Everything `change` places moved by (`dx`, `dy`); as it is where that is nothing but rounding. */
export function movedBy(change: Relayout, dx: number, dy: number): void {
  if (ownMath.hypot(dx, dy) < 1e-12 * NOMINAL_BOND_LENGTH) return;
  for (const q of [...change.atoms, ...(change.added ?? []), ...(change.eta ?? [])]) Object.assign(q, { x: q.x + dx, y: q.y + dy });
}

/**
 * A bond from a label to a label at a terminal atom - O-3H, Mg-Br - drawn
 * long enough for the two to keep their margins: where they would take
 * more of it than their room (lib/chem/layout2d `labelTrims`, as drawing it
 * goes by), the terminal atom set out along it until they fit. The engine
 * lays out bonds of one length, knowing nothing of a style's labels; this is
 * Clean-up's, never done to a bond as drawn. Its way out stays as it was,
 * and so does what any centre says. So too a bond between two metals that
 * no ring holds, whichever atoms are on them: the smaller side set out
 * whole along it, till a third of it is seen between the two - as a bond is
 * whatever its labels (`BOND_SEEN_LEAST`), which else ran the lines of
 * (RO)3Mo to Mo(OR)3, lying, over the o of one.
 */
function roomForLabels(part: Model, change: Relayout, style: DrawingStyle): void {
  // (none drawn out unless a label at a terminal atom has a label beside it: most structures have none)
  const opts = editorLayoutOptions(style, { minLinePx: 0, ownCuts: false });
  const labelled = new Set(part.atoms.filter((a) => showsLabel({ el: a.el, ...chemistry(a) }, opts)).map((a) => a.id));
  const ends = degrees(part.bonds);
  const metals = new Set(part.atoms.filter((a) => isMetal(readAs(a))).map((a) => a.id));
  if (!part.bonds.some((b) => labelled.has(b.a) && labelled.has(b.b) && (ends.get(b.a) === 1 || ends.get(b.b) === 1 || (metals.has(b.a) && metals.has(b.b))))) return;
  const after = relayout({ ...emptyWorkspaceDocument(), model: part, nextId: nextFree(part) }, change).model;
  const crowded = drawnAs(after, style).crowded ?? [];
  const degree = degrees(after.bonds);
  const at = new Map(after.atoms.map((a) => [a.id, a]));
  const placed = new Map(change.atoms.map((a, i) => [a.id, i]));
  for (const { atoms: [p, q], need } of crowded) {
    const end = degree.get(q) === 1 ? q : degree.get(p) === 1 ? p : null;
    const k = end != null ? placed.get(end) : undefined;
    if (end == null || k == null) continue;
    const from = at.get(end === q ? p : q)!;
    const to = at.get(end)!;
    const length = ownMath.hypot(to.x - from.x, to.y - from.y);
    if (length < 1e-9 || need <= length) continue;
    // (a hair over, so that the two are seen to fit, not to share what is left)
    const s = (need * (1 + 1e-6)) / length;
    change.atoms[k] = { ...change.atoms[k], x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s };
  }
  /** The atoms of `side`, at `p` or `q`, moved along the bond between those two till it is `long`, with the hydrogens drawn on them. */
  const setOut = (side: ReadonlySet<number> | null, p: number, q: number, long: number) => {
    if (!side) return;
    const [from, to] = (side.has(q) ? [p, q] : [q, p]).map((id) => at.get(id)!);
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = ownMath.hypot(dx, dy);
    if (length < 1e-9 || long <= length) return;
    const by = (long * (1 + 1e-6)) / length - 1;
    const moved = <T extends { x: number; y: number }>(a: T): T => ({ ...a, x: a.x + dx * by, y: a.y + dy * by });
    for (const id of side) if (placed.has(id)) change.atoms[placed.get(id)!] = moved(change.atoms[placed.get(id)!]);
    for (const h of change.added ?? []) if (side.has(h.on)) Object.assign(h, moved(h));
    for (const e of change.eta ?? []) if (side.has(e.metal)) Object.assign(e, moved(e));
    // (where a second such bond is asked of: from where these are now)
    for (const id of side) at.set(id, moved(at.get(id)!));
  };
  const { atoms, bonds, opts: as, zoom } = asDrawnIn(after, style);
  // (each symbol where it is written, the letter on its atom)
  const shapes = new Map(buildTextLabels(atoms, as, bonds).flatMap((t) => (t.atom != null && !t.beside ? [[t.atom, labelHulls(t, as.fontPx, labelSetOf(as))] as const] : [])));
  for (const b of bonds) {
    const [p, q] = [atoms[b.a1].id, atoms[b.a2].id];
    if (p === q || !metals.has(p) || !metals.has(q) || degree.get(p) === 1 || degree.get(q) === 1) continue;
    const { a, b: other } = labelTrims(atoms, b, as, zoom, undefined, shapes);
    setOut(sideToMove(after, p, q, placed), p, q, (a + other) / (1 - BOND_SEEN_LEAST));
  }
}

/** The labels round each metal of `part`, laid out by `change`, clear of each other and of the other ligands' bonds (./labelsAtMetals): the edits the same, with each label it turns and each ligand it sets elsewhere. `placed`: laid out between atoms that stay, no atom is moved. `middle`: the atoms whose middle stays where it was, as a layout keeps its own - else Clean-up done again would move the whole by as much. */
export function* clearingAtMetals(part: Model, change: Relayout, style?: DrawingStyle, placed = false, middle?: ReadonlySet<number>): Steps<void> {
  const free = nextFree(part);
  const after = relayout({ ...emptyWorkspaceDocument(), model: part, nextId: free }, change).model;
  const clear = yield* labelsClearing(after, style, placed);
  if (clear === after) return;
  const edited = new Map(change.atoms.map((a, i) => [a.id, i]));
  // (the hydrogens Clean-up draws: new atoms, in the order it gives them)
  const added = new Map(after.atoms.filter((a) => a.id >= free).map((a, k) => [a.id, k]));
  clear.atoms.forEach((a, i) => {
    if (a === after.atoms[i]) return;
    const [k, h] = [edited.get(a.id), added.get(a.id)];
    if (k != null) change.atoms[k] = { ...change.atoms[k], x: a.x, y: a.y, ...(a.reads ? { reads: a.reads } : {}) };
    else if (h != null && change.added?.[h]) change.added[h] = { ...change.added[h], x: a.x, y: a.y };
  });
  if (!middle) return;
  const [was, now] = [after, clear].map((m) => m.atoms.filter((a) => middle.has(a.id)));
  const shift = (k: "x" | "y") => was.reduce((s, a, i) => s + a[k] - now[i][k], 0) / (was.length || 1);
  movedBy(change, shift("x"), shift("y"));
}

/**
 * Which side of the bond between `p` and `q` moves as that is drawn out: of the two, the one of fewer atoms, `q`'s where they are as many.
 * None where a ring holds the bond, or where a side has an atom Clean-up does not place (`placed`) - one of a drawing cleaned up in part -
 * and the other has too.
 */
function sideToMove(m: Model, p: number, q: number, placed: ReadonlyMap<number, unknown>): Set<number> | null {
  const near = new Map<number, number[]>();
  const join = (a: number, b: number) => near.set(a, [...(near.get(a) ?? []), b]);
  for (const b of m.bonds) {
    if ((b.a === p && b.b === q) || (b.a === q && b.b === p)) continue;
    for (const [x, y] of [[b.a, b.b], ...(b.endpoints ?? []).map((e) => [b.a, e])]) {
      join(x, y);
      join(y, x);
    }
  }
  const given = new Set(m.atoms.filter((a) => placed.has(a.id)).map((a) => a.id));
  const sides = [q, p].map((from) => {
    const side = new Set([from]);
    for (const id of side) for (const n of near.get(id) ?? []) side.add(n);
    return side;
  });
  if (sides[0].has(p)) return null;
  // (a hydrogen Clean-up draws is placed with its atom: `added`)
  const free = sides.filter((side) => [...side].every((id) => given.has(id) || (near.get(id) ?? []).some((n) => given.has(n) && m.atoms.find((a) => a.id === id)?.el === "H")));
  return free.sort((a, b) => a.size - b.size)[0] ?? null;
}

/** `m`'s atoms and bonds as the canvas has them drawn in `style`, and how: its options, at the style's own size on the page. */
function asDrawnIn(m: Model, style: DrawingStyle) {
  const atoms = m.atoms.map((a) => ({
    id: a.id,
    x: a.x,
    y: a.y,
    el: a.el,
    ...chemistry(a),
    ...(a.z != null ? { z: a.z } : {}),
    ...(a.chargeAt ? { chargeAt: a.chargeAt } : {}),
    ...(a.labelSide ? { labelSide: a.labelSide } : {}),
    ...(a.numberText ? { numberText: a.numberText } : {}),
  }));
  const bonds = layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])));
  // (at the style's own size on the page, as a picture of it is made)
  return { atoms, bonds, opts: editorLayoutOptions(style, { minLinePx: 0, ownCuts: false }), zoom: (style.bondLengthPt * 96) / 72 / NOMINAL_BOND_LENGTH };
}

/** `m` laid out as the canvas draws it in `style`: its labels where they are drawn, and the bonds they crowd. */
function drawnAs(m: Model, style: DrawingStyle) {
  const { atoms, bonds, opts, zoom } = asDrawnIn(m, style);
  return layoutMolecule(atoms, bonds, opts, zoom);
}

/**
 * Whether `part`, changed as `change` has it, shows other stereochemistry
 * than it shows now (`stereoChange`), what the engine was asked to show by
 * `job` - the drawing's own, or a SMILES's given in its place - not
 * counted as gained.
 */
function stereoDiffers(part: Model, change: Relayout, job: LayoutJob): "changed" | "gained" | null {
  const doc = { ...emptyWorkspaceDocument(), model: part, nextId: nextFree(part) };
  const after = relayout(doc, change).model;
  // (nor may a group a label holds as it was drawn say another configuration, or none, where what is round it is laid out anew)
  if (heldSaysOther(part, after)) return "changed";
  // (what was given is what must be shown: each unit as given, and none more - not what the drawing given with it read)
  if (job.stated) {
    const now = stereoOf(after);
    const stated = statedOf(job, part);
    // (a structure not drawn yet: a double bond it leaves unsaid, and cannot be drawn open, as the layout lays it - each one it opened
    //  states none, and is not one of these)
    const unsaid = job.unplaced ? [...now.doubles].filter(([k]) => !stated.doubles.has(k) && !job.opened?.includes(k)) : [];
    const asLaid = unsaid.length ? { ...stated, doubles: new Map([...stated.doubles, ...unsaid]) } : stated;
    return stereoAgainst(asLaid, now, { was: alikeIn(part), now: alikeIn(after) });
  }
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const cumulated = new Set((job.input.cumulated ?? []).map((x) => pair(job.ids[x.atoms[0]], job.ids[x.atoms[1]])));
  const axes = new Set((job.input.axes ?? []).map((ax) => pair(job.ids[ax.atoms[0]], job.ids[ax.atoms[1]])));
  return stereoChange(
    "configuration changed",
    part,
    after,
    {
      centres: new Set(job.input.atoms.flatMap((a, k) => (a.tetra ? [job.ids[k]] : []))),
      doubles: new Set([...job.input.bonds.flatMap((b) => (b.stereo ? [pair(job.ids[b.a], job.ids[b.b])] : [])), ...cumulated, ...boundRingDoubles(part, job)]),
      axes,
    },
    job.given || job.opened?.length ? { doubles: new Set([...(job.given ? cumulated : []), ...(job.opened ?? [])]), axes: job.given ? axes : new Set<string>() } : undefined,
  );
}

/**
 * The double bonds of each allyl, and of each ring bound to its metal through every one of its atoms, drawn atom by atom (`LayoutJob.bound`: uranocene's
 * eight-rings drawn with a bond from U to each carbon, ferrocene's five-rings): a pair of ids each. Such a ring's double bonds have no cis
 * or trans - the ring is held flat and face-on by its metal, its double bonds one Kekule form of it - so a layout that draws the ring free
 * of its metal's bonds, as a haptic drawing is, states none of them (backlog 178). A ring of which only some atoms are bound
 * (an eta-4 cyclooctatetraene) and a ring with no metal keep the rule of any ring: an eight-ring's double bond may be trans.
 */
function boundRingDoubles(part: Model, job: Pick<LayoutJob, "bound">): string[] {
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  return (job.bound ?? []).flatMap((sys) => {
    const inSys = new Set(sys.atoms);
    const own = part.bonds.filter((b) => inSys.has(b.a) && inSys.has(b.b));
    // (a ring: as many bonds among its atoms as atoms, each atom on two of them - not a chain, an allyl's or a diene's)
    const ring = sys.atoms.length >= 3 && own.length === sys.atoms.length && sys.atoms.every((id) => own.filter((b) => b.a === id || b.b === id).length === 2);
    // (nor an allyl's: which side its groups are on is kept of the allyl whole, chem/allylEnds)
    const allyl = !!allylChain({ endpoints: sys.atoms }, part.bonds);
    return ring || allyl ? own.filter((b) => b.order === 2).map((b) => pair(b.a, b.b)) : [];
  });
}

/**
 * Whether a drawing `after` shows the stereochemistry `was` shows - its
 * centres, double bonds and axes, by atom id - and none `was` does not
 * state (`stereoChange`): the drawing's question, every group still on the
 * face it was drawn on, a wedge that states nothing too (as Draw as chair,
 * a chair's flip and a Newman projection's turn must keep it) - what the
 * groups its labels hold say with it (chem/heldGroup).
 */
export function sameStereo(was: Model, after: Model): boolean {
  return stereoChange("faces kept", was, after) === null && !heldSaysOther(was, after);
}

/**
 * How a drawing `after` differs in stereochemistry from `was`, by atom id
 * (lib/chem/perception/stereo/compare `compared`): "changed" where a
 * configuration `was` shows is lost, turned or no longer a unit, "gained"
 * where `after` shows one `was` does not state - a centre, a double bond
 * or an axis drawn so that it says none (readStereo), and not in `asked` -
 * which would be the layout's choice, not the structure's; null where it
 * shows the same. Only where `was` is drawn: atoms not yet placed - all on
 * one point, a SMILES's before it is laid out - state nothing to keep.
 * `question`: lib/chem/perception/stereo/compare `Question` - Clean-up's
 * check asks whether a configuration changed.
 */
function stereoChange(question: Question, was: Model, after: Model, asked?: { centres: Set<number>; doubles: Set<string>; axes: Set<string> }, given?: { doubles: Set<string>; axes: Set<string> }): "changed" | "gained" | null {
  const place = new Map(was.atoms.map((a) => [a.id, a]));
  const drawnApart = (...ids: number[]) => ids.some((id) => ids.some((other) => ownMath.hypot(place.get(id)!.x - place.get(other)!.x, place.get(id)!.y - place.get(other)!.y) > 1e-6));
  const now = stereoOf(after);
  const before = stereoOf(was);
  // (as the one comparison is meant: a unit at an atom two of whose groups are alike, either side, is none there)
  const differences = compared(before, now, new Map(), { was: alikeIn(was), now: alikeIn(after) }, question);
  const key = (d: Difference) => (d.kind === "centre" ? "" : `${Math.min(...d.at)},${Math.max(...d.at)}`);
  // (an odd cumulene's cis or trans, an axis, the structure's own text gives: what its drawing said of it is not kept)
  const givenHere = (d: Difference) => (d.kind === "double" ? given?.doubles.has(key(d)) : d.kind === "axis" ? given?.axes.has(key(d)) : false);
  // (nor of a label read as an atom where its bonds leave its group by several: heldSaysOther asks of that group itself, and heldSaysMore)
  const atSuch = atLabelOfSeveral(was);
  if (differences.some((d) => d.how !== "closed" && !givenHere(d) && !atSuch(d))) return "changed";
  const gained = differences.some((d) => {
    if (d.how !== "closed" || atSuch(d)) return false;
    if (d.kind === "centre") return !asked?.centres.has(d.at) && place.has(d.at) && drawnApart(d.at, ...now.centres.get(d.at)!.neighbours.filter((n) => place.has(n)));
    const ends = d.at.filter((id) => place.has(id));
    return !(d.kind === "double" ? asked?.doubles : asked?.axes)?.has(key(d)) && drawnApart(...ends);
  });
  return gained || (differences.some((d) => d.how === "closed" && atSuch(d)) && heldSaysMore(was, after)) ? "gained" : null;
}

export { stereoOf } from "./stereoOf";

export type StereoShown = Said;

/**
 * The configuration a job gives the engine (`LayoutJob.stated`), by atom id, as `stereoOf` gives a drawing's: each centre's neighbours by id
 * (-1 its H or lone pair not drawn), each double bond's groups from its lower id's end first, each axis's sense against the lowest-id
 * neighbour at each end - of `part`, whose atoms the job's are; with `part`'s hydrogens.
 */
export function statedOf(job: LayoutJob, part: Model): StereoShown {
  const n = job.ids.length;
  const id = (k: number) => (k === -1 ? -1 : job.ids[k]);
  const centres = new Map<number, SaidCentre>(
    job.input.atoms.flatMap((a, k) => (k < n && a.tetra ? [[job.ids[k], { neighbours: a.tetra.neighbours.map(id), volume: a.tetra.volume }] as [number, SaidCentre]] : [])),
  );
  const doubles = new Map<string, { refs: readonly [number, number]; cis: boolean }>();
  const keyed = (a: number, b: number, r: readonly [number, number], cis: boolean) => {
    const [x, z] = [id(a), id(b)];
    doubles.set(x < z ? `${x},${z}` : `${z},${x}`, { refs: x < z ? [id(r[0]), id(r[1])] : [id(r[1]), id(r[0])], cis });
  };
  for (const b of job.input.bonds) if (b.stereo) keyed(b.a, b.b, b.stereo.refs, b.stereo.cis);
  for (const x of job.input.cumulated ?? []) keyed(x.atoms[0], x.atoms[1], x.refs, x.cis);
  const d = drawingOf(part);
  const ids = part.atoms.map((a) => a.id);
  const axes = new Map<string, 1 | -1>();
  for (const ax of job.input.axes ?? []) {
    const [i, j] = ax.atoms;
    axes.set(id(i) < id(j) ? `${id(i)},${id(j)}` : `${id(j)},${id(i)}`, againstLowest(d.bonds, ids, ax));
  }
  const drawn = stereoOf(part);
  return { centres, doubles, axes, hydrogens: drawn.hydrogens, plain: new Set() };
}

/**
 * How the stereochemistry `now` shows differs from `stated` (lib/chem/perception/stereo/compare `compared`): "changed" where a unit is
 * lost, turned or no longer one, "gained" where `now` shows one not stated. Asked whether a configuration changed: a unit at an atom two
 * of whose groups are alike (`alike`, chem/alikeGroups, of each drawing) is none either side, and one stated where two were alike
 * said nothing.
 */
export function stereoAgainst(stated: StereoShown, now: StereoShown, alike?: { was: Alike; now: Alike }): "changed" | "gained" | null {
  const differences = compared(stated, now, new Map(), alike, "configuration changed");
  return differences.some((d) => d.how !== "closed") ? "changed" : differences.length ? "gained" : null;
}

/** The first id no atom or bond of `model` has. */
export function nextFree(model: Model): number {
  return Math.max(0, greatest(model.atoms.map((a) => a.id)), greatest(model.bonds.map((b) => b.id))) + 1;
}

/**
 * `laid`, with each four- or six-bond metal's donors standing opposite each
 * other as they do in the drawing (`was`, in the job's order): where the
 * layout set them otherwise - like donors side by side, cisplatin for a
 * transplatin drawn, a cis-[CoCl2(NH3)4]+ for the trans - donors change
 * places, a pair at a time. Two donors of one atom each change places with
 * all they carry, turned about the metal (a turn: every wedge on them says
 * what it said); a chelate's two donors change places by mirroring the
 * chelate across the line between them, its wedges turned over with it, so
 * that each of its centres keeps its configuration (trans-Pt(gly)2). Which
 * stand opposite is the pairing nearest straight lines, however far from
 * straight the drawing is - a transplatin put down with its N-Pt-N at 145
 * degrees is trans still - and none where another pairing is about as
 * near (within 20 degrees all told): the drawing does not say it, and the
 * layout's stands. Kept: each pair drawn across plainly across, and with
 * six none drawn side by side; or six spokes drawn, laid out as two lines
 * and two side by side, where that picture reads only as the isomer drawn
 * (cis-[Co(en)2Cl2]+). Refused, saying so, where no move keeps it. Not at
 * a metal drawn in perspective - save by its two bridges to another metal,
 * which stay, the metal's other donors changing places round it (cis- and
 * trans-[Pt2Cl4(NH3)2]) - nor by mirroring a chelate drawn so, nor where a
 * change would need a donor of a larger chelate to move.
 */
/**
 * Whether atom `m` of a layout's input is a metal of six bonds, none to a star or another metal, three or more of whose donors are
 * joined to each other not through it - a tridentate's (dien, tacn, terpy): the one kind of ligand whose meridional or facial form a
 * turn of it round the metal cannot change (`oppositesKept`), so the layout is told which (`tridentatesDrawn`).
 */
/**
 * Whether a metal's donors close a ring round it - a macrocycle's, cyclam's four N or a porphyrin's, a triazacyclononane's three - as
 * ringSystem `metalHub` reads it: the two donors each smallest ring through the metal binds it by, linked, run round in a cycle.
 */
export function donorsCloseRound(input: LayoutInput, m: number): boolean {
  const pairs = new Set<string>();
  const donors = new Set<number>();
  for (const r of factsOf(input).rings) {
    const i = r.indexOf(m);
    if (i < 0) continue;
    const [p, q] = [r[(i + r.length - 1) % r.length], r[(i + 1) % r.length]];
    pairs.add(p < q ? `${p},${q}` : `${q},${p}`);
    donors.add(p).add(q);
  }
  // (a cycle among the links: a link between two donors already joined)
  const root = new Map([...donors].map((d) => [d, d]));
  const find = (d: number): number => (root.get(d) === d ? d : find(root.get(d)!));
  for (const k of pairs) {
    const [p, q] = k.split(",").map(Number);
    const [a, b] = [find(p), find(q)];
    if (a === b) return true;
    root.set(a, b);
  }
  return false;
}

export function sixWithTridentate(input: LayoutInput, m: number): boolean {
  if (!drawnRoundMetal.has(input.atoms[m].el)) return false;
  const round = input.bonds.flatMap((b) => (b.a === m ? [b.b] : b.b === m ? [b.a] : []));
  if (round.length !== 6 || round.some((o) => input.atoms[o].el === "*" || drawnRoundMetal.has(input.atoms[o].el))) return false;
  const near = new Map<number, number[]>();
  for (const b of input.bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  return round.some((d) => {
    const seen = new Set([d]);
    for (const todo = [d]; todo.length; ) {
      for (const v of near.get(todo.pop()!) ?? []) {
        if (v === m || seen.has(v)) continue;
        seen.add(v);
        todo.push(v);
      }
    }
    // (a tridentate: three donors, and a chain of them - each next to the next in a chelate ring of six atoms or fewer through the metal,
    //  dien's and terpy's. A ligand of four donors or more - EDTA's, a tetradentate tren's - or one whose three are joined only through a
    //  ring wider than that - a tren whose middle N is not bound, its three arms meeting there - is laid out as it was before the three
    //  lines, and kept as Clean-up keeps any arrangement)
    const mine = round.filter((e) => seen.has(e));
    if (mine.length !== 3) return false;
    const links = new Set<string>();
    for (const r of factsOf(input).rings) {
      const i = r.indexOf(m);
      if (i < 0 || r.length > 6) continue;
      const [p, q] = [r[(i + r.length - 1) % r.length], r[(i + 1) % r.length]];
      if (mine.includes(p) && mine.includes(q)) links.add(p < q ? `${p},${q}` : `${q},${p}`);
    }
    // (two links among three donors, sharing one: a chain)
    return links.size >= 2;
  });
}

/**
 * Which donors of each six-bond metal with a tridentate (`sixWithTridentate`) are drawn across from each other, by the angles round it
 * (`pairingDrawn`, the reading identity and `oppositesKept` use): none where the drawing does not say. `at`: each input atom's place.
 */
export function tridentatesDrawn(input: LayoutInput, at: readonly { x: number; y: number }[]): Arranged[] {
  return input.atoms.flatMap((_, m) => {
    if (!sixWithTridentate(input, m)) return [];
    const round = input.bonds.flatMap((b) => (b.a === m ? [b.b] : b.b === m ? [b.a] : []));
    const partner = pairingDrawn(round.map((d) => ownMath.atan2(at[d].y - at[m].y, at[d].x - at[m].x)));
    if (!partner) return [];
    return [{ metal: m, pairs: partner.flatMap((j, i) => (i < j ? [[round[i], round[j]] as const] : [])) }];
  });
}

/** How near, in bonds, two atoms of a metal's different donors may lie before the one's groups are turned clear (`oppositesKept`). */
const CROWDED = 0.75;

/** What Clean-up says where it would put one atom on another or on a bond - or a crowded donor's groups over another's ink - and so moves nothing. */
const OVERLAPS_REFUSED = "the structure could not be laid out without putting one atom on another or on a bond, so nothing was moved";

/** A label's box, in the engine's units (a bond is 1), as `labelsDrawn` gives it. */
export type InkBox = { x0: number; y0: number; x1: number; y1: number };

/**
 * Each atom's label as it would be drawn in `style` with the drawing's atoms (`ids`, by input index) where a layout puts them (`x`,
 * `y`, the engine's units): the box its letters take (lib/chem/layout2d `labelHulls`, as ./utils/freePlace `labelBoxes` measures a
 * label on the page), by input index, in the engine's units. A carbon drawn bare has none.
 */
export function labelsDrawn(model: Model, ids: readonly number[], style: DrawingStyle): (x: readonly number[], y: readonly number[]) => Map<number, InkBox> {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const index = new Map(ids.map((id, i) => [id, i]));
  const bonds = layoutBonds(
    model.bonds.filter((b) => index.has(b.a) && index.has(b.b)),
    index,
  );
  const opts = editorLayoutOptions(style, { ownCuts: false });
  const set = labelSetOf(opts);
  const k = NOMINAL_BOND_LENGTH;
  return (x, y) => {
    const atoms = ids.map((id, i) => {
      const a = byId.get(id)!;
      return { id, x: x[i] * k, y: y[i] * k, el: a.el, ...chemistry(a), ...(a.labelSide ? { labelSide: a.labelSide } : {}) };
    });
    const out = new Map<number, InkBox>();
    for (const t of buildTextLabels(atoms, opts, bonds)) {
      if (t.atom == null || t.beside) continue;
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const hull of labelHulls(t, opts.fontPx, set, false)) {
        for (const q of hull) {
          x0 = Math.min(x0, (t.x + q.x) / k);
          y0 = Math.min(y0, (t.y + q.y) / k);
          x1 = Math.max(x1, (t.x + q.x) / k);
          y1 = Math.max(y1, (t.y + q.y) / k);
        }
      }
      if (x0 <= x1) out.set(t.atom, { x0, y0, x1, y1 });
    }
    return out;
  };
}

type Pt = { x: number; y: number };

/** Whether segments pq and rs cross, each passing strictly through the other (a shared end, or a touch, is no crossing). */
export function segmentsCross(p: Pt, q: Pt, r: Pt, s: Pt): boolean {
  const side = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
}

/** Whether segment pq passes through the box - an end inside it, or crossing it (clipped to its four sides). */
export function segmentInBox(p: Pt, q: Pt, b: InkBox): boolean {
  let [t0, t1] = [0, 1];
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  for (const [d, lo, hi, v] of [
    [dx, b.x0, b.x1, p.x],
    [dy, b.y0, b.y1, p.y],
  ] as const) {
    if (Math.abs(d) < 1e-12) {
      if (v < lo || v > hi) return false;
      continue;
    }
    const [a, c] = [(lo - v) / d, (hi - v) / d];
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
    if (t0 > t1) return false;
  }
  return true;
}

/** Whether a layout shows a metal's donors across from each other as `x` has them, plainly (lib/chem/arrangement `pairingDrawn`). */
function shownAcross(laid: Pick<Layout2D, "x" | "y">, { metal: m, pairs }: { metal: number; pairs: readonly (readonly [number, number])[] }): boolean {
  const angle = pairs.flat().map((d) => ownMath.atan2(laid.y[d] - laid.y[m], laid.x[d] - laid.x[m]));
  const partner = pairingDrawn(angle);
  return !!partner && partner.every((q, k) => q === (k ^ 1)) && pairsDrawnAcross(angle, partner);
}

export function oppositesKept(
  was: readonly { x: number; y: number }[],
  input: LayoutInput,
  laid: Layout2D,
  only?: ReadonlySet<number>,
  labels?: (x: readonly number[], y: readonly number[]) => Map<number, InkBox>,
  hydrogenBonds?: ReadonlySet<string>,
): Layout2D {
  const near = input.atoms.map(() => [] as number[]);
  const join = (p: number, q: number) => {
    near[p].push(q);
    near[q].push(p);
  };
  for (const { a, b } of input.bonds) join(a, b);
  // (a ring bound face-on is held to its metal by the star at its centre: what is on the ring is one ligand with what is on the metal's
  //  other ring - dppf's two P - and turned about another metal as one, the ferrocene with it)
  input.atoms.forEach((s, i) => s.pi?.forEach((a) => join(i, a)));
  const x = [...laid.x];
  const y = [...laid.y];
  let hydrogens = laid.hydrogens;
  let wedges = laid.wedges;
  let changed = false;
  // (each metal whose donors changed places, with its donors and their units: to clear any two put side by side that now lie on
  // each other)
  const moved: { m: number; donors: number[]; units: Set<number>[] }[] = [];
  for (let m = 0; m < was.length; m++) {
    // (its donors: a hydrogen bond to it is none - lib/chem/perception/graph `ofTheStructure`, as identity reads them)
    const donors = near[m].filter((d) => !hydrogenBonds?.has(pairKey(m, d)));
    const n = donors.length;
    if (!arrangedCentre(input.atoms[m].el, n) || donors.some((d) => d >= was.length) || (only && !only.has(m))) continue;
    // (each donor's unit: what it carries, reached not through the metal - a chelate's, its donors' together)
    const reach = donors.map((d) => {
      const seen = new Set([d]);
      for (const todo = [d]; todo.length; ) {
        for (const v of near[todo.pop()!]) {
          if (v === m || seen.has(v)) continue;
          seen.add(v);
          todo.push(v);
        }
      }
      return seen;
    });
    const unit = donors.map((_, i) => donors.findIndex((e) => reach[i].has(e)));
    // (a unit drawn in perspective - a phosphine's phenyls turned - is turned about the metal as any is; mirrored, it would show
    // its other face, so a chelate drawn so is not)
    const inDepth = (i: number) => [...reach[i]].some((a) => laid.depth[a] != null);
    // (a unit that holds another metal - two metals' bridges, with all the other metal carries - drawn in perspective, their ring seen
    // a little from above, stays where it is: turned, it would carry the other metal round with its ring's depth; the metal's own
    // donors change places round it instead. Laid flat - a chain of three metals' middle one - it is turned or mirrored as any
    // unit is, the other metal's donors with it, their pairs as they were)
    const holdsMetal = (i: number) => [...reach[i]].some((a) => a !== donors[i] && drawnRoundMetal.has(input.atoms[a].el));
    // (a metal drawn in perspective is not - save one in perspective only by its bridges to another metal, their ring seen a little
    // from above (placePair): its donors lie round it as drawn, in the page's plane, and its bridges stay)
    if (laid.depth[m] != null && (donors.some((_, i) => inDepth(i) && !holdsMetal(i)) || !donors.some((_, i) => inDepth(i)))) continue;
    // (which stands opposite which, by the angles round the metal: lib/chem/arrangement `pairingDrawn`, the one reading
    // identity asks too. A tie - none said - leaves the layout's pairing: an isomer nobody gave)
    const pairing = (px: readonly number[], py: readonly number[]): number[] | null => {
      if (donors.some((d) => ownMath.hypot(px[d] - px[m], py[d] - py[m]) < 1e-6)) return null;
      return pairingDrawn(donors.map((d) => ownMath.atan2(py[d] - py[m], px[d] - px[m])));
    };
    const drawn = pairing(
      was.map((a) => a.x),
      was.map((a) => a.y),
    );
    if (!drawn) continue;
    const angleOf = (i: number) => ownMath.atan2(y[donors[i]] - y[m], x[donors[i]] - x[m]);
    const refused = () => new Error("the structure could not be laid out keeping its metal's donors opposite each other as drawn, so nothing was moved");
    const offOf = (p: number, q: number) => Math.abs(Math.PI - Math.abs(ownMath.atan2(ownMath.sin(p - q), ownMath.cos(p - q))));
    // (what the drawing says: the pairs of its pairing drawn across - more than a right angle apart - and those drawn side by side, which
    // it says are not: a flat cis-[Co(en)2Cl2]+'s two Cl, 30 degrees apart)
    const drawnAngle = donors.map((d) => ownMath.atan2(was[d].y - was[m].y, was[d].x - was[m].x));
    const pairsOf = (partner: readonly number[]) => partner.flatMap((j, i) => (i < j ? [[i, j] as const] : []));
    const across = pairsOf(drawn).filter(([i, j]) => offOf(drawnAngle[i], drawnAngle[j]) < Math.PI / 2);
    // (with four, the two left are across wherever the other two are: only six can be drawn with two beside each other and still say it)
    const beside = n === 6 ? pairsOf(drawn).filter(([i, j]) => offOf(drawnAngle[i], drawnAngle[j]) >= Math.PI / 2) : [];
    // (the layout's places round the metal, in turn, and which stands plainly across which - within 30 degrees of a line - as laid out;
    // a place with none across, one of two set side by side, is loose)
    const slotOrder = donors.map((_, i) => i).sort((p, q) => angleOf(p) - angleOf(q));
    const slotAngle = slotOrder.map(angleOf);
    const slotOf = donors.map((_, i) => slotOrder.indexOf(i));
    // (of four, 30 degrees off is within, whatever a rounding says: beside a large carbene the layout sets two of them that far off their line)
    const plainly = Math.PI / 6 + (n === 4 ? 1e-6 : 0);
    const opposite = slotAngle.map((a, s) => {
      let t = -1;
      slotAngle.forEach((b, u) => {
        if (u !== s && offOf(a, b) < plainly && (t < 0 || offOf(a, b) < offOf(a, slotAngle[t]))) t = u;
      });
      return t;
    });
    const lines = opposite.flatMap((t, s) => (s < t && opposite[t] === s ? [[s, t] as const] : []));
    const loose = slotAngle.map((_, s) => s).filter((s) => !lines.some(([p, q]) => p === s || q === s));
    // (each donor's kind: what it is, read out from it through its unit, the metal left out - a chelate's two ends told apart where they
    // differ (glycinate's N and O), alike where they do not (ethylenediamine's two N))
    const kind = donors.map((d, i) => {
      const seen = new Map([[d, 0]]);
      const layers: string[][] = [[input.atoms[d].el]];
      for (let todo = [d], depth = 1; todo.length; depth++) {
        const next: number[] = [];
        for (const a of todo) {
          for (const v of near[a]) {
            if (v === m || seen.has(v) || !reach[i].has(v)) continue;
            seen.set(v, depth);
            next.push(v);
            (layers[depth] ??= []).push(input.atoms[v].el + (near[v].includes(m) ? "*" : ""));
          }
        }
        todo = next;
      }
      return layers.map((l) => [...l].sort().join(",")).join("/");
    });
    const pairKind = (p: number, q: number) => [kind[p], kind[q]].sort().join("|");
    const said = across.map(([i, j]) => pairKind(i, j)).sort().join(" ; ");
    // (a picture keeps the drawing where each pair drawn across stands plainly across in it, and none drawn side by side does;
    // or - six donors drawn as six spokes, the layout setting four of them as two lines and two side by side, as it lays out
    // cis-[Co(en)2Cl2]+ - where the picture can be read only as the isomer drawn: one of its two lines truly across, the ends of the
    // other each across one of the two side by side, read either way the same kinds across as the drawing (cis-[Co(en)2Cl2]+ drawn
    // with six spokes, laid out so, is cis; trans-M(gly)2Cl2's or an N-across-N cis-M(gly)2Cl2's picture so laid out would not say it)
    const keeps = (at: readonly number[]) => {
      const donorAt = new Array<number>(n);
      at.forEach((s, i) => (donorAt[s] = i));
      if (across.every(([i, j]) => opposite[at[i]] === at[j]) && beside.every(([i, j]) => opposite[at[i]] !== at[j])) return true;
      // (a drawing in the picture an earlier layout gave - four donors as two lines, two side by side - laid out as three lines: kept
      // where that picture reads only one way, either of its lines truly across and the other's ends each across one of the two side
      // by side, and the three lines laid out say the same donors across)
      if (n === 6 && across.length === 2 && beside.length === 1 && lines.length === 3) {
        const [u, v] = beside[0];
        const read = across.flatMap(([p, q], k) => {
          const [r, t] = across[1 - k];
          return [
            [pairKind(p, q), pairKind(u, r), pairKind(v, t)].sort().join(" ; "),
            [pairKind(p, q), pairKind(u, t), pairKind(v, r)].sort().join(" ; "),
          ];
        });
        const laidOut = lines.map(([p, q]) => pairKind(donorAt[p], donorAt[q])).sort().join(" ; ");
        if (read.every((x) => x === read[0]) && laidOut === read[0]) return true;
      }
      if (n !== 6 || across.length !== 3 || lines.length !== 2 || loose.length !== 2) return false;
      const [u, v] = loose.map((s) => donorAt[s]);
      return lines.every(([p, q], k) => {
        const [r, t] = lines[1 - k].map((s) => donorAt[s]);
        const one = [pairKind(donorAt[p], donorAt[q]), pairKind(u, r), pairKind(v, t)].sort().join(" ; ");
        const other = [pairKind(donorAt[p], donorAt[q]), pairKind(u, t), pairKind(v, r)].sort().join(" ; ");
        return one === said && other === said;
      });
    };
    // (each unit - a single donor with all it carries, or a chelate's - may be turned round the places, and a chelate of two mirrored,
    // for a picture that keeps the drawing; the fewest units moved, then the shortest turns. Where none does - trans-[Co(en)2Cl2]+,
    // the layout having no two places across for its Cl - nothing is laid out, saying so: never another isomer)
    const groups = [...new Set(unit)].map((u) => donors.map((_, i) => i).filter((i) => unit[i] === u));
    type Move = { turn: number; mirror: boolean };
    let best: { moves: Move[]; cost: number } | null = null;
    const choose = (g: number, moves: Move[], taken: Set<number>, at: number[]) => {
      if (g === groups.length) {
        if (!keeps(at)) return;
        const cost = moves.filter((v) => v.turn || v.mirror).length * 100 + moves.reduce((t, v) => t + Math.min(v.turn, n - v.turn), 0);
        if (!best || cost < best.cost) best = { moves: [...moves], cost };
        return;
      }
      const members = groups[g];
      const stays = holdsMetal(members[0]) && inDepth(members[0]);
      const mirrors = members.length === 2 && !inDepth(members[0]) ? [false, true] : [false];
      for (const mirror of mirrors) {
        for (let turn = 0; turn < (stays ? 1 : n); turn++) {
          const slots = members.map((i, k) => ((mirror ? slotOf[members[1 - k]] : slotOf[i]) + turn) % n);
          if (slots.some((t) => taken.has(t))) continue;
          const next = [...at];
          members.forEach((i, k) => (next[i] = slots[k]));
          choose(g + 1, [...moves, { turn, mirror }], new Set([...taken, ...slots]), next);
        }
      }
    };
    choose(0, [], new Set(), donors.map(() => -1));
    if (!best) throw refused();
    const chosen: Move[] = (best as { moves: Move[] }).moves;
    if (chosen.every((v) => !v.turn && !v.mirror)) continue;
    groups.forEach((members, g) => {
      const { turn, mirror } = chosen[g];
      if (!turn && !mirror) return;
      const atoms = new Set(members.flatMap((i) => [...reach[i]]));
      // (a chelate of two mirrored across the line between its donors, its wedges turned over: its two donors change places)
      if (mirror) {
        const a1 = angleOf(members[0]);
        const phi = a1 + ownMath.atan2(ownMath.sin(angleOf(members[1]) - a1), ownMath.cos(angleOf(members[1]) - a1)) / 2;
        const [c2, s2] = [ownMath.cos(2 * phi), ownMath.sin(2 * phi)];
        const mirrored = (px: number, py: number) => {
          const [vx, vy] = [px - x[m], py - y[m]];
          return { x: x[m] + vx * c2 + vy * s2, y: y[m] + vx * s2 - vy * c2 };
        };
        for (const a of atoms) ({ x: x[a], y: y[a] } = mirrored(x[a], y[a]));
        hydrogens = hydrogens.map((h) => (atoms.has(h.on) ? { ...h, at: mirrored(h.at.x, h.at.y) } : h));
        wedges = wedges.map((w) => (atoms.has(w.from) ? { ...w, stereo: w.stereo === "up" ? "down" : "up" } : w));
      }
      // (then the unit turned about the metal, its first donor onto its place: a turn, so every wedge on it says what it said)
      const first = members[0];
      const target = ((mirror ? slotOf[members[1]] : slotOf[first]) + turn) % n;
      const t = slotAngle[target] - angleOf(first);
      const turned = (px: number, py: number) => ({
        x: x[m] + (px - x[m]) * ownMath.cos(t) - (py - y[m]) * ownMath.sin(t),
        y: y[m] + (px - x[m]) * ownMath.sin(t) + (py - y[m]) * ownMath.cos(t),
      });
      for (const a of atoms) ({ x: x[a], y: y[a] } = turned(x[a], y[a]));
      hydrogens = hydrogens.map((h) => (atoms.has(h.on) ? { ...h, at: turned(h.at.x, h.at.y) } : h));
    });
    const before: boolean = changed;
    changed = true;
    if (changed) moved.push({ m, donors, units: reach });
    changed ||= before;
  }
  if (!changed) return laid;
  // (donors put side by side that were not - two phosphines' rings, cis-PtCl2(PCy3)2 - can lie on each other: each single donor's
  // groups turned about it, its bond to the metal as it is, up to 60 degrees either way, to where they are clearest of the others.
  // Then their ink: a bond of one donor's groups through another donor's label as drawn (`labels`), or across another donor's
  // groups' bonds or its bond to the metal, is no room, as two atoms near each other are. Where the turns that clear the atoms
  // leave such ink, the turns are tried again, those that leave none first; where none does, nothing is laid out, saying so - as
  // where two atoms would lie on each other: three phenyls on each of two phosphines side by side have no room in the square's
  // quarter beside each other, flat, their bonds at their length)
  for (const { m, donors, units } of moved) {
    const room = (u: number) => {
      let r = Infinity;
      for (const a of units[u]) for (let v = 0; v < units.length; v++) if (v !== u) for (const b of units[v]) r = Math.min(r, ownMath.hypot(x[a] - x[b], y[a] - y[b]));
      for (const a of units[u]) if (a !== donors[u]) r = Math.min(r, ownMath.hypot(x[a] - x[m], y[a] - y[m]));
      return r;
    };
    // (the units a turn may clear: a single donor carrying groups, no chelate)
    const turnable = (u: number) => units[u].size > 1 && !donors.some((e, v) => v !== u && units[u].has(e));
    const bondsOf = units.map((s) => input.bonds.filter((b) => s.has(b.a) && s.has(b.b)));
    // (the donors' labels where the turns of the units put them: a donor stays where it is while its groups turn about it)
    const boxes = labels?.(x, y) ?? new Map<number, InkBox>();
    const pt = (a: number) => ({ x: x[a], y: y[a] });
    const inked = (u: number) =>
      bondsOf[u].some(({ a, b }) =>
        donors.some((e, v) => {
          if (v === u) return false;
          const box = boxes.get(e);
          if (box && segmentInBox(pt(a), pt(b), box)) return true;
          if (segmentsCross(pt(a), pt(b), pt(m), pt(e))) return true;
          return bondsOf[v].some((o) => segmentsCross(pt(a), pt(b), pt(o.a), pt(o.b)));
        }),
      );
    const clearOf = () => {
      for (let pass = 0; pass < 2; pass++) {
        for (let u = 0; u < donors.length; u++) {
          const d = donors[u];
          if (!turnable(u) || room(u) >= CROWDED) continue;
          const group = [...units[u]].filter((a) => a !== d);
          const home = group.map((a) => ({ x: x[a], y: y[a] }));
          const turn = (t: number) =>
            group.forEach((a, k) => {
              const [vx, vy] = [home[k].x - x[d], home[k].y - y[d]];
              x[a] = x[d] + vx * ownMath.cos(t) - vy * ownMath.sin(t);
              y[a] = y[d] + vx * ownMath.sin(t) + vy * ownMath.cos(t);
            });
          let best = { t: 0, r: room(u) };
          for (let deg = 10; deg <= 60; deg += 10) {
            for (const t of [(deg * Math.PI) / 180, (-deg * Math.PI) / 180]) {
              turn(t);
              const r = room(u);
              if (r > best.r + 1e-9) best = { t, r };
            }
          }
          turn(best.t);
          if (best.t) {
            const inGroup = new Set(group);
            // (an H turned with its atom, the same turn about the donor)
            hydrogens = hydrogens.map((h) => {
              if (!inGroup.has(h.on)) return h;
              const [vx, vy] = [h.at.x - x[d], h.at.y - y[d]];
              return { ...h, at: { x: x[d] + vx * ownMath.cos(best.t) - vy * ownMath.sin(best.t), y: y[d] + vx * ownMath.sin(best.t) + vy * ownMath.cos(best.t) } };
            });
          }
        }
      }
    };
    const home = { x: [...x], y: [...y], hydrogens };
    clearOf();
    // (the atoms' turns left no ink over another donor's: that layout, as it was. Else the same turns from where the layout put them,
    // ink weighed first - and where they leave some still, nothing laid out)
    if (!donors.some((_, u) => turnable(u) && inked(u))) continue;
    for (const a of units.flatMap((s) => [...s])) [x[a], y[a]] = [home.x[a], home.y[a]];
    hydrogens = home.hydrogens;
    // (each unit's groups at one of the same turns, from where the layout put them, chosen together: first a choice that leaves
    // no ink over another donor's, then the one whose nearest atoms of two donors lie furthest apart; with more than three such
    // units, one unit at a time, twice over)
    const movers = donors.map((_, u) => u).filter(turnable);
    const turns = [0, ...[10, 20, 30, 40, 50, 60].flatMap((deg) => [(deg * Math.PI) / 180, (-deg * Math.PI) / 180])];
    const place = (u: number, t: number) => {
      for (const a of units[u]) {
        if (a === donors[u]) continue;
        const [vx, vy] = [home.x[a] - x[donors[u]], home.y[a] - y[donors[u]]];
        x[a] = x[donors[u]] + vx * ownMath.cos(t) - vy * ownMath.sin(t);
        y[a] = y[donors[u]] + vx * ownMath.sin(t) + vy * ownMath.cos(t);
      }
    };
    const score = () => ({ clear: !movers.some(inked), r: Math.min(...movers.map(room)) });
    const better = (p: { clear: boolean; r: number }, q: { clear: boolean; r: number }) => (p.clear && !q.clear) || (p.clear === q.clear && p.r > q.r + 1e-9);
    const chosen = movers.map(() => 0);
    movers.forEach((u) => place(u, 0));
    let best = score();
    if (movers.length <= 3) {
      const at = movers.map(() => 0);
      const walk = (k: number) => {
        if (k === movers.length) {
          const s = score();
          if (better(s, best)) {
            best = s;
            chosen.splice(0, chosen.length, ...at);
          }
          return;
        }
        for (const t of turns) {
          at[k] = t;
          place(movers[k], t);
          walk(k + 1);
        }
      };
      walk(0);
    } else {
      for (let pass = 0; pass < 2; pass++) {
        movers.forEach((u, k) => {
          for (const t of turns) {
            place(u, t);
            const s = score();
            if (better(s, best)) [best, chosen[k]] = [s, t];
          }
          place(u, chosen[k]);
        });
      }
    }
    movers.forEach((u, k) => place(u, chosen[k]));
    // (an H turned with its atom, the same turn about the donor)
    hydrogens = home.hydrogens.map((h) => {
      const k = movers.findIndex((u) => units[u].has(h.on) && h.on !== donors[u]);
      if (k < 0 || !chosen[k]) return h;
      const [d, t] = [donors[movers[k]], chosen[k]];
      const [vx, vy] = [h.at.x - x[d], h.at.y - y[d]];
      return { ...h, at: { x: x[d] + vx * ownMath.cos(t) - vy * ownMath.sin(t), y: y[d] + vx * ownMath.sin(t) + vy * ownMath.cos(t) } };
    });
    if (donors.some((_, u) => turnable(u) && inked(u))) throw new Error(OVERLAPS_REFUSED);
  }
  return { ...laid, x, y, hydrogens, wedges };
}

/**
 * `laid` with each octahedron drawn with wedges (`LayoutJob.octahedra`) kept as drawn: each donor on its drawn spoke, straightened
 * onto its form's lines (`wedgeOctahedron`), at the length the layout gave it - the rest of its ligand turned with it about the metal - and its bond's wedge as
 * drawn, narrow at the metal; the order round the metal, and so its hand, as drawn. Refused, saying so, where one ligand holds two
 * of the metal's donors (a chelate drawn so is no case this keeps). The same layout where there is none.
 */
export function octahedraKept(job: Pick<LayoutJob, "input" | "octahedra">, laid: Layout2D): Layout2D {
  if (!job.octahedra?.length) return laid;
  const near = job.input.atoms.map(() => [] as number[]);
  for (const { a, b } of job.input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const x = [...laid.x];
  const y = [...laid.y];
  let wedges = laid.wedges.filter((w) => !job.octahedra!.some((o) => w.from === o.at || w.to === o.at));
  for (const o of job.octahedra) {
    const m = { x: x[o.at], y: y[o.at] };
    const donors = new Set(o.donors.map((d) => d.d));
    for (const { d, angle, stereo } of o.donors) {
      // (its ligand: what it carries, reached not through the metal)
      const unit = new Set([d]);
      for (const todo = [d]; todo.length; ) {
        for (const v of near[todo.pop()!]) {
          if (v === o.at || unit.has(v)) continue;
          unit.add(v);
          todo.push(v);
        }
      }
      if ([...unit].some((v) => v !== d && donors.has(v))) {
        throw new Error("the structure could not be laid out keeping its metal's donors opposite each other as drawn, so nothing was moved");
      }
      const turn = angle - ownMath.atan2(y[d] - m.y, x[d] - m.x);
      const cs = ownMath.cos(turn);
      const sn = ownMath.sin(turn);
      for (const v of unit) {
        const px = x[v] - m.x;
        const py = y[v] - m.y;
        x[v] = m.x + px * cs - py * sn;
        y[v] = m.y + px * sn + py * cs;
      }
      if (stereo) wedges = [...wedges, { from: o.at, to: d, stereo }];
    }
  }
  return { ...laid, x, y, wedges };
}

/**
 * `laid` with each centre whose shape is stated whole (`LayoutJob.shapes`) in its form (./shapesLaid). One the chemist drew that cannot be
 * is refused, saying so; one a text or a molecule in 3D gives is left in plain bonds, its hand not drawn - which is said where it is put down.
 */
function shapesLaid(job: LayoutJob, laid: Layout2D): Layout2D {
  let out = laid;
  for (const s of job.shapes ?? []) {
    const next = shapeLaid(job.input, s, out, job.shapes!.length === 1);
    if (!next && s.drawn) throw new Error("the structure could not be laid out keeping its stereochemistry, so nothing was moved");
    out = next ?? out;
  }
  return out;
}
