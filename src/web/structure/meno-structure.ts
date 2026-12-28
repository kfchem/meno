/** What a page loads (vite.web.config.ts): the elements made known to it. Imported where there is no page, it does nothing. */
import { defineStructureElement } from "./element";

export { STRUCTURE_ELEMENT, type StructureElement, type StructureFault } from "./element";

defineStructureElement();
