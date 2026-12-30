/**
 * What a visitor looks at or edits a structure on in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure on the app's page*):
 * the app's own page, `Workspace`, mounted in the element's root. Fetched by the element (./element) once one is seen, or reached into,
 * and by nothing else.
 */
// (a press let go outside the window ended, and a Mac's Ctrl-press told as a right press, heard before the page's own listeners - as main.tsx has them)
import "../../ctrlPressFirst";
import "../../releasesFirst";
import "../../ui/fonts/textRenderer";
import { createRoot, type Root } from "react-dom/client";
import css from "../../App.css?inline";
import { DEFAULT_WORKSPACE_3D } from "../../lib/chem/workspaceStyle3d";
import { styleOf } from "../../lib/chem/style";
import { lastCopy } from "../../lib/clipboard";
import { saverOf } from "../../lib/doc/savers";
import { stepByKey } from "../../lib/doc/undoKey";
import { takeSteps } from "../../lib/doc/takeSteps";
import { clipboardIntent, COPY_KEY, isTextTarget, keepClipboard, keepPageUnselected, keepSystemMenuShut } from "../../lib/doc/shortcuts";
import { elementHost, giveHost, HostGiven, type Host } from "../../lib/page/host";
import { noPageZoom } from "../../lib/page/noPageZoom";
import { platform, setPlatform } from "../../lib/platform";
import { page as browserPage } from "../../lib/platform/page";
import { clipboard } from "../../lib/platform/page/clipboard";
import { window as talkWindow } from "../../lib/platform/page/window";
import { loadAppSettings } from "../../lib/settings/appSettings";
import { layerIn, Page, PageContext } from "../../ui/page";
import { cursorCss } from "../../ui/theme/cursors";
import { sheetInRoot } from "../../ui/theme/sheetInRoot";
import "../../ui/features/Workspace/parts/onNeed";
import { allThere } from "../../ui/features/Workspace/parts/needs";
import { cleanUp } from "../../ui/features/Workspace/chem/cleaningAsked";
import { drawnText, structureCount, type DrawnTextKind } from "../../ui/features/Workspace/chem/drawnText";
import { onceEscapeHeard } from "../../ui/features/Workspace/columnEscape";
import { beganOnPage, ownTouches } from "../../ui/features/Workspace/components/pageTouches";
import { pressHeld } from "../../ui/features/Workspace/components/pressHeld";
import { createWorkspaceDocument } from "../../ui/features/Workspace/document";
import { PARTS, partsHere, type PageGround, type PagePart, type PageParts, type PageUse } from "../../ui/features/Workspace/pageParts";
import { pagesSeenThrough, STILL_KEPT } from "../../ui/features/Workspace/utils/pageRenderer";
import { askSave, hearOpenKey, keysOf as pageKeysOf } from "../../ui/features/Workspace/saveKey";
import { drawnFileText, drawnOf, exportedDrawn } from "../../ui/features/Workspace/fileActions";
import { connectStoreToDocument, storeOf } from "../../ui/features/Workspace/store";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { anySelected } from "../../ui/features/Workspace/store/slices/selectionSlice";
import { extentIn } from "../../ui/features/Workspace/style3dOf";
import { processFileContent } from "../../ui/features/Workspace/utils/io";
import { openSaved, openStructure } from "../../ui/features/Workspace/utils/readEach";
import Workspace from "../../ui/features/Workspace/Workspace";
import { exportPxPerWorld } from "../../ui/features/Workspace/flatLayout";
import { panelOpen } from "../../ui/features/Workspace/usePanelEscape";
import { PAGE_ITSELF, pageHasKeys } from "../../ui/features/Workspace/utils/spaceTwice";
import { turnedByItself } from "../../ui/features/Workspace/utils/turnedByItself";
import { laidOver, liesAt, partPictured, seeFrom, seenAsIn, seenFrom, type OnScreen, type SeenFrom } from "../../ui/features/Workspace/utils/seenFrom";
import { COLORS } from "../../ui/theme/colors";
import { DURATION, EASE } from "../../ui/theme/motion";
import { forgetFiles, giveFiles } from "../../ui/views/files";
import { arrivedAt } from "../../ui/views/onItsWay";
import { openable, workspaceIn } from "../../ui/views/openFile";
import { pictureOf } from "./picture";

/** What copies one only looked at, of this part's own modules: nothing is fetched again for it once this is there. */
export { copied } from "./copying";

/** What an element's page begins with: a drawing its picture was made from, a file read as the app reads one, or nothing. */
export type Given = { drawn: Drawn } | { file: GivenFile } | null;
/** A file given: its text and, where it was fetched, its bytes. */
export type GivenFile = { text: string; name?: string; bytes?: Uint8Array };

/** What a page may hold that no picture of the drawing shows. */
const MORE = ["molecules3d", "pictures", "texts", "pdfs", "slides", "sets", "steps", "conversations"] as const;

const said = new Set<string>();

/** The parts an author names in `written`, words apart by spaces or commas; nothing, or "all", is every one there is. What is named and is not here is said to the console, once. */
export function partsNamed(written: string | null): PageParts {
  const names = written?.split(/[\s,]+/).filter(Boolean) ?? [];
  if (!names.length || names.includes("all")) return "all";
  const known = names.filter((name): name is PagePart => name in PARTS);
  const here = partsHere(known);
  for (const name of names) {
    if (here.has(name as PagePart) || said.has(name)) continue;
    said.add(name);
    const why = !(name in PARTS) ? `There are: ${Object.keys(PARTS).join(", ")}; or "picture" alone.` : "It needs a program of the computer's, which a page in a browser has none of.";
    console.warn(`meno-workspace: the part "${name}" is not here. ${why}`);
  }
  return known;
}

/** Of PDFs on a page where none can be read: said to the console, once. Each keeps its place there, a blank sheet with its name. */
function sayPdfs(held: readonly unknown[] = []): void {
  if (!held.length || said.has("a PDF") || partsHere("all").has("pdfs")) return;
  said.add("a PDF");
  console.warn("meno-workspace: a PDF is not shown here, as a page in a browser cannot read one yet. Its place on the page is kept.");
}

/** A drawing on its page: what it holds now, what the element's methods do to it, and its page shown or put by. */
export type Editor = {
  /** What is to be said of the file given: what of it could not be read, if anything. */
  said: string | null;
  text(kind: DrawnTextKind): string;
  /** Whether nothing is on it. */
  empty(): boolean;
  /** Whether it holds what no picture of the drawing shows: molecules in 3D, say. */
  more(): boolean;
  /** Whether it was last shown to be looked at: what it was given is held as it is. */
  kept(): boolean;
  picture(zoom: number): ReturnType<typeof pictureOf> | null;
  /** What the page and the pictures given lie on from now: the white eased in, or off. */
  ground(to: PageGround): void;
  /** One step back (-1) or forward (1). */
  step(n: 1 | -1): void;
  clear(): void;
  cleanUp(): Promise<void>;
  /** What the Copy key copies there - of one looked at with nothing selected, the whole: whether the browser's clipboard has it. */
  copy(): Promise<boolean>;
  /** Files put on it as the app opens them: a workspace in place of all there is, anything else beside it; each a step to undo. Whether any was. */
  open(files: readonly File[]): Promise<boolean>;
  /** What the open and the save key do: whether it was done. Asked for a file where it has no part for one, it says so. */
  choose(): Promise<boolean>;
  save(): Promise<boolean>;
  /** Its page brought in front, put to `use`: as it was left, where it is still seen so; else every atom where `picture`, the picture in `frame` it takes the place of, has it (none: at `zoom`): settled once a whole frame of it is drawn, its letters too, or it is put by before that. */
  show(use: PageUse, frame: HTMLElement, picture: Element | null, zoom: number): Promise<void>;
  /** Its page put at rest, its document, undo and selection kept: still seen as it was - for as long as it is not in front, where `stays` -, or till the picture given, null where there is nothing on it, is laid over it. */
  rest(zoom: number, stays: boolean): { picture: ReturnType<typeof pictureOf> | null; over(picture: Element | null): void };
  /** The element is out of the site's page, or its page's canvas has stopped: what draws it is let go, and nothing outside the element knows of it. What it holds stays, its undo and where it is seen from too, for the next `show`. */
  away(): void;
  gone(): void;
};

/** What is said where a page cannot be drawn: of one to be edited, of what no picture shows, and where its canvas fails later on. */
const NO_CANVAS = "Editing needs WebGL, which this browser does not give here. The structure can still be looked at and copied.";
const NOT_SHOWN = "What is given here is drawn with WebGL, which this browser does not give here, so it is not shown.";
const STOPPED = "The canvas stopped working. What is on it is kept.";

/** (one for every element's root: Meno's look, and its pointers) */
let sheets: CSSStyleSheet[] | null = null;
let begun: Promise<unknown> | null = null;
/** The element whose page is in front: a talk is given there, in its own full screen. */
let inFront: Element | null = null;
/**
 * What Meno's page is in the app, on a page of its own, it is in an element: nothing a site writes on what is round it - its colour, its letters'
 * size and spacing, the way they run - comes down to it. And the fingers on it are the site's, to scroll by, until it has the keys.
 */
const OWN = ".page { all: initial; direction: ltr; font: 400 16px/1.5 var(--font-sans); } .page:not(:focus-within) * { touch-action: auto !important; }";
/** An element full screen, for a talk: the talk goes to the screen's edges, whatever edge and corners its author gives it. */
const FULL = ":host(:fullscreen) { border: 0 !important; border-radius: 0 !important; outline: 0 !important; } :host(:fullscreen) .page > * { border-radius: 0 !important; }";
/** How many pages there have been: each known by a name of its own, as the app's tabs are. */
let pages = 0;

/** The browser's clipboard, one for all of them. */
const clip = clipboard();

/** How long a paste's key waits, in ms, for the browser to say what is pasted: one that tells nothing of it is asked. */
const PASTE_TOLD_WITHIN = 300;

/** What all the elements' pages share, made ready once. Nothing is kept in the browser's storage. */
function ready(): Promise<unknown> {
  if (!begun) {
    pagesSeenThrough();
    setPlatform({ ...browserPage(), clipboard: clip, storage: null, window: talkWindow(() => inFront) });
    for (const [style, file] of [
      ["normal", new URL("../../assets/fonts/IBMPlexSans-Medium.woff2", import.meta.url)],
      ["italic", new URL("../../assets/fonts/IBMPlexSans-MediumItalic.woff2", import.meta.url)],
    ] as const)
      document.fonts.add(new FontFace("IBM Plex Sans", `url("${file.href}")`, { display: "block", weight: "500", style }));
    begun = loadAppSettings();
  }
  return begun;
}

function looks(): CSSStyleSheet[] {
  if (!sheets) {
    const pointers = new CSSStyleSheet();
    pointers.replaceSync(cursorCss() + OWN + FULL);
    sheets = [sheetInRoot(css), pointers];
  }
  return sheets;
}

/** How many of the screen's pixels one of `el`'s own is, where the site shows what is round it larger or smaller (a transform, `zoom`); 1 where that cannot be told. `el` has no edge of its own. */
function scaleOf(el: HTMLElement): number {
  const scale = el.getBoundingClientRect().width / parseFloat(getComputedStyle(el).width);
  // (a layout's widths are whole 64ths of a pixel)
  return scale > 0 && scale < Infinity && Math.abs(scale - 1) > 0.002 ? scale : 1;
}

/** The browser's next two frames, begun: the first lays out what was changed and tells what has another size. */
const laidOut = () => new Promise<void>((go) => requestAnimationFrame(() => requestAnimationFrame(() => go())));

/** `inner`, all that the page draws, kept within the corners its author gives `el`: as round as they are inside its edge, `scale` pixels of the page's to one of its own. What stands out of the page - a menu, a tip - lies in the layer beside it, and is not cut off. */
function keepWithin(el: HTMLElement, inner: HTMLElement, scale: number): void {
  const css = getComputedStyle(el);
  const side = (name: "Top" | "Right" | "Bottom" | "Left") => css[`border${name}Width`];
  const corner = (y: "Top" | "Bottom", x: "Left" | "Right") => {
    const [across, down = across] = css[`border${y}${x}Radius`].split(" ");
    return [`calc(${across} - ${side(x)})`, `calc(${down} - ${side(y)})`];
  };
  const all = [corner("Top", "Left"), corner("Top", "Right"), corner("Bottom", "Right"), corner("Bottom", "Left")];
  inner.style.borderRadius = [0, 1].map((way) => all.map((of) => of[way]).join(" ")).join(" / ").replace(/([\d.]+)px/g, (_, px: string) => `${Number(px) * scale}px`);
}

/** `frame`, the picture's room in `el`, kept as large as it is where nothing but the picture gives `el` its size: a site's page does not move because a structure was changed. */
function keepSize(el: HTMLElement, frame: HTMLElement, scale: number): void {
  const { width, height } = el.getBoundingClientRect();
  frame.style.display = "none";
  const bare = el.getBoundingClientRect();
  frame.style.display = "";
  if (bare.width < width) frame.style.width = `${width / scale}px`;
  if (bare.height < height) frame.style.height = `${height / scale}px`;
}

/**
 * The keys and the fingers of the page in `place`, an element in a root of its own: the page's from a press or a tap on it, the site's again
 * from Escape with nothing under way - the focus then on the root's own element, Tab going on from there - or once the focus is elsewhere.
 * What the app has on its window for these is put on the element here. What it gives takes all of it away.
 */
function keysOf(place: HTMLElement, host: Host, store: ReturnType<typeof storeOf>, step: (e: KeyboardEvent) => void, copyWhole: () => boolean): () => void {
  const root = place.getRootNode() as ShadowRoot;
  const off: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(at: HTMLElement | ShadowRoot, type: K, heard: (e: HTMLElementEventMap[K]) => void, capture = false) => {
    at.addEventListener(type, heard as EventListener, capture);
    off.push(() => at.removeEventListener(type, heard as EventListener, capture));
  };
  place.setAttribute(PAGE_ITSELF, "");
  // (first of all on it: whose a touch is)
  // (and before it has the keys all of it is the site's, the column too: a finger's, and the wheel's)
  off.push(ownTouches(host.fingers as Window, document, (target) => beganOnPage(target) || !host.hears(), { hears: host.hears, lost: window }));
  on(place, "wheel", (e) => void (host.hears() || e.stopImmediatePropagation()), true);
  const take = () => void (host.hears() || place.focus({ preventScroll: true }));
  on(place, "pointerdown", (e) => void (e.pointerType === "touch" || take()), true);
  // (a finger's: once it is a tap, no scroll of the site's)
  on(place, "click", take, true);
  on(place, "contextmenu", keepSystemMenuShut, true);
  off.push(noPageZoom(host));
  host.addEventListener("keydown", step, true);
  off.push(() => host.removeEventListener("keydown", step, true));

  // (what had the focus taken away under it - a menu shut, words done with: the page has it, as the app's window would)
  let had: Element | null = null;
  on(place, "focusin", (e) => void (had = e.target as Element));
  const kept = new MutationObserver(() => {
    if (!had || had.isConnected) return;
    had = null;
    if (!root.activeElement && document.activeElement === document.body) place.focus({ preventScroll: true });
  });
  kept.observe(place, { childList: true, subtree: true });
  off.push(() => kept.disconnect());

  // A paste's key goes on to the page with what the browser's own paste brings, which needs no leave to be read
  let pasting: { key: KeyboardEvent; waits: ReturnType<typeof setTimeout> } | null = null;
  const pasted = () => {
    if (!pasting) return;
    clearTimeout(pasting.waits);
    const { key } = pasting;
    pasting = null;
    host.dispatchEvent(key);
  };
  on(root, "keydown", (e) => {
    if (!e.isTrusted || !host.hears() || clipboardIntent(e) !== "paste") return;
    e.stopImmediatePropagation();
    if (pasting) clearTimeout(pasting.waits);
    const { key, code, ctrlKey, metaKey, repeat } = e;
    pasting = { key: new KeyboardEvent("keydown", { key, code, ctrlKey, metaKey, repeat, bubbles: true, cancelable: true }), waits: setTimeout(pasted, PASTE_TOLD_WITHIN) };
  }, true);
  on(root, "paste", (e) => {
    if (!pasting || isTextTarget(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.clipboardData) clip.given(e.clipboardData);
    pasted();
  });
  off.push(() => pasting && clearTimeout(pasting.waits));

  on(root, "keydown", (e) => {
    if (!e.isTrusted || !host.hears() || clipboardIntent(e) !== "copy" || isTextTarget(e.target) || !copyWhole()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // An Escape's way out: asked as it is pressed, and once all of the page has heard it
  let left: (() => boolean) | null = null;
  on(root, "keydown", (e) => void (left = host.hears() && !panelOpen(store) ? onceEscapeHeard(e, store) : null), true);
  on(root, "keydown", (e) => {
    if (!place.contains(e.target as Node)) return;
    keepPageUnselected(e);
    keepClipboard(e, window.getSelection());
    // (it would scroll the site)
    if (e.key === " " && pageHasKeys(e.target)) e.preventDefault();
    if (left?.()) {
      e.preventDefault();
      // (its own focus would bring the page the keys again)
      HTMLElement.prototype.focus.call(root.host, { preventScroll: true });
    }
    // (what the page did something with, and what is typed on it, is no key of the site's as well)
    if (e.defaultPrevented || (e.key.length === 1 && !e.ctrlKey && !e.metaKey)) e.stopPropagation();
  });
  return () => off.forEach((done) => done());
}

/** `given` opened in `place`, an element in a root of its own, in the style named, with the parts `written` by its author; `changed` is told of each step made, taken back or done again, with how many structures there are, and `stopped`, with what is to be said, of its canvas failing. */
export async function editorIn(place: HTMLElement, given: Given, preset: string, written: string | null, ground: PageGround, changed: (structures: number) => void, stopped: (said: string) => void): Promise<Editor> {
  await ready();
  const parts = partsNamed(written);
  const tabId = `structure-${++pages}`;
  const root = place.getRootNode() as ShadowRoot;
  root.adoptedStyleSheets = [...new Set([...looks(), ...root.adoptedStyleSheets])];
  const style = { preset, changes: {} };
  const doc = createWorkspaceDocument(undefined, style, DEFAULT_WORKSPACE_3D, extentIn);
  const store = storeOf(doc);
  // (put down as a paste is, and that is where its history begins)
  const unconnect = connectStoreToDocument(store, doc);
  if (given && "drawn" in given) store.getState().pasteModel(given.drawn, "add structure");
  store.getState().clearSel();
  // (there whole from its first frame, as the picture is: it does not come into view)
  store.setState({ appeared: {} });
  doc.reset(doc.getState());

  const inner = place.appendChild(document.createElement("div"));
  inner.style.cssText = `position:absolute;inset:0;overflow:hidden;transition:background-color ${DURATION.move}s cubic-bezier(${EASE.join()})`;
  // (what the page is laid on once it has no paper of its own; one that had none keeps none, on white as on nothing)
  const lies = (on: PageGround) => (inner.style.backgroundColor = on === "white" ? COLORS.background : "transparent");
  lies(ground);
  let paper = ground === "white";
  const layer = place.appendChild(layerIn(root));
  const page = new Page(layer);
  const host = elementHost(place, inner);
  giveHost(store, host);
  let said: string | null = null;
  try {
    // (a file: opened as a tab is with one, seen whole)
    if (given && "file" in given) {
      const { text, name = "", bytes } = given.file;
      const saved = workspaceIn(name, bytes ?? new TextEncoder().encode(text));
      if (saved) said = await openSaved(store, saved, true);
      else openStructure(store.getState(), await processFileContent(name, text, undefined, undefined, store));
      // (Save suggests its name)
      if (name) store.getState().markOpenedOver(name);
      store.getState().requestFit();
    }
    // (shown once all of what it was given can be: nothing of it comes later)
    await allThere(doc.getState(), partsHere(parts));
  } catch (e) {
    for (const own of [inner, layer]) own.remove();
    throw e;
  } finally {
    unconnect();
  }
  sayPdfs(doc.getState().pdfs);
  const open = async (files: readonly File[]) => {
    const given = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    const before = doc.getState();
    giveFiles(tabId, given);
    await arrivedAt(tabId);
    sayPdfs(doc.getState().pdfs);
    return doc.getState() !== before;
  };
  const choose = async () => {
    if (!takesFiles) throw new Error('This element has not the part "files", which opens and saves them.');
    const files = platform().files!;
    const picked = await files.askOpen({ title: "Open", many: true, kinds: [{ name: "Files Meno opens", extensions: openable().map((ending) => ending.slice(1)) }] });
    return !!picked && open(await Promise.all(picked.map(async ({ target, name }) => new File([(await files.read(target)) as BlobPart], name))));
  };
  const takesFiles = partsHere(parts).has("files");
  /** The open key, heard while the page is edited. */
  let openKeyOff = () => {};
  let use: PageUse = "edited";
  const kept = () => use === "looked at";
  /** The Copy key told the page; whether the browser's clipboard has what was copied. */
  const copy = async () => {
    const before = lastCopy();
    const whole = kept() && !anySelected(store.getState());
    if (whole) store.getState().selectAll();
    host.dispatchEvent(new KeyboardEvent("keydown", { ...COPY_KEY, cancelable: true }));
    if (whole) store.getState().clearSel();
    const made = lastCopy();
    return made !== before && (await made) === true && clip.outside();
  };
  const copyWhole = () => {
    if (!kept() || anySelected(store.getState())) return false;
    void copy();
    return true;
  };

  // (a talk in the element's own box, which no full screen was given: over with the keys gone from it to elsewhere on the site's page)
  const keysGone = () => {
    if (document.hasFocus() && !root.host.matches(":fullscreen")) store.getState().endPresenting();
  };

  const now = () => drawnOf(store.getState());
  const more = () => MORE.some((kind) => !!doc.getState()[kind]?.length);
  const text = (kind: DrawnTextKind) => {
    const state = store.getState();
    if (!state.molecules3d.length) return drawnText(now(), kind);
    if (kind !== "sdf" && !structureCount(now())) throw new Error("A molecule in 3D is given as an SD file here, and as nothing else.");
    // (as Export writes it: each molecule a record)
    return kind === "sdf" ? drawnFileText(exportedDrawn(state), ".sdf") : drawnText(now(), kind);
  };
  // (told once a gesture under way is over: it is one step)
  let last = doc.getState();
  let waiting = false;
  const settle = () => {
    waiting = false;
    if (doc.getState() === last) return;
    if (pressHeld()) return later();
    last = doc.getState();
    if (!kept()) changed(structureCount(now()));
  };
  const later = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(settle);
  };
  const unheard = doc.subscribe(later);

  const style2d = () => styleOf(doc.getState().style);
  const picture = (zoom: number) => {
    const made = pictureOf(now(), style2d(), zoom, ground);
    return partPictured(made.svg) && made;
  };
  /** What draws the page, and what it hears: there from when it is shown till the element is out of the site's page. */
  let there: { react: Root; turned: ReturnType<typeof turnedByItself>; off(): void } | null = null;
  const touch = { touched: false };
  /** Where it was seen from as what draws it was let go. */
  let left: SeenFrom | null = null;
  /** How many of the screen's pixels one of the element's own is, as the page was last laid out (`fit`); and where the page goes to be seen from as that has changed. */
  let scale = 1;
  let goes: SeenFrom | null = null;
  /** The layer of menus from the window's own corner, where they are placed from: what a site moves, scales or blurs has a corner of its own for all that is fixed in it. */
  let corner = { x: 0, y: 0 };
  const overWindow = () => {
    const { left: x, top: y } = layer.getBoundingClientRect();
    if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) return;
    corner = { x: corner.x - x, y: corner.y - y };
    layer.style.transform = `translate(${corner.x}px, ${corner.y}px)`;
  };
  /**
   * The page laid out in the screen's own pixels, whatever the site scales what is round the element by: as large as it is seen, and scaled
   * back to the element's box. So all the app reads of the screen - where the pointer is, how large a canvas is, where a menu goes - is in
   * the page's own pixels, as in a window of the app's, and a menu's words are as large as anywhere. What is seen of it stays.
   */
  const fit = async (): Promise<void> => {
    const now = scaleOf(place.parentElement!);
    const by = now / scale;
    if (by === 1) return overWindow();
    scale = now;
    const size = now === 1 ? "" : `${100 * now}%`;
    Object.assign(place.style, { inset: size && "0 auto auto 0", width: size, height: size, transform: size && `scale(${1 / now})`, transformOrigin: size && "0 0" });
    keepWithin(root.host as HTMLElement, inner, now);
    overWindow();
    if (left) left = { ...left, zoom: left.zoom * by };
    const from = goes ?? (there && seenFrom(store));
    if (!from) return;
    const mine = (goes = { ...from, zoom: from.zoom * by });
    // (once the canvas has its new size: the view follows that, as if a panel beside it had moved)
    await laidOut();
    if (goes !== mine) return;
    goes = null;
    seeFrom(store, mine);
  };
  const mounted = () => {
    if (there) return there;
    const unkeyed = keysOf(place, host, store, (e) => stepByKey(e, doc), copyWhole);
    host.addEventListener("blur", keysGone);
    const fits = () => void fit();
    // (a site scales its page to the window's size once it has heard of it)
    const later = () => requestAnimationFrame(fits);
    const heard = ["pointermove", "pointerdown"] as const;
    for (const type of heard) place.addEventListener(type, fits, true);
    window.addEventListener("resize", later);
    const turned = turnedByItself(root.host as HTMLElement, "turning", store, touch);
    const react = createRoot(inner);
    return (there = {
      react,
      turned,
      off() {
        turned.gone();
        openKeyOff();
        for (const type of heard) place.removeEventListener(type, fits, true);
        window.removeEventListener("resize", later);
        host.removeEventListener("blur", keysGone);
        unkeyed();
        react.unmount();
      },
    });
  };
  const away = () => {
    if (inFront === root.host) inFront = null;
    if (!there) return;
    left = goes ?? seenFrom(store) ?? left;
    goes = drawnNow = null;
    waited();
    const { off } = there;
    there = null;
    off();
  };
  /** (told as React is drawing) */
  const canvasStopped = (error: unknown) => {
    const none = /webgl/i.test(String(error));
    setTimeout(() => there && stopped(!none ? STOPPED : more() ? NOT_SHOWN : NO_CANVAS));
  };
  let whole = () => {};
  /** One waiting for its page to be whole, told: it is, or is put by before it came. */
  let waited = () => {};
  /** How often it was shown or put by. */
  let turns = 0;
  const wholeDrawn = () => whole();
  let drawnNow: [on: boolean, seenBeside: boolean] | null = null;
  const draw = (on: boolean, seenBeside = false) => {
    drawnNow = [on, seenBeside];
    there?.react.render(
      <PageContext.Provider value={page}>
        <HostGiven value={host}>
          <Workspace tabId={tabId} document={doc} active={on} parts={parts} use={use} wholeDrawn={wholeDrawn} canvasStopped={canvasStopped} seenBeside={seenBeside} ground={paper ? "white" : "transparent"} inPlace />
        </HostGiven>
      </PageContext.Provider>,
    );
  };
  return {
    said,
    text,
    more,
    empty: () => structureCount(now()) === 0 && !more(),
    kept,
    picture,
    ground(to) {
      ground = to;
      if (paper && to === "transparent") {
        paper = false;
        if (drawnNow) draw(...drawnNow);
      }
      lies(to);
    },
    step: (n) => void takeSteps(doc, n),
    clear() {
      if (kept()) return;
      const page = store.getState();
      page.selectAll();
      // (all it holds, what is not drawn here with it: the site asked, who sees none of it)
      page.selectConversations(page.conversations.map((c) => c.id), true);
      page.deleteSelection();
    },
    cleanUp: async () => void (kept() || (await cleanUp(store))),
    copy,
    open,
    choose,
    save: async () => {
      const save = saverOf(tabId);
      return !!save && askSave(pageKeysOf(host), { save, saveAs: save }, "save");
    },
    async show(to, frame, shown, zoom) {
      const turn = ++turns;
      use = to;
      inFront = root.host;
      openKeyOff();
      if (takesFiles && to === "edited") openKeyOff = hearOpenKey(pageKeysOf(host), () => void choose());
      const { turned } = mounted();
      const before = scale;
      const fitted = fit();
      keepSize(root.host as HTMLElement, frame, scale);
      keepWithin(root.host as HTMLElement, inner, scale);
      if (scale !== before) await fitted;
      // (put by meanwhile)
      if (turn !== turns) return;
      const made = picture(1);
      const part = made && partPictured(made.svg);
      // (as it was left, where it is still seen so; what came as a file is seen whole)
      if (!place.hasAttribute(STILL_KEPT) && !more())
        seeFrom(store, part && shown ? seenAsIn(part, shown.getBoundingClientRect(), place.getBoundingClientRect()) : { x: 0, y: 0, zoom: exportPxPerWorld(style2d()) * zoom * scale });
      else if (left) seeFrom(store, left);
      left = null;
      return new Promise((go) => {
        waited = go;
        whole = () => {
          turned.drawn(true);
          go();
        };
        draw(true);
      });
    },
    rest(zoom, stays) {
      turns++;
      whole = () => {};
      waited();
      store.getState().endPresenting();
      there?.turned.drawn(stays);
      place.toggleAttribute(STILL_KEPT, stays);
      const made = picture(zoom);
      const from = seenFrom(store);
      draw(false, stays);
      return {
        picture: made,
        over(shown) {
          const part = made && partPictured(made.svg);
          if (!shown || !part || !from) return;
          // (in the element's own pixels, which its picture is moved by)
          const own = ({ left, top, width, height }: OnScreen): OnScreen => ({ left: left / scale, top: top / scale, width: width / scale, height: height / scale });
          const box = shown.getBoundingClientRect();
          const way = laidOver(part, own(box), own(liesAt(part, from, place.getBoundingClientRect())));
          if (!way || !box.width) return;
          // (over the page till that has faded, then to its own place)
          const there = { transform: way, transformOrigin: "0 0", easing: `cubic-bezier(${EASE.join()})` };
          shown.animate([there, { ...there, offset: 0.5 }, { transform: "none", transformOrigin: "0 0" }], 2 * DURATION.move * 1000);
        },
      };
    },
    away,
    gone() {
      away();
      unheard();
      forgetFiles(tabId);
      for (const own of [inner, layer]) own.remove();
    },
  };
}
