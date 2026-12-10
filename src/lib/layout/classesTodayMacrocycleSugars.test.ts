import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { bigRing, seen, sixRing, type Statement } from "./testdata/classStatements";

// The classes as ruled today, rings hung on a macrocycle (see ./classesToday.test.ts for the rulings and the rules they rest on): each
// statement asserted on main's drawing of the benchmark's molecule. Atoms by their index in the SMILES; the page's y runs up.

const statements: Statement[] = [
  // Sugars on a macrocycle. Erythromycin, azithromycin, clarithromycin: cladinose, its ring O 25 and anomeric carbon 20, and desosamine,
  // its ring O 38 and anomeric carbon 33 (each the carbon beside the ring O that carries the O to the big ring)
  ...(["Erythromycin", "Azithromycin", "Clarithromycin"] as const).flatMap((molecule): Statement[] => [
    // (erythromycin's and clarithromycin's desosamine is turned over on its link, so that both roots of the link stand on their
    //  bisectors and no H is drawn there - an orientation IUPAC 2-Carb-5.5 allows for showing a linkage: it lies to the right of
    //  the big ring, no longer below its middle)
    molecule === "Azithromycin"
      ? {
          molecule,
          says: "its sugars to the right of and below the big ring",
          holds: (s) => [25, 38].every((o) => s.right(s.mid(sixRing(s, o)), s.mid(bigRing(s))) && s.above(s.mid(bigRing(s)), s.mid(sixRing(s, o)))),
        }
      : {
          molecule,
          says: "its cladinose to the right of and below the big ring, its desosamine to the right of it",
          holds: (s) =>
            s.right(s.mid(sixRing(s, 25)), s.mid(bigRing(s))) &&
            s.above(s.mid(bigRing(s)), s.mid(sixRing(s, 25))) &&
            s.right(s.mid(sixRing(s, 38)), s.mid(bigRing(s))),
        },
    {
      molecule,
      says: "each sugar's anomeric carbon toward the big ring",
      holds: (s) => {
        const c = s.mid(bigRing(s));
        const far = (p: { x: number; y: number }) => Math.hypot(p.x - c.x, p.y - c.y);
        return [
          [25, 20],
          [38, 33],
        ].every(([o, c1]) => far({ x: s.d.x[c1], y: s.d.y[c1] }) < far(s.mid(sixRing(s, o))));
      },
    },
  ]),

];

describe("sugars on a macrocycle as ruled today, on main's drawing", () => {
  it.each(statements.map((x) => [x.molecule, x.says, x] as const))("%s: %s", (_m, _says, x) => {
    expect(x.holds(seen(x.molecule)), x.notYet ?? "holds on main").toBe(!x.notYet);
  }, measured(4500));
});
