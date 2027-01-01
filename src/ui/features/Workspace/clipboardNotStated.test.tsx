import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { drawnWritten, metalsWhy } from "./chem/drawnSmiles";
import { reactionForSmiles } from "./chem/reactionFile";
import { useClipboardActions } from "./clipboardActions";
import { readClipboard, writeClipboard } from "../../../lib/clipboard";
import { identityText, type IdentityInput } from "../../../lib/chem/identity";
import { smilesInput } from "../../../lib/layout/smilesInput";
import { useNotices } from "../../notices";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { measured } from "../../../testing/timeouts";

// Copy as SMILES on a drawing with a metal whose ligands are not stated (docs/EDITOR-2D.md, *Ligands not stated*) says why and
// writes nothing: the clipboard holds what it held. On one that states stereo a SMILES does not write, it copies the rest and says so.
// The hook mounted in a renderer that draws nothing, so that it runs as the page runs it.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

async function mounted() {
  const store = storeOf(createWorkspaceDocument());
  const said: string[] = [];
  const about: (readonly number[])[] = [];
  const out: { clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    out.clip = useClipboardActions(store, (m, at) => {
      said.push(m);
      if (at) about.push(at);
    });
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Probe />);
  });
  unmounts.push(() => act(async () => void root.unmount()));
  return { store, said, about, clip: out.clip! };
}

describe("Copy as SMILES on a metal whose ligands are not stated", () => {
  it("says why, naming the label as typed, and leaves the clipboard as it was", async () => {
    const { store, said, clip } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    const model = {
      atoms: [
        { id: 1, x: 0, y: 0, el: "C" },
        { id: 2, x: 1.5, y: 0, el: "LnPd" },
      ],
      bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    };
    store.setState({ model, fullModel: model, sel: { atoms: new Set([1, 2]), bonds: new Set([1]) } } as never);
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual(["Copy as SMILES: LnPd: its ligands are not stated."]);
    expect((await readClipboard(["text"]))?.text).toBe("CCO");
  });
});

describe("Copy as SMILES on a label whose formula does not say what holds its metals together", () => {
  const copied = async (atoms: { el: string; x: number }[]) => {
    const { store, said, clip } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    const model = { atoms: atoms.map((a, i) => ({ id: i + 1, y: 0, ...a })), bonds: [] };
    store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set() } } as never);
    await act(async () => void (await clip.copySmiles()));
    return { said, text: (await readClipboard(["text"]))?.text };
  };

  it("says so, and writes no compound in pieces in its place: Pd2(dba)3, alone and beside a compound", async () => {
    const why = "Copy as SMILES: the formula Pd2(dba)3 does not say which ligands hold its metals together.";
    expect(await copied([{ el: "Pd2(dba)3", x: 0 }])).toEqual({ said: [why], text: "CCO" });
    expect(await copied([{ el: "Br", x: 0 }, { el: "Pd2(dba)3", x: 6 }])).toEqual({ said: [why], text: "CCO" });
  });

  it("has none anywhere a drawing's SMILES is written, and why is said there; two such are named both", () => {
    const at = (id: number, el: string) => ({ id, el, x: 6 * id, y: 0, r: 0.9 });
    expect(drawnWritten({ atoms: [at(1, "Pd2(dba)3")], bonds: [] })).toMatchObject({ smiles: "", why: "the formula Pd2(dba)3 does not say which ligands hold its metals together" });
    expect(metalsWhy({ atoms: [at(1, "Pd2(dba)3"), at(2, "Pt2(dba)3"), at(3, "Pd2(dba)3")], bonds: [] })).toBe("the formulas Pd2(dba)3, Pt2(dba)3 do not say which ligands hold their metals together");
    expect(metalsWhy({ atoms: [at(1, "K2CO3"), at(2, "Pd"), at(3, "THF")], bonds: [] })).toBeNull();
  });

  it("writes one whose metals are held as is known: a Pd(PPh3)4, a dimer of one metal's halides", async () => {
    for (const el of ["Pd(PPh3)4", "[Ir(cod)Cl]2"]) {
      const { said, text } = await copied([{ el, x: 0 }]);
      expect(said.filter((s) => /does not say/.test(s)), el).toEqual([]);
      expect(text, el).toMatch(el === "Pd(PPh3)4" ? /Pd/ : /Ir.*Ir/);
      expect(text).not.toMatch(/\./);
    }
  }, measured(2_800));
});

describe("Copy as SMILES", () => {
  it("writes the text Meno writes of the drawing, the structures table's - Kekule, no plugin asked", async () => {
    const { store, said, clip } = await mounted();
    // (toluene: a ring of six carbons, alternating double bonds, and a methyl - written from the methyl, Kekule as drawn)
    const ring = Array.from({ length: 6 }, (_, k) => ({ id: k + 1, x: 1.5 * Math.cos((k * Math.PI) / 3), y: 1.5 * Math.sin((k * Math.PI) / 3), el: "C" }));
    const model = {
      atoms: [{ id: 7, x: 3, y: 0, el: "C" }, ...ring],
      bonds: [{ id: 10, a: 7, b: 1, order: 1 }, ...ring.map((a, k) => ({ id: 11 + k, a: a.id, b: ring[(k + 1) % 6].id, order: k % 2 ? 1 : 2 }))],
    };
    store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) } } as never);
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual([]);
    expect((await readClipboard(["text"]))?.text).toBe("CC1=CC=CC=C1");
  });

  it("says that the drawing states stereo a SMILES does not write, at the atoms it is at - and copies the rest", async () => {
    const { store, said, about, clip } = await mounted();
    const c = (id: number, x: number, y: number) => ({ id, x, y, el: "C" });
    const chosen = (model: { atoms: { id: number }[]; bonds: { id: number }[] }) => store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) } } as never);
    // (4-methylhexa-2,3-diene, its axis said by a wedge at its end: written - and, that end in an AND group, both hands, which a SMILES does not state)
    const allene = (stereo: object, group: object = {}) => ({
      atoms: [c(1, 0, 0), c(2, 1.3, 0.75), c(3, 2.6, 0.75), { ...c(4, 3.9, 0.75), ...group }, c(5, 5.2, 0), c(6, 5.2, 1.5), c(7, 6.5, 2.25)],
      bonds: [{ id: 10, a: 1, b: 2, order: 1 }, { id: 11, a: 2, b: 3, order: 2 }, { id: 12, a: 3, b: 4, order: 2 }, { id: 13, a: 4, b: 5, order: 1, ...stereo }, { id: 14, a: 4, b: 6, order: 1 }, { id: 15, a: 6, b: 7, order: 1 }],
    });
    chosen(allene({ stereo: "up", narrow: 4 }));
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual([]);
    expect((await readClipboard(["text"]))?.text).toBe("CC=[C@@]=C(C)CC");
    chosen(allene({ stereo: "up", narrow: 4 }, { stereoGroup: { kind: "and", n: 1 } }));
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual(["Copy as SMILES: stereo drawn, not written here."]);
    expect(about).toEqual([[2, 3, 4]]);
    expect((await readClipboard(["text"]))?.text).toBe("CC=C=C(C)CC");
    // (drawn with no wedge, and with a wavy bond - its hand not known - it states none: nothing said)
    for (const stereo of [{}, { stereo: "wavy" }]) {
      chosen(allene(stereo));
      await act(async () => void (await clip.copySmiles()));
    }
    expect(said).toHaveLength(1);
  });

  it("says why a bond to the middle of a ring that no metal is on has no SMILES, alone and in a reaction, and copies nothing", async () => {
    const { store, said, clip } = await mounted();
    const ring = [0, 1, 2, 3, 4].map((k) => ({ id: k + 1, el: "C", x: Math.cos((2 * Math.PI * k) / 5), y: Math.sin((2 * Math.PI * k) / 5) }));
    const model = {
      atoms: [...ring, { id: 6, el: "*", x: 0, y: 0 }, { id: 7, el: "O", x: 0, y: 3 }, { id: 8, el: "C", x: 12, y: 0 }, { id: 9, el: "O", x: 13.5, y: 0 }],
      bonds: [...ring.map((a, k) => ({ id: 10 + k, a: a.id, b: (a.id % 5) + 1, order: k % 2 ? 2 : 1 })), { id: 20, a: 6, b: 7, order: 1, endpoints: [1, 2, 3, 4, 5], attach: "all" }, { id: 21, a: 8, b: 9, order: 1 }],
    };
    const why = "Copy as SMILES: a bond to the middle of several atoms has a SMILES only where a metal is bound to all of them.";
    const before = (await readClipboard(["text"]))?.text;
    store.setState({ model, fullModel: model, sel: { atoms: new Set([1, 2, 3, 4, 5, 6, 7]), bonds: new Set() } } as never);
    await act(async () => void (await clip.copySmiles()));
    expect(said).toEqual([why]);
    expect(reactionForSmiles({ ...model, arrows: [{ id: 30, x: 6, y: 0, angle: 0, length: 5 }] } as never)).toEqual({ why: why.slice("Copy as SMILES: ".length, -1) });
    expect((await readClipboard(["text"]))?.text).toBe(before);
  });

  it("copies the N of 1-chloro-2-methylaziridine with its configuration, whichever atom was drawn first, and says nothing", async () => {
    const { store, said, clip } = await mounted();
    // (its ring in the page, the Cl and the methyl on wedges toward the reader: on one side)
    const atoms = [
      { id: 1, x: 0, y: 0, el: "N" },
      { id: 2, x: 1.5, y: 0, el: "C" },
      { id: 3, x: 0.75, y: 1.3, el: "C" },
      { id: 4, x: -1.3, y: -0.75, el: "Cl" },
      { id: 5, x: 2.8, y: -0.75, el: "C" },
    ];
    const bonds = [
      { id: 10, a: 1, b: 2, order: 1 },
      { id: 11, a: 2, b: 3, order: 1 },
      { id: 12, a: 3, b: 1, order: 1 },
      { id: 13, a: 1, b: 4, order: 1, stereo: "up", narrow: 1 },
      { id: 14, a: 2, b: 5, order: 1, stereo: "up", narrow: 2 },
    ];
    const read = new Set<string>();
    for (let k = 0; k < atoms.length; k++) {
      const model = { atoms: [...atoms.slice(k), ...atoms.slice(0, k)], bonds: [...bonds.slice(k), ...bonds.slice(0, k)] };
      store.setState({ model, fullModel: model, sel: { atoms: new Set(atoms.map((a) => a.id)), bonds: new Set(bonds.map((b) => b.id)) } } as never);
      await act(async () => void (await clip.copySmiles()));
      const text = (await readClipboard(["text"]))!.text!;
      expect(text).toMatch(/\[N@@?\]/);
      read.add(identityText(smilesInput(text) as IdentityInput));
    }
    expect(said).toEqual([]);
    // (by hand, the H at C2 and the lone pair away from the reader. From the methyl: H, C3, N run anticlockwise, @; from C2: the lone
    //  pair, Cl, C3 run clockwise, @@)
    expect([...read]).toEqual([identityText(smilesInput("C[C@H]1[N@@](Cl)C1") as IdentityInput)]);
  });

  it("copies an iron bonded to the middle of a ring, and says that a bond to some one of its atoms has no SMILES, the clipboard as it was", async () => {
    const { store, said, clip } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    // (an iron bonded to the middle of a five-membered ring of carbons, as a ferrocene's half is drawn)
    const ring = Array.from({ length: 5 }, (_, k) => ({ id: 10 + k, x: Math.cos((k * 2 * Math.PI) / 5), y: 2 + Math.sin((k * 2 * Math.PI) / 5), el: "C" }));
    const model = {
      atoms: [{ id: 1, x: 0, y: 0, el: "Fe" }, { id: 2, x: 0, y: 2, el: "*" }, ...ring],
      bonds: [{ id: 30, a: 1, b: 2, order: 1, coordination: true, endpoints: ring.map((a) => a.id), attach: "all" }, ...ring.map((a, k) => ({ id: 20 + k, a: a.id, b: ring[(k + 1) % 5].id, order: 1 }))],
    };
    const copied = async (attach: string) => {
      const of = { ...model, bonds: model.bonds.map((b) => ("endpoints" in b ? { ...b, attach } : b)) };
      store.setState({ model: of, fullModel: of, sel: { atoms: new Set(of.atoms.map((a) => a.id)), bonds: new Set(of.bonds.map((b) => b.id)) } } as never);
      await act(async () => void (await clip.copySmiles()));
      return (await readClipboard(["text"]))?.text;
    };
    expect(await copied("any")).toBe("CCO");
    expect(said).toEqual(["Copy as SMILES: a bond to the middle of several atoms has a SMILES only where a metal is bound to all of them."]);
    // (C5H5Fe, the iron bonded to each of the five)
    const text = (await copied("all"))!;
    expect(said).toHaveLength(1);
    expect([text.match(/Fe/g)?.length, text.match(/C/g)?.length, /[*.]/.test(text)]).toEqual([1, 5, false]);
  });

  it("writes the ring atom by atom where its front edge and its groups say which face the metal is on, each hand its own", async () => {
    const { store, said, clip } = await mounted();
    // (a ring with CHO and CH3 side by side on it, seen from a little above, its iron below: C5-C6 in front)
    const atoms = [[-1.7, 3.4, "O"], [-0.1, 2.5, "C"], [-0.1, 1.7, "C"], [-1.6, 1.3, "C"], [-1, 0.6, "C"], [0.8, 0.6, "C"], [1.3, 1.3, "C"], [3.1, 1.5, "C"], [-0.1, -0.7, "Fe"], [-0.1, 1.1, "*"]].map(([x, y, el], i) => ({ id: i + 1, x: x as number, y: y as number, el: el as string }));
    const bonds = [
      { id: 20, a: 1, b: 2, order: 2 },
      { id: 21, a: 2, b: 3, order: 1 },
      { id: 22, a: 3, b: 4, order: 1 },
      { id: 23, a: 4, b: 5, order: 1, display: "wedge", narrow: 4 },
      { id: 24, a: 5, b: 6, order: 1, display: "bold" },
      { id: 25, a: 6, b: 7, order: 1, display: "wedge", narrow: 7 },
      { id: 26, a: 7, b: 3, order: 1 },
      { id: 27, a: 7, b: 8, order: 1 },
      { id: 28, a: 9, b: 10, order: 1, coordination: true, endpoints: [3, 4, 5, 6, 7], attach: "all" },
    ];
    const copied: (string | undefined)[] = [];
    for (const way of [1, -1]) {
      const model = { atoms: atoms.map((a) => ({ ...a, x: way * a.x })), bonds };
      store.setState({ model, fullModel: model, sel: { atoms: new Set(atoms.map((a) => a.id)), bonds: new Set(bonds.map((b) => b.id)) } } as never);
      await act(async () => void (await clip.copySmiles()));
      copied.push((await readClipboard(["text"]))?.text);
    }
    expect(said).toEqual([]);
    expect(copied).toEqual(["O=C[C@]12[C@@H]3[C@@H]4[C@@H]5[C@@]1(C)[Fe]2345", "O=C[C@@]12[C@H]3[C@H]4[C@H]5[C@]1(C)[Fe]2345"]);
  });
});

describe("Copy of a quadruple bond", () => {
  it("says that another program may show a triple one, as a file saved does; nothing of a triple bond, nor of a copy as SMILES", async () => {
    const { store, clip } = await mounted();
    const saidOf = async (smiles: string, how: "copy" | "copySmiles") => {
      useNotices.setState({ notices: [] });
      const model = drawnFromSmiles(smiles);
      store.setState({ model, fullModel: model, sel: { atoms: new Set(model.atoms.map((a) => a.id)), bonds: new Set(model.bonds.map((b) => b.id)) } } as never);
      await act(async () => void (await clip[how]()));
      return useNotices.getState().notices.map((n) => `${n.title}: ${n.text}`);
    };
    expect(await saidOf("Cl[Mo]$[Mo]Cl", "copy")).toEqual(["Quadruple bond in the copy: Pasted in Meno, the bond is quadruple as here. Another program may show a triple bond."]);
    expect(await saidOf("Cl[Mo]#[Mo]Cl", "copy")).toEqual([]);
    expect(await saidOf("Cl[Mo]$[Mo]Cl", "copySmiles")).toEqual([]);
  });
});
