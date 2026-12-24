import { describe, expect, it } from "vitest";
import { createDocument } from "../../../../lib/doc";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { onlyJobsSince } from "./flow";

const step = (id: number, ...jobs: string[]) => ({ id, kind: "optimise", running: jobs.length ? { at: 1, input: "k", options: {}, jobs: jobs.map((j) => ({ id: j })) } : undefined });

/** A page saved with one step whose job runs, or with none. */
function saved(...jobs: string[]) {
  const doc = createDocument<WorkspaceDocument>({ ...emptyWorkspaceDocument(), steps: [step(1, ...jobs), step(2)], conversations: [{ id: 5, said: [] }] } as never);
  const since = () => onlyJobsSince(doc.saved(), doc.getState());
  const steps = (...to: ReturnType<typeof step>[]) => doc.amend((d) => ({ ...d, steps: to }) as never, { unsaved: true });
  return { doc, since, steps };
}

describe("what came of a page since it was saved", () => {
  it("is had again as the file is opened, where it is only what its jobs came to", () => {
    const { doc, since, steps } = saved("one", "two");
    steps(step(1, "two"), step(2));
    expect([doc.history().dirty, since()]).toEqual([true, true]);
    steps(step(1), step(2));
    expect(since()).toBe(true);
  });

  it("is not where the page was edited too, before the result or after it - but is again once that is undone", () => {
    const { doc, since, steps } = saved("one");
    doc.edit("draw", (d) => ({ ...d, texts: [] }) as never);
    steps(step(1), step(2));
    expect(since()).toBe(false);
    doc.undo();
    expect(since()).toBe(true);
    doc.edit("draw", (d) => ({ ...d, texts: [] }) as never);
    expect(since()).toBe(false);
  });

  it("is not where a conversation said something more, or another job was begun, which the file does not name", () => {
    const talk = saved("one");
    talk.doc.amend((d) => ({ ...d, conversations: [{ id: 5, said: [{}] }] }) as never, { unsaved: true });
    expect(talk.since()).toBe(false);
    const next = saved("one");
    next.steps(step(1), step(2, "next"));
    expect(next.since()).toBe(false);
  });

  it("is not where anything but the steps and their logs came with it - a PDF's compounds, say -, which its jobs do not bring again", () => {
    const { doc, since } = saved("one");
    doc.amend((d) => ({ ...d, steps: [step(1), step(2)], texts: [{ id: 3, name: "Optimise log", text: "", of: { step: 1 } }] }) as never, { unsaved: true });
    expect(since()).toBe(true);
    doc.amend((d) => ({ ...d, sets: [{ id: 9 }] }) as never, { unsaved: true });
    expect(since()).toBe(false);
  });

  it("is that still where what is no change to be saved came between - and is no job's going on by itself", () => {
    const { doc, since, steps } = saved("one", "two");
    const scrolls = () => doc.amend((d) => ({ ...d, conversations: [{ id: 5, said: [], at: {} }] }) as never);
    steps(step(1, "two"), step(2));
    scrolls();
    steps(step(1), step(2));
    scrolls();
    expect([doc.history().dirty, since()]).toEqual([true, true]);
    doc.amend((d) => ({ ...d, sets: [{ id: 9 }] }) as never, { unsaved: true });
    expect(since()).toBe(false);
  });

  it("is not where the file names no job: nothing would bring it back", () => {
    const { since, steps } = saved();
    steps(step(1), step(3));
    expect(since()).toBe(false);
  });
});
