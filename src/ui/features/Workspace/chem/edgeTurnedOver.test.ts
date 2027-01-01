// The front edge of a ring bound face-on, drawn otherwise than Meno draws one, as it is turned over: at the ring's end, where it shows no face,
// it shows none after; drawn by hand with wedges, it is the edge it was, now behind, and no hashes are left in the ring; with hashes at the back, it is the edge
// they stand for, now in front; and two such rings
// bonded to each other have an edge each.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { editorModelOf, processFileContent } from "../utils/io";
import { forFlatReaders } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { linesToMiddles } from "./etaLines";
import { facesDrawn } from "./facesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";
import { CASES, CP, hands, pair } from "./testdata/planarChiral";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const over = (m: Model, axis: "vertical" | "horizontal") => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().turnOver(new Set(m.atoms.map((a) => a.id)), axis);
  return store.getState().model;
};
const drawn = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as Model;
const flat = (m: Model): Model => ({ ...m, atoms: m.atoms.map(({ z: _z, ...a }) => a) });
const inside = (ring: readonly number[]) => (b: Bond) => ring.includes(b.a) && ring.includes(b.b);
/** The bonds of `ring` drawn anew, each by what `as` gives it, with nothing of what it had. */
const edged = (m: Model, ring: readonly number[], as: (b: Bond) => Partial<Bond>): Model => ({
  ...m,
  bonds: m.bonds.map((b) => {
    if (!inside(ring)(b)) return b;
    const { display: _d, narrow: _n, ...rest } = b;
    return { ...rest, stereo: "none", ...as(b) };
  }),
});
/** The marks on the bonds of `ring`: its bold bonds, its wedges from the narrow end, and any wedge or hashes of a bond's own. */
const marks = (m: Model, ring: readonly number[]) =>
  m.bonds
    .filter(inside(ring))
    .flatMap((b) => [...(b.display === "bold" ? [`${Math.min(b.a, b.b)}=${Math.max(b.a, b.b)}`] : b.display ? [`${b.narrow}>${b.narrow === b.a ? b.b : b.a}`] : []), ...(b.stereo && b.stereo !== "none" ? [b.stereo] : [])])
    .sort()
    .join(" ");
const AXES = ["vertical", "horizontal"] as const;
const senseOf = (m: Model, ring: readonly number[]) => facesDrawn(m).find((f) => f.ring.includes(ring[0]))!.sense;

describe("the front edge of a ring on a metal, turned over", () => {
  const pages: { name: string; m: Model }[] = [];
  beforeAll(async () => {
    for (const [name, smiles] of CASES) {
      const m = await drawn(smiles);
      pages.push({ name, m }, { name: `${name}, no depth kept`, m: flat(m) });
    }
  }, 60_000);

  it("at the ring's end, one bold bond shows no face, and none turned over: it stays on its bond", () => {
    let ends = 0;
    for (const { name, m } of pages)
      for (const { ring } of facesDrawn(m))
        for (const bold of m.bonds.filter(inside(ring))) {
          const q = edged(m, ring, (b) => (b.id === bold.id ? { display: "bold" } : {}));
          const was = senseOf(q, ring);
          for (const axis of AXES) {
            const o = over(q, axis);
            // (as it was, face or none; where it shows one, the same: read of the ring as it lies, by its lowest atom)
            expect(hands(o), `${name}, ${bold.a}-${bold.b}`).toBe(hands(q));
            if (was != null) continue;
            ends++;
            expect(marks(o, ring)).toBe(marks(q, ring));
          }
        }
    expect(ends).toBeGreaterThan(50);
  }, 60_000);

  // (each compound its own test, and each way over: together they take minutes on a slow machine)
  let ends = 0;
  it.each(CASES.flatMap(([name]) => AXES.map((axis) => [name, axis] as const)))("at the ring's end, drawn by hand with wedges or hashes, shows none either, once and twice turned over: they stay on their bonds (%s, %s)", (one, axis) => {
    // (joined to the metal at its middle, and by a line to each of its atoms, where the depth alone shows a face)
    for (const { name, m } of pages.filter((p) => p.name === one || p.name === `${one}, no depth kept`).flatMap((p) => [p, ...(p.m.atoms.some((a) => a.z != null) ? [{ name: `${p.name}, by lines`, m: linesToMiddles(p.m) }] : [])]))
      for (const { ring } of facesDrawn(m))
        ring.forEach((_, k) => {
          const [p0, p1, p2, p3] = [0, 1, 2, 3].map((i) => ring[(k + i) % ring.length]);
          const from = (b: Bond, narrow: number, to: number): Partial<Bond> | null => ([b.a, b.b].includes(narrow) && [b.a, b.b].includes(to) ? { stereo: "up", narrow } : null);
          const back = (b: Bond, narrow: number, to: number): Partial<Bond> | null => (from(b, narrow, to) ? { stereo: "down", narrow } : null);
          const byHand: [string, (b: Bond) => Partial<Bond>][] = [
            ["two hashes, the bond between them plain", (b) => back(b, p0, p1) ?? back(b, p3, p2) ?? {}],
            ["one hash", (b) => back(b, p1, p2) ?? {}],
            ["two wedges, the bond between them plain", (b) => from(b, p0, p1) ?? from(b, p3, p2) ?? {}],
            ["three wedges", (b) => from(b, p0, p1) ?? from(b, p3, p2) ?? from(b, p1, p2) ?? {}],
            ["one wedge", (b) => from(b, p1, p2) ?? {}],
          ];
          for (const [how, as] of byHand) {
            const q = edged(m, ring, as);
            if (senseOf(q, ring) != null) continue;
            const o = over(q, axis);
            for (const x of [o, over(o, axis)]) {
              expect(senseOf(x, ring), `${name}, ${p1}-${p2}: ${how}`).toBeNull();
              expect(marks(x, ring), `${name}, ${p1}-${p2}: ${how}`).toBe(marks(q, ring));
              expect(smilesToCopy(x)).toEqual(smilesToCopy(q));
              // (the same compound: its edge is how the ring lies, and no configuration of an atom of it. Not asked of two such rings bonded
              //  to each other, whose bond is read as an axis)
              if (!/biferrocene/.test(name)) expect(identityOfDrawn(x).text, `${name}, ${p1}-${p2}: ${how}`).toBe(identityOfDrawn(q).text);
            }
            if (axis === AXES[0]) ends++;
          }
        });
  }, 120_000);
  it("at the ring's end, drawn by hand with wedges or hashes: more than 200 such edges were asked", () => {
    expect(ends).toBeGreaterThan(200);
  });

  it("at the ring's end, drawn by hand with wedges in a ring bound by a line to each atom, no depth kept, is the same compound turned over, and the one drawn with no edge: no atom of it is a centre by its ring's own wedge", async () => {
    const m = linesToMiddles(flat(await drawn(pair("Fe"))));
    const [{ ring }] = facesDrawn(m);
    let ends = 0;
    for (const b of m.bonds.filter(inside(ring))) {
      const q = edged(m, ring, (x) => (x.id === b.id ? { stereo: "up", narrow: b.a } : {}));
      if (senseOf(q, ring) != null) continue;
      ends++;
      for (const axis of AXES) {
        expect(identityOfDrawn(over(q, axis)).text).toBe(identityOfDrawn(q).text);
        expect(identityOfDrawn(q).text).toBe(identityOfDrawn(edged(m, ring, () => ({}))).text);
        expect(senseOf(over(q, axis), ring)).toBeNull();
      }
    }
    expect(ends).toBeGreaterThan(0);
  });

  it("drawn by hand with wedges, is Meno's own edge once turned over, the face the same, with no hashes left in the ring", () => {
    for (const { name, m } of pages)
      for (const { ring } of facesDrawn(m)) {
        const was = new Map(m.bonds.map((b) => [b.id, b]));
        const up = (b: Bond): Partial<Bond> => ({ stereo: "up", ...(was.get(b.id)!.narrow != null ? { narrow: was.get(b.id)!.narrow } : {}) });
        const byHand: [string, (b: Bond) => Partial<Bond>][] = [
          ["a wedge on each side of the bold bond", (b) => (was.get(b.id)!.display === "bold" ? { display: "bold" } : was.get(b.id)!.display ? up(b) : {})],
          ["wedges alone, the bond between them plain", (b) => (was.get(b.id)!.display === "wedge" ? up(b) : {})],
          ["wedges all along", (b) => (was.get(b.id)!.display ? up(b) : {})],
        ];
        for (const [how, as] of byHand) {
          const q = edged(m, ring, as);
          expect(senseOf(q, ring), `${name}: ${how}`).toBe(senseOf(m, ring));
          for (const axis of AXES) {
            const o = over(q, axis);
            expect(hands(o), `${name}: ${how}`).toBe(hands(m));
            expect(marks(o, ring), `${name}: ${how}`).toBe(marks(over(m, axis), ring));
            expect(marks(o, ring)).not.toMatch(/up|down/);
          }
        }
      }
  }, 60_000);

  it("2-methylferrocenecarbaldehyde, its edge drawn by hand, is written as the one of the two it is, and turned over too", async () => {
    // (the ring's C7 one way round from C3, the iron, then C4: `O=C[C@]12`, as worked out in olderSandwiches.test.ts)
    for (const [mark, other] of [["@", "@@"], ["@@", "@"]] as const) {
      const m = await drawn(pair("Fe", mark));
      const said = (x: Model) => smilesToCopy(x).smiles;
      const [ring] = facesDrawn(m).map((f) => f.ring);
      const q = edged(m, ring, (b) => {
        const own = m.bonds.find((x) => x.id === b.id)!;
        return own.display === "wedge" ? { stereo: "up", narrow: own.narrow } : own.display ? { display: own.display } : {};
      });
      const text = said(m);
      expect(text).toContain(`O=C[C${mark}]12`);
      for (const x of [q, ...AXES.map((axis) => over(q, axis)), ...AXES.map((axis) => over(over(q, axis), axis))]) expect(said(x)).toBe(text);
      expect(said(await drawn(pair("Fe", other)))).not.toBe(text);
    }
  });

  it("drawn by hand with hashes at the back, shows the same face as its edge in front does, and turned over is that edge, now in front", async () => {
    let drawnSo = 0;
    for (const { name, m } of pages.flatMap((p) => [p, { name: `${p.name}, by lines`, m: linesToMiddles(p.m) }]))
      for (const { ring } of facesDrawn(m)) {
        if (senseOf(m, ring) == null) continue;
        // (what is behind is what is in front once the page is turned over: Meno's own edge there, each of its wedges hashes here)
        const behind = new Map(over(m, "vertical").bonds.map((b) => [b.id, b]));
        const byHand: [string, (b: Bond) => Partial<Bond>][] = [
          ["a hash from each side, the bond between them plain", (b) => (behind.get(b.id)!.display === "wedge" ? { stereo: "down", narrow: behind.get(b.id)!.narrow } : {})],
          ["hashes all along", (b) => (behind.get(b.id)!.display ? { stereo: "down", narrow: behind.get(b.id)!.narrow ?? b.a } : {})],
        ];
        for (const [how, as] of byHand) {
          const q = edged(m, ring, as);
          drawnSo++;
          expect(senseOf(q, ring), `${name}: ${how}`).toBe(senseOf(m, ring));
          for (const axis of AXES) {
            const o = over(q, axis);
            expect(senseOf(o, ring), `${name}: ${how}`).toBe(senseOf(q, ring));
            expect(marks(o, ring), `${name}: ${how}`).toBe(marks(over(m, axis), ring));
            expect(smilesToCopy(o).smiles, `${name}: ${how}`).toBe(smilesToCopy(q).smiles);
          }
        }
      }
    expect(drawnSo).toBeGreaterThan(20);
    // (worked by hand: `O=C[C@]12`, as above - with hashes at the back alone, no depth kept, and through a file)
    for (const [mark, other] of [["@", "@@"], ["@@", "@"]] as const) {
      const m = flat(await drawn(pair("Fe", mark)));
      const [{ ring }] = facesDrawn(m);
      const behind = new Map(over(m, "vertical").bonds.map((b) => [b.id, b]));
      const q = edged(m, ring, (b) => (behind.get(b.id)!.display === "wedge" ? { stereo: "down", narrow: behind.get(b.id)!.narrow } : {}));
      for (const x of [q, over(q, "vertical"), over(over(q, "horizontal"), "horizontal")]) {
        expect(smilesToCopy(x).smiles).toContain(`O=C[C${mark}]12`);
        expect(smilesToCopy(x).smiles).not.toContain(`O=C[C${other}]12`);
      }
      const read = editorModelOf((await processFileContent("a.mol", writeMolfile(forFlatReaders(q), { title: "", version: "V3000" }))).model);
      expect(smilesToCopy(read).smiles).toBe(smilesToCopy(q).smiles);
    }
  }, 60_000);

  it("leaves a wedge on what is fused to the ring to state its centre", async () => {
    // (a methyl on the saturated ring of a tetrahydroindenyl, its centre stated by a wedge on that ring's own bond)
    for (const mark of ["@", "@@"]) {
      const m = await drawn(`C[C${mark}H]9CCC[C]12[CH]3[CH]4[CH]5[C]19[Fe]23451678${CP}`);
      const centre = m.atoms[1].id;
      const next = m.atoms[2].id;
      for (const stereo of ["up", "down"] as const) {
        const at = (b: Bond, id: number) => b.a === id || b.b === id;
        const wedged = (b: Bond): Bond => {
          const { display: _d, narrow: _n, ...rest } = b;
          return { ...rest, stereo: "none", ...(at(b, next) ? { stereo, narrow: centre } : {}) };
        };
        const q: Model = { ...m, bonds: m.bonds.map((b) => (at(b, centre) ? wedged(b) : b)) };
        const said = smilesToCopy(q).smiles;
        expect(said).toMatch(/C\[C@@?H\]/);
        for (const axis of AXES) expect(smilesToCopy(over(q, axis)).smiles).toBe(said);
        // (and is no edge of the ring's: one with none drawn has none turned over)
        const [{ ring }] = facesDrawn(m);
        for (const axis of AXES) expect(marks(over(edged(q, ring, () => ({})), axis), ring)).toBe("");
        // (nor kept as one of the ring's edge at its end)
        const atEnd = m.bonds.filter(inside(ring)).map((b) => edged(q, ring, (x) => (x.id === b.id ? { stereo: "up", narrow: b.a } : {}))).filter((x) => senseOf(x, ring) == null);
        expect(atEnd.length).toBeGreaterThan(0);
        for (const x of atEnd) for (const axis of AXES) expect(smilesToCopy(over(x, axis)).smiles).toBe(smilesToCopy(x).smiles);
      }
    }
  });

  it("of a ring bonded to another such ring is its own: its edge on the other side than its depth says, it is the same compound turned over", async () => {
    const m = pages.find((p) => /biferrocene/.test(p.name))!.m;
    for (const { ring } of facesDrawn(m)) {
      const depth = (id: number) => m.atoms.find((a) => a.id === id)!.z!;
      const far = m.bonds.filter(inside(ring)).reduce((p, b) => (depth(b.a) + depth(b.b) < depth(p.a) + depth(p.b) ? b : p));
      const q = edged(m, ring, (b) => (b.id === far.id ? { display: "bold" } : {}));
      expect(senseOf(q, ring)).toBe(-senseOf(m, ring)!);
      for (const axis of AXES) expect(hands(over(q, axis))).toBe(hands(q));
    }
  });
});
