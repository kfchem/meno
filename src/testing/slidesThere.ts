/** What a talk and its slides' steps are worked out by, there from the start as it is in the app (Workspace/parts/presenting): imported by a test that asks it of a store of its own. */
import { presenting } from "../ui/features/Workspace/parts/presenting";
import { give } from "../ui/features/Workspace/parts/registry";

give("presenting", presenting);
