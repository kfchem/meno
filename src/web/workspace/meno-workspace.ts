/** What a page loads (vite.web.config.ts): the elements made known to it. Imported where there is no page, it does nothing. */
import { defineWorkspaceElement } from "./element";

export { WORKSPACE_ELEMENT, type WorkspaceElement, type WorkspaceFault } from "./element";

defineWorkspaceElement();
