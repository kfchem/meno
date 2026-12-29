/**
 * What copies a structure that is only looked at in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure shown in any page*): the
 * whole drawing, in the forms and by the writing of the app's own Copy. Fetched by the element (./element) with the first copy, by nothing
 * else, and built by itself: nothing of the part that edits is reached from here.
 */
import { styleOf } from "../../lib/chem/style";
import { clipboard } from "../../lib/platform/page/clipboard";
import { DEFAULT_APP_SETTINGS } from "../../lib/settings/appSettings";
import { flatPicture } from "../../ui/features/Workspace/copiedPng";
import { copyForms, copyWritten, PICTURE_NOT_COPIED } from "../../ui/features/Workspace/copyForms";
import { emptyWorkspaceDocument } from "../../ui/features/Workspace/emptyDocument";
import { labelPtOf } from "../../ui/features/Workspace/restyle";
import type { Drawn } from "../../ui/features/Workspace/store/types";

const clip = clipboard();
/** How many copies were begun: a later one has the clipboard. */
let begun = 0;

/** `drawn` copied whole, in the style named: whether the browser's clipboard has it, its words at least. */
export async function copied(drawn: Drawn, preset: string): Promise<boolean> {
  const mine = ++begun;
  const stale = () => mine !== begun;
  const choice = { preset, changes: {} };
  const style = styleOf(choice);
  const part = { ...drawn, bondPt: style.bondLengthPt, labelPt: labelPtOf(choice) };
  const pictures = await flatPicture(part, emptyWorkspaceDocument(), style, DEFAULT_APP_SETTINGS.pictures.dpi).catch(() => []);
  const forms = copyForms(part, new Set(await clip.takes()));
  if (stale()) return false;
  const put = await copyWritten(clip.write, forms, [], pictures, stale);
  if (put === "passed") return false;
  if (put === "no picture" || !pictures.length) console.warn(PICTURE_NOT_COPIED);
  return clip.outside();
}
