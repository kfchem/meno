/**
 * Which side an imine's N-H is on, and an oxime's, a hydrazone's, an amidine's groups, from a drawing into 3D and back: the H drawn where
 * it says a side, the side told by where the atoms lie - never by Meno's own reading of E and Z - and, where a drawing gives none, that
 * said of what was made (docs/WORKSPACE.md, *A drawing of a molecule in 3D*).
 */
import { describe, expect, it } from "vitest";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { openDoubleBonds } from "../../../../lib/layout/drawn";
import type { Molecule3D, Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { drawnSmiles } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { identityInputOf } from "./identityOf";
import { formulaOf, notKeptRows } from "./make3d";
import { drawnFromSmiles } from "./testdata/identityCases";

const NONE = { centres: [], doubles: [] };
type Pt = { x: number; y: number };

/** Whether `p` on `a` and `q` on `b` lie on one side of the line through `a` and `b`. */
const oneSide = (p: Pt, a: Pt, b: Pt, q: Pt): boolean => {
  const side = (r: Pt) => (b.x - a.x) * (r.y - a.y) - (b.y - a.y) * (r.x - a.x);
  expect(Math.min(Math.abs(side(p)), Math.abs(side(q)))).toBeGreaterThan(1e-3);
  return side(p) > 0 === side(q) > 0;
};

/** What a drawing with every hydrogen written gives of a C=N, in 3D: its atoms where they are drawn, the page turned in space - and seen in a mirror, or its atoms in the opposite order. */
function inSpace(m: Model, how: "as it is" | "in a mirror" | "renumbered"): Molecule3D {
  const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
  const scale = 1.4 / Math.hypot(m.atoms[0].x - m.atoms[1].x, m.atoms[0].y - m.atoms[1].y);
  const n = m.atoms.length;
  const at = new Map(m.atoms.map((a, i) => [a.id, how === "renumbered" ? n - 1 - i : i]));
  const atoms = m.atoms.map((a) => {
    const [x, y] = [(how === "in a mirror" ? -a.x : a.x) * scale, a.y * scale];
    return { el: a.el, x: x * c, y, z: x * s, ...(a.charge ? { charge: a.charge } : {}) };
  });
  return { id: 1, at: { x: 0, y: 0 }, atoms: how === "renumbered" ? atoms.reverse() : atoms, bonds: m.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order })) } as unknown as Molecule3D;
}

/** Each structure with all its hydrogens, both ways round, and the four atoms told by: a group on the C, the C, the N, what the N bears. */
const CASES: [string, [string, string], [number, number, number, number]][] = [
  ["ethanimine", ["C([H])([H])([H])/C([H])=N/[H]", "C([H])([H])([H])/C([H])=N\\[H]"], [0, 4, 6, 7]],
  ["butan-2-imine", ["C([H])([H])([H])/C(C([H])([H])C([H])([H])[H])=N/[H]", "C([H])([H])([H])/C(C([H])([H])C([H])([H])[H])=N\\[H]"], [0, 4, 12, 13]],
  ["ethanamidine", ["C([H])([H])([H])/C(N([H])[H])=N/[H]", "C([H])([H])([H])/C(N([H])[H])=N\\[H]"], [0, 4, 8, 9]],
  ["ethanimidic acid", ["C([H])([H])([H])/C(O[H])=N/[H]", "C([H])([H])([H])/C(O[H])=N\\[H]"], [0, 4, 7, 8]],
  ["N-methylethanamidine", ["C([H])([H])([H])/C(N([H])[H])=N/C([H])([H])[H]", "C([H])([H])([H])/C(N([H])[H])=N\\C([H])([H])[H]"], [0, 4, 8, 9]],
  ["an iminium ion", ["C([H])([H])([H])/C([H])=[N+]([H])/C([H])([H])[H]", "C([H])([H])([H])/C([H])=[N+]([H])\\C([H])([H])[H]"], [0, 4, 6, 8]],
  ["ethanal oxime", ["C([H])([H])([H])/C([H])=N/O[H]", "C([H])([H])([H])/C([H])=N\\O[H]"], [0, 4, 6, 7]],
  ["ethanal hydrazone", ["C([H])([H])([H])/C([H])=N/N([H])[H]", "C([H])([H])([H])/C([H])=N\\N([H])[H]"], [0, 4, 6, 7]],
];
const WAYS = ["as it is", "in a mirror", "renumbered"] as const;

describe("which side the groups of a C=N are on, from 3D", () => {
  for (const [name, both, told] of CASES)
    it(`${name}: both ways round, in a mirror and renumbered, drawn, copied and in a file`, async () => {
      for (const [k, smiles] of both.entries())
        for (const how of WAYS) {
          const m = inSpace(drawnFromSmiles(smiles), how);
          const { model, link } = await formulaOf(async () => null, m, 0);
          const place = (i: number) => (how === "renumbered" ? m.atoms.length - 1 - i : i);
          const told4 = (of: Model) => {
            const [p, c, n, q] = told.map((i) => of.atoms.find((a) => a.id === link[place(i)])!);
            return oneSide(p, c, n, q);
          };
          // (trans as it is written first, cis second: P/C=N/Q and P/C=N\Q)
          expect(told4(model), `${smiles} ${how}`).toBe(k === 1);
          expect(drawnSmiles(model)).toMatch(/[/\\]/);
          // (the file's own places, its atoms in the drawing's order)
          const file = editorModelOf((await processFileContent("a.mol", writeMolfile(model))).model) as Model;
          const [p, c, n, q] = told.map((i) => file.atoms[model.atoms.findIndex((a) => a.id === link[place(i)])]);
          expect(oneSide(p, c, n, q), `${smiles} ${how}, in a file`).toBe(k === 1);
        }
    });

  /** Ethanimine's atoms by textbook lengths and angles, as a file of coordinates alone has them: the H on N on the methyl's side, or not. */
  const ethanimine = (cis: boolean): Molecule3D => {
    const on = (r: number, deg: number, z = 0) => ({ x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180), z });
    const add = (p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }) => ({ x: p.x + q.x, y: p.y + q.y, z: p.z + q.z });
    const n = { x: 1.27, y: 0, z: 0 };
    const c = on(1.5, 120);
    const atoms = [
      { el: "C", ...c }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", ...n },
      { el: "H", ...add(n, on(1.02, cis ? 70 : -70)) }, { el: "H", ...on(1.09, 240) },
      { el: "H", ...add(c, on(1.09, 11)) }, { el: "H", ...add(c, on(0.51, 175, 0.96)) }, { el: "H", ...add(c, on(0.51, 175, -0.96)) },
    ];
    const bonds = [[0, 1], [1, 2], [2, 3], [1, 4], [0, 5], [0, 6], [0, 7]].map(([a1, a2]) => ({ a1, a2, order: 1 }));
    return { id: 1, at: { x: 0, y: 0 }, atoms, bonds } as unknown as Molecule3D;
  };
  it("a file of coordinates alone, its double bond found: the N-H's side with it", async () => {
    for (const cis of [false, true]) {
      const { model, ordersUnknown } = await formulaOf(async () => null, ethanimine(cis), 0);
      expect(ordersUnknown).toBe(false);
      expect(drawnSmiles(model)).toBe(cis ? "C/C=N\\[H]" : "C/C=N/[H]");
    }
  });

  it("keeps no H where it says nothing: two groups alike on the C, a CH2, a ring's own C=N", async () => {
    for (const smiles of ["C([H])([H])([H])C(C([H])([H])[H])=N[H]", "C([H])([H])=N[H]", "N(C(N([H])[H])=N[H])([H])[H]", "C1([H])([H])C([H])=NC([H])([H])C1([H])[H]"]) {
      const { model } = await formulaOf(async () => null, inSpace(drawnFromSmiles(smiles), "as it is"), 0);
      expect(model.atoms.filter((a) => a.el === "H"), smiles).toEqual([]);
    }
  });
});

describe("the side of a C=N that nobody gave", () => {
  const style = undefined;
  it("an N-H written with its H and no side is drawn with none, as another double bond is; with a side, as given", async () => {
    const said = async (smiles: string) => drawnSmiles(await structureFromSmiles(smiles, style));
    expect(await said("CC=N[H]")).toBe("CC=N[H]");
    expect(await said("NC(=N[H])c1ccccc1")).not.toMatch(/[/\\]/);
    expect(await said("C/C=N/[H]")).toBe("C/C=N/[H]");
    expect(await said("C/C=N\\[H]")).toBe("C/C=N\\[H]");
    // (an amidine whose N bears a carbon is not marked open, as before)
    const { input } = identityInputOf(drawnFromSmiles("CC(N)=NC"));
    expect(openDoubleBonds({ ...input, bonds: input.bonds.map(({ stereo: _s, ...b }) => b) } as Parameters<typeof openDoubleBonds>[0])).toEqual({ straight: [], either: [] });
  });

  it("is said of what is made in 3D, whatever was made; nothing where the drawing gives it, or there is none to give", () => {
    const rows = (smiles: string) => {
      const m = drawnFromSmiles(smiles);
      return notKeptRows({ frames: [m.atoms.flatMap((a) => [a.x, a.y, 0])] }, m, NONE).map((r) => `${r.label}: ${r.text}`);
    };
    const open = (at: string) => [`Stereo: cis or trans at ${at} (atom order) not given: this is one it can have`];
    expect(rows("CC=N")).toEqual(open("the double bond 2=3"));
    expect(rows("CC(CC)=N")).toEqual(open("the double bond 2=5"));
    expect(rows("NC(=N)c1ccccc1")).toEqual(open("the double bond 2=3"));
    expect(rows("CC(O)=N")).toEqual(open("the double bond 2=4"));
    for (const none of ["C/C=N/[H]", "C/C=N\\[H]", "C=N", "CC(C)=N", "NC(N)=N", "N=C1CCCCC1", "C/C=N/O", "C1CC=NC1"]) expect(rows(none), none).toEqual([]);
  });
});
