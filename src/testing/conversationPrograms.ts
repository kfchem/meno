/**
 * The programs a conversation's 3D structure and figure read are made by, as a test puts them in place of the page's (conversation/
 * programs `setPrograms`): a conformer search that gives one ethanol, its geometry stated here, and a reader that gives the structure
 * a test hands it - each asked as the page asks its own, and each saying what it was asked. Nothing is started, nothing read, nothing sent.
 */
import { NOMINAL_BOND_LENGTH as L } from "../lib/chem/acs";
import type { ChemClient, Conformers } from "../lib/roles/client";
import type { WorkspaceDocument } from "../ui/features/Workspace/document";
import type { Programs } from "../ui/features/Workspace/conversation/programs";
import type { FigureSource } from "../ui/features/Workspace/components/readStructure";
import type { FigureResult, Unread } from "../ui/features/Workspace/utils/figurePlaces";
import type { Model } from "../ui/features/Workspace/store/types";

/** Ethanol in 3D, its heavy atoms first as drawn (C, C, O) and then its H's - one conformer, near its true shape (Å). */
export const ETHANOL_3D: Omit<Conformers, "chosen"> = {
  atoms: ["C", "C", "O", "H", "H", "H", "H", "H", "H"].map((el) => ({ el, charge: 0 })),
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 0, a2: 3, order: 1 },
    { a1: 0, a2: 4, order: 1 },
    { a1: 0, a2: 5, order: 1 },
    { a1: 1, a2: 6, order: 1 },
    { a1: 1, a2: 7, order: 1 },
    { a1: 2, a2: 8, order: 1 },
  ],
  frames: [[0, 0, 0, 1.52, 0, 0, 2.0, 1.35, 0, -0.36, 1.03, 0, -0.36, -0.51, 0.89, -0.36, -0.51, -0.89, 1.88, -0.51, 0.89, 1.88, -0.51, -0.89, 2.96, 1.33, 0]],
  energies: [-0.01],
  field: "UFF",
  how: [{ label: "Kept", text: "1 of 1 embedded (1 sought)" }],
  cip: { atoms: {}, bonds: {} },
  smiles: "CCO",
};

/**
 * Butan-2-ol in 3D, its heavy atoms first as drawn (C, C, C, C, O) and then its H's, one conformer near its true shape (Å): as each
 * stereoisomer is asked, its O on the side of the C-C-C plane that one's sense puts it (`mirrored`).
 */
export function butanol3d(sense: number): Omit<Conformers, "chosen"> {
  const z = sense < 0 ? 1 : -1;
  const xyz = [
    [0, 0, 0], [1.53, 0, 0], [2.04, 1.44, 0], [3.57, 1.44, 0], [2.0, -0.7, 1.15 * z],
    [-0.37, 1.03, 0], [-0.37, -0.51, 0.89], [-0.37, -0.51, -0.89], [1.9, -0.5, -0.9 * z], [1.67, 1.95, 0.89], [1.67, 1.95, -0.89],
    [3.94, 0.41, 0], [3.94, 1.95, 0.89], [3.94, 1.95, -0.89], [2.96, -0.7, 1.15 * z],
  ];
  const on = [0, 0, 0, 1, 2, 2, 3, 3, 3, 4];
  return {
    atoms: ["C", "C", "C", "C", "O", ...on.map(() => "H")].map((el) => ({ el, charge: 0 })),
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
      { a1: 2, a2: 3, order: 1 },
      { a1: 1, a2: 4, order: 1 },
      ...on.map((a, i) => ({ a1: a, a2: 5 + i, order: 1 as const })),
    ],
    frames: [xyz.flat()],
    energies: [-0.01],
    field: "UFF",
    how: [{ label: "Kept", text: "1 of 1 embedded (1 sought)" }],
    cip: { atoms: {}, bonds: {} },
    smiles: "CC(O)CC",
  };
}

/** Methanol drawn as a figure gives it, about its own middle: what a test's reader reads from any figure. */
export const METHANOL_READ: Model = {
  atoms: [
    { id: 1, el: "C", x: -L / 2, y: 0, r: 0.3 },
    { id: 2, el: "O", x: L / 2, y: 0, r: 0.3 },
  ],
  bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
};

/** The picture a test's page holds in the frame (`figurePictures`), and the one it holds outside. */
export const FIGURE_PICTURE = 1;
export const FIGURE_PICTURE_OUT = 2;
/** The PDF it holds in the frame, by its SHA-256, and the one outside. */
export const FIGURE_PDF = "b".repeat(64);
export const FIGURE_PDF_OUT = "c".repeat(64);

/** A picture in the frame (-5 to 70 across, -5 to 45 up) and one far outside, and a PDF, made small, in it and one outside. */
export function figurePictures(): Pick<WorkspaceDocument, "pictures" | "pdfs" | "nextPictureId" | "nextPdfId"> {
  const picture = (id: number, x: number, y: number) => ({ id, name: `scheme-${id}.png`, sha256: String(id).repeat(64), media: "image/png" as const, px: [60, 40] as [number, number], x, y, w: 6, h: 4 });
  const pdf = (id: number, sha256: string, x: number, y: number) => ({ id, name: `paper-${id}.pdf`, sha256, pages: [[612, 792]] as [number, number][], x, y, page: 0, icon: true });
  return { pictures: [picture(FIGURE_PICTURE, 22, 12), picture(FIGURE_PICTURE_OUT, 500, 12)], nextPictureId: 3, pdfs: [pdf(1, FIGURE_PDF, 22, 30), pdf(2, FIGURE_PDF_OUT, 600, 30)], nextPdfId: 3 };
}

/** What the test's programs were asked: each 3D structure's search, by its options; each figure read, from where and by whom. */
export type ProgramsAsked = { searched: Record<string, unknown>[]; read: { source: FigureSource; by?: "plugin" }[] };

/**
 * The test's programs: `conformers`, what the search gives - ethanol, unless said - after `until`, where it is given, or the end of the
 * turn, whichever comes first (then it fails, as a worker let go of fails); `read`, what a figure gives - methanol, unless said.
 */
export function testPrograms(o: { conformers?: Omit<Conformers, "chosen"> | ((sense: number) => Omit<Conformers, "chosen">); until?: Promise<void>; read?: FigureResult | Unread | ((by?: "plugin") => FigureResult | Unread) } = {}): Programs & { asked: ProgramsAsked } {
  const asked: ProgramsAsked = { searched: [], read: [] };
  return {
    asked,
    asked3d: async (signal) => {
      const chem = {
        request: async (op: string, args: Record<string, unknown>) => {
          if (op !== "conformers") throw new Error(`no ${op} here`);
          asked.searched.push(args);
          if (o.until)
            await new Promise<void>((done, fail) => {
              if (signal.aborted) return fail(new Error("Stopped"));
              signal.addEventListener("abort", () => fail(new Error("Stopped")), { once: true });
              void o.until!.then(done);
            });
          // (each stereoisomer asked, by the sense of its first centre, where the answer turns on it)
          const sense = (args.isomers as { centres?: { sense?: number }[] }[] | undefined)?.[0]?.centres?.[0]?.sense ?? 1;
          return { isomers: [typeof o.conformers === "function" ? o.conformers(sense) : (o.conformers ?? ETHANOL_3D)] };
        },
      } as unknown as ChemClient;
      // (the plugin that finds stereoisomers: none it reads as stereogenic - Meno's own reading counts them - and each one Meno asks for made whole as asked)
      const stereo = {
        request: async (op: string, args: { configured?: unknown }) => {
          if (op === "stereo_elements") return { read: true, elements: [] };
          if (op === "stereoisomers") return { free: false, isomers: [{ configured: args.configured, smiles: "" }] };
          throw new Error(`no ${op} here`);
        },
      } as unknown as ChemClient;
      return { chem, stereo, options: {}, draws: false };
    },
    read: async (source, by) => {
      asked.read.push({ source, ...(by ? { by } : {}) });
      const r = typeof o.read === "function" ? o.read(by) : o.read;
      return r ?? { model: METHANOL_READ };
    },
  };
}
