import plexSans from "../../assets/fonts/IBMPlexSans-Regular.ttf?url";
import plexSansJp from "../../assets/fonts/IBMPlexSansJP-Regular.ttf?url";
import plexSansBold from "../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf?url";
import plexSansMedium from "../../../src-tauri/resources/fonts/IBMPlexSans-Medium.ttf?url";
import plexSansMediumItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-MediumItalic.ttf?url";
import plexSansSemiBold from "../../../src-tauri/resources/fonts/IBMPlexSans-SemiBold.ttf?url";
import plexSansSemiBoldItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-SemiBoldItalic.ttf?url";
import plexSansBoldItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-BoldItalic.ttf?url";
import plexSansItalic from "../../../src-tauri/resources/fonts/IBMPlexSans-Italic.ttf?url";
import type { Cut } from "../../lib/chem/labelFonts";
import { readOrNot } from "./fileWait";
import { EMBED_FALLBACK_FAMILY, registerEmbeddableFace } from "../../lib/chem/svgFonts";

/**
 * The faces Meno ships, which a picture written as SVG carries the letters
 * it uses of (lib/chem/svgFonts): IBM Plex Sans - regular, medium,
 * semibold and bold, each upright and italic - and IBM Plex Sans JP, whose letters stand in for what the
 * first lacks. Read from Meno's own files, once, when a picture is first
 * written; nothing is fetched from anywhere else. A typeface picked from
 * the computer's own is not among them.
 */
const FACES: readonly [string, Cut, string][] = [
  ["IBM Plex Sans", {}, plexSans],
  ["IBM Plex Sans", { italic: true }, plexSansItalic],
  ["IBM Plex Sans", { bold: true }, plexSansBold],
  ["IBM Plex Sans", { bold: true, italic: true }, plexSansBoldItalic],
  ["IBM Plex Sans", { weight: 500 }, plexSansMedium],
  ["IBM Plex Sans", { weight: 500, italic: true }, plexSansMediumItalic],
  ["IBM Plex Sans", { weight: 600 }, plexSansSemiBold],
  ["IBM Plex Sans", { weight: 600, italic: true }, plexSansSemiBoldItalic],
  [EMBED_FALLBACK_FAMILY, {}, plexSansJp],
];

let ready: Promise<void> | undefined;

/**
 * Resolves once the shipped faces are handed in, so that the SVG written
 * next carries its letters. Where a face cannot be read it is left out -
 * the picture then names its typeface only, as before - and the next call
 * tries again; one that never comes is waited for no longer than
 * `FILE_WAIT_MS`.
 */
export function embeddableFacesReady(): Promise<void> {
  ready ??= (async () => {
    let all = true;
    await Promise.all(
      FACES.map(async ([family, style, url]) => {
        try {
          const response = await fetch(url);
          if (!response.ok) throw new Error(String(response.status));
          registerEmbeddableFace(family, style, new Uint8Array(await response.arrayBuffer()));
        } catch {
          all = false;
        }
      }),
    );
    if (!all) ready = undefined;
  })();
  return readOrNot(ready);
}
