import { refAtoms } from "../../../../lib/chem/reference";
import { isFree, type Relation } from "../../../../lib/chem/relation";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { WorkspaceDocument } from "../document";
import type { EditorStore } from "../store";
import type { EditorState, Molecule3D } from "../store/types";
import { extentIn } from "../style3dOf";
import { freeOrbitalBox } from "./orbitals";
import { chosenNames, kindOfRelation, nameOf, thingsOrdered, type ChosenThings } from "./pageOrder";
import { atomsTaken } from "./selection";
import { overlap, thingBoxes, type Box } from "./thingBoxes";

/** What of a menu says what its *Bring to front* and *Send to back* act on (PartMenu `MenuTarget`). */
type Opened = { kind: string | null; id: number | null; selection: "none" | "elsewhere" | "here"; parts3d?: true };

/** The list a thing right-clicked is in, by its menu's kind: those that lie over or under one another. */
const LIST_OF: Readonly<Record<string, keyof ChosenThings>> = {
  shape: "shapes",
  caption: "captions",
  arrow: "arrows",
  plus: "pluses",
  cycle: "cycles",
  ink: "inks",
  picture: "pictures",
  pdf: "pdfs",
  text: "texts",
  molecule3d: "molecules3d",
  push: "relations",
};

/** Everything selected that lies over or under other things: a structure by any part of it, a PDF by a page of it. */
export function chosenOf(st: EditorState): ChosenThings {
  return {
    atoms: atomsTaken(st.model, st.sel),
    relations: st.selPushes,
    shapes: st.selShapes,
    captions: st.selCaptions,
    arrows: st.selArrows,
    pluses: st.selPluses,
    cycles: st.selCycles,
    inks: st.selInks,
    pictures: st.selPictures,
    pdfs: [...st.selPdfs, ...(st.selPdfPage ? [st.selPdfPage.id] : [])],
    texts: st.selTexts,
    molecules3d: st.sel3d,
  };
}

/** What a menu acts on: the selection, where it is the selection's; else the one thing right-clicked. Null where that is none of the things that lie over one another - an atom, a set, a slide. */
function chosenAt(st: EditorState, menu: Opened): ChosenThings | null {
  if (menu.parts3d) return null;
  // (an electron arrow's menu is of those selected with it)
  if (menu.selection === "here" || (menu.kind === "push" && menu.id != null && st.selPushes.has(menu.id))) return chosenOf(st);
  const list = menu.kind == null || menu.id == null ? undefined : LIST_OF[menu.kind];
  return list ? { [list]: [menu.id!] } : null;
}

/** The box round what a relation is drawn between, and a little more: where its arrow is, or its lobes are, near enough. */
function relationBox(r: Relation, doc: Pick<WorkspaceDocument, "model">): { box: Box; atoms: Set<number> } | null {
  if (isFree(r)) return { box: freeOrbitalBox(r), atoms: new Set() };
  const page = { atoms: doc.model.atoms, bonds: doc.model.bonds, structures: [] };
  const atoms = new Set(r.ends.flatMap((end) => refAtoms(end, page) ?? []));
  const at = doc.model.atoms.filter((a) => atoms.has(a.id));
  if (!at.length) return null;
  const pad = NOMINAL_BOND_LENGTH / (r.kind === "orbital" ? 1 : 2);
  const [xs, ys] = [at.map((a) => a.x), at.map((a) => a.y)];
  return { atoms, box: { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, x1: Math.max(...xs) + pad, y1: Math.max(...ys) + pad } };
}

/**
 * Whether *Bring to front* and *Send to back* have anything to do for the
 * things chosen: where one of them overlaps something not chosen, or lies
 * somewhere else than its kind does (utils/pageOrder) - so that a menu has
 * the two only where they are of use. An electron arrow's own structures do
 * not count: it is drawn on them; an orbital's does, for it lies under it
 * or over it. `molecule`: how far one in 3D reaches.
 */
export function canReorder(doc: WorkspaceDocument, chosen: ChosenThings, molecule?: (m: Molecule3D) => Box): boolean {
  const names = chosenNames(doc, chosen);
  if (!names.size) return false;
  const things = thingsOrdered(doc);
  if (things.every((t) => names.has(nameOf(t)))) return false;
  if (things.some((t) => t.level !== 0 && names.has(nameOf(t)))) return true;
  const boxes = thingBoxes(doc, undefined, molecule);
  const mine = boxes.filter((b) => names.has(nameOf(b)));
  const others = boxes.filter((b) => !names.has(nameOf(b)));
  if (mine.some((m) => others.some((o) => overlap(m.box, o.box)))) return true;
  const relations = doc.relations ?? [];
  if (!relations.length) return false;
  const drawn = relations.map((r) => ({ kind: r.kind, on: names.has(nameOf({ kind: kindOfRelation(r), id: r.id })), own: r.level !== undefined, at: relationBox(r, doc) }));
  const of = new Map(doc.model.atoms.map((a) => [a.id, a]));
  return drawn.some(
    (d) =>
      d.on &&
      d.at &&
      (drawn.some((o) => !o.on && o.at && overlap(d.at!.box, o.at.box)) ||
        // (a structure whose atoms its ends are on is what it is drawn on)
        others.some((o) => overlap(d.at!.box, o.box) && !(d.kind !== "orbital" && o.kind === "structure" && [...d.at!.atoms].some((id) => inBox(of.get(id)!, o.box)))))
  );
}

const inBox = (p: { x: number; y: number }, b: Box): boolean => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;

/** What a menu's *Bring to front* (`true`) and *Send to back* do, on the page `doc` is; undefined where it has neither. A shape's always has them. */
export function frontBackOf(store: EditorStore, doc: WorkspaceDocument | undefined, menu: Opened): ((front: boolean) => void) | undefined {
  const chosen = chosenAt(store.getState(), menu);
  if (!doc || !chosen || !(menu.kind === "shape" || canReorder(doc, chosen, extentIn(doc)))) return undefined;
  return (front) => store.getState().orderThings(chosen, front);
}
