/**
 * Atom numbers on a drawing, and the groups the kinds are switched in (docs/WORKSPACE.md, *Atom numbers*). Each kind is worked out
 * here, in one function each, for a drawn atom:
 * - *Atom order* (`ownOrder`): its place in its molecule - the place it takes when its structure is made in 3D (chem/make3d builds
 *   its block from the structure's atoms in their order: `structuresIn`), or, while its structure is still the drawing of a molecule in
 *   3D (utils/drawnLink), that molecule's own number for it - a file's order, gaps and all where its hydrogens stand between its heavy
 *   atoms. So a drawing and its molecules in 3D agree by construction.
 * - *Atom map*: its map number (`Atom.map`), written by the maps that stand (document `mapsWritten`).
 * - *Locants* (`drawnLocants`): the number its class gives it where its molecule is a natural product's, else its locant in the parent of
 *   its molecule's name (lib/chem/perception/classLocants, as configuration/names reads it); none for an atom of no parent.
 * A group (`numberGroups`) is a structure, the molecules in 3D still its drawing's, and every structure a standing map joins to it,
 * with theirs: what it shows is one kind (`numbersSettled`). The kinds never stand in for each other: where the kind shown gives an
 * atom no number, it shows none.
 */
import { descriptorsAsked } from "../../../../lib/chem/cip/asked";
import { handsDrawn, moleculeLocants } from "../../../../lib/chem/perception/classLocants";
import { heavyOrbits, mapStanding, NUMBERING_ATOMS_BUDGET } from "../chem/atomMap";
import { atomOrder } from "../chem/atomOrder";
import { structuresIn } from "../chem/structuresIn";
import { identityInputOf } from "../chem/identityOf";
import type { Arrow, Atom, Model, Molecule3D } from "../store/types";
import type { StructureMap } from "../chem/structureMaps";
import { linkOf } from "./drawnLink";
import type { AtomNumberKind, NumberText } from "./atomNumbers";

/** What the numbers of a page are worked out from: its drawing, its molecules in 3D and its maps. */
export type NumbersHeld = { model: Model; molecules3d?: readonly Molecule3D[]; arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[] };

/** The members of a group: its drawn atoms, by id, in the drawing's order, and its molecules in 3D, by id. */
export type NumberGroup = { atoms: number[]; molecules: number[] };

/**
 * Each drawn atom's own number (*Atom order*), by id: the number a molecule in 3D still tied to its drawing has for it, the first such
 * molecule's (utils/drawnLink `linkOf`, "live"); else its place in its structure as *3D structure* makes it, counted from 1
 * (chem/atomOrder). Of the structures that hold `atoms`; all, given none.
 */
export function ownOrder(model: Model, molecules: readonly Molecule3D[] = [], atoms?: Iterable<number>): Map<number, number> {
  const tied = new Map<number, number>();
  for (const m of molecules) {
    if (!m.drawnFrom || linkOf(m, model) !== "live") continue;
    m.drawnFrom.forEach((id, i) => {
      if (id != null && !tied.has(id)) tied.set(id, i + 1);
    });
  }
  const out = new Map<number, number>();
  for (const part of structuresIn(model, atoms ?? model.atoms.map((a) => a.id))) {
    // (still a molecule's drawing: its numbers, those of its atoms the molecule has)
    if (part.atoms.some((a) => tied.has(a.id))) {
      for (const a of part.atoms) if (tied.has(a.id)) out.set(a.id, tied.get(a.id)!);
      continue;
    }
    atomOrder(part).forEach((n, i) => {
      if (n != null) out.set(part.atoms[i].id, n);
    });
  }
  return out;
}

/** The connected pieces of a structure, each by its bonds: a molecule each, as a name is a molecule's. */
function piecesOf(part: Model): Model[] {
  const root = new Map(part.atoms.map((a) => [a.id, a.id]));
  const find = (x: number): number => (root.get(x) === x ? x : (root.set(x, find(root.get(x)!)), root.get(x)!));
  for (const b of part.bonds) if (root.has(b.a) && root.has(b.b)) root.set(find(b.a), find(b.b));
  const by = new Map<number, Model>();
  for (const a of part.atoms) {
    const r = find(a.id);
    if (!by.has(r)) by.set(r, { atoms: [], bonds: [] });
    by.get(r)!.atoms.push(a);
  }
  for (const b of part.bonds) by.get(find(b.a))?.bonds.push(b);
  return [...by.values()];
}

/** Locants worked out, by what they are of: a molecule's atoms and bonds as `keyOf` writes them. */
const LOCANTS_KEPT = 200;
const locantsKept = new Map<string, Map<number, NumberText>>();

/** What a molecule's locants depend on: its atoms - element, charge, isotope - and its bonds, by id; and, where it says any configuration, its marks, what it keeps of it and where its atoms lie (which of two like methyls is which). */
function keyOf(piece: Model): string {
  const atoms = piece.atoms.map((a) => `${a.id}${a.el}${a.charge ?? ""}${a.isotope ? `i${a.isotope}` : ""}${a.abbrev ? "g" : ""}`).join(",");
  const bonds = piece.bonds.map((b) => `${b.a}-${b.b}-${b.order}${b.endpoints?.length ? `e${b.endpoints.join("/")}` : ""}`).join(",");
  if (!piece.atoms.some((a) => a.config != null) && !piece.bonds.some((b) => b.config != null || (b.stereo && b.stereo !== "none"))) return `${atoms};${bonds}`;
  const [o] = piece.atoms;
  const places = piece.atoms.map((a) => `${(a.x - o.x).toFixed(2)},${(a.y - o.y).toFixed(2)}${a.config != null ? JSON.stringify(a.config) : ""}`).join(" ");
  const marks = piece.bonds.map((b) => `${b.stereo ?? ""}${b.narrow ?? ""}${b.config != null ? JSON.stringify(b.config) : ""}`).join(",");
  return `${atoms};${bonds};${places};${marks}`;
}

/** A molecule's parent's atoms by their locants, by id (lib/chem/perception/locants, level 2); none past the numbering's budget, or where the rules read none. */
function locantsOfPiece(piece: Model): Map<number, NumberText> {
  const key = keyOf(piece);
  const kept = locantsKept.get(key);
  if (kept) return kept;
  const out = new Map<number, NumberText>();
  const heavy = piece.atoms.filter((a) => a.el !== "H").length;
  if (heavy >= 2 && heavy <= NUMBERING_ATOMS_BUDGET) {
    try {
      const { input } = identityInputOf(piece);
      const atoms = input.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), hs: a.hs }));
      const bonds = input.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order }));
      const r = moleculeLocants({ atoms, bonds, orbits: heavyOrbits({ atoms, bonds }), descriptorsAsked: descriptorsAsked(input) }, handsDrawn(input));
      r.locant.forEach((l, i) => {
        const a = piece.atoms[i];
        if (a && l) out.set(a.id, l.sup ? { base: l.base, sup: l.sup } : { base: l.base });
      });
    } catch {
      // (a molecule the rules do not read: no locants, never another kind's numbers)
    }
  }
  if (locantsKept.size >= LOCANTS_KEPT) locantsKept.delete(locantsKept.keys().next().value!);
  locantsKept.set(key, out);
  return out;
}

/** Each drawn atom's locant (*Locants*), by id, of the structures that hold `atoms` - all, given none: its parent's atoms only. */
export function drawnLocants(model: Model, atoms?: Iterable<number>): Map<number, NumberText> {
  const out = new Map<number, NumberText>();
  for (const part of structuresIn(model, atoms ?? model.atoms.map((a) => a.id))) {
    for (const piece of piecesOf(part)) for (const [id, l] of locantsOfPiece(piece)) out.set(id, l);
  }
  return out;
}

/** Whether a map stands, so that it joins its structures into one group: ready, or made with atoms that do not all map - shown or hidden. */
function standing(map: { atomMap: StructureMap["map"] } & Partial<Pick<Arrow, "kind" | "heads">>, model: Model): boolean {
  const s = mapStanding(map, model);
  return s === "ready" || s === "incomplete";
}

/**
 * The page's groups (docs/WORKSPACE.md, *Atom numbers*): each structure, with the molecules in 3D still its drawing's, and with every
 * structure a standing map - an arrow's, or one between structures - joins to it, and theirs. A molecule in 3D tied to no drawing is a
 * group of its own; so is a structure with nothing made from it or mapped with it.
 */
export function numberGroups(doc: NumbersHeld): NumberGroup[] {
  const { model } = doc;
  const molecules = doc.molecules3d ?? [];
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let y = x;
    while (parent.get(y) !== r) {
      const next = parent.get(y)!;
      parent.set(y, r);
      y = next;
    }
    return r;
  };
  const union = (x: string, y: string) => {
    if (parent.has(x) && parent.has(y)) parent.set(find(x), find(y));
  };
  for (const a of model.atoms) parent.set(`a${a.id}`, `a${a.id}`);
  for (const m of molecules) parent.set(`m${m.id}`, `m${m.id}`);
  for (const part of structuresIn(model, model.atoms.map((a) => a.id))) for (const a of part.atoms.slice(1)) union(`a${a.id}`, `a${part.atoms[0].id}`);
  for (const m of molecules) {
    if (!m.drawnFrom || linkOf(m, model) !== "live") continue;
    for (const id of m.drawnFrom) if (id != null) union(`m${m.id}`, `a${id}`);
  }
  const maps = [
    ...doc.arrows.flatMap((a) => (a.atomMap ? [{ ...a, atomMap: a.atomMap }] : [])),
    ...(doc.structureMaps ?? []).map((m) => ({ atomMap: m.map })),
  ];
  for (const m of maps) {
    if (!standing(m, model)) continue;
    const ids = [...m.atomMap.reactant.drawnFrom, ...m.atomMap.product.drawnFrom].filter((id): id is number => id != null);
    for (const id of ids.slice(1)) union(`a${id}`, `a${ids[0]}`);
  }
  const groups = new Map<string, NumberGroup>();
  const of = (key: string) => {
    const r = find(key);
    if (!groups.has(r)) groups.set(r, { atoms: [], molecules: [] });
    return groups.get(r)!;
  };
  for (const a of model.atoms) of(`a${a.id}`).atoms.push(a.id);
  for (const m of molecules) of(`m${m.id}`).molecules.push(m.id);
  return [...groups.values()];
}

/** The groups that hold any of these drawn atoms or molecules in 3D, by id. */
export function groupsHolding(doc: NumbersHeld, atoms: Iterable<number>, molecules: Iterable<number> = []): NumberGroup[] {
  const a = new Set(atoms);
  const m = new Set(molecules);
  return numberGroups(doc).filter((g) => g.atoms.some((id) => a.has(id)) || g.molecules.some((id) => m.has(id)));
}

/** The kinds a group shows now, each once, in the order its members show them: its drawn atoms first. */
export function kindsShown(doc: NumbersHeld, group: NumberGroup): AtomNumberKind[] {
  const atoms = new Map(doc.model.atoms.map((a) => [a.id, a]));
  const molecules = new Map((doc.molecules3d ?? []).map((m) => [m.id, m]));
  const out = new Set<AtomNumberKind>();
  for (const id of group.atoms) {
    const k = atoms.get(id)?.numberShown;
    if (k) out.add(k);
  }
  for (const id of group.molecules) {
    const k = molecules.get(id)?.atomNumbers?.kind;
    if (k) out.add(k);
  }
  return [...out];
}

/** Whether a group has map numbers: on a drawn atom of it, or on an atom of a molecule of it in 3D. */
export function groupHasMap(doc: NumbersHeld, group: NumberGroup): boolean {
  const atoms = new Set(group.atoms);
  const molecules = new Set(group.molecules);
  return (
    doc.model.atoms.some((a) => atoms.has(a.id) && (a.map ?? 0) > 0) ||
    (doc.molecules3d ?? []).some((m) => molecules.has(m.id) && (m.atoms.some((a) => (a.map ?? 0) > 0) || !!m.mapFrames?.some((f) => f?.some((k) => k > 0))))
  );
}

/** The kinds a group can show (`ATOM_NUMBER_KINDS`' order): its atoms' order always; map numbers, where it has any; locants, where a structure of it has any. */
export function kindsOffered(doc: NumbersHeld, group: NumberGroup): AtomNumberKind[] {
  return [
    "order" as const,
    ...(groupHasMap(doc, group) ? ["map" as const] : []),
    ...(group.atoms.length && drawnLocants(doc.model, group.atoms).size ? ["locant" as const] : []),
  ];
}

/**
 * The kind *Show atom numbers* shows on a member of `group`: the kind the group shows, where it shows any - one kind to a group; else
 * its atoms' order, as on a molecule in 3D. (A map, made, shows its own numbers at once, by itself: `numbersSettled`.)
 */
export function kindToShow(doc: NumbersHeld, group: NumberGroup | undefined): AtomNumberKind {
  if (!group) return "order";
  return kindsShown(doc, group)[0] ?? "order";
}

/** Whether nothing the numbers are worked out from changed between `before` and `next`: atoms moved, say. */
function sameForNumbers(next: NumbersHeld, before: NumbersHeld): boolean {
  if (next.model.bonds !== before.model.bonds || next.arrows !== before.arrows || next.structureMaps !== before.structureMaps) return false;
  if (!sameMoleculesForNumbers(next.molecules3d ?? [], before.molecules3d ?? [])) return false;
  const p = next.model.atoms;
  const q = before.model.atoms;
  if (p.length !== q.length) return false;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = q[i];
    if (a === b) continue;
    if (a.id !== b.id || a.el !== b.el || a.charge !== b.charge || a.isotope !== b.isotope || a.abbrev !== b.abbrev || a.map !== b.map || a.numberShown !== b.numberShown || a.numberText !== b.numberText) return false;
  }
  return true;
}

/** Whether the molecules in 3D are the same for their numbers: moved or turned, say - their atoms, ties and numbers as they were. */
function sameMoleculesForNumbers(p: readonly Molecule3D[], q: readonly Molecule3D[]): boolean {
  if (p === q) return true;
  if (p.length !== q.length) return false;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = q[i];
    if (a === b) continue;
    if (a.id !== b.id || a.atoms !== b.atoms || a.drawnFrom !== b.drawnFrom || a.drawnAs !== b.drawnAs || a.atomNumbers !== b.atomNumbers || a.locants !== b.locants || a.mapFrames !== b.mapFrames) return false;
  }
  return true;
}

const sameText = (p: NumberText | undefined, q: NumberText | undefined) => p?.base === q?.base && p?.sup === q?.sup;

/**
 * What the drawing and the molecules in 3D show for their numbers, kept true after each edit - and as a workspace opens, `before` none
 * (docs/WORKSPACE.md, *Atom numbers*):
 * - A structure a map has just come to number - made, shown again, or fitting again - shows its map numbers at once, on all its atoms
 *   (as a molecule in 3D does: document `numbersOnceMapped`), and its group with it.
 * - A structure whose map numbers the edit took away - its map hidden, or no longer fitting the drawing - shows none of that kind.
 * - A group shows one kind: where its members show two, those this edit set win; else those that showed theirs before; a member made
 *   now - a molecule in 3D made from a structure of it - takes the group's. Nothing falls back to another kind by itself.
 * - Each drawn atom showing a number has it written (`numberText`), of its kind; one whose kind gives it none shows none. A molecule
 *   in 3D still its drawing's has its drawing's locants (`Molecule3D.locants`), whatever kind it shows: its balls show them where it
 *   shows *Locants*, and the card of an atom pointed at says them beside its other numbers (utils/atomNumbers `atomCardHead`); one
 *   tied to no drawing has none.
 */
export function numbersSettled<D extends NumbersHeld>(next: D, before: NumbersHeld | null): D {
  if (before && next.model === before.model && next.molecules3d === before.molecules3d && next.arrows === before.arrows && next.structureMaps === before.structureMaps) return next;
  // (moved, say: nothing to write anew - a new map changes an atom's map number, and so is never this)
  if (before && sameForNumbers(next, before)) return next;
  const molecules = next.molecules3d ?? [];
  const beforeAtoms = before ? new Map(before.model.atoms.map((a) => [a.id, a])) : null;
  // (a map newly on some drawn atom: none of them had one before)
  const freshMap = !!beforeAtoms && next.model.atoms.some((a) => (a.map ?? 0) > 0 && !(beforeAtoms.get(a.id)?.map ?? 0));
  const shows = next.model.atoms.some((a) => a.numberShown || a.numberText) || molecules.some((m) => m.atomNumbers);
  if (!freshMap && !shows && !molecules.length) return next;
  const shown = new Map<number, AtomNumberKind | undefined>(next.model.atoms.map((a) => [a.id, a.numberShown]));
  const parts = structuresIn(next.model, next.model.atoms.map((a) => a.id));
  if (beforeAtoms) {
    for (const part of parts) {
      const existed = part.atoms.some((a) => beforeAtoms.has(a.id));
      const had = part.atoms.some((a) => (beforeAtoms.get(a.id)?.map ?? 0) > 0);
      const has = part.atoms.some((a) => (a.map ?? 0) > 0);
      // (a map has just come to number it: its numbers at once, on every atom)
      if (existed && !had && has) for (const a of part.atoms) shown.set(a.id, "map");
      // (its map numbers taken away in this edit: none of that kind)
      else if (had && !has) for (const a of part.atoms) if (shown.get(a.id) === "map") shown.set(a.id, undefined);
    }
  }
  // (one kind in each group: those this edit set win, then those shown before, then those made now)
  const kindOf = new Map<number, AtomNumberKind | undefined>(molecules.map((m) => [m.id, m.atomNumbers?.kind]));
  const beforeMolecules = before ? new Map((before.molecules3d ?? []).map((m) => [m.id, m])) : null;
  for (const g of shows || freshMap ? numberGroups(next) : []) {
    const kinds = new Set<AtomNumberKind>();
    for (const id of g.atoms) if (shown.get(id)) kinds.add(shown.get(id)!);
    for (const id of g.molecules) if (kindOf.get(id)) kinds.add(kindOf.get(id)!);
    if (kinds.size < 2) continue;
    const ranked: { kind: AtomNumberKind; rank: number }[] = [];
    for (const id of g.atoms) {
      const k = shown.get(id);
      if (!k) continue;
      const was = beforeAtoms?.get(id);
      ranked.push({ kind: k, rank: !beforeAtoms ? 1 : !was ? 2 : was.numberShown === k ? 1 : 0 });
    }
    for (const id of g.molecules) {
      const k = kindOf.get(id);
      if (!k) continue;
      const was = beforeMolecules?.get(id);
      ranked.push({ kind: k, rank: !beforeMolecules ? 1 : !was ? 2 : was.atomNumbers?.kind === k ? 1 : 0 });
    }
    const winner = [...ranked].sort((p, q) => p.rank - q.rank)[0].kind;
    for (const id of g.atoms) if (shown.get(id)) shown.set(id, winner);
    for (const id of g.molecules) if (kindOf.get(id)) kindOf.set(id, winner);
  }
  // (each number as written, of its kind - worked out only where some atom shows that kind)
  const wanted = new Set([...shown.values(), ...kindOf.values()]);
  const own = wanted.has("order") ? ownOrder(next.model, molecules, [...shown].flatMap(([id, k]) => (k === "order" ? [id] : []))) : null;
  const locantIds = [...shown].flatMap(([id, k]) => (k === "locant" ? [id] : []));
  // (the molecules still their drawing's have its locants, whatever kind they show)
  const lociMolecules = molecules.filter((m) => m.drawnFrom && linkOf(m, next.model) === "live");
  const lociSet = new Set(lociMolecules);
  for (const m of lociMolecules) for (const id of m.drawnFrom!) if (id != null) locantIds.push(id);
  const loci = locantIds.length ? drawnLocants(next.model, locantIds) : null;
  const textOf = (a: Atom, k: AtomNumberKind | undefined): NumberText | undefined => {
    if (k === "order") {
      const n = own?.get(a.id);
      return n ? { base: String(n) } : undefined;
    }
    if (k === "map") return a.map && a.map > 0 ? { base: String(a.map) } : undefined;
    if (k === "locant") return loci?.get(a.id);
    return undefined;
  };
  let atomsChanged = false;
  const atoms = next.model.atoms.map((a) => {
    const k = shown.get(a.id);
    const text = textOf(a, k);
    if (k === a.numberShown && sameText(text, a.numberText)) return a;
    atomsChanged = true;
    const { numberShown: _k, numberText: _t, ...rest } = a;
    return { ...rest, ...(k ? { numberShown: k } : {}), ...(text ? { numberText: text } : {}) } as Atom;
  });
  let moleculesChanged = false;
  const molecules3d = molecules.map((m) => {
    const k = kindOf.get(m.id);
    const loc =
      loci && lociSet.has(m)
        ? m.drawnFrom!.flatMap((id, i): [number, NumberText][] => (id != null && loci.has(id) ? [[i, loci.get(id)!]] : []))
        : [];
    const numbersSame = k === m.atomNumbers?.kind;
    const lociSame = JSON.stringify(loc) === JSON.stringify(m.locants ?? []);
    if (numbersSame && lociSame) return m;
    moleculesChanged = true;
    const { atomNumbers, locants: _l, ...rest } = m;
    return { ...rest, ...(atomNumbers && k ? { atomNumbers: { ...atomNumbers, kind: k } } : {}), ...(loc.length ? { locants: loc } : {}) } as Molecule3D;
  });
  if (!atomsChanged && !moleculesChanged) return next;
  return {
    ...next,
    ...(atomsChanged ? { model: { ...next.model, atoms } } : {}),
    ...(moleculesChanged ? { molecules3d: molecules3d } : {}),
  };
}
