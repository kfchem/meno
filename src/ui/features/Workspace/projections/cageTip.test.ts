import { afterEach, describe, expect, it, vi } from "vitest";
import molecules from "../../../../../scripts/layout/molecules.json";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { cageFits } from "../../../../lib/chem/perception/projection/cageFit";
import { freeOfCage } from "../../../../lib/chem/perception/projection/cageWords";
import { sixRingDrawn } from "../../../../lib/chem/perception/projection/recognise";
import { freeCorners } from "../../../../lib/chem/perception/stereo/senses";
import { fitsRead, groupDepths as groupDepthsBy, readStereo } from "../../../../lib/chem/perception/stereo/from2d";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import { groupDepths, readStereo as readStereoOfLayout } from "../../../../lib/layout/drawn";
import { AGAIN_MS } from "../../../../lib/work/keptWorker";
import { measured } from "../../../../testing/timeouts";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { startStroke, strokeTarget } from "../utils/stroke";
import { cageWord } from "./cageTip";
import { chairDrawing } from "./chair";

// What the pointer's tip says as a bond is led out of an atom of a cage as Meno draws it from a SMILES (docs/EDITOR-2D.md, *Projections*).
// The known answers are the textbooks': which rings are chairs (lib/chem/perception/projection/cageWords.test.ts), and in the tropanes, tropine's
// OH axial on the piperidine ring and pseudotropine's equatorial, cocaine's ester axial and its benzoate equatorial; the three OHs of
// levoglucosan, whose anhydro bridge holds the ring as the other chair, axial. Atoms by id: the SMILES's atom k is id k + 1.

const withAt = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const toward = (deg: number, from: { x: number; y: number }, length = 1.1 * L) => ({ x: from.x + length * Math.cos((deg * Math.PI) / 180), y: from.y + length * Math.sin((deg * Math.PI) / 180) });

/** Everything the tip says as a bond is led all round atom `id`, on the grid and freely, in alphabetical order. */
function saidRound(m: Model, id: number): string[] {
  const said = new Set<string>();
  for (const free of [false, true])
    for (let deg = 0; deg < 360; deg += 5) said.add(strokeTarget(m, { ...startStroke("bond", id), free }, toward(deg, withAt(m, id)), L)!.position || "nothing");
  return [...said].sort();
}

/** The word for a bond led from `atom` to where the group bonded there by `group` is drawn, once the group is off. */
function saidOf(m: Model, atom: number, group: number): string | null {
  const off = new Set([group]);
  for (let before = 0; before !== off.size; ) {
    before = off.size;
    for (const b of m.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) if (off.has(p) && q !== atom) off.add(q);
  }
  const bare = { atoms: m.atoms.filter((a) => !off.has(a.id)), bonds: m.bonds.filter((b) => !off.has(b.a) && !off.has(b.b)) };
  return cageWord(bare, atom, withAt(m, group));
}

const ADAMANTANE = "C1C2CC3CC1CC(C2)C3";
const SCOPOLAMINE = "CN1[C@@H]2CC(C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)C4=CC=CC=C4";
const HOMOADAMANTANE = "C1CC2CC3CC1CC(C2)C3";
const COCAINE = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC";

describe("the tip of a bond led out of a cage's atom", () => {
  it("adamantane: equatorial out of a CH of the lying chair, whichever way it is led; nothing out of the top CH, on the ring drawn flat at the back, nor out of a CH2", () => {
    const m = drawnFromSmiles(ADAMANTANE);
    // (each of its four rings by its corners, as a chemist sees them)
    const forms = ([[1, 2, 3, 4, 5, 6], [1, 2, 9, 8, 7, 6], [2, 3, 4, 10, 8, 9], [4, 5, 6, 7, 8, 10]]).map((ring) => sixRingDrawn(ring.map((id) => withAt(m, id))));
    expect(forms).toEqual(["flat", "lying chair", "upright chair", "flat"]);
    expect(Math.max(...m.atoms.map((a) => a.y))).toBe(withAt(m, 4).y);
    for (const ch of [2, 6, 8]) expect(saidRound(m, ch)).toEqual(["equatorial"]);
    expect(saidRound(m, 4)).toEqual(["nothing"]);
    for (const ch2 of [1, 3, 5, 7, 9, 10]) expect(saidRound(m, ch2)).toEqual(["nothing"]);
  }, measured(520));

  it("homoadamantane: both words at the lying chair's CH2s, equatorial at its CHs; nothing at the three atoms of the ring drawn flat behind it that are not on the chair", () => {
    const m = drawnFromSmiles(HOMOADAMANTANE);
    // (by id: 3, 5, 9 the CHs of the lying chair, 4 and 10 its CH2s, 11 the CH2 both rings share; 6, 7, 8 the rest of the ring drawn flat, 1 and 2 the bridge)
    const ring = (of: number[]) => sixRingDrawn(of.map((id) => withAt(m, id)));
    expect([ring([3, 4, 5, 11, 9, 10]), ring([5, 6, 7, 8, 9, 11])]).toEqual(["lying chair", "flat"]);
    for (const ch2 of [4, 10]) expect(saidRound(m, ch2)).toEqual(expect.arrayContaining(["axial", "equatorial"]));
    for (const ch of [3, 5, 9]) expect(saidRound(m, ch)).toEqual(["equatorial"]);
    for (const none of [6, 7, 8, 11, 1, 2]) expect(saidRound(m, none)).toEqual(["nothing"]);
  }, measured(880));

  it("nothing out of any atom of bicyclo[2.2.2]octane, norbornane, twistane or cubane", () => {
    for (const smiles of ["C1CC2CCC1CC2", "C1CC2CCC1C2", "C1CC2CC3CCC2CC13", "C12C3C4C1C5C2C3C45"]) {
      const m = drawnFromSmiles(smiles);
      expect(m.atoms.every((a) => a.z != null)).toBe(true);
      for (const a of m.atoms) expect(saidRound(m, a.id)).toEqual(["nothing"]);
    }
  }, measured(880));

  it("bicyclo[3.2.1]octane: the chair's CH2s have both words, its bridgeheads equatorial, the two-carbon bridge none", () => {
    // (by id: 3 and 6 the bridgeheads; 2, 1, 7 the three-carbon bridge, 4 and 5 the two-carbon one, 8 the one-carbon one)
    const m = drawnFromSmiles("C1CC2CCC(C1)C2");
    for (const ch2 of [1, 2, 7, 8]) expect(saidRound(m, ch2)).toEqual(expect.arrayContaining(["axial", "equatorial"]));
    for (const bridgehead of [3, 6]) expect(saidRound(m, bridgehead)).toEqual(["equatorial"]);
    for (const bridge of [4, 5]) expect(saidRound(m, bridge)).toEqual(["nothing"]);
  });

  it("the tropanes and levoglucosan: each group's place as it is known", () => {
    expect(saidOf(drawnFromSmiles("CN1[C@@H]2CC[C@H]1C[C@@H](O)C2"), 8, 9)).toBe("axial");
    expect(saidOf(drawnFromSmiles("CN1[C@@H]2CC[C@H]1C[C@H](O)C2"), 8, 9)).toBe("equatorial");
    const cocaine = drawnFromSmiles(COCAINE);
    expect(saidOf(cocaine, 7, 19)).toBe("axial");
    expect(saidOf(cocaine, 8, 10)).toBe("equatorial");
    // (levoglucosan's third OH, on C4, is drawn towards the other place with a wedge stating its configuration: nothing is said there)
    const levoglucosan = drawnFromSmiles("O2C[C@H]1O[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O");
    for (const [c, o] of [[6, 7], [8, 9]]) expect(saidOf(levoglucosan, c, o)).toBe("axial");
    expect(levoglucosan.bonds.some((b) => b.stereo && b.narrow === 10)).toBe(true);
    expect(saidOf(levoglucosan, 10, 11)).toBe("");
  }, measured(1520));

  it("the adamantanols: nothing at 1-adamantanol's OH, drawn at the top of the ring that looks flat, nor at 2-adamantanol's", () => {
    expect(saidOf(drawnFromSmiles("OC12CC3CC(C1)CC(C3)C2"), 2, 1)).toBe("");
    expect(saidOf(drawnFromSmiles("OC1C2CC3CC(C2)CC1C3"), 2, 1)).toBe("");
  }, measured(720));

  it("nothing where the bond ends on an atom, nor for the bonds drawn on from the first", () => {
    const m = drawnFromSmiles(ADAMANTANE);
    const [ch, on] = [withAt(m, 2), withAt(m, 6)];
    const joined = strokeTarget(m, startStroke("bond", 2), on, L)!;
    expect(joined.atomId).toBe(6);
    expect(joined.position).toBeUndefined();
    const second = strokeTarget(m, { ...startStroke("bond", 2), nodes: [{ x: ch.x + 40, y: ch.y }] }, { x: ch.x + 42, y: ch.y }, L)!;
    expect(second.position).toBeUndefined();
    // (nor out of a cage's atom the stroke came to: the bond it came by is not in the drawing yet, and holds a place)
    const through = strokeTarget(m, { ...startStroke("bond", 1), nodes: [{ x: on.x, y: on.y, atomId: 6 }] }, toward(30, on), L)!;
    expect(through.tip).toMatchObject({ x: on.x, y: on.y });
    expect(through.position).toBeUndefined();
  });

  it("no cage in perspective: the same compound flat, a decalin, a lone chair, or a chair with a bridge drawn by hand - left to the picture", () => {
    const m = drawnFromSmiles(ADAMANTANE);
    const flat = { atoms: m.atoms.map(({ z: _z, ...a }) => a), bonds: m.bonds };
    for (const a of flat.atoms) expect(cageWord(flat, a.id, toward(30, a))).toBeNull();
    const c = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
    for (const a of c.atoms) expect(cageWord(c, a.id, toward(30, a))).toBeNull();
    const bridged = {
      atoms: [...c.atoms, { id: 50, el: "C", x: 0, y: 3, r: 0.9 }],
      bonds: [...c.bonds, { id: 51, a: c.ring[0], b: 50, order: 1 as const }, { id: 52, a: 50, b: c.ring[2], order: 1 as const }],
    };
    for (const a of bridged.atoms) expect(cageWord(bridged, a.id, toward(30, a))).toBeNull();
  });
});

describe("the solid the tip speaks from is the one the drawing is read by", () => {
  it("a ring closed by hand over the cage leaves both as they were: the depth of every group, by the core's fit and by the layout's", () => {
    const drawn = drawnFromSmiles(COCAINE);
    const inCage = cageFits(drawingOf(drawn).atoms, drawingOf(drawn).bonds);
    const m: Model = { ...drawn, atoms: drawn.atoms.map(({ z, ...a }, i) => (inCage.has(i) ? { ...a, z } : a)) };
    // (an O on the two CH2 of the bridge of two)
    const [p, q] = [withAt(m, 4), withAt(m, 5)];
    const closed: Model = {
      atoms: [...m.atoms, { id: 900, el: "O", r: 0.9, x: (p.x + q.x) / 2 + (p.y - q.y), y: (p.y + q.y) / 2 + (q.x - p.x) }],
      bonds: [...m.bonds, { id: 901, a: p.id, b: 900, order: 1 }, { id: 902, a: 900, b: q.id, order: 1 }],
    };
    const d = drawingOf(closed);
    const was = drawingOf(m);
    const theirs = groupDepths(was.atoms, was.bonds);
    expect(theirs.size).toBeGreaterThan(10);
    expect([...groupDepths(d.atoms, d.bonds)]).toEqual([...theirs]);
    expect([...groupDepthsBy(d.atoms, d.bonds, cageFits)]).toEqual([...theirs]);
  }, measured(400));

  it("the core's fit gives every group of a cage the depth the layout's reader gives it, to the last digit", () => {
    const names = ["Cocaine", "Morphine", "Tetrodotoxin", "Quinine", "Artemisinin", "Camphor"];
    // (scopolamine: two halves alike but for the centres held, which tell their atoms apart)
    const scopolamine = { name: "Scopolamine", smiles: SCOPOLAMINE };
    for (const { name, smiles } of [...(molecules.molecules as { name: string; smiles: string }[]).filter((x) => names.includes(x.name)), scopolamine]) {
      const m = drawnFromSmiles(smiles);
      const { atoms: drawn, bonds } = drawingOf(m);
      // (each group as one just drawn by hand: with no depth of its own)
      const inCage = cageFits(drawn, bonds);
      const atoms = drawn.map(({ z, ...a }, i) => (inCage.has(i) ? { ...a, z } : a));
      const theirs = groupDepths(atoms, bonds);
      expect(theirs.size, name).toBeGreaterThan(0);
      expect([...groupDepthsBy(atoms, bonds, cageFits)], name).toEqual([...theirs]);
      expect([...readStereo(atoms, bonds, cageFits).tetra], name).toEqual([...readStereoOfLayout(atoms, bonds).tetra]);
    }
  }, measured(1500));

  it("a bond laid down where the tip said so is given the depth of that very place", () => {
    let asked = 0;
    for (const smiles of [ADAMANTANE, "C1CC2CCC(C1)C2", COCAINE, "C1CC2CCCC(C1)C2", "O2C[C@H]1O[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O"]) {
      const m = drawnFromSmiles(smiles);
      const d = drawingOf(m);
      const [fits, free] = [fitsRead(d.atoms, d.bonds, cageFits), freeOfCage(d.atoms, d.bonds)];
      for (const [i, { places }] of free) {
        const a = m.atoms[i];
        const fit = fits.get(i)!.drawn!;
        const at = fit.solid.get(i)!;
        const inCage = d.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])).filter((n) => fit.solid.has(n));
        const corners = freeCorners(inCage.map((n) => { const p = fit.solid.get(n)!; const v = [p[0] - at[0], p[1] - at[1], p[2] - at[2]]; const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }));
        for (let deg = 0; deg < 360 && places.some((p) => p.word); deg += 40) {
          const t = strokeTarget(m, { ...startStroke("bond", a.id), free: true }, toward(deg, a), L)!;
          if (!t.position || t.atomId != null) continue;
          const led = drawingOf({ atoms: [...m.atoms, { id: 900, el: "C", r: 0.9, x: t.end.x, y: t.end.y }], bonds: [...m.bonds, { id: 901, a: a.id, b: 900, order: 1 as const }] });
          const depth = groupDepths(led.atoms, led.bonds).get(led.atoms.length - 1)!;
          // (the depth the layout's reader gives it, against each place of the solid the drawing shows)
          const off = corners.map((w) => { const [x, y, z] = fit.map(w); return Math.abs((z / Math.hypot(x, y, z)) * Math.hypot(t.end.x - a.x, t.end.y - a.y) - (depth - a.z!)); });
          const taken = off.indexOf(Math.min(...off));
          expect(places[taken].word).toBe(t.position);
          asked++;
        }
      }
    }
    expect(asked).toBeGreaterThan(150);
  }, measured(1280));
});

describe("the solid found off the pointer's thread", () => {
  type Sent = { id: number; atoms: Parameters<typeof freeOfCage>[0]; bonds: Parameters<typeof freeOfCage>[1] };
  const made: FakeWorker[] = [];
  class FakeWorker {
    onmessage: ((e: MessageEvent) => void) | null = null;
    onerror: ((e: ErrorEvent) => void) | null = null;
    posted: Sent[] = [];
    constructor(public url: URL) {
      made.push(this);
    }
    postMessage(message: Sent) {
      // (as a worker is given it, and gives it back: copied, or the call throws)
      this.posted.push(structuredClone(message));
    }
    terminate() {}
    async answer(k: number) {
      const { id, atoms, bonds } = this.posted[k];
      this.onmessage?.({ data: structuredClone({ id, ok: true, free: freeOfCage(atoms, bonds) }) } as MessageEvent);
      await Promise.resolve();
    }
  }
  afterEach(() => vi.unstubAllGlobals());
  const word = (m: Model, id: number) => cageWord(m, id, toward(30, withAt(m, id)));

  it("is asked once for a structure as it is drawn, the tip empty until it is found; then every atom of it has its word", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const m = drawnFromSmiles(ADAMANTANE);
    for (let frame = 0; frame < 3; frame++) expect(word(m, 2)).toBe("");
    expect(word(m, 6)).toBe("");
    expect(made).toHaveLength(1);
    expect(made[0].url.pathname).toMatch(/cageTipWorker\.ts$/);
    expect(made[0].posted).toHaveLength(1);
    await made[0].answer(0);
    expect(word(m, 2)).toBe("equatorial");
    expect(word(m, 6)).toBe("equatorial");
    expect(word(m, 1)).toBe("");
    // (a group more is another drawing: asked again, of the same worker)
    const more = { atoms: [...m.atoms, { ...toward(30, withAt(m, 1)), id: 50, el: "O", r: 0.9 }], bonds: [...m.bonds, { id: 51, a: 1, b: 50, order: 1 as const }] };
    expect(word(more, 2)).toBe("");
    expect(made).toHaveLength(1);
    expect(made[0].posted).toHaveLength(2);
    await made[0].answer(1);
    expect(word(more, 2)).toBe("equatorial");
  });

  it("stays unsaid where the worker fails, and the next drawing is asked of another", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const m = drawnFromSmiles(ADAMANTANE);
    expect(word(m, 2)).toBe("");
    const failing = made[made.length - 1];
    const sent = failing.posted.length;
    failing.onerror?.({ message: "no" } as ErrorEvent);
    await Promise.resolve();
    expect(word(m, 2)).toBe("");
    expect([made[made.length - 1], failing.posted.length]).toEqual([failing, sent]);
    // (a minute after, the pointer there again asks anew)
    const later = Date.now() + AGAIN_MS;
    vi.spyOn(Date, "now").mockImplementation(() => later);
    expect(word(m, 2)).toBe("");
    vi.mocked(Date.now).mockRestore();
    const second = made[made.length - 1];
    expect(second).not.toBe(failing);
    await second.answer(0);
    expect(word(m, 2)).toBe("equatorial");
    second.onerror?.({ message: "no" } as ErrorEvent);
    const again = drawnFromSmiles("C1CC2CCC(C1)C2");
    expect(word(again, 3)).toBe("");
    const next = made[made.length - 1];
    expect(next).not.toBe(failing);
    await next.answer(next.posted.length - 1);
    expect(word(again, 3)).toBe("equatorial");
  });
});
