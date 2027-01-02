import { AnimatePresence, motion } from "motion/react";
import { RISE } from "./ui/theme/motion";
import "./App.css";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import TopBar, { type TabsController } from "./ui/layouts/TopBar";
import { usePresentingWindow } from "./ui/presenting";
import {
  reducer,
  createInitialState,
  canOpenKind,
  TOO_MANY_CANVASES,
  TabKind,
} from "./lib/core";
import { Deck, viewRegistry, type ViewEntry } from "./ui/views";
import DocumentBridge from "./ui/views/DocumentBridge";
import { openable, openedAs, openedTexts, sayNoneTold, stylesOfFile, textsOf, unreadWorkspaceSaid, workspaceOfFile, type Opened, type OpenedStyles } from "./ui/views/openFile";
import { keptOnline } from "./lib/plugins/online";
import StyleFileAsk from "./ui/features/StyleEditor/StyleFileAsk";
import QuestionLayer from "./ui/layouts/QuestionLayer";
import { afterAnswer, withAsked } from "./ui/features/StyleEditor/styleAsks";
import { ownChoice, withOwnStyle2d } from "./lib/chem/styleFields";
import { withOwn3d, withRole } from "./lib/chem/style3d";
import { forgetFiles, giveFiles, type OpenedFile } from "./ui/views/files";
import { openedPdfs, pdfTakerOf, type OpenedPdf } from "./ui/views/pdfs";
import { documentsDestination, openedDocuments, pdfsAmong, textsAmong, type DocumentsHeld, type OpenedDocument } from "./ui/views/documents";
import { arrivingName } from "./ui/views/arriving";
import { pictureTakerOf } from "./ui/views/pictures";
import { holdPdfPath } from "./lib/pdf/reader";
import { isPictureName } from "./lib/picture/image";
import { pictureToAdd } from "./ui/features/Workspace/utils/pictures";
import type { PictureToAdd } from "./ui/features/Workspace/store/types";
import { textTakerOf, type OpenedText } from "./ui/views/texts";
import type { Action, State, TabInstance } from "./lib/core";
import type { DocumentStore } from "./lib/doc";
import { closedByKey, isCloseTabKey } from "./lib/doc/closeTab";
import { IS_MAC, keepClipboard, keepPageUnselected, keepSystemMenuShut } from "./lib/doc/shortcuts";
import { stepByKey } from "./lib/doc/undoKey";
import { anyUnsavedTab, tellUnsavedWork } from "./lib/doc/unsavedWork";
import { useNamesBeingWritten } from "./lib/doc/beingWritten";
import { editFromMenu, editMenuState, fieldStep, tellCloseMenu, tellEditMenu, watchCloseMenu, watchEditMenu, watchFocus } from "./lib/doc/editMenu";
import { chosenFromMenu } from "./ui/features/Workspace/components/pressHeld";
import { openEachOnce, saverAsOf, saverOf, setTabsListed, slidesPdfOf } from "./lib/doc/savers";
import { useFilesAsked } from "./ui/layouts/commands";
import { isBlankDocument, type WorkspaceDocument } from "./ui/features/Workspace/document";
import { workspaceProblem } from "./ui/features/Workspace/utils/workspace";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";
import { MENO_KINDS } from "./lib/io/kinds";
import { textOf } from "./lib/io/text";
import { kindOfFile } from "./lib/calc/probe";
import { addedReaders } from "./lib/calc/workers";
import { ALL_PLUGINS, READERS } from "./lib/calc/catalog";
import { computerResources, fileNow, limitsOf, writeJobLimits } from "./lib/jobs";
import { madeStoreOf } from "./ui/features/Workspace/store";
import { stopRenders } from "./ui/features/Workspace/render/renders";
import { workspaceOpened, workspaceShut } from "./ui/features/Workspace/utils/pdfsOpen";
import { hearOpenKey } from "./ui/features/Workspace/saveKey";
import ConfirmDiscard from "./ui/layouts/ConfirmDiscard";
import { ErrorBoundary, StoppedCard } from "./ui/layouts/ErrorBoundary";
import { loadAppSettings, useAppSettings } from "./lib/settings/appSettings";
import { firstActionDone, watchFirstEdit } from "./lib/firstAction";
import {
  applyNetworkSettings,
  startNetwork,
  useNetwork,
} from "./lib/net/network";
import { sayKeptApart } from "./ui/keptApart";
import { sayFailedSetUps, sayUsedBefore } from "./ui/setUpSaid";
import { getUsedBefore } from "./lib/plugins/usedBefore";
import { DEPS as FIRST_SET_UP, offerFirstSetUp } from "./lib/plugins/firstSetUp";
import ConsentDialog from "./ui/network/ConsentDialog";
import FirstSetUpCard from "./ui/network/FirstSetUpCard";
import NetworkToasts from "./ui/network/NetworkToasts";
import AnalysisPills from "./ui/AnalysisPills";
import { useNotices } from "./ui/notices";
import UpdateNotice from "./ui/network/UpdateNotice";
import TextMenuHost from "./ui/features/TextEditor/TextMenuHost";
import { startUpdates } from "./lib/update";
import { showSettingsSection, useSettingsAsked } from "./ui/features/SettingsPanel/section";
import { letOfficeGo, officeInUse, startedForOffice, takeOfficeStructures, watchOffice } from "./lib/ole";
import { watchOpenedFiles } from "./lib/openedFiles";
import { openUnlessHeld, sayCameBack, tellOpenFiles } from "./lib/pageBack";
import { onItsWay } from "./ui/views/onItsWay";
import { useAnyUnsent } from "./ui/features/Workspace/conversation/unsent";
import { leavingOf, officeIdOf, questionKey, type Leave, type LeavingShell } from "./ui/views/leaving";

/** Meno started by the system: every page waits, not empty, until it is known whether a file was opened with it (ui/views/onItsWay). */
const startKnown = isTauri() ? onItsWay(null) : () => {};

/** How long a Meno started for Office waits for Office to ask it for something. */
const OFFICE_GRACE_MS = 1500;

/** `opened`: the files Meno was started with, where that is known before the first draw (startUp): the first tab is theirs. */
export default function App({ opened = [] }: { opened?: readonly string[] }) {
  const [state, dispatch] = useReducer(reducer, opened, (paths) => createInitialState(arrivingName(paths)));
  // The tabs as they are, for what is registered once and called later - and
  // brought up to date at once by `act`, for what acts twice in a row.
  const stateRef = useRef<State>(state);
  stateRef.current = state;
  const act = (action: Action) => {
    stateRef.current = reducer(stateRef.current, action);
    dispatch(action);
  };
  // Shown when an action is refused, e.g. the WebGL canvas budget is full.
  const [notice, setNotice] = useState<string | null>(null);
  // What came of the work, where this page is the one started again after the page stopped under Meno, and each
  // file given to it from outside that could not be read: kept above any notice said after it, till dismissed
  // (lib/pageBack).
  const [backSaid, setBackSaid] = useState<string[]>([]);
  // (a talk given in the window: the title bar makes way for it)
  const presenting = usePresentingWindow((s) => s.on);
  // Something with unsaved changes, waiting on a yes or a no.
  // (`wait`: the window asked to close, a file still being written - ui/views/leaving)
  const [pendingClose, setPendingClose] = useState<Leave | null>(null);
  const writing = useNamesBeingWritten();
  // (what is said of them stays as it was while that goes, the last of them written)
  const writingShown = useRef(writing);
  if (writing.length) writingShown.current = writing;
  // The style files opened, each asking in turn whether its styles are to be added (docs/FILE-IO.md, *What a .meno holds*).
  const [stylesAsked, setStylesAsked] = useState<OpenedStyles[]>([]);
  const askStyles = (styles: OpenedStyles) => setStylesAsked((was) => withAsked(was, styles));
  const nextStyles = () => setStylesAsked(afterAnswer);

  // One document per tab, for the view kinds that declare `createDocument`.
  // Documents live outside React state: each is its own store and notifies
  // its subscribers, so the app shell only has to hand them out.
  const documentsRef = useRef(
    new Map<string, { kind: string; doc: DocumentStore<any> }>(),
  );
  const getDocument = useCallback((tab: TabInstance) => {
    const entry = viewRegistry[tab.content.kind];
    if (!entry?.createDocument) return undefined;
    const held = documentsRef.current.get(tab.meta.id);
    // A tab changes kind when a file is opened into it; start a fresh document.
    if (held && held.kind === tab.content.kind) return held.doc;
    const doc = entry.createDocument(tab.content.data);
    documentsRef.current.set(tab.meta.id, { kind: tab.content.kind, doc });
    // (the PDFs each workspace has are open while it is: ./ui/features/Workspace/utils/pdfsOpen)
    if (held?.kind === "workspace") workspaceShut(held.doc);
    if (tab.content.kind === "workspace") workspaceOpened(doc);
    // (a workspace's first edit - a structure put down, a paste - the user's first action, where nothing came before it: lib/firstAction)
    if (tab.content.kind === "workspace") watchFirstEdit(doc);
    return doc;
  }, []);

  // The plugins added on this computer, looked at once as Meno starts: the
  // kinds they bring registered (lib/io/kinds), for whatever is opened,
  // dropped or pasted, those they write offered by Export, and the kinds of
  // step they fill offered in Quick Add.
  useEffect(() => {
    if (isTauri()) void addedReaders([...READERS, ...ALL_PLUGINS.filter((p) => !READERS.some((r) => r.id === p.id))]).catch(() => {});
    // (and the plugins online, as the list kept from before has them - nothing fetched - their kinds of file told too)
    if (isTauri()) void keptOnline();
  }, []);

  // A plugin's set-up that ends without its being added, said wherever the chemist is, until dismissed (ui/setUpSaid).
  useEffect(() => sayFailedSetUps(), []);

  // A Meno started from inside another app, its settings and plugins kept in that app's folder by Windows: said as it starts (ui/keptApart).
  useEffect(() => void sayKeptApart(), []);

  // What this computer's jobs may use, as Settings says, told to its runner
  // as Meno starts and whenever Settings changes it: those waiting take it
  // up at once (lib/jobs `limitsOf`) - and whether it keeps the computer
  // awake while their programs run (src-tauri/src/awake.rs).
  useEffect(() => {
    if (!isTauri()) return;
    let computer: { cores: number; memory: number } | null = null;
    const tell = () => {
      const calculations = useAppSettings.getState().calculations;
      if (computer) void writeJobLimits({ ...limitsOf(calculations, computer), awake: !calculations.sleepWhileJobsRun }).catch(() => {});
    };
    computerResources().then((c) => {
      computer = c;
      tell();
    }, () => {});
    return useAppSettings.subscribe((s, was) => {
      if (s.calculations !== was.calculations) tell();
    });
  }, []);

  // The application's settings - the drawing style among them - read once
  // (main.tsx has done it before anything is drawn; here it is the same,
  // and not behind the network), and the network brought into line with
  // them: offline or not, and what has been allowed. From then on, a
  // change to either is saved.
  useEffect(() => {
    let stopUpdates: (() => void) | undefined;
    let gone = false;
    void (async () => {
      await loadAppSettings();
      await startNetwork();
      await applyNetworkSettings(useAppSettings.getState().network);
      // keeping Meno up to date, as the network now allows (lib/update)
      if (!gone) stopUpdates = startUpdates();
      // the plugins set up here before they came online, asked about once (lib/plugins/usedBefore)
      if (!gone && isTauri()) void getUsedBefore(sayUsedBefore);
      // chemistry set up from one card, where nothing here makes structures in 3D yet (lib/plugins/firstSetUp)
      if (!gone && isTauri()) void offerFirstSetUp(FIRST_SET_UP);
    })();
    const unwatch = useNetwork.subscribe((s, prev) => {
      if (!useAppSettings.getState().loaded) return;
      const sameGrants = s.granted.join("\n") === prev.granted.join("\n");
      if (s.offline === prev.offline && sameGrants) return;
      useAppSettings.getState().setNetwork({ offline: s.offline, granted: s.granted });
    });
    return () => {
      gone = true;
      stopUpdates?.();
      unwatch();
    };
  }, []);

  // The tabs, each with the path it was opened from and its label as the
  // tab bar shows it: a save sees whether another tab holds the file it is
  // to write (lib/doc/savers `heldElsewhere`).
  useEffect(
    () =>
      setTabsListed(() =>
        Object.values(stateRef.current.tabsById).map((t) => ({ id: t.meta.id, openedFrom: (t.content.data as { path?: string } | undefined)?.path, label: t.meta.label })),
      ),
    [],
  );
  // ...and the files they hold, told to the app as they change, to be opened
  // again should the page stop under Meno (lib/pageBack); and, where this
  // page is the one started again after that, what came of the work, said
  // once as Meno's notices are.
  useEffect(() => {
    if (isTauri()) tellOpenFiles();
  }, [state]);
  useEffect(() => {
    if (!isTauri()) return;
    return sayCameBack((words) => setBackSaid((was) => [...was, words]));
  }, []);

  // Undo/redo belong to the active tab, not to the app as a whole.
  const activeIdRef = useRef(state.activeId);
  useEffect(() => {
    activeIdRef.current = state.activeId;
  }, [state.activeId]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const id = activeIdRef.current;
      // (taken as every other way takes them - the page's hold first: lib/doc/takeSteps - and the key no one else's)
      stepByKey(e, id ? documentsRef.current.get(id)?.doc : undefined);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // The app menu's Edit > Undo and Redo (macOS) do what the keys do (lib/doc/editMenu), and are greyed where the active
  // tab has none to do - the focus in a field of the browser's own undo leaves both on.
  // (the document of a tab whose file has just come into it too: the tab is the same, and had none before)
  const frontKind = state.activeId ? state.tabsById[state.activeId]?.content.kind : undefined;
  useEffect(() => {
    if (!isTauri() || !IS_MAC) return;
    return watchEditMenu((command) => {
      const id = activeIdRef.current;
      const doc = id ? documentsRef.current.get(id)?.doc : undefined;
      // (chosen: something the chemist did, counted as a press or a key is - components/pressHeld)
      editFromMenu(command, { active: document.activeElement, doc, field: (c) => fieldStep(document.activeElement, c), chosen: chosenFromMenu });
    });
  }, []);
  useEffect(() => {
    if (!isTauri() || !IS_MAC) return;
    const doc = state.activeId ? documentsRef.current.get(state.activeId)?.doc : undefined;
    let told = "";
    const tell = () => {
      const now = editMenuState(doc ? doc.history() : null, document.activeElement);
      const key = JSON.stringify(now);
      if (key === told) return;
      told = key;
      tellEditMenu(now);
    };
    const stop = doc?.subscribe(tell);
    const unwatch = watchFocus(tell);
    return () => {
      stop?.();
      unwatch();
    };
  }, [state.activeId, frontKind]);

  // Ctrl/Cmd+A never selects the app's own words, and Ctrl/Cmd+C with
  // nothing to copy leaves the clipboard alone: see keepPageUnselected and
  // keepClipboard.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keepPageUnselected(e);
      keepClipboard(e, window.getSelection());
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // The system's own right-click menu, only where it edits words: anywhere
  // else it offers the webview's Reload (see keepSystemMenuShut). Heard
  // first, so that nothing that stops the right-click lets it through.
  useEffect(() => {
    window.addEventListener("contextmenu", keepSystemMenuShut, true);
    return () => window.removeEventListener("contextmenu", keepSystemMenuShut, true);
  }, []);

  // A tab's document let go of - its tab closed, or another put in its
  // place: a workspace's renders stopped with it, since what they make
  // would come to no page (render/renders), and its PDFs analyzed no
  // further where no other tab has them (utils/pdfsOpen). Resolved once the
  // renders are asked.
  const letGoOf = (id: string): Promise<void> => {
    const held = documentsRef.current.get(id);
    documentsRef.current.delete(id);
    forgetFiles(id);
    if (held?.kind === "workspace") workspaceShut(held.doc);
    const store = held?.kind === "workspace" ? madeStoreOf(held.doc as DocumentStore<WorkspaceDocument>) : undefined;
    store?.getState().leaveSteps();
    return store ? stopRenders(store) : Promise.resolve();
  };

  // A style file's styles added to the user's own - and, asked, used: the
  // drawing style in the workspace in front, eased in as an edit it can
  // undo; the 3D one as the primary.
  const addStyles = ({ styles }: OpenedStyles, use: boolean) => {
    const s = useAppSettings.getState();
    let own = s.ownDrawingStyles;
    const drawn: string[] = [];
    for (const d of styles.drawing) {
      const made = withOwnStyle2d(own, d.name, d.style);
      own = made.own;
      drawn.push(made.id);
    }
    if (drawn.length) s.setOwnDrawingStyles(own);
    let style3d = s.style3d;
    const looks: string[] = [];
    for (const d of styles.molecules3d) {
      const made = withOwn3d(style3d, d.name, d.look);
      style3d = made.choice;
      looks.push(made.id);
    }
    if (use && looks.length) style3d = withRole(style3d, "primary", looks[0]);
    if (looks.length) s.setStyle3d(style3d);
    const held = use && drawn.length && frontWorkspace ? documentsRef.current.get(frontWorkspace) : undefined;
    if (held?.kind === "workspace") madeStoreOf(held.doc as DocumentStore<WorkspaceDocument>)?.getState().easeDocumentStyle(ownChoice(own.find((o) => o.id === drawn[0])!));
  };

  // The last tab closed, Meno goes with it - once its renders are asked to
  // stop. (Destroyed, not closed: what was unsaved has been asked about
  // already.)
  const closeTab = (id: string) => {
    const stopped = letGoOf(id);
    const last = stateRef.current.tabOrder.every((x) => x === id);
    act({ type: "CLOSE_TAB", id });
    useNotices.getState().closed(id);
    // (asked within 2 s at most: a backend that does not answer keeps no window open)
    const asked = Promise.race([stopped.catch(() => {}), new Promise<void>((done) => setTimeout(done, 2000))]);
    if (last) void asked.then(() => getCurrentWindow().destroy()).catch(() => {});
  };

  // A canvas nothing is drawn on, nor opened into: what a file opened takes
  // the place of, and nothing to keep a Meno started for Office open.
  const isBlankTab = (t: TabInstance | undefined): t is TabInstance => {
    if (!t || t.content.kind !== "workspace" || officeIdOf(t) != null) return false;
    if ((t.content.data as { payload?: string } | undefined)?.payload) return false;
    const doc = documentsRef.current.get(t.meta.id)?.doc as DocumentStore<WorkspaceDocument> | undefined;
    return !doc || isBlankDocument(doc.getState());
  };

  // The tab of a file Meno was started with, still being read (ui/views/arriving): for the files Meno was started with alone, whatever
  // else is opened meanwhile (`openPaths`) - and what came, `tab`, in it: the same tab in the bar, now of that.
  const arrivingTab = () => Object.values(stateRef.current.tabsById).find((t) => t.content.kind === "arriving");
  const arrivedIn = (waiting: TabInstance, tab: TabInstance) =>
    act({ type: "REPLACE_TAB", id: waiting.meta.id, tab: { ...tab, meta: { ...tab.meta, id: waiting.meta.id } } });

  // ...or nothing did, the files not to be read, or gone elsewhere: an empty workspace, as Meno starts with none - or, where another is
  // there by now, the tab shut. What is in front stays there.
  const noneArrivedIn = (waiting: TabInstance) => {
    const { tabsById, activeId } = stateRef.current;
    if (Object.values(tabsById).some((t) => t.content.kind === "workspace" && officeIdOf(t) == null)) return act({ type: "CLOSE_TAB", id: waiting.meta.id });
    arrivedIn(waiting, viewRegistry.workspace.create("Workspace"));
    if (activeId) act({ type: "SELECT_TAB", id: activeId });
  };

  // Something opened - a file, a structure from a document - in a tab of its
  // own: in the one `waiting` for it, if there is one; else in place of
  // the tab in front, if that is a blank canvas. False when
  // there is no room for another canvas.
  const openTab = (opened: Opened, inPlace = true, waiting?: TabInstance): boolean => {
    const s = stateRef.current;
    const front = s.activeId ? s.tabsById[s.activeId] : undefined;
    const blank = !waiting && inPlace && isBlankTab(front) ? front.meta.id : undefined;
    if (!canOpenKind(s, opened.kind, blank)) {
      setNotice(TOO_MANY_CANVASES);
      return false;
    }
    const made = viewRegistry[opened.kind].create(opened.label);
    const tab = { ...made, content: { ...made.content, data: opened.data } } as TabInstance;
    if (waiting) arrivedIn(waiting, tab);
    else if (blank) {
      void letGoOf(blank);
      act({ type: "REPLACE_TAB", id: blank, tab });
    } else act({ type: "ADD_TAB", tab });
    return true;
  };

  // Texts opened - files, or a new one - held in the workspace `into`, the
  // tab that was in front as they were opened, and shown in its column; on
  // a canvas of their own where it takes none (ui/views/texts).
  const openTexts = (texts: OpenedText[], into: string | null): boolean => {
    const take = into ? textTakerOf(into) : undefined;
    if (!take) return openTab(openedTexts(texts));
    take(texts);
    return true;
  };
  // PDFs opened, likewise: on the page of the workspace in front, or on a canvas of their own (ui/views/pdfs)
  const openPdfs = (pdfs: OpenedPdf[], into: string | null): boolean => {
    const take = into ? pdfTakerOf(into) : undefined;
    if (!take) return openTab(openedPdfs(pdfs));
    take(pdfs);
    return true;
  };
  // PDFs and texts opened from outside Meno (a double-click, Open With) go by one rule (ui/views/documents): on a canvas of their own -
  // in place of a blank one in front - read in the column, which fills the workspace, the workspace kept behind it; one a tab holds
  // already brings that tab forward. What each tab holds of them:
  const documentsOfTabs = (): DocumentsHeld[] =>
    Object.values(stateRef.current.tabsById).map((t) => {
      const held = documentsRef.current.get(t.meta.id);
      const opened = t.content.data as { pdfs?: OpenedPdf[]; texts?: OpenedText[] } | undefined;
      const now = held?.kind === "workspace" ? (held.doc as DocumentStore<WorkspaceDocument>).getState() : opened;
      return { id: t.meta.id, pdfs: now?.pdfs, texts: now?.texts, opened: opened?.texts };
    });
  // and pictures (ui/views/pictures)
  const openPictures = (pictures: PictureToAdd[], into: string | null, waiting?: TabInstance): boolean => {
    const take = into ? pictureTakerOf(into) : undefined;
    if (!take) return openTab({ kind: "workspace", label: pictures[0].name, data: { pictures, filename: pictures[0].name } }, true, waiting);
    take(pictures);
    return true;
  };

  // The workspace tab last in front - a tab's own, not a document's: where
  // files opened go while something else is in front (Settings, say).
  const lastWorkspace = useRef<string | null>(null);
  const frontTab = state.activeId ? state.tabsById[state.activeId] : undefined;
  const frontWorkspace = frontTab?.content.kind === "workspace" && officeIdOf(frontTab) == null ? frontTab.meta.id : null;
  useEffect(() => {
    if (frontWorkspace) lastWorkspace.current = frontWorkspace;
  }, [frontWorkspace]);
  // Structures' files and calculations' outputs opened: added to the
  // workspace in front, as a drop on its canvas adds them - only a
  // workspace file opens a tab of its own (the maintainer, 2026-10-13).
  // With none in front, to the one last in front, brought forward; with
  // none at all, to a canvas opened for them (ui/views/files).
  const openStructureFiles = (files: OpenedFile[], into: string | null, waiting?: TabInstance) => {
    const s = stateRef.current;
    // (a workspace tab's own - not a document's - there still: it takes them as soon as it can, opened just now or not)
    const own = (tab: string | null): tab is string => {
      const t = tab ? s.tabsById[tab] : undefined;
      return t?.content.kind === "workspace" && officeIdOf(t) == null;
    };
    let id = own(into) ? into : null;
    const last = lastWorkspace.current;
    if (!id && own(last)) {
      act({ type: "SELECT_TAB", id: last });
      id = last;
    }
    if (!id) {
      if (!canOpenKind(s, "workspace")) {
        setNotice(TOO_MANY_CANVASES);
        return;
      }
      const tab = viewRegistry.workspace.create("Workspace");
      if (waiting) arrivedIn(waiting, tab);
      else act({ type: "ADD_TAB", tab });
      id = waiting?.meta.id ?? tab.meta.id;
    }
    giveFiles(id, files);
  };

  // Open (Ctrl/Cmd+O, or the menu): files picked in the system's dialog,
  // by what each is (openFile) - a workspace file in a tab of its own,
  // anything else into the workspace in front. Tauri's dialog gives each file's path, which goes with it;
  // outside Tauri - the browser dev server - the page's own picker stands
  // in, and gives none.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickFiles = async () => {
    if (!isTauri()) {
      fileInputRef.current?.click();
      return;
    }
    const picked = await openDialog({
      multiple: true,
      filters: [{ name: "Files Meno opens", extensions: openable().map((ext) => ext.slice(1)) }],
    }).catch(() => null);
    await openPaths(picked ?? []);
  };
  // Files opened by their paths - picked in Open's dialog, or opened from
  // outside Meno (a workspace file double-clicked: src-tauri/src/opened.rs)
  // - by what each is.
  // (a file opened is the user's first action, where nothing came before it - once it is open: lib/firstAction)
  // (what they bring on its way to a page not yet known, until it is there: ui/views/onItsWay)
  // (and, Meno started with files, their tab: theirs alone, the first given from outside, and not left waiting once they are read)
  const moreFromOutside = useRef(false);
  const openPaths = async (paths: readonly string[], outside = false) => {
    const arrived = onItsWay(null);
    const startedWith = outside && !moreFromOutside.current;
    if (outside) moreFromOutside.current = true;
    const waiting = () => (startedWith ? arrivingTab() : undefined);
    try {
      // (the file whose save was being written as the page stopped under Meno: not read here, but opened by the app
      //  once that write has ended - asked before anything is read: lib/pageBack)
      if (isTauri()) await openUnlessHeld(paths, (now) => openPathsAlone(now, outside, waiting));
      else await openPathsAlone(paths, outside, waiting);
    } finally {
      arrived();
      const left = waiting();
      if (left) noneArrivedIn(left);
      if (paths.length) firstActionDone();
    }
  };
  /** Each of `paths` opened, but for those that could not be read, each named, and workspaces there is no room for: which are open. `waiting`: the tab waiting for them, if there is one still. */
  const openPathsAlone = async (paths: readonly string[], outside: boolean, waiting: () => TabInstance | undefined): Promise<Set<string>> => {
    const open = new Set(paths);
    const unread: string[] = [];
    const couldNot = (path: string, said: string) => {
      open.delete(path);
      unread.push(said);
      if (outside) setBackSaid((was) => [...was, said]);
      else setNotice(unread.join(" "));
    };
    // (where what is not a workspace file goes: the workspace in front as
    // Open was pressed - not the tab of a workspace file opened with it,
    // which opens as it was saved, untouched: the maintainer, 2026-10-13)
    const front = stateRef.current.activeId;
    // (none where that is the tab of a file on its way: what comes into it is a workspace of its own, not one for the rest)
    const into = front && stateRef.current.tabsById[front]?.content.kind === "arriving" ? null : front;
    // (`from`: its path as it was given; `path`, its one true path once it is opened)
    const workspaces: { name: string; workspace: string; path: string; from: string }[] = [];
    const documents: OpenedDocument[] = [];
    const structures: OpenedFile[] = [];
    const untold: OpenedFile[] = [];
    const pictures: PictureToAdd[] = [];
    for (const path of paths) {
      const name = path.split(/[\\/]/).pop() || path;
      // (a picture: held, and put on the page - docs/PDF.md, *A picture*)
      if (isPictureName(name)) {
        try {
          const picture = await pictureToAdd(name, await readFile(path));
          if (!picture) throw new Error("It is not a PNG or JPEG picture Meno can show.");
          pictures.push(picture);
        } catch (e) {
          couldNot(path, `${name} could not be read: ${e instanceof Error ? e.message : String(e)}`);
        }
        continue;
      }
      // (a PDF: held, and put on the page: docs/PDF.md)
      if (/\.pdf$/i.test(name)) {
        try {
          documents.push({ pdf: { name, ...(await holdPdfPath(path)) } });
        } catch (e) {
          couldNot(path, `${name} could not be read: ${e instanceof Error ? e.message : String(e)}`);
        }
        continue;
      }
      try {
        // (as it was before it was read: where its steps' job files are read from again as it is saved, while it is still as it was - workflow/keptJobs)
        const was = await fileNow(path).then((f) => (f ? { path, ...f } : undefined), () => undefined);
        const bytes = await readFile(path);
        // (a file of styles: asked whether to add them - never opened as a workspace)
        const styles = stylesOfFile(bytes);
        if (styles) {
          askStyles(styles);
          continue;
        }
        // (a workspace file: its workspace, and the outputs it keeps held)
        const workspace = workspaceOfFile(bytes, name, was);
        if (workspace != null) {
          workspaces.push({ name, workspace, path, from: path });
          continue;
        }
        const text = textOf(bytes);
        // (what it is: told by what it holds - or, where nothing tells it, by a plugin asked)
        const kind = await kindOfFile(name, text, bytes);
        // (told to be a workspace but none that reads - not a Meno file, cut short: said, not dropped unseen)
        const problem = unreadWorkspaceSaid(name, text, kind);
        if (problem) {
          console.warn("a workspace file could not be read");
          couldNot(path, problem);
          continue;
        }
        // (a workspace that is its JSON alone, no zip - as Meno wrote one before: a workspace file like any other, not given to the page as a structure's)
        if (kind?.id === MENO_KINDS.workspace.id) {
          workspaces.push({ name, workspace: text, path, from: path });
          continue;
        }
        const opened = openedAs(name, text, path, kind);
        const asText = textsOf(opened);
        if (asText) documents.push(...asText.map((t) => ({ text: t })));
        else structures.push({ name, bytes, path });
        if (asText && !kind) untold.push({ name, bytes, path });
      } catch (e) {
        couldNot(path, `${name} could not be read: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // (a workspace file in a tab of its own - in place of a blank one in
    // front only where nothing else opened is to go there - and that one
    // brought back in front, to take the rest)
    const rest = documents.length + pictures.length + structures.length > 0;
    // (one already open in a tab - by where it is saved, its one true path - brought forward, not opened again: two tabs on one file overwrite each other)
    const tabs = () => Object.values(stateRef.current.tabsById).map((t) => ({ id: t.meta.id, openedFrom: (t.content.data as { path?: string } | undefined)?.path }));
    await openEachOnce(
      workspaces,
      tabs,
      (id) => act({ type: "SELECT_TAB", id }),
      (w) => {
        if (!openWorkspaceTab(w.name, w.workspace, w.path, !rest, (said) => couldNot(w.from, said), rest ? undefined : waiting())) open.delete(w.from);
      },
    );
    if (rest && workspaces.length && front && stateRef.current.tabsById[front]) act({ type: "SELECT_TAB", id: front });
    const { forward, fresh, intoFront } = documentsDestination(outside, documents, documentsOfTabs());
    for (const id of forward) act({ type: "SELECT_TAB", id });
    if (fresh.length) openTab(openedDocuments(fresh), true, waiting());
    const [texts, pdfs] = [textsAmong(intoFront), pdfsAmong(intoFront)];
    if (texts.length) openTexts(texts, into);
    if (pdfs.length) openPdfs(pdfs, into);
    if (pictures.length) openPictures(pictures, into, waiting());
    if (structures.length) openStructureFiles(structures, into, waiting());
    sayUntold(untold);
    return open;
  };
  // Texts nothing told, opened as texts while the plugins online are not
  // listed: said, with the button that lists them - and those a plugin on
  // offer then tells read as what they are, as any file opened is (ui/views/openFile `sayNoneTold`).
  const sayUntold = (untold: OpenedFile[]) =>
    sayNoneTold(
      untold.map((u) => u.name),
      (told) => openStructureFiles(untold.filter((u) => told.includes(u.name)), stateRef.current.activeId),
      async (name) => {
        const u = untold.find((x) => x.name === name);
        return u ? kindOfFile(name, textOf(u.bytes), u.bytes) : null;
      },
      // (its first line may say what reads it: a script with no extension)
      (name) => {
        const u = untold.find((x) => x.name === name);
        return u ? textOf(u.bytes.subarray(0, 4096)) : "";
      },
    );
  // Leaving a tab, or the window: what is asked about, and what each answer
  // does (ui/views/leaving) - one, all the while; what it has of the shell
  // is this render's.
  const shellNow = useRef<LeavingShell | null>(null);
  shellNow.current = {
    tabs: () => stateRef.current,
    documentOf: (id) => documentsRef.current.get(id),
    select: (id) => dispatch({ type: "SELECT_TAB", id }),
    close: (id) => {
      const officeId = officeIdOf(stateRef.current.tabsById[id]);
      closeTab(id);
      if (officeId == null) return;
      void letOfficeGo(officeId);
      leaveIfOnlyForOffice(id);
    },
    unlink: (id, label) => {
      act({ type: "PATCH_DATA", id, patch: { officeId: undefined } });
      if (label) act({ type: "RENAME_TAB", id, label });
    },
    closeWithDocument: (id) => {
      closeTab(id);
      leaveIfOnlyForOffice(id);
    },
    show: setPendingClose,
    say: setNotice,
  };
  const [leaving] = useState(() =>
    leavingOf({
      tabs: () => shellNow.current!.tabs(),
      documentOf: (id) => shellNow.current!.documentOf(id),
      select: (id) => shellNow.current!.select(id),
      close: (id) => shellNow.current!.close(id),
      unlink: (id, label) => shellNow.current!.unlink(id, label),
      closeWithDocument: (id) => shellNow.current!.closeWithDocument(id),
      show: (what) => shellNow.current!.show(what),
      say: (notice) => shellNow.current!.say(notice),
    }),
  );
  const openFiles = async (files: File[]) => {
    const arrived = onItsWay(null);
    try {
      await openFilesAlone(files);
    } finally {
      arrived();
      if (files.length) firstActionDone();
    }
  };
  const openFilesAlone = async (files: File[]) => {
    const texts: OpenedText[] = [];
    const structures: OpenedFile[] = [];
    const untold: OpenedFile[] = [];
    for (const f of files) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const styles = stylesOfFile(bytes);
        if (styles) {
          askStyles(styles);
          continue;
        }
        const workspace = workspaceOfFile(bytes, f.name);
        if (workspace != null) {
          openWorkspaceTab(f.name, workspace);
          continue;
        }
        const text = textOf(bytes);
        // (told as Open through the dialog tells it: a catalogue's kind too)
        const kind = await kindOfFile(f.name, text, bytes);
        // (told to be a workspace but none that reads - not a Meno file, cut short: said, not dropped unseen)
        const unread = unreadWorkspaceSaid(f.name, text, kind);
        if (unread) {
          console.warn("a workspace file could not be read");
          setNotice(unread);
          continue;
        }
        // (its JSON alone, no zip: a workspace file like any other - given to the page, it would come back here to be opened, and never be)
        if (kind?.id === MENO_KINDS.workspace.id) {
          openWorkspaceTab(f.name, text);
          continue;
        }
        const opened = openedAs(f.name, text, undefined, kind);
        const asText = textsOf(opened);
        if (asText) texts.push(...asText);
        else structures.push({ name: f.name, bytes });
        if (asText && !kind) untold.push({ name: f.name, bytes });
      } catch (e) {
        // (as Open through the dialog says it: a file that does not read - a workspace cut short - said so, not dropped unseen)
        setNotice(`${f.name} could not be read: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // (the tab in front now, as for Open's own)
    const front = stateRef.current.activeId;
    if (texts.length) openTexts(texts, front);
    if (structures.length) openStructureFiles(structures, front);
    sayUntold(untold);
  };
  // A workspace file's workspace in a tab of its own - where it opens: one
  // that does not - saved by a newer Meno, say - is said so, and leaves no
  // empty tab named after it. Whether it is open.
  const openWorkspaceTab = (name: string, workspace: string, path?: string, inPlace = true, say: (said: string) => void = setNotice, waiting?: TabInstance): boolean => {
    const problem = workspaceProblem(workspace);
    if (problem) say(`${name} could not be read: ${problem}.`);
    return !problem && openTab(openedAs(name, workspace, path, MENO_KINDS.workspace), inPlace, waiting);
  };
  // (the key listened for once; what it does is this render's)
  const pickRef = useRef(pickFiles);
  pickRef.current = pickFiles;
  useEffect(() => hearOpenKey(document, () => void pickRef.current()), []);

  // Closing the window - its own button, Alt+F4, a restart into an update -
  // asks first when a tab holds unsaved changes (a structure from a document
  // has none once that has taken its last change), and waits for a file still
  // being written (ui/views/leaving); with neither, it ends at once, as every
  // closing of it ends (lib/update `windowLeft`). The listener is registered
  // once, and still sees the latest tabs.
  // The app is told whether any tab has unsaved work, or a message not sent, or a file is being written, as it changes (macOS: a quit from the system asks only then; lib/doc/unsavedWork)
  const anyUnsent = useAnyUnsent(leaving.anyUnsent);
  const anyUnsaved = writing.length > 0 || anyUnsent || anyUnsavedTab(Object.values(state.tabsById).map((t) => t.meta));
  useEffect(() => {
    if (isTauri() && IS_MAC) tellUnsavedWork(anyUnsaved);
  }, [anyUnsaved]);
  useEffect(() => {
    // (outside Tauri - the browser dev server - there is no window to watch)
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    let gone = false;
    getCurrentWindow()
      .onCloseRequested((e) => {
        e.preventDefault();
        leaving.closing.asked();
      })
      .then((u) => (gone ? u() : (unlisten = u)))
      .catch(() => {});
    return () => {
      gone = true;
      unlisten?.();
    };
  }, [leaving]);

  // Structures from Office documents (Windows, a double-click on one): each
  // opens in a tab of its own - or brings its tab forward if it is open -
  // and the tab closes when the document is done with it, unless it has a
  // file of its own that lacks something: then it stays, that file's
  // (ui/views/leaving `documentGone`). (Listened for once; what it does is
  // this render's, as the tabs are now.)
  const office = useRef<{
    openTab: (o: Opened) => boolean;
    leaveIfOnlyForOffice: (closing?: string) => void;
  } | null>(null);
  useEffect(() => {
    const openTab = (o: Opened) => office.current!.openTab(o);
    const leaveIfOnlyForOffice = (closing?: string) => office.current!.leaveIfOnlyForOffice(closing);
    const tabOf = (officeId: number) =>
      Object.values(stateRef.current.tabsById).find((t) => officeIdOf(t) === officeId);
    const open = async () => {
      for (const s of await takeOfficeStructures()) {
        const held = tabOf(s.id);
        if (held) {
          dispatch({ type: "SELECT_TAB", id: held.meta.id });
          continue;
        }
        const label = s.name ? `${s.name} - Office` : "Structure from Office";
        // (Meno's own record, read as what it is)
        const data = { payload: s.record, kind: MENO_KINDS.record.id, officeId: s.id };
        if (!openTab({ kind: "workspace", label, data })) void letOfficeGo(s.id);
      }
    };
    void open(); // (any asked for before the page was up)
    const stop = watchOffice(
      () => void open(),
      (officeId) => {
        const held = tabOf(officeId);
        if (held) void leaving.documentGone(held.meta.id);
      },
      () => leaveIfOnlyForOffice(),
    );
    // (Office also starts a Meno only to have an object's picture, and may
    // be done with it before the page is up: looked at once Office has had
    // time to ask for one)
    const idle = window.setTimeout(
      () =>
        void officeInUse().then((inUse) => {
          if (!inUse) leaveIfOnlyForOffice();
        }),
      OFFICE_GRACE_MS,
    );
    return () => {
      window.clearTimeout(idle);
      stop();
    };
  }, [leaving]);

  // A Meno Windows started for a document (a double-click on a structure
  // while Meno was not running, or Office wanting its picture) goes again
  // when the document is done with it, unless something else has been
  // opened in it meanwhile.
  const leaveIfOnlyForOffice = (closing?: string) => {
    void startedForOffice().then((forOffice) => {
      if (!forOffice) return;
      const left = Object.values(stateRef.current.tabsById).filter(
        (t) => t.meta.id !== closing && !isBlankTab(t),
      );
      if (!left.length) void getCurrentWindow().close();
    });
  };
  office.current = { openTab, leaveIfOnlyForOffice };

  // Files opened from outside Meno - double-clicked, or opened with it
  // (lib/openedFiles): a workspace file in a tab, as Open opens it; a PDF or
  // a text as ui/views/documents has it.
  const openPathsNow = useRef(openPaths);
  openPathsNow.current = openPaths;
  useEffect(() => {
    if (!isTauri()) return;
    return watchOpenedFiles((paths) => void openPathsNow.current(paths, true), undefined, undefined, startKnown);
  }, []);

  const ctl: TabsController = {
    tabOrder: state.tabOrder,
    tabsById: Object.fromEntries(
      Object.entries(state.tabsById).map(([k, v]) => [k, (v as any).meta])
    ),
    activeId: state.activeId,
    reorder: (order) => dispatch({ type: "REORDER", order }),
    select: (id) => dispatch({ type: "SELECT_TAB", id }),
    close: (id) => {
      // the last tab, Meno going with it: as the window closes, where a file is still being written
      if (leaving.lastAsWritten(id)) return;
      leaving.closeTab(id);
    },
    // "+": a canvas, the page everything else is opened from
    add: () => {
      if (!canOpenKind(state, "workspace")) {
        setNotice(TOO_MANY_CANVASES);
        return;
      }
      dispatch({ type: "ADD_TAB", tab: viewRegistry.workspace.create("Workspace") });
    },
    openFiles: pickFiles,
    // (the tab in front's document, where its kind keeps one: Undo's, as the keys'. Got as it is asked for, never held here: what the app's
    //  first drawing made - `getDocument` itself - lasts as long as the app, and all of that drawing with it: the first page's document,
    //  its whole history, would stay after the page was closed)
    get doc() {
      const front = state.activeId ? state.tabsById[state.activeId] : undefined;
      return front && getDocument(front);
    },
    // (the workspace in front, as Ctrl/Cmd+S saves it)
    ...(state.activeId && state.tabsById[state.activeId]?.content.kind === "workspace"
      ? { save: () => void saverOf(state.activeId!)?.(), saveAs: () => void saverAsOf(state.activeId!)?.(), slidesPdf: () => slidesPdfOf(state.activeId!) }
      : {}),
    openByKind: async (kind: TabKind, opts?: { label?: string }) => {
      // There is one Settings tab: asking again brings it to the front. (Opened, it is the user's first action, where nothing came before it: lib/firstAction.)
      if (kind === "settings") {
        firstActionDone();
        const open = state.tabOrder.find(
          (id) => state.tabsById[id]?.content.kind === "settings"
        );
        if (open) {
          dispatch({ type: "SELECT_TAB", id: open });
          return;
        }
      }
      if (!canOpenKind(state, kind)) {
        setNotice(TOO_MANY_CANVASES);
        return;
      }
      const entry: ViewEntry = viewRegistry[kind] ?? viewRegistry.workspace;
      const label = opts?.label ?? "New Tab";
      const tab = entry.create(label);
      dispatch({ type: "ADD_TAB", tab });
    },
  };

  // (Settings asked for from inside a view - a step's card - opened as from the top bar)
  const ctlNow = useRef(ctl);
  ctlNow.current = ctl;
  useEffect(() => useSettingsAsked.subscribe(() => void ctlNow.current.openByKind?.("settings", { label: "Settings" })), []);

  // Cmd+W, Ctrl+W on Windows and Linux: the tab in front closed as its × closes it; with one tab, the window's, as it was
  // (lib/doc/closeTab). Whether the key was taken.
  const closeByKey = (): boolean => {
    const s = stateRef.current;
    const closes = closedByKey(s.tabOrder.length, pendingClose != null || !!document.querySelector?.('[aria-modal="true"]'));
    if (closes === "tab" && s.activeId) ctlNow.current.close(s.activeId);
    else if (closes === "window" && IS_MAC) void getCurrentWindow().close().catch(() => {});
    return closes !== "window";
  };
  const closeByKeyNow = useRef(closeByKey);
  closeByKeyNow.current = closeByKey;
  useEffect(() => {
    if (!isTauri()) return;
    if (IS_MAC) return watchCloseMenu(() => void closeByKeyNow.current());
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isCloseTabKey(e) || !closeByKeyNow.current()) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);
  useEffect(() => {
    if (isTauri() && IS_MAC) tellCloseMenu(state.tabOrder.length);
  }, [state.tabOrder.length]);
  // (files asked to be opened from inside a view - a workspace file dropped onto a canvas - as Open opens them)
  const openFilesRef = useRef(openFiles);
  openFilesRef.current = openFiles;
  useEffect(() => useFilesAsked.subscribe((s, prev) => s.asked !== prev.asked && void openFilesRef.current([...s.files])), []);
  const resolveView = useCallback(
    (kind: string): ViewEntry | Promise<ViewEntry> => {
      if (kind in viewRegistry) return viewRegistry[kind as TabKind];
      return viewRegistry.workspace;
    },
    []
  );

  const patchData = (id: string, patch: any) => {
    if (patch?.filename) {
      dispatch({ type: "RENAME_TAB", id, label: patch.filename });
    }
    dispatch({ type: "PATCH_DATA", id, patch });
    dispatch({ type: "SET_DIRTY", id, dirty: true });
  };

  return (
    // (the window is the app: it never scrolls as a whole - fixed to the
    // window and clipped, nothing in it can scroll it, a section scrolled
    // into view in Settings included; only what is inside it scrolls)
    <div className="fixed inset-0 flex flex-col overflow-clip">
      {/* The last resort, should anything in the window fail that nothing
          nearer caught (ui/layouts/ErrorBoundary): a card in its place, and
          Reload making it all again - the tabs and their documents, held
          here, as they were. */}
      <ErrorBoundary
        part="window"
        fallback={({ error, reload }) => (
          // (the window has no frame of its own: moved by any of it meanwhile)
          <div data-tauri-drag-region className="flex-1 relative">
            <StoppedCard
              said="Meno stopped working. The open tabs are kept."
              error={error}
              actions={[
                { label: "Reload", run: reload },
                // (closed as from its own button: asked first, should a tab hold unsaved changes)
                ...(isTauri() ? [{ label: "Close Meno", run: () => void getCurrentWindow().close().catch(() => {}) }] : []),
              ]}
              className="absolute top-3 left-1/2 -translate-x-1/2"
            />
          </div>
        )}
      >
      {/* (while a talk is given, the title bar slides up out of the way: docs/PRESENTING.md) */}
      <div className="shrink-0" style={{ marginTop: presenting ? -40 : 0, transition: "margin-top 300ms cubic-bezier(0.45, 0, 0.55, 1)" }} aria-hidden={presenting || undefined}>
        <TopBar ctl={ctl} />
      </div>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        accept={openable().join(",")}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // (the same file can be picked again)
          e.target.value = "";
          void openFiles(files);
        }}
      />
      <AnimatePresence>
      {(notice || backSaid.length > 0) && (
        <motion.div
          key="notice"
          {...RISE}
          role="alert"
          className="absolute top-12 left-1/2 -translate-x-1/2 z-50 max-w-[90%] flex items-start gap-3 rounded-md border border-gh-line bg-white/95 shadow-sm px-3 py-2 text-xs text-gh-black"
        >
          <span className="break-words">{[...backSaid, notice].filter(Boolean).join(" ")}</span>
          <button
            onClick={() => {
              setNotice(null);
              setBackSaid([]);
            }}
            className="shrink-0 underline text-gh-gray hover:text-gh-black"
          >
            OK
          </button>
        </motion.div>
      )}
      </AnimatePresence>
      <NetworkToasts
        front={state.activeId}
        onOpen={() => {
          showSettingsSection("network");
          void ctl.openByKind?.("settings", { label: "Settings" });
        }}
      />
      {/* (the PDFs being analyzed, in the same corner, whichever tab is in front) */}
      <AnalysisPills />
      <ConsentDialog />
      <FirstSetUpCard />
      <UpdateNotice />
      {/* (the right-click menu on words typed or read in place: TextEditor/textMenu) */}
      <TextMenuHost />
      <Deck
        order={state.mountOrder}
        tabs={state.tabsById}
        activeId={state.activeId}
        resolveView={resolveView}
        patchData={patchData}
        getDocument={getDocument}
        renameTab={(id, label) => dispatch({ type: "RENAME_TAB", id, label })}
      />
      </ErrorBoundary>
      {/* (beside it, not in it: closing is asked about, and the tabs kept in
          step with their documents, whatever has failed) */}
      <AnimatePresence>
      {stylesAsked.length > 0 && (
        <StyleFileAsk
          key={`style-file-${stylesAsked.length}`}
          file={stylesAsked[0].styles}
          picture={stylesAsked[0].picture}
          canUse={frontWorkspace != null}
          onCancel={nextStyles}
          onAdd={(use) => {
            addStyles(stylesAsked[0], use);
            nextStyles();
          }}
        />
      )}
      {pendingClose && (
        // (a question about the whole window: asked in the window's own layer, over all else - layouts/QuestionLayer)
        <QuestionLayer key={questionKey(pendingClose)}>
          <ConfirmDiscard {...leaving.question(pendingClose, pendingClose.kind === "wait" ? writingShown.current : writing)} />
        </QuestionLayer>
      )}
      </AnimatePresence>
      {state.mountOrder.map((id) => {
        const tab = state.tabsById[id];
        const entry = tab ? viewRegistry[tab.content.kind] : undefined;
        const doc = tab ? getDocument(tab) : undefined;
        if (!tab || !entry || !doc) return null;
        return (
          <DocumentBridge
            key={id}
            id={id}
            document={doc}
            toTabData={entry.toTabData}
            dispatch={dispatch}
          />
        );
      })}
    </div>
  );
}
