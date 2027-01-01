import clsx from "clsx";

/**
 * A card of several, one of them chosen - a drawing style, a style in 3D, a
 * set of colours (docs/LOOK.md, *Controls*, *Choice of cards*): its border,
 * the ring that makes it bolder and its ground go over together and evenly,
 * whichever element the card is. The ring is a shadow, which Tailwind's
 * `transition-colors` leaves out: it was there, or gone, in one frame. Under
 * the pointer a card not chosen takes its ground quick, as a button does.
 */
export const cardLook = (on: boolean, ground: { on: string; off: string }) =>
  clsx(
    "rounded-lg border transition-[background-color,border-color,color,box-shadow] duration-150 ease-meno-leave outline-none",
    on ? `border-accel-base ring-1 ring-accel-base ${ground.on}` : `border-gh-line hover:ease-meno ${ground.off}`,
  );
