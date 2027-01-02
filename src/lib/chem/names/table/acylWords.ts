/** Words made from the name of an acid with two acid groups. */

/** How the name of an acid with two acid groups ends, and how its acyl group does (P-65.1.7.2, P-65.1.7.3). The first that fits is taken. */
export const DIACYL: readonly (readonly [acid: string, acyl: string])[] = [
  ["dicarboxylic acid", "dicarbonyl"],
  ["disulfonic acid", "disulfonyl"],
  ["disulfinic acid", "disulfinyl"],
  ["dioic acid", "dioyl"],
  ["oxalic acid", "oxalyl"],
  ["malonic acid", "malonyl"],
  ["succinic acid", "succinyl"],
  ["glutaric acid", "glutaryl"],
  ["phthalic acid", "phthaloyl"],
];

/** Two halides alike, as a word after the acyl group's (P-65.5.1). */
export const DIHALIDES: Readonly<Record<string, string>> = { F: "difluoride", Cl: "dichloride", Br: "dibromide", I: "diiodide" };
