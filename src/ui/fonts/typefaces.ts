import { useEffect, useMemo, useState } from "react";
import { useStore } from "zustand";
import { preloadFont } from "troika-three-text";
import "./textRenderer";
import { DEFAULT_LABEL_FAMILY, type Cut } from "../../lib/chem/labelFonts";
import { isTypefaceName } from "../../lib/chem/styleFields";
import { platform } from "../../lib/platform";
import { cutName, cutsWaitFor, FALLBACK_TYPEFACE, labelFonts, requestCut, requestTypeface, type LabelFontsState } from "./typefaceFiles";

export * from "./typefaceFiles";

// The typefaces' files (./typefaceFiles) as the page's components ask for them, drawn from by the canvas's text renderer.

// (a cut is ready only once the canvas can draw from its file at once)
cutsWaitFor((font) => new Promise<void>((done) => preloadFont({ font, characters: "a" }, done)));

/** `labelFonts` for a component: what `pick` takes of it, drawn again as that changes. */
const useLabels = <T>(pick: (s: LabelFontsState) => T): T => useStore(labelFonts, pick);
export const useLabelFonts = Object.assign(useLabels, labelFonts);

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
 * The typefaces installed on this computer; none where the shell has none. Only
 * those a style keeps (`isTypefaceName`): one picked is read back from the
 * settings and from files.
 */
export function systemTypefaces(): Promise<string[]> {
  systemFamilies ??= platform().typefaces?.families().then((names) => names.filter(isTypefaceName)).catch(() => []) ?? Promise.resolve([]);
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

