/**
 * A PDF's compounds as a set, put by a conversation (docs/CONVERSATIONS.md, *A PDF's compounds as a set*), as a person sees it through
 * the page's own path: `put` puts the compounds it names by their numbers as `read` gives them - each the structure its figure was read
 * as, with its sources - as the person's *Compounds as a set* puts them, in one step that waits for Keep or Discard. What lies outside
 * the frame, and what cannot be so, refused in words.
 */
import "../parts/all";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Box } from "../../../../lib/pdf/figures";
import type { CompoundSource, Model } from "../store/types";
import type { CompoundRow } from "../utils/compoundSet";
import type { CompoundLabel } from "../utils/pageStructures";
import type { Said, ToolCall } from "./types";

// (each numbered structure as its figure was read, by page and key; the PDF's pages as the column reads them: each page's figures)
const structures = new Map<string, { read: { model: Model }; box: Box }>();
let pages: { figure: Box; labels: CompoundLabel[] }[][] = [];
// (what reading a page waits on first: nothing, but where a test holds a page back)
let readFirst: (page: number) => Promise<void> = async () => undefined;
vi.mock("../utils/pdfStructures", () => ({
  pdfPageLabels: () => async (page: number) => {
    await readFirst(page);
    return pages[page] ?? [];
  },
  pickedStructure: (_sha: string, at: { page: number; key: string }) => structures.get(`${at.page}:${at.key}`) ?? null,
  structuresKept: (_sha: string, page: number) => [...structures].filter(([k]) => k.startsWith(`${page}:`)).map(([k, s]) => ({ ...s, key: k.slice(k.indexOf(":") + 1) })),
}));
// (no identity worked out: each drawing a row of its own, by where it is drawn)
vi.mock("../chem/identityOff", async (real) => ({ ...(await real<object>()), identitiesAsked: () => Promise.resolve([]), identityKnown: () => undefined }));
vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));

const { createWorkspaceDocument } = await import("../document");
const { connectStoreToDocument, storeOf } = await import("../store");
const { cardRect } = await import("../pageGl/conversationCard");
const { compoundsAsSet, forgetCompoundFills } = await import("../utils/compoundSetFill");
const { fillOf, useCompoundFills } = await import("../utils/compoundFills");
const { forgetIndex, indexGoing, indexPdf, indexProgress, leaveIndex, stopIndex } = await import("../utils/compoundIndex");
const { useNotices } = await import("../../../notices");
const { noteBusy } = await import("../../../../lib/core/calm");
const { setConnectionMaker } = await import("./connections");
const { scriptedModel } = await import("./scripted");
const { callSaid } = await import("./said");
const { NO_SUCH } = await import("./tools");
const { NO_ROOM } = await import("./change");
const { pdfRoom } = await import("../../../../lib/pdf/layout");
const { READING_WAIT_MS, rowsNamed } = await import("./compounds");
const { compoundRowsNow } = await import("../utils/compoundRowsNow");

const SHA = "c".repeat(64);
const A4: [number, number] = [595, 842];
const FIGURE: Box = [100, 100, 500, 250];
/** A chain of `n` carbons, drawn about naught: each compound its own, told apart by its length. */
const chain = (n: number): Model => ({
  atoms: Array.from({ length: n }, (_, i) => ({ id: i + 1, el: "C", x: i * 0.866 - (n - 1) * 0.433, y: i % 2 ? 0.25 : -0.25, r: 0.3 })),
  bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })),
});
/** Structure `k` of the figure on page `page`, numbered `label` - drawn as a chain of `n`, or, `n` none, not read. */
function drawn(page: number, k: number, label: string, n: number | null): CompoundLabel {
  if (n != null) structures.set(`${page}:0:${k}`, { read: { model: chain(n) }, box: [120 + 90 * k, 120, 190 + 90 * k, 180] });
  return { label, key: `0:${k}`, box: [150 + 90 * k, 200, 160 + 90 * k, 210] };
}
/** The PDF's two pages: on the first, 1 (propane), 2 (butane) and 3 (pentane); on the second, 4 (hexane) and 5, whose structure was not read. */
function twoPages() {
  pages = [[{ figure: FIGURE, labels: [drawn(0, 0, "1", 3), drawn(0, 1, "2", 4), drawn(0, 2, "3", 5)] }], [{ figure: FIGURE, labels: [drawn(1, 0, "4", 6), drawn(1, 1, "5", null)] }]];
}
/** Every page of the PDF gone through, as the column goes through them. */
const indexed = () => indexPdf(SHA, 2, async (p) => pages[p] ?? [], (go) => go(), (go) => go());

/** The frame: the PDF, as an icon about naught, and room to its right for a set and the card's room beyond. */
const FRAME = { x0: -10, y0: -40, x1: 90, y1: 10 };

/** A page with the PDF on it, about naught, and a conversation over `frame` that may read and propose. */
function page(frame = FRAME, rights = { read: true, propose: true }) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  store.getState().addPdfs([{ name: "made-up.pdf", sha256: SHA, pages: [A4, A4] }], { x: 0, y: 0 });
  const id = store.getState().addConversation(frame)!;
  store.getState().updateConversation(id, { frame, rights });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const tools = () => conversation().said.filter((x): x is Extract<Said, { by: "tool" }> => x.by === "tool");
  const sets = () => doc.getState().sets ?? [];
  return { doc, store, id, conversation, tools, sets };
}
type Page = ReturnType<typeof page>;

/** The page as a person sees it: all but what was said, and the counters of ids, which a Discard or an undo keeps. */
const pageOf = (p: Page) => Object.fromEntries(Object.entries({ ...p.doc.getState(), conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** The person's set `id` filled, as far as Meno reads it: its filling over. */
async function settled(p: Page, id: number) {
  await vi.waitFor(() => expect(fillOf(useCompoundFills.getState().fills, p.doc, id)?.reading).toBe(false));
  forgetCompoundFills();
}

/** A turn as the person sends one: one reply calling `calls`, then words. */
async function sent(p: Page, ...calls: ToolCall[]) {
  setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }]));
  await p.store.getState().sendToConversation(p.id, "Go.");
}
const put = (numbers: unknown, of: unknown = "pdf:1"): ToolCall => ({ tool: "put", args: { what: "compounds as a set", of, numbers } });
/** Each answer: what was given back, or the refusal in full, as the model reads it. */
const answers = (p: Page) => p.tools().map((t) => t.answer);
/** Each structure a set holds: its atoms' count (the chain's length) and its numbers, in the set's order. */
const held = (p: Page, set: number) =>
  (p.sets().find((b) => b.id === set)?.members ?? []).flatMap((m) => ("structure" in m ? [{ atoms: m.structure.length, numbers: (m.record?.sources ?? []).flatMap((s) => (s.label ? [s.label] : [])) }] : []));

afterEach(() => {
  setConnectionMaker(() => null);
  forgetCompoundFills();
  forgetIndex(SHA);
  structures.clear();
  pages = [];
  readFirst = async () => undefined;
  useNotices.setState({ notices: [] });
});

describe("a PDF's compounds put as a set by a conversation", () => {
  it("puts the compounds read gives by the numbers named - each drawn as read, with its sources - as one step, said on its card", async () => {
    twoPages();
    await indexed();
    const p = page();
    const steps = p.doc.steps().back.length;
    await sent(p, { tool: "read", args: { id: "pdf:1" } }, put(["2", "4"]));
    // (read gives the five numbers; put takes two of them)
    expect((answers(p)[0] as { compounds: { number: string }[] }).compounds.map((c) => c.number)).toEqual(["1", "2", "3", "4", "5"]);
    const set = p.sets()[0];
    expect(p.sets().length).toBe(1);
    expect(set.name).toBe("Compounds of made-up.pdf");
    expect(held(p, set.id)).toEqual([
      { atoms: 4, numbers: ["2"] },
      { atoms: 6, numbers: ["4"] },
    ]);
    const first = Math.min(...(set.members![0] as { structure: number[] }).structure);
    const second = Math.min(...(set.members![1] as { structure: number[] }).structure);
    expect(answers(p)[1]).toEqual({
      set: `set:${set.id}`,
      of: "pdf:1",
      compounds: [
        { structure: `structure:${first}`, numbers: ["2"] },
        { structure: `structure:${second}`, numbers: ["4"] },
      ],
    });
    // (each with where it was read: its figure's page and its number's place)
    const sources = (set.members![1] as { record: { sources: CompoundSource[] } }).record.sources;
    expect(sources).toEqual([{ at: `pdf:${SHA}/2/120,120,190,180`, caption: `pdf:${SHA}/2/150,200,160,210`, label: "4" }]);
    // (one step, the conversation's, its structures lit; said on its card and in the exchange)
    expect(p.doc.steps().back.length).toBe(steps + 1);
    expect(p.doc.steps().back[0].by).toMatch(/^a conversation/);
    expect(p.store.getState().talking[p.id].changes).toBe("Put down 2 structures and added a set, as one undo step.");
    expect(p.store.getState().talking[p.id].lit?.atoms?.length).toBe(10);
    expect(callSaid(put(["2", "4"]))).toBe("Put compounds of a PDF in a set");
    expect(callSaid(put(["2"]))).toBe("Put a compound of a PDF in a set");
  });

  it("puts what the person's Compounds as a set puts: the same set, in the same place, the same structures where they are", async () => {
    // (the person's, every page gone through: every compound the PDF's figures number - all but 5, whose structure was not read)
    twoPages();
    await indexed();
    const person = page();
    // (with no frame there: the person's set keeps out of one, where the conversation's goes into its own - utils/arrivals.test.ts)
    person.store.getState().removeConversation(person.id);
    const made = compoundsAsSet(person.store, person.doc.getState().pdfs![0].id)!;
    await settled(person, made);
    // (the conversation's: each number read gives)
    const p = page();
    await sent(p, put(["1", "2", "3", "4", "5"]));
    expect(p.tools()[0].answer).toMatchObject({ unread: ["5"] });
    const mine = p.sets()[0];
    const theirs = person.sets()[0];
    // (the same, but for the name each structure the conversation puts is given, for it to be told by)
    const unnamed = (b: typeof mine) => ({ ...b, id: 0, members: b.members!.map((m) => ("structure" in m ? { ...m, record: { ...m.record, id: undefined } } : m)) });
    expect(unnamed(mine)).toEqual(unnamed(theirs));
    expect([mine.x0, mine.y1]).toEqual([8.65, 3.125]);
    expect(p.doc.getState().model).toEqual(person.doc.getState().model);
    expect(held(p, mine.id).map((h) => h.atoms)).toEqual([3, 4, 5, 6]);
  });

  it("the page's own call puts the set and its rows as one step - one undo takes both away; no such PDF, or no row, puts nothing", async () => {
    twoPages();
    await indexed();
    const p = page();
    const was = pageOf(p);
    const steps = p.doc.steps().back.length;
    const pdf = p.doc.getState().pdfs![0].id;
    const { rows } = await compoundRowsNow(SHA, 2);
    expect(p.store.getState().putCompounds(pdf, rows.slice(0, 2), { x: 8.65, y: 3.125 })).toBe(p.sets()[0].id);
    expect(p.doc.steps().back.length).toBe(steps + 1);
    expect(held(p, p.sets()[0].id).map((h) => h.atoms)).toEqual([3, 4]);
    p.doc.undo();
    expect(pageOf(p)).toEqual(was);
    expect(p.store.getState().putCompounds(pdf + 1, rows, { x: 8.65, y: 3.125 })).toBeNull();
    expect(p.store.getState().putCompounds(pdf, [], { x: 8.65, y: 3.125 })).toBeNull();
    expect(pageOf(p)).toEqual(was);
  });

  it("Discard takes the set and its structures away; Keep then undo, and redo puts them back", async () => {
    twoPages();
    await indexed();
    const p = page();
    const was = pageOf(p);
    await sent(p, put(["1"]));
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(pageOf(p)).toEqual(was);
    await sent(p, put(["1"]));
    p.store.getState().keepConversationChanges(p.id);
    const kept = pageOf(p);
    p.doc.undo();
    expect(pageOf(p)).toEqual(was);
    p.doc.redo();
    expect(pageOf(p)).toEqual(kept);
  });

  it("puts more into the set of that PDF's compounds there is - below what it holds - and refuses those it holds already", async () => {
    twoPages();
    await indexed();
    const p = page();
    await sent(p, put(["1"]));
    p.store.getState().keepConversationChanges(p.id);
    const id = p.sets()[0].id;
    const top = Math.max(...p.doc.getState().model.atoms.map((a) => a.y));
    await sent(p, put(["3", "1"]));
    expect(p.sets().map((b) => b.id)).toEqual([id]);
    expect(held(p, id)).toEqual([
      { atoms: 3, numbers: ["1"] },
      { atoms: 5, numbers: ["3"] },
    ]);
    expect((answers(p)[1] as { compounds: unknown[] }).compounds).toEqual([{ structure: expect.stringMatching(/^structure:/), numbers: ["3"] }]);
    // (the one put below the one it held)
    const pentane = p.doc.getState().model.atoms.filter((a) => a.id > 3);
    expect(Math.max(...pentane.map((a) => a.y))).toBeLessThan(top);
    // (the card says the set grew, as it says a set made)
    expect(p.store.getState().talking[p.id].changes).toBe("Put down a structure and added a row to a set, as one undo step.");
    p.store.getState().keepConversationChanges(p.id);
    await sent(p, put(["3"]));
    expect(answers(p)[2]).toBe(`Those compounds are in the PDF's set already: nothing was changed. Read the set: {"id": "set:${id}"}`);
  });

  it("puts the set on no PDF as filled, though the room beside its own would hold an empty one - and grows none onto one", async () => {
    twoPages();
    await indexed();
    const boxOf = (b: { x0: number; y0: number; x1: number; y1: number }) => ({ x0: Math.min(b.x0, b.x1), x1: Math.max(b.x0, b.x1), y0: Math.min(b.y0, b.y1), y1: Math.max(b.y0, b.y1) });
    const four = page();
    await sent(four, put(["1", "2", "3", "4"]));
    const there = boxOf(four.sets()[0]);
    // (a page of 7.5 by 15 over the right end of where the four go)
    const pdf = (x: number, y: number) => ({ id: 2, name: "another.pdf", sha256: "d".repeat(64), pages: [[60, 120]] as [number, number][], x, y, page: 0 });
    const off = (p: Page) => {
      const [set, other] = [boxOf(p.sets()[0]), pdfRoom(p.doc.getState().pdfs!.find((x) => x.id === 2)!)];
      return set.x1 <= other.x0 || set.x0 >= other.x1 || set.y1 <= other.y0 || set.y0 >= other.y1;
    };
    const p = page();
    p.doc.reset({ ...p.doc.getState(), pdfs: [...p.doc.getState().pdfs!, pdf(there.x1 + 1, (there.y0 + there.y1) / 2)] });
    await sent(p, put(["1", "2", "3", "4"]));
    expect(p.tools().map((t) => t.ok)).toEqual([true]);
    expect(off(p)).toBe(true);
    // (a set of one, a PDF just under it: no second row)
    const q = page();
    await sent(q, put(["1"]));
    q.store.getState().keepConversationChanges(q.id);
    const one = boxOf(q.sets()[0]);
    q.doc.reset({ ...q.doc.getState(), pdfs: [...q.doc.getState().pdfs!, pdf((one.x0 + one.x1) / 2, one.y0 - 7.6)] });
    await sent(q, put(["3"]));
    expect(answers(q)[1]).toBe(NO_ROOM);
    expect(held(q, q.sets()[0].id)).toEqual([{ atoms: 3, numbers: ["1"] }]);
  });

  it("says the numbers whose structures could not be read, and puts the rest", async () => {
    twoPages();
    await indexed();
    const p = page();
    await sent(p, put(["5", "3"]));
    expect(answers(p)[0]).toMatchObject({ compounds: [{ numbers: ["3"] }], unread: ["5"] });
    expect(held(p, p.sets()[0].id)).toEqual([{ atoms: 5, numbers: ["3"] }]);
  });

  it("goes in the clear room in the frame nearest the PDF where the person's place lies past it", async () => {
    twoPages();
    await indexed();
    // (a frame whose room ends short of the person's place to the PDF's right, its card's room from x 12.35 on: below the PDF is all there is)
    const frame = { x0: -10, y0: -60, x1: 29, y1: 5 };
    expect(cardRect(frame)!.x0).toBeCloseTo(12.35, 6);
    const p = page(frame);
    await sent(p, put(["1", "2"]));
    expect(p.tools()[0].ok).toBe(true);
    const s = p.sets()[0];
    // (below the PDF - its foot at y -6.92 - clear of it by more than a bond, about its middle, and inside the frame's room)
    expect([s.x0, s.x1, s.y0, s.y1].map((v) => Math.round(v * 100) / 100)).toEqual([-3.7, 3.48, -12.3, -9.48]);
  });
});

describe("a PDF's pages read first, as the person's Compounds as a set reads them", () => {
  it("read and put on a PDF none of whose numbers Meno has found yet: its pages read, and the call answered from them", async () => {
    twoPages();
    const p = page();
    expect(indexProgress(SHA)).toBeNull();
    await sent(p, { tool: "read", args: { id: "pdf:1" } });
    const read = answers(p)[0] as { compounds: { number: string }[]; compoundsFrom: string };
    expect(read.compounds.map((c) => c.number)).toEqual(["1", "2", "3", "4", "5"]);
    expect(read.compoundsFrom).toBe("the whole PDF");
    // (every page analyzed: nothing said of it, as of the person's own asking)
    expect(useNotices.getState().notices).toEqual([]);
    // (a put with no read before it reads the pages too)
    forgetIndex(SHA);
    const q = page();
    await sent(q, put(["2", "4"]));
    expect(q.tools()[0].ok).toBe(true);
    expect(held(q, q.sets()[0].id)).toEqual([
      { atoms: 4, numbers: ["2"] },
      { atoms: 6, numbers: ["4"] },
    ]);
  });

  it("a PDF still being read once the call has waited long enough: what is held is given and put, a number not found yet said so", async () => {
    twoPages();
    // (its second page held back until the calls have been answered)
    let release = () => {};
    const held2 = new Promise<void>((go) => (release = go));
    readFirst = (page) => (page === 1 ? held2 : Promise.resolve());
    vi.useFakeTimers();
    try {
      const p = page();
      const going = sent(p, { tool: "read", args: { id: "pdf:1" } }, put(["2"]), put(["4"]));
      // (the read waits 30 seconds for the rest, then answers from what is held)
      await vi.advanceTimersByTimeAsync(29_999);
      expect(p.tools()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(p.tools()).toHaveLength(1);
      for (let k = 0; k < 3; k++) await vi.advanceTimersByTimeAsync(READING_WAIT_MS);
      await going;
      const read = answers(p)[0] as { compounds: { number: string }[]; compoundsFrom: string };
      expect(read.compounds.map((c) => c.number)).toEqual(["1", "2", "3"]);
      expect(read.compoundsFrom).toBe("the figures analyzed so far, the rest of the PDF still being analyzed");
      expect(p.tools()[1].ok).toBe(true);
      expect(answers(p)[2]).toBe('Meno is still analyzing the PDF (50 % so far) and has found no compound numbered "4" in it yet: read it again shortly for the numbers it holds');
      expect(held(p, p.sets()[0].id)).toEqual([{ atoms: 4, numbers: ["2"] }]);
      expect(indexGoing(SHA)).toBe(true);
    } finally {
      release();
      vi.useRealTimers();
    }
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
  });

  it("a PDF whose analysis the person stopped is not begun again by a call: what is held is given, and a number not found said so", async () => {
    twoPages();
    let release = () => {};
    const held1 = new Promise<void>((go) => (release = go));
    readFirst = (page) => (page === 0 ? held1 : Promise.resolve());
    const p = page();
    const going = sent(p, { tool: "read", args: { id: "pdf:1" } }, put(["4"]));
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(true));
    stopIndex(SHA);
    release();
    await going;
    expect((answers(p)[0] as { compoundsFrom: string }).compoundsFrom).toBe("the figures analyzed so far, the person having stopped the analysis of the rest");
    expect(answers(p)[1]).toContain('The person stopped the analysis of the PDF at 50 %, and Meno has found no compound numbered "4"');
    expect([indexGoing(SHA), indexProgress(SHA)?.read]).toEqual([false, 1]);
  });

  it("a PDF deleted from the page while a call waits for it is said not to be there: never that it has no such compound", async () => {
    twoPages();
    let release = () => {};
    const held1 = new Promise<void>((go) => (release = go));
    readFirst = (page) => (page === 0 ? held1 : Promise.resolve());
    const p = page();
    const going = sent(p, put(["4"]));
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(true));
    leaveIndex(SHA);
    release();
    await going;
    expect(answers(p)[0]).toContain("There is no such object");
    expect([indexGoing(SHA), indexProgress(SHA)?.read]).toEqual([false, 1]);
  });

  it("reads while the hands are busy: hurried, as the menu's reading is, it never waits for them to rest", async () => {
    twoPages();
    // (input heard all the while: what waits for the hands to rest waits on)
    noteBusy();
    const busy = setInterval(noteBusy, 50);
    try {
      const p = page();
      await sent(p, put(["4"]));
      expect(p.tools()[0].ok).toBe(true);
      expect(held(p, p.sets()[0].id)).toEqual([{ atoms: 6, numbers: ["4"] }]);
    } finally {
      clearInterval(busy);
    }
  });
});

describe("refused, with why", () => {
  it("what is not a PDF in scope, a number named twice or not held, none read, and the frame with no room", async () => {
    twoPages();
    await indexed();
    const p = page();
    const was = pageOf(p);
    await sent(p, put(["1"], "pdf:9"), put(["1"], "set:1"), put(["1"], "pdf"), put(["1", "1"]), put(["7", "8"]), put(["5"]), put([]), put("1"));
    const form = '{"what": "compounds as a set", "of": "pdf:2", "numbers": ["1", "4a"]}';
    expect(answers(p)).toEqual([
      NO_SUCH,
      `A set of compounds is made of a PDF's compounds. Name the PDF as list names it: ${form}`,
      expect.stringMatching(new RegExp(`: ${form.replace(/[{}[\]"]/g, "\\$&")}$`)),
      `Name each number once: ${form}`,
      'The PDF has no compound numbered "7", "8" as Meno holds its compounds now: it holds such numbers as "1", "2", "3"',
      "None of those compounds' structures could be read from the PDF: nothing was put",
      expect.stringContaining(form),
      expect.stringContaining(form),
    ]);
    expect(pageOf(p)).toEqual(was);
  });

  it("a number not held names the first numbers held in the order read gives them, not the order they were come upon", async () => {
    // (on the first page a figure numbered 3 and 1 in that order, then one above it numbered 12: read gives 12, 1, 3)
    pages = [[{ figure: FIGURE, labels: [drawn(0, 2, "3", 5), drawn(0, 0, "1", 3)] }, { figure: [100, 30, 500, 90], labels: [{ label: "12", key: "1:0", box: [150, 80, 160, 88] }] }], [{ figure: FIGURE, labels: [drawn(1, 0, "4", 6)] }]];
    await indexed();
    const p = page();
    await sent(p, { tool: "read", args: { id: "pdf:1" } }, put(["7"]));
    expect((answers(p)[0] as { compounds: { number: string }[] }).compounds.map((c) => c.number)).toEqual(["12", "1", "3", "4"]);
    expect(answers(p)[1]).toBe('The PDF has no compound numbered "7" as Meno holds its compounds now: it holds such numbers as "12", "1", "3"');
  });

  it("a PDF outside the frame is no such object; the set of its compounds outside it is not reached", async () => {
    twoPages();
    await indexed();
    const p = page({ x0: 20, y0: -40, x1: 120, y1: 10 });
    await sent(p, put(["1"]));
    expect(answers(p)).toEqual([NO_SUCH]);
    // (the set made by the person past the frame's edge, the PDF in it)
    const q = page({ x0: -10, y0: -10, x1: 60, y1: 10 });
    await settled(q, compoundsAsSet(q.store, q.doc.getState().pdfs![0].id)!);
    q.store.getState().moveSet(q.sets()[0].id, 200, 0);
    await sent(q, put(["1"]));
    expect(answers(q)).toEqual(["The set of the PDF's compounds lies outside the frame, and they go in it: ask the person to bring it into the frame"]);
  });

  it("a PDF whose pages Meno has read and found no number on: said so, and nothing is put", async () => {
    pages = [[{ figure: FIGURE, labels: [] }], []];
    const p = page();
    const was = pageOf(p);
    await sent(p, put(["1"]));
    expect(answers(p)).toEqual(['The PDF has no compound numbered "1" as Meno holds its compounds now: Meno found no numbered compound in it']);
    expect(pageOf(p)).toEqual(was);
  });

  it("a PDF outside the frame: nothing of it read for read or put", async () => {
    twoPages();
    const p = page({ x0: 20, y0: -40, x1: 120, y1: 10 });
    await sent(p, { tool: "read", args: { id: "pdf:1" } }, put(["1"]));
    expect(answers(p)).toEqual([NO_SUCH, NO_SUCH]);
    expect(indexProgress(SHA)).toBeNull();
    expect(useNotices.getState().notices).toEqual([]);
  });

  it("a frame with no room left for the set", async () => {
    twoPages();
    await indexed();
    const p = page({ x0: -7, y0: -8, x1: 40, y1: 4 });
    await sent(p, put(["1", "2", "3", "4"]));
    expect(answers(p)).toEqual([NO_ROOM]);
  });

  it("a conversation that may only read", async () => {
    twoPages();
    await indexed();
    const p = page(FRAME, { read: true, propose: false });
    await sent(p, put(["1"]));
    expect(p.tools()[0].ok).toBe(false);
    expect(p.sets()).toEqual([]);
  });
});

describe("the rows of the numbers named", () => {
  const row = (key: string, ...sources: CompoundSource[]): CompoundRow => ({ key, model: chain(2), sources });
  it("a row by a number it is set by, and a family's members its text names by the family's number", () => {
    const rows = [row("a", { at: "x", label: "1" }), row("b", { at: "y", label: "2a", named: "z" }), row("c", { at: "y", label: "2b", named: "w" }), row("d", { at: "v", label: "12" }), row("e", { at: "u" })];
    expect(rowsNamed(rows, ["2"]).map((r) => r.key)).toEqual(["b", "c"]);
    expect(rowsNamed(rows, ["1"]).map((r) => r.key)).toEqual(["a"]);
    expect(rowsNamed(rows, ["2a", "12"]).map((r) => r.key)).toEqual(["b", "d"]);
    // (a member drawn as its own, not named by text, by its own number only)
    expect(rowsNamed([row("f", { at: "t", label: "3a" })], ["3"])).toEqual([]);
  });
});
