import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import plexSans from "../../assets/fonts/IBMPlexSans-Regular.ttf?url";
import plexSansJp from "../../assets/fonts/IBMPlexSansJP-Regular.ttf?url";
import plexSansBold from "../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf?url";
import plexSansBoldItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-BoldItalic.ttf?url";
import plexSansItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-Italic.ttf?url";
import { preloadFont } from "troika-three-text";
import { drawableByTextRenderer } from "./drawable";
import "./textRenderer";
import {
  addFallbackGlyphs,
  DEFAULT_LABEL_FAMILY,
  hasLabelFont,
  readGlyphs,
  registerCut,
  registerGlyphs,
  type Cut,
} from "../../lib/chem/labelFonts";
import { readKerning } from "../../lib/chem/kerning";
import { isTypefaceName } from "../../lib/chem/styleFields";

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
 */

/** The typefaces that come with Meno, by their files. */
export const BUNDLED_TYPEFACES: Readonly<Record<string, string>> = {
  "IBM Plex Sans": plexSans,
  "IBM Plex Sans JP": plexSansJp,
};

/** Their own bold, italic and bold italic, by their files (`cutName`); IBM Plex Sans JP comes with none. */
export const BUNDLED_CUTS: Readonly<Record<string, string>> = {
  "IBM Plex Sans|bold": plexSansBold,
  "IBM Plex Sans|italic": plexSansItalic,
  "IBM Plex Sans|bolditalic": plexSansBoldItalic,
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

type LabelFontsState = {
  /** Goes up whenever a typeface's letters are added, so layouts redo themselves. */
  version: number;
  /** How reading each typeface went, by the name it was asked for; and each cut of one, by its `cutName`. */
  state: Readonly<Record<string, TypefaceState>>;
  /** The file each typeface is drawn from. */
  urls: Readonly<Record<string, string>>;
};

export const useLabelFonts = create<LabelFontsState>(() => ({
  version: 0,
  state: {},
  urls: {},
}));

const started = new Set<string>();

/** Begins reading what is known by `name`, once: how it went to be told by what this gives - null where it was begun before. */
function begin(name: string): ((state: TypefaceState, url?: string) => void) | null {
  if (started.has(name)) return null;
  started.add(name);
  useLabelFonts.setState((s) => ({
    state: { ...s.state, [name]: "loading" },
  }));
  return (state, url) =>
    useLabelFonts.setState((s) => ({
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
      registerGlyphs(family, letters);
      if (family === FALLBACK_TYPEFACE) addFallbackGlyphs(letters);
      settle("ready", url);
    } catch {
      settle("unreadable");
    }
  })();
}

/** What a typeface's own bold, italic or bold italic is known by among the typefaces read. */
export const cutName = (family: string, as: Cut) => `${family}|${as.bold ? "bold" : ""}${as.italic ? "italic" : ""}`;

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
    const drawnInDefault = useLabelFonts.getState().state[family] !== "ready";
    if (drawnInDefault) {
      if (family === DEFAULT_LABEL_FAMILY || hasLabelFont(family)) return settle("missing");
      const name = cutName(DEFAULT_LABEL_FAMILY, as);
      await cutRead(DEFAULT_LABEL_FAMILY, as);
      const s = useLabelFonts.getState();
      return settle(s.state[name], s.urls[name]);
    }
    try {
      const bytes = await cutBytes(family, as);
      if (!bytes) return settle("missing");
      if (!drawableByTextRenderer(bytes)) return settle("unreadable");
      const letters = readGlyphs(await readFont(bytes), readKerning(bytes));
      const url = BUNDLED_CUTS[cutName(family, as)] ?? fileUrl(bytes);
      await new Promise<void>((done) => preloadFont({ font: url, characters: "a" }, done));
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
  if (!isTauri()) return null;
  for (const name of [family, ...(STAND_INS[family.toLowerCase()] ?? [])]) {
    const bytes = await invoke<ArrayBuffer>("font_file", {
      family: name,
    }).catch(() => null);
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
  return invoke<ArrayBuffer>("font_file", { family: name, bold: !!as.bold, italic: !!as.italic }).catch(() => null);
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
    const state = useLabelFonts.getState().state[name];
    return state !== undefined && state !== "loading";
  };
  if (read()) return Promise.resolve();
  return new Promise((done) => {
    const stop = useLabelFonts.subscribe(() => {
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

/**
 * Reads what labels in `family` need - and IBM Plex Sans JP too when
 * `fallback` is set - and gives the version of the letters known so far,
 * for a layout to redo itself by.
 */
export function useTypefaces(family: string, fallback = false): number {
  const state = useLabelFonts((s) => s.state[family]);
  useEffect(() => {
    requestTypeface(family);
    if (fallback) requestTypeface(FALLBACK_TYPEFACE);
    // a typeface that cannot be had is drawn in the default one
    if (state === "missing" || state === "unreadable")
      requestTypeface(DEFAULT_LABEL_FAMILY);
  }, [family, fallback, state]);
  return useLabelFonts((s) => s.version);
}

/**
 * The file labels in `family` are drawn from - the text renderer takes what
 * it lacks from IBM Plex Sans JP (see ui/fonts/textRenderer.ts) - or null
 * until it and, when `fallback` is set, IBM Plex Sans JP's letters are
 * known, so that a label is not drawn one way and then jumps.
 */
export function useLabelFontUrl(
  family: string,
  fallback: boolean,
): string | null {
  useTypefaces(family, fallback);
  return useLabelFonts((s) => {
    const own = s.state[family];
    if (own === undefined || own === "loading") return null;
    if (fallback) {
      const extra = s.state[FALLBACK_TYPEFACE];
      if (extra === undefined || extra === "loading") return null;
    }
    return (
      (own === "ready" ? s.urls[family] : s.urls[DEFAULT_LABEL_FAMILY]) ?? null
    );
  });
}

/**
 * The files letters set in typefaces of their own - some of a words box's,
 * as the chemist marked them - are drawn from, by the typeface's name: one
 * that cannot be had, from the default typeface's, as it is placed. Only
 * those known so far: a text with letters in one not yet known is left as
 * it was until it is, so that no letter is drawn in one typeface and then
 * jumps to another.
 */
export function useRunFontUrls(
  families: readonly string[],
): Readonly<Record<string, string>> {
  const key = families.join("\n");
  useEffect(() => {
    if (!key) return;
    for (const family of key.split("\n")) requestTypeface(family);
    // (what one that cannot be had is drawn in)
    requestTypeface(DEFAULT_LABEL_FAMILY);
  }, [key]);
  const known = useLabelFonts((s) => {
    if (!key) return "";
    const out: string[] = [];
    for (const family of key.split("\n")) {
      const own = s.state[family];
      if (own === undefined || own === "loading") continue;
      const url = own === "ready" ? s.urls[family] : s.urls[DEFAULT_LABEL_FAMILY];
      if (url) out.push(`${family}\t${url}`);
    }
    return out.join("\n");
  });
  return useMemo(
    () => Object.fromEntries(known ? known.split("\n").map((line) => line.split("\t")) : []),
    [known],
  );
}

/**
 * The files that letters set bold or italic are drawn from, by the
 * `cutName` of what they are set in, of those `asked` for: null where the
 * typeface has none of its own - its upright letters thickened, or leaned.
 * One still being read is left out: a text with letters set so is left as
 * it was until it is known, so that no letter is drawn one way and then
 * jumps.
 */
export function useCutUrls(asked: readonly { family: string; as: Cut }[]): Readonly<Record<string, string | null>> {
  const key = asked.map(({ family, as }) => cutName(family, as)).join("\n");
  useEffect(() => {
    for (const { family, as } of asked) requestCut(family, as);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key: which are asked for
  }, [key]);
  const known = useLabelFonts((s) => {
    if (!key) return "";
    return key
      .split("\n")
      .filter((name) => s.state[name] !== undefined && s.state[name] !== "loading")
      .map((name) => `${name}\t${(s.state[name] === "ready" && s.urls[name]) || ""}`)
      .join("\n");
  });
  return useMemo(
    () => Object.fromEntries(known ? known.split("\n").map((line) => line.split("\t")).map(([name, url]) => [name, url || null]) : []),
    [known],
  );
}

let systemFamilies: Promise<string[]> | undefined;

/**
 * The typefaces installed on this computer; none outside the app. Only
 * those a style keeps (`isTypefaceName`): one picked is read back from the
 * settings and from files.
 */
export function systemTypefaces(): Promise<string[]> {
  systemFamilies ??= isTauri()
    ? invoke<string[]>("font_families").then((names) => names.filter(isTypefaceName)).catch(() => [])
    : Promise.resolve([]);
  return systemFamilies;
}

/** `systemTypefaces`, for a component: empty until known. */
export function useSystemTypefaces(): string[] {
  const [families, setFamilies] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void systemTypefaces().then((f) => live && setFamilies(f));
    return () => {
      live = false;
    };
  }, []);
  return families;
}

