/**
 * How the donors of each centre of five or six stand, whole, as a drawing states it (lib/chem/perception/polyhedral): what is kept on
 * the centre (`config`'s `about`: configuration/kept) while its donors are those it was kept with, else what its wedges draw
 * (lib/chem/perception/shapeDrawn). One the drawing does not state is in neither, and is said so only where asked (`shapeSaid`).
 */
import { cagesCorner, shapedCentre } from "../../../../lib/chem/perception/elements";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import type { Polyhedral, Shape } from "../../../../lib/chem/perception/polyhedral";
import { shapeDrawn, type Spoke } from "../../../../lib/chem/perception/shapeDrawn";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import type { Model } from "../store/types";
import { drawingOf } from "./drawing";

/** The bonds of the drawing's atom `m`, as a form has them: the donor, and its spoke. */
export function spokesAt(drawing: ReturnType<typeof drawingOf>, m: number, part?: Model): { d: number; spoke: Spoke }[] {
  const { x, y } = drawing.atoms[m];
  return drawing.bonds.flatMap((b) => {
    if ((b.a !== m && b.b !== m) || !ofTheStructure(b)) return [];
    const d = b.a === m ? b.b : b.a;
    const [p, q] = part ? [part.atoms[m].id, part.atoms[d].id] : [-1, -1];
    const wavy = part?.bonds.some((w) => w.stereo === "wavy" && ((w.a === p && w.b === q) || (w.a === q && w.b === p)));
    const kind = wavy ? "other" : !b.wedge ? "plain" : b.wedge.narrow === m && b.order === 1 ? b.wedge.stereo : "other";
    return [{ d, spoke: { angle: (ownMath.atan2(drawing.atoms[d].y - y, drawing.atoms[d].x - x) * 180) / Math.PI, kind } }];
  });
}

/** Each centre of five or six atoms bonded to it whose donors could stand in a shape: its place and theirs - not one with a hydrogen counted and not drawn, nor a corner of a cage. One Meno laid out with nothing given is one: it has plain bonds, and a wedge there is the chemist's. */
function centresOf(drawing: ReturnType<typeof drawingOf>): { m: number; donors: number[] }[] {
  if (!drawing.atoms.some((a) => shapedCentre(a.el ?? "", 5))) return [];
  const around: number[][] = drawing.atoms.map(() => []);
  for (const b of drawing.bonds) {
    if (!ofTheStructure(b)) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  return drawing.atoms.flatMap((a, m) => {
    const donors = around[m];
    if (!shapedCentre(a.el ?? "", donors.length) || a.hs || (!isMetal(a.el ?? "") && cagesCorner(donors, (i) => around[i]))) return [];
    return [{ m, donors }];
  });
}

/** What the drawing of `part` states of its centres' donors, whole, by their places among its atoms; `marks`, by its wedges alone. */
export function shapesOfDrawing(part: Model, drawing: ReturnType<typeof drawingOf>, marks = false): Polyhedral[] {
  return centresOf(drawing).flatMap(({ m, donors }): Polyhedral[] => {
    const kept = part.atoms[m].config;
    if (!marks && kept && kept !== "open" && "about" in kept) {
      const sites = kept.about.sites.map((id) => donors.find((d) => part.atoms[d].id === id));
      if (sites.length === donors.length && sites.every((d) => d != null)) return [{ metal: m, shape: kept.about.shape, sites: sites as number[] }];
    }
    const spokes = spokesAt(drawing, m, part);
    const drawn = shapeDrawn(spokes.map((s) => s.spoke));
    return drawn ? [{ metal: m, shape: drawn.shape, sites: drawn.sites.map((k) => spokes[k].d) }] : [];
  });
}

const NAMES: Record<Shape, string> = { "OC-6": "Octahedron", "TBPY-5": "Trigonal bipyramid", "SPY-5": "Square pyramid" };

/**
 * What the drawing says of how the donors of the atom `id` stand, in a line for its menu; null where it is no such centre. An octahedron
 * whose donors across are drawn and no more: "mirror image not stated" where its mirror image is another compound - `matters`, asked of
 * identity by the caller - and the shape alone where it is not.
 */
export function shapeSaid(part: Model, id: number, across: boolean, matters: () => boolean): string | null {
  const drawing = drawingOf(part);
  const centre = centresOf(drawing).find(({ m }) => part.atoms[m].id === id);
  if (!centre) return null;
  const x = shapesOfDrawing(part, drawing).find((s) => s.metal === centre.m);
  const el = (d: number) => part.atoms[d].el;
  if (x?.shape === "OC-6") return NAMES[x.shape];
  if (x) return `${NAMES[x.shape]}; ${x.shape === "TBPY-5" ? `${el(x.sites[0])} and ${el(x.sites[1])} on the axis` : `${el(x.sites[0])} at the apex`}`;
  if (centre.donors.length === 6 && across) return matters() ? "Octahedron; mirror image not stated" : NAMES["OC-6"];
  return "No arrangement stated";
}
