/** The undo and redo keys, as every page of Meno's takes them: the app's window for the tab in front, an element in a site's page for its own document. */
import { undoIntent } from "./shortcuts";
import { takeSteps, type StepsDoc } from "./takeSteps";

/** `e`, a key pressed, taken as a step back or forward in `doc` where it is one of them and there is a step - or its page is in hand (./takeSteps); then the key is no one else's. */
export function stepByKey(e: KeyboardEvent, doc: StepsDoc | undefined): void {
  const intent = undoIntent({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, target: e.target });
  if (!intent || !doc) return;
  if (takeSteps(doc, intent === "undo" ? -1 : 1) === "nothing") return;
  e.preventDefault();
  e.stopPropagation();
}
