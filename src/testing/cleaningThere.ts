/** What lays structures out and makes them in 3D, there from the start as it is in the app (Workspace/parts/cleaning): imported by a test that asks it through the page's own files. */
import { cleaning } from "../ui/features/Workspace/parts/cleaning";
import { give } from "../ui/features/Workspace/parts/registry";

give("cleaning", cleaning);
