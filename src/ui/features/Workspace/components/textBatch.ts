import * as THREE from "three";
import { BatchedText, Text } from "troika-three-text";
import { createDerivedMaterial } from "troika-three-utils";
import { keepLetterSheet } from "../../../fonts/letterSheet";
import { fadeLetters } from "./labelFade";
import { LEANED, THICKENED } from "../../../../lib/chem/labelFonts";
import type { TextItem } from "../../../../lib/chem/layout2d";

/**
 * A run of a label's letters as it is drawn: where (its baseline's start, in
 * the page's units), how large, in what colour, leaning or thickened - and
 * from what font file, where it is not the batch's: letters of words set in
 * a typeface of their own. One batch draws them all: troika keeps every
 * typeface's letters in one atlas.
 */
/** A run of a label as the batch draws it; `scale`, drawn that much smaller than set, by its own transform (a structure coming into view or leaving). */
export type BatchRun = { text: string; x: number; y: number; size: number; color: string; italic: boolean; bold: boolean; font?: string; scale?: number };

/** How far an italic run leans, and how much a bold one's letters are thickened: as Labels2D draws them one by one. */
export const ITALIC_SLANT = LEANED;
export const BOLD = `${(100 * THICKENED).toFixed(1)}%`;

/**
 * The most texts one batch draws. troika numbers a batch's texts in 16
 * bits; and a text changed sets the letters of its whole batch again, so a
 * label typed sets those of a few thousand, not of every label on the page.
 */
export const BATCH_MOST = 8192;

type Held = { item: object; members: Text[]; chunk: BatchedText };

/** The line of troika's batch shader that unpacks a member's colour from its packed hex, which `PageBatch` replaces. */
export const PACKED_COLOUR = "return mod(floor(vec3(v / 65536.0, v / 256.0, v)), 256.0) / 256.0;";
/** Meno's: the hex unpacked as sRGB, the space of the page's colours, and made linear as a colour drawn alone is. */
const SRGB_COLOUR =
  "vec3 c = mod(floor(vec3(v / 65536.0, v / 256.0, v)), 256.0) / 255.0; return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));";

/**
 * A batch's members, said to be as many as its letters were packed with where some have been let go of since. troika keeps each member's
 * place, colour and strength in a sheet with room for as many as there are, and reads it by the numbers the letters were packed with: a
 * sheet made smaller before they are packed again gave the letters of those let go of another label's place - two structures gone at
 * once, their F and H stood on the O's of the one that stayed, for a frame.
 */
class PackedMembers extends Map<Text, unknown> {
  private packed = 0;
  /** Its letters packed: as many as there are now. */
  pack(): void {
    this.packed = super.size;
  }
  override get size(): number {
    return Math.max(super.size, this.packed);
  }
}

/**
 * troika's batch with its members' colours unpacked as the page's colours
 * are. Meno's colours are sRGB, and the page's output is made sRGB from
 * linear, so its line that unpacks a member's colour is replaced
 * (`PACKED_COLOUR` -> `SRGB_COLOUR`): what is drawn is the colour asked
 * for, to the byte, as a text drawn alone draws it.
 *
 * And with room kept for every member its letters were packed with
 * (`PackedMembers`), until they are packed without those let go of.
 */
class PageBatch extends BatchedText {
  constructor() {
    super();
    const members = new PackedMembers();
    this._members = members;
    this.addEventListener("synccomplete" as never, () => members.pack());
  }

  createDerivedMaterial(base: THREE.Material): THREE.Material {
    const inner = super.createDerivedMaterial(base) as THREE.Material & { setMatrixTexture: (t: THREE.DataTexture) => void };
    const outer = createDerivedMaterial(inner, {
      chained: true,
      customRewriter: ({ vertexShader, fragmentShader }) => ({ vertexShader: vertexShader.split(PACKED_COLOUR).join(SRGB_COLOUR), fragmentShader }),
    }) as typeof inner;
    outer.setMatrixTexture = (t) => inner.setMatrixTexture(t);
    return outer;
  }
}

/**
 * Texts of one typeface drawn a few draw calls in all, not one each (the
 * page at its whole had tens of thousands): troika's `BatchedText`, in
 * chunks of `BATCH_MOST`, each label's runs its members - placed by their
 * own matrices, coloured and faded each by its own. What is drawn is what
 * the texts drawn one by one draw: the same letters, sizes, colours,
 * outlines and order (`renderOrder`), over everything (no depth test).
 * Held by key - an atom's label by its atom - and kept while it is the
 * same item, as Labels2D keeps its texts.
 */
export class TextBatch {
  readonly root = new THREE.Group();
  private readonly chunks: BatchedText[] = [];
  private readonly held = new Map<string, Held>();
  private readonly count = new Map<BatchedText, number>();

  /**
   * Its chunks packed before they are drawn: troika packs a chunk's members
   * into it only as it is drawn, and after that frame - a set of words
   * shown in place of another (WholeTexts2D) was drawn empty for two or
   * three frames, a blank where the words were. Each chunk is packed here,
   * shown or not, once every member it holds has its letters set
   * (`waiting`: those whose letters are being set), and `setting` says so
   * until it is.
   */
  private readonly chunkOf = new Map<Text, BatchedText>();
  private readonly waiting = new Map<BatchedText, number>();
  private readonly counted = new WeakSet<Text>();
  private readonly toPack = new Set<BatchedText>();
  /**
   * Labels made and not drawn yet, by the chunk they are in: drawn once it is
   * packed with their letters set (`shown`) - a frame or more after they are
   * asked for. One changed in place keeps what it showed until then.
   */
  private readonly fresh = new Map<string, BatchedText>();
  /** Packs under way, by chunk: a member set again while one is packs it once more. */
  private readonly packing = new Map<BatchedText, number>();
  private packAsked = false;

  /**
   * `drawn` is asked for a frame each time a member's letters are set, and
   * each time a chunk has set its own: a canvas drawn on demand draws no
   * frame of itself - a label typed waited half a second for some other
   * frame to be shown.
   */
  constructor(readonly font: string, readonly renderOrder: number, private readonly drawn: () => void = () => {}) {}

  /** Those told as letters are set (`onSynced`). */
  private readonly listeners = new Set<() => void>();
  private readonly tell = () => {
    this.drawn();
    for (const l of [...this.listeners]) l();
  };
  /** A member's letters set: its chunk packed once none of its members is still being set. */
  private readonly heard = (e: { target: unknown }) => {
    const t = e.target as Text;
    // (one sheet for every text there is: a workspace's first letters, WarmShaders2D's, are set in a batch)
    keepLetterSheet(t.textRenderInfo?.sdfTexture);
    const c = this.chunkOf.get(t);
    if (c) {
      if (this.counted.has(t)) {
        this.counted.delete(t);
        this.waiting.set(c, (this.waiting.get(c) ?? 1) - 1);
      }
      this.packWhenSet(c);
    }
    this.tell();
  };
  /** A chunk's members packed into it. */
  private readonly packed = (e: { target: unknown }) => {
    const c = e.target as BatchedText;
    // (its labels made with their letters set now drawn)
    for (const [key, of] of [...this.fresh]) if (of === c && !this.held.get(key)?.members.some((t) => t._needsSync || t._isSyncing)) this.fresh.delete(key);
    const n = (this.packing.get(c) ?? 1) - 1;
    if (n > 0) this.packing.set(c, n);
    else this.packing.delete(c);
    this.tell();
  };
  private readonly packStarted = (e: { target: unknown }) => {
    const c = e.target as BatchedText;
    this.packing.set(c, (this.packing.get(c) ?? 0) + 1);
  };

  /** A member's letters set again (troika's `sync`), counted as waiting where it is. */
  private resync(t: Text, c: BatchedText): void {
    t.sync();
    if (t._isSyncing && !this.counted.has(t)) {
      this.counted.add(t);
      this.waiting.set(c, (this.waiting.get(c) ?? 0) + 1);
    }
  }

  /** `c` packed - soon, once - where none of its members' letters is still being set. */
  private packWhenSet(c: BatchedText): void {
    if ((this.waiting.get(c) ?? 0) > 0) return;
    this.toPack.add(c);
    if (this.packAsked) return;
    this.packAsked = true;
    queueMicrotask(() => {
      this.packAsked = false;
      for (const k of [...this.toPack]) {
        this.toPack.delete(k);
        if (this.chunks.includes(k)) k.sync();
      }
      this.tell();
    });
  }

  /** Whether `key` is drawn, from whatever item. */
  holds(key: string): boolean {
    return this.held.has(key);
  }

  /** Whether the letters of `key` are drawn: it is held, and packed with its letters set since it was made (one with none, at once). */
  shown(key: string): boolean {
    return this.held.has(key) && !this.fresh.has(key);
  }

  /** Whether `key` is drawn from `item` already. */
  has(key: string, item: object): boolean {
    return this.held.get(key)?.item === item;
  }

  /** The label `key` drawn as `runs` (from `item`), as opaque as `opacity`: its members made again, in its chunk. */
  set(key: string, item: object, runs: readonly BatchRun[], opacity: number): void {
    // (one there already with as many runs: changed in place - its letters set again, the batch's members
    // the same - so that a label changing at every frame, a structure growing, never takes another's place
    // while the batch sets its letters anew)
    const was = this.held.get(key);
    if (was && was.members.length === runs.length) {
      runs.forEach((run, i) => dress(was.members[i], run, opacity, this.font));
      for (const t of was.members) this.resync(t, was.chunk);
      this.held.set(key, { ...was, item });
      this.packWhenSet(was.chunk);
      return;
    }
    this.drop(key);
    const chunk = this.chunkFor(runs.length);
    const members = runs.map((run) => {
      const t = new Text();
      t.anchorX = "left";
      t.anchorY = "top-baseline";
      dress(t, run, opacity, this.font);
      t.addEventListener("synccomplete" as never, this.heard);
      chunk.addText(t);
      this.chunkOf.set(t, chunk);
      // (its letters set now, not only as its chunk is drawn: a batch not shown - WholeTexts2D's next set, waiting to be shown once set - would never set them, and never be shown)
      this.resync(t, chunk);
      return t;
    });
    this.count.set(chunk, (this.count.get(chunk) ?? 0) + members.length);
    this.held.set(key, { item, members, chunk });
    if (members.length) this.fresh.set(key, chunk);
    this.packWhenSet(chunk);
  }

  /**
   * The label `key`, drawn from an item set the same (`setTheSame`) at its whole size, now where `item` is: its members taken along, none
   * of them set again. False where it is not one, and nothing done.
   */
  carry(key: string, item: TextItem): boolean {
    const h = this.held.get(key);
    const was = h?.item as TextItem | undefined;
    if (!h || !was || !setTheSame(was, item) || h.members.some((t) => (t.matrixAutoUpdate ? t.scale.x : t.matrix.elements[0]) !== 1)) return false;
    const [dx, dy] = [item.x - was.x, item.y - was.y];
    for (const t of h.members) {
      if (t.matrixAutoUpdate) t.position.set(t.position.x + dx, t.position.y + dy, 0);
      else {
        t.matrix.elements[12] += dx;
        t.matrix.elements[13] += dy;
        t.matrixWorldNeedsUpdate = true;
      }
    }
    h.item = item;
    return true;
  }

  /** The label `key` no longer drawn. */
  drop(key: string): void {
    const h = this.held.get(key);
    if (!h) return;
    for (const t of h.members) {
      t.removeEventListener("synccomplete" as never, this.heard);
      h.chunk.removeText(t);
      this.chunkOf.delete(t);
      if (this.counted.has(t)) {
        this.counted.delete(t);
        this.waiting.set(h.chunk, (this.waiting.get(h.chunk) ?? 1) - 1);
      }
      t.dispose();
    }
    const left = (this.count.get(h.chunk) ?? 0) - h.members.length;
    this.count.set(h.chunk, left);
    this.held.delete(key);
    this.fresh.delete(key);
    // (a chunk left empty goes: a page set again whole would otherwise leave one more behind each time - else packed again without it)
    if (left <= 0) this.dropChunk(h.chunk);
    else this.packWhenSet(h.chunk);
  }

  /** Every label but those in `keep` no longer drawn. */
  keepOnly(keep: ReadonlySet<string>): void {
    for (const key of [...this.held.keys()]) if (!keep.has(key)) this.drop(key);
  }

  /** The label `key` as opaque as `level`, its members' letters (a fade out, label by label). */
  fadeKey(key: string, level: number): void {
    const h = this.held.get(key);
    if (h) for (const t of h.members) fadeLetters(t, level);
  }

  /** Every member, for a fade to go over. */
  *members(): Generator<Text> {
    for (const h of this.held.values()) yield* h.members;
  }

  /** How many labels, members and draw calls (chunks with any member) it holds. */
  sizes(): { labels: number; members: number; chunks: number } {
    let members = 0;
    for (const h of this.held.values()) members += h.members.length;
    return { labels: this.held.size, members, chunks: this.chunks.filter((c) => (this.count.get(c) ?? 0) > 0).length };
  }

  /**
   * Whether any member's letters are still to be set. (Its members' alone: a
   * chunk has no letters of its own to set, so its own flag says nothing of
   * them - a label typed, asked by it, waited for its fallback, half a
   * second.)
   */
  setting(): boolean {
    if (this.toPack.size || this.packing.size) return true;
    for (const t of this.members()) if (t._needsSync || t._isSyncing) return true;
    return false;
  }

  /** Letters set - a member's, or a chunk's packed: `heard` told (it may be told more than once), shown or not. */
  onSynced(heard: () => void): () => void {
    this.listeners.add(heard);
    return () => void this.listeners.delete(heard);
  }

  dispose(): void {
    for (const key of [...this.held.keys()]) this.drop(key);
    for (const c of [...this.chunks]) this.dropChunk(c);
  }

  /** A chunk no longer drawn: out of the page, and let go. */
  private dropChunk(c: BatchedText): void {
    c.removeEventListener("synccomplete" as never, this.packed);
    c.removeEventListener("syncstart" as never, this.packStarted);
    this.toPack.delete(c);
    this.packing.delete(c);
    this.waiting.delete(c);
    this.root.remove(c);
    c.dispose();
    this.chunks.splice(this.chunks.indexOf(c), 1);
    this.count.delete(c);
  }

  /** A chunk with room for `n` more members: the first that has it, or a new one. */
  private chunkFor(n: number): BatchedText {
    const room = this.chunks.find((c) => (this.count.get(c) ?? 0) + n <= BATCH_MOST);
    if (room) return room;
    const c = new PageBatch();
    c.addEventListener("synccomplete" as never, this.packed);
    c.addEventListener("syncstart" as never, this.packStarted);
    c.renderOrder = this.renderOrder;
    c.frustumCulled = false;
    const m = c.material as THREE.MeshBasicMaterial;
    m.toneMapped = false;
    m.depthTest = false;
    m.depthWrite = false;
    this.chunks.push(c);
    this.count.set(c, 0);
    this.root.add(c);
    return c;
  }
}

/** All a label is set by but where it stands, on a bond or clear of it, how strongly it is drawn, and whose it is. */
const SET_BY = Object.keys({
  text: 0,
  fontPx: 0,
  runs: 0,
  anchorRun: 0,
  stack: 0,
  centreSymbol: 0,
  beside: 0,
  twoElectrons: 0,
  color: 0,
  family: 0,
  halo: 0,
  among: 0,
} satisfies Record<keyof Omit<TextItem, "x" | "y" | "opacity" | "atom" | "markOf" | "by" | "overBond">, 0>) as (keyof TextItem)[];

/** Whether two items are set the same but for where they stand: every letter of one where the other's is, taken along. */
export function setTheSame(a: TextItem, b: TextItem): boolean {
  for (const k of SET_BY) if (a[k] !== b[k] && !(typeof a[k] === "object" && JSON.stringify(a[k]) === JSON.stringify(b[k]))) return false;
  return true;
}

/**
 * The size a run laid out `size` large at `k` of its structure's size is set at: its size whole, kept to nine figures, so that it is
 * the same number at every `k` and its letters are not set again (components/textBatch: only the transform changes).
 */
export function atSize(size: number, k: number): number {
  return Number((size / k).toPrecision(9));
}

/** A member of the batch set as a run of a label has it: its letters, font, size, colour, place - leaning, or bold; `font`, the batch's. */
function dress(t: Text, run: BatchRun, opacity: number, font: string): void {
  t.font = run.font ?? font;
  t.text = run.text;
  t.fontSize = run.size;
  t.color = run.color;
  t.fillOpacity = opacity;
  // (no stroke: its opacity set, not left unset - packed as NaN)
  t.strokeOpacity = 1;
  t.outlineWidth = run.bold ? BOLD : 0;
  if (run.bold) {
    t.outlineColor = run.color;
    t.outlineOpacity = opacity;
  }
  // (drawn smaller than set by its transform alone: troika sets its letters again, off the page's thread, only as its size changes)
  const k = run.scale ?? 1;
  if (run.italic) {
    // (leaning about its baseline: a matrix of its own, as the batch draws each member by its matrix)
    t.matrixAutoUpdate = false;
    t.matrix.set(k, ITALIC_SLANT * k, 0, run.x, 0, k, 0, run.y, 0, 0, k, 0, 0, 0, 0, 1);
  } else {
    t.matrixAutoUpdate = true;
    t.position.set(run.x, run.y, 0);
    t.scale.setScalar(k);
    t.updateMatrix();
  }
}
