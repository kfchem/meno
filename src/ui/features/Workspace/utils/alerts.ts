/**
 * What the canvas has to say, in the line over it: what opening a file
 * could not read, what Save or Export could not do or could not keep, what
 * a check of the chemistry could not do, what Meno or a program it runs
 * failed at (a print, a render). Each is said in a line of its own,
 * one over the other, and dismissed by itself - so that what Save could not
 * keep is never hidden behind what opening could not read, nor that behind
 * it. What only tells what was done, nothing wrong with it, `tells`: it has
 * the mark of a notice in the corner, not the warning sign, and goes by
 * itself as those do (./tiedSaying).
 */

export type CanvasAlert = { key: "import" | "files" | `failed:${string}` | "chem"; text: string; tells?: true; dismiss: () => void };

/** The lines to show, in this order: opening's, the file actions', what failed - each thing that did, as it is given: the newest first -, the chemistry's - each that has something to say. */
export function canvasAlerts(said: {
  import?: { text: string; dismiss: () => void } | null;
  files?: { text: string | null; dismiss: () => void };
  failed?: { said: readonly { at: string; text: string }[]; dismiss: (at: string) => void };
  chem?: { text: string | null; tells?: boolean; dismiss: () => void };
}): CanvasAlert[] {
  const out: CanvasAlert[] = [];
  if (said.import) out.push({ key: "import", ...said.import });
  if (said.files?.text) out.push({ key: "files", text: said.files.text, dismiss: said.files.dismiss });
  for (const f of said.failed?.said ?? []) out.push({ key: `failed:${f.at}`, text: f.text, dismiss: () => said.failed!.dismiss(f.at) });
  if (said.chem?.text) out.push({ key: "chem", text: said.chem.text, ...(said.chem.tells ? { tells: true as const } : {}), dismiss: said.chem.dismiss });
  return out;
}

/** Words that go through several things, "Clean-up left 5 of 108 structures as drawn - C6H6: why; C7H8: why.": what they say of all of them, and what of each; null for any others. */
export function inItems(words: string): { head: string; each: string[] } | null {
  const said = /^(.+? \d+ of \d+ structures as drawn) - (.+)$/s.exec(words);
  return said && { head: said[1], each: said[2].split("; ") };
}
