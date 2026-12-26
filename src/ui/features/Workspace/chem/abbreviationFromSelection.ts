import { isElementSymbol } from "../../../../lib/roles/molblock";
import { writeSmiles, type SmilesAtomOut } from "../../../../lib/chem/smiles";
import { smilesGroup } from "../../../../lib/chem/abbreviations";
import { bondChem } from "../../../../lib/chem/molecule";
import type { Model } from "../store/types";
import { contractToAbbreviation, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { readStereo } from "../../../../lib/layout/drawn";
import { drawingOf, readIn, undrawnHydrogens } from "./drawing";
import { lentFormDrawn } from "./identityOf";
import { holdsUnit } from "../../../../lib/chem/repeatCount";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { lentBond } from "../../../../lib/chem/perception/lentBond";

/**
 * The selected atoms as an abbreviation's structure: SMILES from a "*" where
 * the one bond out of them leaves - the atom on its other end - with each
 * atom's hydrogens as the page counts them in the whole drawing
 * (chem/drawing `undrawnHydrogens`: a dative, coordination or hydrogen bond
 * as a drawing counts it, a valence a file sets kept), so that the group put
 * down again is the one selected - and each lent bond inside it, an arrow or
 * a coordination line, in the one form Meno writes it in (identityOf
 * `lentFormDrawn`): H3N->BH3 on a CH2 saved as *C[NH2+][BH3-], a phosphine
 * lending to a gold as *C[PH2]->[Au]Cl. Or why they cannot be one: they must be
 * held together by their bonds, have exactly one bond to the rest of the
 * drawing, and be elements, none an abbreviation or other label; and put
 * down again from its SMILES, as a label is expanded, the group must be the
 * one selected (`comesBack`).
 * Wedges are not kept: an abbreviation's structure has no stereo - and
 * where its bonds, or its bond out, show any - marked, or a double bond's
 * cis or trans by how it is drawn - or it is drawn in perspective (an atom
 * in depth, or a centre such a drawing shows: `z`, `stereoCentre`), that is
 * said (`notKept`), never passed over.
 */
export function abbreviationFromSelection(
  model: Model,
  ids: ReadonlySet<number>,
): { smiles: string; notKept?: string } | { problem: string } {
  const inside = model.atoms.filter((a) => ids.has(a.id));
  if (!inside.length) return { problem: "Select the atoms the abbreviation stands for." };
  const crossing = model.bonds.filter((b) => ids.has(b.a) !== ids.has(b.b));
  if (crossing.length !== 1) {
    return {
      problem:
        crossing.length === 0
          ? "Select a group with one bond to the rest of the structure: where it is attached."
          : `The selection has ${crossing.length} bonds to the rest of the structure; an abbreviation has one.`,
    };
  }
  const read = readIn(model);
  const labelled = inside.find((a) => !isElementSymbol(read(a)) || a.list || a.rgroups?.length);
  if (labelled) return { problem: `${labelled.el} is a label, not an element: expand it first.` };
  if (holdsUnit(inside)) return { problem: "It has a repeat unit in brackets, whose count an abbreviation does not say." };
  const inner = model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
  // held together?
  const reached = new Set([inside[0].id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const b of inner) {
      if (reached.has(b.a) !== reached.has(b.b)) {
        reached.add(reached.has(b.a) ? b.b : b.a);
        grew = true;
      }
    }
  }
  if (reached.size !== inside.length) return { problem: "The selected atoms are not all bonded together." };

  const out = crossing[0];
  const attach = ids.has(out.a) ? out.a : out.b;
  // (the group with its lent bonds in their one form: their charges, and each that stays lent an arrow from its donor)
  const form = lentFormDrawn(model, ids);
  const formAtoms = new Map(form.atoms.map((a) => [a.id, a]));
  const formBonds = new Map(form.bonds.map((b) => [b.id, b]));
  // the "*" first, then the atoms in the order they are drawn
  const index = new Map(inside.map((a, i) => [a.id, i + 1]));
  const bonds = [
    { a1: 0, a2: index.get(attach)!, order: out.order },
    ...inner.map((drawn) => {
      const b = formBonds.get(drawn.id)!;
      return lentBond(b) ? { a1: index.get(b.a)!, a2: index.get(b.b)!, order: 1, coordination: true as const } : { a1: index.get(b.a)!, a2: index.get(b.b)!, order: b.order, ...(isQuadruple(b) ? { quadruple: true as const } : {}) };
    }),
  ];
  // (each atom's H as the page counts them, the drawing whole: the bond out counted as the page counts it)
  const hs = undrawnHydrogens(form);
  const atoms: SmilesAtomOut[] = [
    { el: "*", hs: 0 },
    ...inside.map(({ id }) => {
      const a = formAtoms.get(id)!;
      return {
        el: a.el,
        hs: hs.get(a.id) ?? 0,
        ...(a.charge ? { charge: a.charge } : {}),
        ...(a.isotope ? { isotope: a.isotope } : {}),
      };
    }),
  ];
  const smiles = writeSmiles(atoms, bonds, 0);
  if (!comesBack(model, ids, attach, smiles)) return { problem: "It would not come back as the same structure." };
  const notKept = stereoNotKept([...inner, out], cisTransDrawn(model, ids, [...inner, out]), inside.some((a) => a.z != null || a.stereoCentre));
  return notKept ? { smiles, notKept } : { smiles };
}

/**
 * Whether the group, written as `smiles`, put down again where it is - the selection taken under one label and that label expanded
 * from `smiles`, as a saved abbreviation is put down (document `contractToAbbreviation`, `expandAbbreviation`) - is the group
 * selected: the same atoms, each with its charge, isotope, unpaired electrons and hydrogens as the page counts them there (an H drawn
 * as an atom counted on the atom it is bonded to), and the same bonds between them, each of its order and kind - both sides with their
 * lent bonds in their one form (identityOf `lentFormDrawn`), so that an amine-borane's arrow is its charges, and an arrow to a metal
 * and a coordination line to it are one kind. Its stereo and where its atoms stand are not compared: an abbreviation keeps neither.
 */
function comesBack(model: Model, ids: ReadonlySet<number>, attach: number, smiles: string): boolean {
  const nextId = Math.max(0, ...model.atoms.map((a) => a.id), ...model.bonds.map((b) => b.id)) + 1;
  const doc = { ...emptyWorkspaceDocument(), model, nextId };
  const back = expandAbbreviation(contractToAbbreviation(doc, ids, "*"), attach, smilesGroup(smiles)).model;
  const placed = new Set([attach, ...back.atoms.filter((a) => a.id >= nextId).map((a) => a.id)]);
  const a = asCompared(lentFormDrawn(model, ids), ids, attach);
  const b = asCompared(lentFormDrawn(back, placed), placed, attach);
  if (a.labels.size !== b.labels.size) return false;
  // (matched outward from the atom it is attached by, each atom to one of the same label bonded as its match is)
  const order: number[] = [attach];
  for (let k = 0; k < order.length; k++) for (const n of a.near.get(order[k])!.keys()) if (!order.includes(n)) order.push(n);
  const to = new Map<number, number>([[attach, attach]]);
  const used = new Set([attach]);
  const fits = (v: number, w: number) =>
    a.labels.get(v) === b.labels.get(w) &&
    a.near.get(v)!.size === b.near.get(w)!.size &&
    [...a.near.get(v)!].every(([n, kind]) => !to.has(n) || b.near.get(w)!.get(to.get(n)!) === kind);
  const match = (k: number): boolean => {
    if (k === order.length) return true;
    const v = order[k];
    const from = [...a.near.get(v)!.keys()].find((n) => to.has(n))!;
    for (const w of b.near.get(to.get(from)!)!.keys()) {
      if (used.has(w) || !fits(v, w)) continue;
      to.set(v, w);
      used.add(w);
      if (match(k + 1)) return true;
      to.delete(v);
      used.delete(w);
    }
    return false;
  };
  return fits(attach, attach) && match(1);
}

const PLAIN = JSON.stringify({ order: 1, dative: false });

/** A group's atoms (`ids`) as `comesBack` compares them: each but a drawn H by what it is, H counted; its bonds among them by order and kind. */
function asCompared(model: Model, ids: ReadonlySet<number>, attach: number): { labels: Map<number, string>; near: Map<number, Map<number, string>> } {
  const hs = undrawnHydrogens(model);
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const inner = model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
  const kind = (b: Model["bonds"][number]) => {
    // (a mark of stereo, of a reaction or of a haptic bond's ends is no kind: an abbreviation keeps none)
    const { stereoGroup: _g, reactingCentre: _r, endpoints: _e, attach: _t, ...chem } = bondChem(b);
    return JSON.stringify({ order: b.order, dative: !!b.dative, ...chem });
  };
  const drawnH = (id: number) => {
    const h = byId.get(id)!;
    const on = inner.filter((b) => b.a === id || b.b === id);
    return id !== attach && h.el === "H" && !h.charge && !h.isotope && on.length === 1 && kind(on[0]) === PLAIN;
  };
  const labels = new Map<number, string>();
  const near = new Map<number, Map<number, string>>();
  const extra = new Map<number, number>();
  for (const b of inner) {
    if (drawnH(b.a)) extra.set(b.b, (extra.get(b.b) ?? 0) + 1);
    else if (drawnH(b.b)) extra.set(b.a, (extra.get(b.a) ?? 0) + 1);
  }
  for (const id of ids) {
    if (drawnH(id)) continue;
    const x = byId.get(id)!;
    labels.set(id, JSON.stringify([x.el, x.charge ?? 0, x.isotope ?? 0, x.radical ?? "", (hs.get(id) ?? 0) + (extra.get(id) ?? 0)]));
    near.set(id, new Map());
  }
  for (const b of inner) {
    if (!near.has(b.a) || !near.has(b.b)) continue;
    near.get(b.a)!.set(b.b, kind(b));
    near.get(b.b)!.set(b.a, kind(b));
  }
  return { labels, near };
}

/**
 * Whether a double bond among `bonds` - or a cumulene whose atoms are all
 * the group's - has its cis or trans stated by how it is drawn, as Meno
 * reads a drawing's stereo (lib/layout/drawn `readStereo`: a group off the
 * bond's line at each end, outside a ring of up to seven).
 */
function cisTransDrawn(model: Model, ids: ReadonlySet<number>, bonds: readonly Model["bonds"][number][]): boolean {
  const drawing = drawingOf(model);
  const stereo = readStereo(drawing.atoms, drawing.bonds);
  const at = (id: number) => drawing.index.get(id);
  const pairs = new Set(bonds.map((b) => [at(b.a), at(b.b)].sort().join("-")));
  const stated = [...stereo.cisTrans.keys()].some((k) => pairs.has([drawing.bonds[k].a, drawing.bonds[k].b].sort().join("-")));
  return stated || stereo.cumulated.some((c) => c.atoms.every((i) => ids.has(model.atoms[i].id)));
}

/**
 * What of the stereo its drawing shows an abbreviation does not keep, in
 * plain words: "Its wedges are not kept: an abbreviation has no stereo." -
 * its wedges and hashes, its wavy bonds, its double bonds drawn crossed;
 * the cis or trans its double bonds are drawn in (`cisTrans`); and its
 * perspective drawing - a cage in depth, a chair, a Haworth ring - and any
 * configuration it shows with no wedge (`placed`: an atom of the group in
 * depth, or a centre such a drawing shows; said too of a cage with no
 * configuration, which errs on the safe side) - or none, where it shows
 * none.
 */
export function stereoNotKept(bonds: readonly Pick<Model["bonds"][number], "stereo">[], cisTrans = false, placed = false): string | null {
  const has = (...kinds: string[]) => bonds.some((b) => b.stereo != null && kinds.includes(b.stereo));
  const kinds = [has("up", "down") ? "wedges" : "", has("wavy") ? "wavy bonds" : "", has("either") ? "crossed double bonds" : ""].filter(Boolean);
  const and = (xs: readonly string[]) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const said = [
    ...(kinds.length ? [`its ${and(kinds)}`] : []),
    ...(cisTrans ? ["the cis or trans of its double bonds"] : []),
    ...(placed ? ["its perspective drawing, and any configuration it shows,"] : []),
  ];
  if (!said.length) return null;
  // (one of its marks is many; the cis or trans, or the perspective drawing, alone is one)
  const many = said.length > 1 || kinds.length > 0;
  const text = and(said);
  return `${text[0].toUpperCase()}${text.slice(1)} ${many ? "are" : "is"} not kept: an abbreviation has no stereo.`;
}
