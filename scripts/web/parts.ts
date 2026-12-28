/** What the check of sizes works out (sizes.ts), without a build, to be tested. */

/** The part a built file is of, by its name without its mark: the entry and what loads with it are one, the element. */
export function partOf(file: string): string {
  const name = file.split(/[\\/]/).pop()!.replace(/\.js$/, "");
  return name === "meno-structure" ? "element" : name.replace(/-[\w-]{8}$/, "");
}

/** What is wrong with `sizes`, a sentence each: a part over its ceiling, one with none, a ceiling of no part. */
export function overCeilings(sizes: Readonly<Record<string, number>>, ceilings: Readonly<Record<string, number>>): string[] {
  return [
    ...Object.entries(sizes).flatMap(([part, size]) =>
      !(part in ceilings) ? [`${part} has no ceiling in src/web/sizes.json: a new part is a decision.`] : size > ceilings[part] ? [`${part} is ${size} bytes gzipped, over its ceiling of ${ceilings[part]}.`] : [],
    ),
    ...Object.keys(ceilings).flatMap((part) => (part in sizes ? [] : [`${part} has a ceiling and was not built.`])),
  ];
}
