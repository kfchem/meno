// First of all, before any other listener is put on the window: whose a touch is (touchesFirst)
import "./touchesFirst";
// Then, before anything looks at which button a press is: a Mac's Ctrl-press on the page told as the right press it is (ctrlPressFirst)
import "./ctrlPressFirst";
// Next, before any other listener on the window: a press let go outside it ended where it was last seen (releasesFirst)
import "./releasesFirst";
// Before anything else but those: the page's errors and warnings into Meno's log as well (lib/log)
import "./lib/logStart";
// Before anything draws text: where text finds the characters its font lacks.
import "./ui/fonts/textRenderer";
// Which shell this is, the app's or a browser page's, said before anything asks for what it has (lib/platform)
import "./lib/platform/start";
// What holds of the app's window alone: its page never scrolls (Meno's look is App's sheet)
import "./window.css";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
// The app's readers of files, filled in before anything is read (lib/calc/reading)
import "./lib/platform/startReaders";
import { isTauri } from "@tauri-apps/api/core";
import { refreshPlugins } from "./lib/plugins/inPlace";
import { beforeFirstDraw } from "./startUp";
import { askOpenedFiles } from "./lib/openedFiles";
import { holdFirstAhead } from "./lib/pdf/reader";
import { installCursors } from "./ui/theme/cursors";
import { watchInput } from "./lib/core/calm";
import { noPageZoom } from "./lib/page/noPageZoom";
import { enumerateWorkerMade } from "./ui/features/Workspace/workflow/enumerateOff";
import { startIconPictures } from "./ui/iconPictures";
import { loadPageFaces } from "./ui/fonts/pageFaces";

// The window's own faces loaded now, not when some text first asks for one: a page then laid itself out again as one came (ui/fonts/pageFaces)
loadPageFaces();

// Meno's own pointers, for whatever asks for one (ui/theme/cursors)
installCursors();

// Small icons keep fine edges where the window draws their paths coarsely (ui/iconPictures)
startIconPictures();

// What the window does for itself in the background waits for the hands to rest (lib/core/calm)
watchInput();

// Enumerate's products, and Check structures on many drawings, made in a worker of their own (workflow/enumerateOff): named here, where no worker's code reaches
enumerateWorkerMade(() => new Worker(new URL("./ui/features/Workspace/workflow/enumerateWorker.ts", import.meta.url), { type: "module" }));

// A touchpad's pinch zooms what is pinched, and nowhere the page itself (lib/page/noPageZoom)
noPageZoom(window);

// Before the first draw (startUp): the plugins Meno knows of, Settings, and the files Meno was started with.
const inApp = isTauri();
void beforeFirstDraw(
  () => (inApp ? refreshPlugins() : Promise.resolve()),
  // (and the first PDF among them read from then on, beside the rest: lib/pdf/reader)
  () => (inApp ? askOpenedFiles().then((paths) => (holdFirstAhead(paths), paths)) : Promise.resolve([])),
).then((opened) =>
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App opened={opened} />
    </React.StrictMode>,
  ),
);
