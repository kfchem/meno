import * as THREE from "three";
import plexRegular from "../../../../assets/fonts/IBMPlexSans-Regular.ttf?url";
import plexMedium from "../../../../assets/fonts/IBMPlexSans-Medium.woff?url";
import plexMono from "../../../../assets/fonts/IBMPlexMono-Regular.ttf?url";
import { TextBatch } from "../components/textBatch";
import { placed, type PageText } from "./texts";

/** The batches words are drawn in: Plex Sans by its weight, and Plex Mono. */
type Face = 400 | 500 | "mono";
const FACES: readonly Face[] = [400, 500, "mono"];
const faceOf = (t: PageText): Face => (t.mono ? "mono" : (t.weight ?? 400));

/**
 * Words on the page drawn by WebGL (./texts), a batch for each weight - Plex
 * Regular from its TrueType file and Medium from IBM's WOFF of it, the forms
 * troika reads - and one in Plex Mono, drawn `order` among the rest: a few
 * draw calls for thousands. What `PageTexts` draws the page's words with, and
 * a picture its measurements' values (./valueChips). `set` gives it what it
 * draws; one drawn as before is left as it is, one only fading is faded -
 * troika sets the letters of each one set again. `drawn` is asked for a
 * frame each time letters are set.
 */
export class TextLayer {
  readonly root = new THREE.Group();
  private readonly batches: Record<Face, TextBatch>;
  /** What each key was last drawn as, and how opaque. */
  private readonly drawn = new Map<string, { as: string; opacity: number }>();

  constructor(order: number, drawn: () => void = () => {}) {
    this.batches = { 400: new TextBatch(plexRegular, order, drawn), 500: new TextBatch(plexMedium, order, drawn), mono: new TextBatch(plexMono, order, drawn) };
    for (const f of FACES) this.root.add(this.batches[f].root);
  }

  /** What it draws: `items`, by their `z` and then as given; the rest no longer drawn. */
  set(items: readonly PageText[]): void {
    const keep: Record<Face, Set<string>> = { 400: new Set(), 500: new Set(), mono: new Set() };
    const inOrder = items.map((t, i) => [t, i] as const).sort((a, b) => (a[0].z ?? 0) - (b[0].z ?? 0) || a[1] - b[1]);
    for (const [t] of inOrder) {
      const weight = faceOf(t);
      const at = placed(t);
      keep[weight].add(t.key);
      const as = [weight, at.text, at.x, at.y, at.size, t.color].join("|");
      const opacity = t.opacity ?? 1;
      const was = this.drawn.get(t.key);
      if (was?.as === as && this.batches[weight].holds(t.key)) {
        // (only fading: its letters as they are, only how opaque - a fade at every frame sets nothing again)
        if (was.opacity !== opacity) this.batches[weight].fadeKey(t.key, opacity);
        this.drawn.set(t.key, { as, opacity });
        continue;
      }
      this.drawn.set(t.key, { as, opacity });
      this.batches[weight].set(t.key, t, [{ text: at.text, x: at.x, y: at.y, size: at.size, color: t.color, italic: false, bold: false }], opacity);
    }
    for (const f of FACES) this.batches[f].keepOnly(keep[f]);
    for (const k of [...this.drawn.keys()]) if (!FACES.some((f) => keep[f].has(k))) this.drawn.delete(k);
  }

  /** Whether the letters of the words `key` are set, and drawn. */
  shown(key: string): boolean {
    return FACES.some((f) => this.batches[f].shown(key));
  }

  /** Whether any of its letters are still being set (`TextBatch.setting`). */
  setting(): boolean {
    return FACES.some((f) => this.batches[f].setting());
  }

  /** Letters set, in any of its batches: `heard` told. */
  onSynced(heard: () => void): () => void {
    const stops = FACES.map((f) => this.batches[f].onSynced(heard));
    return () => stops.forEach((s) => s());
  }

  dispose(): void {
    for (const f of FACES) this.batches[f].dispose();
    this.drawn.clear();
  }
}
