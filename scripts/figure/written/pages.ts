/**
 * The pages compared: common molecules and made-up pages that between them
 * hold the kinds of things a page can hold. Each builds what is put on the
 * page as a copy carries it (store/types `Drawn`), and may set the style,
 * aromatic circles, or act on the store once it is there. Units are the
 * page's: a bond is 1.8, y up.
 */
import type { EditorStore } from "../../../src/ui/features/Workspace/store";
import { drawnFromSmilesOff } from "../../../src/ui/features/Workspace/utils/smilesDrawn";

export type Bits = Record<string, any> & { atoms: any[]; bonds: any[] };
export type PageSpec = {
  id: string;
  name: string;
  style?: string;
  circles?: boolean;
  build: () => Promise<Bits>;
  after?: (store: EditorStore) => void | Promise<void>;
};

let next = 1;
const empty = (): Bits => ({ atoms: [], bonds: [] });

const middleOf = (atoms: any[]) => {
  const xs = atoms.map((a) => a.x);
  const ys = atoms.map((a) => a.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
};

/** A SMILES laid out as the app lays it out, its middle at (x, y), with ids of its own. */
async function mol(smiles: string, x = 0, y = 0): Promise<Bits> {
  const m = await drawnFromSmilesOff(smiles);
  if (!m.atoms.length) throw new Error(`nothing drawn for ${smiles}`);
  const mid = middleOf(m.atoms);
  const atomIds = new Map(m.atoms.map((a) => [a.id, next++]));
  const bondIds = new Map(m.bonds.map((b) => [b.id, next++]));
  return {
    atoms: m.atoms.map((a) => ({ ...a, id: atomIds.get(a.id)!, x: a.x - mid.x + x, y: a.y - mid.y + y })),
    bonds: m.bonds.map((b: any) => ({ ...b, id: bondIds.get(b.id)!, a: atomIds.get(b.a)!, b: atomIds.get(b.b)!, ...(b.narrow != null ? { narrow: atomIds.get(b.narrow) } : {}) })),
  };
}

const join = (...parts: Bits[]): Bits => {
  const out = empty();
  for (const p of parts)
    for (const [k, v] of Object.entries(p)) {
      if (Array.isArray(v)) out[k] = [...(out[k] ?? []), ...v];
      else out[k] = { ...(out[k] ?? {}), ...(v as object) };
    }
  return out;
};

const atom = (el: string, x: number, y: number, more: object = {}) => ({ id: next++, el, x, y, ...more });
const bond = (a: { id: number }, b: { id: number }, more: object = {}) => ({ id: next++, a: a.id, b: b.id, order: 1, ...more });
const arrow = (x: number, y: number, length: number, more: object = {}) => ({ id: next++, x, y, angle: 0, length, ...more });
const words = (x: number, y: number, text: string, more: object = {}) => ({ id: next++, x, y, text, ...more });
const only = (more: Record<string, unknown[]>): Bits => ({ atoms: [], bonds: [], ...more });

const smiles = (id: string, name: string, s: string, more: Partial<PageSpec> = {}): PageSpec => ({ id, name, build: () => mol(s), ...more });

const ASPIRIN = "CC(=O)Oc1ccccc1C(=O)O";
const ALANINES = "C[C@H](N)C(=O)O.CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O.C[C@@H]1CC[C@H]([C@@H](C1)O)C(C)C";

/** A reaction with its plus, arrow and words. */
async function scheme(): Promise<Bits> {
  const a = await mol("CC(=O)O", -10, 0);
  const b = await mol("CCO", -5, 0);
  const c = await mol("CCOC(C)=O", 9, 0);
  const ar = arrow(2.5, 0, 6);
  return join(a, b, c, only({
    arrows: [ar],
    pluses: [{ id: next++, x: -7.4, y: 0 }],
    captions: [words(2.5, 1.2, "H2SO4 (cat.)", { arrow: ar.id }), words(2.5, -1.5, "reflux, 2 h\n82%", { arrow: ar.id }), words(-10, -3.2, "1"), words(9, -3.2, "2, 95% yield")],
  }));
}

export const PAGES: PageSpec[] = [
  smiles("aspirin", "Aspirin", ASPIRIN),
  smiles("caffeine", "Caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"),
  smiles("stereo-small", "Wedges and hashes: alanine, ibuprofen, menthol", ALANINES),
  smiles("morphine", "Morphine: fused stereocentres, crossing bonds", "CN1CC[C@]23c4c5ccc(O)c4O[C@H]2[C@@H](O)C=C[C@H]3[C@H]1C5"),
  smiles("glucose", "Glucose, sucrose", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@@](CO)(O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@@H]1O"),
  smiles("cubane", "Cubane and adamantane: gaps at crossings", "C12C3C4C1C5C4C3C25.C1C2CC3CC1CC(C2)C3"),
  smiles("macrocycle", "Erythronolide-like macrocycle", "CC[C@H]1OC(=O)[C@H](C)[C@@H](O)[C@H](C)[C@@H](O)[C@](C)(O)C[C@@H](C)C(=O)[C@H](C)[C@@H](O)[C@]1(C)O"),
  smiles("double-bonds", "Double and triple bonds: retinol, an enyne, CO2", "CC1=C(C(CCC1)(C)C)/C=C/C(=C/C=C/C(=C/CO)/C)/C.C#CC=CC#N.O=C=O"),
  smiles("charges", "Charges and salts", "[O-][N+](=O)c1ccccc1.CC(=O)[O-].[Na+].[Mg+2].[Cl-].[Cl-].C[N+](C)(C)C.[CH2-][S+](C)C"),
  smiles("radicals", "Radicals and ions of carbon", "CC1(C)CCCC(C)(C)N1[O].[CH3].[CH2+]C=C.[O]O"),
  smiles("isotopes", "Isotopes", "[13CH3]C(=O)O.[2H]OC([2H])([2H])[2H].OC[C@H]1OC(O)[C@H]([18F])[C@@H](O)[C@@H]1O.[14C]"),
  smiles("labels", "Labels with subscripts, both ways round", "OC(=O)c1cc(C(F)(F)F)c(S(=O)(=O)O)cc1[N+](=O)[O-].NCCS.[NH4+].O.CP(=O)(O)O"),
  smiles("metals", "Dative bonds: cisplatin, a phosphine gold chloride", "[NH3]->[Pt](Cl)(Cl)<-[NH3].c1ccc(cc1)P(c1ccccc1)(c1ccccc1)->[Au]Cl"),
  smiles("circles", "Aromatic circles: naphthalene, indole, pyridinium", "c1ccc2ccccc2c1.c1ccc2[nH]ccc2c1.C[n+]1ccccc1.[cH-]1cccc1", { circles: true }),
  smiles("rgroups", "R groups and atom lists", "[*:1]c1ccc([*:2])cc1C(=O)[*]"),
  {
    id: "bond-kinds",
    name: "Each look of a bond",
    build: async () => {
      const kinds: object[] = [
        { stereo: "up" }, { stereo: "down" }, { stereo: "wavy" }, { stereo: "either", order: 2 },
        { display: "bold" }, { display: "hashed" }, { display: "dashed" }, { display: "wedge" },
        { dative: true }, { hydrogen: true }, { coordination: true }, { order: 3 },
        { order: 2, doubleMode: "left" }, { order: 2, doubleMode: "center" }, { order: 2, display: "dashed" }, { order: 2, display: "bold" },
      ];
      const out = empty();
      kinds.forEach((k, i) => {
        const x = (i % 4) * 4.5 - 7;
        const y = 4 - Math.floor(i / 4) * 2.6;
        const a = atom("C", x, y);
        const b = atom("C", x + 1.56, y + 0.9);
        const c = atom("C", x + 3.12, y);
        out.atoms.push(a, b, c);
        out.bonds.push(bond(a, b, { ...k, ...("stereo" in k || "dative" in k ? { narrow: a.id } : {}) }), bond(b, c));
      });
      return out;
    },
  },
  {
    id: "atom-numbers",
    name: "Atom numbers and shown stereo descriptors",
    build: async () => {
      const m = await mol("C[C@H](O)/C=C/[C@@H](N)CC(=O)O");
      m.atoms.forEach((a, i) => {
        a.numberShown = "order";
        if (a.stereo != null || i === 1 || i === 5) a.stereoShown = true;
      });
      m.bonds.forEach((b) => {
        if (b.order === 2) b.stereoShown = true;
      });
      return m;
    },
  },
  {
    id: "colours",
    name: "Coloured atoms and bonds",
    build: async () => {
      const m = await mol(ASPIRIN);
      m.atoms.forEach((a, i) => i % 2 === 0 && (a.color = "#cd4560"));
      m.bonds.forEach((b, i) => i % 3 === 0 && (b.color = "#317689"));
      return m;
    },
  },
  {
    id: "highlights",
    name: "Highlighted atoms and bonds",
    build: async () => {
      const m = await mol("CC(C)Cc1ccc(cc1)C(C)C(=O)O");
      m.atoms.slice(0, 6).forEach((a) => (a.highlight = "#ebb3be"));
      m.bonds.slice(0, 5).forEach((b) => (b.highlight = "#ebb3be"));
      m.atoms.slice(-3).forEach((a) => (a.highlight = "#b2d9e4"));
      m.bonds.slice(-2).forEach((b) => (b.highlight = "#b2d9e4"));
      return m;
    },
  },
  {
    id: "ring-fills",
    name: "Filled rings",
    build: () => mol("c1ccc2c(c1)ccc1c2ccc2ccccc21"),
    after: async (store) => {
      const { ringsOf } = await import("../../../src/ui/features/Workspace/utils/rings");
      const rings = ringsOf(store.getState().model);
      store.getState().fillRings?.(rings.slice(0, 2).map((r) => r.key), "#b2d9e4");
    },
  },
  { id: "scheme", name: "A reaction: plus, arrow, reagents over and under, numbers", build: scheme },
  {
    id: "arrow-kinds",
    name: "Each kind of arrow",
    build: async () => {
      const kinds: object[] = [{}, { kind: "equilibrium" }, { kind: "equilibrium", full: true }, { kind: "retrosynthetic" }, { kind: "noReaction" }, { heads: 2 }, { heads: 0 }, { dash: true }, { weight: "thin" }, { weight: "thick" }, { corners: [{ along: 0.5, across: 1 }] }, { color: "#cd4560" }, { kind: "retrosynthetic", dash: true }, { corners: [{ along: 0.3, across: 0.9 }, { along: 0.7, across: -0.9 }], weight: "thick" }];
      const arrows = kinds.map((k, i) => arrow((i % 3) * 7 - 7, 6 - Math.floor(i / 3) * 2.6, 5, k));
      const tilted = [arrow(7, -4.4, 4, { angle: 0.6 }), arrow(12, 0, 4, { angle: -1.57, kind: "equilibrium" })];
      return only({ arrows: [...arrows, ...tilted], pluses: [{ id: next++, x: 12, y: -4 }] });
    },
  },
  {
    id: "electron-arrows",
    name: "Electron-pushing arrows",
    build: async () => {
      const a = await mol("CC(=O)C", -4, 0);
      const b = await mol("[OH-]", -8.5, 0);
      const c = await mol("CC(C)(C)Br", 5, 0);
      const carbonyl = a.bonds.find((x: any) => x.order === 2)!;
      const cbr = c.bonds.find((x: any) => c.atoms.some((t) => t.el === "Br" && (t.id === x.a || t.id === x.b)))!;
      const br = c.atoms.find((t) => t.el === "Br")!;
      return join(a, b, c, only({
        relations: [
          { id: next++, kind: "electrons", ends: [{ atom: b.atoms[0].id }, { atom: a.atoms[1].id }] },
          { id: next++, kind: "electrons", ends: [{ bond: carbonyl.id }, { atom: carbonyl.a === a.atoms[1].id ? carbonyl.b : carbonyl.a }] },
          { id: next++, kind: "electrons", ends: [{ bond: cbr.id }, { atom: br.id }], shape: { half: true } },
        ],
      }));
    },
  },
  {
    id: "links",
    name: "Arrows between atoms",
    build: async () => {
      const m = await mol("Cc1cccc(C)c1C(=O)NC");
      return join(m, only({
        relations: [
          { id: next++, kind: "link", ends: [{ atom: m.atoms[0].id }, { atom: m.atoms[m.atoms.length - 1].id }] },
          { id: next++, kind: "link", ends: [{ atom: m.atoms[2].id }, { atom: m.atoms[6].id }], shape: { dash: true, heads: [true, true], head: "filled" }, color: "#317689" },
        ],
      }));
    },
  },
  {
    id: "cycle",
    name: "A catalytic cycle with arrows in and out",
    build: async () => {
      const cycle = { id: next++, x: 0, y: 0, r: 5, branches: [{ at: 0.8, way: "in" }, { at: 2.4, way: "out" }, { at: 4.4, way: "in" }] };
      return only({
        cycles: [cycle],
        captions: [
          words(0, 7, "Pd(0)L2"), words(7.5, 0, "Ar-Pd(II)L2-X"), words(0, -7, "Ar-Pd(II)L2-R"),
          words(7, 6, "Ar-X", { branch: { cycle: cycle.id, at: 0.8, way: "in" } }),
          words(-8, 5, "Ar-R", { branch: { cycle: cycle.id, at: 2.4, way: "out" } }),
          words(-6, -6, "R-B(OH)2", { branch: { cycle: cycle.id, at: 4.4, way: "in" } }),
        ],
      });
    },
  },
  {
    id: "words-layout",
    name: "Words in lines: aligned left, right, justified, wrapped",
    build: async () => {
      const text = "A mixture of the aldehyde (1.0 equiv) and the ylide (1.2 equiv) in THF was stirred at room temperature overnight, then poured into water.";
      return only({
        captions: [
          words(-8, 8, text, { width: 12, align: "left" }), words(8, 8, text, { width: 12, align: "right" }),
          words(-8, -6, text, { width: 12, align: "justify" }), words(8, -6, "one\ntwo lines, centred\nthree", { lines: 1.5 }),
        ],
      });
    },
  },
  {
    id: "words-marks",
    name: "Words with subscripts, superscripts, bold, italics, colour",
    build: async () => {
      const at = (text: string, part: string, more: object, from = 0) => {
        const i = text.indexOf(part, from);
        return { from: i, to: i + part.length, ...more };
      };
      const a = "H2SO4, NaHCO3 (aq.), 13C NMR, Ca2+, SO42-";
      const b = "trans-isomer, KHMDS, -78 oC, Bold and Red";
      return only({
        captions: [
          words(0, 3, a, { marks: [at(a, "2", { script: "sub" }), at(a, "4", { script: "sub" }), at(a, "3", { script: "sub" }, 8), at(a, "13", { script: "super" }), at(a, "2+", { script: "super" }), at(a, "4", { script: "sub" }, 36), at(a, "2-", { script: "super" }, 36)].sort((p, q) => p.from - q.from) }),
          words(0, 0, b, { marks: [at(b, "trans", { italic: true }), at(b, "o", { script: "super" }, b.indexOf("-78")), at(b, "Bold", { bold: true }), at(b, "Red", { color: "#cd4560" })] }),
          words(0, -3, "Plain caption with alpha-beta: \u03b1 \u03b2 \u03b3 \u0394 \u2021 \u00b0 \u00b5 \u2192 \u00d7 \u00b1", {}),
        ],
      });
    },
  },
  {
    id: "words-cuts",
    name: "Bold, italic and bold italic words, of Meno's typeface and the system's; bold Japanese",
    build: async () => {
      const text = "Yield 82%, VAWa fjord, tert-butyl; ";
      const three = [{ bold: true }, { italic: true }, { bold: true, italic: true }];
      const marks = three.map((as, i) => ({ from: i * text.length, to: (i + 1) * text.length, ...as }));
      const line = (y: number, more: object) => words(0, y, text.repeat(3).trimEnd(), { size: 9, marks, ...more });
      return only({
        captions: [
          line(5, {}), line(3, { font: "Arial" }), line(1, { font: "Times New Roman" }), line(-1, { font: "Helvetica" }),
          words(0, -3, "Compound 12 in \u6c34 at pH 7", { marks: [{ from: 0, to: 25, bold: true }] }),
        ],
      });
    },
  },
  {
    id: "words-own",
    name: "Words of their own size and typeface, Japanese",
    build: async () => only({
      captions: [
        words(0, 4, "Large words at 18 pt", { size: 18 }), words(0, 1.5, "Times New Roman, 12 pt, fjVAWa.", { font: "Times New Roman", size: 12 }),
        words(0, -0.5, "IBM Plex Sans, 12 pt, fjVAWa.", { font: "IBM Plex Sans", size: 12 }), words(0, -2.5, "Courier New 10 pt: 0123456789", { font: "Courier New", size: 10 }),
        words(0, -4.5, "\u5408\u6210\u7d4c\u8def\u306e\u691c\u8a0e (\u53ce\u7387 82%)", {}),
      ],
    }),
  },
  {
    id: "words-japanese",
    name: "Japanese words beside typefaces that have none, bold and italic",
    build: async () => {
      const text = "\u53ce\u7387 82% \u5ba4\u6e29, \u6c34 (aq.)";
      return only({
        captions: [
          words(0, 4, text, { size: 12 }), words(0, 2, text, { font: "Times New Roman", size: 12 }), words(0, 0, text, { font: "Arial", size: 12 }),
          words(0, -2, text, { size: 12, marks: [{ from: 0, to: 6, bold: true }, { from: 7, to: 10, italic: true }] }),
        ],
      });
    },
  },
  {
    id: "magnified",
    name: "Structures shown at 200 %, 100 % and 50 %, with numbers, a wedge, a charge",
    build: async () => {
      const at = async (x: number, k: number) => {
        const m = await mol("C[C@H](N)C(=O)[O-]", x, 0);
        return { ...m, atoms: (m.atoms as any[]).map((a) => ({ ...a, x: x + (a.x - x) * k, y: a.y * k, ...(k === 1 ? {} : { magnified: k }), numberShown: "order" })) };
      };
      return join(await at(-9, 2), await at(1, 1), await at(6, 0.5));
    },
  },
  {
    id: "shapes",
    name: "Rectangles, ellipses, lines, under a molecule",
    build: async () => {
      const m = await mol("c1ccccc1O", 0, 0);
      const shape = (kind: string, x0: number, y0: number, x1: number, y1: number, more: object = {}) => ({ id: next++, kind, x0, y0, x1, y1, ...more });
      return join(m, only({
        shapes: [
          shape("rect", -4, -3, 4, 3, { fill: "#b2d9e4" }), shape("rect", 5, -3, 11, 3, { radius: 1, stroke: "#317689", width: 2 }),
          shape("ellipse", -12, -3, -5, 3, { stroke: "#cd4560", fill: "#ebb3be", width: 1.5 }), shape("line", -12, -4.5, 11, -4.5, { dash: true, width: 1 }),
          shape("rect", -12, 4, -5, 7, { dash: true }), shape("ellipse", 5, 4, 11, 7, { dash: true }), shape("line", -3, 4, 3, 7, {}),
        ],
      }));
    },
  },
  {
    id: "front-and-back",
    name: "Things brought over others: a box over a ring, words over the box, orbitals over bonds, an arrow over another, a box over a molecule in 3D",
    build: async () => {
      const phenol = await mol("c1ccccc1O", -9, 0);
      const benzene = await mol("c1ccccc1", 0, 0);
      const box = (x0: number, x1: number, fill: string, level: number) => ({ id: next++, kind: "rect", x0, y0: -1.2, x1, y1: 1.2, fill, level });
      const lobes = (i: number, more: object = {}) => ({ id: next++, kind: "orbital", ends: [{ atom: benzene.atoms[i].id }], shape: { form: "p", way: 90 }, ...more });
      return join(phenol, benzene, only({
        shapes: [box(-9, -5, "#b2d9e4", 1), box(8, 10, "#ebb3be", 2)],
        captions: [words(-7, 0, "over it", { level: 2 })],
        relations: [lobes(0, { level: 1 }), lobes(1, { level: 1 }), lobes(3), lobes(4)],
        arrows: [arrow(0, -6, 6, { color: "#317689", level: 1 }), arrow(0, -6, 6, { angle: Math.PI / 5 })],
        molecules3d: [ethanol(8, 0)],
      }));
    },
  },
  {
    id: "ink",
    name: "Writing by hand: pen and marker",
    build: async () => {
      const m = await mol("CC(=O)Nc1ccc(O)cc1");
      const stroke = (f: (t: number) => [number, number], p = 0.5) => ({ points: Array.from({ length: 41 }, (_, i) => [...f(i / 40), p]).flat(), pressure: true });
      return join(m, only({
        inks: [
          { id: next++, pen: "pen", width: 1, strokes: [stroke((t) => [-6 + 5 * t, 3.5 + Math.sin(t * 12) * 0.6])] },
          { id: next++, pen: "pen", width: 2, color: "#cd4560", strokes: [stroke((t) => [3 + 2.5 * Math.cos(t * 6.3), 2.5 * Math.sin(t * 6.3)])] },
          { id: next++, pen: "marker", width: 1, color: "#f5d90a", strokes: [stroke((t) => [-5 + 10 * t, 0], 0.5)] },
        ],
      }));
    },
  },
  smiles("style-acs", "ACS 1996: aspirin, a stereocentre, a charge", ASPIRIN + ".C[C@H](N)C(=O)[O-]", { style: "acs1996" }),
  smiles("style-rsc", "RSC", ASPIRIN + ".C[C@H](N)C(=O)[O-]", { style: "rsc" }),
  smiles("style-wiley", "Wiley", ASPIRIN + ".C[C@H](N)C(=O)[O-]", { style: "wiley" }),
  smiles("style-nature", "Nature", ASPIRIN + ".C[C@H](N)C(=O)[O-]", { style: "nature" }),
  { id: "scheme-acs", name: "The reaction in ACS 1996", style: "acs1996", build: scheme },
  {
    id: "typed-labels",
    name: "Abbreviations and labels typed at an end",
    build: async () => {
      const m = await mol("c1ccc(cc1)C(C)(C)C");
      const out = join(m, empty());
      const ends = ["Ph", "OMe", "CO2Et", "NHBoc", "TBSO", "i-Pr", "PPh3", "n-Bu"];
      ends.forEach((el, i) => {
        const x = (i % 4) * 4 - 6;
        const y = i < 4 ? 4.5 : -4.5;
        const a = atom("C", x, y);
        const b = atom(el, x + 1.56, y + 0.9, { typed: el });
        out.atoms.push(a, b);
        out.bonds.push(bond(a, b));
      });
      return out;
    },
  },
  {
    id: "brackets",
    name: "A repeat unit in brackets, as a file gives it",
    build: async () => {
      const m = await mol("CCOCCOCCO");
      for (const i of [1, 2, 3]) m.atoms[i].sgroups = [{ id: 9000, type: "SRU", label: "n" }];
      return m;
    },
  },
  {
    id: "chair-haworth",
    name: "A chair and a Haworth ring put from Quick Add",
    build: async () => only({}),
    after: (store) => {
      store.getState().putChair({ x: -5, y: 0 });
      store.getState().putHaworth({ x: 5, y: 0 });
    },
  },
  {
    id: "molecule-3d",
    name: "A molecule in 3D alone",
    build: async () => only({ molecules3d: [ethanol(0, 0)] }),
  },
  {
    id: "mixed-3d",
    name: "A drawing, an arrow and a molecule in 3D with a measured distance",
    build: async () => {
      const m = await mol("CCO", -6, 0);
      return join(m, only({ molecules3d: [{ ...ethanol(5, 0), measures: [{ id: 1, atoms: [0, 2] }] }], arrows: [arrow(-1, 0, 4)], captions: [words(-6, -3, "ethanol"), words(-1, 0.9, "MMFF")] }));
    },
  },
];

function ethanol(x: number, y: number) {
  const at: [string, number, number, number][] = [["C", -1.17, -0.39, 0], ["C", 0.0, 0.55, 0], ["O", 1.19, -0.22, 0], ["H", -2.09, 0.19, 0], ["H", -1.15, -1.02, 0.89], ["H", -1.15, -1.02, -0.89], ["H", -0.05, 1.19, 0.88], ["H", -0.05, 1.19, -0.88], ["H", 1.93, 0.39, 0]];
  const bonds = [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 7], [2, 8]].map(([a1, a2]) => ({ a1, a2, order: 1 }));
  return { atoms: at.map(([el, px, py, z]) => ({ el, x: px, y: py, z })), bonds, at: { x, y }, name: "ethanol" };
}
