/** A workspace with nothing on it: what a page starts as, and what a structure is worked on in where no page is shown. Apart from ./document, whose edits reach the readers of calculations and the shell. */
import { DEFAULT_STYLE_CHOICE, type StyleChoice } from "../../../lib/chem/style";
import { DEFAULT_WORKSPACE_3D, type Workspace3D } from "../../../lib/chem/workspaceStyle3d";
import type { WorkspaceDocument } from "./document";

/** An empty workspace in `style` - by default Meno's own, for a document that is only worked on, never shown. */
export function emptyWorkspaceDocument(style: StyleChoice = DEFAULT_STYLE_CHOICE, style3d: Workspace3D = DEFAULT_WORKSPACE_3D): WorkspaceDocument {
  return {
    style,
    style3d,
    model: { atoms: [], bonds: [] },
    arrows: [],
    pluses: [],
    aromaticEnabled: false,
    aromaticRings: {},
    nextId: 1,
    nextArrowId: 1,
    nextPlusId: 1,
    molecules3d: [],
    nextMolecule3dId: 1,
  };
}
