/** What runs a workflow's steps, there from the start as it is in the app (Workspace/parts/calculations): imported by a test that runs one on a store of its own. */
import { calculations } from "../ui/features/Workspace/parts/calculations";
import { give } from "../ui/features/Workspace/parts/registry";

give("calculations", calculations);
