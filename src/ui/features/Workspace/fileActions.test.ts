import { afterEach, describe, expect, it, vi } from "vitest";
import {
  drawingLayout,
  drawingSvg,
  seenDrawingSvg,
  exportKindOf,
  exportKinds,
  xyzFileText,
  exportPxPerWorld,
  fileNameOf,
  holdsOfDrawn,
  structureFileText,
  suggestedExportPath,
  suggestedSavePath,
  writtenWhere,
  type PictureState,
  keepsOld,
} from "./fileActions";
import { optionsFor, WRITERS } from "../../../lib/io/writers";
import { heldElsewhere, setSavedPathOf, writingTo } from "../../../lib/doc/savers";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { HALO_EMS, labelBox, labelSetOf, measureLabelBox, runsWidth, SolidsNotDrawn } from "../../../lib/chem/layout2d";
import { MARK_HALF_HEIGHT, MARK_SCALE, MARKS_APART, STEREO_GAP, stereoPlaces, stereoTextEms } from "./chem/marks";
import { ACS_1996, DEFAULT_STYLE_CHOICE, RSC, styleOf } from "../../../lib/chem/style";
import { labelFont } from "../../../lib/chem/labelFonts";
import type { Drawn, Model } from "./store/types";
import { editorLayoutOptions } from "./layoutOptions";
import { arrowsAsLaid, wordsAsLaid } from "./utils/arrowWords";
import { readStructures } from "../../../lib/io/structures";
import type { OptionValues } from "../../../lib/options";
import { readPdb } from "../../../lib/chem/pdb";
import { inventedPdb } from "../../../testing/inventedChain";
import { readMolfile } from "../../../lib/chem/ctfile";

// (the molecules in 3D drawn as the canvas draws them - a test has no WebGL: an image of them where they are, or, `drawn` false, none)
const drawing = vi.hoisted(() => ({ drawn: true }));
vi.mock("./render3d", async (real) => {
  const own = await real<typeof import("./render3d")>();
  const { solidsBounds } = await import("../../../lib/chem/layout2d");
  return {
    ...own,
    solidsDrawnInSteps: async (_ms: unknown, layout: Parameters<typeof own.solidsDrawnInSteps>[1]) => {
      const bounds = drawing.drawn ? solidsBounds(layout.solids ?? []) : null;
      return bounds ? { canvas: null as unknown as HTMLCanvasElement, bounds, pxPerWorld: 1 } : null;
    },
    solidsImageOn: async (drawn: { bounds: NonNullable<ReturnType<typeof solidsBounds>> }, layout: Parameters<typeof own.solidsImageOn>[1]) => {
      layout.solidsImage = { href: "data:image/png;base64,AAAA", bounds: drawn.bounds };
      return new Uint8Array(4);
    },
  };
});
afterEach(() => {
  drawing.drawn = true;
});

/** Fe and a five-ring of carbons round the z axis above it, bound to it through all of them: a half-sandwich, synthetic. */
const halfSandwich = (id = 1) => ({
  id,
  atoms: [{ el: "Fe", x: 0, y: 0, z: 0 }, ...[0, 1, 2, 3, 4].map((k) => ({ el: "C", x: 1.2 * Math.cos((2 * Math.PI * k) / 5), y: 1.2 * Math.sin((2 * Math.PI * k) / 5), z: 1.65 }))],
  bonds: [0, 1, 2, 3, 4].map((k) => ({ a1: 1 + k, a2: 1 + ((k + 1) % 5), order: k === 0 || k === 2 ? 2 : 1 })),
  centres: [{ metal: 0, atoms: [1, 2, 3, 4, 5] }],
  at: { x: 0, y: 0 },
  name: "cpfe.xyz",
});
import { writtenOf } from "./utils/written";
import { WORLD_PER_ANGSTROM } from "./utils/molecule3d";
import { PAGE_PX } from "./utils/pageScale";
import { workspace3dOf } from "../../../lib/chem/workspaceStyle3d";
import { DEFAULT_STYLE_3D_CHOICE } from "../../../lib/chem/style3d";

const L = NOMINAL_BOND_LENGTH;
const model: Model = {
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: L, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
};

describe("structureFileText", () => {
  it("writes an SD file for .sdf and a MOL file otherwise, titled with the file's name", () => {
    const sdf = structureFileText(model, "/tmp/ethanol.sdf");
    expect(sdf.startsWith("ethanol\n")).toBe(true);
    expect(sdf.endsWith("$$$$\n")).toBe(true);
    const mol = structureFileText(model, "C:\\work\\methanol.MOL");
    expect(mol.startsWith("methanol\n")).toBe(true);
    expect(mol.endsWith("M  END\n")).toBe(true);
  });

  it("writes an RXN file for .rxn, the reaction its arrow shows", () => {
    const reaction = { ...model, arrows: [{ id: 1, x: 3 * L, y: 0, angle: 0, length: 2 * L }] };
    const rxn = structureFileText(reaction, "/tmp/oxidation.rxn");
    expect(rxn.split("\n").slice(0, 5)).toEqual(["$RXN", "oxidation", "      Meno", "", "  1  0"]);
    expect(() => structureFileText(model, "/tmp/nothing.rxn")).toThrow(/arrow/);
  });

  it("writes V2000 where V2000 holds the structure, and V3000 where the writer's options ask for it", () => {
    expect(structureFileText(model, "/tmp/a.mol")).toContain(" V2000\n");
    expect(structureFileText(model, "/tmp/a.mol", { version: "V3000" })).toContain("M  V30 BEGIN CTAB");
    expect(structureFileText(model, "/tmp/a.sdf", { version: "V3000" })).toContain("M  V30 BEGIN CTAB");
    const reaction = { ...model, arrows: [{ id: 1, x: 3 * L, y: 0, angle: 0, length: 2 * L }] };
    expect(structureFileText(reaction, "/tmp/r.rxn", { version: "V3000" }).startsWith("$RXN V3000")).toBe(true);
  });

  it("writes an SD file's records in 3D in V3000 too where V3000 is asked for - and offers the choice with molecules in 3D alone", async () => {
    const water = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], at: { x: 0, y: 0 } };
    const page = { atoms: [], bonds: [], molecules3d: [water] } as unknown as Parameters<typeof structureFileText>[0];
    expect(structureFileText(page, "/tmp/w.sdf", { version: "V3000" })).toContain("M  V30 BEGIN CTAB");
    expect(structureFileText(page, "/tmp/w.sdf", {})).not.toContain("M  V30");
    const { optionsFor, WRITERS } = await import("../../../lib/io/writers");
    expect(optionsFor(WRITERS.sdf, { drawing: false, molecules3d: true }).map((o) => o.id)).toContain("version");
  });

  it("writes an SD file's molecule in 3D past 999 atoms in V3000, every frame of it, and it opens again in 3D", () => {
    // a chain of 1001 atoms in 3D, in two frames, and one of five
    const chain = (n: number, dz = 0) => ({
      name: `chain${n}.sdf`,
      atoms: Array.from({ length: n }, (_, i) => ({ el: "C", x: 1.26 * i, y: i % 2 ? 0.44 : -0.44, z: dz })),
      bonds: Array.from({ length: n - 1 }, (_, i) => ({ a1: i, a2: i + 1, order: 1 })),
      at: { x: 0, y: 0 },
    });
    const big = { ...chain(1001), frames: [chain(1001, 0.5).atoms.flatMap((a) => [a.x, a.y, a.z])] };
    const drawn = { atoms: [], bonds: [], molecules3d: [big, chain(5)] } as unknown as Parameters<typeof structureFileText>[0];
    const shown = structureFileText(drawn, "/tmp/chains.sdf");
    expect(shown.split("$$$$\n").map((r) => / V(2000|3000)\n/.exec(r)?.[1])).toEqual(["3000", "2000", undefined]);
    const read = readStructures("sdf", "chains.sdf", shown).molecules3d!;
    expect(read.map((m) => [m.atoms.length, m.bonds.length])).toEqual([
      [1001, 1000],
      [5, 4],
    ]);
    const every = structureFileText(drawn, "/tmp/chains.sdf", { frames: "all" });
    expect(every.match(/ V3000\n/g)).toHaveLength(2);
    expect(readStructures("sdf", "chains.sdf", every).molecules3d!.map((m) => m.atoms.length)).toEqual([1001, 1001, 5]);
  });
});

describe("suggestedSavePath", () => {
  it("saves a workspace: where the canvas was saved; else beside the file opened over it, by its name; else workspace.meno", () => {
    expect(suggestedSavePath({ savedPath: "/work/a.meno", openedName: null })).toBe("/work/a.meno");
    // (in its folder, where Open said where it was)
    expect(suggestedSavePath({ savedPath: null, openedName: "/data/run 3/b.sdf" })).toBe("/data/run 3/b.meno");
    expect(suggestedSavePath({ savedPath: null, openedName: "b.sdf" })).toBe("b.meno");
    expect(suggestedSavePath({ savedPath: null, openedName: "conformers.xyz" })).toBe("conformers.meno");
    expect(suggestedSavePath({ savedPath: null, openedName: null })).toBe("workspace.meno");
  });
});

describe("Export", () => {
  const structure = { solid: false, reaction: false, drawn: true };
  const reaction = { solid: false, reaction: true, drawn: true };
  const solid = { solid: true, reaction: false, drawn: false };
  const both = { solid: true, reaction: false, drawn: true };

  it("offers what the canvas can be written as, the fittest first, and always a picture", () => {
    expect(exportKinds(structure)).toEqual(["mol", "sdf", "svg", "png", "pdf"]);
    expect(exportKinds(reaction)).toEqual(["rxn", "mol", "sdf", "svg", "png", "pdf"]);
    // (molecules in 3D alone: an SD file keeps them; a drawing beside them is a MOL file's too; a PDB file holds them and no drawing)
    expect(exportKinds(solid)).toEqual(["sdf", "pdb", "xyz", "svg", "png", "pdf"]);
    expect(exportKinds(both)).toEqual(["mol", "sdf", "pdb", "xyz", "svg", "png", "pdf"]);
  });

  it("offers nothing that would come out empty: words, pictures or arrows alone only as a picture", () => {
    // (words or pictures alone: no structure, no molecule in 3D)
    expect(exportKinds({ solid: false, reaction: false, drawn: false })).toEqual(["svg", "png", "pdf"]);
    // (an arrow and words, with nothing drawn: no reaction to write)
    expect(exportKinds({ solid: false, reaction: true, drawn: false })).toEqual(["svg", "png", "pdf"]);
    // (an arrow beside molecules in 3D alone: those, as their own files)
    expect(exportKinds({ solid: true, reaction: true, drawn: false })).toEqual(["sdf", "pdb", "xyz", "svg", "png", "pdf"]);
    expect(suggestedExportPath({ savedPath: "/work/a.meno", openedName: null }, { solid: false, reaction: false, drawn: false })).toBe("/work/a.svg");
  });

  it("suggests the canvas's name as the first kind it can be written as, unless it is of one already", () => {
    expect(suggestedExportPath({ savedPath: "/work/a.meno", openedName: null }, structure)).toBe("/work/a.mol");
    // (never the file it came from: beside it, numbered, the first free)
    expect(suggestedExportPath({ savedPath: null, openedName: "b.sdf" }, structure)).toBe("b-2.sdf");
    expect(suggestedExportPath({ savedPath: null, openedName: "/data/1abc.PDB" }, structure, "pdb")).toBe("/data/1abc-2.pdb");
    const taken = new Set(["/data/b-2.sdf", "/data/b-3.sdf"]);
    expect(suggestedExportPath({ savedPath: null, openedName: "/data/b.sdf" }, structure, "sdf", (p) => taken.has(p))).toBe("/data/b-4.sdf");
    // (saved since as a workspace: named after it, which is no file it came from)
    expect(suggestedExportPath({ savedPath: "/work/b.meno", openedName: "/data/b.sdf" }, structure, "sdf")).toBe("/work/b.sdf");
    expect(suggestedExportPath({ savedPath: null, openedName: "conformers.xyz" }, reaction)).toBe("conformers.rxn");
    expect(suggestedExportPath({ savedPath: null, openedName: null }, structure)).toBe("structure.mol");
    expect(suggestedExportPath({ savedPath: null, openedName: null }, reaction)).toBe("reaction.rxn");
    expect(suggestedExportPath({ savedPath: null, openedName: null }, solid)).toBe("molecules.sdf");
  });

  it("starts from the kind of the file the canvas came from, where it can be written as it; and suggests the kind chosen", () => {
    expect(exportKindOf({ savedPath: null, openedName: "/data/b.SDF" }, structure)).toBe("sdf");
    expect(exportKindOf({ savedPath: null, openedName: "/data/1abc.pdb" }, solid)).toBe("pdb");
    expect(exportKindOf({ savedPath: null, openedName: "/data/1abc.pdb" }, structure)).toBeUndefined();
    expect(exportKindOf({ savedPath: null, openedName: "/data/b.rxn" }, structure)).toBeUndefined();
    expect(exportKindOf({ savedPath: "/work/a.meno", openedName: "b.sdf" }, structure)).toBeUndefined();
    expect(suggestedExportPath({ savedPath: null, openedName: "/data/b.sdf" }, structure, "svg")).toBe("/data/b.svg");
    expect(suggestedExportPath({ savedPath: null, openedName: null }, structure, "sdf")).toBe("structure.sdf");
  });

  it("offers what a selection can be written as, by what it holds, whatever else the page holds", () => {
    const atom = { id: 1, x: 0, y: 0, r: 0.9, el: "C" };
    // (a structure selected beside a reaction's arrow left out: a MOL file first, no RXN)
    expect(holdsOfDrawn({ atoms: [atom], bonds: [] })).toEqual(structure);
    expect(exportKinds(holdsOfDrawn({ atoms: [atom], bonds: [], arrows: [] }))).toEqual(["mol", "sdf", "svg", "png", "pdf"]);
    expect(holdsOfDrawn({ atoms: [atom], bonds: [], arrows: [{ id: 1, x: 2, y: 0, angle: 0, length: 2 }] })).toEqual(reaction);
    // (a molecule in 3D selected alone)
    const carried = { atoms: [], bonds: [], molecules3d: [{ name: "m", atoms: [], bonds: [], at: { x: 0, y: 0 } }] } as unknown as Parameters<typeof holdsOfDrawn>[0];
    expect(holdsOfDrawn(carried)).toEqual(solid);
  });

  it("offers kinds Meno writes, each named, with its options' defaults among their choices", () => {
    for (const k of new Set([...exportKinds(structure), ...exportKinds(reaction), ...exportKinds(solid)])) {
      const w = WRITERS[k];
      expect(w.name).toBeTruthy();
      for (const o of w.options) if (o.type === "choice") expect(o.choices.map((c) => c.value)).toContain(o.default);
    }
  });

  it("shows a writer's options about what the page holds: an SD file's version for molecules in 3D alone too, no frames for a drawing alone", () => {
    const ids = (holds: { drawing: boolean; molecules3d: boolean }) => optionsFor(WRITERS.sdf, holds).map((o) => o.id);
    expect(ids({ drawing: true, molecules3d: true })).toEqual(["version", "frames"]);
    expect(ids({ drawing: false, molecules3d: true })).toEqual(["version", "frames"]);
    expect(ids({ drawing: true, molecules3d: false })).toEqual(["version"]);
    // (a picture's size, whatever it is of)
    expect(optionsFor(WRITERS.svg, { drawing: false, molecules3d: false }).map((o) => o.id)).toEqual(["width", "typedWidth"]);
    expect(optionsFor(WRITERS.png, { drawing: false, molecules3d: false }).map((o) => o.id)).toEqual(["width", "typedWidth", "dpi"]);
    expect(optionsFor(WRITERS.pdf, { drawing: false, molecules3d: false }).map((o) => o.id)).toEqual(["width", "typedWidth"]);
  });
});

describe("fileNameOf", () => {
  it("names a file as a tab shows it: without its folder, on either system", () => {
    expect(fileNameOf("/Users/me/work/ethanol.mol")).toBe("ethanol.mol");
    expect(fileNameOf("C:\\Users\\me\\work\\ethanol.sdf")).toBe("ethanol.sdf");
  });
});

describe("drawingSvg", () => {
  const aromatic = { aromaticEnabled: false, aromaticRings: {} };
  const svg = drawingSvg(model, aromatic, ACS_1996);

  it("comes out at the style's own size: 14.4 pt to the bond at 96 px to the inch in ACS 1996", () => {
    const scale = exportPxPerWorld(ACS_1996);
    expect(scale * L).toBeCloseTo((14.4 * 96) / 72, 9);
    const width = Number(/width="([\d.e]+)"/.exec(svg)![1]);
    const box = /viewBox="([-\d.e ]+)"/.exec(svg)![1].split(" ").map(Number);
    expect(width).toBeCloseTo(box[2] * scale, 6);
    // RSC's bonds are 12.2 pt
    expect(exportPxPerWorld(RSC) * L).toBeCloseTo((12.2 * 96) / 72, 9);
  });

  it("draws in the style it is given", () => {
    const rsc = drawingSvg(model, aromatic, { ...RSC, bondColor: "#336699" });
    expect(rsc).toContain('font-family="Helvetica');
    expect(rsc).toContain('stroke="#336699"');
    const w = Number(/stroke-width="([\d.e]+)"/.exec(rsc)![1]);
    expect(w).toBeCloseTo((0.45 / 12.2) * L, 9);
  });

  it("has words over an arrow in the lines the page has them in, over the arrow and under it, and in a picture of the arrow and its words alone", () => {
    const long = "Pd(PPh3)4, K2CO3, dioxane, 100 °C";
    const arrows = [{ id: 20, x: 0, y: 0, angle: 0, length: 4 * L }];
    const em = editorLayoutOptions(ACS_1996).fontPx;
    const captions = [{ id: 21, text: long, x: 0, y: em, arrow: 20 }];
    const pluses = [{ id: 22, x: -3 * L, y: 0 }, { id: 23, x: 3 * L, y: 0 }];
    const whole = { atoms: [], bonds: [], arrows, captions, pluses };
    const page = { ...aromatic, model: { atoms: [], bonds: [] }, arrows, captions, pluses } as unknown as PictureState;
    const words = (drawn: object, on: PictureState) => drawingLayout(drawn as Drawn, on, ACS_1996).layout.texts.filter((t) => t.text !== "+").map((t) => [t.text, Math.round((t.y / em) * 100) / 100]);
    const lines = words(whole, page);
    const laid = wordsAsLaid(page as never, editorLayoutOptions(ACS_1996))[0];
    expect(laid.apart?.over).toBe(Math.ceil((laid.breaks!.length + 1) / 2));
    expect(lines.map(([t]) => t).join(" ")).toBe(long);
    expect(lines.map(([, y]) => (y as number) > 0)).toEqual(lines.map((_, i) => i < laid.apart!.over));
    // (clear of the arrow's line, on either side of it)
    expect(Math.min(...lines.map(([, y]) => Math.abs(y as number)))).toBeGreaterThanOrEqual(1);
    // (what stands beside them is on the page, not in the picture)
    expect(words({ atoms: [], bonds: [], arrows, captions }, page)).toEqual(lines);
    // (a drawing with no page round it: by what it holds itself - with nothing beside it, the arrow drawn out)
    expect(words(whole, aromatic)).toEqual(lines);
    expect(words({ atoms: [], bonds: [], arrows, captions }, aromatic).map(([t]) => t)).toEqual(["Pd(PPh3)4, K2CO3,", "dioxane, 100 °C"]);
  });

  it("has an arrow as long as the page draws it for its words, in a picture of it and its words alone too, and in one by itself; as it was made beside a neighbour", () => {
    const arrows = [{ id: 20, x: 0, y: 0, angle: 0, length: 4 * L }];
    const captions = [{ id: 21, text: "HNO3, H2SO4, 0 °C", x: 0, y: editorLayoutOptions(ACS_1996).fontPx, arrow: 20 }];
    const pageOf = (pluses: object[]) => ({ ...aromatic, model: { atoms: [], bonds: [] }, arrows, captions, pluses }) as unknown as PictureState;
    const seen = arrowsAsLaid(pageOf([]) as never, editorLayoutOptions(ACS_1996))[0].length;
    expect(seen).toBeGreaterThan(5 * L);
    /** How far the arrow reaches in a picture of `drawn`, its ink but for the words and signs. */
    const wide = (drawn: object, on: PictureState) => {
      const xs = drawingLayout(drawn as Drawn, on, ACS_1996).layout.polys!.flatMap((q) => q.points.map((p) => p.x));
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(wide({ atoms: [], bonds: [], arrows, captions }, pageOf([]))).toBeCloseTo(seen, 6);
    expect(wide({ atoms: [], bonds: [], arrows }, pageOf([]))).toBeCloseTo(seen, 6);
    const near = [{ id: 22, x: -3 * L, y: 0 }, { id: 23, x: 3 * L, y: 0 }];
    expect(wide({ atoms: [], bonds: [], arrows, captions }, pageOf(near))).toBeCloseTo(4 * L, 6);
  });

  it("draws what XML cannot hold in words on the page as the replacement character, as words pasted from elsewhere bring it", () => {
    const words = drawingSvg({ ...model, captions: [{ id: 9, x: 0, y: -2 * L, text: "ligature\x02break \x00nul\x1b x\u{FFFE}y\u{FFFF} & <b>" }] }, aromatic, ACS_1996);
    const notXml = [...words].filter((c) => {
      const n = c.codePointAt(0)!;
      return (n < 0x20 && n !== 0x09 && n !== 0x0a && n !== 0x0d) || n === 0xfffe || n === 0xffff;
    });
    expect(notXml).toEqual([]);
    expect(words).toContain("ligature\u{FFFD}break \u{FFFD}nul\u{FFFD} x\u{FFFD}y\u{FFFD}");
    expect(words).toContain("&amp; &lt;b&gt;");
  });

  it("keeps a line its true width, however thin that is in pixels", () => {
    const w = Number(/stroke-width="([\d.e]+)"/.exec(svg)![1]);
    // 0.6 pt of a 14.4 pt bond, in the drawing's own units
    expect(w).toBeCloseTo((0.6 / 14.4) * L, 9);
  });

  it("draws a reaction's arrow and pluses, the picture reaching to take them in", () => {
    const scheme = {
      ...model,
      arrows: [{ id: 1, x: 3 * L, y: 0, angle: 0, length: 2 * L }],
      pluses: [{ id: 1, x: -L, y: 0 }],
    };
    const drawn = drawingSvg(scheme, aromatic, ACS_1996);
    const paths = (text: string) => (text.match(/<path /g) ?? []).length;
    expect(paths(drawn) - paths(svg)).toBe(2);
    const box = /viewBox="([-\d.e ]+)"/.exec(drawn)![1].split(" ").map(Number);
    // from the plus on the left to the arrow's point on the right
    expect(box[0]).toBeLessThan(-L);
    expect(box[0] + box[2]).toBeGreaterThan(4 * L);
  });

  it("says under a molecule in 3D drawn without the hydrogens on its carbons that it is - and under no other", async () => {
    const methane = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.63, y: 0.63, z: 0.63 },
        { el: "H", x: -0.63, y: -0.63, z: 0.63 },
        { el: "H", x: -0.63, y: 0.63, z: -0.63 },
        { el: "H", x: 0.63, y: -0.63, z: -0.63 },
      ],
      bonds: [1, 2, 3, 4].map((h) => ({ a1: 0, a2: h, order: 1 })),
      at: { x: 6 * L, y: 0 },
    };
    expect(await seenDrawingSvg({ ...model, molecules3d: [methane] }, aromatic, ACS_1996)).not.toContain("hidden");
    // (in a workspace whose primary style hides them)
    const hiding = { ...aromatic, docStyle3d: workspace3dOf({ ...DEFAULT_STYLE_3D_CHOICE, looks: { balls: { hydrogens: "carbonHidden" } } }) };
    const hidden = await seenDrawingSvg({ ...model, molecules3d: [methane] }, hiding, ACS_1996);
    expect(hidden).toContain(">C\u2013H hidden</text>");
    // (its other look, the secondary, keeps them)
    expect(await seenDrawingSvg({ ...model, molecules3d: [{ ...methane, look: "secondary" as const }] }, hiding, ACS_1996)).not.toContain("hidden");
  });

  it("writes a molecule in 3D's R, S, E and Z, those it shows, over it as the canvas writes them: off its atom, in its blue on a white halo", async () => {
    // (a stereocentre whose bonds all go down the page: R stands above it)
    const centre = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "F", x: -1.2, y: -0.8, z: 0 },
        { el: "Cl", x: 1.2, y: -0.8, z: 0 },
        { el: "Br", x: 0, y: -0.6, z: 1.3 },
        { el: "H", x: 0, y: -0.4, z: -1 },
      ],
      bonds: [1, 2, 3, 4].map((i) => ({ a1: 0, a2: i, order: 1 })),
      at: { x: 6 * L, y: 0 },
      stereo: { atoms: { 0: "R" }, bonds: {}, chosen: { atoms: [0], bonds: [] } },
    };
    const { layout, opts: at } = drawingLayout({ ...model, molecules3d: [centre] } as unknown as Parameters<typeof drawingLayout>[0], aromatic, ACS_1996);
    // (in parentheses, as the style writes R and S)
    expect(layout.solidsTexts?.map((t) => t.text)).toEqual(["(R)"]);
    const r = layout.solidsTexts![0];
    expect(r).toMatchObject({ color: "#1d4ed8", halo: "#ffffff", fontPx: at.fontPx * MARK_SCALE });
    // (above its atom's ball, and the picture reaching to take it in)
    const c = layout.solids!.filter((m) => m.kind === "ball").reduce((best, m) => (m.kind === "ball" && best.kind === "ball" && m.c.y > best.c.y ? m : best));
    expect(c.kind === "ball" && r.y > c.c.y + c.r).toBe(true);
    // (with its halo: an eighth of its letters' size round them)
    const rBox = labelBox(r, r.fontPx, labelSetOf(drawingLayout(model, aromatic, ACS_1996).opts));
    expect(layout.bounds.max.y).toBeGreaterThanOrEqual(r.y + rBox.top + HALO_EMS * r.fontPx - 1e-9);
    // (written over the molecules, after them: every run's halo first, then every run's letters, in the canvas's blue)
    const svg = await seenDrawingSvg({ ...model, molecules3d: [centre] } as unknown as Parameters<typeof seenDrawingSvg>[0], aromatic, ACS_1996);
    const texts = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) => ({ tag: m[0], text: m[1], at: m.index! }));
    const label = texts.filter((t) => ["(", "R", ")"].includes(t.text) && t.at > svg.indexOf("<image"));
    expect(label.map((t) => t.text)).toEqual(["(", "R", ")", "(", "R", ")"]);
    for (const t of label.slice(0, 3)) {
      expect(t.tag).toContain('fill="none" stroke="#ffffff"');
      const size = Number(/font-size="([\d.e-]+)"/.exec(t.tag)![1]);
      expect(Number(/stroke-width="([\d.e-]+)"/.exec(t.tag)![1])).toBeCloseTo(0.24 * size, 9);
    }
    for (const t of label.slice(3)) expect(t.tag).toContain('fill="#1d4ed8" stroke="none"');
    expect(label[4].tag).toContain('font-style="italic"');
    // (as large as the drawing's labels times MARK_SCALE: its O's)
    const fontOf = (tag: string) => Number(/font-size="([\d.e-]+)"/.exec(tag)![1]);
    const o = texts.find((t) => t.text === "OH" || t.text === "O")!;
    expect(fontOf(label[4].tag)).toBeCloseTo(fontOf(o.tag) * MARK_SCALE, 9);
    // (clear of a measurement's value written where it would go: a distance to an atom straight above it, behind)
    const measured = { ...centre, atoms: [...centre.atoms, { el: "O", x: 0, y: 2, z: -1.5 }], measures: [{ id: 1, atoms: [0, 5] }] };
    const { layout: withValue, opts } = drawingLayout({ ...model, molecules3d: [measured] } as unknown as Parameters<typeof drawingLayout>[0], aromatic, ACS_1996);
    const set = labelSetOf(opts);
    const value = measureLabelBox(withValue.measures![0], set.fontFamily);
    const t = withValue.solidsTexts![0];
    // (its middle, as stereoTextItem sets it from it, and its box as the canvas keeps it clear)
    const size = opts.units === "px" ? t.fontPx / withValue.zoom : t.fontPx;
    const middle = t.x + (runsWidth(t.runs!, size, set) - runsWidth([t.runs![0]], size, set)) / 2;
    const half = { x: size * (stereoTextEms("R", true) / 2 + 0.1), y: size * 0.45 };
    // (as the canvas's placing counts it clear: overlapping by less than it lets pass - utils/molecule3d labelSpot)
    const over = Math.min(half.x + (value.max.x - value.min.x) / 2 - Math.abs(middle - (value.min.x + value.max.x) / 2), half.y + (value.max.y - value.min.y) / 2 - Math.abs(t.y - (value.min.y + value.max.y) / 2));
    expect(over).toBeLessThan(0.025);
    // (none, where it shows none)
    const none = drawingLayout({ ...model, molecules3d: [{ ...centre, stereo: { atoms: { 0: "R" }, bonds: {} } }] } as unknown as Parameters<typeof drawingLayout>[0], aromatic, ACS_1996);
    expect(none.layout.solidsTexts).toBeUndefined();
  });

  it("says over a molecule in 3D what its file left out - its hydrogens, its bond orders - one over the other", async () => {
    // (formaldehyde's heavy atoms, as an X-ray entry would give them)
    const bare = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "O", x: 1.2, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 6 * L, y: 0 },
      bondOrders: "unknown" as const,
    };
    const drawn = await seenDrawingSvg({ ...model, molecules3d: [bare] }, aromatic, ACS_1996);
    expect(drawn).toContain(">No H in file</text>");
    expect(drawn).toContain(">Bond orders unknown</text>");
    const y = (text: string) => Number(new RegExp(`y="([-\\d.]+)"[^>]*>${text}</text>`).exec(drawn)![1]);
    expect(y("No H in file")).toBeLessThan(y("Bond orders unknown"));
    // (its orders given: it says only that its hydrogens are not there)
    const given = await seenDrawingSvg({ ...model, molecules3d: [{ ...bare, bonds: [{ a1: 0, a2: 1, order: 2 }], bondOrders: undefined }] }, aromatic, ACS_1996);
    expect(given).toContain(">No H in file</text>");
    expect(given).not.toContain("Bond orders");
    // (asked to leave the notes out: none of them, the molecule itself drawn as before)
    const quiet = await seenDrawingSvg({ ...model, molecules3d: [bare] }, { ...aromatic, notes: false }, ACS_1996);
    expect(quiet).not.toContain("No H in file");
    expect(quiet).not.toContain("Bond orders");
  });

  it("has a molecule in 3D's measurements' values in the image drawn of it, as the canvas draws them - not written over it", async () => {
    // (water, its hydrogens' distance measured: 1.52 Å)
    const water = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.76, y: 0.59, z: 0 },
        { el: "H", x: -0.76, y: 0.59, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      at: { x: 6 * L, y: 0 },
      measures: [{ id: 1, atoms: [1, 2] }],
    };
    const { layout } = drawingLayout({ ...model, molecules3d: [water] }, aromatic, ACS_1996);
    const [value] = layout.measures!;
    expect(value.text).toBe("1.520 Å");
    // (a chip, the canvas's: 20 page pixels high - and the picture reaching to take it in, and its shadow)
    expect(value.chip!.h).toBeCloseTo(20 * PAGE_PX, 9);
    expect(layout.bounds.max.y).toBeGreaterThan(value.label.y + value.chip!.h / 2);
    const svg = await seenDrawingSvg({ ...model, molecules3d: [water] }, aromatic, ACS_1996);
    expect(svg).toContain("<image");
    expect(svg).not.toContain("1.520");
  });

  it("has a molecule in 3D only as the image it was drawn as - and is refused, nothing to write, where it could not be drawn", async () => {
    const water = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.76, y: 0.59, z: 0 },
        { el: "H", x: -0.76, y: 0.59, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      at: { x: 6 * L, y: 0 },
    };
    const both = { ...model, molecules3d: [water] };
    const drawn = await seenDrawingSvg(both, aromatic, ACS_1996);
    expect(drawn).toContain('<image href="data:image/png;base64,AAAA"');
    expect(drawn).not.toContain("<circle");
    // (the 2D drawing beside it as it is alone)
    expect(drawn).toContain(">O</text>");
    drawing.drawn = false;
    await expect(seenDrawingSvg(both, aromatic, ACS_1996)).rejects.toThrow(SolidsNotDrawn);
    // (nor drawn where not asked to be)
    drawing.drawn = true;
    expect(() => drawingSvg(both, aromatic, ACS_1996)).toThrow(SolidsNotDrawn);
    // a drawing with no molecule in 3D: the same either way
    drawing.drawn = false;
    expect(await seenDrawingSvg(model, aromatic, ACS_1996)).toBe(svg);
  });

  it("writes the label in Arial", () => {
    expect(svg).toContain('font-family="Arial');
    // run by run: the symbol, then its hydrogen
    expect(svg).toContain(">O</text>");
    expect(svg).toContain(">H</text>");
  });
});

describe("an SD file of a canvas with molecules in 3D", () => {
  it("holds the drawing, and each molecule in 3D a record of its own in 3D, in the frame it shows", async () => {
    const { processFileContent } = await import("./utils/io");
    const water3d = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0.5 },
        { el: "H", x: 0.76, y: 0.59, z: 0.5 },
        { el: "H", x: -0.76, y: 0.59, z: 0.5 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      at: { x: 0, y: 0 },
      frames: [[0, 0, 1, 0.8, 0.6, 1, -0.8, 0.6, 1]],
      frame: 1,
      name: "water.xyz",
    };
    const text = structureFileText({ ...model, molecules3d: [water3d] }, "/tmp/both.sdf");
    expect(text.match(/\$\$\$\$/g)).toHaveLength(2);
    expect(text).toContain("\nwater\n");
    const back = await processFileContent("both.sdf", text);
    expect(back.model.atoms).toHaveLength(2);
    expect(back.molecules3d).toHaveLength(1);
    expect(back.molecules3d![0].atoms[1]).toMatchObject({ el: "H", x: 0.8, z: 1 });
    // molecules in 3D alone: their records alone
    expect(structureFileText({ atoms: [], bonds: [], molecules3d: [water3d] }, "/tmp/w.sdf").match(/\$\$\$\$/g)).toHaveLength(1);
  });

  it("writes XYZ: the atoms in their order, hydrogens too, a block a frame with its energy, and Meno's reader reads it back", () => {
    const m = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.9572, y: 0, z: 0 },
        { el: "H", x: -0.2399872, y: 0.9266272, z: -0.00000004 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
      at: { x: 0, y: 0 },
      frames: [[0, 0, 0.1, 0.96, 0, 0.1, -0.24, 0.93, 0.1]],
      energies: [-76.0266327341, -76.0261],
      name: "water.xyz",
    };
    const one = xyzFileText([m as never], "t", {});
    expect(one.split("\n").slice(0, 3)).toEqual(["3", "water E = -76.0266327341 Eh", "O      0.00000000     0.00000000     0.00000000"]);
    expect(one.match(/^3$/gm)).toHaveLength(1);
    const all = xyzFileText([m as never], "t", { frames: "all" });
    expect(all.match(/^3$/gm)).toHaveLength(2);
    expect(all).toContain("water frame 2/2 E = -76.0261000000 Eh");
    // (read back: the same atoms in the same order, the frames, the energies)
    const back = readStructures("xyz", "water.xyz", all).molecules3d![0];
    expect(back.atoms.map((a) => a.el)).toEqual(["O", "H", "H"]);
    expect(back.atoms[2].x).toBeCloseTo(-0.2399872, 7);
    expect(back.frames).toHaveLength(1);
    expect(back.frames![0][2]).toBeCloseTo(0.1, 6);
    expect(back.frames![0][3]).toBeCloseTo(0.96, 6);
    expect(back.energies).toEqual([-76.0266327341, -76.0261]);
    // (several molecules: their blocks one after another; none: refused)
    expect(xyzFileText([m as never, { ...m, name: "other.xyz" } as never], "t", {}).match(/^3$/gm)).toHaveLength(2);
    expect(() => xyzFileText([], "t", {})).toThrow(/no molecules/);
  });

  it("holds every frame of each, a record each, numbered, with its energy where it is known, where the writer's options ask", async () => {
    const { processFileContent } = await import("./utils/io");
    const conformers = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 0, y: 0 },
      frames: [[0, 0, 0, 0.97, 0, 0], [0, 0, 0, 0.98, 0, 0], [0, 0, 0]],
      energies: [-75.4, -75.39, -75.38],
      frame: 1,
      name: "oh.xyz",
    };
    const text = structureFileText({ atoms: [], bonds: [], molecules3d: [conformers] }, "/tmp/oh.sdf", { frames: "all" });
    // (the frame of the wrong size is none of them)
    expect(text.match(/\$\$\$\$/g)).toHaveLength(3);
    expect(text.startsWith("oh 1\n")).toBe(true);
    expect(text).toContain("\noh 3\n");
    expect(text).toContain("> <Energy (Eh)>\n-75.39\n");
    const back = await processFileContent("oh.sdf", text);
    expect(back.molecules3d).toHaveLength(3);
    expect(back.molecules3d![2].atoms[1]).toMatchObject({ el: "H", x: 0.98 });
    // (the frame shown, unless asked - with its energy)
    const shown = structureFileText({ atoms: [], bonds: [], molecules3d: [conformers] }, "/tmp/oh.sdf");
    expect(shown.match(/\$\$\$\$/g)).toHaveLength(1);
    expect(shown).toContain("> <Energy (Eh)>\n-75.39\n");
  });

  it("writes beside a frame's energy, in an SD file, that the frame did not finish - never only its value, as if a result", () => {
    const water = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 0, y: 0 },
      frames: [[0, 0, 0, 0.97, 0, 0]],
      energies: [-75.4, -75.39],
      failed: [null, { kind: "not-converged" as const, why: "stopped at 200 cycles" }],
      name: "oh.xyz",
    };
    const text = structureFileText({ atoms: [], bonds: [], molecules3d: [water] }, "/tmp/oh.sdf", { frames: "all" });
    const [first, second] = text.split("$$$$\n");
    expect(first).not.toContain("<Failed>");
    expect(second).toContain("> <Energy (Eh)>\n-75.39\n\n> <Failed>\nnot converged: stopped at 200 cycles\n");
    const unread = structureFileText({ atoms: [], bonds: [], molecules3d: [{ ...water, failed: undefined, marksUnread: true as const }] }, "/tmp/oh.sdf", { frames: "all" });
    expect(unread.match(/<Failed>/g)).toHaveLength(2);
    // (and in an XYZ file, on each frame's comment line)
    const xyz = xyzFileText([water as never], "t", { frames: "all" });
    expect(xyz.split("\n").filter((l) => l.startsWith("oh"))).toEqual(["oh frame 1/2 E = -75.4000000000 Eh", "oh frame 2/2 E = -75.3900000000 Eh failed: not converged: stopped at 200 cycles"]);
    const xyzUnread = xyzFileText([{ ...water, failed: undefined, marksUnread: true } as never], "t", { frames: "all" });
    expect(xyzUnread.match(/failed: whether it finished is not known: its file's record of which frames failed could not be read/g)).toHaveLength(2);
  });

  it("writes a ring bound to a metal through all its atoms as a file holds one - a star at its centre, a bond to its atoms - and reads it back so", () => {
    const text = structureFileText({ atoms: [], bonds: [], molecules3d: [halfSandwich()] }, "/tmp/cpfe.sdf", {});
    expect(text).toContain("V3000");
    expect(text).toMatch(/ENDPTS=\(5 2 3 4 5 6\) ATTACH=ALL/);
    const ct = readMolfile(text.split("$$$$\n")[0])!;
    const star = ct.atoms.findIndex((a) => a.symbol === "*");
    expect(star).toBe(6);
    // (at the ring's centre)
    expect(ct.atoms[star].x).toBeCloseTo(0, 6);
    expect(ct.atoms[star].y).toBeCloseTo(0, 6);
    expect(ct.atoms[star].z).toBeCloseTo(1.65, 6);
    const eta = ct.bonds.find((b) => b.endpoints?.length)!;
    expect([eta.a1, eta.a2, eta.endpoints, eta.attach]).toEqual([0, 6, [1, 2, 3, 4, 5], "all"]);
  });

  it("keeps a molecule in 3D's radicals, in the frame it shows and in every frame", () => {
    const hydroxyl = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0, radical: "doublet" as const },
        { el: "H", x: 0.97, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 0, y: 0 },
      frames: [[0, 0, 0, 0.98, 0, 0]],
      frame: 1,
      name: "hydroxyl.xyz",
    };
    for (const options of [{}, { frames: "all" }] as OptionValues[]) {
      const text = structureFileText({ atoms: [], bonds: [], molecules3d: [hydroxyl] }, "/tmp/hydroxyl.sdf", options);
      expect(text).toContain("M  RAD  1   1   2\n");
      const back = readStructures("sdf", "hydroxyl.sdf", text).molecules3d!;
      expect(back.map((m) => m.atoms.map((a) => a.radical))).toEqual(back.map(() => ["doublet", undefined]));
    }
  });

  it("writes a trajectory's frame with the bonds that frame has, where they go frame by frame", () => {
    // (two carbons bonded, then 3 Å apart: an XYZ file's frames, bonds by distance)
    const parting = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "C", x: 1.5, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      frames: [[0, 0, 0, 3, 0, 0]],
      bondsFrom: "distance" as const,
      at: { x: 0, y: 0 },
      frame: 1,
      name: "parting.xyz",
    };
    const drawn = { atoms: [], bonds: [], molecules3d: [parting] };
    const bondsOf = (text: string) => readStructures("sdf", "parting.sdf", text).molecules3d!.map((m) => m.bonds.length);
    expect(bondsOf(structureFileText(drawn, "/tmp/parting.sdf"))).toEqual([0]);
    expect(bondsOf(structureFileText(drawn, "/tmp/parting.sdf", { frames: "all" }))).toEqual([1, 0]);
    expect(structureFileText(drawn, "/tmp/parting.pdb")).not.toMatch(/^CONECT/m);
    expect(structureFileText({ ...drawn, molecules3d: [{ ...parting, frame: 0 }] }, "/tmp/parting.pdb")).toMatch(/^CONECT/m);
  });

  it("writes molecules in 3D as a PDB file - each a residue, the frame shown or a model for each frame - which reads back as they were", async () => {
    const { processFileContent } = await import("./utils/io");
    const oh = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0, charge: -1 },
        { el: "H", x: 0.96, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 0, y: 0, z: 0 },
      frames: [[0, 0, 0, 0.97, 0, 0], [0, 0, 0, 0.98, 0, 0]],
      frame: 1,
      name: "oh.xyz",
    };
    // (as they stand on the page: the sodium 5 Å to the right of the hydroxide's centre, level with it)
    const na = { atoms: [{ el: "Na", x: 0, y: 0, z: 0, charge: 1 }], bonds: [], at: { x: 5 * WORLD_PER_ANGSTROM, y: 0, z: 0 } };
    // (the drawing beside them is not written: the format holds none)
    const shown = structureFileText({ ...model, molecules3d: [oh, na] }, "/tmp/ions.pdb");
    expect(shown).not.toMatch(/^MODEL/m);
    expect(shown.split("\n").filter((l) => l.startsWith("HETATM")).map((l) => l.substring(22, 26).trim())).toEqual(["1", "1", "2"]);
    const back = await processFileContent("ions.pdb", shown);
    expect(back.model.atoms).toHaveLength(0);
    expect(back.molecules3d![0].atoms.map((a) => [a.el, a.x, a.charge])).toEqual([["O", -0.485, -1], ["H", 0.485, undefined], ["Na", 5, 1]]);
    expect(back.molecules3d![0].bonds).toEqual([{ a1: 0, a2: 1, order: 1 }]);
    // every frame: a model for each, the sodium where it stands in each
    const all = structureFileText({ atoms: [], bonds: [], molecules3d: [oh, na] }, "/tmp/ions.pdb", { frames: "all" });
    expect(all.match(/^MODEL/gm)).toHaveLength(3);
    const frames = await processFileContent("ions.pdb", all);
    expect(frames.molecules3d).toHaveLength(1);
    expect(frames.molecules3d![0].frames).toEqual([[-0.485, 0, 0, 0.485, 0, 0, 5, 0, 0], [-0.49, 0, 0, 0.49, 0, 0, 5, 0, 0]]);
    expect(() => structureFileText(model, "/tmp/none.pdb")).toThrow(/no molecules in 3D/);
  });

  it("writes several molecules in 3D to a PDB file as they stand on the page, each turned and placed as it is seen; one where its file had it", () => {
    const k = WORLD_PER_ANGSTROM;
    const water = (more: { at: { x: number; y: number; z: number }; turn?: [number, number, number, number] }) => ({
      atoms: [
        { el: "O", x: 1, y: 2, z: 3 },
        { el: "H", x: 1.96, y: 2, z: 3 },
        { el: "H", x: 1, y: 2.96, z: 3 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      name: "water.xyz",
      ...more,
    });
    // (the same file's water twice, 6 Å apart on the page, the second turned a quarter about z)
    const both = [water({ at: { x: 0, y: 0, z: 10 } }), water({ at: { x: 6 * k, y: 0, z: 10 }, turn: [0, 0, Math.SQRT1_2, Math.SQRT1_2] })];
    const atoms = readPdb(structureFileText({ atoms: [], bonds: [], molecules3d: both }, "/tmp/waters.pdb")).models[0].atoms;
    expect(new Set(atoms.map((a) => `${a.x} ${a.y} ${a.z}`)).size).toBe(6);
    // (as a writer of another kind is given them)
    writtenOf(both).atoms.forEach((a, i) => {
      expect(atoms[i].x).toBeCloseTo(a.x, 2);
      expect(atoms[i].y).toBeCloseTo(a.y, 2);
      expect(atoms[i].z).toBeCloseTo(a.z, 2);
    });
    // (the second's O-H along x turned to along y)
    expect(atoms[4].x - atoms[3].x).toBeCloseTo(0, 2);
    expect(atoms[4].y - atoms[3].y).toBeCloseTo(0.96, 2);
    const alone = readPdb(structureFileText({ atoms: [], bonds: [], molecules3d: [both[1]] }, "/tmp/water.pdb")).models[0].atoms;
    expect(alone.map((a) => [a.x, a.y, a.z])).toEqual([[1, 2, 3], [1.96, 2, 3], [1, 2.96, 3]]);
  });

  it("writes heavy water to a PDB file as D2O and opens it again as hydrogens of mass 2", async () => {
    const { processFileContent } = await import("./utils/io");
    const d2o = {
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.957, y: 0, z: 0, isotope: 2 },
        { el: "H", x: -0.24, y: 0.927, z: 0, isotope: 2 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      at: { x: 0, y: 0, z: 0 },
      name: "d2o.pdb",
    };
    const text = structureFileText({ atoms: [], bonds: [], molecules3d: [d2o] }, "/tmp/d2o.pdb");
    expect(text.split("\n").filter((l) => l.startsWith("HETATM")).map((l) => l.substring(76, 78).trim())).toEqual(["O", "D", "D"]);
    const back = await processFileContent("d2o.pdb", text);
    expect(back.molecules3d![0].atoms.map((a) => [a.el, a.isotope])).toEqual([["O", undefined], ["H", 2], ["H", 2]]);
    expect(back.molecules3d![0].bonds.map((b) => [b.a1, b.a2])).toEqual([[0, 1], [0, 2]]);
  });

  it("writes a PDB entry as an entry, beside a molecule of one's own or not, its crystal said where it stands as its file has it", async () => {
    const { processFileContent } = await import("./utils/io");
    // (a bond to the next cell's water, too: said only with the crystal)
    const head = ["TITLE     AN INVENTED ENTRY", "LINK         OG  SER A   1                 O   HOH A 990     1555   2655  2.70", "CRYST1   52.000   58.600   61.900  90.00  90.00  90.00 P 21 21 21    4"];
    const file = inventedPdb([{ name: "SER" }, { name: "GLY" }], { water: true, head });
    const placed = async (name: string, of: string) => ({ ...(await processFileContent(name, of)).molecules3d![0], at: { x: 0, y: 0, z: 0 } });
    const entry = await placed("entry.pdb", file);
    const ligand = await placed("ligand.pdb", file.replace(/^ATOM.*\n/gm, "").replace(/HOH A 990/g, "LIG L 301"));
    const text = (...molecules3d: (typeof entry)[]) => structureFileText({ atoms: [], bonds: [], molecules3d }, "/tmp/entry.pdb");
    // (their serial numbers aside: its chain's end, which the file does not give, is numbered with them)
    const atoms = (of: string) => of.split("\n").filter((l) => /^(ATOM|HETATM)/.test(l)).map((l) => l.slice(0, 6) + l.slice(11).padEnd(69));
    const alone = text(entry);
    expect(atoms(alone)).toEqual(atoms(file));
    expect(alone.split("\n").filter((l) => /^(TITLE|LINK|CRYST1)/.test(l)).map((l) => l.trimEnd())).toEqual(head);
    // (a file with no chain keeps its residue too; a molecule of one's own is UNL, in a chain of its own)
    expect(atoms(text(ligand)).map((l) => l.slice(7, 21))).toEqual([" O   LIG L 301"]);
    const own = { ...entry, at: { x: 40, y: 0, z: 0 }, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], biopolymer: undefined };
    const both = text(entry, own);
    expect(atoms(both).slice(-2).map((l) => l.slice(7, 21))).toEqual([" O   HOH A 990", " O1  UNL B   1"]);
    expect(both).not.toMatch(/^(LINK|CRYST1)/m);
  });
});

describe("a workspace saved", () => {
  /** What a save did, in turn, and the files it wrote, by path - on a file system that takes no notice of case, keeping a name as it was first written. */
  function disk(files: Record<string, string> = {}) {
    const done: string[] = [];
    const written = new Map(Object.entries(files));
    const kept = (path: string) => [...written.keys()].find((k) => k.toLowerCase() === path.toLowerCase()) ?? path;
    const write = async (path: string, bytes: Uint8Array, keepOld: boolean) => {
      done.push(`write ${path}${keepOld ? ", keeping the old" : ""}`);
      const at = kept(path);
      const old = keepOld && written.has(at) ? `${at}.bak` : null;
      if (old) written.set(old, written.get(at)!);
      written.set(at, new TextDecoder().decode(bytes));
      return old;
    };
    const truePathOf = async (path: string) => (done.push(`true path of ${path}`), kept(path));
    return { done, written, write, truePathOf };
  }
  const bytes = new TextEncoder().encode("PK new");

  it("is written where the dialog said, then known by the file's one true path, as an opened one is", async () => {
    const d = disk({ "/Users/Chem/Work/Aspirin.meno": "PK old" });
    expect(await writtenWhere("/users/chem/work/ASPIRIN.meno", bytes, d)).toEqual({ kept: "/Users/Chem/Work/Aspirin.meno", old: null });
    // (asked once the file is there, too: a new file has no name kept before it is written)
    expect(d.done).toEqual(["true path of /users/chem/work/ASPIRIN.meno", "write /users/chem/work/ASPIRIN.meno", "true path of /users/chem/work/ASPIRIN.meno"]);
  });

  it("is never written over a file another tab holds: refused, naming that tab, nothing written - its own file and a free one written", async () => {
    const d = disk({ "/w/aspirin.meno": "PK the other tab's", "/w/mine.meno": "PK mine" });
    const tabs = [
      { id: "t1", openedFrom: "/w/mine.meno", label: "mine.meno" },
      { id: "t2", openedFrom: "/w/aspirin.meno", label: "aspirin.meno" },
    ];
    const heldBy = (path: string) => heldElsewhere(path, "t1", tabs);
    // (Save As onto the other tab's file, however it was written)
    await expect(writtenWhere("/W/ASPIRIN.meno", bytes, { ...d, heldBy })).rejects.toThrow('that file is open in the tab "aspirin.meno"; save there, or close it first.');
    expect(d.written.get("/w/aspirin.meno")).toBe("PK the other tab's");
    expect(d.done.some((x) => x.startsWith("write"))).toBe(false);
    // (as a save's failure is said)
    const said = await writtenWhere("/w/aspirin.meno", bytes, { ...d, heldBy }).catch((e: Error) => `Save failed: ${e.message}`);
    expect(said).toBe('Save failed: that file is open in the tab "aspirin.meno"; save there, or close it first.');
    // (its own file, and one no tab holds)
    expect((await writtenWhere("/w/mine.meno", bytes, { ...d, heldBy })).kept).toBe("/w/mine.meno");
    expect((await writtenWhere("/w/free.meno", bytes, { ...d, heldBy })).kept).toBe("/w/free.meno");
    expect([...d.written.keys()].sort()).toEqual(["/w/aspirin.meno", "/w/free.meno", "/w/mine.meno"]);
    expect(d.written.get("/w/mine.meno")).toBe("PK new");
  });

  it("is never written over a file another tab is saving to: of two saves to one new file at once, the first is written and the second refused, nothing of it written, both tabs as they were", async () => {
    const d = disk({ "/w/one.meno": "PK one", "/w/two.meno": "PK two" });
    // (two tabs, each saved to its own file; each saving to the same new file at once)
    const saved: Record<string, string> = { t1: "/w/one.meno", t2: "/w/two.meno" };
    const away = [setSavedPathOf("t1", () => saved.t1), setSavedPathOf("t2", () => saved.t2)];
    const tabs = [
      { id: "t1", openedFrom: "/w/one.meno", label: "one.meno" },
      { id: "t2", openedFrom: "/w/two.meno", label: "two.meno" },
    ];
    // (the first one's write held part way, as a large file is written)
    let finish = () => {};
    const slow = { ...d, write: (path: string, b: Uint8Array, keepOld: boolean) => new Promise<string | null>((done) => (finish = () => void d.write(path, b, keepOld).then(done))) };
    const unclaimed: (() => void)[] = [];
    const ways = (id: string) => ({ heldBy: (real: string) => heldElsewhere(real, id, tabs), claim: (real: string) => void unclaimed.push(writingTo(id, real)) });
    const first = writtenWhere("/w/new.meno", new TextEncoder().encode("PK first"), { ...slow, ...ways("t1") });
    while (!unclaimed.length) await Promise.resolve();
    // (the second, while the first is being written: refused, naming the tab saving there)
    const second = await writtenWhere("/w/new.meno", new TextEncoder().encode("PK second"), { ...d, ...ways("t2") }).catch((e: Error) => `Save failed: ${e.message}`);
    expect(second).toBe('Save failed: that file is open in the tab "one.meno"; save there, or close it first.');
    finish();
    expect((await first).kept).toBe("/w/new.meno");
    // (the first tab holds it as saved; its mark taken away)
    saved.t1 = "/w/new.meno";
    for (const u of unclaimed) u();
    expect(d.written.get("/w/new.meno")).toBe("PK first");
    expect(d.done.filter((x) => x.startsWith("write"))).toEqual(["write /w/new.meno"]);
    // (the second tab as it was: its own file untouched, still where it is saved - and Save As onto the file now saved there refused too)
    expect(d.written.get("/w/two.meno")).toBe("PK two");
    expect(heldElsewhere("/w/new.meno", "t2", tabs)).toBe("one.meno");
    expect(heldElsewhere("/w/two.meno", "t1", tabs)).toBe("two.meno");
    for (const a of away) a();
  });

  it("keeps the file it was saved over beside it only where asked of that file, and says where", async () => {
    const d = disk({ "/w/a.meno": "PK damaged" });
    const keepOld = (path: string) => path === "/w/a.meno";
    expect(await writtenWhere("/W/A.meno", bytes, { ...d, keepOld })).toEqual({ kept: "/w/a.meno", old: "/w/a.meno.bak" });
    expect(d.written.get("/w/a.meno.bak")).toBe("PK damaged");
    expect(await writtenWhere("/w/b.meno", bytes, { ...d, keepOld })).toEqual({ kept: "/w/b.meno", old: null });
    // (a save not asked to: none)
    const plain = disk({ "/w/a.meno": "PK old" });
    expect((await writtenWhere("/w/a.meno", bytes, plain)).old).toBeNull();
    expect([...plain.written.keys()]).toEqual(["/w/a.meno"]);
  });
});

describe("a workspace that left something out as it opened, saved", () => {
  const left = { left: { picture: 1 }, kept: false };
  it("keeps the file it was opened from beside the first save over it - its only copy of what was left out", () => {
    expect(keepsOld("/w/a.meno", "/w/a.meno", false, left)).toBe(true);
    // (not once kept: the file saved then holds nothing of it)
    expect(keepsOld("/w/a.meno", "/w/a.meno", false, { ...left, kept: true })).toBe(false);
  });
  it("keeps no other file, and none where nothing was left out", () => {
    expect(keepsOld("/w/b.meno", "/w/a.meno", false, left)).toBe(false);
    expect(keepsOld("/w/a.meno", null, false, left)).toBe(false);
    expect(keepsOld("/w/a.meno", "/w/a.meno", false, null)).toBe(false);
    // (as before: a file it last saved still holding one it cannot keep)
    expect(keepsOld("/w/a.meno", "/w/a.meno", true, null)).toBe(true);
    expect(keepsOld("/w/b.meno", "/w/a.meno", true, null)).toBe(false);
    // (whichever file it is that has one the new one has not, and no job's folder)
    expect([keepsOld("/w/b.meno", "/w/a.meno", false, null, true), keepsOld("/w/b.meno", null, false, null, true)]).toEqual([true, true]);
  });
});

describe("R, S, E and Z in a picture of the drawing (the maintainer, 2026-10-21)", () => {
  // (an invented pent-3-en-2-ol, drawn: its double bond E, its centre S, by ids that are not positions)
  const L = NOMINAL_BOND_LENGTH;
  const at = (id: number, x: number, y: number, el = "C") => ({ id, x: x * L, y: y * L, r: 0.9, el });
  const model: Model = {
    atoms: [at(1, 0, 0), at(2, 0.87, 0.5), at(3, 1.73, 0), at(4, 2.6, 0.5), at(5, 2.6, 1.5, "O"), at(6, 3.46, 0)],
    bonds: [
      { id: 11, a: 1, b: 2, order: 1 },
      { id: 12, a: 2, b: 3, order: 2 },
      { id: 13, a: 3, b: 4, order: 1 },
      { id: 14, a: 4, b: 5, order: 1 },
      { id: 15, a: 4, b: 6, order: 1 },
    ],
  };
  const marks = { valence: new Map(), centres: new Map([[4, "S" as const]]), doubleBonds: new Map([[12, "E" as const]]) };
  const aromatic = { aromaticEnabled: false, aromaticRings: {} };
  // (the letters alone, for the places; in parentheses, for how they are written)
  const bare = { ...ACS_1996, stereoDescriptors: "plain" as const };

  it("puts them where the canvas puts them, at the canvas's size without its floor for the screen", () => {
    const { layout, opts } = drawingLayout(model, { ...aromatic, shownMarks: marks }, bare);
    const items = layout.texts.filter((t) => t.text === "S" || t.text === "E");
    expect(items.map((t) => t.text).sort()).toEqual(["E", "S"]);
    // (the known answer: the canvas's own placing - ChemMarks2D's, at a zoom its floor does not reach)
    const size = opts.fontPx * MARK_SCALE;
    const laid = new Map(model.atoms.map((a) => [a.id, a]));
    const boxes = new Map<number, ReturnType<typeof labelBox>>();
    for (const t of layout.texts) if (t.atom != null) boxes.set(model.atoms[t.atom].id, labelBox(t, t.fontPx, labelSetOf(opts)));
    const canvas = stereoPlaces({
      model: { atoms: model.atoms.map((a) => ({ ...a, ...laid.get(a.id) })), bonds: model.bonds },
      centres: marks.centres,
      doubleBonds: marks.doubleBonds,
      boxes,
      half: (cip) => ({ x: (size * stereoTextEms(cip, false)) / 2, y: size * MARK_HALF_HEIGHT }),
      apart: MARKS_APART * size,
      off: STEREO_GAP * opts.fontPx,
      bond: L,
    });
    for (const p of canvas) {
      const t = items.find((i) => i.text === p.text)!;
      const w = runsWidth(t.runs!, t.fontPx, labelSetOf(opts));
      const first = runsWidth([t.runs![0]], t.fontPx, labelSetOf(opts));
      // (a text is placed by its first letter's middle: its own middle is where the canvas puts the mark)
      expect(t.x + w / 2 - first / 2).toBeCloseTo(p.x, 9);
      expect(t.y).toBeCloseTo(p.y, 9);
      expect(t.fontPx).toBeCloseTo(size, 12);
      expect(t.runs).toEqual([{ text: p.text, italic: true }]);
    }
  });

  it("writes them as the canvas does - in parentheses where the style says so - and has none where none are shown", () => {
    const style = { ...ACS_1996, stereoDescriptors: "parentheses" as const };
    const { layout } = drawingLayout(model, { ...aromatic, shownMarks: marks }, style);
    const s = layout.texts.find((t) => t.text === "(S)");
    expect(s?.runs).toEqual([{ text: "(" }, { text: "S", italic: true }, { text: ")" }]);
    expect(drawingLayout(model, aromatic, ACS_1996).layout.texts.some((t) => t.text === "S" || t.text === "E")).toBe(false);
    // (marks of atoms the picture does not hold: none of its)
    const elsewhere = { valence: new Map(), centres: new Map([[99, "R" as const]]), doubleBonds: new Map() };
    expect(drawingLayout(model, { ...aromatic, shownMarks: elsewhere }, ACS_1996).layout.texts.some((t) => t.text === "R")).toBe(false);
  });

  it("stands R or S half a capital's height off its atom by default (GR-11.1), and as near as a style sets it", () => {
    // (an invented centre with its two bonds to the left: the widest gap, and so its S, to the right, level with it)
    const centre: Model = {
      atoms: [at(7, 0, 0), at(8, -0.87, -0.5), at(9, -0.87, 0.5)],
      bonds: [
        { id: 21, a: 7, b: 8, order: 1 },
        { id: 22, a: 7, b: 9, order: 1 },
      ],
    };
    const shown = { valence: new Map(), centres: new Map([[7, "S" as const]]), doubleBonds: new Map() };
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    // (the known answer: a C's height in the labels' typeface is about 0.7 of their size, half of it 0.35 -
    // the default, within a hundredth of the typeface's own capital)
    expect(style.stereoDescriptorGap).toBe(0.35);
    expect(Math.abs(style.stereoDescriptorGap - labelFont(style.fontFamily).capHeight / 2)).toBeLessThan(0.01);
    const gapOf = (gap: number) => {
      const { layout, opts } = drawingLayout(centre, { ...aromatic, shownMarks: shown }, { ...style, stereoDescriptorGap: gap });
      const t = layout.texts.find((i) => i.text === "S")!;
      const size = opts.fontPx * MARK_SCALE;
      // (in the drawing's own units, 10 pt labels on a 14.4 pt bond)
      expect(opts.fontPx).toBeCloseTo((L * 10) / 14.4, 9);
      expect(t.y).toBeCloseTo(0, 9);
      // (from the atom to the nearer side of the letter: its middle less half its width)
      return { gap: t.x - (size * stereoTextEms("S", false)) / 2, fontPx: opts.fontPx };
    };
    const iupac = gapOf(style.stereoDescriptorGap);
    expect(iupac.gap).toBeCloseTo(0.35 * iupac.fontPx, 9);
    expect(iupac.gap / L).toBeCloseTo((0.35 * 10) / 14.4, 9);
    // (the nearer distance Meno drew before, kept as a value of the style)
    const nearer = gapOf(0.15);
    expect(nearer.gap).toBeCloseTo(0.15 * nearer.fontPx, 9);
    expect(nearer.gap / L).toBeCloseTo((0.15 * 10) / 14.4, 9);
  });

  it("moves only how far off its atom R or S stands: not its side, nor an E or Z", () => {
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const placed = (gap: number) => {
      const { layout } = drawingLayout(model, { ...aromatic, shownMarks: marks }, { ...style, stereoDescriptorGap: gap });
      return { s: layout.texts.find((t) => t.text === "S")!, e: layout.texts.find((t) => t.text === "E")! };
    };
    const [far, near] = [placed(0.35), placed(0.15)];
    const c = model.atoms.find((a) => a.id === 4)!;
    const way = (t: { x: number; y: number }) => Math.atan2(t.y - c.y, t.x - c.x);
    // (the S on the same side of its atom at either distance, the further one further)
    expect(way(far.s)).toBeCloseTo(way(near.s), 6);
    expect(Math.hypot(far.s.x - c.x, far.s.y - c.y)).toBeGreaterThan(Math.hypot(near.s.x - c.x, near.s.y - c.y));
    // (the E beside its bond's middle, where it was)
    expect([far.e.x, far.e.y]).toEqual([near.e.x, near.e.y]);
  });

  it("keeps one put by hand where it was put, in ems of the labels from its atom", () => {
    const moved: Model = { ...model, atoms: model.atoms.map((a) => (a.id === 4 ? { ...a, stereoAt: { x: 0, y: 2 } } : a)) };
    const { layout, opts } = drawingLayout(moved, { ...aromatic, shownMarks: marks }, bare);
    const t = layout.texts.find((i) => i.text === "S")!;
    const w = runsWidth(t.runs!, t.fontPx, labelSetOf(opts));
    const first = runsWidth([t.runs![0]], t.fontPx, labelSetOf(opts));
    const c = moved.atoms.find((a) => a.id === 4)!;
    expect(t.x + w / 2 - first / 2).toBeCloseTo(c.x, 9);
    expect(t.y).toBeCloseTo(c.y + 2 * opts.fontPx, 9);
  });
});
