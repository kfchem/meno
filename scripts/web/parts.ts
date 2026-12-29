/** What the check of sizes works out (sizes.ts), without a build, to be tested. */

import { PART_FILES } from "../../src/ui/features/Workspace/parts/files";

/** The part a built file is of, by its name without its mark: the entry and what loads with it are one, the element; all the files of what edits, those it loads later too, are one, the editor, and all of what copies; the workers of each are another. */
export function partOf(file: string): string {
  const apart = /^(editing|copying)[\\/]/.exec(file)?.[1];
  // (a part of the app's page with a door of its own, by its door: src/ui/features/Workspace/parts)
  const door = /^editing[\\/](.+)-[\w-]{8}\.js$/.exec(file)?.[1];
  if (door && door in PART_FILES) return door;
  if (apart) return (apart === "editing" ? "editor" : apart) + (/worker-[\w-]{8}\.js$/i.test(file) ? "Workers" : "");
  const name = file.split(/[\\/]/).pop()!.replace(/\.js$/, "");
  return name === "meno-workspace" ? "element" : name.replace(/-[\w-]{8}$/, "");
}

/** A built module: its file, and those it imports as it loads, both under the build's folder. */
export type Built = { fileName: string; imports: readonly string[] };

/** The parts a page asks for, by what is in it; each brings what it imports. The worker takes its files from the page's. */
export const PAGES: Readonly<Record<string, readonly string[]>> = {
  "a picture made beforehand": ["element"],
  "a molfile": ["element", "picture", "reader"],
  "a SMILES": ["element", "picture", "layout", "layoutWorker"],
  "a SMILES, no worker let start": ["element", "picture", "layout"],
  "a SMILES, and its molfile taken": ["element", "picture", "layout", "layoutWorker"],
  "the app's page by itself, no part fetched": ["editing/editor"],
};

/** The files a page of `asked` parts fetches of `built`, each once. */
export function fetchedFor(asked: readonly string[], built: readonly Built[]): string[] {
  const files = new Set(built.filter((b) => asked.includes(partOf(b.fileName)) || asked.includes(b.fileName.replace(/-[\w-]{8}\.js$/, ""))).map((b) => b.fileName));
  // (a set gone through gives what is added to it meanwhile)
  for (const file of files) for (const next of built.find((b) => b.fileName === file)?.imports ?? []) files.add(next);
  return [...files].sort();
}

/** What is wrong with `sizes`, a sentence each: a part over its ceiling, one with none, a ceiling of no part. */
export function overCeilings(sizes: Readonly<Record<string, number>>, ceilings: Readonly<Record<string, number>>): string[] {
  return [
    ...Object.entries(sizes).flatMap(([part, size]) =>
      !(part in ceilings) ? [`${part} has no ceiling in src/web/sizes.json: a new one is a decision.`] : size > ceilings[part] ? [`${part} is ${size} bytes gzipped, over its ceiling of ${ceilings[part]}.`] : [],
    ),
    ...Object.keys(ceilings).flatMap((part) => (part in sizes ? [] : [`${part} has a ceiling and was not built.`])),
  ];
}
