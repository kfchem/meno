/**
 * Whether a label with no group of its own under it (OMe, CO2Na, PPh3) reads otherwise now than in the Meno an earlier form's file comes
 * from, which read it by its name alone and not on the bonds it is drawn on (docs/CTFILE.md, *A label on its bonds*): as another group, or
 * as words where it was a group, or the other way round. Asked as such a file is opened (chem/groupsSince), of the label with what it is
 * bonded to and no more. Pure.
 */
import { abbreviationOf, abbreviationStructure, reversedLabel, RING_TOO } from "../../../../lib/chem/abbreviations";
import { chargeWritten, ionsBeside } from "../../../../lib/chem/chargeWritten";
import { constitutionKey } from "../../../../lib/chem/identity";
import { elementBeside, readAlone, readOnBonds } from "../../../../lib/chem/labelOnBonds";
import { ligandByFace } from "../../../../lib/chem/ligands";
import { notMetal } from "../../../../lib/chem/perception/elements";
import { bondsFromRight } from "../../../../lib/layout/names";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Atom, Bond, Model } from "../store/types";
import { identityInputOf, labelsDrawnOut } from "./identityOf";

/** A sulfone or a sulfonate turned round letter by letter (O2SPh, O3SMe): S-phenyl by its O to that version, the sulfone now. */
const TURNED = /^O[23]S[A-Z]/;
/**
 * The names that version read as something else, whatever they were on: a propyl or a butyl with its prefix on an N, a P, a B or a CH -
 * the atom and the prefix read as a metal's symbol (NiPr and NiBu as nickel, PtBu as platinum) or as no name at all (NnBu, Nt-Bu) - and
 * COSiPr, CONiPr; CHOH and CHOMe as an aldehyde, a nitrate turned round (O2NO), zinc's chloride and bromide written with the metal
 * last, and PO2H2 as P(OH)2. By how such a name is made, which is how it is read now (lib/chem/abbreviations `carryingGroupOf`), not by a list of them; for
 * this alone, the rest is read by the bonds.
 */
const NAMED_OTHERWISE = /(?:(?<!CO)(?:[NPB]|CH)(?:[inst]|sec|tert)-?|CO[NS]i)(?:Pr|Bu)(?!\d)|^CHO[A-Z]|^O2NO$|^(?:Cl|Br)Zn$|PO2[HD]2$/;
/** Those it read as the formula of a metal where they stand alone on the page. */
const SALT_ALONE = /^(?:CO2|PO3)(?:Li|Na|K|Cs)2?$/;

/**
 * Whether a label is an ion now whose letters were words then: one alone written with no brackets (SO42-, Na+ Cl-), and on a bond one whose
 * charge has a figure that was taken for a count (OPO32-) or stands behind a space, or with its ion beside it (NMe3+ Cl-). False for a
 * whole ion on a bond, words then and now (SO42-), and null for any other label, which this does not say.
 */
function ionSince(el: string, own: readonly Bond[]): boolean | null {
  const whole = !!abbreviationOf(el)?.ions;
  if (!own.length) return whole || (!!ionsBeside(el) && !!readAlone(el)) || null;
  const said = chargeWritten(el);
  const since = !!ionsBeside(el) || (!!said && el.length > said.body.length + 1 && !/[)\]]$/.test(el) && !said.body.endsWith("]"));
  if (!since && !whole) return null;
  const read = !!readOnBonds(el, own.map(({ order, dative, coordination }) => ({ order, ...(dative ? { dative } : {}), ...(coordination ? { coordination } : {}) })));
  return read ? since || null : whole ? false : null;
}

/**
 * Whether a formula alone on the page is another compound than it was read as: one of Cp* and no metal, words then (Cp*SiMe3), or one of
 * palladium or platinum with three donors and two halides behind its brackets ([Pt(NH3)3]Cl2), both its anions then and one on the metal now.
 */
function formulaSince(el: string): boolean {
  const ring = !RING_TOO[el] && Object.keys(RING_TOO).some((l) => el.includes(l));
  const square = /^\[.*(?:Pd|Pt).*\](?:F|Cl|Br|I)2$/.test(el);
  if (!ring && !square) return false;
  const atoms = abbreviationStructure(el)?.atoms ?? [];
  return ring ? atoms.length > 0 && atoms.every((x) => notMetal.has(x.el)) : atoms.some((x) => (x.el === "Pd" || x.el === "Pt") && x.charge === 1);
}

/** Of `model`, the function that says whether the label at an atom reads otherwise now; each label on bonds alike is read once. */
export function labelsReadOtherwise(model: Pick<Model, "atoms" | "bonds">): (a: Atom) => boolean {
  const atoms = new Map(model.atoms.map((a) => [a.id, a]));
  const bonds = new Map<number, Bond[]>();
  for (const b of model.bonds) for (const id of [b.a, b.b]) bonds.set(id, [...(bonds.get(id) ?? []), b]);
  const read = new Map<string, boolean>();
  return (a) => {
    if (a.abbrev || isElementSymbol(a.el)) return false;
    const own = bonds.get(a.id) ?? [];
    const ion = a.charge ? null : ionSince(a.el, own);
    if (ion !== null) return ion;
    if (!own.length && formulaSince(a.el)) return true;
    // (what is beside it by its element alone: a label there is asked of itself)
    const bare = (x: Atom): Atom => ({ id: x.id, x: x.x, y: x.y, r: x.r, el: isElementSymbol(x.el) && !x.abbrev ? x.el : "C", ...(x.charge ? { charge: x.charge } : {}) });
    const beside = own.flatMap((b) => atoms.get(b.a === a.id ? b.b : b.a) ?? []);
    // (a ligand named on its metal, Cp or allyl on iron: bound by its ring or chain in that version's files too, whatever its page made of it)
    if (own.length === 1 && ligandByFace(a.el, elementBeside({ to: beside[0] }) ?? "")) return false;
    const fromRight = bondsFromRight(beside.map((x) => ({ x: x.x - a.x, y: x.y - a.y })));
    if (NAMED_OTHERWISE.test(a.el) || TURNED.test(a.el) || (fromRight && TURNED.test(reversedLabel(a.el))) || (!own.length && SALT_ALONE.test(a.el))) return true;
    const part: Model = {
      atoms: [{ ...bare(a), el: a.el, ...(a.radical ? { radical: a.radical } : {}) }, ...beside.map(bare)],
      bonds: own.map(({ id, a: p, b: q, order, dative, coordination }) => ({ id, a: p, b: q, order, stereo: "none", ...(dative ? { dative } : {}), ...(coordination ? { coordination } : {}) }) as Bond),
    };
    const place = new Map(part.atoms.map((x, i) => [x.id, i]));
    const key = JSON.stringify([
      part.atoms.map((x) => [x.el, x.charge ?? 0, x.radical ?? 0, Math.round((x.x - a.x) * 100), Math.round((x.y - a.y) * 100)]),
      part.bonds.map((b) => [place.get(b.a), place.get(b.b), b.order, !!b.dative, !!b.coordination]),
    ]);
    if (!read.has(key)) read.set(key, saidOf(labelsDrawnOut(part, undefined, "each bond its own")) !== saidOf(labelsDrawnOut(part)));
    return read.get(key)!;
  };
}

const saidOf = (drawn: Model): string => constitutionKey(identityInputOf(drawn).input);
