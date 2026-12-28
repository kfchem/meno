import { describe, expect, it } from "vitest";
import { begunIn, type Begun } from "./begun";
import { createDocument } from "./document";

// What an undo does to something still being made for a document - a paste not laid out yet: it is of that where nothing was done since it
// began, else of what was done, which goes first.

type S = { n: number; ids: number };
const documents = () => createDocument<S>({ n: 0, ids: 0 }, { now: () => 0, onward: { of: (s) => s.ids, to: (s, ids) => ({ ...s, ids }) } });
const step = (doc: ReturnType<typeof documents>, key?: string) => doc.edit("step", (s) => ({ n: s.n + 1, ids: s.ids + 1 }), key ? { coalesceKey: key } : {});
const settled = (doc: ReturnType<typeof documents>) => doc.edit("settle", (s) => ({ ...s, n: s.n + 0.5 }), { joinTop: true, onto: doc.getState() });

describe("something begun", () => {
  it("is what an undo is of while nothing was done since; a bond drawn since goes first, and then it", () => {
    const doc = documents();
    step(doc);
    const b = begunIn(doc);
    expect([b.passedBy(-1), b.passedBy(1)]).toEqual([true, false]);
    step(doc);
    expect([b.passedBy(-1), b.passedBy(-2)]).toEqual([false, true]);
    doc.undo();
    expect(b.passedBy(-1)).toBe(true);
    doc.redo();
    expect(b.passedBy(-1)).toBe(false);
  });

  it("is so on a page nothing was done on yet, and after a file opened there", () => {
    const doc = documents();
    const b = begunIn(doc);
    expect(b.passedBy(-1)).toBe(true);
    step(doc);
    doc.reset({ n: 10, ids: 0 });
    expect(b.passedBy(-1)).toBe(true);
  });

  it("is not where the step it began after was gone on with: that step goes first, whole", () => {
    const doc = documents();
    step(doc, "drag");
    const b = begunIn(doc);
    step(doc, "drag");
    expect(doc.history().undoDepth).toBe(1);
    expect(b.passedBy(-1)).toBe(false);
    doc.undo();
    expect(b.passedBy(-1)).toBe(true);
  });

  it("is where that step only settled, or the document's states were rewritten", () => {
    const doc = documents();
    step(doc);
    const b = begunIn(doc);
    settled(doc);
    doc.amend((s) => ({ ...s, n: -s.n }));
    expect(b.passedBy(-1)).toBe(true);
    step(doc);
    settled(doc);
    expect(b.passedBy(-1)).toBe(false);
  });

  it("agrees, over 2,000 random rounds of every way a history goes, with a count of the steps made since", () => {
    let seed = 7;
    const random = (n: number) => Math.floor(((seed = (seed * 48271) % 2147483647) / 2147483647) * n);
    let passed = 0;
    for (let round = 0; round < 2000; round++) {
      const doc = documents();
      // (the steps now on the page, each whether it was made, gone on with or redone since the thing began)
      let past: { since: boolean; key?: string }[] = [];
      let future: typeof past = [];
      let b: Begun | undefined;
      for (let k = 0; k < 25; k++) {
        const what = random(b ? 8 : 9);
        if (what <= 2) {
          const key = what === 0 ? "drag" : undefined;
          const top = past[past.length - 1];
          step(doc, key);
          if (key && top?.key === key) past[past.length - 1] = { since: !!b, key };
          else past = [...past, { since: !!b, key }];
          future = [];
        } else if (what === 3 && past.length) {
          settled(doc);
          future = [];
        } else if (what === 4) doc.amend((s) => ({ ...s, n: s.n + 0.25 }));
        else if (what === 5 && future.length) {
          doc.redo();
          past = [...past, { ...future[0], since: !!b }];
          future = future.slice(1);
        } else if (what >= 6 && b) {
          const n = 1 + random(3);
          const since = past.filter((s) => s.since).length;
          expect(b.passedBy(-n)).toBe(n > since);
          if (n > since) {
            passed++;
            break;
          }
          doc.travel(-n);
          future = [...past.slice(past.length - n), ...future];
          past = past.slice(0, past.length - n);
        } else if (what >= 6 && past.length && !b) {
          doc.undo();
          future = [past[past.length - 1], ...future];
          past = past.slice(0, -1);
        } else if (what === 8 || (!b && k > 8)) b = begunIn(doc);
        expect(doc.history().undoDepth).toBe(past.length);
      }
      b?.end();
    }
    expect(passed).toBeGreaterThan(500);
  });
});
