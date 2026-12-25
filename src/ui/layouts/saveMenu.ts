import { shortcutLabel } from "../../lib/doc/shortcuts";

/** One row of the save icon's menu: its name, its keys, and whether it can be chosen with the tab in front. */
export type SaveRow = { name: string; keys: string; run: () => void; disabled: boolean };

const nothing = () => {};

/**
 * What the save icon's menu holds (docs/WORKSPACE.md, *Saving*): Save and Save As… - for a workspace in front, else shown and not
 * to be chosen - and Open…, always; each with its keys, as they do the same. Between them, for a workspace that holds slides, its
 * slides as a PDF (docs/PRESENTING.md, *Slides as a PDF*).
 */
export function saveMenuRows(o: { save?: () => void; saveAs?: () => void; slidesPdf?: () => void; open: () => void }, mac?: boolean): SaveRow[] {
  return [
    { name: "Save", keys: shortcutLabel("S", false, mac), run: o.save ?? nothing, disabled: !o.save },
    { name: "Save As…", keys: shortcutLabel("S", true, mac), run: o.saveAs ?? nothing, disabled: !o.saveAs },
    ...(o.slidesPdf ? [{ name: "Slides as PDF…", keys: "", run: o.slidesPdf, disabled: false }] : []),
    { name: "Open…", keys: shortcutLabel("O", false, mac), run: o.open, disabled: false },
  ];
}
