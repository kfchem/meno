/**
 * What edits a structure in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure edited in any page*): the app's own page,
 * `Workspace`, mounted in the element's root with its drawing part alone. Fetched by the element (./element) when a visitor reaches into
 * one that may be edited, and by nothing else.
 */
// (a press let go outside the window ended, and a Mac's Ctrl-press told as a right press, heard before the page's own listeners - as main.tsx has them)
import "../../ctrlPressFirst";
import "../../releasesFirst";
import "../../ui/fonts/textRenderer";
import { createRoot } from "react-dom/client";
import css from "../../App.css?inline";
import { DEFAULT_WORKSPACE_3D } from "../../lib/chem/workspaceStyle3d";
import { styleOf } from "../../lib/chem/style";
import { stepByKey } from "../../lib/doc/undoKey";
import { takeSteps } from "../../lib/doc/takeSteps";
import { elementHost, giveHost, HostGiven } from "../../lib/page/host";
import { setPlatform } from "../../lib/platform";
import { page as browserPage } from "../../lib/platform/page";
import { loadAppSettings } from "../../lib/settings/appSettings";
import { layerIn, Page, PageContext } from "../../ui/page";
import { cursorCss } from "../../ui/theme/cursors";
import { sheetInRoot } from "../../ui/theme/sheetInRoot";
import { cleanUp } from "../../ui/features/Workspace/chem/cleanUp";
import { layoutWorkersFound } from "../../ui/features/Workspace/chem/layOut";
import { drawnText, structureCount, type DrawnTextKind } from "../../ui/features/Workspace/chem/drawnText";
import { pressHeld } from "../../ui/features/Workspace/components/pressHeld";
import { createWorkspaceDocument } from "../../ui/features/Workspace/document";
import { drawnOf } from "../../ui/features/Workspace/fileActions";
import { connectStoreToDocument, storeOf } from "../../ui/features/Workspace/store";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { extentIn } from "../../ui/features/Workspace/style3dOf";
import Workspace from "../../ui/features/Workspace/Workspace";
import { pictureOf } from "./picture";

/** A drawing being edited: what it holds now, what the element's methods do to it, and its page shown or put by. */
export type Editor = {
  text(kind: DrawnTextKind): string;
  picture(zoom: number): ReturnType<typeof pictureOf>;
  /** One step back (-1) or forward (1). */
  step(n: 1 | -1): void;
  clear(): void;
  cleanUp(): Promise<void>;
  /** Its page drawn, or, with its document, undo and selection kept, at rest. */
  draw(on: boolean): void;
  gone(): void;
};

/** (one for every element's root: Meno's look, and its pointers) */
let sheets: CSSStyleSheet[] | null = null;
let begun: Promise<unknown> | null = null;

/** What all the elements' pages share, made ready once. Nothing is kept in the browser's storage, and there are no files. */
function ready(): Promise<unknown> {
  if (!begun) {
    setPlatform({ ...browserPage(), storage: null, files: null });
    for (const [style, file] of [
      ["normal", new URL("../../assets/fonts/IBMPlexSans-Medium.woff2", import.meta.url)],
      ["italic", new URL("../../assets/fonts/IBMPlexSans-MediumItalic.woff2", import.meta.url)],
    ] as const)
      document.fonts.add(new FontFace("IBM Plex Sans", `url("${file.href}")`, { display: "block", weight: "500", style }));
    begun = Promise.all([loadAppSettings(), layoutWorkersFound()]);
  }
  return begun;
}

function looks(): CSSStyleSheet[] {
  if (!sheets) {
    const pointers = new CSSStyleSheet();
    pointers.replaceSync(cursorCss());
    sheets = [sheetInRoot(css), pointers];
  }
  return sheets;
}

/** `drawn` opened in `place`, an element in a root of its own, in the style named; `changed` is told of each step made, taken back or done again, with how many structures there are. */
export async function editorIn(place: HTMLElement, drawn: Drawn | null, preset: string, changed: (structures: number) => void): Promise<Editor> {
  await ready();
  const root = place.getRootNode() as ShadowRoot;
  root.adoptedStyleSheets = [...new Set([...looks(), ...root.adoptedStyleSheets])];
  const style = { preset, changes: {} };
  const doc = createWorkspaceDocument(undefined, style, DEFAULT_WORKSPACE_3D, extentIn);
  const store = storeOf(doc);
  // (put down as a paste is, and that is where its history begins)
  const unconnect = connectStoreToDocument(store, doc);
  if (drawn) store.getState().pasteModel(drawn, "add structure");
  store.getState().clearSel();
  doc.reset(doc.getState());
  unconnect();

  const inner = place.appendChild(document.createElement("div"));
  inner.style.cssText = "position:absolute;inset:0";
  const page = new Page(place.appendChild(layerIn(root)));
  const host = elementHost(place, inner);
  giveHost(store, host);
  const onKey = (e: KeyboardEvent) => stepByKey(e, doc);
  host.addEventListener("keydown", onKey, true);

  const now = () => drawnOf(store.getState());
  // (told once a gesture under way is over: it is one step)
  let last = doc.getState();
  let waiting = false;
  const settle = () => {
    waiting = false;
    if (doc.getState() === last) return;
    if (pressHeld()) return later();
    last = doc.getState();
    changed(structureCount(now()));
  };
  const later = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(settle);
  };
  const unheard = doc.subscribe(later);

  const react = createRoot(inner);
  return {
    text: (kind) => drawnText(now(), kind),
    picture: (zoom) => pictureOf(now(), styleOf(doc.getState().style), zoom, "paper"),
    step: (n) => void takeSteps(doc, n),
    clear() {
      store.getState().selectAll();
      store.getState().deleteSelection();
    },
    cleanUp: () => cleanUp(store),
    draw: (on) =>
      react.render(
        <PageContext.Provider value={page}>
          <HostGiven value={host}>
            <Workspace tabId="structure" document={doc} active={on} parts="drawing" />
          </HostGiven>
        </PageContext.Provider>,
      ),
    gone() {
      unheard();
      host.removeEventListener("keydown", onKey, true);
      react.unmount();
      place.replaceChildren();
    },
  };
}
