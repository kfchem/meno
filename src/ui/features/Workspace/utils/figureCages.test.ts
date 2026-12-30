/**
 * Read as structure on cages drawn in perspective (lib/figure/cages, lib/figure/structure `cageDepth`): each is read as the compound it was
 * drawn from, or what is not read of it is said at the atom - never another arrangement, or a centre left out, with nothing said.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { CAGE_READ, CAGE_SAID } from "../../../../lib/figure/cages";
import type { FigureDrawn, FigurePath } from "../../../../lib/figure/drawn";
import { readStereo } from "../../../../lib/layout/drawn";
import { NOT_DRAWN, readDrawnLabel } from "../../../../lib/figure/structure";
import { readTracedPicture } from "../../../../lib/figure/tracedRead";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { painted } from "../../../../testing/paintedFigure";
import { measured } from "../../../../testing/timeouts";
import { smilesToCopy } from "../chem/drawnSmiles";
import { drawingOf } from "../chem/drawing";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import type { Model } from "../store/types";
import { figureFrom, figureLabels, pictureResult } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";

const doc = emptyWorkspaceDocument();
const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings } as unknown as Parameters<typeof drawingSvg>[1];
const SHA = "a".repeat(64);

const figureOf = (smiles: string, preset: string) => figureOfSvg(drawingSvg(drawnFromSmiles(smiles) as Model, aromatic, styleOf({ preset, changes: {} } as unknown as Parameters<typeof styleOf>[0]), false));
const modelOf = (r: ReturnType<typeof figureFrom> | null): Model => {
  if (!r || "none" in r) throw new Error("nothing read");
  return r.model as Model;
};
const asLines = (f: FigureDrawn) => modelOf(figureFrom(f, SHA, 0));
const asPicture = (f: FigureDrawn) => {
  const { pixels, at } = painted(f);
  const read = readTracedPicture(pixels as Parameters<typeof readTracedPicture>[0], at, [], (l) => readDrawnLabel(l, figureLabels).read, f.letters);
  return modelOf("none" in read ? null : pictureResult(read, (x, y) => ({ sha256: SHA, page: 0, x, y, bond: read.bond }), { x: 0, y: 0 }));
};
const of = (m: Model) => identityOfDrawn(m).text;
const typed = (smiles: string) => of(drawnFromSmiles(smiles) as Model);
const said = (m: Model) => m.atoms.flatMap((a) => a.unsure?.said ?? []);
/** The compound's mirror image, each of its centres the other way round. */
const mirror = (smiles: string) => smiles.replace(/@@?/g, (m) => (m === "@" ? "@@" : "@"));

/** A figure turned over, left for right: the drawing of the mirror image. */
const turnedOver = (f: FigureDrawn): FigureDrawn => ({ ...f, letters: f.letters.map((l) => ({ ...l, box: [400 - l.box[2], l.box[1], 400 - l.box[0], l.box[3]], at: null })), paths: f.paths.map((p) => ({ ...p, d: p.d.map((c) => c.map((v, k) => (typeof v === "number" && k % 2 ? 400 - v : v)) as typeof c) })) });

const COCAINE = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)c1ccccc1)C(=O)OC";
const TROPINE = "CN1[C@H]2CC[C@@H]1C[C@@H](O)C2";
const QUININE = "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O";
const ISOBORNEOL = "C[C@@]12CC[C@@H](C1(C)C)C[C@H]2O";
const PAEONIFLORIN = "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O";
const NONANOL = "C[C@H]1[C@@H]2CCC[C@@H]1C[C@@H](O)C2";
const BICYCLE = "C[C@@H]1CC[C@H]2C[C@H]1NC[C@@H]2O";
const METHYLNORBORNANE = "C[C@H]1C[C@@H]2CC[C@H]1C2";

describe("a cage Meno draws in perspective, read back from a figure", () => {
  for (const [name, smiles, centres] of [["cocaine", COCAINE, 4], ["tropine", TROPINE, 3], ["quinine", QUININE, 3], ["isoborneol", ISOBORNEOL, 3]] as const)
    it(`is ${name}, drawn with lines and as a picture, in every style, each centre read by how the cage lies said so; and its mirror image, its own`, { timeout: measured(6000) }, () => {
      for (const { id } of STYLE_PRESETS) {
        const f = figureOf(smiles, id);
        for (const got of [asLines(f), asPicture(f)]) {
          expect(of(got), id).toBe(typed(smiles));
          expect(said(got).filter((s) => s === CAGE_READ).length, id).toBe(centres);
          expect(said(got), id).not.toContain(NOT_DRAWN);
        }
      }
      expect(of(asLines(figureOf(mirror(smiles), "meno")))).toBe(typed(mirror(smiles)));
      if (smiles !== TROPINE) expect(typed(mirror(smiles))).not.toBe(typed(smiles));
    });

  it("is kept as it is drawn, not made regular: every two of the eight atoms of cocaine's cage as far apart as Meno drew them, within a hundredth of a bond", { timeout: measured(1500) }, () => {
    const drawn = drawnFromSmiles(COCAINE) as Model;
    const apart = (atoms: Model["atoms"]) => {
      const all = atoms.flatMap((p, i) => atoms.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y))).sort((p, q) => p - q);
      return all.map((d) => d / all[all.length - 1]);
    };
    // (the cage is the SMILES's atoms after the methyl: N, and the seven carbons round it)
    const [was, now] = [apart(drawn.atoms.slice(1, 9)), apart(asLines(figureOf(COCAINE, "meno")).atoms.filter((a) => a.z != null))];
    expect(now.length).toBe(28);
    expect(Math.max(...now.map((d, k) => Math.abs(d - was[k])))).toBeLessThan(0.01);
  });

  it("says a corner it gives no configuration, though the others have theirs: two bicycles, lines as pictures", { timeout: measured(6000) }, () => {
    for (const smiles of [NONANOL, BICYCLE])
      for (const got of [asLines(figureOf(smiles, "meno")), asPicture(figureOf(smiles, "meno"))]) {
        expect(of(got), smiles).not.toBe(typed(smiles));
        expect(said(got), smiles).toContain(CAGE_SAID);
      }
  });

  it("is read by the models that look like it where it is drawn by its centres too, not from its rings alone: paeoniflorin, its mirror image its own, and each corner so read said", { timeout: measured(6000) }, () => {
    for (const [smiles, f] of [[PAEONIFLORIN, (x: FigureDrawn) => x], [mirror(PAEONIFLORIN), turnedOver]] as const) {
      const got = asLines(f(figureOf(PAEONIFLORIN, "meno")));
      expect(of(got), smiles).toBe(typed(smiles));
      expect(said(got).filter((t) => t === CAGE_READ).length, smiles).toBe(2);
      expect(said(got), smiles).not.toContain(CAGE_SAID);
    }
    // (its picture is read with atoms too many, and says so: figurePolycyclicPictures.test.ts)
  });

  it("has most centres of tetrodotoxin and ibogaine as they are in figures kept from before, none the wrong way round, and the rest open", { timeout: measured(6000) }, () => {
    const TETRODOTOXIN = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O";
    const IBOGAINE = "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC";
    /** Each atom's configuration, in identity's own order; and the text without them. */
    const centres = (text: string) => text.split("||")[0].split(";").map((a) => /@-?1/.exec(a)?.[0] ?? "");
    const plain = (text: string) => text.replace(/@-?1/g, "");
    for (const [file, smiles, read, open] of [["tetrodotoxin-meno", TETRODOTOXIN, 7, 2], ["tetrodotoxin-rsc", TETRODOTOXIN, 7, 2], ["ibogaine-menoserif", IBOGAINE, 3, 1]] as const) {
      const got = of(asLines(JSON.parse(readFileSync(resolve(__dirname, `../../../../lib/figure/fixtures/${file}.json`), "utf8")) as FigureDrawn));
      expect(plain(got), file).toBe(plain(typed(smiles)));
      const known = centres(typed(smiles));
      const each = centres(got).map((c, i) => (c === known[i] ? (c ? "right" : "") : c ? "wrong" : "open"));
      expect([each.filter((e) => e === "right").length, each.filter((e) => e === "open").length, each.includes("wrong")], file).toEqual([read, open, false]);
    }
  });

  it("is copied as SMILES with every centre, and read back from its lines says each centre it gives no configuration, in every style", { timeout: measured(9000) }, () => {
    const stated = (m: Model) => {
      const d = drawingOf(m);
      return readStereo(d.atoms, d.bonds).tetra.size;
    };
    // (the adamantanes: two of the six have no configuration in the SMILES, and one way round only in a cage so drawn)
    const cages: [string, number, number][] = [[PAEONIFLORIN, 0, 0], [NONANOL, 1, 0], [BICYCLE, 2, 0], ["C[C@H]1C2CC3C[C@@H]1C[C@@H](C2)[C@H]3O", 1, 2], ["C[C@H]1C2CC3C[C@@H]1C[C@@H](C2)[C@@H]3O", 0, 2]];
    for (const [smiles, unread, untyped] of cages) {
      const drawn = drawnFromSmiles(smiles) as Model;
      expect(typed(smilesToCopy(drawn).smiles), smiles).toBe(of(drawn));
      for (const { id } of STYLE_PRESETS) {
        const got = asLines(figureOf(smiles, id));
        const open = got.atoms.filter((a) => a.unsure?.said?.some((t) => t === NOT_DRAWN || t === CAGE_SAID)).length;
        expect([open, open + stated(got)], `${smiles} ${id}`).toEqual([unread, stated(drawn) + untyped]);
      }
    }
  });

  it("keeps every corner of prismane: the top one, over the bond broken behind its front face, is no arrow's head", { timeout: measured(1500) }, () => {
    for (const { id } of STYLE_PRESETS) {
      const got = figureFrom(figureOf("C12C3C1C1C2C31", id), SHA, 0);
      expect("scheme" in got, id).toBe(false);
      expect(of(modelOf(got)), id).toBe(typed("C12C3C1C1C2C31"));
    }
  });
});

describe("a norbornane with a methyl drawn with plain lines", () => {
  const model = drawnFromSmiles(METHYLNORBORNANE) as Model;
  /** Each bond a line, the two that cross drawn with a gap in the `broken` one: the farther by the model's depth, the nearer, or neither. `squash`: how tall it is drawn. */
  const lines = (broken: "farther" | "nearer" | "neither", squash = 1): FigureDrawn => {
    const at = new Map(model.atoms.map((a) => [a.id, { x: 100 + 10 * a.x, y: 100 - 10 * squash * a.y, z: a.z ?? 0 }]));
    const ends = model.bonds.map((b) => [at.get(b.a)!, at.get(b.b)!] as const);
    const paths: FigurePath[] = [];
    const draw = (p: { x: number; y: number }, q: { x: number; y: number }) => paths.push({ d: [["M", p.x, p.y], ["L", q.x, q.y]], fill: null, stroke: "#000000", width: 0.6 });
    let crossings = 0;
    ends.forEach(([p, q], i) => {
      const cut = ends.flatMap(([r, s], k) => {
        if (k === i || [r, s].some((v) => v === p || v === q)) return [];
        const den = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
        const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / den;
        const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / den;
        if (!(t > 0 && t < 1 && u > 0 && u < 1)) return [];
        crossings++;
        const farther = p.z + (q.z - p.z) * t < r.z + (s.z - r.z) * u;
        return broken === "neither" || farther !== (broken === "farther") ? [] : [t];
      });
      const on = (t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      const half = 2 / Math.hypot(q.x - p.x, q.y - p.y);
      if (!cut.length) return void draw(p, q);
      draw(p, on(cut[0] - half));
      draw(on(cut[0] + half), q);
    });
    expect(crossings).toBe(2);
    return { paths, letters: [], pictures: [] };
  };

  it("is the compound where the farther bond is broken, its mirror image where the nearer is", () => {
    expect(typed(mirror(METHYLNORBORNANE))).not.toBe(typed(METHYLNORBORNANE));
    expect(of(asLines(lines("farther")))).toBe(typed(METHYLNORBORNANE));
    expect(of(asLines(lines("nearer")))).toBe(typed(mirror(METHYLNORBORNANE)));
  });

  it("has no configuration, and says none is drawn, where neither is broken", () => {
    for (const f of [lines("neither"), lines("neither", 0.6)]) {
      const got = asLines(f);
      expect(of(got)).toBe(typed(METHYLNORBORNANE.replace(/@+/g, "")));
      expect(got.atoms.some((a) => a.z != null)).toBe(false);
      expect(said(got)).toContain(NOT_DRAWN);
    }
  });

  it("is read as well where it is no view Meno draws, pressed flatter: its bridgeheads by the bond in front, and the methyl's CH, which models have either way round, said not to be drawn", () => {
    const OPEN = "CC1C[C@@H]2CC[C@H]1C2";
    for (const [drawn, compound] of [[lines("farther", 0.65), OPEN], [turnedOver(lines("farther", 0.65)), mirror(OPEN)]] as const) {
      const got = asLines(drawn);
      expect(of(got), compound).toBe(typed(compound));
      expect(said(got).sort(), compound).toEqual([NOT_DRAWN, CAGE_READ, CAGE_READ].sort());
    }
  });
});
