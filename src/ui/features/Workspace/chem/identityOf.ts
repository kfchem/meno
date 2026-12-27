/**
 * A structure drawn, as identity reads it (lib/chem/identity): every atom
 * drawn - its element, charge, mass number, unpaired electrons, mapping to
 * a reaction's atom, and its hydrogens not drawn - every bond of the structure (a hydrogen bond is none), and the
 * configurations the drawing shows, read as Clean-up reads them
 * (lib/layout/drawn `readStereo`). No hydrogen is folded in here: identity
 * does that, by its own rule (`hydrogensFolded`). A lent bond is read in
 * the one form Meno writes it in (`lentFormDrawn`): an amine oxide drawn
 * with its arrow is the one drawn with its charges.
 */
import { identity, identityText, type IdentityGroup, type IdentityInput } from "../../../../lib/chem/identity";
import { arrangedCentre, earlierPicture, pairingDrawn, pairsDrawnAcross, pairsOf } from "../../../../lib/chem/arrangement";
import { cagesCorner } from "../../../../lib/chem/perception/elements";
import { isMetal, squarePlanarMetal, type Arranged } from "../../../../lib/layout/perceive";
import { implicitHydrogens, setAtLabel, setValenceOrder, takenByLine, valenceOrder } from "../../../../lib/chem/molecule";
import { arrangementMarked } from "../utils/arrangement";
import { donorValence, labelsMarked } from "./arrangementsMarked";
import { readStereoOnce } from "../../../../lib/layout/drawnOnce";
import { saidOf } from "../../../../lib/chem/perception/stereo/compare";
import { groupsKept, keepsAny, keptAsDrawn, keptReading } from "../configuration/kept";
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { cageViews } from "../../../../lib/layout/recognised";
import type { Model } from "../store/types";
import { allylEndsOpen, allylsBound } from "../../../../lib/chem/perception/allylEnds";
import { elementOf } from "../../../../lib/chem/perception/chalcogenEnds";
import { metal as anyMetal, transitionMetal } from "../../../../lib/chem/perception/elements";
import { allylEndsDrawn } from "./allylEnds";
import { elementBeside } from "../../../../lib/chem/labelOnBonds";
import { roundRing } from "../../../../lib/chem/perception/faceHands";
import { byMiddles, linedFaceOn } from "./faceOnDrawn";
import { drawingOf, readAs, readIn, undrawnHydrogens } from "./drawing";
import { isQuadruple, ofTheStructure } from "../../../../lib/chem/perception/graph";
import { repeatsWhy, unitsWritten, WRITTEN_MOST } from "./repeatUnits";
import { repeatState, unitsOnto } from "../../../../lib/chem/repeatCount";
import { piSystems, unreadWedges } from "./engineLayout";
import { facesShown, onlyInRing } from "./facesDrawn";
import { shapesOfDrawing } from "./shapesOfDrawing";
import { heldAsItLies, placedAbbreviation, unplacedAbbreviation, placedStructure, standingBeside, type WayOut } from "../../../../lib/chem/abbreviationPlace";
import { abbreviationStructure, bondedAbbreviationStructure, reversedLabel } from "../../../../lib/chem/abbreviations";
import { bondsWantedAlone, metalSign } from "../../../../lib/chem/labelOnBonds";
import { bondsFromRight } from "../../../../lib/layout/names";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { takesLabelPair } from "../../../../lib/chem/molWriter";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { lentForm } from "../../../../lib/chem/perception/lentBond";
import * as ownMath from "../../../../lib/ownMath";
import { inLineOpen } from "../../../../lib/chem/openAtLabel";

/**
 * `part` as identity's input, its atoms in `part`'s order - and the atoms,
 * by id, whose wedges say nothing that can be read (drawn crossed, or at an
 * atom of three bonds that keeps no configuration of its own,
 * lib/chem/lonePairCentres), so whose configuration the input does not
 * hold - and, for each of the drawing's bonds by its place, its place among
 * the input's bonds: -1 for a hydrogen bond, which the input leaves out -
 * and, by the atom's place, what the reading of a ring drawn in
 * perspective with no depth says of it (lib/chem/perception/projection/depth
 * `recognisedSaid`): read from the ring, read as a Haworth ring, or why not.
 */
export function identityInputOf(part: Model): { input: IdentityInput; unread: number[]; bondAt: number[]; perspective: ReadonlyMap<number, string> } {
  const drawing = drawingOf(part);
  const el = readIn(part);
  // (each atom's charge and hydrogens with its lent bonds in their one form: Me3N->O's N 1+ and O 1-, as Me3N(+)-O(-) is drawn)
  const form = lentFormDrawn(part);
  const formHs = form === part ? null : undrawnHydrogens(form);
  // (what the drawing keeps, where it keeps any - part 15, phase 3: the configuration as kept, not read again from its marks - else what
  //  its marks say: configuration/kept)
  const read = readStereoOnce(drawing.atoms, drawing.bonds);
  const stereo = keepsAny(part) ? keptAsDrawn(part, drawing, keptReading(part, saidOf(drawing.atoms, drawing.bonds, part.atoms.map((a) => a.id), () => false, read)).said) : read;
  const pi = piSystems(part, drawing);
  // (its quadruple bonds, which a drawing's reader takes for triple ones: said of the structure's)
  const quadruple = new Set(part.bonds.filter(isQuadruple).map((b) => `${drawing.index.get(b.a)},${drawing.index.get(b.b)}`));
  const shaped = shapesOfDrawing(part, drawing);
  // (which side of an allyl on a metal each group on its ends is, by the group's bond: lib/chem/perception/allylEnds)
  const sides = allylEndsDrawn(part, drawing, pi);
  const input: IdentityInput = {
    atoms: part.atoms.map((a, i) => {
      const t = stereo.tetra.get(i);
      const charge = form.atoms[i].charge;
      return {
        el: el(a),
        ...(charge ? { charge } : {}),
        ...(a.isotope ? { isotope: a.isotope } : {}),
        ...(a.radical ? { radical: a.radical } : {}),
        ...(a.map ? { mapped: true as const } : {}),
        hs: formHs ? (formHs.get(a.id) ?? 0) : drawing.atoms[i].hs,
        ...(t ? { tetra: t } : {}),
        ...(pi.has(i) ? { pi: pi.get(i)! } : {}),
      };
    }),
    // (the structure's bonds: a hydrogen bond is none, so two molecules it joins are two parts - each bond's cis or trans taken by its
    //  place in the drawing, before those are left out)
    bonds: drawing.bonds.flatMap((b, k) => {
      if (!ofTheStructure(b)) return [];
      const ct = stereo.cisTrans.get(k);
      return [{ a: b.a, b: b.b, order: b.order, ...(quadruple.has(`${b.a},${b.b}`) ? { quadruple: true as const } : {}), ...(ct ? { stereo: { refs: ct.refs, cis: ct.cis } } : {}), ...(sides.has(k) ? { allyl: sides.get(k)! } : {}) }];
    }),
    ...(stereo.axes.length ? { axes: stereo.axes.map((x) => ({ atoms: x.atoms, refs: x.refs, sense: x.sense })) } : {}),
    ...(stereo.cumulated.length ? { cumulated: stereo.cumulated.map((x) => ({ atoms: x.atoms, refs: x.refs, cis: x.cis })) } : {}),
    // (how the donors of a centre of five or six stand, where its wedges state it: ./shapesOfDrawing)
    ...(shaped.length ? { shaped } : {}),
  };
  let kept = 0;
  const bondAt = drawing.bonds.map((b) => (ofTheStructure(b) ? kept++ : -1));
  // (a metal drawn in the earlier picture - two lines and two side by side: read where every way of reading it is one structure)
  const oneOf = (metal: number, ways: readonly Arranged["pairs"][]): Arranged["pairs"] | null => {
    const others = arrangementsDrawn(drawing, part).filter((x) => x.metal !== metal);
    const texts = new Set(ways.map((pairs) => identityText({ ...input, arrangements: [...others, { metal, pairs }] })));
    return texts.size === 1 ? ways[0] : null;
  };
  const arrangements = arrangementsDrawn(drawing, part, oneOf);
  // (what the reading in perspective says at each atom worked out only where it is read - a cage's words need its views searched, which
  //  the reading of its configuration, with no near edge marked, does not: lib/chem/perception/projection/depth)
  let perspective: ReadonlyMap<number, string> | null = null;
  return {
    input: arrangements.length ? { ...input, arrangements } : input,
    // (wedges that say how a centre of five or six has its donors are read, as that; and a square's two wedges and two hashes, where
    //  they are read as how its donors stand)
    unread: unreadWedges(drawing, read).flatMap((i) => (shaped.some((x) => x.metal === i) || (squareByWedges(drawing, i) && arrangements.some((x) => x.metal === i)) ? [] : [part.atoms[i].id])),
    bondAt,
    get perspective() {
      // (a centre with a wedge of its own, as one of a cage on a ring that looks flat takes it, is read from that, not from the ring)
      return (perspective ??= new Map([...recognisedSaid(drawing.atoms, drawing.bonds, cageViews)].filter(([i]) => !drawing.bonds.some((b) => b.wedge?.narrow === i))));
    },
  };
}

/**
 * `input` - identity's input of `part`, its labels as they are there - as version 0.1.37 read it, for what its files' keys were made of
 * (utils/arrangementsSettled, projections/flatAgain): arrangements at metals alone, and the hydrogens of a ligand bound face-on counted as
 * that version did - each line to it a bond, so that a ferrocene's CH drawn so with its double bond had none, and one bound by its middle
 * as if it were not bound, one more at each such carbon.
 */
export function readBefore(input: IdentityInput, part: Model): IdentityInput {
  const arrangements = (input.arrangements ?? []).filter((x) => isMetal(input.atoms[x.metal].el));
  const lined = new Map(linedFaceOn(part).flatMap((s) => s.lines.map((k) => [k, part.atoms[s.metal]] as const)));
  if (!lined.size && !part.bonds.some((b) => b.endpoints?.length)) return { ...input, arrangements };
  const bound = new Set(part.bonds.flatMap((b, k) => b.endpoints ?? (lined.has(k) ? [b.a, b.b].filter((id) => id !== lined.get(k)!.id) : [])));
  // (each such line to a metal of its own: no ligand is then on one metal by more than one of its atoms)
  let next = 1 + Math.max(...part.atoms.map((a) => a.id));
  const metals = new Map([...lined].map(([k, m]) => [k, { ...m, id: next++ }]));
  const to = (k: number, id: number) => (lined.get(k)?.id === id ? metals.get(k)!.id : id);
  const alone = { atoms: [...part.atoms, ...metals.values()], bonds: part.bonds.map((b, k) => ({ ...b, a: to(k, b.a), b: to(k, b.b) })).filter((b) => !b.endpoints?.length) };
  const hs = undrawnHydrogens(alone);
  return { ...input, arrangements, atoms: input.atoms.map((a, i) => (bound.has(part.atoms[i].id) ? { ...a, hs: hs.get(part.atoms[i].id) ?? 0 } : a)) };
}

/** The end carbons, by id, of the allyls on a metal in `part` whose group is drawn on neither side, syn nor anti, where that sets something (lib/chem/perception/allylEnds). */
export const allylEndsNotGiven = (part: Model): number[] => allylsLeft(part).ends;

/** Those ends, and the bonds of every allyl on a metal in `part`, by id: which one is drawn double says nothing, so none has a cis or trans of its own to be given. */
export function allylsLeft(part: Model): { ends: number[]; bonds: Set<number> } {
  const out = labelsDrawnOut(part);
  if (!out.atoms.some((a) => transitionMetal.has(elementOf(a.el)))) return { ends: [], bonds: new Set() };
  const { input } = identityInputOf(out);
  const chains = allylsBound(input).map(({ chain }) => new Set(chain.map((i) => out.atoms[i].id)));
  return { ends: allylEndsOpen(input).map((i) => out.atoms[i].id), bonds: new Set(part.bonds.filter((b) => chains.some((c) => c.has(b.a) && c.has(b.b))).map((b) => b.id)) };
}

/**
 * `part` with its lent bonds - each arrow, and each coordination line of order 1 between two atoms - in the one form Meno writes them in
 * (lib/chem/perception/lentBond `lentForm`): one between two main-group atoms a plain single bond, its donor's charge one more and its
 * taker's one less; one to a metal donors coordinate, or to an atom that is no element (a label, a star), an arrow from its donor (`a`),
 * whether it was drawn as one or as a line. Only the bonds whose two atoms `within` holds, where it is given. `part` itself where it holds
 * no lent bond: what a structure's identity, its SMILES and an abbreviation saved from it read, never what the page draws.
 */
export function lentFormDrawn(part: Model, within?: ReadonlySet<number>): Model {
  const lentHere = (b: Model["bonds"][number]) => (b.dative || b.coordination) && (!within || (within.has(b.a) && within.has(b.b)));
  if (!part.bonds.some(lentHere)) return part;
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  // (every bond, the lent ones told by their kind: which atoms of a ligand are bound to a metal face-on is asked of the whole structure)
  const bonds = part.bonds.filter((b) => index.has(b.a) && index.has(b.b)).map((b) => (lentHere(b) ? b : { ...b, dative: undefined, coordination: undefined }));
  const el = readIn(part);
  const form = lentForm(
    // (each atom as a reader of elements takes it: a label, or a group held under an element's symbol, is no element)
    part.atoms.map((a) => ({ el: el(a), charge: a.charge })),
    bonds.map((b) => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)! })),
  );
  const asWritten = new Map(bonds.map((b, k) => [b.id, form.bonds[k]]));
  // (a valence an atom states counts a bond written with its charges, and counted none for the pair: a borane's B of three keeps its three H)
  const more = new Map<number, number>();
  bonds.forEach((b, k) => {
    if (form.bonds[k]?.as !== "charges") return;
    for (const id of [b.a, b.b]) more.set(id, (more.get(id) ?? 0) + 1 - setValenceOrder(b, el(part.atoms[index.get(id)!])));
  });
  const stated = (a: Model["atoms"][number]) => (a.valence != null && more.get(a.id) ? { ...a, valence: a.valence + more.get(a.id)! } : a);
  return {
    atoms: part.atoms.map((a, i) => ((a.charge ?? 0) === form.charges[i] ? stated(a) : withCharge(stated(a), form.charges[i]))),
    bonds: part.bonds.map((b) => {
      const l = asWritten.get(b.id);
      if (!l) return b;
      const { dative: _dative, coordination: _coordination, ...plain } = b;
      return l.as === "charges" ? plain : { ...plain, a: part.atoms[l.donor].id, b: part.atoms[l.taker].id, dative: true };
    }),
  };
}

/** An atom with its charge `charge`: none kept where it is 0. */
function withCharge<T extends { charge?: number }>(a: T, charge: number): T {
  const { charge: _was, ...rest } = a;
  return (charge ? { ...rest, charge } : rest) as T;
}

/**
 * What a structure drawn, `part`, asks of identity as the compound it is (`identityInputOf`): its repeat units there as often as their
 * counts say (./repeatUnits), its labels drawn out, its AND and OR groups with it (`withGroups`); a hydrogen bond in it - an enol's
 * own - no bond of it, which identity's input leaves out itself. Where a unit's count is a letter, or it cannot be written out, the
 * structure is the same as no other (`unstated`), its input that of the one unit drawn. Its unread atoms by the drawing's ids. A ligand
 * bound to a metal face-on is on its middle, however it is drawn (`faceOnInputOf`); not with `faces` false, as an older file's keys were made.
 */
export function structureInputOf(part: Model, faces = true): { input: IdentityInput; unread: number[] } {
  const written = unitsWritten(part);
  const drawn = labelsDrawnOut("why" in written ? part : written.model);
  const { input, unread } = faces ? faceOnInputOf(drawn) : identityInputOf(drawn);
  const asked = withGroups(input, drawn, faces);
  if ("why" in written) return { input: { ...asked, unstated: repeatState(written.why) }, unread };
  return { input: asked, unread: [...new Set(unread.map((id) => written.atomOf.get(id) ?? id))] };
}

/** `input`, identity's input of `part` as it is drawn, said to be of a structure whose repeat units cannot be counted where they cannot: then the same as no other. */
export function statedInput(input: IdentityInput, part: Model): IdentityInput {
  const why = repeatsWhy(part, WRITTEN_MOST);
  return why ? { ...input, unstated: repeatState(why) } : input;
}

/** A structure drawn's identity as the compound it is (`structureInputOf`): for what says whether two structures drawn are the same one. */
export function identityOfStructure(part: Model): { text: string; complete: boolean; unread: number[] } {
  const { input, unread } = structureInputOf(part);
  return { ...identity(input), unread };
}

/** A structure drawn's identity (lib/chem `identity`), its AND and OR groups with it (`withGroups`), and the atoms whose wedges it could not read (`identityInputOf`): of the drawing as it is, a repeat unit once - for what redraws it and asks whether it still says the same. */
export function identityOfDrawn(part: Model): { text: string; complete: boolean; unread: number[] } {
  const { input, unread } = faceOnInputOf(part);
  return { ...identity(withGroups(input, part)), unread };
}

/**
 * `identityInputOf`, each ligand drawn with a line from its metal to every atom of it on one star, as one drawn with a bond to its middle
 * is: an alkene's too, where the drawing says it is one (./faceOnDrawn). So what is read round the metal - which donors lie across, how
 * they stand, its configuration - is read of that drawing, and one compound's two drawings are one. Its atoms keep the hydrogens and the
 * configurations they have as drawn, a mark at a ring's atom naming the metal. The stars come after the drawing's atoms. Left as it is
 * drawn: a chain with a configuration given at one of its atoms, which says the face its metal is on.
 */
export function faceOnInputOf(part: Model): { input: IdentityInput; unread: number[] } {
  const own = identityInputOf(part);
  const beside = (i: number) => own.input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const lined = linedFaceOn(part).filter((s) => !s.atoms.some((i) => own.input.atoms[i].tetra) || roundRing(s.atoms, beside));
  if (!lined.length) return own;
  const { input, unread } = identityInputOf(byMiddles(part, lined));
  const ligand = new Set(lined.flatMap((s) => s.atoms));
  const metals = new Set(lined.map((s) => part.atoms[s.metal].id));
  const atoms = input.atoms.map((a, i) => {
    const drawn = own.input.atoms[i];
    if (!drawn) return a;
    const { tetra, ...rest } = a;
    const mark = ligand.has(i) ? drawn.tetra : tetra;
    return { ...rest, hs: drawn.hs, ...(mark ? { tetra: mark } : {}) };
  });
  return { input: { ...input, atoms }, unread: [...own.unread.filter((id) => !metals.has(id)), ...unread.filter((id) => metals.has(id))] };
}

/**
 * `input`, identity's input of `part` (`identityInputOf`, its atoms in `part`'s order), with the face each ring bound to a metal has it on
 * (`withFaces`) and the AND and OR groups `part`'s centres are drawn in (lib/chem/identity `IdentityGroup`): for what says whether two structures drawn are the same structure
 * (*Same as* in Enumerate and Substituents, a record's key, a search for the same compound). Not for what gives a structure one
 * configuration - a stereoisomer made, its mirror image - whose configuration is the whole of it. `input` itself where none is.
 * `faces` false: as Meno had it before it read a ring's faces, for what an older file's keys were made with (utils/arrangementsSettled).
 */
export function withGroups(given: IdentityInput, part: Model, faces = true): IdentityInput {
  const input = faces ? withFaces(given, part) : given;
  const groups = new Map<string, IdentityGroup & { atoms: number[] }>();
  part.atoms.forEach((a, i) => {
    const g = a.stereoGroup;
    if (!g || g.kind === "abs") return;
    const name = `${g.kind}${g.n ?? 1}`;
    const into = groups.get(name) ?? { kind: g.kind, atoms: [] };
    into.atoms.push(i);
    groups.set(name, into);
  });
  return groups.size ? { ...input, groups: [...groups.values()] } : input;
}

/**
 * `input` with the face each ring bound to a metal face-on has its metal on, where its groups make the two unlike and the drawing shows it
 * (chem/facesDrawn): each of the ring's atoms marked by the two beside it, its metal and its own group or hydrogen, as its SMILES marks it.
 * Where it shows none, a wedge on the ring's own bond is none of an atom's: as the SMILES has it too (`onlyInRing`).
 */
function withFaces(input: IdentityInput, part: Model): IdentityInput {
  const bare = onlyInRing(part);
  if (!bare.size) return input;
  const faces = facesShown(part);
  const place = new Map(part.atoms.map((a, i) => [a.id, i]));
  const marks = new Map<number, NonNullable<IdentityInput["atoms"][number]["tetra"]>>();
  for (const { metal, ring, sense } of faces)
    ring.forEach((id, k) => {
      const [i, before, after, m] = [id, ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length], metal].map((a) => place.get(a)!);
      const others = input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])).filter((o) => o !== before && o !== after && o !== m);
      if (others.length <= 1) marks.set(i, { neighbours: [before, after, m, others[0] ?? -1], volume: sense === 1 ? -1 : 1 });
    });
  return {
    ...input,
    atoms: input.atoms.map((a, i) => {
      if (marks.has(i)) return { ...a, tetra: marks.get(i)! };
      if (!a.tetra || !bare.has(part.atoms[i]?.id)) return a;
      const { tetra: _t, ...rest } = a;
      return rest;
    }),
  };
}

/**
 * `part` with each label that stands for atoms drawn out as those atoms -
 * those it holds (`abbrev`, as Clean-up writes a group by its label), else
 * the dictionary's - the labelled atom become the one it is attached by,
 * where the label is, each bond out leaving from the atom it leaves by: so the structure as identity reads it whether a group
 * is written by its label or drawn out. Not laid out among the drawing, as
 * *Expand abbreviation* lays it out: only what each configuration says is
 * read from where atoms are, and turned whole a group's say the same - a
 * group it holds turned, as there, by as much as its bond out has turned
 * since. A label Meno does not know stays as it is. What a label does not
 * say is not read of the atoms it is drawn out as: a centre whose
 * arrangement it leaves unsaid (SF4Cl's S) is marked "not given", as there
 * (./arrangementsMarked `labelsMarked`), and a double bond into a label -
 * NBoc on a C=N - states no E or Z: the label shows no side, and the group
 * lies on one only because it has to lie somewhere; but where the label has
 * another bond drawn, that bond shows the side, and a group the label
 * holds as it was drawn (`abbrev`) keeps the side it was drawn on, turned
 * with its bond as *Expand abbreviation* turns it. `from`,
 * where given, is told each atom drawn out of a label, by its id, the
 * label's atom's id: the atom it is drawn in on the page. `before`: as Meno
 * read a label before it did any of this - for what an older file's keys
 * were made with (utils/arrangementsSettled), which had every bond of a
 * label at one atom; or, "each bond its own", as its files and Copy as
 * SMILES had it, each bond at the atom it leaves by (./labelsSince).
 * A label that names a ligand bound to a metal face-on - Cp, Cp*, allyl,
 * cod - is written out as bound so (lib/chem/ligands `ligandByFace`), by
 * each of its C=C where it has several, and not as the group it names
 * elsewhere; not `before`, where it was that group.
 */
export function labelsDrawnOut(part: Model, from?: Map<number, number>, before: boolean | "each bond its own" = false): Model {
  if (!part.atoms.some((a) => a.abbrev || !isElementSymbol(a.el))) return part;
  // (its ids below -1, which names the H of a centre in what is kept: configuration/kept)
  let next = -2;
  const group = new Set<number>();
  const atoms: Model["atoms"] = [];
  // (a double bond a move left in line: neither E nor Z, whatever the group still carries - lib/chem/openAtLabel)
  const bonds: Model["bonds"] = [...inLineOpen(part).bonds];
  const untold = new Set<number>();
  // (the atoms a label Meno has the group of was drawn out at, bonded there by one bond)
  const laidOut = new Set<number>();
  // (the bonds a label beside lends its pair by, by place, each as it was drawn)
  const lentBy = new Map<number, Model["bonds"][number]>();
  const besideOf = standingBeside(part);
  for (const a of part.atoms) {
    const beside = besideOf(a.id);
    // (a label of one element and its H - OH, HO, SH, NH2, H2N - is that element, where its bonds leave it as many H)
    const one = a.abbrev || isElementSymbol(a.el) ? null : elementWithHydrogens(a.el);
    if (one) {
      const order = part.bonds.reduce((sum, b) => sum + (b.a === a.id || b.b === a.id ? (before ? b.order : valenceOrder(b, one.el)) : 0), 0);
      if (implicitHydrogens(one.el, order, a.charge ?? 0, a.radical) === one.h) {
        atoms.push({ ...a, el: one.el });
        continue;
      }
    }
    // (what it is bonded to by its one bond, where that is a metal, or a label whose first atom is one: Mn(CO)3)
    const metal = !before && beside.length === 1 && isMetal(elementBeside(beside[0]) ?? "") ? beside[0].id : undefined;
    // (a label Meno knows by name, read on its bonds; `before`, by its name alone, as it was)
    const named = a.abbrev
      ? before
        ? a.abbrev
        : heldAsItLies(a.abbrev, beside[0])
      : isElementSymbol(a.el)
        ? null
        : before
          ? markedThen(placedByName(a.el, beside), before)
          : // (one of several metals that does not say what holds them is counted, though it is never drawn out: lib/chem/ligands `untold`)
            (placedAbbreviation(a, beside.length > 1 ? beside : (beside[0] ?? null), NOMINAL_BOND_LENGTH) ?? unplacedAbbreviation(a, beside.length > 1 ? beside : (beside[0] ?? null)));
    // (a ligand bound face-on, its odd electron the one it shares with the metal, as a ring drawn there has it: none said of it)
    const bound = metal != null && named?.haptic?.length ? (a.abbrev ? named : { ...named, atoms: named.atoms.map(({ radical: _shared, ...x }) => x) }) : null;
    const s = bound ?? named;
    if (!s?.atoms.length) {
      atoms.push(a);
      continue;
    }
    const head = s.attach[0] ?? 0;
    if (!a.abbrev && beside.length === 1) laidOut.add(a.id);
    const ids = s.atoms.map((_, k) => (k === head ? a.id : next--));
    // (each bond out from the atom it leaves by, in the order of the bonds: a residue between two amides, from its N and from its C=O)
    let way = 0;
    for (const [i, b] of bonds.entries()) {
      if (before === true || (b.a !== a.id && b.b !== a.id)) continue;
      const lends = !before && !a.abbrev && s.lends?.[way] && !b.dative;
      const by = s.attach[way++] ?? head;
      const to = ids[by];
      const at = b.a === a.id ? b.b : b.a;
      // (a donor that lends its pair to an atom that takes one keeps all its H - a water on a metal: as the file writer has it)
      if (lends && takesLabelPair(part.atoms.find((x) => x.id === at))) {
        bonds[i] = { ...b, coordination: true, a: to, b: at, ...(b.narrow === a.id ? { narrow: to } : {}) };
        lentBy.set(i, b);
      } else if (to !== a.id) bonds[i] = { ...b, ...(b.a === a.id ? { a: to } : { b: to }), ...(b.narrow === a.id ? { narrow: to } : {}) };
      // (a ring a file bonds to a metal by all its atoms, the bond named at one of them: bound by them all, as it is drawn out)
      //  (and one named, Cp*, on a metal by its middle: else the carbon whose electron the metal has would be one H too many)
      //  (on a metal's sign too - M, PdL2 - where it is bound by one ring or C=C: Cp*, not cod)
      const far = part.atoms.find((x) => x.id === at) ?? a;
      const onIt = bound || anyMetal.has(elementBeside({ to: far }) ?? "") || (s.haptic?.length === 1 && !far.abbrev && metalSign(far.el));
      const pi = s.atoms[by].el === "*" && !onIt ? undefined : s.haptic?.find((h) => h.star === by);
      if (pi) bonds[i] = { ...bonds[i], endpoints: pi.atoms.map((k) => ids[k]), attach: "all", coordination: true };
    }
    // (a ligand of several C=C, cod, on the one bond it is drawn with: bound by each, as a file has it - lib/chem/molWriter)
    if (bound)
      for (const at of bound.attach.slice(1)) {
        const pi = bound.haptic!.find((h) => h.star === at);
        if (pi) bonds.push({ id: next--, a: metal!, b: ids[at], order: 1, coordination: true, endpoints: pi.atoms.map((k) => ids[k]), attach: "all" });
      }
    for (const id of ids) {
      group.add(id);
      if (id !== a.id) from?.set(id, a.id);
    }
    // (a charge set at the label is its first atom's: as the file writer has it)
    s.atoms.forEach(({ x, y, arrangementOpen, ...chem }, k) => {
      atoms.push({ ...(k === head && !before ? setAtLabel(a, !a.abbrev && beside.length > 0) : {}), ...chem, ...unitsOnto(chem.sgroups, a.sgroups), id: ids[k], x: a.x + x, y: a.y + y, r: a.r });
      if (a.abbrev ? arrangementOpen : !s.arranged?.includes(k)) untold.add(ids[k]);
    });
    for (const b of s.bonds) {
      const { a1, a2, endpoints, narrow, ...rest } = b;
      bonds.push({ ...rest, id: next--, a: ids[a1], b: ids[a2], stereo: b.stereo ?? "none", ...(narrow != null ? { narrow: ids[narrow] } : {}), ...(endpoints ? { endpoints: endpoints.map((e) => ids[e]) } : {}) } as Model["bonds"][number]);
    }
  }
  if (before) return { atoms, bonds };
  // (a BH3 beside a donor's label: its hydrogens as they were said on the bond as drawn)
  for (const [i, was] of lentBy) {
    const at = atoms.findIndex((x) => x.id === bonds[i].b);
    if (at >= 0) atoms[at] = takenByLine(atoms[at], was);
  }
  sidesThroughLabels(part, atoms, bonds);
  // (between atoms of carbon and nitrogen, whose double bonds have an E and a Z: a sulfoximine's or a phosphazene's S=N or P=N has none,
  //  and a mark on it would leave the centre at its S or P unread)
  const into = bonds.some((b) => b.order === 2 && b.id >= 0 && (laidOut.has(b.a) || laidOut.has(b.b)));
  const sided = new Set(into ? atoms.flatMap((a) => (["C", "N"].includes(readAs(a)) ? [a.id] : [])) : []);
  const opened = into ? bonds.map((b) => (b.order === 2 && (laidOut.has(b.a) || laidOut.has(b.b)) && sided.has(b.a) && sided.has(b.b) && b.id >= 0 ? { ...b, stereo: "either" as const } : b)) : bonds;
  return groupsKept(labelsMarked({ atoms, bonds: opened }, untold), group);
}

/**
 * A double bond's kept cis or trans told by an atom beyond a label at its end - an oxime ether's N-O under one label, told by the
 * O's carbon - told of the label's own atom there, now that it is drawn out (`atoms`, `bonds`, changed in place): on the side the
 * places give it, or, where the drawing with its label shut (`part`) shows the kept side the other way, on the other.
 */
function sidesThroughLabels(part: Model, atoms: Model["atoms"], bonds: Model["bonds"]): void {
  const near = (id: number, but: number) => bonds.flatMap((b) => (b.a === id && b.b !== but ? [b.b] : b.b === id && b.a !== but ? [b.a] : []));
  for (const [i, b] of bonds.entries()) {
    const set = b.order === 2 && typeof b.config === "object" && "set" in b.config ? b.config.set : undefined;
    const was = set && part.bonds.find((x) => x.id === b.id);
    if (!set || !was) continue;
    const [p, q] = [near(b.a, b.b), near(b.b, b.a)];
    const now = [p.includes(set.refs[0]) ? set.refs[0] : p.length === 1 ? p[0] : null, q.includes(set.refs[1]) ? set.refs[1] : q.length === 1 ? q[0] : null];
    if (now[0] == null || now[1] == null || (now[0] === set.refs[0] && now[1] === set.refs[1])) continue;
    const shut = sameSide(part.atoms, was, set.refs);
    const out = sameSide(atoms, b, [now[0], now[1]]);
    if (shut != null && out != null) bonds[i] = { ...b, config: { set: { ...set, refs: [now[0], now[1]], cis: (shut === set.cis) === out } } };
  }
}

/** Whether two atoms lie on one side of a bond's line, by their places; null where either lies on it. */
function sameSide(atoms: Model["atoms"], bond: { a: number; b: number }, refs: readonly [number, number]): boolean | null {
  const [a, b, p, q] = [bond.a, bond.b, ...refs].map((id) => atoms.find((x) => x.id === id));
  if (!a || !b || !p || !q) return null;
  const side = (r: { x: number; y: number }) => (b.x - a.x) * (r.y - a.y) - (b.y - a.y) * (r.x - a.x);
  const [s, t] = [side(p), side(q)];
  return Math.abs(s) < 1e-6 || Math.abs(t) < 1e-6 ? null : s > 0 === t > 0;
}

/**
 * The group a label names as Meno read it before it read labels on their bonds: by its name, or by the same written the other way round,
 * the one of a bond on its right (MeO, AcO, HO2C), laid off its first bond. For the keys of older files (`labelsDrawnOut`, `before`).
 */
function placedByName(label: string, beside: readonly WayOut[]) {
  const placed = (text: string) => {
    const s = (beside.length ? bondedAbbreviationStructure(text) : null) ?? (bondsWantedAlone(text) == null ? abbreviationStructure(text) : null);
    return s?.atoms.length ? placedStructure(s, beside[0] ?? null, NOMINAL_BOND_LENGTH) : null;
  };
  return placed(label) ?? (bondsFromRight(beside) ? placed(reversedLabel(label)) : null);
}

/**
 * A group so read with the unpaired electron Meno then marked on the odd carbon of each pi system of it that a metal holds - an allyl's
 * end, a ring's fifth carbon, with no charge and no double bond of its own (lib/chem/abbreviationPlace `drawnAsSaid`): what an older
 * file's keys were made with, so for those alone (`before` true).
 */
function markedThen(s: ReturnType<typeof placedByName>, before: boolean | "each bond its own") {
  if (!s?.haptic?.length || before !== true) return s;
  const odd = new Set(s.haptic.flatMap((h) => h.atoms).filter((i) => s.atoms[i].el === "C" && !s.atoms[i].charge && !s.bonds.some((b) => b.order > 1 && (b.a1 === i || b.a2 === i))));
  return odd.size ? { ...s, atoms: s.atoms.map((a, i) => (odd.has(i) ? { ...a, radical: "doublet" as const } : a)) } : s;
}

/** A label of one element and its H, either way round - OH, HO, SH, NH2, H2N - as the element and the count; null for any other. */
function elementWithHydrogens(text: string): { el: string; h: number } | null {
  const m = /^(?:H(\d*))?([A-Z][a-z]?)(?:H(\d*))?$/.exec(text);
  if (!m || (m[1] === undefined) === (m[3] === undefined) || m[2] === "H" || !isElementSymbol(m[2])) return null;
  const n = m[1] ?? m[3];
  return { el: m[2], h: n ? Number.parseInt(n, 10) : 1 };
}

/**
 * How far, in degrees, each of a four-donor metal's bonds may lie from a diagonal of the page for the X to be read, and from
 * its own two lines for a cross (`arrangementsDrawn`): half of the 45 between the page's diagonals and its axes.
 */
const X_SLACK = 22.5;

/**
 * Which of each metal's donors the drawing has across from each other
 * (lib/chem/arrangement `pairingDrawn`): a metal of six, however drawn
 * (Brecher 2006, ST-2.11: three lines, plain or with wedges); a metal of
 * four only where the drawing states it square planar - as the X, each
 * bond within `X_SLACK` degrees of a diagonal of the page, or in ST-2.6's
 * wedge form, two bonds wedged and two hashed, each narrow at the metal -
 * or where it is surely square planar (lib/layout/perceive
 * `squarePlanarMetal`: Pt(II), Pd(II), Au(III), Rh(I), Ir(I)) and drawn as
 * a cross (upright, ST-2.6's acceptable form, or turned any way: `crossDrawn`),
 * a chelate's as any other, by the chemist: not still
 * marked "Which donors are next to each other is not given", as Meno lays
 * one out where nothing gave its arrangement. Any other metal's upright cross
 * states no geometry, and is read as none; so is any metal still carrying
 * that mark, of four donors or six. A main-group atom of six bonds
 * (lib/chem/perception/elements `arrangedCentre`: SF4Cl2's S) is read as a
 * metal of six. None where the drawing does not say which pairing, nor
 * where a hydrogen on the centre is counted and not drawn: the drawing
 * then does not say where it is.
 */
export function arrangementsDrawn(
  drawing: ReturnType<typeof drawingOf>,
  part?: Model,
  oneOf?: (metal: number, ways: readonly Arranged["pairs"][]) => Arranged["pairs"] | null,
): Arranged[] {
  const around: number[][] = drawing.atoms.map(() => []);
  // (a hydrogen bond drawn to the metal is no donor: it takes no place round an atom)
  for (const b of drawing.bonds) {
    if (!ofTheStructure(b)) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  const out: Arranged[] = [];
  drawing.atoms.forEach((a, m) => {
    const donors = around[m];
    if (!arrangedCentre(a.el ?? "", donors.length) || a.hs || (!isMetal(a.el ?? "") && cagesCorner(donors, (i) => around[i]))) return;
    if (donors.some((d) => ownMath.hypot(drawing.atoms[d].x - a.x, drawing.atoms[d].y - a.y) < 1e-6)) return;
    const angle = donors.map((d) => ownMath.atan2(drawing.atoms[d].y - a.y, drawing.atoms[d].x - a.x));
    // (one Meno laid out with nothing given, still marked so: none, however drawn - four donors or six)
    if (part && arrangementMarked(part.atoms[m], part.atoms, part.bonds)) return;
    if (donors.length === 4 && !squarePlanarDrawn(drawing, m, angle) && !(part && crossDrawn(angle) && surelySquare(drawing, m, around)) && !(part && bridgedSquare(drawing, m, around))) return;
    // (a pairing whose every pair is drawn across - none of six side by side - as Clean-up reads it)
    const partner = pairingDrawn(angle);
    if (partner && pairsDrawnAcross(angle, partner)) return void out.push({ metal: m, pairs: pairsOf(donors, partner) });
    // (six donors in the earlier picture: one structure however it is read, or none - `oneOf`, where the whole structure is at hand)
    const ways = donors.length === 6 && oneOf ? earlierPicture(angle) : null;
    const chosen = ways && oneOf!(m, ways.map((w) => pairsOf(donors, w)));
    if (chosen) out.push({ metal: m, pairs: chosen });
  });
  return out;
}

/** Whether a four-donor metal `m`, its bonds at `angle`, is drawn as ST-2.6 draws a square-planar centre: the X, or two wedges and two hashes narrow at it. */
function squarePlanarDrawn(drawing: ReturnType<typeof drawingOf>, m: number, angle: readonly number[]): boolean {
  const offDiagonal = (t: number) => {
    const q = (((t % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)) - Math.PI / 4;
    return (Math.abs(q) * 180) / Math.PI;
  };
  return angle.every((t) => offDiagonal(t) < X_SLACK) || squareByWedges(drawing, m);
}

/** Whether a metal's four bonds are ST-2.6's wedge form: two wedges and two hashes, each narrow at it. */
function squareByWedges(drawing: ReturnType<typeof drawingOf>, m: number): boolean {
  const wedges = drawing.bonds.filter((b) => (b.a === m || b.b === m) && b.wedge?.narrow === m).map((b) => b.wedge!.stereo);
  return wedges.length === 4 && wedges.filter((w) => w === "up").length === 2;
}

/**
 * Whether the four-donor metal `m` of `part`, by its place, is square planar beyond doubt: drawn so with wedges, or one that surely is
 * (`surelySquare`). A plain X at any other - a dichromate's chromium, a zinc - is how a tetrahedral one is drawn too: identity compares
 * which of its groups lie across, and a text that names a geometry (@SP) does not state it.
 */
export function squareStated(part: Model, m: number): boolean {
  const drawing = drawingOf(part);
  const around: number[][] = drawing.atoms.map(() => []);
  for (const b of drawing.bonds) {
    if (!ofTheStructure(b)) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  return squareByWedges(drawing, m) || surelySquare(drawing, m, around);
}

/**
 * Whether a four-donor metal's bonds, at `angle`, are a cross whichever way it is turned: each within `X_SLACK` degrees of two lines at
 * right angles, the drawing's own and not the page's - so that a complex turned on the page says what it said.
 */
function crossDrawn(angle: readonly number[]): boolean {
  const quarter = Math.PI / 2;
  const off = angle.map((t) => ((t % quarter) + quarter) % quarter).sort((p, q) => p - q);
  // (the widest space between them, round the quarter turn: what is left is where all four lie)
  const space = Math.max(...off.map((t, i) => (i + 1 < off.length ? off[i + 1] : off[0] + quarter) - t));
  return ((quarter - space) * 180) / Math.PI <= 2 * X_SLACK;
}

/**
 * Whether four-donor metal `m` is held to another metal by bridges - its donors joined only through that other metal, none a
 * chelate's - and is surely square planar: [Pt2Cl4(NH3)2]'s Pt. The layout sets such a pair out as a diamond whose bonds lie
 * neither on the X nor on the upright cross; its pairs are read as drawn all the same (`pairingDrawn` - none where tied), so that
 * Clean-up leaves cis and trans what they were (found in the chemistry check).
 */
function bridgedSquare(drawing: ReturnType<typeof drawingOf>, m: number, around: readonly number[][]): boolean {
  const donors = around[m];
  const isM = (j: number) => isMetal(drawing.atoms[j].el ?? "");
  // (from each donor, through any atom but this metal: reaching another donor only by way of another metal is a bridge; otherwise a chelate)
  // (from every donor: the first may be an end, the bridges two of the others)
  const joined = (through: boolean) =>
    donors.some((from) => {
      const reached = new Set([from]);
      for (const todo = [from]; todo.length; ) {
        for (const w of around[todo.pop()!]) {
          if (w === m || reached.has(w) || (!through && isM(w))) continue;
          reached.add(w);
          todo.push(w);
        }
      }
      return donors.some((d) => d !== from && reached.has(d));
    });
  return joined(true) && !joined(false) && surelySquare(drawing, m, around);
}

/** Whether metal `m` is surely square planar as the drawing makes it (lib/layout/perceive `squarePlanarMetal`), a chelate's, or one held to another by bridges, as any other: Pt(gly)(NH3)Cl's. */
function surelySquare(drawing: ReturnType<typeof drawingOf>, m: number, around: readonly number[][]): boolean {
  const order = new Map(drawing.bonds.map((b) => [b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`, b.order]));
  const sq = squarePlanarMetal(
    {
      el: (j) => drawing.atoms[j].el ?? "",
      charge: (j) => drawing.atoms[j].charge ?? 0,
      hs: (j) => drawing.atoms[j].hs ?? 0,
      neighbours: (j) => around[j],
      order: (p, q) => order.get(p < q ? `${p},${q}` : `${q},${p}`) ?? 1,
    },
    m,
    donorValence,
    true,
  );
  return !!sq?.sure;
}


