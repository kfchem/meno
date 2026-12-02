import { describe, expect, it } from "vitest";
import type { ChemClient, Conformers } from "../../../../lib/roles/client";
import type { Model } from "../store/types";
import { acrossOf, blocksOf, conformersOf } from "./make3d";

// A 3D structure made from a drawing is the compound drawn at its metals too (docs/WORKSPACE.md, *Donors across at a metal*): the
// drawing's donors across travel with the holds, and what comes back with other donors across - another compound - is set aside
// and said; nothing of it shown where none is left. A square-planar MA2B2 has two arrangements: cis and trans.

/** [PtCl2(NH3)2] drawn as the X: Cl upper left and lower right, the N on the other diagonal (trans) - or the Cl side by side (cis). */
function platin(form: "trans" | "cis", metal = "Pt", turn = 45): Model {
  const at = (deg: number) => ({ x: 1.5 * Math.cos((deg * Math.PI) / 180), y: 1.5 * Math.sin((deg * Math.PI) / 180) });
  const [cl1, cl2, n1, n2] = form === "trans" ? [turn + 90, turn - 90, turn, turn + 180] : [turn + 90, turn, turn + 180, turn - 90];
  return {
    atoms: [
      { id: 1, x: 0, y: 0, r: 0.9, el: metal },
      { id: 2, ...at(cl1), r: 0.9, el: "Cl" },
      { id: 3, ...at(cl2), r: 0.9, el: "Cl" },
      { id: 4, ...at(n1), r: 0.9, el: "N" },
      { id: 5, ...at(n2), r: 0.9, el: "N" },
    ],
    bonds: [2, 3, 4, 5].map((b, k) => ({ id: 10 + k, a: 1, b, order: 1 as const, stereo: "none" as const })),
  } as Model;
}

/** A frame of Pt at the origin, its two Cl and two N along the axes given (in that order). */
const AXIS: Record<string, number[]> = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0] };
const frameOf = (axes: string[]) => [0, 0, 0, ...axes.flatMap((a, k) => AXIS[a].map((v) => v * (k < 2 ? 2.22 : 1.94)))];
const TRANS = frameOf(["+x", "-x", "+y", "-y"]);
const CIS = frameOf(["+x", "+y", "-x", "-y"]);

function answer(frames: number[][], metal = "Pt"): Omit<Conformers, "chosen"> {
  return {
    atoms: [metal, "Cl", "Cl", "N", "N"].map((el) => ({ el, charge: 0 })),
    bonds: [1, 2, 3, 4].map((k) => ({ a1: 0, a2: k, order: 1 })),
    frames,
    energies: frames.map((_, k) => -0.1 + k * 1e-4),
    field: "UFF",
    how: [],
    cip: { atoms: {}, bonds: {} },
    smiles: "N[Pt](N)(Cl)Cl",
  } as unknown as Omit<Conformers, "chosen">;
}

const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
function plugin(frames: number[][], asked: Record<string, unknown>[] = [], metal = "Pt") {
  return { request: async (_op: string, args: Record<string, unknown>) => (asked.push(args), { isomers: [answer(frames, metal)] }) } as unknown as ChemClient;
}

describe("the donors across at a metal, as drawn, kept in 3D", () => {
  it("are read from the drawing by atom of its MOL block: the two Cl across, the two N across", () => {
    expect(acrossOf(blocksOf(platin("trans"), [1])[0])).toEqual([{ metal: 0, pairs: [[1, 2], [3, 4]] }]);
    expect(acrossOf(blocksOf(platin("cis"), [1])[0])).toEqual([{ metal: 0, pairs: [[1, 4], [2, 3]] }]);
  });

  it("go with the holds the plugin is asked with", async () => {
    const asked: Record<string, unknown>[] = [];
    const [block] = blocksOf(platin("trans"), [1]);
    await conformersOf(plugin([TRANS], asked), stereo, block, "one", {});
    expect(asked[0].holds).toMatchObject({ across: [{ metal: 0, pairs: [[1, 2], [3, 4]] }] });
  });

  it("drawn trans: a cis conformer is set aside and said in its row; the trans one shown", async () => {
    const [block] = blocksOf(platin("trans"), [1]);
    const [made] = await conformersOf(plugin([CIS, TRANS]), stereo, block, "one", {});
    expect(made.frames).toHaveLength(1);
    expect(made.how?.filter((r) => r.label === "Set aside")).toEqual([{ label: "Set aside", text: "1 of 2: other donors across at Pt1" }]);
  });

  it("a plugin that does not read them - one from before they were sent - is judged by the same check: what came back with other donors across set aside and said", async () => {
    // (the holds carry the pairs; the plugin answers as if they were not there, as a plugin that reads only the fields it knows does)
    const asked: Record<string, unknown>[] = [];
    const [block] = blocksOf(platin("trans"), [1]);
    const [made] = await conformersOf(plugin([CIS, TRANS, CIS], asked), stereo, block, "one", {});
    expect(asked[0].holds).toHaveProperty("across");
    expect(made.frames).toEqual([TRANS]);
    expect(made.how?.filter((r) => r.label === "Set aside")).toEqual([{ label: "Set aside", text: "2 of 3: other donors across at Pt1" }]);
  });

  it("drawn trans, and every one came back cis: nothing shown, and said where", async () => {
    const [block] = blocksOf(platin("trans"), [1]);
    await expect(conformersOf(plugin([CIS, CIS]), stereo, block, "one", {})).rejects.toThrow("every structure made of it came out with other donors across at Pt1");
  });

  it("drawn cis: cis conformers kept, whichever Cl lies across from whichever N", async () => {
    const [block] = blocksOf(platin("cis"), [1]);
    // (each Cl across from the N it is not drawn across from: one compound all the same)
    const otherWay = frameOf(["+x", "+y", "-y", "-x"]);
    for (const cis of [CIS, otherWay]) {
      const [made] = await conformersOf(plugin([cis, TRANS]), stereo, block, "one", {});
      expect(made.frames).toEqual([cis]);
      expect(made.how?.filter((r) => r.label === "Set aside")).toEqual([{ label: "Set aside", text: "1 of 2: other donors across at Pt1" }]);
    }
  });

  it("a metal drawn as an upright cross that the drawing does not make square planar: its arrangement not given, nothing set aside", async () => {
    const [block] = blocksOf(platin("trans", "Co", 0), [1]);
    expect(acrossOf(block)).toEqual([]);
    const [made] = await conformersOf(plugin([CIS, TRANS], [], "Co"), stereo, block, "one", {});
    expect(made.frames).toHaveLength(2);
  });
});
