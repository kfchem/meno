/**
 * The interface's colours for what is drawn in code - the canvas, WebGL, SVG
 * - the same as src/App.css's @theme, which is their source (docs/LOOK.md,
 * *Colours*; colors.test.ts keeps the two the same).
 */
export const COLORS = {
  // What is pointed at or picked, and only that (--color-highlight; docs/LOOK.md, *Highlights*)
  highlight: "#1e90ff", // DodgerBlue
  // What a search found in a text (--color-found)
  found: "#d4a72c",
  // What asks for attention on the drawing: stereo left open (the app's accent, --color-accel-accent)
  attention: "#cd4560",
  // Meno's own colour (--color-accel-base): what is the workspace's, not the drawing's - slides' frames
  base: "#317689",
  // R, S, E and Z beside a molecule in 3D (--color-accel-blue; StereoInk3D)
  stereo3d: "#1d4ed8",
  // What the page draws by WebGL as its HTML drew it (pageGl): words (--color-gh-black), words said quietly (--color-gh-gray),
  // and a chip's or a frame's hairline (--color-gh-line)
  ink: "#1f2328",
  quiet: "#59636e",
  hairline: "#d1d9e0",
  // A light ground a quiet box stands on, as a question in a conversation's card (--color-gh-base)
  ground: "#f6f8fa",
  // A port pointed at, filled (--color-accel-lightbase; pageGl ports)
  lightBase: "#cfe7ee",

  // Base drawing colors (kept here for centralization)
  bond: "#000000",
  label: "#000000",
  background: "#ffffff",
} as const;

/** The text caret, wherever Meno draws one (the page's words and fields, the column, the ask field): the highlight's blue, 2 page px wide. */
export const CARET = { color: COLORS.highlight, widthPx: 2 } as const;

export type ColorKey = keyof typeof COLORS;

// Opacity tokens for UI elements
export const ALPHA = {
  highlight: 0.6,
} as const;

/**
 * A colour made from data - a gradient's stop, a colour set's swatch, a
 * value worked out - as CSS: its red, green and blue (0 to 255) and its
 * opacity (0 to 1). The one place such a colour is written, so that the
 * interface writes none out (docs/LOOK.md, *Colours*).
 */
export function colourCss(r: number, g: number, b: number, alpha = 1): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v)));
  return alpha >= 1 ? `rgb(${c(r)} ${c(g)} ${c(b)})` : `rgb(${c(r)} ${c(g)} ${c(b)} / ${Math.max(0, alpha)})`;
}

/** Two colours "#rrggbb" mixed `t` of the way from `a` to `b`, in sRGB as CSS eases a colour: a port's fill as it is pointed at. */
export function colourMix(a: string, b: string, t: number): string {
  const [p, q] = [rgbOf(a), rgbOf(b)];
  const k = Math.min(1, Math.max(0, t));
  return colourHex(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
}

/** A "#rrggbb" colour's red, green and blue, each 0-255. */
export function rgbOf(hex: string): [number, number, number] {
  return [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)) as [number, number, number];
}

/**
 * A colour made from data as WebGL takes it - "#rrggbb", which three.js
 * reads where it reads no CSS colour of today's form (`colourCss`'s
 * "rgb(r g b)"): a chip's bars drawn on the page (pageGl).
 */
export function colourHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** How far two colours "#rrggbb" stand out from each other: WCAG 2's contrast ratio, from their relative luminances - 1, alike, to 21, black on white; letters are read from 4.5 on. */
export function contrastOf(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, u] = rgbOf(hex).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * u;
  };
  const [p, q] = [light(a), light(b)];
  return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
}
