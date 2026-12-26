/**
 * What Quick Add's field lays out, waited for (docs/EDITOR-2D.md, *Laid out while you draw*): a SMILES and a name of the dictionary's are
 * said alike once they take longer than a moment, with Stop; Stop, and another text typed, let go of them, the field staying.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAYING_SAID_AFTER_MS } from "./layingOut";
import QuickAdd from "./QuickAdd";

const none = () => {};
const SAID = "Laying out the structure…";
let root: Root;
let host: FakeNode;
beforeEach(() => {
  host = container();
  vi.stubGlobal("HTMLElement", class {});
  Object.defineProperty(FakeNode.prototype, "children", { configurable: true, get: () => [] });
  Object.assign(window, { setInterval, clearInterval });
  root = createRoot(host as unknown as Element);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  delete (FakeNode.prototype as { children?: unknown }).children;
});

type Handlers = { onChange: (e: unknown) => void; onSubmit: (e: unknown) => void; onClick: () => void };
const all = (n: FakeNode): FakeNode[] => [n, ...n.childNodes.flatMap(all)];
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Handlers;
const the = (what: (n: FakeNode) => boolean) => all(host).find(what);
/** What stands there to be read: not what is folding away. */
const read = (n: FakeNode): string => (n.attributes["aria-hidden"] === "true" ? "" : n.nodeType === 3 ? (n.nodeValue ?? "") : n.childNodes.length ? n.childNodes.map(read).join("") : (n.textContent ?? ""));
const pass = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

/** The field, with what each thing asked of it was, and how that comes out. */
async function field() {
  const asked: { how: "smiles" | "named"; text: string; drawing: AbortController; done: () => void; fails: (why: Error) => void }[] = [];
  const ask = (how: "smiles" | "named") => (text: string, drawing: AbortController) => new Promise<void>((done, fails) => void asked.push({ how, text, drawing, done, fails }));
  await act(async () => {
    root.render(<QuickAdd x={400} y={300} within={{ width: 800, height: 600 }} steps={[]} typed onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={ask("smiles")} onNamed={ask("named")} onStep={none} onSaid={none} onGoesOn={none} procedures={[]} onProcedure={none} onClose={none} />);
  });
  const input = () => the((n) => n.nodeName === "INPUT")!;
  return {
    asked,
    type: (text: string) => act(async () => props(input()).onChange({ target: { value: text } })),
    enter: () => act(async () => props(the((n) => n.nodeName === "FORM")!).onSubmit({ preventDefault: none })),
    stop: () => act(async () => props(the((n) => n.nodeName === "BUTTON" && n.textContent === "Stop")!).onClick()),
    holds: () => (input() as unknown as { value: string }).value,
    says: () => read(host),
  };
}

describe.each([
  ["a SMILES", "smiles", "CC(=O)OCC", "CC(=O)OCCC"],
  ["a name of the dictionary's", "named", "DMAP", "DMA"],
] as const)("%s laid out for the field", (_, how, text, next) => {
  it("is said under it, with Stop, once that takes longer than a moment", async () => {
    const f = await field();
    await f.type(text);
    await f.enter();
    expect(f.asked.map((a) => [a.how, a.text])).toEqual([[how, text]]);
    expect(f.says()).not.toContain(SAID);
    await pass(LAYING_SAID_AFTER_MS + 50);
    expect(f.says()).toContain(SAID);
    await act(async () => f.asked[0].done());
    expect(f.says()).not.toContain(SAID);
  });

  it("is let go of by Stop, the text left in the field to be entered again", async () => {
    const f = await field();
    await f.type(text);
    await f.enter();
    await pass(LAYING_SAID_AFTER_MS + 50);
    await f.stop();
    expect([f.asked[0].drawing.signal.aborted, f.holds()]).toEqual([true, text]);
    expect(f.says()).not.toContain(SAID);
    await f.enter();
    expect(f.asked.map((a) => a.text)).toEqual([text, text]);
  });

  it("is let go of by another text typed, which stays there and is what Enter then asks for", async () => {
    vi.spyOn(console, "warn").mockImplementation(none);
    const f = await field();
    await f.type(text);
    await f.enter();
    await pass(LAYING_SAID_AFTER_MS + 50);
    await f.type(next);
    expect(f.says()).not.toContain(SAID);
    expect([f.asked[0].drawing.signal.aborted, f.holds()]).toEqual([true, next]);
    await f.enter();
    expect(f.asked.map((a) => [a.how, a.text])).toEqual([[how, text], [how, next]]);
    // (what the first comes to is nothing to the second, still under way: neither said, nor its end)
    await act(async () => f.asked[0].fails(new Error("It could not be laid out.")));
    await pass(LAYING_SAID_AFTER_MS + 50);
    expect(f.says()).not.toContain("It could not be laid out.");
    expect(f.says()).toContain(SAID);
    expect(f.asked[1].drawing.signal.aborted).toBe(false);
  });

  it("not drawn, says why", async () => {
    vi.spyOn(console, "warn").mockImplementation(none);
    const f = await field();
    await f.type(text);
    await f.enter();
    await act(async () => f.asked[0].fails(new Error("It could not be laid out.")));
    expect(f.says()).toContain("It could not be laid out.");
  });
});
