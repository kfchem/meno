/**
 * A page in a box that a site shows larger or smaller than it lays it out (a transform, `zoom`), laid out in the screen's own pixels all
 * the same: as large as it is seen, and scaled back into its box. So all that is read of the screen - where the pointer is, how large a
 * canvas is, where a menu goes - is in the page's own pixels, as in a window of the app's, and a menu's words are as large as anywhere
 * (docs/ARCHITECTURE.md, *An element in any author's page*). The app's own pages are never in such a box.
 */
import { seeFrom, seenFrom, type OnScreen, type SeenFrom } from "./seenFrom";

/** How many of the screen's pixels one of `el`'s own is; 1 where that cannot be told. `el` has no edge of its own. */
export function scaleOf(el: Element): number {
  const scale = el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).width);
  // (a layout's widths are whole 64ths of a pixel)
  return scale > 0 && scale < Infinity && Math.abs(scale - 1) > 0.002 ? scale : 1;
}

/** `box`, of the screen's pixels, in those of what is shown `scale` times as large. */
export const ownBox = ({ left, top, width, height }: OnScreen, scale: number): OnScreen => ({ left: left / scale, top: top / scale, width: width / scale, height: height / scale });

/** The browser's next two frames, begun: the first lays out what was changed and tells what has another size. */
const laidOut = () => new Promise<void>((go) => requestAnimationFrame(() => requestAnimationFrame(() => go())));

/**
 * The page of `store` in `place`, which fills its parent, and `layer`, that of its menus: `fit` lays both out for the scale the parent has
 * now, `rescaled` told of another one before that is measured. What is seen of the page stays, which takes till what it gives is settled; null where the scale is as it was.
 */
export function fitsScreen(place: HTMLElement, layer: HTMLElement, store: object, rescaled: (scale: number) => void): { scale(): number; fit(): Promise<void> | null } {
  let scale = 1;
  /** Where the page goes to be seen from, its scale having changed. */
  let goes: SeenFrom | null = null;
  let corner = { x: 0, y: 0 };
  // (what a site moves, scales or blurs has a corner of its own for all that is fixed in it: the menus are placed from the window's)
  const overWindow = () => {
    const { left: x, top: y } = layer.getBoundingClientRect();
    if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) return;
    corner = { x: corner.x - x, y: corner.y - y };
    layer.style.transform = `translate(${corner.x}px, ${corner.y}px)`;
  };
  const seen = async (from: SeenFrom) => {
    goes = from;
    // (once the canvas has its new size: the view follows that, as if a panel beside it had moved)
    await laidOut();
    if (goes !== from) return;
    goes = null;
    seeFrom(store, from);
  };
  return {
    scale: () => scale,
    fit() {
      const now = scaleOf(place.parentElement!);
      const by = now / scale;
      if (by !== 1) {
        scale = now;
        const size = now === 1 ? "" : `${100 * now}%`;
        Object.assign(place.style, { inset: size && "0 auto auto 0", width: size, height: size, transform: size && `scale(${1 / now})`, transformOrigin: size && "0 0" });
        rescaled(now);
      }
      overWindow();
      if (by === 1) return null;
      const from = goes ?? seenFrom(store);
      return from ? seen({ ...from, zoom: from.zoom * by }) : Promise.resolve();
    },
  };
}
