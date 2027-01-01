/**
 * What the column shows going over from one tab to another (docs/LOOK.md,
 * *Motion*): the one chosen is there from the first frame, to be read,
 * scrolled and clicked, and what was seen before lies over it and goes out
 * in `DURATION.quick`, the same share in every frame.
 *
 * What the column shows is drawn by two hands. A text and a PDF are the
 * canvas's, in the column's pass (PdfColumn), under all else; a table, a
 * conversation, the slides' steps are the page's HTML, over it (TextColumn).
 * So how much of each is seen is counted here, once for both: every body has
 * a share of what is seen, the shares together the whole of it, and each
 * goes evenly from the share it has to the one it is to have - all of it for
 * the one chosen, none for the others. How strongly each must be drawn to
 * have its share, with what lies over it, is worked out from the shares
 * (`strengths`, `picture`); which of them lies over which changes nothing.
 * Another chosen on the way goes on from the shares there are: from what is
 * seen to the last one chosen, whatever was asked for between.
 *
 * What the canvas drew there is gone from it as another is drawn, and is
 * kept as a picture meanwhile: one, of what was seen, and so never more than
 * one, however many tabs were pressed. The PDF and the text it drew, kept
 * drawing instead, would each have to be drawn whole in every frame and then
 * be made faint as one: a picture is that, drawn once.
 *
 * It has no clock of its own: the canvas steps it (`step`), in the frame it
 * draws where it has a picture to draw, else in the screen's alone, so that
 * what the page's HTML shows and what the canvas does are of one frame. With
 * no canvas that draws, all of it is there at once.
 */
import { DURATION, evenly, frameStep } from "../../../theme/motion";
import type { EditorStore } from "../store";

/** A body the page's HTML shows: how it is drawn as strong as said (null, at rest: wholly there), and what is done once it has gone. */
export type OverBody = {
  /** The canvas is not seen through it (the card that asks for a locked PDF's password lies on its pages). */
  covers: boolean;
  draw: (strength: number | null) => void;
  gone: () => void;
};

/** A share of what is seen: now, as the way began, and at its end. */
type Share = { now: number; from: number; to: number };
const share = (now: number, to = now): Share => ({ now, from: now, to });

/** Less than this is not seen. */
const NOTHING = 1e-6;

/** The canvas that draws the column: whether it draws now, and asked for a frame. */
export type OverCanvas = { draws: () => boolean; ask: () => void };

export class ColumnOver {
  private canvas: OverCanvas | null = null;
  private chosen: string | null = null;
  private readonly bodies = new Map<string, { body: OverBody; share: Share }>();
  /** The picture of what the canvas showed before: its share, and how it is let go. */
  private kept: { share: Share; drop: () => void } | null = null;
  /** How far the way is, of 1; null at rest. */
  private way: number | null = null;
  private begins = false;

  /** A body of the page's HTML that has come: not seen till it is chosen. */
  came(key: string, body: OverBody): void {
    this.bodies.set(key, { body, share: share(this.way === null && key === this.chosen ? 1 : 0) });
  }

  /** One taken off the page. */
  left(key: string): void {
    this.bodies.delete(key);
  }

  /** The body `key` chosen to be shown, the page's HTML's or the canvas's; the first the column shows is simply there. */
  choose(key: string): void {
    if (this.chosen === key) return;
    const first = this.chosen === null;
    this.chosen = key;
    for (const [k, b] of this.bodies) b.share = share(b.share.now, k === key ? 1 : 0);
    if (this.kept) this.kept.share = share(this.kept.share.now, 0);
    this.setOut(first);
  }

  /** The canvas that steps it gone, or there (null, none): all of it where it is to be. */
  drawnBy(canvas: OverCanvas | null): void {
    this.canvas = canvas;
    if (!canvas) this.end();
  }

  /** The page put away, no frame of it drawn till it is back: what is on its way is where it is to be, and the picture kept let go. */
  putAway(): void {
    if (this.going) this.end();
  }

  /** The column taken off the page: what it shows next is its first. */
  shut(): void {
    this.chosen = null;
    this.end();
  }

  /**
   * The canvas is about to draw another text or PDF there: whether what it
   * shows now is seen, and is to be kept as a picture (`keep`).
   */
  canvasSeen(): boolean {
    return this.chosen !== null && !!this.canvas?.draws() && this.shareOfCanvas() > NOTHING;
  }

  /** That picture taken, of all the canvas showed - the last one, still going, in it: it goes from there. */
  keep(drop: () => void): void {
    const now = this.shareOfCanvas();
    this.kept?.drop();
    this.kept = { share: share(now, 0), drop };
    for (const b of this.bodies.values()) b.share = share(b.share.now, b.share.to);
    this.setOut(false);
  }

  get going(): boolean {
    return this.way !== null;
  }

  /** The time of a frame gone by, `dt` seconds after the last: whether there is more to come. */
  step(dt: number): boolean {
    if (this.way === null) return false;
    this.way += frameStep(dt, this.begins) / DURATION.quick;
    this.begins = false;
    if (this.way >= 1 - NOTHING) {
      this.end();
      return false;
    }
    const at = evenly(this.way);
    for (const s of this.shares()) s.now = s.from + (s.to - s.from) * at;
    this.draw();
    return true;
  }

  /** How strong the picture of what the canvas showed before is drawn over what it shows now; 0, none is kept. */
  picture(): number {
    const all = this.shareOfCanvas();
    return this.kept && all > NOTHING ? Math.min(1, this.kept.share.now / all) : 0;
  }

  private *shares(): Iterable<Share> {
    for (const b of this.bodies.values()) yield b.share;
    if (this.kept) yield this.kept.share;
  }

  /** All that no body of the page's HTML hides. */
  private shareOfCanvas(): number {
    let hidden = 0;
    for (const b of this.bodies.values()) if (b.body.covers) hidden += b.share.now;
    return Math.max(0, 1 - hidden);
  }

  private setOut(atOnce: boolean): void {
    if (atOnce || !this.canvas?.draws()) return this.end();
    this.way = 0;
    this.begins = true;
    this.draw();
    this.canvas.ask();
  }

  /** All of it where it is to be, and what is no more seen let go. */
  private end(): void {
    this.way = null;
    this.kept?.drop();
    this.kept = null;
    for (const [key, b] of [...this.bodies]) {
      b.share = share(key === this.chosen ? 1 : 0);
      if (b.share.now) b.body.draw(null);
      else b.body.gone();
    }
  }

  private draw(): void {
    const all = [...this.bodies.values()];
    const drawn = strengths(all.map((b) => ({ covers: b.body.covers, share: b.share.now })));
    all.forEach((b, i) => b.body.draw(drawn[i]));
  }
}

/**
 * How strong bodies are drawn, each over the ones before it, to have their
 * shares of what is seen: what the ones over it let through of it, made up
 * for. One the canvas is seen through has its share as its strength.
 */
export function strengths(bodies: readonly { covers: boolean; share: number }[]): number[] {
  const out = bodies.map((b) => b.share);
  let over = 0;
  for (let i = bodies.length - 1; i >= 0; i--) {
    if (!bodies[i].covers) continue;
    out[i] = over < 1 - NOTHING ? Math.min(1, bodies[i].share / (1 - over)) : 0;
    over += bodies[i].share;
  }
  return out;
}

const OVERS = new WeakMap<EditorStore, ColumnOver>();

/** The one going over of a workspace's column. */
export function columnOverOf(store: EditorStore): ColumnOver {
  let o = OVERS.get(store);
  if (!o) OVERS.set(store, (o = new ColumnOver()));
  return o;
}
