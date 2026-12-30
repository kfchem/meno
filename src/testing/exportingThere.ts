/** What makes exported files and copied pictures, there from the start as it is in the app (Workspace/parts/exporting): imported by a test that asks it through the page's own files. */
import { exporting } from "../ui/features/Workspace/parts/exporting";
import { give } from "../ui/features/Workspace/parts/registry";

give("exporting", exporting);
