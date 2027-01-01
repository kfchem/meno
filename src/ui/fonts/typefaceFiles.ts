import { createStore } from "zustand/vanilla";
import plexSans from "../../assets/fonts/IBMPlexSans-Regular.ttf?url";
import plexSansJp from "../../assets/fonts/IBMPlexSansJP-Regular.ttf?url";
import plexSansBold from "../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf?url";
import plexSansMedium from "../../../src-tauri/resources/fonts/IBMPlexSans-Medium.ttf?url";
import plexSansMediumItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-MediumItalic.ttf?url";
import plexSansSemiBold from "../../../src-tauri/resources/fonts/IBMPlexSans-SemiBold.ttf?url";
import plexSansSemiBoldItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-SemiBoldItalic.ttf?url";
import plexSansBoldItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-BoldItalic.ttf?url";
import plexSansItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-Italic.ttf?url";
import { drawableByTextRenderer } from "./drawable";
import {
  addFallbackGlyphs,
  BOLD,
  cutCode,
  DEFAULT_LABEL_FAMILY,
  hasLabelFont,
  readGlyphs,
  registerCut,
  registerFaceFamily,
  registerGlyphs,
  registerWeights,
  REGULAR,
  runWeight,
  type Cut,
} from "../../lib/chem/labelFonts";
import { readKerning } from "../../lib/chem/kerning";
import type { TextItem } from "../../lib/chem/layout2d";
import { platform } from "../../lib/platform";

/**
 * The font files atom labels are drawn from, and the letters the layout
 * places them by. A typeface is read once, when first used: from Meno's own
 * files for the ones that come with it, from the system's for any other.
 * Nothing is fetched. What a label's typeface lacks - Japanese, in a Latin
 * typeface - comes from IBM Plex Sans JP, and a typeface that cannot be had
 * is drawn, and placed, in IBM Plex Sans.
 *
 * Its bold, italic and bold italic are files of their own, each read when
 * the first letter is set so (`requestCut`), never before: where the
 * typeface has none, its upright letters are thickened, or leaned.
 *
 * No React and no canvas is reached from here: a picture's letters are read by this alone (Workspace/utils/withLetters), and what the page's
 * components ask is ./typefaces'.
 */

/** The typefaces that come with Meno, by their files. */
export const BUNDLED_TYPEFACES: Readonly<Record<string, string>> = {
  "IBM Plex Sans": plexSans,
  "IBM Plex Sans JP": plexSansJp,
};

/** Their own bold, italic and bold italic, and their weights between regular and bold, by their files (`cutName`); IBM Plex Sans JP comes with none. */
export const BUNDLED_CUTS: Readonly<Record<string, string>> = {
  "IBM Plex Sans|bold": plexSansBold,
  "IBM Plex Sans|italic": plexSansItalic,
  "IBM Plex Sans|bolditalic": plexSansBoldItalic,
  "IBM Plex Sans|500": plexSansMedium,
  "IBM Plex Sans|500italic": plexSansMediumItalic,
  "IBM Plex Sans|600": plexSansSemiBold,
  "IBM Plex Sans|600italic": plexSansSemiBoldItalic,
};

/** Where a label's characters its own typeface lacks come from. */
export const FALLBACK_TYPEFACE = "IBM Plex Sans JP";

/**
 * Typefaces drawn to Arial's widths, tried in turn when a system has not
 * the one asked for: Arial's table places them all alike.
 */
const STAND_INS: Readonly<Record<string, readonly string[]>> = {
  arial: ["Liberation Sans", "Arimo", "Helvetica"],
  helvetica: ["Arial", "Liberation Sans", "Arimo"],
};

export type TypefaceState = "loading" | "ready" | "missing" | "unreadable";

export type LabelFontsState = {
  /** Goes up whenever a typeface's letters are added, so layouts redo themselves. */
  version: number;
  /** How reading each typeface went, by the name it was asked for; and each cut of one, by its `cutName`. */
  state: Readonly<Record<string, TypefaceState>>;
  /** The file each typeface is drawn from. */
  urls: Readonly<Record<string, string>>;
};

export const labelFonts = createStore<LabelFontsState>(() => ({
  version: 0,
  state: {},
  urls: {},
}));

const started = new Set<string>();

/** Begins reading what is known by `name`, once: how it went to be told by what this gives - null where it was begun before. */
function begin(name: string): ((state: TypefaceState, url?: string) => void) | null {
  if (started.has(name)) return null;
  started.add(name);
  labelFonts.setState((s) => ({
    state: { ...s.state, [name]: "loading" },
  }));
  return (state, url) =>
    labelFonts.setState((s) => ({
      version: s.version + (state === "ready" ? 1 : 0),
      state: { ...s.state, [name]: state },
      urls: url ? { ...s.urls, [name]: url } : s.urls,
    }));
}

/** Starts reading `family`, once. */
export function requestTypeface(family: string): void {
  const settle = begin(family);
  if (!settle) return;
  void (async () => {
    // (whatever goes wrong, it is said to have come to an end: a picture waits for that)
    try {
      const bytes = await typefaceBytes(family);
      if (!bytes) return settle("missing");
      // One the canvas could not draw from is as good as none.
      if (!drawableByTextRenderer(bytes)) return settle("unreadable");
      const url = BUNDLED_TYPEFACES[family] ?? fileUrl(bytes);
      const letters = readGlyphs(await readFont(bytes), readKerning(bytes));
      // (with its weights, so that no letter is set in one and then jumps to another)
      registerWeights(family, await typefaceWeights(family));
      registerGlyphs(family, letters);
      if (family === FALLBACK_TYPEFACE) addFallbackGlyphs(letters);
      settle("ready", url);
    } catch {
      settle("unreadable");
    }
  })();
}

/** What a typeface's own bold, italic or bold italic is known by among the typefaces read. */
export const cutName = (family: string, as: Cut) => `${family}|${cutCode(family, as)}`;

/** How a run set in `family` is, its weight among it (lib/chem/labelFonts `runWeight`), where the letters about it are set in `labelWeight`: null for the typeface's upright regular letters, and a mark, which is drawn. */
export function cutOfRun(r: Cut & { family?: string; mark?: unknown }, family: string, labelWeight?: number): { family: string; as: Cut } | null {
  const as = { bold: !!r.bold, italic: !!r.italic, ...runWeight(r, { fontFamily: family, labelWeight }) };
  const of = r.family ?? family;
  return r.mark || !cutCode(of, as) ? null : { family: of, as };
}

/** The cuts that `items`, set in `family` and its weight `labelWeight`, are set in, each once: some of their letters bold, or italic, or all of them in a weight that is not the regular one. */
export function cutsIn(items: readonly TextItem[], family: string, labelWeight?: number): { family: string; as: Cut }[] {
  const out = new Map<string, { family: string; as: Cut }>();
  for (const t of items)
    for (const r of t.runs ?? [{ text: t.text }]) {
      const of = cutOfRun(r, family, labelWeight);
      if (of) out.set(cutName(of.family, of.as), of);
    }
  return [...out.values()];
}

/** What a cut's file also waits for before it is said to be ready: the canvas's text renderer, where there is one (./typefaces); nothing where letters are only drawn into a picture. */
let canvasHas: (url: string) => Promise<unknown> = async () => undefined;
export const cutsWaitFor = (has: typeof canvasHas): void => void (canvasHas = has);

/**
 * Starts reading the own bold, italic or bold italic of `family`, once -
 * after `family` itself, whose letters stand in for those it lacks. Ready
 * only once the canvas can draw from it at once: until then what is set so
 * is left as it was. One of a typeface that cannot be had is the default
 * typeface's, as its upright letters are.
 */
export function requestCut(family: string, as: Cut): void {
  const settle = begin(cutName(family, as));
  if (!settle) return;
  void (async () => {
    await typefaceRead(family);
    const drawnInDefault = labelFonts.getState().state[family] !== "ready";
    if (drawnInDefault) {
      if (family === DEFAULT_LABEL_FAMILY || hasLabelFont(family)) return settle("missing");
      const name = cutName(DEFAULT_LABEL_FAMILY, as);
      await cutRead(DEFAULT_LABEL_FAMILY, as);
      const s = labelFonts.getState();
      return settle(s.state[name], s.urls[name]);
    }
    try {
      const bytes = await cutBytes(family, as);
      if (!bytes) return settle("missing");
      if (!drawableByTextRenderer(bytes)) return settle("unreadable");
      const font = await readFont(bytes);
      const letters = readGlyphs(font, readKerning(bytes));
      const named = (font as unknown as { names?: { fontFamily?: Record<string, string> } }).names?.fontFamily;
      if (named && !BUNDLED_TYPEFACES[family]) registerFaceFamily(family, as, named.en ?? Object.values(named)[0] ?? family);
      const url = BUNDLED_CUTS[cutName(family, as)] ?? fileUrl(bytes);
      await canvasHas(url);
      registerCut(family, as, letters);
      settle("ready", url);
    } catch {
      settle("unreadable");
    }
  })();
}

const fileUrl = (bytes: ArrayBuffer) => URL.createObjectURL(new Blob([bytes], { type: "font/ttf" }));

/**
 * A font file read, a letter at a time as asked for - a Japanese font has
 * tens of thousands. The reader logs every table it passes over, a line
 * each; that is kept out of the console.
 */
export async function readFont(bytes: ArrayBuffer) {
  const { parse } = await import("opentype.js/dist/opentype.mjs");
  const log = console.log;
  console.log = () => {};
  try {
    return parse(bytes, { lowMemory: true });
  } finally {
    console.log = log;
  }
}

/** The name each typeface of the system's was found under: its own, or a stand-in's - whose bold and italic go with it. */
const foundAs = new Map<string, string>();

async function typefaceBytes(family: string): Promise<ArrayBuffer | null> {
  const bundled = BUNDLED_TYPEFACES[family];
  if (bundled) return fetched(bundled);
  const own = platform().typefaces;
  if (!own) return null;
  for (const name of [family, ...(STAND_INS[family.toLowerCase()] ?? [])]) {
    const bytes = await own.file(name);
    if (!bytes) continue;
    foundAs.set(family, name);
    return bytes;
  }
  return null;
}

/** The file of `family`'s own bold, italic or bold italic; null where it has none. */
async function cutBytes(family: string, as: Cut): Promise<ArrayBuffer | null> {
  if (BUNDLED_TYPEFACES[family]) {
    const bundled = BUNDLED_CUTS[cutName(family, as)];
    return bundled ? fetched(bundled) : null;
  }
  const name = foundAs.get(family);
  if (!name) return null;
  return platform().typefaces?.file(name, { weight: as.weight ?? (as.bold ? BOLD : REGULAR), italic: !!as.italic }) ?? null;
}

/** The weights `family`, read already, comes in: of the system's, those of the one it was found under; none, where that is not told. */
async function typefaceWeights(family: string): Promise<readonly number[]> {
  const name = foundAs.get(family);
  return (name && (await platform().typefaces?.weights?.(name))) || [];
}

/** One of Meno's own files, read from the app itself; null where it cannot be had - refused, nothing given, or broken off. */
async function fetched(url: string): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(url);
    return response.ok ? await response.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/**
 * Once reading `family` - started now, if it was not - has come to an end,
 * as it went: ready, or not to be had (then drawn in the default typeface,
 * which is read too).
 */
export function typefaceRead(family: string): Promise<void> {
  requestTypeface(family);
  return readOf(family);
}

/** The own bold, italic or bold italic of `family`, read - or found to be none: what sets words in it waits for this. */
export function cutRead(family: string, as: Cut): Promise<void> {
  requestCut(family, as);
  return readOf(cutName(family, as));
}

/** Once reading what is known by `name`, begun already, has come to an end. */
function readOf(name: string): Promise<void> {
  const read = () => {
    const state = labelFonts.getState().state[name];
    return state !== undefined && state !== "loading";
  };
  if (read()) return Promise.resolve();
  return new Promise((done) => {
    const stop = labelFonts.subscribe(() => {
      if (!read()) return;
      stop();
      done();
    });
  });
}

/** Whether any of `texts` has a character outside printable ASCII. */
export function needsFallback(texts: Iterable<string>): boolean {
  for (const t of texts) if (/[^\x20-\x7e]/.test(t)) return true;
  return false;
}
