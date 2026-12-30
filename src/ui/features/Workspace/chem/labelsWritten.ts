/** A label drawn out as the atoms it stands for, and atoms written as a label: each one edit of the document (../document gives them on), with no store, no file and nothing of the shell reached. */
import { bondChem, chemistry, setAtLabel, takenByLine } from "../../../../lib/chem/molecule";
import { heldAsItLies, placedAbbreviation, placedStructure, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import type { Layout2D } from "../../../../lib/layout/engine";
import { isMetal } from "../../../../lib/layout/perceive";
import { openAtLabel } from "../../../../lib/chem/openAtLabel";
import { abbreviationStructure, isOwnLabel } from "../../../../lib/chem/abbreviations";
import { elementBeside } from "../../../../lib/chem/labelOnBonds";
import { sameStructure, type GroupStructure } from "../../../../lib/chem/ligands";
import { labelOnBonds, labelRead } from "../../../../lib/chem/labelRead";
import { carriedPastH } from "../../../../lib/chem/layout2d";
import { chargeWritten } from "../../../../lib/chem/chargeWritten";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { groupTurn, turnsHeld } from "../utils/expandPlace";
import { chainBefore, onInZigzag } from "../utils/zigzag";
import { labelsMarked } from "./arrangementsMarked";
import { coordinatesDrawnOut } from "./coordinatesDrawnOut";
import { heldBesideKept, openWhereInLine, saySame } from "./heldGroup";
import type { Atom, Bond, Model } from "../store/types";
import { unitsOnto } from "../../../../lib/chem/repeatCount";
import { relationsOn } from "../utils/relations";
import * as ownMath from "../../../../lib/ownMath";
import type { WorkspaceDocument } from "../document";

/** An atom that stands for itself alone: an element's (its H with it), or a label for a group of one atom (Me). */
function oneAtom(a: Atom): boolean {
  return isElementSymbol(a.el) || (a.abbrev ?? abbreviationStructure(a.el))?.atoms.length === 1;
}

/** What an atom drawn in the place of `a` keeps of its look: its label bold (*Label weight*), as a group is drawn out of a label or written as one. */
export const asBold = (a: Pick<Atom, "weight">): Pick<Atom, "weight"> => (a.weight ? { weight: a.weight } : {});

/**
 * An abbreviation drawn out as the atoms it stands for - as the file gave
 * them, turned to where its bond goes now, or the dictionary's, laid out
 * on from that bond - the labelled atom become the one it is attached by,
 * its bonds out leaving from the atoms they did. One undo step. Given a
 * `group`, that group is drawn out in its place, laid out as the
 * dictionary's are: what Enumerate joins each R group by
 * (workflow/enumerate), one function for both. Set down clear of the
 * labels as `style` draws them: the page's own, unless given (a structure
 * placed, drawn out in the style it is placed in - chem/cleanUp). A centre
 * whose arrangement the label does not say (SF4Cl's S) is marked "not
 * given" (chem/arrangementsMarked `labelsMarked`), and a double bond into
 * the label that could have an E and a Z is marked open, as the label
 * showed neither (lib/chem/openAtLabel) - but where the group lies as it
 * was drawn (`abbrev`), and the label not in line with that bond. Its
 * atoms and bonds take the label's colour and highlight, its atoms its
 * weight (`asBold`), and the atom it
 * is attached by its number shown; all of them stay a part of the
 * structure the label was a part of. `alone`: the layout of a label
 * bonded to nothing, made already (lib/chem/abbreviationPlace
 * `aloneInput`). `onward`: on the end atom of a chain, the group goes on
 * in the chain's zigzag, whichever way that is (utils/zigzag), as one
 * typed there and one drawn out by the label's menu do; one held as it was
 * drawn lies as it was drawn. A `group` that is what the label itself says
 * (`ofLabel`: `branchDrawnOut`) keeps what was set at the label, as the
 * label drawn out does.
 */
export function expandAbbreviation(doc: WorkspaceDocument, id: number, group?: GroupStructure & { ofLabel?: true }, style: DrawingStyle = styleOf(doc.style), alone?: Layout2D, onward = false): WorkspaceDocument {
  const atoms = doc.model.atoms;
  const a = atoms.find((x) => x.id === id);
  if (!a) return doc;
  const touching = doc.model.bonds.filter((b) => b.a === id || b.b === id);
  const all = standingBeside(doc.model)(id);
  const now = all[0] ?? null;
  const out = now && atoms.find((x) => x.id === now.id)!;
  // (laid out away from all the atom's bonds together - out of a ring, from a ring's atom, in the widest opening between its bonds - not on
  // along the first alone; bonded to nothing, as the molecule it makes alone: lib/chem/abbreviationPlace `placedStructure`)
  const inward = all.length === 1 ? now : all;
  // (bonded to one atom that is bonded to nothing else - one atom itself, not a label for more - laid out as the molecule's end: a
  // tert-butyl on tert-butanol's O, four ends, the upright cross Clean-up draws, not a group's trident)
  const end = all.length === 1 && out && !doc.model.bonds.some((b) => b !== touching[0] && (b.a === out.id || b.b === out.id)) && oneAtom(out);
  const laidOut = group ? placedStructure(group, inward, NOMINAL_BOND_LENGTH, !end, all.length ? undefined : alone) : a.abbrev ? null : placedAbbreviation(a, inward, NOMINAL_BOND_LENGTH, !end, all.length ? undefined : alone);
  // (one held as it was drawn, as it lies now: turned with its bond out)
  const s = !laidOut ? a.abbrev && heldAsItLies(a.abbrev, now) : onward && all.length === 1 && out ? onInZigzag(laidOut, { x: a.x - out.x, y: a.y - out.y }, chainBefore(doc.model, out, id)) : laidOut;
  if (!s || !s.atoms.length) return doc;
  const head = s.attach[0] ?? 0;
  let nextId = doc.nextId;
  const ids = s.atoms.map((_, k) => (k === head ? id : nextId++));
  const laid = s.atoms.map((p) => ({ x: a.x + p.x, y: a.y + p.y }));
  // (set down in free space - clear of the drawing's atoms, bonds and labels, out of the label's own ring - turned, or mirrored, only where
  // it is not as it was laid out: utils/expandPlace)
  const free = (() => {
    if (s.attach.length > 1 || s.haptic?.length) return laid;
    const group = laid.filter((_, k) => k !== head);
    if (!group.length) return laid;
    const mid = group.reduce((p, q) => ({ x: p.x + q.x / group.length, y: p.y + q.y / group.length }), { x: 0, y: 0 });
    const mirrorable = !s.bonds.some((b) => b.stereo && b.stereo !== "none") && !s.atoms.some((x) => x.stereoCentre);
    // (a centre at the atom it is attached by, shown with the bond out where it is: turned no farther than its wedges say the same)
    const atHead = s.atoms[head].stereoCentre || s.bonds.some((b) => b.narrow === head && (b.stereo === "up" || b.stereo === "down"));
    const own = s.bonds.flatMap((b) => (b.a1 === head || b.a2 === head ? [laid[b.a1 === head ? b.a2 : b.a1]] : [])).map((p) => ({ x: p.x - laid[head].x, y: p.y - laid[head].y }));
    const held = atHead && now && all.length === 1 ? turnsHeld(now, own) : undefined;
    const t = groupTurn(doc.model, id, laid[head], group, s.bonds.map((b) => [laid[b.a1], laid[b.a2]] as [{ x: number; y: number }, { x: number; y: number }]), { x: mid.x - laid[head].x, y: mid.y - laid[head].y }, style, mirrorable, held);
    if (!t.turn && !t.mirror) return laid;
    const h = laid[head];
    const ax = (() => {
      const l = ownMath.hypot(mid.x - h.x, mid.y - h.y) || 1;
      return { x: (mid.x - h.x) / l, y: (mid.y - h.y) / l };
    })();
    return laid.map((p) => {
      let x = p.x - h.x;
      let y = p.y - h.y;
      if (t.mirror) {
        const along = x * ax.x + y * ax.y;
        x = 2 * along * ax.x - x;
        y = 2 * along * ax.y - y;
      }
      return { x: h.x + x * ownMath.cos(t.turn) - y * ownMath.sin(t.turn), y: h.y + x * ownMath.sin(t.turn) + y * ownMath.cos(t.turn) };
    });
  })();
  // (one of its own in the label's place)
  const another = !!group && !group.ofLabel;
  const look = another ? {} : { ...(a.color ? { color: a.color } : {}), ...(a.highlight ? { highlight: a.highlight } : {}) };
  const atomOf = (k: number, placed: typeof laid): Atom => {
    const { x: _x, y: _y, z, stereoCentre, arrangementOpen: _open, ...chem } = s.atoms[k];
    return {
      id: ids[k],
      x: placed[k].x,
      y: placed[k].y,
      r: a.r,
      el: chem.el,
      // (a charge set at the label is its first atom's)
      ...(k === head && !another ? setAtLabel(a, !a.abbrev && all.length > 0) : {}),
      ...chemistry(chem),
      // (in the repeat units its label is in, whichever atom of the group it is: lib/chem/repeatCount)
      ...unitsOnto(chem.sgroups, a.sgroups),
      // (in perspective, as Clean-up draws a cage)
      ...(z != null ? { z } : {}),
      ...(stereoCentre != null ? { stereoCentre } : {}),
      ...look,
      ...(another ? {} : asBold(a)),
      ...(k === head && !another && a.numberShown ? { numberShown: a.numberShown } : {}),
      ...(!another && a.joined != null ? { joined: a.joined } : {}),
    };
  };
  const atomsAt = (placed: typeof laid) => [...atoms.map((x) => (x.id === id ? atomOf(head, placed) : takes.has(x.id) ? takenByLine(x, takes.get(x.id)!) : x)), ...s.atoms.flatMap((_, k) => (k !== head ? [atomOf(k, placed)] : []))];
  const order = new Map(touching.map((b, k) => [b.id, k]));
  // (the atoms beside it that take the pair it lends, each with the bond as it was drawn: their hydrogens as they were said on it)
  const takes = new Map<number, Bond>();
  const nextBonds = doc.model.bonds.map((b) => {
    const k = order.get(b.id);
    if (k == null) return b;
    const at = s.attach[k] ?? head;
    const to = ids[at];
    const moved = { ...(b.a === id ? { ...b, a: to } : { ...b, b: to }), ...(b.narrow === id ? { narrow: to } : {}) };
    const pi = s.haptic?.find((h) => h.star === at);
    if (pi) return { ...moved, endpoints: pi.atoms.map((e) => ids[e]), attach: "all" as const, coordination: true };
    const other = atoms.find((x) => x.id === (b.a === id ? b.b : b.a));
    if (!coordinatesDrawnOut(s, k, moved, other)) return moved;
    if (other) takes.set(other.id, b);
    return { ...moved, coordination: true };
  });
  // (a ligand of several C=C, cod, on the one bond it is drawn with: bound by each, as a file and its SMILES have it)
  if (touching.length === 1 && isMetal(elementBeside(all[0]) ?? ""))
    for (const at of s.attach.slice(1)) {
      const pi = s.haptic?.find((h) => h.star === at);
      if (pi) nextBonds.push({ id: nextId++, a: out!.id, b: ids[at], order: 1, stereo: "none", endpoints: pi.atoms.map((e) => ids[e]), attach: "all", coordination: true, ...look });
    }
  for (const b of s.bonds) {
    nextBonds.push({
      id: nextId++,
      a: ids[b.a1],
      b: ids[b.a2],
      order: b.order,
      stereo: b.stereo ?? "none",
      ...(b.narrow != null ? { narrow: ids[b.narrow] } : {}),
      ...(b.display ? { display: b.display } : {}),
      ...bondChem(b),
      ...(b.endpoints ? { endpoints: b.endpoints.map((e) => ids[e]) } : {}),
      ...look,
    });
  }
  // (one held as it was drawn left as it lies where, turned or mirrored, it would say another configuration
  //  - with the groups held by the labels beside it, left as they lie: chem/heldGroup)
  const at = (placed: typeof laid): Model => heldBesideKept(doc.model, { atoms: atomsAt(placed), bonds: nextBonds }, id);
  const asItLies = a.abbrev && !group && free !== laid ? at(laid) : null;
  const turned = at(free);
  const drawn = asItLies && !saySame(asItLies, turned, id) ? asItLies : turned;
  const opened = a.abbrev && !group ? openWhereInLine(drawn, new Set(ids)) : touching.length > 1 ? drawn : openAtLabel(drawn, touching.map((b) => b.id));
  const untold = new Set(ids.filter((_, k) => (!a.abbrev || group ? !s.arranged?.includes(k) : a.abbrev.atoms[k].arrangementOpen)));
  return { ...doc, nextId, model: labelsMarked(opened, untold), expanded: ids };
}

/**
 * A label whose atom has an H of its own - CHOH, CHPh, CHCO2Me -, bonded on both sides, drawn as a branch: that atom the corner, and what it
 * carries on a bond of its own, still a label (Ph, CO2Me), where *Expand abbreviation* (`expandAbbreviation`, which lays it out here too) goes
 * on and draws that out as well. One atom is that atom (OH, NH2, Cl), and a carbon typed with its H is written with them. What the letters
 * after the H do not say alone as they do in the label is drawn out with it. The document as it was where the label is no such one, holds
 * a group as it was drawn or is a name of the chemist's own, or where the bonds there are more or fewer than it takes: no bond, no charge
 * and no hydrogen is changed. `branch`: the atom at the branch's end of the new bond.
 */
export function branchDrawnOut(doc: WorkspaceDocument, id: number): { doc: WorkspaceDocument; branch: number | null } {
  const same = { doc, branch: null };
  const a = doc.model.atoms.find((x) => x.id === id);
  const letters = a && !a.abbrev && !isOwnLabel(a.el) ? carriedPastH(a.el) : null;
  if (!a || !letters) return same;
  const ways = standingBeside(doc.model)(id);
  const read = labelOnBonds(a, ways);
  if (!read || read.takes !== ways.reduce((sum, w) => sum + (w.order ?? 1), 0)) return same;
  const { group, carried } = withBranch(read.s, letters);
  const out = expandAbbreviation(doc, id, group, undefined, undefined, true);
  if (out === doc) return same;
  const bond = out.model.bonds.find((b) => b.id >= doc.nextId && (b.a === id || b.b === id));
  const branch = bond ? (bond.a === id ? bond.b : bond.a) : null;
  if (!carried || branch == null) return { doc: out, branch };
  const end = out.model.atoms.find((x) => x.id === branch)!;
  // (a carbon typed with its H is written out, as one typed on an atom is; a group named as an element is - Ac, Pr, Ts - holds the group)
  const held = isElementSymbol(carried) ? placedAbbreviation(carried, { x: a.x - end.x, y: a.y - end.y }, NOMINAL_BOND_LENGTH) : null;
  const written = CARBON_WITH_H.test(carried) ? { ...end, el: "C", shown: true as const } : held ? { ...end, el: carried, abbrev: held } : end;
  return { doc: written === end ? out : { ...out, model: { ...out.model, atoms: out.model.atoms.map((x) => (x === end ? written : x)) } }, branch };
}

const CARBON_WITH_H = /^(CH3|H3C)$/;

/** What a label says, `s`, with what its first atom carries as one atom labelled `letters`: `carried`, that label; null where it stays atoms (`branchDrawnOut`). */
function withBranch(s: GroupStructure, letters: string): { group: GroupStructure & { ofLabel: true }; carried: string | null } {
  const [head, ...more] = s.attach;
  const out = s.bonds.filter((b) => b.a1 === head || b.a2 === head);
  const all = { group: { ...s, ofLabel: true as const }, carried: null };
  const at = out.length === 1 && out[0].order === 1 ? (out[0].a1 === head ? out[0].a2 : out[0].a1) : null;
  if (at == null || more.length || s.haptic?.length || s.axes?.length || s.arrangements?.length || s.atoms[head].tetra) return all;
  if (s.atoms.length === 2 && s.atoms[at].el !== "C") return all;
  // (its letters: out of the parentheses that hold all of them, and without a charge that is its first atom's)
  const own = s.atoms[head].charge ? (chargeWritten(letters)?.body ?? letters) : letters;
  const carried = /^\([^()]*\)$/.test(own) ? own.slice(1, -1) : own;
  const from = s.atoms.map((_, i) => i).filter((i) => i !== head);
  const to = new Map(from.map((i, k) => [i, k]));
  const part: GroupStructure = { atoms: from.map((i) => s.atoms[i]), bonds: s.bonds.flatMap((b) => (out.includes(b) ? [] : [{ ...b, a1: to.get(b.a1)!, a2: to.get(b.a2)! }])), attach: [to.get(at)!] };
  if (!CARBON_WITH_H.test(carried)) {
    const alone = labelRead(carried, [{ x: 0, y: -1, order: 1, to: { el: s.atoms[head].el } }]);
    if (!alone || !sameStructure(alone, part)) return all;
  }
  // (a group named as an element is - Ac, Pr - laid out as any group: no bond to an actinium, which is a longer one)
  return { group: { atoms: [s.atoms[head], { el: isElementSymbol(carried) ? "Ph" : carried }], bonds: [{ a1: 0, a2: 1, order: 1 }], attach: [0], ofLabel: true }, carried };
}

/** A label drawn out by a Clean-up before it judges it (chem/cleanUp `drawnAfresh`): the label's atom, and the first id its atoms and bonds took. */
export type LabelDrawnOut = { at: number; from: number };

/** Atoms to show as one, labelled `label` where the atom `at` is (chem/cleanUp). */
export type WrittenAsLabel = { atoms: readonly number[]; at: number; label: string };

/**
 * Groups written by their labels, as Clean-up writes them: each group's
 * atoms - with one bond to the rest of the drawing, from `at`, or none, a
 * whole ion written as its formula - shown as the one atom `at`, labelled,
 * standing for the group as the label does (drawn out again as the
 * dictionary draws it). A group that is not so attached is left as it is.
 * A double bond into a label carries no mark of an open E or Z: a label
 * shows neither (lib/chem/openAtLabel). A label takes the colour, the
 * highlight and the number shown of the atom it stands at: Clean-up writes
 * a group of one look only. It stays a part of the structure the atom was
 * a part of (`Atom.joined`). Words that name the structure by an atom of
 * the group name it by the label's.
 */
export function writtenAsLabels(doc: WorkspaceDocument, groups: readonly WrittenAsLabel[]): WorkspaceDocument {
  let captions = doc.captions;
  // (gone through once for all the groups, however many: each group looks at its own atoms and the bonds on them, never at the whole page)
  const atoms = new Map(doc.model.atoms.map((a) => [a.id, a]));
  const bonds = new Map(doc.model.bonds.map((b) => [b.id, b]));
  const on = new Map<number, number[]>();
  for (const b of groups.length ? doc.model.bonds : [])
    for (const id of new Set([b.a, b.b, ...(b.endpoints ?? [])])) {
      const there = on.get(id);
      if (there) there.push(b.id);
      else on.set(id, [b.id]);
    }
  let written = false;
  for (const g of groups) {
    const ids = new Set(g.atoms);
    const its = [...new Set(g.atoms.flatMap((id) => on.get(id) ?? []))].flatMap((id) => bonds.get(id) ?? []);
    const crossing = its.filter((b) => ids.has(b.a) !== ids.has(b.b) || b.endpoints?.some((e) => ids.has(e) !== ids.has(b.a)));
    const here = atoms.get(g.at);
    if (crossing.length > 1 || (crossing.length === 1 && ![crossing[0].a, crossing[0].b].includes(g.at)) || !here) continue;
    written = true;
    // (a group named as an element is - Ts, Ac, Pr - holds the group: not the element)
    const outside = crossing.length ? (crossing[0].a === g.at ? crossing[0].b : crossing[0].a) : null;
    const there = outside == null ? undefined : atoms.get(outside);
    const toward = there ? { x: there.x - here.x, y: there.y - here.y } : null;
    const held = isElementSymbol(g.label) ? placedAbbreviation(g.label, toward, NOMINAL_BOND_LENGTH) : null;
    for (const id of ids) if (id !== g.at) atoms.delete(id);
    atoms.set(g.at, { id: here.id, x: here.x, y: here.y, r: here.r, el: g.label, ...(here.color ? { color: here.color } : {}), ...(here.highlight ? { highlight: here.highlight } : {}), ...asBold(here), ...(here.numberShown ? { numberShown: here.numberShown } : {}), ...(here.joined != null ? { joined: here.joined } : {}), ...(held ? { abbrev: { ...held, ...(toward ? { toward } : {}) } } : {}) });
    for (const b of its) {
      if (ids.has(b.a) && ids.has(b.b)) bonds.delete(b.id);
      else if (ids.size > 1 && b.order === 2 && b.stereo === "either" && ids.has(b.a) !== ids.has(b.b)) bonds.set(b.id, { ...b, stereo: "none" as const });
    }
    if (captions?.some((c) => c.of && "atom" in c.of && c.of.atom !== g.at && ids.has(c.of.atom)))
      captions = captions.map((c) => (c.of && "atom" in c.of && ids.has(c.of.atom) ? { ...c, of: { atom: g.at } } : c));
  }
  if (!written) return doc;
  const model = { atoms: doc.model.atoms.flatMap((a) => atoms.get(a.id) ?? []), bonds: doc.model.bonds.flatMap((b) => bonds.get(b.id) ?? []) };
  return relationsOn({ ...doc, model, ...(captions ? { captions } : {}) }, doc);
}
