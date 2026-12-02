import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { ROW, seen, type Statement } from "./testdata/classStatements";

// The classes as ruled today, cages (see ./classesToday.test.ts for the rulings and the rules they rest on): each statement asserted on
// main's drawing of the benchmark's molecule, one that does not hold recorded as it is. Atoms by their index in the SMILES.

/**
 * Cages: [molecule, the cage's atoms]. Adamantane, norbornane, cubane, DABCO: every atom. Camphor, CC1(C2CCC1(C(=O)C2)C)C: 1, 2, 3, 4, 5,
 * 6, 8. Cocaine, CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)...: 1 to 8. Quinine, ...[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O: 13 to 20.
 */
const cages = [
  ["Adamantane", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
  ["Norbornane", [0, 1, 2, 3, 4, 5, 6]],
  ["Cubane", [0, 1, 2, 3, 4, 5, 6, 7]],
  ["DABCO", [0, 1, 2, 3, 4, 5, 6, 7]],
  ["Camphor", [1, 2, 3, 4, 5, 6, 8]],
  ["Cocaine", [1, 2, 3, 4, 5, 6, 7, 8]],
  ["Quinine", [13, 14, 15, 16, 17, 18, 19, 20]],
] as const;

const statements: Statement[] = [
  ...cages.flatMap(([molecule, cage]): Statement[] => [
    { molecule, says: "every cage atom carries a depth", holds: (s) => cage.every((a) => s.d.depth[a] != null) },
    { molecule, says: "no bond between two cage atoms is a wedge", holds: (s) => !s.d.wedges.some((w) => (cage as readonly number[]).includes(w.from) && (cage as readonly number[]).includes(w.to)) },
  ]),
  { molecule: "Morphine", says: "no atom carries a depth: flat, with wedges", holds: (s) => s.d.depth.every((z) => z == null) && s.d.wedges.length > 0, notYet: ROW },
  { molecule: "Strychnine", says: "no atom carries a depth: flat, with wedges", holds: (s) => s.d.depth.every((z) => z == null) && s.d.wedges.length > 0 },
];

describe("cages as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
