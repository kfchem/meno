import { useLayoutEffect, type RefObject } from "react";
import { MENU_OFF, panFor, standsOverColumn } from "./menuAt";

/** What a menu needs of the canvas to stand at a point on the page and keep it there. */
export type MenuAnchor = {
  /** Where a point on the page is on the canvas now, in px from its top left corner - null before the canvas is drawn. */
  project: (at: { x: number; y: number }) => { x: number; y: number } | null;
  /** The point on the page that a point on the canvas, in px from its top left corner, shows now - null before the canvas is drawn. */
  world: (px: { x: number; y: number }) => { x: number; y: number } | null;
  /** The canvas's size, and how much of its right side the column covers. */
  room: () => { width: number; height: number; cover: number } | null;
  /** The page slid on the screen by so many px, right and down where positive (the view eased along, never zoomed). */
  pan: (dx: number, dy: number) => void;
  /** A menu open that the view may move for, held until the letting go it returns: the view goes back once the last is let go (menuRoom). */
  hold: () => () => void;
};

/**
 * A menu opened at `from`, a point on the canvas (docs/EDITOR-2D.md, *Menus*):
 * its top left corner `MENU_OFF` up and to the right of the point, whatever
 * its size, and kept there as the view moves - it is anchored to the page.
 * Where any of it lies past the canvas - the column's cover counted - the
 * view eases along by just that and a margin (`panFor`), as it opens and
 * again as it grows (a panel opened in it). It is held open on the anchor as
 * long as it stands (`hold`): once it has shut, and nothing else the view
 * moved for is open, the view eases back where it was before the first menu
 * moved it - unless the chemist, or a row, has moved it meanwhile (menuRoom).
 * Without `anchor` it stands at `from`, as it first renders. Asked for in the
 * column (`overColumn`), it stands over it by the pointer, whole in the
 * window, and nothing of the page moves for it.
 */
export function useMenuAt(ref: RefObject<HTMLElement | null>, from: { x: number; y: number }, anchor: MenuAnchor | undefined, overColumn = false): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    if (overColumn) {
      const stand = () => {
        const view = anchor.room();
        if (!view) return;
        const c = standsOverColumn(from, { width: el.offsetWidth, height: el.offsetHeight }, view);
        el.style.left = `${c.left}px`;
        el.style.top = `${c.top}px`;
      };
      stand();
      const grown = new ResizeObserver(stand);
      grown.observe(el);
      return () => grown.disconnect();
    }
    let last = "";
    // (the point on the page that it was opened at, taken once)
    const at = anchor.world(from);
    const corner = () => {
      const p = (at && anchor.project(at)) ?? from;
      return { left: p.x + MENU_OFF, top: p.y - MENU_OFF };
    };
    const place = () => {
      const c = corner();
      const key = `${c.left},${c.top}`;
      if (key === last) return;
      last = key;
      el.style.left = `${c.left}px`;
      el.style.top = `${c.top}px`;
    };
    const room = () => {
      const view = anchor.room();
      if (!view) return;
      const c = corner();
      const { dx, dy } = panFor({ left: c.left, top: c.top, right: c.left + el.offsetWidth, bottom: c.top + el.offsetHeight }, { left: 0, top: 0, right: view.width, bottom: view.height }, view.cover);
      if (dx !== 0 || dy !== 0) anchor.pan(dx, dy);
    };
    const letGo = anchor.hold();
    place();
    room();
    const ro = new ResizeObserver(room);
    ro.observe(el);
    let frame = requestAnimationFrame(function follow() {
      place();
      frame = requestAnimationFrame(follow);
    });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      letGo();
    };
    // (the point it was opened at is the one it keeps)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor]);
}
