/**
 * The mark of a file a workspace keeps that could not be had - damaged in
 * its file, or not in it (lib/doc/notHad): a picture's sheet, or a PDF's
 * page, crossed from corner to corner, as long as it is so.
 */
import * as THREE from "three";

/** Its two lines, corner to corner of a sheet a unit wide and high about its middle: scaled to the sheet it crosses. */
export const NOT_HAD_CROSS = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0], 3));

/** The colour it is drawn in: the page's grey for what it names. */
export const NOT_HAD_COLOR = "#59636e";

/** What a picture or a PDF that could not be had says, in the mark beside its top right corner (NotesMark3D): its cross is its own look. */
export const NOT_HAD_SAID = "Could not be read from the workspace";

/** What a picture had, but not to be shown, says in its mark: its bytes are there, but no image - or film - could be made of them. */
export const notOpenedSaid = (film: boolean) => `Its ${film ? "film" : "image"} could not be opened`;

/**
 * What a picture's mark says as it is now (NotesMark3D): that it could not
 * be had (`notHad`), or that what was had could not be opened (`unread`) -
 * while it is not drawn; nothing once it is.
 */
export function pictureSays(at: { notHad: boolean; unread: boolean; film: boolean; drawn: boolean }): string[] {
  if (at.drawn) return [];
  return at.notHad ? [NOT_HAD_SAID] : at.unread ? [notOpenedSaid(at.film)] : [];
}
