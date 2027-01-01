/**
 * Ctrl/Cmd+B on the page (docs/EDITOR-2D.md, *Label weight*): the words of what is selected bold - or, every one of them bold already,
 * regular again, as a word processor does. Its words are the labels drawn of its atoms and the texts selected with them, an arrow's and a
 * table's too; each is set by the call its own menu row makes, all of them one step to undo.
 */
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { stylesOf } from "../../../../lib/chem/captions";
import { lookedAt } from "../store/lookedAt";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { labelWeightOf } from "./labelWeight";

/** Whether every letter of a text is bold, its spaces too, as `styleWords` asks it; null, where it has no letters. */
function textBold(c: EditorState["captions"][number]): boolean | null {
  return /\S/.test(c.text) ? stylesOf(c.text.length, c.marks).every((s) => s?.bold) : null;
}

/** The words of what is selected set bold, or regular again; false, where nothing selected shows a word, or the page is only looked at. */
export function boldSelected(store: EditorStore, opts: LayoutOptions): boolean {
  if (lookedAt(store)) return false;
  const st = store.getState();
  const atoms = new Set(st.sel.atoms);
  const labels = labelWeightOf(st.model, atoms, opts);
  const texts = st.captions.filter((c) => st.selCaptions.has(c.id)).map((c) => ({ id: c.id, bold: textBold(c) })).filter((t) => t.bold != null);
  if (!labels && !texts.length) return false;
  const bold = !((labels?.bold ?? !labels) && texts.every((t) => t.bold));
  // (`styleWords` turns round what it is given: only the texts that are not so yet)
  const turned = texts.filter((t) => t.bold !== bold).map((t) => t.id);
  st.asOneStep(bold ? "bold" : "regular", () => {
    if (labels) st.setLabelWeight(atoms, bold ? "bold" : null);
    if (turned.length) st.styleWords(turned, "bold");
  });
  return true;
}

/** The label being typed set bold, or regular again - on every atom it is typed on; false, where none is typed. */
export function boldTyped(store: EditorStore): boolean {
  const st = store.getState();
  const { active, atomId, atoms } = st.labelEdit;
  if (!active || atomId == null || lookedAt(store)) return false;
  const ids = new Set(atoms && atoms.length ? atoms : [atomId]);
  st.setLabelWeight(ids, st.model.atoms.filter((a) => ids.has(a.id)).every((a) => a.weight === "bold") ? null : "bold");
  return true;
}
