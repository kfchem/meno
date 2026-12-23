/**
 * What on the page names atoms and bonds of a drawing, so that Clean-up writes no group by name that would take one away
 * (docs/LAYOUT-2D.md, *What a group is left drawn for*): the ends of its electron-pushing arrows and arrows between atoms, and every atom
 * of a drawing that an atom map standing on it was made of. A map that no longer stands - of a drawing changed since, or of an arrow that
 * has come to mean no reaction - holds nothing back.
 */
import type { StructureMap } from "./structureMaps";
import { pageMaps } from "./structureMaps";
import { mapAtoms, mapShows, mapStanding } from "./atomMap";
import type { Relation } from "../../../../lib/chem/relation";
import type { Arrow, Model } from "../store/types";
import { signedAtoms } from "../utils/drawnLink";

export type Tied = {
  /** The atoms, by id, an arrow has an end on, or on a gap beside. */
  atoms: ReadonlySet<number>;
  /** The bonds, by id, an arrow has an end on. */
  bonds: ReadonlySet<number>;
  /** The atoms, by id, of the drawings the maps that stand were made of, a label among them where one was. */
  mapped: ReadonlySet<number>;
};

/** What of the drawing of `page` its arrows and its atom maps name (`Tied`). */
export function tiedOn(page: { model: Model; relations: readonly Relation[]; arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[] }): Tied {
  const atoms = new Set<number>();
  const bonds = new Set<number>();
  for (const r of page.relations)
    for (const e of r.ends) {
      if ("bond" in e) bonds.add(e.bond);
      else if ("gap" in e) e.gap.forEach((id) => atoms.add(id));
      else if ("atom" in e) atoms.add(e.atom);
    }
  const mapped = new Set<number>();
  for (const m of pageMaps(page))
    if (mapShows(mapStanding({ atomMap: m.map, kind: m.kind, heads: m.heads }, page.model))) for (const id of signedAtoms(page.model, mapAtoms(m.map))) mapped.add(id);
  return { atoms, bonds, mapped };
}

/** Whether each atom and bond of `was` that `tied` names is still drawn in `now`, the structure as Clean-up made it. */
export function tiesKept(tied: Tied | undefined, was: Pick<Model, "atoms" | "bonds">, now: Pick<Model, "atoms" | "bonds">): boolean {
  if (!tied) return true;
  const atoms = new Set(now.atoms.map((a) => a.id));
  const bonds = new Set(now.bonds.map((b) => b.id));
  return was.atoms.every((a) => atoms.has(a.id) || !(tied.atoms.has(a.id) || tied.mapped.has(a.id))) && was.bonds.every((b) => bonds.has(b.id) || !tied.bonds.has(b.id));
}

/** A group left drawn out, or a label left written, where Clean-up was asked to write or draw out every one: why. */
export type Stayed = { atoms: readonly number[]; label?: true; why: "arrow" | "map" | "mark" };

/** What is said of the groups and labels a Clean-up asked for every one of them left as they were (`Stayed`), or null where it left none: how many, and why. */
export function staySaid(stayed: readonly Stayed[]): string | null {
  const groups = stayed.filter((s) => !s.label);
  const labels = stayed.filter((s) => s.label);
  const one = (of: readonly Stayed[], what: string, left: string) => {
    if (!of.length) return [];
    const them = of.length > 1 ? "them" : "it";
    const count = (why: Stayed["why"]) => of.filter((s) => s.why === why).length;
    const whys = [
      ...(count("arrow") ? [count("arrow") > 1 ? "arrows drawn to them" : `an arrow drawn to ${count("arrow") === of.length ? them : "one"}`] : []),
      ...(count("map") ? ["the atom map"] : []),
      ...(count("mark") ? [`a colour, a number or a mark on part of ${count("mark") === of.length ? them : "one"}`] : []),
    ];
    return [`${of.length} ${what}${of.length > 1 ? "s were" : " was"} left ${left}, because of ${whys.length > 1 ? `${whys.slice(0, -1).join(", ")} and ${whys[whys.length - 1]}` : whys[0]}.`];
  };
  const said = [...one(groups, "group", "drawn out"), ...one(labels, "label", "written")];
  return said.length ? said.join(" ") : null;
}
