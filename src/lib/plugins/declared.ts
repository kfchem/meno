/**
 * What Meno asks of a plugin's manifest once it is read (./manifest), and the names it knows by: apart from the reading, which a page that
 * is not Meno's fetches only when a plugin is asked for (docs/ARCHITECTURE.md, *A part fetched when it is needed*).
 */
import type { Maker, Mark, XyzStepsDecl } from "./manifest";

/**
 * The plugin contracts this Meno speaks: a manifest says which it is written to (`contract`, unsaid: 1, the contract
 * as docs/PLUGINS.md has it; 2, the same with kinds of file whose reader gives a drawing, `gives`, and may be bytes, `bytes`); one of a contract Meno
 * does not speak is refused, as a catalogue's entry of one is not offered.
 */
export const CONTRACTS: readonly number[] = [1, 2];

/** An id: lower case, digits and hyphens. */
export const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** Whether a string is an id: of a plugin, a kind, a text - lower case, digits and hyphens. Meno's backend takes the same (src-tauri/src/lib.rs, jobs.rs). */
export const isId = (v: unknown): v is string => typeof v === "string" && ID.test(v);

/** The lock in a plugin's folder that its environment is made from. */
export const lockOf = (maker: Maker) => (maker === "pixi" ? "pixi.lock" : "requirements.lock");
/** A plugin's worker, in its folder. */
export const WORKER = "worker.py";

/** The ids Meno's own film motions have (render/renderScene), and several of a plugin's in one film (render/filmSteps): a plugin's motion takes none of them. */
export const MENO_MOTIONS = ["turn", "frames", "vibration", "several"] as const;

/** What a studio may not be called: the card's plain scene, "As asked". */
export const PLAIN_STUDIO = "asked";

/** Text with each run of spaces and tabs one space: how marks, and what a file's start holds, are compared. */
export function folded(text: string): string {
  return text.replace(/[ \t]+/g, " ");
}

/** Where a file's start - folded, its line ends "\n" - first holds a mark; -1 where it does not. */
export function markAt(head: string, mark: Mark): number {
  const said = folded(mark.text.trim());
  const where = mark.anyCase ? head.toLowerCase() : head;
  const what = mark.anyCase ? said.toLowerCase() : said;
  if (mark.at !== "line-start") return where.indexOf(what);
  let at = 0;
  for (const line of where.split("\n")) {
    if (line.trimStart().startsWith(what)) return at;
    at += line.length + 1;
  }
  return -1;
}

/** Whether a file's start - folded, its line ends "\n" - holds a mark. */
export const holdsMark = (head: string, mark: Mark): boolean => markAt(head, mark) >= 0;

/**
 * Whether an XYZ file of more than one frame is the one a plugin's
 * `xyzSteps` names: by its name - `*` any run of characters, the rest as it
 * is, any case - or by its frames' comment lines, each one as the pattern
 * says.
 */
export function xyzStepsFile(name: string, comments: readonly string[], decl: XyzStepsDecl): boolean {
  if (decl.file && new RegExp(`^${decl.file.split("*").map((p) => p.replace(/\./g, "\\.")).join(".*")}$`, "i").test(name)) return true;
  if (!decl.comment || comments.length < 2) return false;
  const pattern = new RegExp(decl.comment);
  return comments.every((c) => pattern.test(c));
}
