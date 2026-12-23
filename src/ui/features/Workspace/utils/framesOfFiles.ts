/**
 * Several files dropped or pasted together, each read as a molecule in 3D:
 * which of them can be the frames of ONE molecule, and what Meno asks
 * about them (docs/WORKSPACE.md, *Frames taken as conformers*; docs/FILE-IO.md).
 * Asked every time such files come together - each on its own, or as the
 * frames of one molecule - and nothing remembered; one file is read as it
 * ever was, nothing asked.
 */
import type { Molecule3D } from "../store/types";
import type { ProcessedFileResult } from "./io";
import { byName } from "./asConformers";

/** A file read, by its name: what Meno read of it. */
export type ReadFile = { name: string; result: Pick<ProcessedFileResult, "model" | "molecules3d" | "arrow" | "pluses" | "captions"> };

/** The one molecule in 3D a file was read as - nothing else beside it: no drawing, no arrow, no other molecule - else none. */
export function moleculeOf(file: ReadFile): Omit<Molecule3D, "id" | "at"> | null {
  const { model, molecules3d, arrow, pluses, captions } = file.result;
  if (model.atoms.length || arrow || pluses?.length || captions?.length || molecules3d?.length !== 1) return null;
  const [m] = molecules3d;
  // (a file whose own frames' elements differ is no one molecule's frames)
  return m.atomsDiffer ? null : m;
}

/**
 * The files, by their places in `files`, that can be one molecule's frames:
 * each read as one molecule in 3D (`moleculeOf`) with the same atoms in the
 * same order - the same elements, index by index - as the others of its
 * group, whatever the files' formats. Groups of two or more, in the order
 * their first files come; every other file `alone`.
 */
export function framesGroups(files: readonly ReadFile[]): { groups: number[][]; alone: number[] } {
  const by = new Map<string, number[]>();
  const alone: number[] = [];
  files.forEach((f, i) => {
    const m = moleculeOf(f);
    if (!m) return void alone.push(i);
    const key = m.atoms.map((a) => a.el).join(" ");
    const group = by.get(key);
    if (group) group.push(i);
    else by.set(key, [i]);
  });
  const groups: number[][] = [];
  for (const g of by.values()) {
    if (g.length > 1) groups.push(g);
    else alone.push(g[0]);
  }
  return { groups, alone: alone.sort((a, b) => a - b) };
}

/** The two answers: each file a molecule of its own, or each group the frames of one molecule. */
export type FramesAnswer = "each" | "frames";

/**
 * The files of the groups whose atoms are not bonded as those of their
 * group's first by name are, by name: the same elements in the same order,
 * but a reaction path's bonds broken and formed - or a file that lists its
 * atoms in another order, whose places would be frames of the wrong atoms.
 * Which of the two, a file does not say: the question does.
 */
export function bondedOtherwise(files: readonly ReadFile[], groups: readonly (readonly number[])[]): string[] {
  const joins = (i: number) => moleculeOf(files[i])!.bonds.map((b) => `${Math.min(b.a1, b.a2)}-${Math.max(b.a1, b.a2)}`).sort().join(" ");
  return groups.flatMap((g) => {
    const [first, ...others] = [...g].sort((a, b) => byName(files[a].name, files[b].name));
    const had = joins(first);
    return others.filter((i) => joins(i) !== had).map((i) => files[i].name);
  });
}

/** What the question says, of the groups found (`framesGroups`) and the files of them `bondedOtherwise`: its title, its words, and its two answers. */
export function framesAskWords(groups: readonly (readonly unknown[])[], otherwise: readonly string[] = []): { title: string; said: string; each: string; frames: string } {
  const files = groups.reduce((n, g) => n + g.length, 0);
  const one = groups.length === 1;
  const named = otherwise.length > 3 ? `${otherwise.length} of them` : otherwise.join(", ").replace(/, ([^,]*)$/, " and $1");
  const apart = otherwise.length
    ? ` The atoms are bonded otherwise in ${named}: a reaction's path, or atoms listed in another order. As frames, each atom is the one at its place in the list.`
    : "";
  return {
    title: "Frames of one molecule?",
    said: one
      ? `These ${files} files hold the same ${apart ? "elements" : "atoms"} in the same order.${apart} Read each on its own, or as the frames of one molecule, in the files' name order?`
      : `These ${files} files hold the ${apart ? "elements" : "atoms"} of ${groups.length} molecules, each in the same order.${apart} Read each on its own, or as the frames of ${groups.length} molecules, in the files' name order?`,
    each: "Each on its own",
    frames: one ? "As frames of one molecule" : `As frames of ${groups.length} molecules`,
  };
}
