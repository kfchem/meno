import { afterEach, describe, expect, it, vi } from "vitest";
import { appsPdf } from "../../test/appsPdf";
import { LOW_DPI, MOST_WAIT_MS, NOT_ALLOWED, PAGE_CSS, PRINT_CSS, PRINT_DPI, askWindowToPrint, holdPicture, learnPrinting, paperCss, printDpi, printPdf, pageSizeCss, printTip, printed, printingKnown, releasePicture, showPageToPrinter, showToPrinter, watchPrinting, type PrintDeps, type Printing } from "./print";

const invoked = vi.hoisted(() => ({ calls: [] as [string, unknown][], answers: {} as Record<string, unknown> }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (name: string, args?: unknown) => {
    invoked.calls.push([name, args]);
    return invoked.answers[name];
  },
}));

appsPdf();
const A4: [number, number] = [595, 842];

/** A window that draws pages as pictures of the size asked, and says what was asked of it. */
function window_(printing: Printing, fail?: { draw?: number; show?: boolean }) {
  const said = { drawn: [] as { page: number; dpi: number; box: number[] }[], held: [] as string[], released: [] as string[], shown: [] as string[][], sizes: [] as (readonly [number, number])[][] };
  const deps: PrintDeps = {
    allowed: async () => printing,
    draw: async (_sha, page, box, dpi) => {
      if (fail?.draw === page) throw new Error("a page could not be drawn");
      said.drawn.push({ page, dpi, box });
      return { png: new Uint8Array([page]), width: Math.ceil(((box[2] - box[0]) * dpi) / 72), height: Math.ceil(((box[3] - box[1]) * dpi) / 72), dpi };
    },
    hold: (png) => {
      const url = `blob:page-${png[0]}`;
      said.held.push(url);
      return url;
    },
    release: (url) => said.released.push(url),
    show: async (urls, sizes) => {
      said.sizes.push([...sizes]);
      said.shown.push([...urls]);
      if (fail?.show) throw new Error("the dialog failed");
    },
  };
  return { deps, said };
}

describe("a PDF printed", () => {
  it("draws every page at 300 dots an inch, whole, and shows one picture a page to the printer", async () => {
    const { deps, said } = window_("full");
    const done = await printPdf("a".repeat(64), [A4, A4, [842, 595]], deps);
    expect(said.drawn).toEqual([
      { page: 0, dpi: 300, box: [0, 0, 595, 842] },
      { page: 1, dpi: 300, box: [0, 0, 595, 842] },
      { page: 2, dpi: 300, box: [0, 0, 842, 595] },
    ]);
    expect(said.shown).toEqual([["blob:page-0", "blob:page-1", "blob:page-2"]]);
    // (with each page's own size, that the paper is the PDF's: letter stays letter)
    expect(said.sizes).toEqual([[A4, A4, [842, 595]]]);
    expect(done).toEqual({ pages: 3, dpi: [300, 300, 300] });
    expect(PRINT_DPI).toBe(300);
  });

  it("lets go of every picture's address once it is printed", async () => {
    const { deps, said } = window_("full");
    await printPdf("a".repeat(64), [A4, A4], deps);
    expect(said.released).toEqual(said.held);
    expect(said.released).toHaveLength(2);
  });

  it("lets go of them too where the dialog fails, or a page cannot be drawn - and prints nothing then", async () => {
    const shown = window_("full", { show: true });
    await expect(printPdf("a".repeat(64), [A4, A4], shown.deps)).rejects.toThrow("the dialog failed");
    expect(shown.said.released).toEqual(shown.said.held);
    expect(shown.said.released).toHaveLength(2);
    const drawn = window_("full", { draw: 1 });
    await expect(printPdf("a".repeat(64), [A4, A4, A4], drawn.deps)).rejects.toThrow("a page could not be drawn");
    expect(drawn.said.shown).toEqual([]);
    expect(drawn.said.released).toEqual(drawn.said.held);
    expect(drawn.said.released).toHaveLength(1);
  });

  it("is refused, in words, where its author does not allow printing, before any page is drawn", async () => {
    const { deps, said } = window_("no");
    await expect(printPdf("a".repeat(64), [A4], deps)).rejects.toThrow(NOT_ALLOWED);
    expect(NOT_ALLOWED).toBe("Its author does not allow printing");
    expect(said.drawn).toEqual([]);
    expect(said.held).toEqual([]);
    expect(said.shown).toEqual([]);
  });

  it("is drawn at 150 dots an inch where its author allows only a low quality", async () => {
    const { deps, said } = window_("low");
    const done = await printPdf("a".repeat(64), [A4], deps);
    expect(said.drawn.map((d) => d.dpi)).toEqual([150]);
    expect(done.dpi).toEqual([150]);
    expect(LOW_DPI).toBe(150);
  });
});

describe("the dots an inch a page is printed at", () => {
  it("are the resolution asked for a page of an ordinary size, whichever way it lies", () => {
    expect(printDpi("full", A4)).toBe(300);
    expect(printDpi("full", [842, 595])).toBe(300);
    // (A3 at 300 dots an inch: 4961 dots, within what is drawn at once)
    expect(printDpi("full", [842, 1191])).toBe(300);
    expect(printDpi("low", A4)).toBe(150);
  });

  it("are lowered for a page so large that a side would be more than is drawn at once, and no more than that", () => {
    // (A0, 2384 by 3370 points: 300 dots would be 14042 along it)
    const a0 = printDpi("full", [2384, 3370]);
    expect(a0).toBeLessThan(300);
    expect(Math.ceil((3370 * a0) / 72)).toBeLessThanOrEqual(8192);
    expect(Math.ceil((3370 * a0) / 72)).toBeGreaterThan(8000);
    // (the side that is longer decides, whichever it is)
    expect(printDpi("full", [3370, 2384])).toBe(a0);
    // (the page of the largest size at 300 dots a side: 1966 points)
    expect(printDpi("full", [1966, 100])).toBeCloseTo(300, 0);
    expect(printDpi("full", [1967, 100])).toBeLessThan(300);
  });
});

describe("the print document", () => {
  it("lets the window's own html and body grow to hold every picture, as the app's are the window's height with the rest cut off", () => {
    expect(PRINT_CSS).toMatch(/@media print[\s\S]*html, body \{[^}]*height: auto !important;[^}]*overflow: visible !important;/);
    expect(PRINT_CSS).toMatch(/#meno-print \{ display: block; position: static; \}/);
  });

  it("gives each size a PDF has its own named page of that paper size in points, and no rule where there is no page", () => {
    const css = pageSizeCss([[612, 792], [595.28, 841.89], [612, 792]]);
    expect(css).toContain("@page p612x792 { size: 612pt 792pt; margin: 0; }");
    expect(css).toContain("#meno-print img.p612x792 { page: p612x792; }");
    expect(css).toContain("@page p595x842 { size: 595pt 842pt; margin: 0; }");
    expect(css.match(/@page p612x792/g)).toHaveLength(1);
    expect(pageSizeCss([])).toBe("");
  });

  it("is hidden but for the printer, and breaks each picture on to a page of its own", () => {
    expect(PRINT_CSS).toMatch(/#meno-print \{ display: none; \}/);
    expect(PRINT_CSS).toMatch(/@media print[\s\S]*body > \*:not\(#meno-print\) \{ display: none !important; \}/);
    expect(PRINT_CSS).toMatch(/#meno-print img \{[^}]*break-after: page;/);
  });
});

describe("Print, as the command says it", () => {
  it("says nothing where it printed, and its words where it could not", async () => {
    expect(await printed("a".repeat(64), [A4], window_("full").deps)).toBeNull();
    expect(await printed("b".repeat(64), [A4], window_("no").deps)).toBe("Its author does not allow printing.");
    expect(await printed("c".repeat(64), [A4, A4], window_("full", { draw: 1 }).deps)).toBe("Printing failed: a page could not be drawn");
  });

  it("is asked for a PDF once while it is being printed: a second press waits for nothing and prints nothing", async () => {
    const first = window_("full");
    let release: () => void = () => {};
    const slow: PrintDeps = { ...first.deps, show: (_urls, _sizes) => new Promise<void>((done) => (release = done)) };
    const sha = "d".repeat(64);
    const pending = printed(sha, [A4], slow);
    // (let the first reach its dialog)
    await new Promise((r) => setTimeout(r, 0));
    const again = window_("full");
    expect(await printed(sha, [A4], again.deps)).toBeNull();
    expect(again.said.drawn).toEqual([]);
    release();
    expect(await pending).toBeNull();
    // (and once it is done, a PDF can be printed again)
    const later = window_("full");
    expect(await printed(sha, [A4], later.deps)).toBeNull();
    expect(later.said.drawn).toHaveLength(1);
  });
});

/** A window of just what the print document needs: elements that remember what is put in them, the page's body, the window's events. */
function pageWindow(decode: () => Promise<void> = async () => {}) {
  type El = { tag: string; id: string; src: string; className: string; children: El[]; removed: boolean; textContent: string; append: (...e: El[]) => void; remove: () => void; decode: () => Promise<void>; alt: string };
  const make = (tag: string): El => {
    const el: El = { tag, id: "", src: "", className: "", alt: "", textContent: "", children: [], removed: false, append: (...e) => el.children.push(...e), remove: () => void (el.removed = true), decode };
    return el;
  };
  const body = make("body");
  const listeners = new Map<string, () => void>();
  const revoked: string[] = [];
  vi.stubGlobal("document", { createElement: make, body });
  vi.stubGlobal("window", {
    addEventListener: (name: string, f: () => void) => listeners.set(name, f),
    removeEventListener: (name: string) => listeners.delete(name),
    setTimeout: (f: () => void, ms: number) => globalThis.setTimeout(f, ms),
    clearTimeout: (t: number) => globalThis.clearTimeout(t),
  });
  vi.stubGlobal("URL", { revokeObjectURL: (u: string) => revoked.push(u) });
  const sheets = () => body.children.filter((c) => c.id === "meno-print" && !c.removed);
  return { sheets, revoked, listeners, body, afterprint: () => listeners.get("afterprint")?.() };
}

describe("The window's own print dialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("is asked of the window by the command that prints it", async () => {
    invoked.calls.length = 0;
    await askWindowToPrint();
    expect(invoked.calls).toEqual([["pdf_print_window", undefined]]);
  });

  it("is asked for once the pictures are in the page, and they stay until the window has printed", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    const asked: number[] = [];
    await showToPrinter(["blob:a", "blob:b"], [A4, A4], async () => void asked.push(w.sheets().length));
    // (the sheet was in the page, with a picture each, when the dialog was asked)
    expect(asked).toEqual([1]);
    expect(w.sheets()[0].children.filter((c) => c.tag === "img").map((c) => c.src)).toEqual(["blob:a", "blob:b"]);
    expect(w.sheets()[0].children.filter((c) => c.tag === "img").map((c) => c.className)).toEqual(["p595x842", "p595x842"]);
    w.afterprint();
    expect(w.sheets()).toHaveLength(0);
  });

  it("goes on after the call returns: the pictures are held, not let go of, while the dialog may draw from them", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a"], [A4], async () => {});
    expect(w.sheets()).toHaveLength(1);
    expect(w.revoked).toEqual([]);
  });

  it("is taken away when the next print puts its own in the page", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a"], [A4], async () => {});
    await showToPrinter(["blob:b"], [A4], async () => {});
    expect(w.sheets()).toHaveLength(1);
    expect(w.sheets()[0].children.find((c) => c.tag === "img")?.src).toBe("blob:b");
    w.afterprint();
    expect(w.sheets()).toHaveLength(0);
  });

  it("leaves nothing in the page where the dialog could not be asked for", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await expect(showToPrinter(["blob:a"], [A4], async () => Promise.reject(new Error("no dialog")))).rejects.toThrow("no dialog");
    expect(w.sheets()).toHaveLength(0);
  });
});

describe("The pictures kept for the dialog", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("are let go of at once where no print document is on the window", () => {
    const w = pageWindow();
    releasePicture("blob:x");
    expect(w.revoked).toEqual(["blob:x"]);
  });

  it("are held while the print document is on the window, and let go of when the window has printed", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a", "blob:b"], [A4, A4], async () => {});
    releasePicture("blob:a");
    releasePicture("blob:b");
    expect(w.revoked).toEqual([]);
    w.afterprint();
    expect(w.revoked).toEqual(["blob:a", "blob:b"]);
    // (and a window that says it again lets go of nothing twice)
    w.afterprint();
    expect(w.revoked).toEqual(["blob:a", "blob:b"]);
  });

  it("are let go of, with the print document, when the next print takes it away", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a"], [A4], async () => {});
    releasePicture("blob:a");
    await showToPrinter(["blob:b"], [A4], async () => {});
    expect(w.revoked).toEqual(["blob:a"]);
    expect(w.sheets()).toHaveLength(1);
  });

  it("are let go of, with the print document, after a long wait for a window that never says it has printed", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a"], [A4], async () => {});
    releasePicture("blob:a");
    vi.advanceTimersByTime(MOST_WAIT_MS - 1);
    expect(w.sheets()).toHaveLength(1);
    expect(w.revoked).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(w.sheets()).toHaveLength(0);
    expect(w.revoked).toEqual(["blob:a"]);
  });

  it("leave nothing behind once let go of: no listener for the window's word, no timer waiting", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a"], [A4], async () => {});
    expect(w.listeners.has("afterprint")).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    w.afterprint();
    expect(w.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("are let go of at once where the dialog could not be asked for, with the print document", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await expect(showToPrinter(["blob:a"], [A4], async () => Promise.reject(new Error("no dialog")))).rejects.toThrow();
    releasePicture("blob:a");
    expect(w.revoked).toEqual(["blob:a"]);
    expect(w.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("are held by an address from a PNG", () => {
    const made: Blob[] = [];
    vi.stubGlobal("URL", { createObjectURL: (b: Blob) => (made.push(b), `blob:${made.length}`) });
    expect(holdPicture(new Uint8Array([1, 2]))).toBe("blob:1");
    expect(made[0].type).toBe("image/png");
    expect(made[0].size).toBe(2);
  });
});

describe("The print document as the window has it", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("holds the print rules and the pages' sizes, and each picture with no words of its own", async () => {
    vi.useFakeTimers();
    const w = pageWindow();
    await showToPrinter(["blob:a", "blob:b"], [A4, [842, 595]], async () => {});
    const sheet = w.sheets()[0];
    expect(sheet.children[0].tag).toBe("style");
    expect(sheet.children[0].textContent).toBe(PRINT_CSS + pageSizeCss([A4, [842, 595]]));
    expect(sheet.children.filter((c) => c.tag === "img").map((c) => c.alt)).toEqual(["", ""]);
    expect(sheet.children.filter((c) => c.tag === "img").map((c) => c.className)).toEqual(["p595x842", "p842x595"]);
  });

  it("is asked of the window only once every picture has been decoded", async () => {
    vi.useFakeTimers();
    let decoded: () => void = () => {};
    pageWindow(() => new Promise<void>((done) => (decoded = done)));
    const order: string[] = [];
    const pending = showToPrinter(["blob:a"], [A4], async () => void order.push("asked"));
    await Promise.resolve();
    expect(order).toEqual([]);
    decoded();
    await pending;
    expect(order).toEqual(["asked"]);
  });

  it("is asked of the window even where a picture could not be decoded", async () => {
    vi.useFakeTimers();
    pageWindow(() => Promise.reject(new Error("no picture")));
    const order: string[] = [];
    await showToPrinter(["blob:a"], [A4], async () => void order.push("asked"));
    expect(order).toEqual(["asked"]);
  });

  it("fits a picture to the paper's width and no more than its height, and lets the window's own height go", () => {
    expect(PRINT_CSS).toMatch(/#meno-print img \{[^}]*width: 100%;[^}]*height: auto;[^}]*max-height: 100vh;/);
    expect(PRINT_CSS).toMatch(/html, body \{[^}]*min-height: 0 !important;/);
  });
});

describe("What the author allows, as the column asks it", () => {
  const sha = (c: string) => c.repeat(64);

  it("is asked of the reader once for each PDF, and known after", async () => {
    invoked.calls.length = 0;
    invoked.answers.pdf_printing = "low";
    expect(printingKnown(sha("e"))).toBeUndefined();
    expect(await learnPrinting(sha("e"))).toBe("low");
    expect(await learnPrinting(sha("e"))).toBe("low");
    expect(printingKnown(sha("e"))).toBe("low");
    expect(invoked.calls).toEqual([["pdf_printing", { sha: sha("e") }]]);
  });

  it("is said to a watcher once it is found, and not asked again where it is known", async () => {
    invoked.answers.pdf_printing = "no";
    invoked.calls.length = 0;
    let told = 0;
    watchPrinting(sha("f"), () => told++);
    await new Promise((r) => setTimeout(r, 0));
    expect(told).toBe(1);
    expect(printingKnown(sha("f"))).toBe("no");
    watchPrinting(sha("f"), () => told++);
    await new Promise((r) => setTimeout(r, 0));
    expect(told).toBe(1);
    expect(invoked.calls).toHaveLength(1);
  });

  it("is not said to a watcher that has stopped", async () => {
    invoked.answers.pdf_printing = "full";
    let told = 0;
    watchPrinting(sha("g"), () => told++)();
    await new Promise((r) => setTimeout(r, 0));
    expect(told).toBe(0);
  });
});

describe("The Print button's tip", () => {
  it("says what the button does, and where the author does not allow printing, why it does not", () => {
    expect(printTip("full", "Cmd+P")).toBe("Print… (Cmd+P)");
    expect(printTip("low", "Cmd+P")).toBe("Print… (Cmd+P)");
    expect(printTip(undefined, "Cmd+P")).toBe("Print… (Cmd+P)");
    expect(printTip("no", "Cmd+P")).toBe("Its author does not allow printing.");
  });
});

describe("A print frame's page as the window has it", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** A window whose elements hold what is put in them as markup, and an image for each `<image>` in it, loaded when `load` is called. */
  function markupWindow() {
    type Img = { listeners: Map<string, () => void>; addEventListener: (name: string, f: () => void) => void };
    type El = { tag: string; id: string; className: string; textContent: string; innerHTML: string; children: El[]; removed: boolean; images: Img[]; append: (...e: El[]) => void; remove: () => void; querySelectorAll: (q: string) => Img[] };
    const make = (tag: string): El => {
      const el: El = {
        tag,
        id: "",
        className: "",
        textContent: "",
        innerHTML: "",
        children: [],
        removed: false,
        images: [],
        append: (...e) => el.children.push(...e),
        remove: () => void (el.removed = true),
        querySelectorAll: () => {
          if (!el.images.length)
            el.images = [...el.innerHTML.matchAll(/<image /g)].map(() => {
              const listeners = new Map<string, () => void>();
              return { listeners, addEventListener: (name: string, f: () => void) => void listeners.set(name, f) };
            });
          return el.images;
        },
      };
      return el;
    };
    const body = make("body");
    vi.stubGlobal("document", { createElement: make, body });
    vi.stubGlobal("window", {
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout: (f: () => void, ms: number) => globalThis.setTimeout(f, ms),
      clearTimeout: (t: number) => globalThis.clearTimeout(t),
    });
    vi.stubGlobal("URL", { revokeObjectURL: () => {} });
    const sheet = () => body.children.find((c) => c.id === "meno-print" && !c.removed);
    return { sheet };
  }

  const A4_PT: [number, number] = [595.2756, 841.8898];

  it("is its SVG alone, on a paper of the frame's size to the hundredth of a point with no margins, and the dialog asked to open on that paper", async () => {
    vi.useFakeTimers();
    const w = markupWindow();
    const asked: (readonly [number, number])[] = [];
    await showPageToPrinter(`<svg class="meno-paper"></svg>`, A4_PT, async (paper) => void asked.push(paper));
    expect(asked).toEqual([A4_PT]);
    const sheet = w.sheet()!;
    expect(sheet.children[0].textContent).toBe(PAGE_CSS + paperCss(A4_PT));
    expect(paperCss(A4_PT)).toContain("@page { size: 595.28pt 841.89pt; margin: 0; }");
    // (the page's box as high as the paper is for its width, less a pixel: no empty page after it)
    expect(paperCss(A4_PT)).toContain("#meno-print .meno-page { padding-bottom: calc(141.4286% - 1px); }");
    expect(paperCss([841.8898, 595.2756])).toContain("padding-bottom: calc(70.7071% - 1px)");
    expect(sheet.children[1].className).toBe("meno-page");
    expect(sheet.children[1].innerHTML).toBe(`<svg class="meno-paper"></svg>`);
    // (as wide as the paper, as high as its width makes it - never made smaller - in a box that cuts what is past it)
    expect(PAGE_CSS).toMatch(/\.meno-page \{[^}]*overflow: hidden;[^}]*height: 0;/);
    expect(PAGE_CSS).toMatch(/\.meno-page svg \{[^}]*position: absolute;[^}]*width: 100%; height: auto; \}/);
  });

  it("is asked of the window only once each image on it has loaded - or failed", async () => {
    vi.useFakeTimers();
    const w = markupWindow();
    const order: string[] = [];
    const pending = showPageToPrinter(`<svg><image href="blob:a"/><image href="blob:b"/></svg>`, A4_PT, async () => void order.push("asked"));
    await Promise.resolve();
    const images = w.sheet()!.children[1].images;
    expect(images).toHaveLength(2);
    images[0].listeners.get("load")!();
    await Promise.resolve();
    expect(order).toEqual([]);
    images[1].listeners.get("error")!();
    await pending;
    expect(order).toEqual(["asked"]);
  });

  it("asks the window for its dialog on the frame's paper, in points", async () => {
    invoked.calls.length = 0;
    await askWindowToPrint([612, 792]);
    expect(invoked.calls).toEqual([["pdf_print_window", { paper: [612, 792] }]]);
  });
});
