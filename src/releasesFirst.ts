// A press let go where the window never heard it - outside the window - is
// ended where it was last seen by a listener on the window that must hear the
// pointer before any other but whose a touch is (touchesFirst) and which
// button a press is (ctrlPressFirst), so that the button found up ends the
// press before anything else hears the pointer (store/gesture
// `watchReleases`). It is put on here, by the module main.tsx imports
// third; the module it imports runs only what tells the node an event began
// on, which has no imports of its own (releasesFirst.test).
import { watchReleases } from "./ui/features/Workspace/store/gesture";

if (typeof window !== "undefined") watchReleases(window);
