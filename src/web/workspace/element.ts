/**
 * An element that shows a structure in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure shown in any page*): the drawing the
 * app makes, like a picture - the page scrolls over it, no key is taken and nothing of the page's is changed. By itself it reads its
 * attributes and keeps a picture written into it beforehand; what draws one (./picture), what reads a file (./reader), what lays one
 * out (./layout) and what writes one as text (./writer) are fetched when something given or asked needs them. Nothing here touches a page as the module loads, so that it may be imported where there is none.
 */
import { clipboardIntent } from "../../lib/doc/shortcuts";
import { COLORS } from "../../ui/theme/colors";
import { DURATION, EASE } from "../../ui/theme/motion";
import { facesInPlace } from "./faces";
import type { DrawnTextKind } from "../../ui/features/Workspace/chem/drawnText";
import type { PageUse } from "../../ui/features/Workspace/pageParts";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import type * as Edits from "./editor";
import type { Ground, Pictured } from "./picture";

/** What the element is called in a page. A working name, held here alone. */
export const WORKSPACE_ELEMENT = "meno-workspace";

/** What an `error` event tells: what kind of fault, and the sentence the element's mark shows. */
export type WorkspaceFault = { code: "structure" | "file" | "part"; said: string };

/**
 * With a `name` it is a field of the form around it: the form is sent the structure as SMILES, or as a molfile where `form-value` says so, puts
 * it back to what the attributes give when it is reset, and `disabled`, its own or a fieldset's, leaves it to be looked at alone.
 */
export interface WorkspaceElement extends HTMLElement {
  /** The structure as text, told by what it holds: a SMILES, a molfile, an RXN file. Set, it is shown in place of what the attributes give, until one of them changes. */
  value: string;
  /** The `edit` attribute: "on", the visitor may change the drawing, on the app's own page, from when they reach into it. Anything else is "off", looking only. */
  edit: "off" | "on";
  /** The structure as it is being edited, at once; null before a visitor has reached into it, or where it has none of that kind - `get` waits, and says why. `smiles` set is the attribute written, null taking it away. */
  smiles: string | null;
  readonly molfile: string | null;
  /** The other attributes, each as it is written, "" where it is not: set, the attribute is written; null, undefined or false takes it away. What puts a page together by script sets a property where an element has one of the name. */
  src: string;
  zoom: string;
  drawingStyle: string;
  parts: string;
  label: string;
  ground: string;
  turning: string;
  name: string;
  formValue: string;
  disabled: boolean;
  /** The drawing's last step taken back, or done again; all of it taken away; all of it laid out anew. Nothing before a visitor has reached into it. */
  undo(): void;
  redo(): void;
  clear(): void;
  cleanUp(): Promise<void>;
  /**
   * The drawing copied, whole, as the Copy key copies it while it is only looked at; while a visitor works in it, what that key would copy
   * there. Whether the browser's clipboard has it: a browser may let a page write there only from a person's press. Never refused.
   */
  copy(): Promise<boolean>;
  /**
   * What the open and the save key do, for a button of the page's own: the browser's chooser, and what is chosen put on the page; what is on
   * it saved as a workspace's file, where it was saved last or where the browser asks. Whether it was done: false where it was called off.
   * To be called from a person's press, without which a browser asks for no file. Of one only looked at, or without the part `files`,
   * nothing is saved, as by the key, and `open` is refused, saying why.
   */
  open(): Promise<boolean>;
  save(): Promise<boolean>;
  /** Whether no structure is shown. */
  readonly empty: boolean;
  /** Settled once what was given last is shown, its typeface in place, or its fault is said. Never refused. */
  readonly ready: Promise<void>;
  /**
   * What is shown, once `ready`: its picture, or its structure as text, as Meno's Export and Copy as SMILES write it; null where nothing is
   * shown. Refused, saying why, where it has none of that kind: an RXN file of what is no reaction.
   */
  get(kind: "svg" | DrawnTextKind): Promise<string | null>;
}

/** What is shown; of a picture made beforehand, nothing but the picture. */
type Shown = { svg: string; on?: (ground: Ground) => string; drawn?: Drawn; named?: string };

/** The attributes that change what is drawn. */
const DRAWN_BY = ["smiles", "src", "zoom", "drawing-style", "parts"];

/** The attributes that are properties by the same name and nothing more; those of two words as script writes them. */
const WRITTEN = { src: "src", zoom: "zoom", drawingStyle: "drawing-style", parts: "parts", label: "label", ground: "ground", turning: "turning", name: "name", formValue: "form-value", disabled: "disabled" };

/** `attribute` of `el` written as `to`; nothing, or false, takes it away. */
function write(el: Element, attribute: string, to: unknown): void {
  if (to === null || to === undefined || to === false) el.removeAttribute(attribute);
  else el.setAttribute(attribute, to === true ? "" : String(to));
}

/** The words given as a ground that are none, each said once. */
const noGrounds = new Set<string>();

const NO_PICTURE = "What is shown here is no drawing alone, and has no picture of one to be given.";

/** The kinds of text and picture it gives. */
const GIVEN_AS: readonly string[] = ["svg", "smiles", "molfile", "sdf", "rxn"];

/** What a screen reader says of a picture whose structure is not read: one made beforehand. */
const UNNAMED = "Chemical structure";

const PART_NOT_HAD = "A part of Meno could not be loaded, so the structure is not shown.";
const PAGE_NOT_HAD = "The page to look at the structure on could not be loaded. The structure stays a picture.";
const ONLY_LOOKED_AT = 'This element is only looked at, and opens no file: that takes edit="on".';
const EDITING_NOT_HAD = "Editing could not be loaded. The structure can still be looked at and copied.";

const easing = `cubic-bezier(${EASE.join()})`;

/** The least room to draw in, in CSS px. */
const ROOM = { width: 240, height: 180 };

/** The element's own look: Meno's colours held on it, and nothing on the page. A picture and the mark begin anew from the browser's first values: nothing the site writes on what is round the element comes down to them but whether it is seen and what the pointer does there. */
const LOOK = `
:host { --meno-attention: ${COLORS.attention}; --meno-highlight: ${COLORS.highlight}; --meno-paper: ${COLORS.background}; --meno-ink: ${COLORS.ink};
  display: inline-block; position: relative; box-sizing: border-box; max-width: 100%; vertical-align: middle; line-height: normal;
  outline: 1px solid transparent; outline-offset: 1px; transition: outline-color ${DURATION.base}s ${easing}, background-color ${DURATION.move}s ${easing}; }
:host(:focus), :host(:focus-within) { outline-color: var(--meno-highlight); }
:host([hidden]) { display: none; }
.both { width: 100%; height: 100%; min-width: inherit; min-height: inherit; border-radius: inherit; }
.frame, .given { position: relative; width: 100%; height: 100%; display: grid; grid: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; }
.frame > svg, ::slotted(svg) { all: initial; direction: ltr; visibility: inherit; cursor: inherit; pointer-events: inherit; width: revert-layer; height: revert-layer; fill: revert-layer; overflow: revert-layer; }
.frame > svg, ::slotted(svg), ::slotted(img) { display: block; max-width: 100%; max-height: 100%; }
:host([edit="on"]) { min-width: ${ROOM.width}px; min-height: ${ROOM.height}px; background: var(--meno-paper); }
:host([edit="on"]) .frame { min-width: inherit; min-height: inherit; }
.room { border-radius: inherit; min-width: ${ROOM.width}px; min-height: ${ROOM.height}px; background: var(--meno-paper); }
.page { position: absolute; inset: 0; outline: none; opacity: 0; visibility: hidden; transition: opacity ${DURATION.move}s ${easing}, visibility ${DURATION.move}s; }
.page.shown { opacity: 1; visibility: inherit; transition: opacity ${DURATION.move}s ${easing}; }
:host([ground="transparent"][edit="on"]), :host([ground="transparent"]) .room { background: none; }
:host([ground="transparent"]) .both { isolation: isolate; }
:host([ground="transparent"]) .frame { transition: opacity ${DURATION.move}s ${easing}; }
:host([ground="transparent"]) .frame:has(+ .page.shown) { opacity: 0; }
:host([ground="transparent"]) .page { mix-blend-mode: plus-lighter; }
.frame > svg:not([width]) { width: 100%; height: 100%; }
.frame > .waiting, .frame > .leaving { position: absolute; inset: 0; margin: auto; }
.frame > .waiting { visibility: hidden; }
.mark { all: initial; direction: ltr; visibility: inherit; position: absolute; top: 0; right: 0; width: 16px; height: 16px; border-radius: 8px; background: var(--meno-attention); color: var(--meno-paper);
  font: 600 12px/16px "IBM Plex Sans", "IBM Plex Sans JP", sans-serif; text-align: center; cursor: default; z-index: 1; }
.mark:focus-visible { outline: 1px solid var(--meno-highlight); outline-offset: 1px; }
.mark[hidden] { display: none; }
.faulted { min-width: 16px; min-height: 16px; }
.tip { position: absolute; top: 20px; right: 0; width: max-content; max-width: 280px; padding: 4px 8px; border-radius: 4px; background: var(--meno-paper); color: var(--meno-ink);
  box-shadow: 0 0 0 1px var(--meno-attention); font-weight: 400; text-align: left; opacity: 0; visibility: hidden; transition: opacity ${DURATION.base}s ${easing}, visibility ${DURATION.base}s; }
.mark:hover > .tip, .mark:focus > .tip { opacity: 1; visibility: visible; }
`;

let look: CSSStyleSheet | null = null;

/** (made with the first element, one for all of them: a sheet made by script, which a strict page's policy lets be) */
function lookSheet(): CSSStyleSheet {
  if (!look) {
    look = new CSSStyleSheet();
    look.replaceSync(LOOK);
  }
  return look;
}

/** A file's name, as its address ends. */
function nameOf(url: URL): string {
  const last = url.pathname.split("/").pop() || url.host;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

/** A fault that is not the structure's own: its file, or a part of Meno, not to be had. */
const notHad = (code: "file" | "part", said: string) => Object.assign(new Error(said), { code });

/** The fault an error is: the structure's own, but where it says which other (a browser's own errors have a number there). */
const faultOf = (e: Partial<WorkspaceFault & Error>): WorkspaceFault => ({ code: typeof e.code === "string" ? e.code : "structure", said: e.message ?? String(e) });

/** A part of Meno's, loaded; where it cannot be, said so. */
function part<T>(loading: Promise<T>): Promise<T> {
  return loading.catch(() => {
    throw notHad("part", PART_NOT_HAD);
  });
}

/** `text` drawn, with only the parts it needs loaded. */
export async function shownFrom(text: string, options: Parameters<typeof import("./picture").pictured>[1]): Promise<Pictured> {
  let missed: unknown = null;
  const { pictured } = await part(import("./picture"));
  function asked<T>(loading: Promise<T>): Promise<T> {
    return part(loading).catch((e: unknown) => {
      missed = e;
      throw e;
    });
  }
  const shown = await pictured(text, options, {
    layOut: () => asked(import("./layout").then((layout) => layout.layoutWorkersFound().then(() => layout))),
    reader: () => asked(import("./reader")),
  });
  if (missed) throw missed;
  return shown;
}

/** The element whose page is drawn now: the app's pages share one renderer, which is with one of them at a time; the others show what they last had there, or their pictures. */
let drawing: (HTMLElement & { rest(): Promise<void> }) | null = null;
const goesTo = (one: NonNullable<typeof drawing>) => void (drawing = one);
/** The app's page, once it is fetched: it copies too, by modules it has already. */
let editing: typeof Edits | null = null;
const fetched = async () => (editing = await import("./editor"));

/** How near what is seen an element comes, for the app's page to be fetched. */
const NEAR = "200px";
/** How long an idle moment of the browser's is waited for, in ms. */
const IDLE_WITHIN = 1000;
let sight: IntersectionObserver | null = null;
/** `el` is out of the page: nothing here waits for it to be seen. */
const outOfSight = (el: Element) => sight?.unobserve(el);

type Seen = HTMLElement & { seen(): void };

/** `el` told once it is seen, or nearly, and the browser has nothing else to do. */
function onSight(el: Seen): void {
  sight ??= new IntersectionObserver((all) => {
    for (const { isIntersecting, target } of all) {
      if (!isIntersecting) continue;
      sight!.unobserve(target);
      const tell = () => (target as Seen).seen();
      if ("requestIdleCallback" in window) requestIdleCallback(tell, { timeout: IDLE_WITHIN });
      else setTimeout(tell, IDLE_WITHIN);
    }
  }, { rootMargin: NEAR });
  sight.observe(el);
}

/** How long one waits for its turn on the page's one renderer, in ms, before it asks again. */
const TURN_ASKED = 250;
/** What waits for its turn, the longest first; one taken out of the page waits no more. */
const waiting = new Set<() => Promise<void>>();
let going = false;
/** `shows` once those before it have shown, and no visitor is at the element whose page is drawn. */
async function inTurn(shows: () => Promise<void>): Promise<void> {
  waiting.add(shows);
  if (going) return;
  going = true;
  while (waiting.size) {
    if (drawing?.matches(":hover, :focus-within")) {
      await new Promise((go) => setTimeout(go, TURN_ASKED));
      continue;
    }
    const [next] = waiting;
    waiting.delete(next);
    await next().catch(console.error);
  }
  going = false;
}

/** The element's class, made where a page's elements can be. */
function made(): CustomElementConstructor {
  const Made = class extends HTMLElement implements Omit<WorkspaceElement, keyof typeof WRITTEN> {
    static observedAttributes = [...DRAWN_BY, "label", "edit", "name", "form-value", "ground"];
    static formAssociated = true;

    #frame = document.createElement("div");
    /** What is written inside the element in its page, shown until something is drawn. */
    #given = document.createElement("div");
    #mark = document.createElement("span");
    #tip = document.createElement("span");
    #inside = this.attachInternals();
    /** What `value` was set to, till an attribute gives another. */
    #set: string | null = null;
    /** What is shown: its picture, and the drawing and what it is called where they are known. */
    #now: Shown | null = null;
    /** The file given, where only the app's page shows it: molecules in 3D, several records. */
    #file: Edits.GivenFile | null = null;
    #beganWith = false;
    #saidReady = false;
    #asked = false;
    #turn = new AbortController();
    #settled: Promise<void> = Promise.resolve();
    /** Where the app's page is mounted, over the picture; and it, once it is there, or on its way. */
    #page = document.createElement("div");
    #editor: Edits.Editor | null = null;
    #coming: Promise<void> | null = null;
    /** Its page was changed while it is seen, so that a picture of it on its way is of what it held before. */
    #behind = false;
    /** Whether the page is to have the keys as soon as it is there: pressed, or Enter, on the picture. */
    #keys = false;
    /** Whether what it holds was changed since it was given. */
    #changed = false;
    #disabled = false;
    /** Its page's canvas has stopped, and is tried again only as a visitor presses: what the mark said before that. */
    #stopped: string | null = null;
    /** Whether what is given is still to be shown: it was taken out of the page before that. */
    #owed = false;
    /** What its form had of it as the attributes give it, and how often the form was told. */
    #first: string | null = null;
    #tellings = 0;

    constructor() {
      super();
      const root = this.attachShadow({ mode: "open" });
      root.adoptedStyleSheets = [lookSheet()];
      this.#frame.className = "frame";
      this.#given.className = "given";
      this.#given.append(document.createElement("slot"));
      this.#frame.append(this.#given);
      this.#mark.className = "mark";
      this.#mark.tabIndex = 0;
      this.#mark.hidden = true;
      this.#tip.className = "tip";
      this.#mark.append("!", this.#tip);
      this.#page.className = "page";
      this.#inside.role = "img";
      // (the picture and the page over it, each fading as the other comes: on no ground the two add up to the drawing all the while, by themselves, whatever the site lays behind)
      const both = document.createElement("div");
      both.className = "both";
      both.append(this.#frame, this.#page);
      root.append(both, this.#mark);
      // (the focus may be on it with the site's keys still the site's: a press or Enter gives them to the page, and a finger that only scrolls by brings nothing)
      this.addEventListener("pointerenter", (e) => void (e.pointerType === "touch" || this.#reach()));
      this.addEventListener("focusin", () => void this.#reach());
      this.addEventListener("focusout", () => (this.#keys = false));
      // (a mouse's press as it goes down, as the page itself takes it: where the picture pressed on is gone before it comes up, one given anew, no click is told)
      this.addEventListener("pointerdown", (e) => void (e.pointerType === "touch" || e.button || this.#reach(true)));
      this.addEventListener("click", () => void this.#reach(true));
      // (files dragged over it bring the page, as the pointer does; dropped before it is there to take them, they are opened once it is)
      this.addEventListener("dragover", (e) => {
        if (!this.#takes(e)) return;
        e.preventDefault();
        void this.#reach(true);
      });
      this.addEventListener("drop", (e) => {
        if (!this.#takes(e)) return;
        e.preventDefault();
        const files = [...e.dataTransfer!.files];
        void this.#reach(true).then(() => this.#editor?.open(files));
      });
      this.addEventListener("keydown", (e) => {
        // (only looked at: the whole of it, but where words of the page's are selected, which are the page's to copy)
        if (clipboardIntent(e) === "copy" && (this.#use() === "looked at" ? !this.shadowRoot!.activeElement : drawing !== this) && !this.empty && getSelection()?.isCollapsed !== false) {
          e.preventDefault();
          return void this.copy();
        }
        if (e.key !== "Enter" || this.shadowRoot!.activeElement || !this.#may()) return;
        e.preventDefault();
        void this.#reach(true);
      });
      this.#page.tabIndex = -1;
      this.#page.role = "application";
    }

    connectedCallback(): void {
      // (set as properties before the script was there, they hide those of this class: the last of them `value`, which goes before the attributes)
      for (const name of [...Object.keys(WRITTEN), "smiles", "edit", "value"] as "value"[]) {
        if (!Object.prototype.hasOwnProperty.call(this, name)) continue;
        const early = this[name];
        delete (this as Partial<WorkspaceElement>)[name];
        this[name] = early;
      }
      if (this.#beganWith) {
        // (back in the page: what was on its way as it was taken out is begun again)
        if (this.#owed) return this.#ask();
        if (this.#edits()) this.#anew();
        return this.#watched();
      }
      // (the focus taken as a field takes it, but where the page says otherwise; an element made one after the page was read has missed
      //  the browser's own turn at `autofocus`)
      if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
      if (this.autofocus && document.activeElement === document.body) this.focus();
      this.#ask();
    }

    disconnectedCallback(): void {
      void this.rest(false);
      this.#turn.abort();
      // (what is asked of it while it is out goes on)
      this.#turn = new AbortController();
      outOfSight(this);
      waiting.delete(this.#shows);
      // (one only moved is back by then; else all it is drawn by is let go, so that nothing outside it holds it: what it holds stays its own)
      queueMicrotask(() => this.isConnected || this.#editor?.away());
      // (put back in the page before it was drawn, it is drawn then)
      if (!this.#saidReady) this.#beganWith = false;
    }

    attributeChangedCallback(name: string, before: string | null, now: string | null): void {
      if (before === now) return;
      if (name === "label") return this.#named();
      if (name === "edit") return this.#switched();
      if (name === "name" || name === "form-value") return void (this.#beganWith && this.#settled.then(() => this.#field()));
      if (name === "ground") return void (this.#beganWith && this.#settled.then(() => this.#grounded()));
      if (name === "smiles" || name === "src") this.#set = null;
      if (this.#beganWith) this.#ask();
    }

    formDisabledCallback(disabled: boolean): void {
      this.#disabled = disabled;
      void this.rest(this.#onPageAlone());
    }

    formResetCallback(): void {
      if (!this.#changed && this.#set === null) return;
      this.#set = null;
      this.#inside.setFormValue(this.#first, null);
      this.#ask();
    }

    /** (a page gone back to, or opened again: `state` is what #field kept beside the value) */
    formStateRestoreCallback(state: unknown): void {
      if (typeof state === "string") this.value = state;
    }

    /** Its form told what it is sent: the structure held, "" where there is none, and nothing where it has none of that kind or what was given is not shown. */
    async #field(): Promise<void> {
      if (!this.getAttribute("name")) return;
      const telling = ++this.#tellings;
      const kind = this.getAttribute("form-value") === "molfile" ? "molfile" : "smiles";
      const none = this.#frame.classList.contains("faulted") ? null : "";
      const text = this.empty ? none : this.#file && !this.#edits() ? null : this.#edits() ? this.#atOnce(kind) : await this.#text(kind).catch(() => null);
      if (telling !== this.#tellings) return;
      // (as it lies, for a browser that fills the form in again; of what the attributes give, nothing)
      this.#inside.setFormValue(text, !this.#changed ? this.#set : this.empty ? "" : (this.#atOnce("rxn") ?? this.#atOnce("molfile")));
      if (!this.#changed && this.#set === null) this.#first = text;
    }

    /** Changed: its form is told at once. */
    #edited(): void {
      if (this.#editor?.kept()) return;
      this.#changed = true;
      void this.#field();
    }

    get value(): string {
      return this.#set ?? this.getAttribute("smiles") ?? "";
    }

    set value(text: string | null | undefined) {
      this.#set = text === null || text === undefined ? null : String(text);
      // (out of the page too, as an attribute written there: it is shown once it is back)
      if (this.#beganWith) this.#ask();
    }

    get edit(): "off" | "on" {
      return this.getAttribute("edit") === "on" ? "on" : "off";
    }

    set edit(to: "off" | "on") {
      write(this, "edit", to);
    }

    get empty(): boolean {
      return this.#edits()?.empty() ?? !(this.#now ?? this.#file);
    }

    get smiles(): string | null {
      return this.#atOnce("smiles");
    }

    set smiles(to: string | null) {
      write(this, "smiles", to);
    }

    get molfile(): string | null {
      return this.#atOnce("molfile");
    }

    #atOnce(kind: DrawnTextKind): string | null {
      try {
        return this.#editor?.text(kind) ?? null;
      } catch {
        return null;
      }
    }

    undo(): void {
      this.#editor?.step(-1);
      if (this.#editor) this.#edited();
    }

    redo(): void {
      this.#editor?.step(1);
      if (this.#editor) this.#edited();
    }

    clear(): void {
      this.#editor?.clear();
      if (this.#editor) this.#edited();
    }

    async cleanUp(): Promise<void> {
      await this.#editor?.cleanUp();
      if (this.#editor) this.#edited();
    }

    async copy(): Promise<boolean> {
      try {
        if (drawing === this && this.#page.classList.contains("shown")) return await this.#editor!.copy();
        await this.ready;
        if (this.#file) {
          await this.#reach();
          return drawing === this && (await this.#editor!.copy());
        }
        if (!this.#now) return false;
        const drawn = this.#now.drawn ?? (await this.#drawnBeside());
        return await (editing ?? (await import("./copying"))).copied(drawn, this.getAttribute("drawing-style") ?? "meno");
      } catch (e) {
        console.warn("The structure is not copied.", e);
        return false;
      }
    }

    async open(): Promise<boolean> {
      if (this.#use() !== "edited") throw new Error(ONLY_LOOKED_AT);
      await this.#reach();
      return drawing === this && this.#editor!.choose();
    }

    async save(): Promise<boolean> {
      if (this.#use() !== "edited") return false;
      await this.#reach();
      return drawing === this && this.#editor!.save();
    }

    focus(options?: FocusOptions): void {
      super.focus(options);
      void this.#reach(true);
    }

    /** Whether the app's page may come: not where its author asks for the picture alone. */
    #may(): boolean {
      return this.getAttribute("parts")?.trim() !== "picture";
    }

    #use(): PageUse {
      return !this.#disabled && this.edit === "on" ? "edited" : "looked at";
    }

    /** What holds the drawing, where that is more than what was given: it may be edited, or was. */
    #edits(): Edits.Editor | null {
      return this.#changed || this.#use() === "edited" ? this.#editor : null;
    }

    /** Whether what it holds is shown on its page alone, by no picture. */
    #onPageAlone(): boolean {
      return !!(this.#file || this.#editor?.more());
    }

    /** Whether files dragged over it are the app's: edited, with the part they are of. One looked at leaves them to the site. */
    #takes(e: DragEvent): boolean {
      const parts = this.getAttribute("parts")?.split(/[\s,]+/).filter(Boolean) ?? [];
      return !e.defaultPrevented && this.#use() === "edited" && !!e.dataTransfer?.types.includes("Files") && (!parts.length || parts.includes("all") || parts.includes("files"));
    }

    /** Told once it is seen: the app's page is fetched, and what only that shows, with no picture of its author's, is shown in its turn. */
    seen(): void {
      // (not to be had: said once a visitor reaches for it)
      if (!this.#file || this.querySelector(":scope > img")) return void fetched().catch(() => {});
      void inTurn(this.#shows);
    }

    #shows = async (): Promise<void> => {
      if (!this.#page.classList.contains("shown")) await this.#reach();
    };

    #watched(): void {
      if (this.#may() && (this.#use() === "edited" || this.#file || this.#now?.drawn || this.#beside())) onSight(this);
    }

    /** `edit` changed: told, and the page put by, its document kept for the next time. */
    #switched(): void {
      void this.rest(this.#onPageAlone());
      if (this.#beganWith) this.dispatchEvent(new CustomEvent("editchange", { detail: { edit: this.edit }, bubbles: true, composed: true }));
    }

    /** What it lies on, as the attribute says; a word that is neither is said, once. */
    #ground(): Ground {
      const ground = this.getAttribute("ground") || "white";
      if (ground === "white" || ground === "transparent") return ground;
      if (!noGrounds.has(ground)) console.warn(`meno-workspace: there is no ground "${ground}", and it is white. There are: white, transparent.`);
      noGrounds.add(ground);
      return "white";
    }

    /** `ground` changed: the page told, and the picture's paper laid under it or taken away, all that is drawn as it was. */
    #grounded(): void {
      const ground = this.#ground();
      this.#editor?.ground(ground);
      const svg = this.#now?.on?.(ground);
      if (!svg || svg === this.#now!.svg) return;
      this.#now!.svg = svg;
      const shown = this.#frame.querySelector(":scope > svg:not(.leaving)");
      const timing = { duration: DURATION.move * 1000, easing };
      if (ground === "white") {
        const paper = this.#pictureIn(svg).firstElementChild!;
        shown?.prepend(paper);
        paper.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      } else {
        const paper = shown?.firstElementChild;
        paper?.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: "forwards" }).finished.then(() => paper.remove(), () => paper.remove());
      }
    }

    #zoom(): number {
      const zoom = this.getAttribute("zoom");
      return zoom === null || zoom === "fit" ? 1 : Number(zoom);
    }

    /** The visitor has reached into it: the app's page fetched where it was not yet, and drawn over the picture. */
    async #reach(keys = false): Promise<void> {
      if (!this.#may()) return;
      if (keys) this.#keys = true;
      if (drawing === this) return this.#keyed();
      if (this.#stopped !== null && !keys) return;
      // (its own size, whatever its site scales it by)
      const { offsetWidth: width, offsetHeight: height } = this;
      const least = this.#use() === "edited" ? ROOM : { width: 1, height: 1 };
      if (width < least.width || height < least.height) return;
      await (this.#coming ??= this.#opened().finally(() => (this.#coming = null)));
      if (!this.#editor || !this.isConnected || !this.#may() || drawing === this) return;
      // (another being worked in keeps its page, till this one is pressed)
      if (!this.#keys && drawing?.shadowRoot!.activeElement) return;
      void drawing?.rest();
      goesTo(this);
      await this.#editor.show(this.#use(), this.#frame, this.#frame.querySelector(":scope > svg:not(.leaving)") ?? this.querySelector(":scope > svg"), this.#zoom());
      // (left as its page came: shown in its turn again)
      if (drawing !== this) return this.isConnected && this.#file && this.#stopped === null ? this.seen() : undefined;
      if (this.#stopped !== null) this.#say(this.#stopped, false);
      this.#stopped = null;
      // (not before: a press on one still fading is the picture's under it)
      this.#page.inert = false;
      this.#page.classList.add("shown");
      this.#inside.role = "application";
      this.#keyed();
    }

    /** The keys the page's, where they were asked for and it is there. */
    #keyed(): void {
      // (one still only its last frame takes no focus)
      if (!this.#keys || this.#page.inert || !this.#page.classList.contains("shown")) return;
      this.#keys = false;
      // (what of the page was pressed on has them already: a text's field)
      if (!this.#page.contains(this.shadowRoot!.activeElement)) this.#page.focus({ preventScroll: true });
    }

    async #opened(): Promise<void> {
      await this.ready;
      const looked = this.#use() === "looked at";
      // (looked at, there is to be something to look at; a picture made beforehand with no structure beside it stays one)
      if (this.#editor || (looked ? !this.#file && !(this.#now && (this.#now.drawn || this.#beside())) : !this.#mark.hidden)) return;
      const { signal } = this.#turn;
      try {
        const { editorIn } = await fetched();
        const given = this.#file ? { file: this.#file } : this.#now && { drawn: this.#now.drawn ?? (await this.#drawnBeside()) };
        const editor = await editorIn(this.#page, given, this.getAttribute("drawing-style") ?? "meno", this.getAttribute("parts"), this.#ground(), (structures) => {
          // (changed by the site while its picture is shown: the picture anew; while that is yet to come, once it has)
          this.#behind = this.#page.classList.contains("shown");
          if (drawing !== this && !this.#behind) this.#anew();
          this.#edited();
          this.dispatchEvent(new CustomEvent("change", { detail: { empty: structures === 0, structures }, bubbles: true, composed: true }));
        }, (said) => {
          this.#stopped ??= this.#tip.textContent;
          void this.rest(false);
          this.#editor?.away();
          // (one looked at stays the picture it is)
          if (this.#use() === "looked at" && !this.#onPageAlone()) return console.warn(PAGE_NOT_HAD);
          this.#say(said, false);
          this.#told({ code: "part", said });
        });
        // (something else was given meanwhile: a page of that)
        if (signal.aborted) {
          editor.gone();
          return await this.#opened();
        }
        this.#editor = editor;
        if (editor.said) this.#say(editor.said, false);
      } catch (e) {
        if (signal.aborted) return await this.#opened();
        if (this.#file && editing) return await this.#fault(faultOf(e as Error), signal);
        if (looked) return console.warn(PAGE_NOT_HAD, e);
        this.#say(EDITING_NOT_HAD, false);
        this.#told({ code: "part", said: EDITING_NOT_HAD });
      }
    }

    /**
     * Its page at rest. One looked at, or with more on it than a drawing, `stays` as it is seen, the page's last frame; else the picture written anew of what it holds comes in
     * its place: laid under it atom on atom, then the page faded off it.
     */
    async rest(stays = this.#use() === "looked at" || this.#onPageAlone()): Promise<void> {
      if (!this.#editor || (drawing !== this && (stays || !this.#page.classList.contains("shown")))) return;
      if (drawing === this) {
        drawing = null;
        const had = this.#page.contains(this.shadowRoot!.activeElement);
        if (had) super.focus({ preventScroll: true });
        this.#page.inert = true;
        this.#inside.role = "img";
      }
      const { picture, over } = this.#editor.rest(this.#zoom(), stays);
      this.#behind = false;
      if (stays) return;
      if (this.#file) return this.#page.classList.remove("shown");
      const written = this.#written(picture);
      await this.#put(...written, this.#turn.signal, true);
      // (reached into again meanwhile: the page stays)
      if (drawing === this) return;
      over(written[1]);
      this.#page.classList.remove("shown");
      this.#named();
      if (this.#behind) this.#anew();
    }

    /** The picture of what its page holds now, in place of the one shown. */
    #anew(): void {
      const picture = this.#editor!.picture(this.#zoom());
      // (a change is told a frame after it was made: its picture may be there already, and does not fade into itself)
      if (picture && picture.svg === this.#now?.svg && !this.#frame.querySelector(":scope > .waiting")) return;
      void this.#put(...this.#written(picture), this.#turn.signal);
    }

    #written(shown: Shown | null): [Shown | null, Element | null] {
      return [shown, shown && this.#pictureIn(shown.svg)];
    }

    get ready(): Promise<void> {
      return this.#settled;
    }

    async get(kind: "svg" | DrawnTextKind): Promise<string | null> {
      if (!GIVEN_AS.includes(kind)) throw new Error(`There is no "${String(kind)}" to be had. There are: ${GIVEN_AS.join(", ")}.`);
      await this.ready;
      return this.#text(kind);
    }

    async #text(kind: "svg" | DrawnTextKind): Promise<string | null> {
      if (this.#file) {
        // (read on the app's page alone)
        if (!this.#editor) await (this.#coming ??= this.#opened().finally(() => (this.#coming = null)));
        if (!this.#editor) throw new Error(this.#tip.textContent || PAGE_NOT_HAD);
        if (kind === "svg") throw new Error(NO_PICTURE);
        return this.#editor.text(kind);
      }
      const edits = this.#edits();
      if (edits) return kind === "svg" ? (edits.picture(1)?.svg ?? null) : edits.text(kind);
      if (!this.#now || kind === "svg") return this.#now && this.#now.svg;
      const drawn = this.#now.drawn ?? (await this.#drawnBeside());
      return (await part(import("./writer"))).drawnText(drawn, kind);
    }

    /** The drawing of what the attributes give beside a picture made beforehand, which is kept as it is. */
    async #drawnBeside(): Promise<Drawn> {
      const { signal } = this.#turn;
      const given = await this.#asGiven(signal);
      if (!given) throw new Error("Only a picture is written here, with no structure beside it to be given.");
      const shown = await shownFrom(given.text, { name: given.name, signal });
      if (shown.svg === null) throw new Error(shown.why);
      return shown.drawn;
    }

    async #dropped(): Promise<void> {
      const editor = this.#editor;
      await this.rest(false);
      this.#editor = null;
      // (once its page has faded)
      if (editor) setTimeout(() => editor.gone(), DURATION.move * 1000);
    }

    /** What is given now, drawn once however many attributes a page's script sets together. */
    #ask(): void {
      if (this.#asked) return;
      this.#asked = this.#owed = true;
      this.#turn.abort();
      this.#settled = this.#begun().then(() => {
        this.#asked = false;
        const turn = (this.#turn = new AbortController());
        return this.#draw(turn.signal).then(() => {
          this.#owed &&= turn.signal.aborted;
          return this.#settled === mine ? undefined : this.#settled;
        });
      });
      const mine = this.#settled;
    }

    /** (an element met while its page is still read has not all its content yet) */
    #begun(): Promise<void> {
      if (this.#beganWith || document.readyState !== "loading") return Promise.resolve();
      return new Promise((go) => document.addEventListener("DOMContentLoaded", () => go(), { once: true }));
    }

    async #draw(signal: AbortSignal): Promise<void> {
      const first = !this.#beganWith;
      this.#beganWith = true;
      this.#changed = false;
      this.#stopped = this.#file = null;
      // (something else is given: what was edited goes with its page)
      await this.#dropped();
      if (signal.aborted) return;
      this.#frame.classList.remove("room");
      for (const side of ["width", "height"]) this.#frame.style.removeProperty(side);
      try {
        // (a picture written into the page beforehand is what is given, till something else is)
        const before = this.querySelector<SVGSVGElement>(":scope > svg");
        if (first && before && this.#set === null) {
          await facesInPlace(before);
          if (signal.aborted) return;
          this.#now = { svg: before.outerHTML };
          return await this.#shown([]);
        }
        const given = await this.#asGiven(signal);
        if (signal.aborted) return;
        if (!given) {
          await this.#put(null, null, signal);
          this.#say("", false);
          return await this.#field();
        }
        const zoom = this.getAttribute("zoom");
        const shown = await shownFrom(given.text, {
          style: this.getAttribute("drawing-style") ?? undefined,
          zoom: zoom === null || zoom === "fit" ? 1 : Number(zoom),
          name: given.name,
          ground: this.#ground(),
          signal,
        });
        if (signal.aborted) return;
        if (shown.svg === null && shown.onPage && this.#may() && this.getAttribute("parts")?.trim() !== "drawing") {
          this.#file = given;
          // (what its author wrote inside stands till the page is there)
          if (!first) await this.#put(null, null, signal);
          if (signal.aborted) return;
          this.#frame.classList.add("room");
          return await this.#shown([]);
        }
        if (shown.svg === null) return await this.#fault({ code: "structure", said: shown.why }, signal);
        await this.#put(shown, this.#pictureIn(shown.svg), signal);
        if (!signal.aborted) await this.#shown(shown.said);
      } catch (e) {
        if (signal.aborted) return;
        await this.#fault(faultOf(e as Error), signal);
      }
    }

    /** `svg` as an element of the page's: of its own size, or, asked to fit, of the box's. */
    #pictureIn(svg: string): Element {
      const picture = document.importNode(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, true);
      if (this.getAttribute("zoom") === "fit") for (const size of ["width", "height"]) picture.removeAttribute(size);
      return picture;
    }

    /** The text written into the element, in a script of its own. */
    #writtenIn(): string | null {
      const written = this.querySelector(":scope > script[type='text/plain']")?.textContent;
      // (the line its first tag ends on is not the text's)
      return written?.trim() ? written.replace(/^\r?\n/, "") : null;
    }

    /** Whether a structure is given beside a picture made beforehand. */
    #beside(): boolean {
      return !!(this.#asText() ?? this.getAttribute("src") ?? this.#writtenIn());
    }

    /** The structure given as text: `value`, or the attribute, which is not given where it is empty. */
    #asText(): string | null {
      return this.#set ?? (this.getAttribute("smiles")?.trim() ? this.getAttribute("smiles") : null);
    }

    /** What is to be drawn, and what it is called: `value`, the attributes, or a text written into the element, in turn; null where nothing is given. */
    async #asGiven(signal: AbortSignal): Promise<Edits.GivenFile | null> {
      const text = this.#asText();
      if (text !== null) return text.trim() ? { text } : null;
      const src = this.getAttribute("src");
      if (src) {
        let name = src;
        try {
          const url = new URL(src, this.baseURI);
          name = nameOf(url);
          const answer = await fetch(url, { signal });
          if (answer.ok) {
            const bytes = new Uint8Array(await answer.arrayBuffer());
            return { text: new TextDecoder().decode(bytes), name, bytes };
          }
        } catch {}
        throw notHad("file", `${name} could not be fetched.`);
      }
      const written = this.#writtenIn();
      return written === null ? null : { text: written };
    }

    /** `picture` put in place of what is shown, once its typeface is there: the one fades into the other, and the element goes to its size; or `atOnce`, under the page. */
    async #put(shown: Shown | null, picture: Element | null, signal: AbortSignal, atOnce = false): Promise<void> {
      const frame = this.#frame;
      if (picture) {
        picture.classList.add("waiting");
        frame.append(picture);
        await facesInPlace(picture);
        if (signal.aborted) return picture.remove();
      }
      // (in its own pixels, whatever its site scales it by)
      const size = () => (({ width, height }) => ({ width, height }))(getComputedStyle(frame));
      const from = size();
      const timing = { duration: DURATION.move * 1000, easing };
      this.#now = shown;
      for (const old of [...frame.children]) {
        if (old === picture || (!atOnce && old.classList.contains("leaving"))) continue;
        if (atOnce) {
          old.remove();
          continue;
        }
        old.classList.add("leaving");
        old.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.then(
          () => old.remove(),
          () => old.remove(),
        );
      }
      picture?.removeAttribute("class");
      if (atOnce) return;
      picture?.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      const to = size();
      if (parseFloat(from.width) && parseFloat(from.height) && (from.width !== to.width || from.height !== to.height)) frame.animate([from, to], timing);
    }

    /** Told that what was given is shown, with what is to be said of it: its form first. */
    async #shown(said: readonly string[]): Promise<void> {
      this.#say(said.join(" "), false);
      await this.#field();
      this.#watched();
      if (this.#saidReady) return;
      this.#saidReady = true;
      this.dispatchEvent(new CustomEvent("ready", { bubbles: true, composed: true }));
    }

    /** Nothing drawn, and why. */
    async #fault(fault: WorkspaceFault, signal: AbortSignal): Promise<void> {
      await this.#put(null, null, signal);
      this.#say(fault.said, true);
      void this.#field();
      this.#told(fault);
    }

    #told(fault: WorkspaceFault): void {
      this.dispatchEvent(new CustomEvent<WorkspaceFault>("error", { detail: fault, bubbles: true, composed: true }));
    }

    #say(said: string, faulted: boolean): void {
      this.#mark.hidden = !said;
      this.#tip.textContent = said;
      this.#mark.setAttribute("aria-label", said);
      this.#frame.classList.toggle("faulted", faulted);
      this.#named();
    }

    /** What a screen reader says: the author's words or the formula, and what the mark says. */
    #named(): void {
      this.#inside.ariaLabel = this.#page.ariaLabel = [this.getAttribute("label") ?? (this.#now?.named || UNNAMED), this.#tip.textContent].filter(Boolean).join(". ");
    }
  };
  for (const [name, attribute] of Object.entries(WRITTEN))
    Object.defineProperty(Made.prototype, name, {
      configurable: true,
      enumerable: true,
      get(this: Element) {
        return attribute === "disabled" ? this.hasAttribute(attribute) : (this.getAttribute(attribute) ?? "");
      },
      set(this: Element, to: unknown) {
        write(this, attribute, to);
      },
    });
  return Made;
}

/** Makes the element known to the page, where there is one and it is not known yet. */
export function defineWorkspaceElement(): void {
  if (typeof customElements === "undefined" || customElements.get(WORKSPACE_ELEMENT)) return;
  customElements.define(WORKSPACE_ELEMENT, made());
}
