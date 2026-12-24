// On a Mac, Ctrl and a press on the page is a right press, and is told so
// before anything looks at which button it was (utils/ctrlPress): by a
// listener put on the window here, by the module main.tsx imports second -
// after whose a touch is (touchesFirst), which looks at no button, and
// before what ends a press let go outside the window (releasesFirst), which
// ends it with the button it came down with. What it imports puts nothing on
// the window itself (ctrlPress.test).
import { IS_MAC } from "./lib/doc/shortcuts";
import { tellCtrlPresses } from "./ui/features/Workspace/utils/ctrlPress";

if (typeof window !== "undefined" && IS_MAC) tellCtrlPresses(window);
