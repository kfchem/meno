/**
 * What of the app's page a workspace is mounted with (docs/ARCHITECTURE.md, *A structure edited in any page*), said once, by Workspace's
 * `parts`, to all that is drawn in it.
 *
 * "all", the default, is the app's own: everything. "drawing" is the 2D page alone, for a page that is not Meno's: no saving, opening or
 * dropping of files, no column of texts and PDFs, no conversations, calculations or slides, nothing made in 3D and nothing kept for another
 * time. What is left out is not there: no button is greyed, no key is taken for it.
 */
import { createContext, useContext } from "react";

export type PageParts = "all" | "drawing";

export const PagePartsGiven = createContext<PageParts>("all");

/** Whether the page drawn in has all of the app's parts. */
export const useWholePage = (): boolean => useContext(PagePartsGiven) === "all";
