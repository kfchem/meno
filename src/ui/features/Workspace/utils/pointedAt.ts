/**
 * What the Delete key takes where nothing is selected, or only a part of one thing - atoms in a molecule in 3D, words or a box in a PDF
 * (docs/WORKSPACE.md, *Selecting*): the thing in front under the pointer, and nothing behind it. Several can be under it at once - a
 * bond drawn on a picture that lies on a PDF - and each says so by itself (`hovered...`), so their order is said here, once: as they are
 * drawn over one another, a PDF the last of them.
 */
import type { EditorState } from "../store/types";

export type Pointed = {
  kind: "atom" | "bond" | "conversation" | "push" | "arrow" | "caption" | "wire" | "step" | "set" | "plus" | "molecule3d" | "slide" | "ink" | "cycle" | "shape" | "unit" | "picture" | "text" | "pdf";
  id: number;
};

type Under = Pick<
  EditorState,
  | "hovered" | "hoveredConversation" | "hoveredPush" | "hoveredArrow" | "hoveredCaption" | "hoveredWire" | "hoveredStep" | "hoveredSet" | "chosenSet" | "hoveredPlus" | "hovered3d" | "hoveredSlide" | "hoveredInk" | "hoveredCycle" | "hoveredShape" | "hoveredPicture" | "hoveredMark" | "hoveredText" | "hoveredPdf"
  | "relations" | "arrows" | "captions" | "wires" | "steps" | "sets" | "openStep" | "pluses" | "slides" | "inks" | "cycles" | "shapes" | "pictures" | "texts" | "pdfs"
>;

/** The thing in front under the pointer, null where nothing a Delete takes is: on an open step's own card, that card's. (A set chosen by its tab counts as pointed at.) */
export function pointedAt(st: Under): Pointed | null {
  const there = (id: number | null, all: readonly { id: number }[]) => (id != null && all.some((x) => x.id === id) ? id : null);
  const inOrder: [Pointed["kind"], number | null][] = [
    ["atom", st.hovered.atomId],
    ["bond", st.hovered.bondId],
    ["conversation", st.hoveredConversation],
    ["push", there(st.hoveredPush, st.relations)],
    ["arrow", there(st.hoveredArrow, st.arrows)],
    ["caption", there(st.hoveredCaption, st.captions)],
    ["wire", there(st.hoveredWire, st.wires)],
    ["step", there(st.hoveredStep, st.steps)],
    ["set", there(st.hoveredSet ?? st.chosenSet, st.sets)],
    ["plus", there(st.hoveredPlus, st.pluses)],
    ["molecule3d", st.hovered3d?.id ?? null],
    ["slide", there(st.hoveredSlide, st.slides)],
    ["ink", there(st.hoveredInk, st.inks)],
    ["cycle", there(st.hoveredCycle, st.cycles)],
    ["shape", there(st.hoveredShape, st.shapes)],
    // (a repeat unit's brackets: they alone - docs/EDITOR-2D.md, *Brackets round a repeat unit*)
    ["unit", st.hoveredMark && "unit" in st.hoveredMark ? st.hoveredMark.unit : null],
    ["picture", there(st.hoveredPicture, st.pictures)],
    ["text", there(st.hoveredText, st.texts.filter((t) => t.at))],
    ["pdf", there(st.hoveredPdf, st.pdfs)],
  ];
  const [kind, id] = inOrder.find(([, id]) => id != null) ?? [];
  return kind == null || id == null || (kind === "step" && id === st.openStep) ? null : { kind, id };
}

/** What `pointedAt` found, deleted as its own menu's row deletes it: that thing, and nothing else. */
export function deletePointed(st: EditorState, { kind, id }: Pointed): void {
  const takes: Record<Pointed["kind"], () => unknown> = {
    atom: () => st.deleteAtom(id),
    bond: () => st.deleteBond(id),
    // (it and what was said with it - not while it talks)
    conversation: () => st.removeConversation(id),
    push: () => st.removePush(id),
    // (of one with several heads, on the line to one of them alone: that head)
    arrow: () => (st.hoveredHead != null ? st.removeArrowHead(id, st.hoveredHead) : st.removeArrow(id), st.setHoveredArrow(null)),
    caption: () => st.removeCaption(id),
    wire: () => st.removeWire(id),
    step: () => st.removeStep(id),
    set: () => st.removeSet(id),
    plus: () => (st.removePlus(id), st.setHoveredPlus(null)),
    molecule3d: () => st.removeMolecule3d(id),
    slide: () => st.removeSlide(id),
    ink: () => st.removeInk(id),
    // (what lay on it left where it is, the words of its arrows free text: lib/chem/cycle)
    cycle: () => st.removeCycle(id),
    shape: () => st.removeShape(id),
    unit: () => st.putMark({ unit: id }, null),
    picture: () => st.removePicture(id),
    text: () => st.removeTexts([id]),
    pdf: () => st.removePdf(id),
  };
  takes[kind]();
}
