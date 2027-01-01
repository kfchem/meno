/** What the check of sizes works out (sizes.ts), without a build, to be tested. */

import { PART_FILES } from "../../src/ui/features/Workspace/parts/files";

/** What a part with a door shares with a worker, a file beside the door's own: the part, by that file's name. */
const BESIDE_A_DOOR: Readonly<Record<string, keyof typeof PART_FILES>> = { structuresRead: "pictureReading" };

/** The part a built file is of, by its name without its mark: the entry and what loads with it are one, the element; all the files of what edits, those it loads later too, are one, the editor, and all of what copies; the workers of each are another (a file named "worker" alone is none: the page shares it, named for the module of that name in it). */
export function partOf(file: string): string {
  const apart = /^(editing|copying)[\\/]/.exec(file)?.[1];
  // (a part of the app's page with a door of its own, by its door: src/ui/features/Workspace/parts)
  const door = apart === "editing" && apartName(file)?.slice("editing/".length);
  if (door && door in PART_FILES) return door;
  if (door && door in BESIDE_A_DOOR) return BESIDE_A_DOOR[door];
  if (apart) return (apart === "editing" ? "editor" : apart) + (/[a-z]worker(whole)?-[\w-]{8}\.js$/i.test(file) ? "Workers" : "");
  const name = file.split(/[\\/]/).pop()!.replace(/\.js$/, "");
  return name === "meno-workspace" ? "element" : name.replace(/-[\w-]{8}$/, "");
}

/** A file of a part built apart by its folder and name, without its mark: what a page asks for of such a part, whose files are not all fetched together. */
const apartName = (file: string): string | undefined => /^(?:editing|copying)[\\/].+(?=-[\w-]{8}\.js$)/.exec(file)?.[0].replace("\\", "/");

/** How many files each part built apart is, its workers' among them: each is asked for by itself. */
export function filesApart(built: readonly Built[]): Record<string, number> {
  const files: Record<string, number> = {};
  for (const { fileName } of built) {
    const folder = apartName(fileName)?.split("/")[0];
    if (folder) files[folder] = (files[folder] ?? 0) + 1;
  }
  return files;
}

/** A built module: its file, and those it imports as it loads, both under the build's folder. */
export type Built = { fileName: string; imports: readonly string[] };

/** What every page asks for of the part that edits, looked at or edited: the page, what shades a molecule in its worker, and what it fetches as it is mounted. */
const THE_PAGE = ["editing/editor", "editing/occlusionWorker", "editing/opentype", "editing/server.browser"];

/** The parts a page asks for, by what is in it, and of a part built apart the files; each brings what it imports. A worker built with the page's files takes them from the page's. */
export const PAGES: Readonly<Record<string, readonly string[]>> = {
  "a picture made beforehand": ["element"],
  "a molfile": ["element", "picture", "reader"],
  "a SMILES": ["element", "picture", "layout", "layoutWorker"],
  "a SMILES, no worker let start": ["element", "picture", "layout"],
  "a SMILES, and its molfile taken": ["element", "picture", "layout", "layoutWorker", "writer"],
  "the app's page by itself, no part fetched": ["editing/editor"],
  "a structure looked at": ["element", "picture", "layout", "layoutWorker", ...THE_PAGE],
  "a drawing edited": ["element", "picture", "layout", "layoutWorker", ...THE_PAGE],
  "a drawing cleaned up": ["element", "picture", "layout", "layoutWorker", ...THE_PAGE, "editing/cleaning", "editing/layOut"],
  "a drawing copied or exported": ["element", "picture", "layout", "layoutWorker", ...THE_PAGE, "editing/exporting"],
  "a molecule looked at": ["element", "picture", ...THE_PAGE, "editing/builtinWorker", "editing/menoAlone"],
  "a structure read out of a picture": ["element", "picture", ...THE_PAGE, "editing/pictureReading", "editing/pictureWorker", "editing/structuresWorker"],
};

/** The files a page of `asked` parts fetches of `built`, each once. */
export function fetchedFor(asked: readonly string[], built: readonly Built[]): string[] {
  const files = new Set(built.filter((b) => asked.includes(partOf(b.fileName)) || asked.includes(apartName(b.fileName) ?? "")).map((b) => b.fileName));
  // (a set gone through gives what is added to it meanwhile)
  for (const file of files) for (const next of built.find((b) => b.fileName === file)?.imports ?? []) files.add(next);
  return [...files].sort();
}

/** What is wrong with `sizes`, a sentence each: a part over its ceiling, one with none, a ceiling of no part. `unit`: what is counted. */
export function overCeilings(sizes: Readonly<Record<string, number>>, ceilings: Readonly<Record<string, number>>, unit = "bytes gzipped"): string[] {
  return [
    ...Object.entries(sizes).flatMap(([part, size]) =>
      !(part in ceilings) ? [`${part} has no ceiling in src/web/sizes.json: a new one is a decision.`] : size > ceilings[part] ? [`${part} is ${size} ${unit}, over its ceiling of ${ceilings[part]}.`] : [],
    ),
    ...Object.keys(ceilings).flatMap((part) => (part in sizes ? [] : [`${part} has a ceiling and was not built.`])),
  ];
}
