/**
 * A PDB entry's residue given the hydrogens the wwPDB's Chemical Component
 * Dictionary defines for it (./ccd): each of the component's hydrogens put
 * on the entry's atom of the same name, where the component's shape puts
 * it beside that atom and its neighbours - the component's atoms there
 * fitted onto the entry's (`fitted`), so that a hydrogen stands as the
 * component has it however the residue is turned and bent. The entry's
 * atoms are matched to the component's by name; a hydrogen that leaves as
 * the residue bonds to another (an amino acid's H2, a sugar's HO1) is put
 * only where its atom is bonded to no other residue.
 *
 * Pure: over the entry's atoms and the component.
 */
import type { Component } from "./ccd";
import { carried, fitted, type Point } from "./rigidFit";

/** Whether points - each known - are three or more not in a line: enough to fix a turn. */
function spans(ps: readonly (Point | undefined)[]): boolean {
  if (ps.length < 3 || ps.some((p) => !p)) return false;
  const [a, b] = ps as Point[];
  const u = [b.x - a.x, b.y - a.y, b.z - a.z];
  return (ps as Point[]).slice(2).some((c) => {
    const v = [c.x - a.x, c.y - a.y, c.z - a.z];
    return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-3 * Math.hypot(...u) * Math.hypot(...v);
  });
}

/** An atom of the entry's residue: its name, element and place. */
export type ResidueAtom = Point & { name: string; el: string };

/** A hydrogen the dictionary gives a residue: the entry's atom it is on (by its place among `atoms`), its name, and where it stands. */
export type GivenHydrogen = Point & { on: number; name: string };

/**
 * The hydrogens a component gives an entry's residue (`atoms`, matched to
 * its own by name), each where the component's shape puts it: the
 * component's atom it is on and its neighbours - and theirs, where those
 * are not yet three not in a line - fitted onto the entry's. `linked` says
 * which of the residue's atoms are bonded to another residue, and where
 * the atoms they are bonded to are: each such bond takes the place of a
 * hydrogen of its atom - a leaving one first, then the one nearest the
 * atom it is bonded to - unless it takes that of an atom that left (a
 * peptide's carbon, its OXT gone). Or why none can be: an atom of the
 * component, not one that leaves, missing from the entry - the residue is
 * not whole, and is not made so - or the component giving no shape.
 */
export function hydrogensFromComponent(atoms: readonly ResidueAtom[], linked: ReadonlyMap<number, readonly Point[]>, component: Component): GivenHydrogen[] | { why: string } {
  const byName = new Map(atoms.map((a, i) => [a.name, i]));
  const heavy = component.atoms.filter((a) => a.element !== "H");
  const missing = heavy.filter((a) => !a.leaving && !byName.has(a.name)).map((a) => a.name);
  if (missing.length) return { why: `${missing.join(", ")} of ${component.id} ${missing.length === 1 ? "is" : "are"} not in the entry, so its hydrogens cannot all be given.` };
  const near = new Map<string, string[]>();
  for (const b of component.bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  const of = new Map(component.atoms.map((a) => [a.name, a]));
  const given: (GivenHydrogen & { leaving: boolean })[] = [];
  for (const h of component.atoms) {
    if (h.element !== "H") continue;
    const parent = (near.get(h.name) ?? []).find((n) => of.get(n)?.element !== "H");
    if (!parent) continue;
    const on = byName.get(parent);
    // (on an atom that left: not there)
    if (on == null) continue;
    // (the atom it is on, and its heavy neighbours there, then theirs - shell by shell, the nearest that make three not in a line)
    const points = [parent];
    for (let ring = [parent]; !spans(points.map((p) => of.get(p)!.at)) && ring.length; ) {
      const next = ring.flatMap((p) => (near.get(p) ?? []).filter((n) => of.get(n)?.element !== "H" && byName.has(n) && !points.includes(n)));
      for (const n of next) if (!points.includes(n)) points.push(n);
      ring = next;
    }
    if (!h.at || points.some((p) => !of.get(p)!.at)) return { why: `The CCD gives no shape for ${component.id}, so its hydrogens cannot be placed.` };
    const fit = fitted(
      points.map((p) => of.get(p)!.at!),
      points.map((p) => atoms[byName.get(p)!]),
    );
    given.push({ on, name: h.name, leaving: !!h.leaving, ...carried(fit, h.at) });
  }
  // (each bond to another residue in place of a hydrogen of its atom - but those in place of an atom that left)
  const gone = new Set<GivenHydrogen>();
  for (const [on, to] of linked) {
    const left = (near.get(atoms[on].name) ?? []).filter((n) => of.get(n)?.element !== "H" && of.get(n)?.leaving && !byName.has(n)).length;
    const its = given.filter((h) => h.on === on);
    const far = (h: Point) => Math.min(...to.map((p) => Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z)));
    its.sort((p, q) => Number(q.leaving) - Number(p.leaving) || far(p) - far(q));
    its.slice(0, Math.max(0, to.length - left)).forEach((h) => gone.add(h));
  }
  return given.filter((h) => !gone.has(h)).map(({ leaving: _, ...h }) => h);
}
