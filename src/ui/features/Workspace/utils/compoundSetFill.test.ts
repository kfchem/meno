/**
 * A PDF's compounds as a set, filled as the PDF is read (docs/PDF.md, *A PDF's compounds as a set*): a page that could not be read is
 * gone through again when the set is asked for again, and the set's head says the PDF is being read only while it is.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Box } from "../../../../lib/pdf/figures";
import type { Model } from "../store/types";
import type { CompoundLabel } from "./pageStructures";
import type { PageLabels } from "./compoundIndex";

// (the PDF's pages as the column reads them, played here: each page's figures and numbers - or none, a page that could not be read)
let readPage: PageLabels = async () => [];
// (each numbered structure as its figure was read, by page and key)
const structures = new Map<string, { read: { model: Model }; box: Box }>();
vi.mock("./pdfStructures", () => ({
  pdfPageLabels: () => (page: number) => readPage(page),
  pickedStructure: (_sha: string, at: { page: number; key: string }) => structures.get(`${at.page}:${at.key}`) ?? null,
  structuresKept: (_sha: string, page: number) => [...structures].filter(([k]) => k.startsWith(`${page}:`)).map(([k, s]) => ({ ...s, key: k.slice(k.indexOf(":") + 1) })),
}));
// (no identity worked out: each drawing a row of its own, by where it is drawn)
vi.mock("../chem/identityOff", async (real) => ({ ...(await real<object>()), identitiesAsked: () => Promise.resolve([]), identityKnown: () => undefined }));
vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));

const { connectStoreToDocument, documentOf, storeOf } = await import("../store");
const { createWorkspaceDocument } = await import("../document");
const { compoundsAsSet, compoundsGoOn, forgetCompoundFills } = await import("./compoundSetFill");
const { fillCutShort, fillOf, fillPictures, fillWide, fillReading, fillStopped, useCompoundFills } = await import("./compoundFills");
const { forgetIndex, indexGoing, indexLeft, labelsRead, stopIndex, wideRead } = await import("./compoundIndex");
const { heard, scrolled } = await import("../components/pressHeld");
const { workspaceOpened, workspaceShut } = await import("./pdfsOpen");

const SHA = "e".repeat(64);
const A4: [number, number] = [595, 842];
const FIGURE: Box = [100, 100, 300, 250];
/** Ethanol, drawn about naught. */
const ethanol = (): Model => ({
  atoms: [
    { id: 1, el: "C", x: -1, y: 0, r: 0.3 },
    { id: 2, el: "C", x: 0, y: 0.5, r: 0.3 },
    { id: 3, el: "O", x: 1, y: 0, r: 0.3 },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
});
/** A structure numbered `label`, drawn in a figure of page `page` as its `key`. */
function drawn(page: number, label: string, key = "0:0"): CompoundLabel {
  unnumbered(page, key);
  return { label, key, box: [150, 200, 160, 210] };
}
/** A structure drawn with no number in a figure of page `page`, as its `key`. */
function unnumbered(page: number, key: string): void {
  const k = Number(key.split(":")[1]);
  structures.set(`${page}:${key}`, { read: { model: ethanol() }, box: [120 + 100 * k, 120, 200 + 100 * k, 180] });
}

/** A workspace with a three-page PDF in it. */
function workspace() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  store.getState().addPdfs([{ name: "paper.pdf", sha256: SHA, pages: [A4, A4, A4] }], { x: 0, y: 0 });
  const pdf = store.getState().pdfs[0].id;
  const rows = (id: number) => (documentOf(store)!.getState().sets ?? []).find((b) => b.id === id)?.members?.length ?? 0;
  const fill = (id: number) => fillOf(useCompoundFills.getState().fills, documentOf(store), id)!;
  return { store, pdf, rows, fill };
}

afterEach(() => {
  forgetCompoundFills();
  forgetIndex(SHA);
  structures.clear();
});

describe("a PDF's compounds as a set, filled as it is read", () => {
  it("brings each page's compounds into view eased, as a structure put down, and they leave so with the set", async () => {
    readPage = async (p) => [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    const { store, pdf, rows, fill } = workspace();
    const unmarked: number[] = [];
    store.subscribe((s) => {
      for (const a of s.model.atoms) if (s.appeared[a.id] == null) unmarked.push(a.id);
    });
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(rows(id)).toBe(3));
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    const ids = store.getState().model.atoms.map((a) => a.id);
    expect(ids).toHaveLength(9);
    expect(unmarked).toEqual([]);
    documentOf(store)!.undo();
    expect(store.getState().model.atoms).toEqual([]);
    expect(store.getState().leaving.flatMap((l) => l.atoms.map((a) => a.id)).sort((a, b) => a - b)).toEqual([...ids].sort((a, b) => a - b));
  });

  it("is shown beside its table as it gets wider with what is put in it - till the chemist presses or scrolls", async () => {
    // (three to a page, side by side; read once let go on)
    const threes = async (p: number) => [{ figure: FIGURE, labels: [0, 1, 2].map((k) => drawn(p, String(3 * p + k + 1), `0:${k}`)) }];
    for (const act of [null, () => heard({ type: "pointerdown" }), scrolled]) {
      let on = () => {};
      const letOn = new Promise<void>((go) => (on = go));
      readPage = (p) => letOn.then(() => threes(p));
      const { store, pdf, rows, fill } = workspace();
      const id = compoundsAsSet(store, pdf)!;
      const set = () => documentOf(store)!.getState().sets!.find((b) => b.id === id)!;
      const [made, was] = [store.getState().showRequest!, set()];
      expect([made.box.x0, made.box.x1]).toEqual([was.x0, was.x1]);
      act?.();
      on();
      await vi.waitFor(() => expect(fill(id).reading).toBe(false));
      expect(rows(id)).toBe(9);
      expect(set().x1 - set().x0).toBeGreaterThan(was.x1 - was.x0 + 1);
      const now = store.getState().showRequest!;
      if (act) expect(now).toBe(made);
      else {
        // (all its width, its top, and no more of it than it is wide)
        expect([now.box.x0, now.box.x1, now.box.y1]).toEqual([set().x0, set().x1, set().y1]);
        expect(now.box.y0).toBeGreaterThanOrEqual(set().y1 - (set().x1 - set().x0));
      }
      heard({ type: "pointerup", buttons: 0 });
      forgetCompoundFills();
      forgetIndex(SHA);
      structures.clear();
    }
  });

  it("says a drawing as wide as its page that a page's reading left out, once that page has been gone through", async () => {
    readPage = async (p) => {
      if (p === 1) wideRead(SHA, p, 1);
      return [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    };
    const { store, pdf, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    expect(fill(id).wide).toEqual([1]);
  });

  it("stopped: keeps the compounds it has, says so and waits for nothing, begins again by itself never, and goes on from there when asked", async () => {
    const begun: number[] = [];
    const waits: (() => void)[] = [];
    readPage = async (p) => {
      begun.push(p);
      await new Promise<void>((go) => waits.push(go));
      return [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    };
    const turn = async (n: number) => {
      await vi.waitFor(() => expect(begun).toHaveLength(n));
      waits[n - 1]();
    };
    const { store, pdf, rows, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await turn(1);
    await vi.waitFor(() => expect(begun).toEqual([0, 1]));
    stopIndex(SHA);
    // (said at once; the page under way is read still, and its compound kept)
    await vi.waitFor(() => expect(fill(id)).toMatchObject({ reading: false, stopped: true }));
    await turn(2);
    await vi.waitFor(() => expect(rows(id)).toBe(2));
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
    await vi.waitFor(() => expect(fillStopped(fill(id))).toBe("analysis stopped at 66 %"));
    expect(fillReading(fill(id))).toBeNull();
    expect(begun).toEqual([0, 1]);
    // (the table's Go on: the page left alone)
    compoundsGoOn(store, id);
    await turn(3);
    await vi.waitFor(() => expect(rows(id)).toBe(3));
    await vi.waitFor(() => expect(fill(id)).toMatchObject({ read: 3, reading: false }));
    expect(fillStopped(fill(id))).toBeNull();
    expect(begun).toEqual([0, 1, 2]);
  });

  it("its PDF deleted from the page: keeps the compounds it has and says how far it had come, with nothing to press; that undone, goes on from there and fills to the end", async () => {
    const begun: number[] = [];
    const waits: (() => void)[] = [];
    readPage = async (p) => {
      begun.push(p);
      await new Promise<void>((go) => waits.push(go));
      return [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    };
    const { store, pdf, rows, fill } = workspace();
    const doc = documentOf(store)!;
    workspaceOpened(doc);
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(begun).toEqual([0]));
    waits[0]();
    await vi.waitFor(() => expect([rows(id), begun]).toEqual([1, [0, 1]]));
    store.getState().removePdf(pdf);
    await vi.waitFor(() => expect(fillCutShort(fill(id))).toBe("the PDF no longer on the page, analyzed to 33 %"));
    expect([fillReading(fill(id)), fillStopped(fill(id))]).toEqual([null, null]);
    waits[1]();
    await vi.waitFor(() => expect([rows(id), indexGoing(SHA), begun]).toEqual([2, false, [0, 1]]));
    await vi.waitFor(() => expect(fillCutShort(fill(id))).toBe("the PDF no longer on the page, analyzed to 66 %"));
    // (the last step the chemist made, the PDF's deletion: what was found since is no step)
    doc.undo();
    await vi.waitFor(() => expect(begun).toEqual([0, 1, 2]));
    await vi.waitFor(() => expect([fillCutShort(fill(id)), fillReading(fill(id))]).toEqual([null, "analyzing the PDF, 66 %"]));
    waits[2]();
    await vi.waitFor(() => expect([rows(id), fill(id).reading]).toEqual([3, false]));
    workspaceShut(doc);
  });

  it("its workspace shut: nothing more is put in it, and the next of its PDFs, open in another tab, is not begun for it", async () => {
    const SI = "d".repeat(64);
    const begun: number[] = [];
    const waits: (() => void)[] = [];
    readPage = async (p) => {
      begun.push(p);
      await new Promise<void>((go) => waits.push(go));
      return [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    };
    const [{ store, pdf, rows }, other] = [workspace(), workspace()];
    const [doc, its] = [documentOf(store)!, documentOf(other.store)!];
    for (const s of [store, other.store]) s.getState().addPdfs([{ name: "SI.pdf", sha256: SI, pages: [A4] }], { x: 900, y: 0 });
    other.store.getState().removePdf(other.pdf);
    for (const d of [doc, its]) workspaceOpened(d);
    const id = compoundsAsSet(store, [pdf, store.getState().pdfs[1].id])!;
    await vi.waitFor(() => expect(begun).toEqual([0]));
    workspaceShut(doc);
    await vi.waitFor(() => expect(indexLeft(SHA)).toBe(true));
    waits[0]();
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
    await new Promise((done) => setTimeout(done, 20));
    expect([begun, indexGoing(SI), indexLeft(SI), rows(id), fillOf(useCompoundFills.getState().fills, doc, id)]).toEqual([[0], false, false, 0, undefined]);
    workspaceShut(its);
    forgetIndex(SI);
  });

  it("goes through a page that could not be read again when asked for again, and fills to the end", async () => {
    // (a compound on each page; the second page cannot be read the first time it is gone through)
    const failing = new Set([1]);
    readPage = async (p) => {
      if (failing.delete(p)) return null;
      return [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    };
    const { store, pdf, rows, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    // (its pages being read: said so in its head, from the first)
    expect(fill(id).reading).toBe(true);
    expect(fillReading(fill(id))).toBe("analyzing the PDF, 0 %");
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    // (gone through: the first and the third page's compounds in it, the second page's left - and no reading said, none going on)
    expect(rows(id)).toBe(2);
    expect([fill(id).read, fill(id).of]).toEqual([2, 3]);
    expect(fillReading(fill(id))).toBeNull();
    // (asked for again: the same set, its page left read now, filled to the end)
    expect(compoundsAsSet(store, pdf)).toBe(id);
    await vi.waitFor(() => expect(rows(id)).toBe(3));
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    expect([fill(id).read, fill(id).of]).toEqual([3, 3]);
    expect(fillReading(fill(id))).toBeNull();
  });

  it("gives each entry its lasting id as it comes, as an edit of the chemist's would: the next edit, and an undo, leave it", async () => {
    readPage = async (p) => [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    const { store, pdf, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    const doc = documentOf(store)!;
    const ids = () => doc.getState().sets!.find((b) => b.id === id)!.members!.map((m) => ("structure" in m ? m.record?.id : null));
    const first = ids();
    expect(first).toHaveLength(3);
    for (const x of first) expect(x).toMatch(/^[0-9a-z]+-[0-9a-z]+$/);
    expect(new Set(first).size).toBe(3);
    // (an edit elsewhere on the page settles every set: the same ids)
    store.getState().addAtom(-40, -40, "N");
    expect(ids()).toEqual(first);
    doc.undo();
    expect(ids()).toEqual(first);
  });

  it("fills with a figure read after every page was gone through - a figure the pointer reads - and asked for again, changes nothing", async () => {
    readPage = async (p) => (p === 0 ? [{ figure: FIGURE, labels: [drawn(0, "1")] }] : []);
    const { store, pdf, rows, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    expect(rows(id)).toBe(1);
    // (a figure of the third page read later, its structure numbered 2: into the set as it comes)
    labelsRead(SHA, 2, FIGURE, [drawn(2, "2")]);
    await vi.waitFor(() => expect(rows(id)).toBe(2));
    expect(compoundsAsSet(store, pdf)).toBe(id);
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    expect(rows(id)).toBe(2);
  });

  it("holds its compounds in the PDF's order where an earlier page is read after a later one, in a state undone too", async () => {
    readPage = async (p) => (p === 1 ? [{ figure: FIGURE, labels: [drawn(1, "2")] }] : []);
    const { store, pdf, rows, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    // (an edit elsewhere, so that an undo has a state to go back to)
    documentOf(store)!.edit("words", (d) => ({ ...d, captions: [{ id: 1, x: -50, y: 50, text: "a note" }] }));
    labelsRead(SHA, 0, FIGURE, [drawn(0, "1")]);
    await vi.waitFor(() => expect(rows(id)).toBe(2));
    const numbers = () => documentOf(store)!.getState().sets!.find((b) => b.id === id)!.members!.map((m) => ("structure" in m ? m.record?.sources?.[0].label : undefined));
    expect(numbers()).toEqual(["1", "2"]);
    documentOf(store)!.undo();
    expect(numbers()).toEqual(["1", "2"]);
  });

  it("holds every structure its figures draw, numbered or not - one a figure the pointer reads later, numbering nothing, too", async () => {
    readPage = async (p) => {
      if (p !== 0) return [];
      unnumbered(0, "0:1");
      return [{ figure: FIGURE, labels: [drawn(0, "1")] }];
    };
    const { store, pdf, rows, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    expect(rows(id)).toBe(2);
    // (a figure of the second page read later, numbering nothing: its structure into the set as it comes)
    unnumbered(1, "0:0");
    labelsRead(SHA, 1, FIGURE, [], false);
    await vi.waitFor(() => expect(rows(id)).toBe(3));
    // (a figure that is a picture: its structure not taken, as none of its numbers is)
    unnumbered(2, "0:0");
    labelsRead(SHA, 2, FIGURE, [], true);
    expect(compoundsAsSet(store, pdf)).toBe(id);
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    await new Promise((r) => setTimeout(r, 20));
    expect(rows(id)).toBe(3);
    // (that figure said in its head, by its page)
    expect(fillPictures(fill(id))).toEqual({ said: "1 figure is a picture", pages: "p. 3" });
  });

  it("leaves out what was taken out of it - by the workspace opened again too - and an emptied set, asked for again, is filled anew", async () => {
    readPage = async (p) => [{ figure: FIGURE, labels: [drawn(p, String(p + 1))] }];
    const { store, pdf, rows, fill } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    await vi.waitFor(() => expect(rows(id)).toBe(3));
    const doc = documentOf(store)!;
    const atomsOf = (k: number) => {
      const m = doc.getState().sets!.find((b) => b.id === id)!.members![k];
      return "structure" in m ? m.structure : [];
    };
    // (the second taken out, as Delete takes it)
    store.getState().setSel({ atoms: new Set(atomsOf(1)), bonds: new Set() });
    store.getState().deleteSelection();
    expect(rows(id)).toBe(2);
    // (the session over: nothing of it held but the workspace)
    forgetCompoundFills();
    expect(compoundsAsSet(store, pdf)).toBe(id);
    await vi.waitFor(() => expect(fill(id).reading).toBe(false));
    await new Promise((r) => setTimeout(r, 20));
    expect(rows(id)).toBe(2);
    // (undone, it is back)
    doc.undo();
    expect(rows(id)).toBe(3);
    doc.redo();
    // (the rest taken out: the set stays, empty - asked for again, all of them)
    store.getState().setSel({ atoms: new Set([...atomsOf(0), ...atomsOf(1)]), bonds: new Set() });
    store.getState().deleteSelection();
    expect(rows(id)).toBe(0);
    expect(compoundsAsSet(store, pdf)).toBe(id);
    await vi.waitFor(() => expect(rows(id)).toBe(3));
  });
});

describe("where the set stands as it grows", () => {
  /** Nine compounds, three to a page, read once `on` is called. */
  const held = () => {
    let on = () => {};
    const letOn = new Promise<void>((go) => (on = go));
    readPage = (p) => letOn.then(() => [{ figure: FIGURE, labels: [0, 1, 2].map((k) => drawn(p, String(3 * p + k + 1), `0:${k}`)) }]);
    return () => on();
  };
  const boxed = (atoms: readonly { x: number; y: number }[]) => ({ x0: Math.min(...atoms.map((a) => a.x)), x1: Math.max(...atoms.map((a) => a.x)), y0: Math.min(...atoms.map((a) => a.y)), y1: Math.max(...atoms.map((a) => a.y)) });
  /** A workspace whose set was asked for with nothing by it: where it is put. */
  const alone = () => {
    held();
    const { store, pdf } = workspace();
    const id = compoundsAsSet(store, pdf)!;
    const { x0, x1, y0, y1 } = store.getState().sets.find((b) => b.id === id)!;
    forgetCompoundFills();
    forgetIndex(SHA);
    structures.clear();
    return { x0, x1, y0, y1 };
  };
  /** The set asked for with a structure of the chemist's at (x, y), `then` done, filled: it, where it was put, and that structure's atoms. */
  const filledBy = async (x: number, y: number, then: (w: ReturnType<typeof workspace>, id: number) => void = () => {}) => {
    const on = held();
    const w = workspace();
    w.store.getState().pasteModel({ ...ethanol(), atoms: ethanol().atoms.map((a) => ({ ...a, x: a.x + x, y: a.y + y })) });
    const theirs = w.store.getState().model.atoms;
    const id = compoundsAsSet(w.store, w.pdf)!;
    const set = () => w.store.getState().sets.find((b) => b.id === id)!;
    const put = set();
    then(w, id);
    on();
    await vi.waitFor(() => expect(w.fill(id).reading).toBe(false));
    expect(w.rows(id)).toBe(9);
    const now = w.store.getState().model.atoms;
    const same = theirs.map((a) => now.find((b) => b.id === a.id)!);
    expect(same.map((a) => [a.x, a.y])).toEqual(theirs.map((a) => [a.x, a.y]));
    return { ...w, id, set, put, theirs: boxed(same) };
  };
  const over = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

  it("is put where rows as wide as a set's have room: a structure a little to the right of the PDF is not grown over, nor is the set moved for it", async () => {
    const free = alone();
    const { set, put, theirs } = await filledBy(free.x1 + 4, free.y1 - 1);
    expect(over(set(), theirs)).toBe(false);
    expect(set().x0).toBeCloseTo(put.x0, 6);
    expect(set().y1).toBeCloseTo(put.y1, 6);
  });

  it("goes, with all it holds, to where the whole of it has room once it would grow over a structure under it - the structure stays, and the view goes along", async () => {
    const free = alone();
    const { store, id, set, put, theirs } = await filledBy(free.x0 + 3, free.y0 - 4);
    // (put above it, where it was clear; grown, it is not there any more)
    expect([put.x0, put.y1]).toEqual([free.x0, free.y1]);
    expect(over(set(), theirs)).toBe(false);
    // (what it holds is in it)
    const doc = documentOf(store)!.getState();
    const own = new Set(set().members!.flatMap((m) => ("structure" in m ? m.structure : [])));
    expect(own.size).toBe(27);
    const all = boxed(doc.model.atoms.filter((a) => own.has(a.id)));
    expect(all.x0 >= set().x0 && all.x1 <= set().x1 && all.y0 >= set().y0 && all.y1 <= set().y1).toBe(true);
    const shown = store.getState().showRequest!.box;
    expect([shown.x0, shown.x1, shown.y1]).toEqual([set().x0, set().x1, set().y1]);
    // (one step still: undone, the set is gone and the structure alone is left)
    documentOf(store)!.undo();
    expect(store.getState().sets.find((b) => b.id === id)).toBeUndefined();
    expect(store.getState().model.atoms).toHaveLength(3);
  });

  it("stays where a chemist has moved it to, or once they have named it", async () => {
    const free = alone();
    const moved = await filledBy(free.x0 + 3, free.y0 - 4, ({ store }, id) => store.getState().moveSet(id, 0.5, 0));
    expect(moved.set().x0).toBeCloseTo(moved.put.x0 + 0.5, 6);
    expect(moved.set().y1).toBeCloseTo(moved.put.y1, 6);
    forgetCompoundFills();
    forgetIndex(SHA);
    structures.clear();
    const named = await filledBy(free.x0 + 3, free.y0 - 4, ({ store }, id) => store.getState().renameSet(id, "Mine"));
    expect(named.set().x0).toBeCloseTo(named.put.x0, 6);
    expect(named.set().y1).toBeCloseTo(named.put.y1, 6);
  });
});

describe("what a set's head says of its PDF being analyzed", () => {
  const fill = (read: number, of: number, reading: boolean) => ({ sha256: SHA, pdf: 1, read, past: read, of, reading, unread: [], pictures: [] });
  it("says how much has been analyzed while its pages are gone through, in percent, and nothing once none is - one that could not be read included", () => {
    expect(fillReading(fill(0, 9, true))).toBe("analyzing the PDF, 0 %");
    expect(fillReading(fill(3, 9, true))).toBe("analyzing the PDF, 33 %");
    // (its run ended, a page left that could not be read: not going on)
    expect(fillReading(fill(8, 9, false))).toBeNull();
    expect(fillReading(fill(9, 9, true))).toBeNull();
    expect(fillReading(fill(9, 9, false))).toBeNull();
    expect(fillReading(undefined)).toBeNull();
  });

  it("says how far a PDF taken off the page had been analyzed - of several, the one, by its name, or how many -, and nothing of one undone from the set", () => {
    const part = (name: string, left?: true) => ({ sha256: name, pdf: 1, read: 7, past: 7, of: 20, reading: false, unread: [], pictures: [], name, ...(left ? { left } : {}) });
    expect(fillCutShort({ ...part("a.pdf", true) })).toBe("the PDF no longer on the page, analyzed to 35 %");
    expect(fillCutShort({ ...part("a.pdf"), rest: [part("SI.pdf", true)] })).toBe("SI.pdf no longer on the page, analyzed to 35 %");
    expect(fillCutShort({ ...part("a.pdf", true), rest: [part("SI.pdf", true)] })).toBe("2 PDFs no longer on the page, analyzed in part");
    expect(fillCutShort({ ...part("a.pdf"), rest: [part("SI.pdf", true)] }, ["a.pdf"])).toBeNull();
    expect([fillCutShort(part("a.pdf")), fillCutShort(undefined)]).toEqual([null, null]);
  });

  it("says how many drawings as wide as their page were left out, and on which pages - and nothing where none was", () => {
    expect(fillWide({ ...fill(9, 9, false), wide: [0] })).toEqual({ said: "1 drawing as wide as the page left out", pages: "p. 1" });
    expect(fillWide({ ...fill(9, 9, false), wide: [0, 0, 3] })).toEqual({ said: "3 drawings as wide as the page left out", pages: "p. 1, p. 4" });
    expect(fillWide(fill(9, 9, false))).toBeNull();
  });

  it("says how many of its figures are pictures, and on which pages - and nothing where none is", () => {
    expect(fillPictures({ ...fill(9, 9, false), pictures: [1] })).toEqual({ said: "1 figure is a picture", pages: "p. 2" });
    expect(fillPictures({ ...fill(9, 9, false), pictures: [1, 1, 4] })).toEqual({ said: "3 figures are pictures", pages: "p. 2, p. 5" });
    expect(fillPictures(fill(9, 9, false))).toBeNull();
    expect(fillPictures(undefined)).toBeNull();
  });
});
