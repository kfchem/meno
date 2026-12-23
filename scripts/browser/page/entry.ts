/**
 * Meno's page as the app loads it (src/main.tsx), and one door for the check
 * (../smoke.ts) besides: what a copy put down, read back, and the SVG of it,
 * written by Export's own writer - whose Save dialog is the desktop shell's,
 * which a browser page does not have.
 */
import "../../../src/main";
import { readClipboard, writeClipboard } from "../../../src/lib/clipboard";
import { styleOf } from "../../../src/lib/chem/style";
import { useAppSettings } from "../../../src/lib/settings/appSettings";
import { seenDrawingSvg } from "../../../src/ui/features/Workspace/fileActions";
import { readRecord } from "../../../src/ui/features/Workspace/utils/copyPaste";

/** What the last copy holds of `flavor`, as text; null where it holds none. */
async function copied(flavor: "meno" | "mol"): Promise<string | null> {
  return (await readClipboard([flavor]))?.text ?? null;
}

const door = {
  /** The clipboard emptied: what is read next is of a copy made since. */
  forget: () => writeClipboard([]),
  /** The molfile of the last copy; null where nothing was copied. */
  molfile: () => copied("mol"),
  /** What was copied last, as Export writes it as SVG, in the style Settings gives a new workspace. */
  async svg(): Promise<string | null> {
    const record = await copied("meno");
    const drawn = record && readRecord(record);
    if (!drawn) return null;
    return seenDrawingSvg(drawn, { aromaticEnabled: false, aromaticRings: {} }, styleOf(useAppSettings.getState().drawingStyle), true);
  },
};
export type Door = typeof door;
Object.assign(window, { menoCheck: door });
