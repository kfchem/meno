/**
 * A centre of a cage left open keeps its mark: cleaned up, drawn flat and back, *Draw flat* giving a flat drawing back beside it, a group
 * on it or an atom beside it changed; and an element changed that makes such a centre marks it (projections/shownByPlace, docs/EDITOR-2D.md
 * *Drawn in perspective*). Clean-up draws such a cage flat, the centres given on wedges and this one plain. Which centre is open is known from what is drawn: a methyl
 * put where no place has a word, or one of two methyls alike made an OH.
 */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp } from "../chem/cleanUp";
import { DRAWN_FLAT } from "../chem/cleanUpSaid";
import { drawnSmiles } from "../chem/drawnSmiles";
import { drawingOf, unsureOf } from "../chem/drawing";
import { identityOfDrawn } from "../chem/identityOf";
import { readStereo } from "../../../../lib/layout/drawn";
import { addStroke, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ringsOf } from "../utils/rings";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { flatsGivenBack } from "./flatAgain";
import { drawnFlatOn } from "./flatBeside";
import { chairsOn } from "./onRings";
import { measured } from "../../../../testing/timeouts";

const pageOf = (m: Model) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("Open", (d) => ({ ...d, model: m, nextId: 5000 }));
  return { doc, store, model: () => store.getState().model, get: () => store.getState(), clean: (o: Partial<CleanUpOptions> = {}) => cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, ...o }) };
};
const openIn = (m: Model) => m.atoms.flatMap((a) => (a.stereoCentre === false ? [a.id] : []));
const marks = (m: Model) => [...unsureOf(m).atoms].sort((p, q) => p - q);
const read = (m: Model) => {
  const d = drawingOf(m);
  return [...readStereo(d.atoms, d.bonds).tetra.keys()].map((i) => m.atoms[i].id);
};
const wedges = (m: Model) => m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length;
/** The cage of `smiles` with a methyl drawn from its atom `i` where no place has a word: there the centre is open. */
function openAt(smiles: string, i: number): { m: Model; at: number } {
  const cage = drawnFromSmiles(smiles);
  const c = cage.atoms[i];
  for (let deg = 0; deg < 360; deg += 5) {
    const m = addStroke({ ...emptyWorkspaceDocument(), model: cage, nextId: 1000 }, c.id, [{ x: c.x + 1.5 * Math.cos((deg * Math.PI) / 180), y: c.y + 1.5 * Math.sin((deg * Math.PI) / 180) }]).model;
    if (m.atoms[i].stereoCentre === false) return { m, at: c.id };
  }
  throw new Error("read everywhere");
}
const CAGES = [
  ["2,4-dimethylbicyclo[3.2.1]octane", "C[C@@H]1CC[C@@H]2CC[C@H]1C2", 3],
  ["2-methylnorbornane", "C1CC2CCC1C2", 0],
  ["a methylated cocaine", "COC(=O)[C@H]1[C@@H](OC(=O)C2=CC=CC=C2)C[C@@H]2CC[C@H]1N2C", 15],
] as const;

describe("a cage's open centre keeps its mark", () => {
  it.each(CAGES)("%s: cleaned up, drawn flat and back - open and marked, the centres given on wedges, the compound the same", async (_, smiles, i) => {
    const { m, at } = openAt(smiles, i);
    const is = identityOfDrawn(m).text;
    const page = pageOf(m);
    for (const options of [{}, {}, { perspective: "flat" as const }, {}]) {
      await page.clean(options);
      const now = page.model();
      expect([openIn(now), marks(now)]).toEqual([[at], [at]]);
      expect(read(now)).not.toContain(at);
      expect(identityOfDrawn(now).text).toBe(is);
      expect(wedges(now)).toBeGreaterThan(0);
    }
  }, measured(2_300));

  it("a wedge at it says it: cleaned up it is read, and marked no more; in the mirror image too", async () => {
    const { m, at } = openAt(CAGES[0][1], 3);
    for (const stereo of ["up", "down"] as const) {
      const page = pageOf({ ...m, bonds: m.bonds.map((b, k) => (k === m.bonds.length - 1 ? { ...b, stereo, narrow: at } : b)) });
      const said = drawnSmiles(page.model());
      await page.clean();
      expect([openIn(page.model()), marks(page.model()), read(page.model()).includes(at)]).toEqual([[], [], true]);
      expect(identityOfDrawn(page.model()).text).toBe(identityOfDrawn(drawnFromSmiles(said)).text);
    }
  });

  /** 4,4'-bi(cyclohexanol)s and a longer one of three rings, every ring drawn as a chair but the one named, the CHOH of each ring `on` open. */
  const chairs = (smiles: string, on: readonly number[], but?: number) => {
    const page = pageOf(drawnFromSmiles(smiles));
    const rings = ringsOf(page.model()).map((r) => r.ids).filter((r) => r.length === 6).sort((p, q) => Math.min(...p) - Math.min(...q));
    const asChair = (k: number) => {
      const made = chairsOn(page.model(), [rings[k]]);
      if (!made || "refused" in made) throw new Error("no chair");
      expect(page.get().drawAsChair(made)).toBeNull();
    };
    rings.forEach((_, k) => k !== but && asChair(k));
    const oxygens = new Set(page.model().atoms.flatMap((a) => (a.el === "O" ? [a.id] : [])));
    const at = on.flatMap((k) => rings[k].filter((id) => page.model().bonds.some((b) => (b.a === id && oxygens.has(b.b)) || (b.b === id && oxygens.has(b.a))))).sort((p, q) => p - q);
    page.doc.edit("open", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (at.includes(a.id) ? { ...a, stereoCentre: false } : a)) } }));
    expect(marks(page.model())).toEqual(at);
    return { page, rings, at, asChair };
  };
  const TWO = "O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1";
  const THREE = "O[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](CC1)[C@H]1CC[C@@H](O)CC1";

  it("on a chair another chair moved along, saved and opened between: Draw flat gives the drawing back with it", () => {
    const { page, rings, at, asChair } = chairs(THREE, [0, 2], 1);
    const before = page.model();
    asChair(1);
    // (one of the two chairs moved along to make room for the middle one's: each of its atoms remembers where it was, and what it said)
    expect(page.model().atoms.filter((a) => a.flatKept?.some((e) => e.was?.stereoCentre === false)).map((a) => at.includes(a.id))).toEqual([true]);
    const opened = pageOf({ atoms: [], bonds: [] });
    opened.get().openWorkspace(readWorkspace(workspaceText(page.get()))!, true);
    const back = flatsGivenBack(opened.model(), [rings[1]]);
    expect(back.rest).toEqual([]);
    opened.get().giveFlatBack(back.made!);
    expect([openIn(opened.model()), marks(opened.model())]).toEqual([at, at]);
    expect(opened.model()).toEqual(before);
  });

  it("on a chair cleaned up, and on either of two whose rings are laid flat in turn", async () => {
    const { page, rings, at } = chairs(TWO, [0]);
    await page.clean();
    expect([openIn(page.model()), marks(page.model())]).toEqual([at, at]);
    for (const ring of [1, 0]) {
      const p = pageOf(page.model());
      expect(await drawnFlatOn(p.store, [rings[ring]])).toBeNull();
      // (the ring laid flat; the other a chair as before)
      expect(p.model().atoms.filter((a) => rings[ring].includes(a.id) && a.z == null).length).toBeGreaterThanOrEqual(5);
      expect(openIn(p.model())).toEqual(at);
    }
  });

  it("on two chairs, the ring between them laid flat: one of them moved along, both open still", async () => {
    const { page, rings, at } = chairs(THREE, [0, 2]);
    expect(at).toHaveLength(2);
    expect(await drawnFlatOn(page.store, [rings[1]])).toBeNull();
    expect([openIn(page.model()), marks(page.model())]).toEqual([at, at]);
  });

  it("drawn flat, and its ring drawn as a chair again", async () => {
    const { page, rings, at } = chairs(TWO, [0]);
    await cleanUp(page.store, null, DRAWN_FLAT);
    expect(page.model().atoms.every((a) => a.z == null)).toBe(true);
    expect(openIn(page.model())).toEqual(at);
    const made = chairsOn(page.model(), [rings[0]]);
    expect(page.get().drawAsChair(made as Exclude<typeof made, null | { refused: string }>)).toBeNull();
    // (the tool draws an open centre's group on a wavy bond, which says so itself)
    expect(page.model().bonds.filter((b) => b.stereo === "wavy").map((b) => at.includes(b.a) || at.includes(b.b))).toEqual([true]);
    expect(read(page.model())).not.toContain(at[0]);
  });

  it("held under a label, and written out of it", async () => {
    // (the cage as the group of a label X on a carbon, bonded by the C the methyl there is on)
    const { m, at } = openAt(CAGES[0][1], 3);
    const by = m.atoms[0];
    const index = new Map(m.atoms.map((a, k) => [a.id, k]));
    const group = {
      atoms: m.atoms.map((a) => ({ el: a.el, x: a.x - by.x, y: a.y - by.y, ...(a.z != null ? { z: a.z } : {}), ...(a.stereoCentre != null ? { stereoCentre: a.stereoCentre } : {}) })),
      bonds: m.bonds.map((b) => ({ a1: index.get(b.a)!, a2: index.get(b.b)!, order: b.order })),
      attach: [0],
    };
    const d = expandAbbreviation({ ...emptyWorkspaceDocument(), model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "X" }, { id: 2, x: 1.5, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] } as Model, nextId: 4 }, 1, group as never);
    const open = openIn(d.model);
    expect(open).toHaveLength(1);
    expect(marks(d.model)).toEqual(open);
    expect(d.model.atoms.length).toBe(m.atoms.length + 1);
    // (and held under it as the drawing round it is cleaned up)
    const page = pageOf({ atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "Cage", abbrev: group }, { id: 2, x: 1.5, y: 0, r: 0.9, el: "C" }, { id: 4, x: 3, y: 0.2, r: 0.9, el: "C" }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }, { id: 5, a: 2, b: 4, order: 1 }] } as unknown as Model);
    await page.clean();
    const held = page.model().atoms.find((a) => a.id === 1)?.abbrev ?? page.model();
    expect(held.atoms.filter((a) => a.stereoCentre === false)).toHaveLength(1);
    expect(at).toBeGreaterThan(0);
  });
});

describe("an element or a group changed on a cage", () => {
  const change = (smiles: string, i: number, to: string) => {
    const cage = drawnFromSmiles(smiles);
    const page = pageOf(cage);
    page.get().writeLabel([cage.atoms[i].id], to);
    return { m: page.model(), ids: cage.atoms.map((a) => a.id), page };
  };
  // (the atom changed, what it is made, and the atom that is a centre then: it bears four unlike groups by hand)
  it.each([
    ["bornane, one of C7's two methyls an OH", "C[C@]12CC[C@H](CC1)C2(C)C", 8, "O", 7, 2],
    ["bornane, the other", "C[C@]12CC[C@H](CC1)C2(C)C", 9, "O", 7, 2],
    ["3,3-dimethyltropane, one methyl OMe", "CN1C2CCC1CC(C)(C)C2", 9, "OMe", 7, 2],
    ["2,2-difluoronorbornane, one F a Br", "FC1(F)CC2CCC1C2", 2, "Br", 1, 0],
    ["tropane, its N made C", "CN1C2CCC1CCC2", 1, "C", 1, 2],
  ] as const)("%s: the centre it makes is open and marked, and stays so cleaned up", async (_, smiles, i, to, at, given) => {
    const { m, ids, page } = change(smiles, i, to);
    expect([openIn(m), marks(m)]).toEqual([[ids[at]], [ids[at]]]);
    await page.clean();
    expect([openIn(page.model()), marks(page.model()), wedges(page.model())]).toEqual([[ids[at]], [ids[at]], given]);
  });

  it("marks nothing where no centre is made, and keeps what a centre says and what an open one does not", () => {
    // (3-methyltropane's methyl ethyl's; 7-methylnorbornane's an OH; bornane's C1 methyl, on a centre already)
    for (const [smiles, i, to] of [["CN1C2CCC1CCC2", 0, "O"], ["CC1C2CCC1CC2", 0, "O"], ["C[C@]12CC[C@H](CC1)C2(C)C", 0, "Cl"]] as const) {
      const { m } = change(smiles, i, to);
      expect([openIn(m), marks(m)], smiles).toEqual([[], []]);
      expect(m.atoms.map((a) => a.stereoCentre)).toEqual(drawnFromSmiles(smiles).atoms.map((a) => a.stereoCentre));
    }
    const { m, at } = openAt(CAGES[0][1], 3);
    const page = pageOf(m);
    for (const to of ["O", "OMe", "Ph", "CH3"]) {
      page.get().writeLabel([m.atoms[m.atoms.length - 1].id], to);
      expect([openIn(page.model()), marks(page.model())], to).toEqual([[at], [at]]);
    }
    // (a flat drawing has no such mark)
    const flat = drawnFromSmiles("CC1(C)CCCCC1F");
    const p = pageOf(flat);
    p.get().writeLabel([flat.atoms[0].id], "O");
    expect(openIn(p.model())).toEqual([]);
  });
});
