/**
 * An element that shows a structure in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure shown in any page*): the drawing the
 * app makes, like a picture - the page scrolls over it, no key is taken and nothing of the page's is changed. By itself it reads its
 * attributes and keeps a picture written into it beforehand; what draws one (./picture), what reads a file (./reader) and what lays
 * one out (./layout) are fetched when something given needs them. Nothing here touches a page as the module loads, so that it may be imported where there is none.
 */
import { clipboardIntent } from "../../lib/doc/shortcuts";
import { COLORS } from "../../ui/theme/colors";
import { DURATION, EASE } from "../../ui/theme/motion";
import { facesInPlace } from "./faces";
import type { DrawnTextKind } from "../../ui/features/Workspace/chem/drawnText";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import type * as Edits from "./editor";
import type { Pictured } from "./picture";
import { SWITCH_ICONS } from "../../ui/theme/switchIcons";

/** What the element is called in a page. A working name, held here alone. */
export const STRUCTURE_ELEMENT = "meno-structure";

/** What an `error` event tells: what kind of fault, and the sentence the element's mark shows. */
export type StructureFault = { code: "structure" | "file" | "part"; said: string };

/**
 * With a `name` it is a field of the form around it: the form is sent the structure as SMILES, or as a molfile where `form-value` says so, puts
 * it back to what the attributes give when it is reset, and `disabled`, its own or a fieldset's, leaves it to be looked at alone. One thing is
 * kept in the browser's storage for the site, that a visitor has been shown Meno's first steps; with `storage="none"` nothing is, and they are not shown.
 */
export interface StructureElement extends HTMLElement {
  /** The structure as text, told by what it holds: a SMILES, a molfile, an RXN file. Set, it is shown in place of what the attributes give, until one of them changes. */
  value: string;
  /** The `edit` attribute: "on", the visitor may change the drawing, on the app's own page, from when they reach into it; "ask", once they have pressed the mark at its top right, and till they press it again. */
  edit: "off" | "on" | "ask";
  /** The structure as it is being edited, at once; null before a visitor has reached into it, or where it has none of that kind - `get` waits, and says why. */
  readonly smiles: string | null;
  readonly molfile: string | null;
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
type Shown = { svg: string; drawn?: Drawn; named?: string };

/** The attributes that change what is drawn. */
const DRAWN_BY = ["smiles", "src", "zoom", "ink", "drawing-style"];

/** The kinds of text and picture it gives. */
const GIVEN_AS: readonly string[] = ["svg", "smiles", "molfile", "sdf", "rxn"];

/** What a screen reader says of a picture whose structure is not read: one made beforehand. */
const UNNAMED = "Chemical structure";

const PART_NOT_HAD = "A part of Meno could not be loaded, so the structure is not shown.";
const EDITING_NOT_HAD = "Editing could not be loaded. The structure can still be looked at and copied.";

const easing = `cubic-bezier(${EASE.join()})`;

/** The least room to draw in, in CSS px. */
const ROOM = { width: 240, height: 180 };

/** The element's own look: Meno's colours held on it, and nothing on the page. */
const LOOK = `
:host { --meno-attention: ${COLORS.attention}; --meno-highlight: ${COLORS.highlight}; --meno-paper: ${COLORS.background}; --meno-ink: ${COLORS.ink};
  display: inline-block; position: relative; box-sizing: border-box; max-width: 100%; vertical-align: middle; line-height: normal;
  outline: 1px solid transparent; outline-offset: 1px; transition: outline-color ${DURATION.base}s ${easing}; }
:host(:focus), :host(:focus-within) { outline-color: var(--meno-highlight); }
:host([hidden]) { display: none; }
.frame, .given { position: relative; width: 100%; height: 100%; display: grid; grid: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; }
.frame > svg, ::slotted(svg) { display: block; max-width: 100%; max-height: 100%; }
:host(:is([edit="on"], [edit="ask"])) { min-width: ${ROOM.width}px; min-height: ${ROOM.height}px; background: var(--meno-paper); }
:host(:is([edit="on"], [edit="ask"])) .frame { min-width: inherit; min-height: inherit; }
.page { position: absolute; inset: 0; outline: none; opacity: 0; visibility: hidden; transition: opacity ${DURATION.move}s ${easing}, visibility ${DURATION.move}s; }
.page.shown { opacity: 1; visibility: visible; transition: opacity ${DURATION.move}s ${easing}; }
.frame > svg:not([width]) { width: 100%; height: 100%; }
.frame > .waiting, .frame > .leaving { position: absolute; inset: 0; margin: auto; }
.frame > .waiting { visibility: hidden; }
.mark { position: absolute; top: 0; right: 0; width: 16px; height: 16px; border-radius: 8px; background: var(--meno-attention); color: var(--meno-paper);
  font: 600 12px/16px "IBM Plex Sans", "IBM Plex Sans JP", sans-serif; text-align: center; cursor: default; z-index: 1; }
.mark:focus-visible { outline: 1px solid var(--meno-highlight); outline-offset: 1px; }
.mark[hidden] { display: none; }
.switch { position: absolute; top: 0; right: 0; width: 24px; height: 24px; padding: 4px; border: 0; border-radius: 4px; background: var(--meno-paper); color: var(--meno-ink);
  font: 12px/16px "IBM Plex Sans", "IBM Plex Sans JP", sans-serif; cursor: pointer; z-index: 1; }
.switch:focus-visible { outline: 1px solid var(--meno-highlight); outline-offset: -1px; }
.switch[hidden] { display: none; }
.switch:not([hidden]) ~ .mark { right: 28px; }
.switch > svg { position: absolute; inset: 4px; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; opacity: 0; transition: opacity ${DURATION.base}s ${easing}; }
.switch[data-on="false"] > .pencil, .switch[data-on="true"] > .tick { opacity: 1; }
.switch > .tip { top: 28px; box-shadow: 0 0 0 1px var(--meno-highlight); }
.switch:hover > .tip, .switch:focus-visible > .tip { opacity: 1; visibility: visible; }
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
class NotHad extends Error {
  readonly code: "file" | "part";
  constructor(code: "file" | "part", said: string) {
    super(said);
    this.code = code;
  }
}

/** A part of Meno's, loaded; where it cannot be, said so. */
function part<T>(loading: Promise<T>): Promise<T> {
  return loading.catch(() => {
    throw new NotHad("part", PART_NOT_HAD);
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

/** One of the mark's icons, its lines `d`. */
function iconOf(name: string, d: string): SVGElement {
  const [icon, lines] = ["svg", "path"].map((tag) => document.createElementNS("http://www.w3.org/2000/svg", tag));
  lines.setAttribute("d", d);
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("class", name);
  icon.append(lines);
  return icon;
}

/** The element whose page is drawn now: the app's pages share one renderer, which is with one of them at a time; the others show their pictures. */
let drawing: (HTMLElement & { rest(): Promise<void> }) | null = null;
const goesTo = (one: NonNullable<typeof drawing>) => void (drawing = one);
/** What edits, once it is fetched: it copies too, by modules it has already. */
let editing: typeof Edits | null = null;

/** The element's class, made where a page's elements can be. */
function made(): CustomElementConstructor {
  return class extends HTMLElement implements StructureElement {
    static observedAttributes = [...DRAWN_BY, "label", "edit", "name", "form-value"];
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
    #beganWith = false;
    #saidReady = false;
    #asked = false;
    #turn = new AbortController();
    #settled: Promise<void> = Promise.resolve();
    /** Where the app's page is mounted, over the picture; and it, once it is there, or on its way. */
    #page = document.createElement("div");
    #editor: Edits.Editor | null = null;
    #coming: Promise<void> | null = null;
    /** The one mark of `edit="ask"`, and whether the visitor has editing on by it. */
    #switch = document.createElement("button");
    #on = false;
    /** Whether the page is to have the keys as soon as it is there: pressed, or Enter, on the picture. */
    #keys = false;
    /** Whether what it holds was changed since it was given. */
    #changed = false;
    #disabled = false;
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
      this.#switch.className = "switch";
      this.#switch.type = "button";
      this.#switch.append(...Object.entries(SWITCH_ICONS).map(([name, d]) => iconOf(name, d)), Object.assign(document.createElement("span"), { className: "tip" }));
      this.#switch.addEventListener("click", () => this.#turned(!this.#on));
      this.#marked();
      root.append(this.#frame, this.#page, this.#switch, this.#mark);
      // (the focus may be on it with the site's keys still the site's: a press or Enter gives them to the page, and a finger that only scrolls by brings nothing)
      this.addEventListener("pointerenter", (e) => void (e.pointerType === "touch" || this.#reach()));
      this.addEventListener("focusin", () => void this.#reach());
      this.addEventListener("focusout", () => (this.#keys = false));
      this.addEventListener("click", () => void this.#reach(true));
      this.addEventListener("keydown", (e) => {
        // (only looked at: the whole of it, but where words of the page's are selected, which are the page's to copy)
        if (clipboardIntent(e) === "copy" && drawing !== this && this.#now && getSelection()?.isCollapsed !== false) {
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
      if (this.#beganWith) return;
      // (the focus taken as a field takes it, but where the page says otherwise; an element made one after the page was read has missed
      //  the browser's own turn at `autofocus`)
      if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
      if (this.autofocus && document.activeElement === document.body) this.focus();
      this.#ask();
    }

    disconnectedCallback(): void {
      this.rest();
      this.#turn.abort();
      // (put back in the page before it was drawn, it is drawn then)
      if (!this.#saidReady) this.#beganWith = false;
    }

    attributeChangedCallback(name: string, before: string | null, now: string | null): void {
      if (before === now) return;
      if (name === "label") return this.#named();
      if (name === "edit") return this.#switched();
      if (name === "name" || name === "form-value") return void (this.#beganWith && this.#settled.then(() => this.#field()));
      if (name === "smiles" || name === "src") this.#set = null;
      if (this.#beganWith) this.#ask();
    }

    formDisabledCallback(disabled: boolean): void {
      this.#disabled = disabled;
      if (this.#on) this.#turned(false);
      void this.rest();
      this.#marked();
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
      const text = this.empty ? none : this.#editor ? this.#atOnce(kind) : await this.#text(kind).catch(() => null);
      if (telling !== this.#tellings) return;
      // (as it lies, for a browser that fills the form in again; of what the attributes give, nothing)
      this.#inside.setFormValue(text, !this.#changed ? this.#set : this.empty ? "" : (this.#atOnce("rxn") ?? this.#atOnce("molfile")));
      if (!this.#changed && this.#set === null) this.#first = text;
    }

    /** Changed: its form is told at once. */
    #edited(): void {
      this.#changed = true;
      void this.#field();
    }

    get value(): string {
      return this.#set ?? this.getAttribute("smiles") ?? "";
    }

    set value(text: string) {
      this.#set = String(text);
      if (this.isConnected) this.#ask();
    }

    get edit(): "off" | "on" | "ask" {
      const said = this.getAttribute("edit");
      return said === "on" || said === "ask" ? said : "off";
    }

    set edit(to: "off" | "on" | "ask") {
      this.setAttribute("edit", to);
    }

    get empty(): boolean {
      return this.#editor ? this.#editor.empty() : this.#now === null;
    }

    get smiles(): string | null {
      return this.#atOnce("smiles");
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
        if (drawing === this) return await this.#editor!.copy();
        await this.ready;
        if (!this.#now) return false;
        const drawn = this.#now.drawn ?? (await this.#drawnBeside());
        return await (editing ?? (await import("./copying"))).copied(drawn, this.getAttribute("drawing-style") ?? "meno");
      } catch (e) {
        console.warn("The structure is not copied.", e);
        return false;
      }
    }

    focus(options?: FocusOptions): void {
      super.focus(options);
      void this.#reach(true);
    }

    #may(): boolean {
      return !this.#disabled && (this.edit === "on" || this.#on);
    }

    /** `edit` changed: told, and the page put by, its document kept for the next time. */
    #switched(): void {
      this.#on = false;
      void this.rest();
      this.#marked();
      if (this.#beganWith) this.#told(this.edit);
    }

    /** The visitor pressed the mark: the page in the picture's place, with the keys, or the picture in its. */
    #turned(on: boolean): void {
      this.#on = on;
      this.#marked();
      this.#told(on ? "on" : "off");
      if (on) void this.#reach(true);
      else void this.rest();
    }

    #told(edit: string): void {
      this.dispatchEvent(new CustomEvent("editchange", { detail: { edit }, bubbles: true, composed: true }));
    }

    /** The mark as it stands: there for "ask" alone, saying what a press of it does. */
    #marked(): void {
      const says = this.#on ? "Done editing" : "Edit the structure";
      this.#switch.hidden = this.#disabled || this.edit !== "ask";
      this.#switch.dataset.on = String(this.#on);
      this.#switch.ariaLabel = this.#switch.lastElementChild!.textContent = says;
      // (a picture's own parts are not told to a screen reader: with the mark on it, it is a group)
      this.#inside.role = drawing === this ? "application" : this.edit === "ask" ? "group" : "img";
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
      const { width, height } = this.getBoundingClientRect();
      if (width < ROOM.width || height < ROOM.height) return;
      await (this.#coming ??= this.#opened().finally(() => (this.#coming = null)));
      if (!this.#editor || !this.isConnected || !this.#may() || drawing === this) return;
      // (another being worked in keeps its page, till this one is pressed)
      if (!this.#keys && drawing?.shadowRoot!.activeElement) return;
      void drawing?.rest();
      goesTo(this);
      await this.#editor.show(this.#frame, this.#frame.querySelector(":scope > svg:not(.leaving)") ?? this.querySelector(":scope > svg"), this.#zoom());
      if (drawing !== this) return;
      // (not before: a press on one still fading is the picture's under it)
      this.#page.inert = false;
      this.#page.classList.add("shown");
      this.#marked();
      this.#keyed();
    }

    /** The keys the page's, where they were asked for and it is there. */
    #keyed(): void {
      if (!this.#keys || !this.#page.classList.contains("shown")) return;
      this.#keys = false;
      this.#page.focus({ preventScroll: true });
    }

    async #opened(): Promise<void> {
      await this.ready;
      if (this.#editor || this.#mark.hidden === false) return;
      try {
        editing = await import("./editor");
        const drawn = this.#now ? (this.#now.drawn ?? (await this.#drawnBeside())) : null;
        this.#editor = await editing.editorIn(this.#page, drawn, this.getAttribute("drawing-style") ?? "meno", () => this.getAttribute("storage") !== "none", (structures) => {
          // (changed by the site while its picture is shown: the picture anew)
          if (drawing !== this) void this.#put(...this.#written(this.#editor!.picture(this.#zoom())), this.#turn.signal);
          this.#edited();
          this.dispatchEvent(new CustomEvent("change", { detail: { empty: structures === 0, structures }, bubbles: true, composed: true }));
        });
      } catch {
        this.#on = false;
        this.#marked();
        this.#say(EDITING_NOT_HAD, false);
        this.dispatchEvent(new CustomEvent<StructureFault>("error", { detail: { code: "part", said: EDITING_NOT_HAD }, bubbles: true, composed: true }));
      }
    }

    /** Its page at rest, and in its place the picture written anew of what it holds: laid under it atom on atom, then the page faded off it. */
    async rest(): Promise<void> {
      if (drawing !== this || !this.#editor) return;
      drawing = null;
      const had = this.#page.contains(this.shadowRoot!.activeElement);
      if (had) super.focus({ preventScroll: true });
      this.#page.inert = true;
      this.#marked();
      const { picture, over } = this.#editor.rest(this.#zoom());
      const written = this.#written(picture);
      await this.#put(...written, this.#turn.signal, true);
      // (reached into again meanwhile: the page stays)
      if (drawing === this) return;
      over(written[1]);
      this.#page.classList.remove("shown");
      this.#named();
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
      if (this.#editor) return kind === "svg" ? (this.#editor.picture(1)?.svg ?? null) : this.#editor.text(kind);
      if (!this.#now || kind === "svg") return this.#now && this.#now.svg;
      const drawn = this.#now.drawn ?? (await this.#drawnBeside());
      return (await part(import("./layout"))).drawnText(drawn, kind);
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
      await this.rest();
      this.#editor = null;
      // (once its page has faded)
      if (editor) setTimeout(() => editor.gone(), DURATION.move * 1000);
    }

    /** What is given now, drawn once however many attributes a page's script sets together. */
    #ask(): void {
      if (this.#asked) return;
      this.#asked = true;
      this.#turn.abort();
      this.#settled = this.#begun().then(() => {
        this.#asked = false;
        const turn = (this.#turn = new AbortController());
        return this.#draw(turn.signal).then(() => (this.#settled === mine ? undefined : this.#settled));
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
      // (something else is given: what was edited goes with its page)
      await this.#dropped();
      if (signal.aborted) return;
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
          ink: this.getAttribute("ink") === "page" ? "page" : "paper",
          name: given.name,
          signal,
        });
        if (signal.aborted) return;
        if (shown.svg === null) return await this.#fault({ code: "structure", said: shown.why }, signal);
        await this.#put(shown, this.#pictureIn(shown.svg), signal);
        if (!signal.aborted) await this.#shown(shown.said);
      } catch (e) {
        if (signal.aborted) return;
        await this.#fault({ code: e instanceof NotHad ? e.code : "structure", said: e instanceof Error ? e.message : String(e) }, signal);
      }
    }

    /** `svg` as an element of the page's: of its own size, or, asked to fit, of the box's. */
    #pictureIn(svg: string): Element {
      const picture = document.importNode(new DOMParser().parseFromString(svg, "image/svg+xml").documentElement, true);
      if (this.getAttribute("zoom") === "fit") for (const size of ["width", "height"]) picture.removeAttribute(size);
      return picture;
    }

    /** What is to be drawn, and what it is called: `value`, the attributes, or a text written into the element, in turn; null where nothing is given. */
    async #asGiven(signal: AbortSignal): Promise<{ text: string; name?: string } | null> {
      const text = this.#set ?? this.getAttribute("smiles");
      if (text !== null) return text.trim() ? { text } : null;
      const src = this.getAttribute("src");
      if (src) {
        let name = src;
        try {
          const url = new URL(src, this.baseURI);
          name = nameOf(url);
          const answer = await fetch(url, { signal });
          if (answer.ok) return { text: await answer.text(), name };
        } catch {}
        throw new NotHad("file", `${name} could not be fetched.`);
      }
      const written = this.querySelector(":scope > script[type='text/plain']")?.textContent;
      // (the line its first tag ends on is not the text's)
      return written?.trim() ? { text: written.replace(/^\r?\n/, "") } : null;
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
      const from = frame.getBoundingClientRect();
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
      const to = frame.getBoundingClientRect();
      if (from.width && from.height && (from.width !== to.width || from.height !== to.height))
        frame.animate([from, to].map(({ width, height }) => ({ width: `${width}px`, height: `${height}px` })), timing);
    }

    /** Told that what was given is shown, with what is to be said of it: its form first. */
    async #shown(said: readonly string[]): Promise<void> {
      this.#say(said.join(" "), false);
      await this.#field();
      if (this.#saidReady) return;
      this.#saidReady = true;
      this.dispatchEvent(new CustomEvent("ready", { bubbles: true, composed: true }));
    }

    /** Nothing drawn, and why. */
    async #fault(fault: StructureFault, signal: AbortSignal): Promise<void> {
      await this.#put(null, null, signal);
      this.#say(fault.said, true);
      void this.#field();
      this.dispatchEvent(new CustomEvent<StructureFault>("error", { detail: fault, bubbles: true, composed: true }));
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
}

/** Makes the element known to the page, where there is one and it is not known yet. */
export function defineStructureElement(): void {
  if (typeof customElements === "undefined" || customElements.get(STRUCTURE_ELEMENT)) return;
  customElements.define(STRUCTURE_ELEMENT, made());
}
