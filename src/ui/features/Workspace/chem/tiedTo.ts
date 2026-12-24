/**
 * What on the page names atoms and bonds of a drawing, so that Clean-up writes no group by name that would take one away
 * (docs/LAYOUT-2D.md, *What a group is left drawn for*): the ends of its electron-pushing arrows and arrows between atoms, what its
 * orbitals are on, its rings filled with a colour or given a circle, its marks of what was hard to read, and every atom of a drawing that
 * an atom map standing on it was made of. What no longer stands holds nothing back: a map of a drawing changed since, or of an arrow that
 * has come to mean no reaction; a mark of a part changed since.
 */
import type { StructureMap } from "./structureMaps";
import { pageMaps } from "./structureMaps";
import { mapAtoms, mapShows, mapStanding } from "./atomMap";
import type { Relation } from "../../../../lib/chem/relation";
import type { Arrow, Model, RingFills } from "../store/types";
import { signedAtoms } from "../utils/drawnLink";
import { ON_ANOTHER } from "../utils/layoutMarks";
import { readMarks } from "../utils/readMarks";
import { circlesOn, ringThere } from "../utils/rings";

export type Tied = {
  /** The atoms, by id, an arrow has an end on, or on a gap beside, those an orbital is on, and those with a mark that stands: which, the first of them where several are. */
  atoms: ReadonlyMap<number, "arrow" | "orbital" | "mark">;
  /** The bonds, by id, an arrow has an end on or an orbital is on, those of a ring filled with a colour or given a circle, and those with a mark that stands: which, the first of them where several are. */
  bonds: ReadonlyMap<number, "arrow" | "orbital" | "mark">;
  /** The atoms, by id, of the drawings the maps that stand were made of, a label among them where one was. */
  mapped: ReadonlySet<number>;
};

/** What of the drawing of `page` its arrows, its orbitals, its filled and circled rings, its marks and its atom maps name (`Tied`). */
export function tiedOn(page: {
  model: Model;
  relations: readonly Relation[];
  arrows: readonly Arrow[];
  structureMaps?: readonly StructureMap[];
  ringFills?: RingFills;
  aromaticRings?: Readonly<Record<string, boolean>>;
}): Tied {
  const atoms = new Map<number, "arrow" | "orbital" | "mark">();
  const bonds = new Map<number, "arrow" | "orbital" | "mark">();
  // (a label has no ring to fill or to draw a circle in: every bond of such a ring stays drawn. Where the whole page's rings have circles,
  //  a ring drawn out of a label again has its own)
  const rings = [...Object.keys(page.ringFills ?? {}), ...Object.keys(circlesOn(page.aromaticRings))].flatMap((key) => (ringThere(page.model, key) ? [new Set(key.split("-").map(Number))] : []));
  if (rings.length) for (const b of page.model.bonds) if (rings.some((ring) => ring.has(b.a) && ring.has(b.b))) bonds.set(b.id, "mark");
  // (a mark while it stands: a part changed since has none - but not the layout's own on an atom lying on another, which a new layout
  //  answers, nor an H's)
  if ([...page.model.atoms, ...page.model.bonds].some((x) => x.unsure)) {
    const marks = readMarks(page.model);
    for (const a of page.model.atoms) if (marks.atoms.has(a.id) && a.el !== "H" && !a.unsure!.as.startsWith(ON_ANOTHER)) atoms.set(a.id, "mark");
    for (const id of marks.bonds.keys()) bonds.set(id, "mark");
  }
  for (const why of ["orbital", "arrow"] as const)
    for (const r of page.relations) {
      if ((r.kind === "orbital") !== (why === "orbital")) continue;
      for (const e of r.ends) {
        if ("bond" in e) bonds.set(e.bond, why);
        else if ("gap" in e) e.gap.forEach((id) => atoms.set(id, why));
        else if ("atom" in e) atoms.set(e.atom, why);
      }
    }
  const mapped = new Set<number>();
  for (const m of pageMaps(page))
    if (mapShows(mapStanding({ atomMap: m.map, kind: m.kind, heads: m.heads }, page.model))) for (const id of signedAtoms(page.model, mapAtoms(m.map))) mapped.add(id);
  return { atoms, bonds, mapped };
}

/**
 * Whether each atom and bond of `was` that `tied` names is still drawn in `now`, the structure as Clean-up made it: a bond from a metal to
 * one atom of a ring that Clean-up drew as one bond to the ring (`toRing`, by id) is, what was on it going over to that one (document
 * `relayout`).
 */
export function tiesKept(tied: Tied | undefined, was: Pick<Model, "atoms" | "bonds">, now: Pick<Model, "atoms" | "bonds">, toRing: ReadonlySet<number> = new Set()): boolean {
  if (!tied) return true;
  const atoms = new Set(now.atoms.map((a) => a.id));
  const bonds = new Set(now.bonds.map((b) => b.id));
  return was.atoms.every((a) => atoms.has(a.id) || !(tied.atoms.has(a.id) || tied.mapped.has(a.id))) && was.bonds.every((b) => bonds.has(b.id) || toRing.has(b.id) || !tied.bonds.has(b.id));
}

/** What a group is left drawn out for, in the order one is named by where several hold it. */
export const WHYS = ["arrow", "orbital", "map", "mark"] as const;

/** A group left drawn out, or a label left written, where Clean-up was asked to write or draw out every one: why. */
export type Stayed = { atoms: readonly number[]; label?: true; why: (typeof WHYS)[number] };

/** What is said of the groups and labels a Clean-up asked for every one of them left as they were (`Stayed`), or null where it left none: how many, and why. */
export function staySaid(stayed: readonly Stayed[]): string | null {
  const groups = stayed.filter((s) => !s.label);
  const labels = stayed.filter((s) => s.label);
  const one = (of: readonly Stayed[], what: "group" | "label", left: string) => {
    if (!of.length) return [];
    const them = of.length > 1 ? "them" : "it";
    const count = (why: Stayed["why"]) => of.filter((s) => s.why === why).length;
    const whys = [
      ...(count("arrow") ? [count("arrow") > 1 ? "arrows drawn to them" : `an arrow drawn to ${count("arrow") === of.length ? them : "one"}`] : []),
      ...(count("orbital") ? [count("orbital") > 1 ? "orbitals drawn on them" : `an orbital drawn on ${count("orbital") === of.length ? them : "one"}`] : []),
      ...(count("map") ? ["the atom map"] : []),
      ...(count("mark") && what === "group" ? [`a colour, a number or a mark on part of ${count("mark") === of.length ? them : "one"}`] : []),
      ...(count("mark") && what === "label" ? [count("mark") > 1 ? "marks on them" : `a mark on ${count("mark") === of.length ? them : "one"}`] : []),
    ];
    return [`${of.length} ${what}${of.length > 1 ? "s were" : " was"} left ${left}, because of ${whys.length > 1 ? `${whys.slice(0, -1).join(", ")} and ${whys[whys.length - 1]}` : whys[0]}.`];
  };
  const said = [...one(groups, "group", "drawn out"), ...one(labels, "label", "written")];
  return said.length ? said.join(" ") : null;
}
