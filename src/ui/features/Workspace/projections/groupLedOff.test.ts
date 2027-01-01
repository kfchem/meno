/**
 * A group of a projection or a cage led by hand to where it is near no one of its atom's places: its centre is open there, with the page's
 * mark, and never given the configuration of the place that happens to be nearer (docs/EDITOR-2D.md, *What a chair states*). Known answers:
 * each centre led round in steps of 4 degrees, at the group's own length, goes from one configuration to the other only through none.
 */
import { describe, expect, it } from "vitest";
import { readStereo, sameConfiguration } from "../../../../lib/layout/drawn";
import { drawingOf, unsureOf } from "../chem/drawing";
import { createWorkspaceDocument, emptyWorkspaceDocument, moveAtom } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairDrawing, seenPlaces } from "./chair";
import { haworthDrawing } from "./haworth";
import { measured } from "../../../../testing/timeouts";

const docOf = (model: Model) => ({ ...emptyWorkspaceDocument(), model, nextId: 9000 });
const centresOf = (m: Model) => {
  const d = drawingOf(m);
  return readStereo(d.atoms, d.bonds).tetra;
};
const stemOf = (m: Model, group: number) => {
  const b = m.bonds.find((x) => x.a === group || x.b === group)!;
  return m.atoms.findIndex((a) => a.id === (b.a === group ? b.b : b.a));
};
/** Where `group` is, turned about its ring atom to `deg` on the page, or by it. */
function ledTo(m: Model, group: number, deg: number, by = false) {
  const [c, g] = [m.atoms[stemOf(m, group)], m.atoms.find((a) => a.id === group)!];
  const t = (deg * Math.PI) / 180 + (by ? Math.atan2(g.y - c.y, g.x - c.x) : 0);
  const long = Math.hypot(g.x - c.x, g.y - c.y);
  return { x: c.x + long * Math.cos(t), y: c.y + long * Math.sin(t) };
}
const led = (m: Model, group: number, deg: number, by = false): Model => {
  const to = ledTo(m, group, deg, by);
  return moveAtom(docOf(m), group, to.x, to.y).model;
};
/** What the ring atom of `group` says in `now`: as in `was`, the other way, or nothing - marked or, wrongly, not. */
function says(now: Model, was: Model, group: number): "same" | "other" | "open" | "open, unmarked" {
  const i = stemOf(was, group);
  const [read, first] = [centresOf(now).get(i), centresOf(was).get(i)!];
  if (!read) return unsureOf(now).atoms.has(now.atoms[i].id) ? "open" : "open, unmarked";
  return sameConfiguration(read, first) ? "same" : "other";
}
/** The stretches of `group` led all the way round, from -180 degrees on: [what is said, from, to]. */
function round(m: Model, group: number): [string, number, number][] {
  const runs: [string, number, number][] = [];
  for (let deg = -180; deg < 180; deg += 4) {
    const s = says(led(m, group, deg), m, group);
    const last = runs[runs.length - 1];
    if (last?.[0] === s) last[2] = deg;
    else runs.push([s, deg, deg]);
  }
  return runs;
}
/** A ring of the tool's with groups at its atoms' places, their atoms 900 on. */
function ringWith(d: ReturnType<typeof chairDrawing>, puts: [at: number, place: string, el: string][]): Model {
  const [atoms, bonds]: [Atom[], Bond[]] = [[...d.atoms], [...d.bonds]];
  puts.forEach(([k, place, el], n) => {
    const p = seenPlaces(d, k).find((f) => f.free.kind === place)!.place;
    atoms.push({ id: 900 + n, el, r: 0.9, x: p.x, y: p.y } as Atom);
    bonds.push({ id: 950 + n, a: d.ring[k], b: 900 + n, order: 1 } as Bond);
  });
  return { atoms, bonds };
}
const chair = () => chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
const haworth = () => haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 1 });

describe("a group of a ring alone, led round its atom", () => {
  // (2-methylcyclohexanol's methyl, axial at 90 degrees, its atom's equatorial place at -165)
  it("a chair's: read about each of its two places, open and marked half way between them, on either side", () => {
    expect(round(ringWith(chair(), [[0, "axial", "C"], [1, "equatorial", "O"]]), 900)).toEqual([["other", -180, -52], ["open", -48, -28], ["same", -24, 128], ["open", 132, 152], ["other", 156, 176]]);
  });

  it("a Haworth ring's, up and down: open level with its atom on both sides, twelve degrees and no less either way", () => {
    const runs = round(ringWith(haworth(), [[1, "up", "C"], [2, "down", "O"]]), 900);
    expect(runs.map(([s]) => s)).toEqual(["open", "other", "open", "same", "open"]);
    expect(runs[2]).toEqual(["open", -12, 12]);
  });

  it("with another group at the atom's other place: led onto it or past it, open and marked, never taken for the two exchanged", () => {
    for (const k of [0, 1, 2]) {
      const runs = round(ringWith(chair(), [[k, "axial", "C"], [(k + 1) % 6, "equatorial", "O"], [k, "equatorial", "F"]]), 900);
      expect(new Set(runs.map(([s]) => s)), `${k}`).toEqual(new Set(["same", "open"]));
    }
    const runs = round(ringWith(haworth(), [[2, "up", "C"], [3, "down", "O"], [2, "down", "F"]]), 900);
    expect(new Set(runs.map(([s]) => s))).toEqual(new Set(["same", "open"]));
  });

  it("the mark says why, and is gone once the group is back", () => {
    const m = ringWith(chair(), [[0, "axial", "C"], [1, "equatorial", "O"]]);
    const c = m.atoms[0].id;
    const [between, inward] = [led(m, 900, 142), led(m, 900, -40)];
    expect(unsureOf(between).said.get(c)).toBe("No R or S: its bond is drawn between its two free positions.");
    expect(unsureOf(inward).said.get(c)).toBe(unsureOf(between).said.get(c));
    for (const x of [between, inward]) expect(says(led(x, 900, 90), m, 900)).toBe("same");
  });
});

/** Each named by its centre's group: the SMILES, the group's atom in it. */
const NORBORNEOL = ["exo-norborneol", "O[C@@H]1C[C@@H]2CC[C@H]1C2", 0] as const;
describe("a group of a cage, led round its atom", () => {
  it.each([
    ["2-methylbicyclo[3.2.1]octane, equatorial", "C[C@@H]1CC[C@@H]2CC[C@H]1C2", 0],
    ["the same, axial", "C[C@H]1CC[C@@H]2CC[C@H]1C2", 0],
    ["methyl ecgonine's OH", "COC(=O)[C@H]1[C@@H](O)C[C@@H]2CC[C@H]1N2C", 6],
  ] as const)("%s: read at both its places, axial and equatorial, and open between them on either side", (_, smiles, i) => {
    const m = drawnFromSmiles(smiles);
    const runs = round(m, m.atoms[i].id);
    const kinds = runs.map(([s]) => s).filter((s, k, all) => k > 0 || s !== all[all.length - 1]);
    expect([...kinds].sort()).toEqual(["open", "open", "other", "same"]);
    for (const [s, from, to] of runs) if (s === "open" && from > -180 && to < 176) expect(to - from).toBeGreaterThanOrEqual(20);
  }, measured(1_550));

  it.each([
    NORBORNEOL,
    ["borneol", "O[C@@H]1C[C@@H]2CC[C@@]1(C)C2(C)C", 0],
    ["isoborneol", "O[C@H]1C[C@@H]2CC[C@@]1(C)C2(C)C", 0],
    ["bicyclo[2.2.2]octenol", "O[C@@H]1C[C@H]2C=C[C@@H]1CC2", 0],
  ] as const)("%s, whose places have no word: it says what it said about its own place, and nothing anywhere else", (_, smiles, i) => {
    const m = drawnFromSmiles(smiles);
    const runs = round(m, m.atoms[i].id);
    expect(new Set(runs.map(([s]) => s))).toEqual(new Set(["same", "open"]));
    const [, from, to] = runs.find(([s]) => s === "same")!;
    expect(to - from).toBeGreaterThan(120);
  }, measured(1_100));

  it("moved as a selection: as it goes nothing is said, let go it is open; one step back; led on in small steps it never turns over", () => {
    const m = drawnFromSmiles(NORBORNEOL[1]);
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("Open", (d) => ({ ...d, ...docOf(m) }));
    const now = () => store.getState().model;
    const group = m.atoms[0].id;
    for (const deg of [30, 90, 180]) store.getState().moveAtoms([{ id: group, ...ledTo(m, group, deg, true) }], "drag");
    expect(now().atoms[1].stereoCentre).toBe(true);
    store.getState().settleMove("drag", [group]);
    expect([now().atoms[1].stereoCentre, says(now(), m, group)]).toEqual([false, "open"]);
    doc.undo();
    expect(now()).toEqual(m);
    const seen: string[] = [];
    for (let k = 1; k <= 36; k++) {
      store.getState().moveAtoms([{ id: group, ...ledTo(m, group, 5 * k, true) }], `press ${k}`);
      store.getState().settleMove(`press ${k}`, [group]);
      seen.push(says(now(), m, group));
    }
    expect(seen[0]).toBe("same");
    expect(seen).not.toContain("other");
    expect(seen[35]).toBe("open");
  });

  it("an atom of the cage itself led about: no centre is said to be shown by nothing for it", () => {
    const m = drawnFromSmiles(NORBORNEOL[1]);
    const c = m.atoms[2];
    for (let deg = 0; deg < 360; deg += 30) {
      const t = (deg * Math.PI) / 180;
      const now = moveAtom(docOf(m), c.id, c.x + 1.2 * Math.cos(t), c.y + 1.2 * Math.sin(t)).model;
      expect(now.atoms.map((a) => a.stereoCentre), `${deg}`).toEqual(m.atoms.map((a) => a.stereoCentre));
    }
  });

  it("nudged where Clean-up drew it, a degree either way, every group of cocaine, quinine, morphine and camphor's kin says what it said", () => {
    const opened: string[] = [];
    let led1 = 0;
    for (const smiles of ["COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C", "COc1ccc2nccc([C@@H](O)[C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)c2c1", "CN1CC[C@]23c4c5ccc(O)c4O[C@H]2[C@@H](O)C=C[C@H]3[C@H]1C5", "O[C@@H]1C[C@@H]2CC[C@@]1(C)C2(C)C", "O[C@@H]1C[C@@H]2CC[C@H]1C2", "CC1(C)[C@@H]2CC[C@]1(C)[C@@H](N)C2", "CC1=CC[C@H]2C[C@@H]1C2(C)C", "O[C@@H]1C2CC3CC1C[C@@](O)(C3)C2"]) {
      const m = drawnFromSmiles(smiles);
      const was = centresOf(m);
      m.atoms.forEach((c, i) => {
        if (!c.stereoCentre || !was.has(i)) return;
        for (const b of m.bonds.filter((x) => x.a === c.id || x.b === c.id)) {
          const g = b.a === c.id ? b.b : b.a;
          if (m.bonds.filter((x) => x.a === g || x.b === g).length > 1) continue;
          for (const deg of [-1, 1]) {
            led1++;
            const s = says(led(m, g, deg, true), m, g);
            if (s !== "same") opened.push(`${smiles} ${i} ${deg} ${s}`);
          }
        }
      });
    }
    expect(led1).toBeGreaterThan(8);
    expect(opened).toEqual([]);
  }, measured(2_200));
});
