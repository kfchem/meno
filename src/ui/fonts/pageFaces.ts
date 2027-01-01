/**
 * The faces of the window's own text (App.css), each loaded as Meno starts
 * rather than when some text first asks for it. A face is otherwise loaded
 * then, and until it has come, its text is not shown and is laid out at
 * another font's widths: the first page of a run to show SMILES (Plex Mono)
 * or a descriptor in italics - Settings › Dictionary - appeared with those
 * lines blank, and laid itself out again a moment later. IBM Plex Sans JP is
 * left to load when it is wanted: it is large, and only Japanese wants it. So
 * are Bold and its italic, which no text of the window is set in, only a
 * label drawn in a small picture of a structure.
 */
export const PAGE_FACES: readonly string[] = [
  '400 1em "IBM Plex Sans"',
  '500 1em "IBM Plex Sans"',
  '600 1em "IBM Plex Sans"',
  'italic 400 1em "IBM Plex Sans"',
  'italic 500 1em "IBM Plex Sans"',
  'italic 600 1em "IBM Plex Sans"',
  '400 1em "IBM Plex Mono"',
  '500 1em "IBM Plex Mono"',
  '600 1em "IBM Plex Mono"',
];

/** Starts loading each of them. Nothing waits for it; a face that cannot be had is left to the page's own fallback. */
export function loadPageFaces(fonts: Pick<FontFaceSet, "load"> | undefined = typeof document === "undefined" ? undefined : document.fonts): void {
  if (!fonts) return;
  for (const face of PAGE_FACES) void fonts.load(face).catch(() => {});
}
