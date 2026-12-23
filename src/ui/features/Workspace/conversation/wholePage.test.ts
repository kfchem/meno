// A conversation of the whole page has no frame: nothing its model is told, offered or answered says it works inside one - and one that has a frame is told of it as before.
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { NO_ROOM } from "./change";
import { NOT_DRAWN } from "./look";
import { addConversation, updateConversation } from "./ops";
import { scriptedModel } from "./scripted";
import { toolsFor as tableTools } from "./table";
import { NO_SUCH } from "./tools";
import { runTurn, saidToSend, toldFor, scopeOf, toolsFor, WITHHELD, WITHHELD_OF_PAGE, type ModelReply } from "./turn";
import { doesOverPage, refusalOver } from "./wholePage";

/** A page with methanol on it and a conversation that may do all it may be let: of the whole page, or in a frame round it. */
function page(whole: boolean) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({
    ...d,
    model: { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.3 }, { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 as const }] },
    nextId: 30,
  }));
  doc.edit("conversation", (d) => addConversation(d, { x0: -5, y0: -5, x1: 60, y1: 40 }));
  doc.edit("let it propose", (d) => updateConversation(d, 1, { ...(whole ? { wholePage: true } : {}), rights: { propose: true } }));
  const conversation = () => doc.getState().conversations![0];
  const turn = async (replies: readonly ModelReply[]) => {
    const model = scriptedModel(replies as never);
    await runTurn({ doc, calls: store.getState(), id: 1, words: "Go on.", connection: { ...model, pictures: true }, turn: "t1", look: async () => ({ ok: false, why: "not here" }) });
    return model.asked as { told: string; said: unknown; tools: { name: string; does: string }[] }[];
  };
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [s.answer] : []));
  return { doc, store, conversation, turn, answers };
}

/** How a molecule in 3D's own frames are said: frames of nothing else. */
const OF_3D = [/the frame it shows of how many \(frame, frames\)/g, /in that frame/g, /frames chip/g, /which of its frames is shown/g, /in the frame shown/g, /the \\?"frame\\?" it shows/g, /The frame to show, counted from 1 as its chip counts them, of the frames read gives/g];

/** How a set's own frame is said: it is the set's, whatever the conversation sees. */
const OF_A_SET = [/set's frame/g, /a set that a frame grows over/g];

/** Every other "frame" in some words, each with what stands beside it. */
const framesTold = (words: string) => [...OF_3D, ...OF_A_SET].reduce((w, said) => w.replace(said, ""), words).match(/.{0,24}\bframes?\b.{0,24}/g) ?? [];

describe("a conversation of the whole page", () => {
  it("is told nothing of a frame: neither what it is told first, nor any tool it is offered", async () => {
    const [asked] = await page(true).turn([{ text: "." }]);
    expect(asked.told).toContain("this conversation sees the whole page");
    expect(asked.tools.map((t) => t.name)).toEqual(["list", "read", "search", "look", "ask", "put", "change"]);
    expect(framesTold(JSON.stringify([asked.told, asked.tools]))).toEqual([]);
    expect(JSON.stringify(asked.tools)).not.toContain("under its card");
    // (what it is told instead; a molecule's own frames in 3D said still)
    const does = Object.fromEntries(asked.tools.map((t) => [t.name, t.does]));
    expect(does.look).toMatch(/^A picture of what lies on the page, as Export draws it:/);
    expect(does.look).toContain("where the page is crowded");
    expect(does.put).toMatch(/^To add a thing that is not there, on the page and clear of what lies there/);
    expect(does.change).toContain("measured in the frame shown");
  });

  it("loses no other word of a tool's: only the sentences that say what a frame keeps it from", () => {
    const { rights } = page(true).conversation();
    const sentences = (does: string) => does.split(/(?<=\.) (?=[A-Z"])/);
    const gone = tableTools({ rights }, true).flatMap((t) => {
      const kept = new Set(sentences(doesOverPage(t.does)));
      return sentences(t.does).filter((s) => !kept.has(s) && !kept.has(doesOverPage(s)));
    });
    expect(gone.length).toBeGreaterThan(0);
    for (const s of gone) expect(s).toMatch(/^(?:Never out of the frame, nor under its card|Refused, nothing changed, where any(?:thing| of that)\b.* lies outside the frame)/);
  });

  it("in a frame, is told of it word for word as the table has it", async () => {
    const p = page(false);
    const [asked] = await p.turn([{ text: "." }]);
    expect(asked.told).toBe(toldFor(scopeOf(p.conversation())));
    expect(asked.told).toContain("only what lies inside this conversation's frame");
    expect(asked.tools).toEqual(tableTools(p.conversation(), true));
    expect(toolsFor(p.conversation(), true)).toEqual(tableTools(p.conversation(), true));
    expect(framesTold(JSON.stringify(asked.tools)).length).toBeGreaterThan(5);
  });

  it("is answered by the page: a thing that is not there, and one too large to put down", async () => {
    // (50 carbons in a line: longer than the room below a small page)
    const calls = [{ tool: "change", args: { command: "delete", ids: ["arrow:99"] } }, { tool: "put", args: { what: "structure", smiles: "C".repeat(50) } }];
    const [whole, framed] = [page(true), page(false)];
    await whole.turn([{ text: "", calls }, { text: "." }]);
    await framed.turn([{ text: "", calls }, { text: "." }]);
    expect(whole.answers()).toEqual([expect.stringContaining(`${NO_SUCH}. Not on the page: arrow:99`), "There is no room for it below what lies on the page: nothing was put down. Put down something smaller, or ask the person to put it down."]);
    expect(framed.answers()).toEqual([expect.stringContaining(`${NO_SUCH}. Not in the frame: arrow:99`), NO_ROOM]);
    // (a name of the page's that reads as Meno's words do is left as it is)
    expect(refusalOver({ page: true }, 'There is no set called "in the frame"')).toBe('There is no set called "in the frame"');
    expect(NOT_DRAWN).not.toMatch(/frame/);
  }, 30_000);

  it("is told of a thing taken away since that it is on the page no more", async () => {
    for (const whole of [true, false]) {
      const p = page(whole);
      await p.turn([{ text: "", calls: [{ tool: "list" }] }, { text: "." }]);
      p.doc.edit("take it away", (d) => ({ ...d, model: { atoms: [], bonds: [] } }));
      const sent = saidToSend(p.doc.getState(), p.conversation()).flatMap((s) => (s.by === "tool" ? [s.answer] : []));
      expect(sent).toEqual([whole ? WITHHELD_OF_PAGE : WITHHELD]);
    }
    expect(WITHHELD_OF_PAGE).not.toMatch(/frame/);
  });
});
