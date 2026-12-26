/**
 * What a save says of what is not in the file it wrote: one sentence, "Saved, but ...", however many things there are, each its clause;
 * then what is said of them - where a job's files are -, and last the file kept beside the new one.
 */

/** One thing a save did not keep: its clause (`not`, after "Saved, but", with no full stop), the sentences said of it (`then`), and the sentence naming the file kept beside (`kept`), where it says that. */
export type Unsaved = { not: string; then?: string[]; kept?: string };

/** The sentence that names the file kept beside the new one, for what the new one does not hold. */
export const keptAsSaid = (kept: string): string => `The file as it was is kept beside it as ${kept}.`;

/**
 * What the save says of `unsaved`, in their order. A file kept beside it (`kept`, its name) is always named: by the sentence one of them
 * has for it, else as what may have files of steps' jobs that the new one does not. Null where there is nothing to say.
 */
export function savedSaid(unsaved: readonly (Unsaved | null)[], kept?: string | null): string | null {
  const had = unsaved.filter((u) => u !== null);
  const beside = had.find((u) => u.kept)?.kept ?? (kept ? `The file as it was is kept beside it as ${kept}: it may have files of steps' jobs that this one does not.` : null);
  if (!had.length) return beside && `Saved. ${beside}`;
  const clauses = had.map((u) => u.not);
  const last = clauses.pop()!;
  const all = clauses.length ? `${clauses.join("; ")}; and ${last}` : last;
  return [`Saved, but ${all}.`, ...had.flatMap((u) => u.then ?? []), beside].filter(Boolean).join(" ");
}
