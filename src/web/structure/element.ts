/**
 * An element that shows a structure in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure shown in any page*): the drawing the
 * app makes, like a picture - the page scrolls over it, no key is taken and nothing of the page's is changed. By itself it reads its
 * attributes and keeps a picture written into it beforehand; what draws one (./picture) and what lays one out (./layout) are fetched when
 * something given needs them. Nothing here touches a page as the module loads, so that it may be imported where there is none.
 */
import { COLORS } from "../../ui/theme/colors";
import { DURATION, EASE } from "../../ui/theme/motion";
import { facesInPlace } from "./faces";
import type { DrawnTextKind } from "../../ui/features/Workspace/chem/drawnText";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import type { Pictured } from "./picture";

/** What the element is called in a page. A working name, held here alone. */
export const STRUCTURE_ELEMENT = "meno-structure";

/** What an `error` event tells: what kind of fault, and the sentence the element's mark shows. */
export type StructureFault = { code: "structure" | "file" | "part"; said: string };

export interface StructureElement extends HTMLElement {
  /** The structure as text, told by what it holds: a SMILES, a molfile, an RXN file. Set, it is shown in place of what the attributes give, until one of them changes. */
  value: string;
  /** The `edit` attribute: kept, nothing is edited yet. */
  edit: "off" | "on" | "ask";
  /** Whether no structure is shown. */
  readonly empty: boolean;
  /** Settled once what was given last is shown, its typeface in place, or its fault is said. Never refused. */
  readonly ready: Promise<void>;
  /**
   * What is shown, once `ready`: its picture, or its structure as text, as Meno's Export and Copy as SMILES write it; null where nothing is
   * shown. Refused, saying why, where it has none of that kind: an RXN file of what is no reaction.
   */
  get(kind: "svg" | DrawnTextKind): Promise<string | null>;
  /** `get("smiles")`: a promise, since what writes it is fetched only when it is asked for. */
  readonly smiles: Promise<string | null>;
  /** `get("molfile")`. */
  readonly molfile: Promise<string | null>;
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

const easing = `cubic-bezier(${EASE.join()})`;

/** The element's own look: Meno's colours held on it, and nothing on the page. */
const LOOK = `
:host { --meno-attention: ${COLORS.attention}; --meno-highlight: ${COLORS.highlight}; --meno-paper: ${COLORS.background}; --meno-ink: ${COLORS.ink};
  display: inline-block; position: relative; box-sizing: border-box; max-width: 100%; vertical-align: middle; line-height: normal;
  outline: 1px solid transparent; outline-offset: 1px; transition: outline-color ${DURATION.base}s ${easing}; }
:host(:focus) { outline-color: var(--meno-highlight); }
:host([hidden]) { display: none; }
.frame { position: relative; width: 100%; height: 100%; }
.frame > svg, ::slotted(svg) { display: block; max-width: 100%; max-height: 100%; }
.given { width: 100%; height: 100%; }
.frame > svg:not([width]) { width: 100%; height: 100%; }
.frame > .waiting, .frame > .leaving { position: absolute; inset: 0 auto auto 0; }
.frame > .waiting { visibility: hidden; }
.mark { position: absolute; top: 0; right: 0; width: 16px; height: 16px; border-radius: 8px; background: var(--meno-attention); color: var(--meno-paper);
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
  const shown = await pictured(text, options, () =>
    part(import("./layout").then((layout) => layout.layoutWorkersFound().then(() => layout))).catch((e: unknown) => {
      missed = e;
      throw e;
    }),
  );
  if (missed) throw missed;
  return shown;
}

/** The element's class, made where a page's elements can be. */
function made(): CustomElementConstructor {
  return class extends HTMLElement implements StructureElement {
    static observedAttributes = [...DRAWN_BY, "label"];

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
      root.append(this.#frame, this.#mark);
      this.#inside.role = "img";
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
      this.#turn.abort();
      // (put back in the page before it was drawn, it is drawn then)
      if (!this.#saidReady) this.#beganWith = false;
    }

    attributeChangedCallback(name: string, before: string | null, now: string | null): void {
      if (before === now) return;
      if (name === "label") return this.#named();
      if (name === "smiles" || name === "src") this.#set = null;
      if (this.#beganWith) this.#ask();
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
      return this.#now === null;
    }

    get ready(): Promise<void> {
      return this.#settled;
    }

    get smiles(): Promise<string | null> {
      return this.get("smiles");
    }

    get molfile(): Promise<string | null> {
      return this.get("molfile");
    }

    async get(kind: "svg" | DrawnTextKind): Promise<string | null> {
      if (!GIVEN_AS.includes(kind)) throw new Error(`There is no "${String(kind)}" to be had. There are: ${GIVEN_AS.join(", ")}.`);
      await this.ready;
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
      try {
        // (a picture written into the page beforehand is what is given, till something else is)
        const before = this.querySelector<SVGSVGElement>(":scope > svg");
        if (first && before && this.#set === null) {
          await facesInPlace(before);
          if (signal.aborted) return;
          this.#now = { svg: before.outerHTML };
          return this.#shown([]);
        }
        const given = await this.#asGiven(signal);
        if (signal.aborted) return;
        if (!given) return await this.#put(null, null, signal);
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
        const picture = document.importNode(new DOMParser().parseFromString(shown.svg, "image/svg+xml").documentElement, true);
        if (zoom === "fit") for (const size of ["width", "height"]) picture.removeAttribute(size);
        await this.#put(shown, picture, signal);
        if (!signal.aborted) this.#shown(shown.said);
      } catch (e) {
        if (signal.aborted) return;
        await this.#fault({ code: e instanceof NotHad ? e.code : "structure", said: e instanceof Error ? e.message : String(e) }, signal);
      }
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

    /** `picture` put in place of what is shown, once its typeface is there: the one fades into the other, and the element goes to its size. */
    async #put(shown: Shown | null, picture: Element | null, signal: AbortSignal): Promise<void> {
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
        if (old === picture || old.classList.contains("leaving")) continue;
        old.classList.add("leaving");
        old.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.then(
          () => old.remove(),
          () => old.remove(),
        );
      }
      picture?.removeAttribute("class");
      picture?.animate([{ opacity: 0 }, { opacity: 1 }], timing);
      const to = frame.getBoundingClientRect();
      if (from.width && from.height && (from.width !== to.width || from.height !== to.height))
        frame.animate([from, to].map(({ width, height }) => ({ width: `${width}px`, height: `${height}px` })), timing);
    }

    /** Told that what was given is shown, with what is to be said of it. */
    #shown(said: readonly string[]): void {
      this.#say(said.join(" "), false);
      if (this.#saidReady) return;
      this.#saidReady = true;
      this.dispatchEvent(new CustomEvent("ready", { bubbles: true, composed: true }));
    }

    /** Nothing drawn, and why. */
    async #fault(fault: StructureFault, signal: AbortSignal): Promise<void> {
      await this.#put(null, null, signal);
      this.#say(fault.said, true);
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
      this.#inside.ariaLabel = [this.getAttribute("label") ?? (this.#now?.named || UNNAMED), this.#tip.textContent].filter(Boolean).join(". ");
    }
  };
}

/** Makes the element known to the page, where there is one and it is not known yet. */
export function defineStructureElement(): void {
  if (typeof customElements === "undefined" || customElements.get(STRUCTURE_ELEMENT)) return;
  customElements.define(STRUCTURE_ELEMENT, made());
}
