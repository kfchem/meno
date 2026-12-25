import type { WorkspaceDocument } from "../document";
import type { EditorState } from "../store/types";

/** What the editor shows as the document it is of: the whole drawing, every record of each stack of drawings, and the page's style by its name there. */
export const pageOf = (s: EditorState): WorkspaceDocument => ({ ...s, model: s.fullModel ?? s.model, style: s.docStyle }) as unknown as WorkspaceDocument;
