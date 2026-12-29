/**
 * The door (./registry) of the styles' panels beside the page: the workspace's own styles, in the plane and in 3D, and a reaction arrow's
 * (docs/WORKSPACE.md, *Drawing style*). A part of no name of its own (../pageParts), needed by a gesture alone: what a document carries of
 * its styles, and what draws in them, is the page's.
 */
import ArrowStylePanel from "../ArrowStylePanel";
import DocumentStylePanel from "../DocumentStylePanel";

export const looks = {
  Document: DocumentStylePanel,
  Arrow: ArrowStylePanel,
};
