import type { Writer } from "../../../../lib/io/writers";
import type { OptionValues } from "../../../../lib/options";
import { tooLargeSaid, widthAsked, type PictureDrawn } from "../../../../lib/picture/askedWidth";
import { pictureDpiFor } from "../copiedPng";

/** A picture's choices of one of its options, by its id: none, where it is no choice or it has none of that id. */
export const choicesOf = (writer: Writer, id: string) => {
  const o = writer.options.find((x) => x.id === id);
  return o?.type === "choice" ? o.choices : [];
};

/** Why a picture cannot be drawn so wide at the resolution chosen, and what can be (lib/picture/askedWidth `tooLargeSaid`); null where it can, or where it has none. */
export function tooLarge(writer: Writer, values: OptionValues, drawn: PictureDrawn | undefined): string | null {
  const offered = choicesOf(writer, "dpi").map((c) => Number(c.value));
  return drawn && offered.length ? tooLargeSaid(drawn, widthAsked(values), Number(values.dpi), offered, pictureDpiFor) : null;
}
