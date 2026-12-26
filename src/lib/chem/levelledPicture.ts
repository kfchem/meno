import { levelOf } from "../doc/level";
import { createSVG, type Layout, type LayoutOptions, type SvgLetters } from "./layout2d";

/** What of a picture lies on one level of the page (lib/doc/level). */
export type LevelPart = { level: number; layout: Layout };

/**
 * A picture's layout: all of it and, where its things lie on more than one
 * level of the page, what is on each, from the back (`onLevels`); where
 * they are all on one, which that is (`level`; none, 0). A picture on
 * several levels is drawn a level at a time, each as a picture of its own
 * is, over the one before it: every part has the whole picture's bounds.
 */
export type PictureLayout = Layout & { onLevels?: readonly LevelPart[]; level?: number };

/** The lists of a layout that hold what is drawn. */
const DRAWN = ["pictures", "shapes", "inks", "under", "lines", "polys", "curves", "texts", "circles", "fills", "solids", "measures", "solidsTexts"] as const;
type Drawn = Pick<Layout, (typeof DRAWN)[number]>;

/** The layouts a picture is drawn from, from the back: a part for each level, or the one layout there is. */
export const levelParts = (layout: PictureLayout): readonly LevelPart[] => layout.onLevels ?? [{ level: layout.level ?? 0, layout }];

/** The molecules in 3D of a picture that lie on a part of it, and how far each reaches: all of them, where the picture is on one level. */
export function onPart<M extends { level?: number }, R>(layout: PictureLayout, part: LevelPart, ms: readonly M[], reach: readonly R[]): { ms: readonly M[]; reach: readonly R[] } {
  if (!layout.onLevels) return { ms, reach };
  const on = ms.map((m) => levelOf(m) === part.level);
  return { ms: ms.filter((_, i) => on[i]), reach: reach.filter((_, i) => on[i]) };
}

/**
 * A picture put together with what is on each level of it told apart:
 * `put` adds to the whole `layout` and, where anything lies on a level but
 * 0 (`levelled`), to that level's own; `done` gives the picture, once
 * everything is in it and its bounds are known. `byLevel`: what `layout`
 * holds to begin with, its structures, by level (lib/chem/layoutStructures)
 * - none, where they are all on 0.
 */
export function pictureByLevel(layout: Layout, levelled: boolean, byLevel?: ReadonlyMap<number, Layout>) {
  const parts = levelled ? new Map(byLevel ?? [[0, listsApart(layout)]]) : null;
  const add = (to: Layout, what: Partial<Drawn>) => {
    for (const k of DRAWN) {
      const from = what[k] as unknown[] | undefined;
      if (!from?.length) continue;
      const list = (to[k] ??= []) as unknown[];
      for (const x of from) list.push(x);
    }
  };
  return {
    put(level: number, what: Partial<Drawn>): void {
      add(layout, what);
      if (!parts) return;
      let on = parts.get(level);
      if (!on) parts.set(level, (on = { lines: [], polys: [], texts: [], circles: [], fills: [], reach: [], zoom: layout.zoom, bounds: layout.bounds }));
      add(on, what);
    },
    /** The highest level anything is on so far. */
    top: () => (parts ? Math.max(...parts.keys()) : 0),
    done(): PictureLayout {
      const held = [...(parts ?? [])].filter(([, l]) => DRAWN.some((k) => l[k]?.length)).sort(([a], [b]) => a - b);
      if (held.length < 2) return held[0]?.[0] ? { ...layout, level: held[0][0] } : layout;
      return { ...layout, onLevels: held.map(([level, l]) => ({ level, layout: { ...l, bounds: layout.bounds } })) };
    },
  };
}

/** `layout` with lists of its own: what is put in one is not in the other. */
function listsApart(layout: Layout): Layout {
  const out: Layout = { ...layout };
  for (const k of DRAWN) if (out[k]) (out[k] as unknown[]) = [...out[k]!];
  return out;
}

/** The end of an SVG's opening tag: where what it holds begins. */
const opened = (svg: string) => svg.indexOf(">") + 1;

/**
 * A picture as SVG (layout2d `createSVG`), one for each level its things
 * lie on, from the back, each the whole picture's size - one, where it is
 * on one level. Where it carries its typefaces' letters (`letters`), they are
 * those of all of it, once, in the first.
 */
export function svgOfLevels(layout: PictureLayout, opts: LayoutOptions, letters: SvgLetters = false): { level: number; svg: string }[] {
  if (!layout.onLevels) return [{ level: layout.level ?? 0, svg: createSVG(layout, opts, letters) }];
  const svgs = layout.onLevels.map((p) => ({ level: p.level, svg: createSVG(p.layout, opts, letters === "drawn" ? letters : false) }));
  if (letters === true) {
    // (the letters used on every level: what the whole says with them that it does not say without)
    const whole: Layout = { ...layout, solidsImage: { href: "", bounds: layout.bounds } };
    const [bare, carrying] = [createSVG(whole, opts), createSVG(whole, opts, true)];
    const at = opened(bare);
    const fonts = carrying.slice(at, at + carrying.length - bare.length);
    svgs[0].svg = svgs[0].svg.slice(0, at) + fonts + svgs[0].svg.slice(at);
  }
  return svgs;
}

/** A picture as one SVG: what is on each level over what is on the one before it. */
export function pictureSvg(layout: PictureLayout, opts: LayoutOptions, letters: SvgLetters = false): string {
  const [first, ...over] = svgOfLevels(layout, opts, letters).map((s) => s.svg);
  const end = "</svg>";
  return over.length ? first.slice(0, -end.length) + over.map((svg) => svg.slice(opened(svg), -end.length)).join("") + end : first;
}
