/**
 * Whether the Dictionary's search finds an entry, whatever kind it is - Meno's or the user's own: what is typed, spaces round it aside,
 * within any of its `texts` - its label, how else it is written, its name, its SMILES, those it has - capitals or not. Nothing typed
 * finds every one.
 */
export function finds(query: string, texts: readonly (string | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  return !q || texts.some((t) => t?.toLowerCase().includes(q));
}
