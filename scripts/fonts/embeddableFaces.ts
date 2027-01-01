/**
 * Hands the faces Meno ships to the picture writer, from their files, as the
 * app does from its own (src/ui/fonts/embeddableFaces.ts): the SVG a figure
 * script writes then carries the letters it uses (lib/chem/svgFonts).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EMBED_FALLBACK_FAMILY, registerEmbeddableFace } from "../../src/lib/chem/svgFonts";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const plex = (file: string) => resolve(root, "src-tauri/resources/fonts", file);

export function registerShippedFaces(): void {
  const read = (path: string) => new Uint8Array(readFileSync(path));
  registerEmbeddableFace("IBM Plex Sans", {}, read(plex("IBMPlexSans-Regular.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { italic: true }, read(plex("IBMPlexSans-Italic.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { bold: true }, read(plex("IBMPlexSans-Bold.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { bold: true, italic: true }, read(plex("IBMPlexSans-BoldItalic.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { weight: 500 }, read(plex("IBMPlexSans-Medium.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { weight: 500, italic: true }, read(plex("IBMPlexSans-MediumItalic.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { weight: 600 }, read(plex("IBMPlexSans-SemiBold.ttf")));
  registerEmbeddableFace("IBM Plex Sans", { weight: 600, italic: true }, read(plex("IBMPlexSans-SemiBoldItalic.ttf")));
  registerEmbeddableFace(EMBED_FALLBACK_FAMILY, {}, read(resolve(root, "src/assets/fonts/IBMPlexSansJP-Regular.ttf")));
}
