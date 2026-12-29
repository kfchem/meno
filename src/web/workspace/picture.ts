/**
 * A structure given as text, drawn as the app draws it, by what is handed in to read a file and to lay out what has no places
 * (docs/ARCHITECTURE.md, *A structure shown in any page*): nothing that does either is reached from here (./tiers.test.ts), so that a page
 * whose files give their atoms places fetches no layout, and one of SMILES no reader of files. No chemistry and no drawing is defined here.
 */
import { shownSvg } from "../../lib/chem/shownSvg";
import { STYLE_PRESETS, type DrawingStyle } from "../../lib/chem/style";
import { kindAmong, MENO_KINDS } from "../../lib/io/kindTold";
import { laidOutAsRead } from "../../lib/io/places";
import { COLORS } from "../../ui/theme/colors";
import { drawingNamed } from "../../ui/features/Workspace/chem/formulasWritten";
import { emptyWorkspaceDocument } from "../../ui/features/Workspace/emptyDocument";
import { flatSvg } from "../../ui/features/Workspace/flatLayout";
import type { Drawn } from "../../ui/features/Workspace/store/types";

/** What a picture, or the page, lies on. */
export type Ground = "white" | "transparent";

export type StructureOptions = {
  /** The drawing style, by its name in Meno's list (lib/chem/style `STYLE_PRESETS`): "meno", the default, "acs1996" and the others. */
  style?: string;
  /** How many times the style's own size it is shown at: 1, the default, a bond of 14.4 pt in Meno's. */
  zoom?: number;
  /** What the text is called where it cannot be shown: its file's name. */
  name?: string;
  /** What it lies on: "white", the default, a paper of its own; "transparent", nothing, all that is drawn as on white. Any other word is "white". */
  ground?: Ground;
  /** Ends a layout nobody waits for any more. */
  signal?: AbortSignal;
};

/** The kinds of file drawn, and as which each is read: an SD file of one record as a molfile. */
const DRAWN: Readonly<Record<string, "mol" | "rxn">> = { [MENO_KINDS.mol.id]: "mol", [MENO_KINDS.sdf.id]: "mol", [MENO_KINDS.rxn.id]: "rxn" };
/** How a workspace's file begins, whatever it is named: a zip that says so. */
const WORKSPACE_FILE = /^PK[^]{2,28}mimetypeapplication\/vnd\.kfchem\.meno/;
/** Those only the app's page shows: of molecules in 3D alone, and a workspace, all that is in it. */
const ON_PAGE: readonly string[] = [MENO_KINDS.xyz.id, MENO_KINDS.pdb.id, MENO_KINDS.workspace.id];

/**
 * The picture, with what is to be said of it - what the text states that a drawing does not show, a sentence each - or why there is none,
 * in a sentence: where in a SMILES the fault is, and whether the app's page shows what a picture does not.
 */
export type StructureShown = { svg: string; said: string[] } | { svg: null; why: string; at?: number; length?: number; onPage?: true };

/** The picture with the drawing it is of, and what that is called where it cannot be seen: its structures' formulas. */
export type Pictured = (Extract<StructureShown, { svg: string }> & Omit<OnGround, "svg">) | Extract<StructureShown, { svg: null }>;

/** A picture; `on`, the same on the other ground, or on the same. */
type OnGround = { svg: string; on: (ground: Ground) => string; drawn: Drawn; named: string };

/** What lays out what has no places: a SMILES, and a file's molecules given none (./layout). */
export type LaysOut = Pick<typeof import("./layout"), "smilesLaidOut" | "laidOutWhereUnplaced">;

/** The parts a picture may need, each asked for only where it does: what lays out (./layout), and what reads a file (./reader). */
export type PartsAsked = { layOut: () => Promise<LaysOut>; reader: () => Promise<typeof import("./reader")> };

/** The kinds of file a text is told among: Meno's own (lib/io/kinds), no plugin's. */
const KINDS = Object.values(MENO_KINDS);

/** `text`, a file of `kind`, drawn: with `layOut` asked for only where a molecule of it has no places. */
async function fileDrawn(text: string, kind: "mol" | "rxn", name: string, { layOut, reader }: PartsAsked): Promise<Drawn> {
  const { ctfileDrawn } = await reader();
  let wanted = false;
  try {
    const drawn = ctfileDrawn(text, kind, name, (mols) => {
      wanted = mols.some(laidOutAsRead);
      return [...mols];
    });
    if (!wanted) return drawn;
  } catch (e) {
    // (what is not laid out yet may not read as a drawing either)
    if (!wanted) throw e;
  }
  return ctfileDrawn(text, kind, name, (await layOut()).laidOutWhereUnplaced);
}

/** The picture of `drawn`, a drawing whose atoms have their places, and what it is called. */
export function pictureOf(drawn: Drawn, style: DrawingStyle, zoom: number, ground: Ground = "white"): OnGround {
  const svg = flatSvg(drawn, emptyWorkspaceDocument(), style);
  const on = (to: Ground) => shownSvg(svg, zoom, to === "transparent" ? null : COLORS.background);
  return { svg: on(ground), on, drawn, named: drawingNamed(drawn) };
}

/** `input` - a SMILES, a molfile or an RXN file, told by what it holds as Open tells it - drawn whole, or why it is not. */
export async function pictured(input: string, { style = "meno", zoom = 1, name = "the text", ground, signal }: StructureOptions, parts: PartsAsked): Promise<Pictured> {
  const preset = STYLE_PRESETS.find((p) => p.id === style);
  if (!preset) return { svg: null, why: `There is no drawing style "${style}". There are: ${STYLE_PRESETS.map((p) => p.id).join(", ")}.` };
  if (!(zoom > 0 && Number.isFinite(zoom))) return { svg: null, why: "The zoom is not a number above 0." };
  const kind = WORKSPACE_FILE.test(input) ? MENO_KINDS.workspace.id : kindAmong(name, input, KINDS)?.id;
  if (!input.trim() || (kind && !DRAWN[kind])) return { svg: null, why: `No molecules found in ${name}. Supported formats: SMILES, MOL, RXN.`, ...(kind && ON_PAGE.includes(kind) ? { onPage: true } : {}) };
  try {
    const { unshown = [], ...drawn }: Drawn & { unshown?: string[] } = kind
      ? await fileDrawn(input, DRAWN[kind], name, parts)
      : await (await parts.layOut()).smilesLaidOut(input, preset.style, "refuse", signal);
    return { ...pictureOf(drawn, preset.style, zoom, ground), said: unshown };
  } catch (e) {
    if (signal?.aborted) throw e;
    const { message, at, length, onPage } = e as Error & { at?: number; length?: number; onPage?: true };
    return { svg: null, why: message, ...(at != null ? { at, length } : {}), ...(onPage ? { onPage } : {}) };
  }
}
