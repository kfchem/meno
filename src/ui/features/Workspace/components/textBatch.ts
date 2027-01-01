import * as THREE from "three";
import { BatchedText, type Packed, type Text, type TextRenderInfo } from "troika-three-text";
import { createDerivedMaterial } from "troika-three-utils";
import { keepLetterSheet } from "../../../fonts/letterSheet";
import { fadeLetters } from "./labelFade";
import { RunText, isAtHand } from "./setLetters";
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

/** A label as it is held: its members, and - while any of theirs is still being set - those it had, `standing`, drawn as they were till then. */
type Held = { item: object; members: Text[]; standing?: Text[]; chunk: PageBatch; weighs?: Weighing };

/** Letters that are drawn on the way to another weight, and how they stand at rest: where, and how far their ink is made to stand out past their own (a bold of no file of its own), in ems. */
type Stood = { t: Text; x: number; y: number; out: number };
/** About how tall capitals are, in ems: what letters are drawn taller or lower about the middle of. */
const CAPITALS = 0.7;
/** A label on its way to another weight (`TextBatch.weigh`): the letters it had, and those it has - set as `runs`; `bold`, how far it is there - 0 regular, 1 bold -, `to` which; `level`, as opaque as it is; `by`, how far it was carried since. */
type Weighing = { from: Stood[]; runs: readonly BatchRun[]; bold: number; to: 0 | 1; level: number; by: { x: number; y: number } };

/**
 * How letters are drawn on the way from one weight to the other, `bold` of it gone (0 regular, 1 bold). `out`: how far the ink of the regular
 * ones stands out past their own, and that of the bold ones falls short of theirs, in ems - so that both are as thick as each other in every
 * frame. `strength`: one of the two is whole all the while, so that no letter is ever fainter on its way; where the label itself is drawn
 * fainter than that (`level`), the one takes the other's place half way, or the two together would be darker than either.
 */
export function weighedAt(heavy: boolean, bold: number, level = 1): { out: number; strength: number } {
  const near = heavy ? bold : 1 - bold;
  return { out: heavy ? (bold - 1) * THICKENED : bold * THICKENED, strength: level < 1 ? +(heavy ? near >= 0.5 : near > 0.5) : Math.min(1, 2 * near) };
}

/** Whether a member's letters are set, none asked for since. */
const isSet = (t: Text) => !t._needsSync && !t._isSyncing;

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
class PackedMembers extends Map<Text, Packed> {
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
 *
 * And packed as it is told to be (`pack`), at once. troika's own packing
 * is done some time after the frame that asks for it, of whatever is set
 * by then: a label changed was let go of with its new letters still to
 * come, and nothing stood in its place for a frame or two.
 */
class PageBatch extends BatchedText {
  private readonly packed = new PackedMembers();
  /** `before`: called as a frame is begun, before the renderer takes its letters. */
  constructor(private readonly before: (c: PageBatch) => void) {
    super();
    this._members = this.packed;
  }

  /** Its letters are packed by `pack` alone. */
  sync(callback?: () => void): void {
    callback?.();
  }

  updateMatrixWorld(force?: boolean): void {
    this.before?.(this);
    super.updateMatrixWorld(force);
  }

  /** The letters of `drawn`, of its members, what it draws from now on: each with the number its place, colour and strength are read by. */
  pack(drawn: ReadonlySet<Text>): void {
    const sets: TextRenderInfo[] = [];
    let n = 0;
    for (const [t, p] of this.packed) {
      const set = drawn.has(t) ? t.textRenderInfo : null;
      p.index = set?.glyphBounds ? sets.length : -1;
      if (!set?.glyphBounds) continue;
      sets.push(set);
      n += set.glyphAtlasIndices.length;
      this._textRenderInfo = set;
    }
    const [of, letters, boxes] = [new Uint16Array(n), new Float32Array(n), new Float32Array(4 * n)];
    let at = 0;
    sets.forEach((set, i) => {
      of.fill(i, at, at + set.glyphAtlasIndices.length);
      letters.set(set.glyphAtlasIndices, at);
      boxes.set(set.glyphBounds, 4 * at);
      at += set.glyphAtlasIndices.length;
    });
    this.geometry.updateAttributeData("aTroikaTextBatchMemberIndex", of, 1);
    this.geometry.updateAttributeData("aTroikaGlyphIndex", letters, 1);
    this.geometry.updateAttributeData("aTroikaGlyphBounds", boxes, 4);
    this.updateBounds();
    this.packed.pack();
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
  private readonly chunks: PageBatch[] = [];
  private readonly held = new Map<string, Held>();
  private readonly count = new Map<PageBatch, number>();
  /** The label each member is of. */
  private readonly of = new Map<Text, Held>();
  /**
   * The chunks to be packed again: soon, shown or not - a set of words shown
   * in place of another (WholeTexts2D) is packed before it is -, and before
   * any frame is drawn: what is set in a frame is drawn in it.
   */
  private readonly toPack = new Set<PageBatch>();
  /** Labels made with letters still to be set, and nothing to stand for them meanwhile: not drawn yet. */
  private readonly fresh = new Set<string>();
  private packAsked = false;
  /** The members whose letters are being set. */
  private readonly asked = new Set<Text>();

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
  /** A member's letters set, off the page's thread: its chunk packed with them, where they are the last of its label's. */
  private readonly heard = (e: { target: unknown }) => {
    const t = e.target as Text;
    // (one sheet for every text there is: a workspace's first letters, WarmShaders2D's, are set in a batch)
    keepLetterSheet(t.textRenderInfo?.sdfTexture);
    if (isSet(t)) this.asked.delete(t);
    const h = this.of.get(t);
    if (h?.members.every(isSet)) this.toPack.add(h.chunk);
    // (those of a thousand labels, set one by one, are packed once a frame; the last of them at once, shown or not)
    if (h && !this.asked.size) this.packSoon(h.chunk);
    this.tell();
  };

  /** `c` packed again - soon, once, and before the next frame at the latest. */
  private packSoon(c: PageBatch): void {
    this.toPack.add(c);
    if (this.packAsked) return;
    this.packAsked = true;
    queueMicrotask(() => {
      this.packAsked = false;
      for (const k of [...this.toPack]) this.packNow(k);
      this.tell();
    });
  }

  /**
   * `c` packed, where it is to be: each label by its members once the
   * letters of all of them are set, and by those it had till then - the
   * whole of it in one frame, never some of its letters, nor none.
   */
  private readonly packNow = (c: PageBatch): void => {
    if (!this.toPack.delete(c) || !this.chunks.includes(c)) return;
    const drawn = new Set<Text>();
    for (const [key, h] of this.held) {
      if (h.chunk !== c) continue;
      for (const { t } of h.weighs?.from ?? []) drawn.add(t);
      if (h.members.every(isSet)) {
        this.letGo(h, h.standing);
        h.standing = undefined;
        this.fresh.delete(key);
        for (const t of h.members) drawn.add(t);
      } else for (const t of h.standing ?? []) drawn.add(t);
    }
    c.pack(drawn);
  };

  /** `t`'s letters set, as it is dressed now: at once, or asked for. */
  private setLetters(t: Text): void {
    t.sync();
    if (!isSet(t)) this.asked.add(t);
  }

  /** `texts` of the label `h` out of its chunk. */
  private letGo(h: Held, texts: readonly Text[] | undefined): void {
    if (!texts) return;
    for (const t of texts) {
      t.removeEventListener("synccomplete" as never, this.heard);
      h.chunk.removeText(t);
      this.of.delete(t);
      this.asked.delete(t);
      t.dispose();
    }
    this.count.set(h.chunk, (this.count.get(h.chunk) ?? 0) - texts.length);
  }

  /** Whether `key` is drawn, from whatever item. */
  holds(key: string): boolean {
    return this.held.has(key);
  }

  /** Whether the letters of `key` are drawn: it is held, and packed with its letters set since it was made (one with none, at once). */
  shown(key: string): boolean {
    return this.held.has(key) && !this.fresh.has(key);
  }

  /** Whether a label is there in the frame about to be drawn: drawn already, or its letters set since the last, which that frame packs. */
  due(key: string): boolean {
    const h = this.held.get(key);
    return !!h && (!this.fresh.has(key) || h.members.every(isSet));
  }

  /** Whether no label is there in the frame about to be drawn: none is held yet, or the letters of all of them are still being set. */
  unseen(): boolean {
    return ![...this.held.keys()].some((key) => this.due(key));
  }

  /** Whether `key` is drawn from `item` already. */
  has(key: string, item: object): boolean {
    return this.held.get(key)?.item === item;
  }

  /**
   * The label `key` drawn as `runs` (from `item`), as opaque as `opacity`.
   * With letters set before - nearly always (./setLetters) - it is so in the
   * next frame drawn; with any other, what was drawn there stands as it
   * was, where it was, till all of them are set. Told to by `weighs`, one that is the same but for its weight goes over to it, by
   * `weigh`: true then, and while it does.
   */
  set(key: string, item: object, runs: readonly BatchRun[], opacity: number, weighs = false): boolean {
    const was = this.held.get(key);
    if (was && (weighs || was.weighs) && this.setWeighing(key, was, item as TextItem, runs, opacity)) return true;
    if (was) this.endWeighing(was);
    this.setAtOnce(key, was, item, runs, opacity);
    return false;
  }

  private setAtOnce(key: string, was: Held | undefined, item: object, runs: readonly BatchRun[], opacity: number): void {
    const whole = was?.members.every(isSet);
    const atHand = runs.every((r, i) => {
      const [font, t] = [r.font ?? this.font, whole ? was!.members[i] : undefined];
      return isAtHand(font, r.text) || (t?.text === r.text && t.font === font && t.fontSize === r.size);
    });
    const stays = atHand ? undefined : whole ? was!.members : was?.standing;
    // (as many runs, and none of them to stand meanwhile: changed in place, the batch's members the same, so that a label changing at
    // every frame, a structure growing, never takes another's place)
    if (was && was.members.length === runs.length && stays !== was.members) {
      runs.forEach((run, i) => dress(was.members[i], run, opacity, this.font));
      for (const t of was.members) this.setLetters(t);
      was.item = item;
      if (was.members.every(isSet)) this.packSoon(was.chunk);
      return;
    }
    const chunk = was && (this.count.get(was.chunk) ?? 0) + runs.length <= BATCH_MOST ? was.chunk : this.chunkFor(runs.length);
    // (in another chunk, what stood in the one it was in goes: a chunk full to its last text)
    const held: Held = { item, members: [], chunk, standing: was?.chunk === chunk ? stays : undefined };
    held.members = this.made(held, runs, opacity);
    if (was) {
      if (was.members !== held.standing) this.letGo(was, was.members);
      if (was.standing !== held.standing) this.letGo(was, was.standing);
      if (was.chunk !== chunk) this.packWithout(was.chunk);
    }
    for (const t of held.standing ?? []) this.of.set(t, held);
    this.held.set(key, held);
    const ready = held.members.every(isSet);
    if (!held.standing && !ready) this.fresh.add(key);
    else this.fresh.delete(key);
    // (not ready: what is drawn of it is what was)
    if (ready) this.packSoon(chunk);
  }

  /** Members of the label `h`, in its chunk, one for each of `runs`. */
  private made(h: Held, runs: readonly BatchRun[], opacity: number): Text[] {
    this.count.set(h.chunk, (this.count.get(h.chunk) ?? 0) + runs.length);
    return runs.map((run) => {
      const t = new RunText();
      t.anchorX = "left";
      t.anchorY = "top-baseline";
      dress(t, run, opacity, this.font);
      t.addEventListener("synccomplete" as never, this.heard);
      h.chunk.addText(t);
      this.of.set(t, h);
      // (its letters set now, not only as its chunk is drawn: a batch not shown - WholeTexts2D's next set, waiting to be shown once set - would never set them, and never be shown)
      this.setLetters(t);
      return t;
    });
  }

  /** The labels on their way to another weight. */
  private readonly weighing = new Set<Held>();

  /** `set`, of a label on its way to another weight, or that is to begin one. False where it is neither, and nothing done. */
  private setWeighing(key: string, was: Held, item: TextItem, runs: readonly BatchRun[], opacity: number): boolean {
    const w = was.weighs;
    // (the same again, on its way - its bonds on theirs, the file of its bold letters read: on from where it is)
    if (w && was.members.length === runs.length && setTheSame(was.item as TextItem, item)) {
      runs.forEach((run, i) => dress(was.members[i], run, opacity, this.font));
      for (const t of was.members) this.setLetters(t);
      was.weighs = { ...w, from: carried(w), runs, level: opacity, by: { x: 0, y: 0 } };
      was.item = item;
      this.paint(was);
      if (was.members.every(isSet)) this.packSoon(was.chunk);
      return true;
    }
    const to = weightAlone(was.item as TextItem, item);
    if (to === null || was.standing || !was.members.every(isSet) || runs.some((r) => r.scale != null) || was.members.some((t) => t.matrixAutoUpdate && !w && t.scale.x !== 1)) return false;
    if ((this.count.get(was.chunk) ?? 0) + runs.length > BATCH_MOST) return false;
    // (turned round on its way: the letters that were coming go, from as far as they are)
    const from = w ? w.runs.map((run, i) => ({ t: was.members[i], x: run.x + w.by.x, y: run.y + w.by.y, out: run.bold ? THICKENED : 0 })) : was.members.map(stood);
    const held: Held = { item, members: [], chunk: was.chunk };
    held.members = this.made(held, runs, opacity);
    held.weighs = { from, runs, bold: w ? w.bold : 1 - to, to, level: opacity, by: { x: 0, y: 0 } };
    this.endWeighing(was);
    for (const { t } of from) this.of.set(t, held);
    this.held.set(key, held);
    this.weighing.add(held);
    this.paint(held);
    if (held.members.every(isSet)) this.packSoon(held.chunk);
    return true;
  }

  /**
   * Every label on its way to another weight taken `share` of it further, once its new letters are set; true while any is on its way. The
   * strokes of its letters grow thicker, or thinner, by as much in every frame: the regular ones made thicker and the bold ones thinner,
   * till both are alike and the one takes the other's place (`weighedAt`), each where the other stands and as wide. At the end of it, it is
   * its new letters as they are.
   */
  weigh(share: number): boolean {
    for (const h of [...this.weighing]) {
      const w = h.weighs!;
      if (!h.members.every(isSet)) continue;
      w.bold = w.to ? Math.min(1, w.bold + share) : Math.max(0, w.bold - share);
      if (w.bold !== w.to) {
        this.paint(h);
        continue;
      }
      this.endWeighing(h);
      this.packSoon(h.chunk);
    }
    return this.weighing.size > 0;
  }

  /** Those on their way to another weight as opaque as `level`. */
  weighAs(level: number): void {
    for (const h of this.weighing) {
      h.weighs!.level = level;
      this.paint(h);
    }
  }

  /** `h` no longer on its way: the letters it had before its weight changed gone, those it has as they are at rest. */
  private endWeighing(h: Held): void {
    const w = h.weighs;
    if (!w) return;
    h.members.forEach((t, i) => dress(t, { ...w.runs[i], x: w.runs[i].x + w.by.x, y: w.runs[i].y + w.by.y }, w.level, this.font));
    this.letGo(
      h,
      w.from.map(({ t }) => t),
    );
    h.weighs = undefined;
    this.weighing.delete(h);
  }

  /** The letters of `h`, those it had and those it has, drawn as far as it is on its way to its weight: by their outline alone, which can be drawn in as well as out. */
  private paint(h: Held): void {
    const w = h.weighs!;
    const now = w.runs.map((run, i): Stood => ({ t: h.members[i], x: run.x + w.by.x, y: run.y + w.by.y, out: run.bold ? THICKENED : 0 }));
    const alike = now.length === w.from.length && now.every(({ t }, i) => t.text === w.from[i].t.text);
    const put = ({ t, x, y, out }: Stood, other: Stood | undefined, heavy: boolean) => {
      const at = weighedAt(heavy, w.bold, w.level);
      // (how near it is to where the other stands, and how wide that is)
      const over = heavy ? 1 - w.bold : w.bold;
      const k = other && wide(t) > 0 && wide(other.t) > 0 ? 1 + (wide(other.t) / wide(t) - 1) * over : 1;
      // (what stands out past letters all round makes them no taller and no broader: drawn as much smaller, or larger, about their middle.
      //  A bold that is the same letters made thicker stands out so at rest: nothing of that)
      const own = out > 0 || other?.out ? 0 : 2 * at.out * t.fontSize;
      const [w0, h0] = [k * wide(t), CAPITALS * t.fontSize];
      const [kx, ky] = w0 > 0 ? [w0 / (w0 + own), h0 / (h0 + own)] : [1, 1];
      t.fillOpacity = 0;
      // (by naught, it would be no outline at all)
      t.outlineWidth = (out + at.out || 1e-6) * t.fontSize;
      t.outlineColor = t.color ?? t.outlineColor;
      t.outlineOpacity = w.level * at.strength;
      const px = x + (other ? other.x - x : 0) * over + ((1 - kx) * w0) / 2;
      const py = y + (other ? other.y - y : 0) * over + ((1 - ky) * h0) / 2;
      if (t.matrixAutoUpdate) {
        t.position.set(px, py, 0);
        t.scale.set(k * kx, ky, 1);
        t.updateMatrix();
      } else {
        t.matrix.elements[0] = k * kx;
        t.matrix.elements[5] = ky;
        t.matrix.elements[12] = px;
        t.matrix.elements[13] = py;
      }
    };
    const from = carried(w);
    from.forEach((s, i) => put(s, alike ? now[i] : undefined, !w.to));
    now.forEach((s, i) => put(s, alike ? from[i] : undefined, !!w.to));
  }

  /**
   * The label `key`, drawn from an item set the same (`setTheSame`) at its whole size, now where `item` is: its members taken along, none
   * of them set again. False where it is not one, and nothing done.
   */
  carry(key: string, item: TextItem): boolean {
    const h = this.held.get(key);
    const was = h?.item as TextItem | undefined;
    if (!h || !was || !setTheSame(was, item)) return false;
    if (h.weighs) {
      h.weighs.by = { x: h.weighs.by.x + item.x - was.x, y: h.weighs.by.y + item.y - was.y };
      h.item = item;
      this.paint(h);
      return true;
    }
    if (h.members.some((t) => (t.matrixAutoUpdate ? t.scale.x : t.matrix.elements[0]) !== 1)) return false;
    const [dx, dy] = [item.x - was.x, item.y - was.y];
    for (const t of [...h.members, ...(h.standing ?? [])]) {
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
    this.endWeighing(h);
    this.letGo(h, h.members);
    this.letGo(h, h.standing);
    this.held.delete(key);
    this.fresh.delete(key);
    this.packWithout(h.chunk);
  }

  /** `c`, some of its members let go of: packed again without them - or gone, left empty: a page set again whole would otherwise leave one more behind each time. */
  private packWithout(c: PageBatch): void {
    if ((this.count.get(c) ?? 0) <= 0) this.dropChunk(c);
    else this.packSoon(c);
  }

  /** Every label but those in `keep` no longer drawn. */
  keepOnly(keep: ReadonlySet<string>): void {
    for (const key of [...this.held.keys()]) if (!keep.has(key)) this.drop(key);
  }

  /** The label `key` as opaque as `level`, its members' letters (a fade out, label by label). */
  fadeKey(key: string, level: number): void {
    const h = this.held.get(key);
    if (h?.weighs) {
      h.weighs.level = level;
      this.paint(h);
    } else if (h) for (const t of [...h.members, ...(h.standing ?? [])]) fadeLetters(t, level);
  }

  /** Every member, those standing for others too, for a fade to go over. */
  *members(): Generator<Text> {
    for (const h of this.held.values()) {
      yield* h.members;
      if (h.standing) yield* h.standing;
      for (const { t } of h.weighs?.from ?? []) yield t;
    }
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
    if (this.toPack.size) return true;
    for (const t of this.members()) if (!isSet(t)) return true;
    return false;
  }

  /** Letters set - a member's, or a chunk packed: `heard` told (it may be told more than once), shown or not. */
  onSynced(heard: () => void): () => void {
    this.listeners.add(heard);
    return () => void this.listeners.delete(heard);
  }

  dispose(): void {
    for (const key of [...this.held.keys()]) this.drop(key);
    for (const c of [...this.chunks]) this.dropChunk(c);
  }

  /** A chunk no longer drawn: out of the page, and let go. */
  private dropChunk(c: PageBatch): void {
    this.toPack.delete(c);
    this.root.remove(c);
    c.dispose();
    this.chunks.splice(this.chunks.indexOf(c), 1);
    this.count.delete(c);
  }

  /** A chunk with room for `n` more members: the first that has it, or a new one. */
  private chunkFor(n: number): PageBatch {
    const room = this.chunks.find((c) => (this.count.get(c) ?? 0) + n <= BATCH_MOST);
    if (room) return room;
    const c = new PageBatch(this.packNow);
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
  only: 0,
} satisfies Record<keyof Omit<TextItem, "x" | "y" | "opacity" | "atom" | "markOf" | "by" | "about" | "overBond">, 0>) as (keyof TextItem)[];

/** Whether two items are set the same but for where they stand: every letter of one where the other's is, taken along. */
export function setTheSame(a: TextItem, b: TextItem): boolean {
  for (const k of SET_BY) if (a[k] !== b[k] && !(typeof a[k] === "object" && JSON.stringify(a[k]) === JSON.stringify(b[k]))) return false;
  return true;
}

/** The weight `b` has where it is `a` but for that: 1 bold, 0 regular. Null where it is another label, or of the same weight. */
export function weightAlone(a: TextItem, b: TextItem): 0 | 1 | null {
  const [p, q] = [a, b].map((t) => t.runs ?? [{ text: t.text }]);
  const to = +!!q.find((r) => !r.mark)?.bold as 0 | 1;
  const but = (t: TextItem, runs: typeof p) => ({ ...t, runs: runs.map(({ bold: _, ...r }) => r) });
  return p.length === q.length && p.every((r, i) => r.mark || (!!r.bold === !to && !!q[i].bold === !!to)) && setTheSame(but(a, p), but(b, q)) ? to : null;
}

/** How a member drawn as it is at rest stands. */
const stood = (t: Text): Stood => ({
  t,
  ...(t.matrixAutoUpdate ? { x: t.position.x, y: t.position.y } : { x: t.matrix.elements[12], y: t.matrix.elements[13] }),
  out: t.outlineWidth ? THICKENED : 0,
});

/** The letters a label had, where it has been carried to. */
const carried = (w: Weighing): Stood[] => w.from.map((s) => ({ ...s, x: s.x + w.by.x, y: s.y + w.by.y }));

/** How wide a member's letters are set; 0 while they are not. */
const wide = (t: Text): number => (t.textRenderInfo ? t.textRenderInfo.blockBounds[2] - t.textRenderInfo.blockBounds[0] : 0);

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
  // (one with none at no strength: where any of a batch has one, troika draws every member's, and the edges of all of them were darker for it)
  t.outlineColor = run.color;
  t.outlineOpacity = run.bold ? opacity : 0;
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
