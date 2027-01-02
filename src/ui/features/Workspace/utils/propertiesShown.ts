/**
 * Which structures show their properties - formula, weight, masses, analysis - on a chip under them (docs/WORKSPACE.md, *Properties
 * under a structure*): one atom of the structure says so (`Atom.propertiesShown`), as words that belong to a structure name one atom of
 * it. So the chip goes where the atom goes: with its part as the structure is split, once under two structures joined, with a copy of
 * the whole structure, into the file, and back with Undo.
 */
import type { Model } from "../store/types";
import { structuresApart } from "../chem/pieces";

type Atom = Model["atoms"][number];

/** `a` saying that its structure shows its properties, or not saying it. */
function saying(a: Atom, show: boolean): Atom {
  if (!!a.propertiesShown === show) return a;
  if (show) return { ...a, propertiesShown: true };
  const { propertiesShown: _shown, ...rest } = a;
  return rest;
}

/** `atoms` with the flag on those `on` names and off those `off` does; `atoms` itself where nothing changes. */
function flagged(atoms: Model["atoms"], on: ReadonlySet<number>, off: ReadonlySet<number>): Model["atoms"] {
  let changed = false;
  const out = atoms.map((a) => {
    const now = on.has(a.id) ? saying(a, true) : off.has(a.id) ? saying(a, false) : a;
    if (now !== a) changed = true;
    return now;
  });
  return changed ? out : atoms;
}

/** The properties of each structure holding one of `atoms` shown - said by its first atom - or hidden, whichever of its atoms said so. */
export function withPropertiesShown(model: Model, atoms: readonly number[], show: boolean): Model {
  const asked = new Set(atoms);
  const on = new Set<number>();
  const off = new Set<number>();
  for (const s of structuresApart(model)) {
    if (!s.atoms.some((a) => asked.has(a.id))) continue;
    if (!show) s.atoms.forEach((a) => off.add(a.id));
    else if (!s.atoms.some((a) => a.propertiesShown)) on.add(s.atoms[0].id);
  }
  const next = flagged(model.atoms, on, off);
  return next === model.atoms ? model : { ...model, atoms: next };
}

/**
 * The structures wholly among `atoms`, each by its first atom, and whether all of them show their properties: what *Show properties* or
 * *Hide properties* acts on. Null where part of a structure is among them, or none.
 */
export function propertiesOf(model: Model, atoms: ReadonlySet<number>): { atoms: number[]; shown: boolean } | null {
  if (!atoms.size) return null;
  const firsts: number[] = [];
  let shown = true;
  for (const s of structuresApart(model)) {
    const held = s.atoms.filter((a) => atoms.has(a.id)).length;
    if (!held) continue;
    if (held < s.atoms.length) return null;
    firsts.push(s.atoms[0].id);
    if (!s.atoms.some((a) => a.propertiesShown)) shown = false;
  }
  return firsts.length ? { atoms: firsts, shown } : null;
}

/** `part` of `page` copied: a structure copied in part leaves its chip behind, as it leaves the words that belong to it. */
export function propertiesCopied<T extends Model>(part: T, page: Model): T {
  if (!part.atoms.some((a) => a.propertiesShown)) return part;
  const ids = new Set(part.atoms.map((a) => a.id));
  const off = new Set(structuresApart(page).flatMap((s) => (s.atoms.every((a) => ids.has(a.id)) ? [] : s.atoms.map((a) => a.id))));
  const atoms = flagged(part.atoms, new Set(), off);
  return atoms === part.atoms ? part : { ...part, atoms };
}

/**
 * `next` with each chip whose atom the edit from `before` took away said by the nearest atom left of its structure, as words that belong
 * to it are tied (utils/tiedCaptions); gone with the whole structure. The structures are told apart only where such an atom went.
 */
export function propertiesSettled<T extends { model: Model }>(next: T, before: T | undefined): T {
  if (!before || next.model.atoms === before.model.atoms) return next;
  const said = before.model.atoms.filter((a) => a.propertiesShown);
  if (!said.length) return next;
  const now = new Map(next.model.atoms.map((a) => [a.id, a]));
  const lost = said.filter((a) => !now.has(a.id));
  if (!lost.length) return next;
  const was = structuresApart(before.model);
  const on = new Set<number>();
  for (const a of lost) {
    const kin = was.find((s) => s.atoms.some((x) => x.id === a.id))!.atoms.filter((x) => now.has(x.id));
    if (!kin.length || kin.some((x) => now.get(x.id)!.propertiesShown || on.has(x.id))) continue;
    const far = (x: Atom) => Math.hypot(x.x - a.x, x.y - a.y);
    on.add(kin.reduce((best, x) => (far(x) < far(best) ? x : best)).id);
  }
  const atoms = flagged(next.model.atoms, on, new Set());
  return atoms === next.model.atoms ? next : { ...next, model: { ...next.model, atoms } };
}
