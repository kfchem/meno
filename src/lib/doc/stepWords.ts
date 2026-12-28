/**
 * What a step of the history is called where it is undone or done again - in
 * the app menu's Edit > Undo and Redo, the title bar's tip and its history:
 * one table for all, in the words the menus use for doing the thing. A step
 * is kept under the name its edit was made with (`edit(label, ...)`); where
 * the menus say it otherwise, the table says it their way.
 */

/** The names the menus say otherwise. */
const SAID: Readonly<Record<string, string>> = {
  "clean up": "Clean-up",
  "delete selection": "delete",
  "separate structures": "separate",
  "make 3D structure": "3D structure",
  "make 3D structure again": "3D structure",
  configuration: "keep configuration",
  "extend bond": "draw bond",
  "turn selection": "turn",
  "size text": "change text size",
  "label side": "change label side",
  "label weight": "change label weight",
  "put brackets": "add brackets",
  "paper of print frame": "change paper",
};

/** What a gesture that puts the selection anywhere made, by the word its name begins with ("copy-123"): any other moved it. */
const MADE_BY: Readonly<Record<string, string>> = { copy: "copy", turn: "turn", newman: "turn", line: "line up", cycle: "resize cycle", step: "add a reaction step" };

/** The name of the step a gesture of moves makes: a copy dragged is a copy, a turn a turn - each frame of it, and its end, under the one name. */
export function gestureLabel(gesture: string): string {
  const by = gesture.split("-")[0];
  return Object.prototype.hasOwnProperty.call(MADE_BY, by) ? MADE_BY[by] : "move atoms";
}

/** The most a name takes of a menu's line. */
const LONGEST = 40;

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
/** Several molecules made in 3D at once: how many. */
const MADE_3D = /^make (\S+) 3D structures$/;
const inTable = (label: string) => (MADE_3D.test(label) ? label.replace(MADE_3D, "$1 structures in 3D") : label.startsWith("move ") ? "move" : Object.prototype.hasOwnProperty.call(SAID, label) ? SAID[label] : label);

/** A step's name as it is read, begun with a capital; what it notes after ": " (a configuration it changed) with it. */
export function stepWords(label: string): string {
  const at = label.indexOf(": ");
  return capital(at < 0 ? inTable(label) : `${inTable(label.slice(0, at))}${label.slice(at)}`);
}

/** What a conversation's step is called till what it did is known (Workspace/conversation/turn). */
export const CONVERSATION_STEP = "conversation";

/**
 * A step's name in a menu's line, after "Undo" or "Redo": short - its note
 * left out, and whose it is, which the history's own list says. A
 * conversation's step is said by what it did, as any other; by whose it is
 * only where that is not known. None for a step with no name, where the line
 * says only "Undo".
 */
export function menuWords(label: string | undefined, by?: string): string | undefined {
  const said = by != null && label === CONVERSATION_STEP ? by : stepWords((label ?? "").split(": ")[0]);
  if (!said.trim()) return undefined;
  return capital(said.length > LONGEST ? `${said.slice(0, LONGEST - 3).trimEnd()}...` : said);
}
