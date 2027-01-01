import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useClipboardActions } from "./clipboardActions";
import { LAYING_SAID_AFTER_MS, layingLines, useLayingOut } from "./layingOut";
import { writeClipboard } from "../../../lib/clipboard";
import { layout2D, type LayoutInput } from "../../../lib/layout/engine";
import { holdSteps, takeSteps } from "../../../lib/doc/takeSteps";
import { decidingWaited } from "../../../lib/chem/isomers";
import type { IdentityInput } from "../../../lib/chem/identity";
import { jobsWaiting } from "../../../lib/work/keptWorker";
import { smilesArriving } from "./chem/fromSmiles";
import { OPEN_NOT_TOLD_SAID, withoutStereoOpen } from "./chem/openSaid";
import { recordText } from "./utils/copyPaste";
import { putDownFound } from "./utils/quickAddSmiles";
import { measured } from "../../../testing/timeouts";
import "../../../testing/cleaningThere";
import "../../../testing/exportingThere";

// A SMILES pasted is on the page as soon as it is laid out, whatever is done there meanwhile - other drawings edited or deleted, the page
// wiped - unless an undo takes the paste itself back, or the page is closed; and what stereo it leaves open is said once it is worked out,
// of the drawing as it then is. The hook as the page runs it, the layout and the open places worked out by a stand-in for their workers,
// which answers when the test lets it.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Asked = { id: number; input?: LayoutInput; apart?: LayoutInput; until?: number };
class Held {
  static made: Held[] = [];
  /** The kinds that do not answer until let: their questions wait. */
  static holds = new Set<string>();
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: unknown = null;
  onmessageerror: unknown = null;
  ended = false;
  got: Asked[] = [];
  kind: string;
  constructor(url: URL) {
    this.kind = /([A-Za-z]+)Worker/.exec(url.href)![1];
    Held.made.push(this);
  }
  postMessage(q: Asked): void {
    this.got.push(q);
    if (!Held.holds.has(this.kind)) void this.answer(q);
  }
  async answer(q: Asked): Promise<void> {
    await Promise.resolve();
    const data = this.kind === "deciding" ? { deciding: await decidingWaited(q.input as unknown as IdentityInput, async () => undefined) } : { layout: layout2D((q.apart ?? q.input)!) };
    if (!this.ended) this.onmessage?.({ data: { id: q.id, ok: true, ...data } } as MessageEvent);
  }
  terminate(): void {
    this.ended = true;
  }
  /** The one of a kind that has been asked something and is not let go. */
  static at = (kind: string) => Held.made.find((w) => w.kind === kind && !w.ended && w.got.length)!;
  static asked = (kind: string) => Held.made.filter((w) => w.kind === kind).flatMap((w) => w.got);
}

const unmounts: (() => Promise<void>)[] = [];
beforeEach(() => {
  // (a worker kept from one test to the next is the same one: its questions so far put away)
  Held.made = Held.made.filter((w) => !w.ended);
  for (const w of Held.made) w.got = [];
  Held.holds = new Set();
  vi.stubGlobal("Worker", Held);
});
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
  // (a worker left at what nobody waits for is let go after its moment)
  await vi.waitFor(() => expect(jobsWaiting()).toBe(0), { timeout: 3000 });
  vi.unstubAllGlobals();
});

async function mounted() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  const out: { clip?: ReturnType<typeof useClipboardActions>; laying?: ReturnType<typeof useLayingOut> } = {};
  function Probe() {
    out.laying = useLayingOut();
    out.clip = useClipboardActions(store, (m) => said.push(m), undefined, undefined, out.laying.begun);
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Probe />);
  });
  const close = () => act(async () => void root.unmount());
  unmounts.push(close);
  // (an undo as every path takes it, the page's hold asked first: Workspace)
  holdSteps(doc, (n) => out.clip!.dropPaste(n));
  const undo = (n = 1) => takeSteps(doc, -n);
  const elements = () => store.getState().model.atoms.map((a) => a.el).join("");
  /** Another drawing's step: one atom put down far away. */
  const drawn = (el: string, x = 500) => store.getState().pasteModel({ atoms: [{ id: 1, el, x, y: 500 }], bonds: [] } as never);
  return { doc, store, said, clip: out.clip!, close, undo, elements, drawn, atoms: () => store.getState().model.atoms.length, shown: () => layingLines(out.laying!.shown) };
}
type Page = Awaited<ReturnType<typeof mounted>>;
/** What the layouts asked so far wait for, answered. */
const letLayouts = async () => {
  Held.holds.delete("layout");
  for (const w of Held.made) if (w.kind === "layout" && !w.ended) for (const q of w.got.splice(0)) await w.answer(q);
};
/** `smiles` pasted, its layout held: under way once its layout is asked. */
async function pastingHeld(page: Page, smiles: string, at = { x: 0, y: 0 }) {
  Held.holds.add("layout");
  const before = Held.asked("layout").length;
  await writeClipboard([{ flavor: "text", text: smiles }]);
  const p = pasting(page.clip, at);
  await until(() => Held.asked("layout").length > before);
  return p;
}

/** A SMILES pasted, with one centre it says nothing of: whether it ended, and its end. */
function pasting(clip: ReturnType<typeof useClipboardActions>, at = { x: 0, y: 0 }) {
  const said = { ended: false };
  const end = clip.paste(at).then(() => void (said.ended = true));
  return { said, end };
}
const until = (is: () => boolean) => vi.waitFor(() => expect(is()).toBe(true), { timeout: 3000 });
const OPEN = "CC(O)CCC";

describe("a SMILES pasted", () => {
  it("is on the page before what it leaves open is worked out, and that is said then", { timeout: measured(400) }, async () => {
    Held.holds.add("deciding");
    const { said, clip, atoms } = await mounted();
    await writeClipboard([{ flavor: "text", text: OPEN }]);
    const p = pasting(clip);
    await until(() => atoms() === 6 && Held.asked("deciding").length === 1);
    expect(said).toEqual([]);
    expect(p.said.ended).toBe(false);
    const w = Held.at("deciding");
    await w.answer(w.got[0]);
    await p.end;
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("1");
  });

  it("says that what it leaves open was not worked out where no answer came, and claims nothing", async () => {
    Held.holds.add("deciding");
    const { said, clip, atoms } = await mounted();
    await writeClipboard([{ flavor: "text", text: OPEN }]);
    const p = pasting(clip);
    await until(() => atoms() === 6 && Held.asked("deciding").length === 1);
    const w = Held.at("deciding");
    w.onmessage!({ data: { id: w.got[0].id, ok: false, error: "no answer" } } as MessageEvent);
    await p.end;
    expect(said).toEqual([OPEN_NOT_TOLD_SAID]);
  });

  it("undone or deleted before that is told nothing of it, and the work is dropped", { timeout: measured(1000) }, async () => {
    for (const how of ["wiped", "undone"] as const) {
      for (const w of Held.made) w.got = [];
      Held.holds = new Set(["deciding"]);
      const { store, said, clip, atoms, close, undo } = await mounted();
      await writeClipboard([{ flavor: "text", text: OPEN }]);
      const p = pasting(clip);
      await until(() => atoms() === 6 && Held.asked("deciding").length === 1);
      const w = Held.at("deciding");
      if (how === "wiped") {
        store.getState().selectAll();
        store.getState().deleteSelection();
      } else undo();
      expect(atoms()).toBe(0);
      await p.end;
      expect(said, how).toEqual([]);
      await vi.waitFor(() => expect(jobsWaiting(), how).toBe(0), { timeout: 3000 });
      expect(w.ended, how).toBe(true);
      await close();
    }
  });

  it("back on the page before that - an undo and a redo, a delete undone - is told what it leaves open all the same", { timeout: measured(1500) }, async () => {
    for (const how of ["undone and redone", "deleted and undone"] as const) {
      for (const w of Held.made) w.got = [];
      Held.holds = new Set(["deciding"]);
      const { doc, store, said, clip, atoms, close, undo } = await mounted();
      await writeClipboard([{ flavor: "text", text: OPEN }]);
      const p = pasting(clip);
      await until(() => atoms() === 6 && Held.asked("deciding").length === 1);
      if (how === "undone and redone") undo();
      else {
        store.getState().selectAll();
        store.getState().deleteSelection();
      }
      await p.end;
      expect([atoms(), said]).toEqual([0, []]);
      Held.holds.clear();
      if (how === "undone and redone") doc.redo();
      else undo();
      expect(atoms()).toBe(6);
      await vi.waitFor(() => expect(said, how).toHaveLength(1), { timeout: 3000 });
      expect(said[0]).toContain("1 stereocentre");
      await close();
    }
  });

  it("edited before that is told what it leaves open as it is drawn then, and never what it was", { timeout: measured(1500) }, async () => {
    // (2-pentanol: its centre lost with the O made another C, and kept with it made an N; another drawing's edit is no edit of it)
    for (const [to, words] of [["C", 0], ["N", 1], ["other", 1]] as const) {
      for (const w of Held.made) w.got = [];
      Held.holds = new Set(["deciding"]);
      const { store, said, clip, atoms, close, drawn } = await mounted();
      await writeClipboard([{ flavor: "text", text: "CC(O)CCC" }]);
      const p = pasting(clip);
      await until(() => atoms() === 6 && Held.asked("deciding").length === 1);
      const w = Held.at("deciding");
      const first = w.got[0];
      if (to === "other") drawn("O");
      else {
        const { model } = store.getState();
        store.setState({ model: { ...model, atoms: model.atoms.map((a) => (a.el === "O" ? { ...a, el: to } : a)) } });
      }
      Held.holds.clear();
      if (!w.ended) await w.answer(first);
      await p.end;
      expect(said, to).toHaveLength(words);
      if (words) expect(said[0]).toContain("1 stereocentre");
      await close();
    }
  });
});

describe("a paste still being laid out", () => {
  it("is dropped by an undo asked meanwhile, where nothing was done since: nothing of it is put down, and nothing on the page is undone", async () => {
    const page = await mounted();
    const { said, atoms, undo } = page;
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    await pasting(page.clip).end;
    expect(atoms()).toBe(3);
    const p = await pastingHeld(page, OPEN);
    expect(undo()).toBe("held");
    await p.end;
    expect([atoms(), said]).toEqual([3, []]);
    // (a late answer of it changes nothing)
    await letLayouts();
    expect(atoms()).toBe(3);
    // (none left: the next undo is of the page)
    expect(undo()).toBe("taken");
    expect(atoms()).toBe(0);
  });

  it("arrives where something was drawn meanwhile and undone: that goes first; a second undo drops the paste", async () => {
    for (const second of [false, true]) {
      const page = await mounted();
      page.drawn("Br");
      const p = await pastingHeld(page, "CCO");
      page.drawn("N", 900);
      page.undo();
      expect(page.elements()).toBe("Br");
      if (second) page.undo();
      await letLayouts();
      await p.end;
      expect(page.elements()).toBe(second ? "Br" : "BrCCO");
      // (arrived, it is the step an undo takes back; dropped, the one before it is)
      page.undo();
      expect(page.elements()).toBe(second ? "" : "Br");
      await page.close();
    }
  });

  it("with another begun after it: an undo drops the later one, the next the first; the first arrived, the later is still the one", async () => {
    const both = await mounted();
    const [a, b] = [await pastingHeld(both, "CCO"), await pastingHeld(both, "CCN", { x: 300, y: 0 })];
    both.undo();
    await letLayouts();
    await Promise.all([a.end, b.end]);
    expect(both.elements()).toBe("CCO");
    await both.close();

    const none = await mounted();
    const all = [await pastingHeld(none, "CCO"), await pastingHeld(none, "CCN", { x: 300, y: 0 })];
    none.undo();
    none.undo();
    await letLayouts();
    await Promise.all(all.map((p) => p.end));
    expect(none.elements()).toBe("");
    await none.close();

    const one = await mounted();
    const first = await pastingHeld(one, "CCO");
    const later = await pastingHeld(one, "CCN", { x: 300, y: 0 });
    const w = Held.at("layout");
    await w.answer(w.got[0]);
    await first.end;
    expect(one.elements()).toBe("CCO");
    expect(one.undo()).toBe("held");
    await letLayouts();
    await later.end;
    expect(one.elements()).toBe("CCO");
  });

  it("is dropped by a step back to before it began, and by none that stops short of that", async () => {
    for (const [back, left] of [[2, "BrCCO"], [3, ""]] as const) {
      const page = await mounted();
      page.drawn("Br");
      const p = await pastingHeld(page, "CCO");
      page.drawn("N", 700);
      page.drawn("N", 900);
      expect(page.undo(back)).toBe("taken");
      await letLayouts();
      await p.end;
      expect(page.elements()).toBe(left);
      await page.close();
    }
  });

  it("is not put down where it came all the same: a drawing copied from the page, which nothing lays out", async () => {
    const { store, said, clip, atoms, undo } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    await pasting(clip).end;
    store.getState().selectAll();
    await act(async () => void (await clip.copy()));
    const p = pasting(clip);
    let dropped = false;
    for (let k = 0; k < 50 && !dropped; k++) {
      dropped = clip.dropPaste(-1);
      if (!dropped) await Promise.resolve();
    }
    expect(dropped).toBe(true);
    await p.end;
    expect([atoms(), said]).toEqual([3, []]);
    await pasting(clip).end;
    expect(atoms()).toBe(6);
    undo();
    expect(atoms()).toBe(3);
  });

  it("has its ring where the pointer is in height, as one typed there has; a drawing copied from a page has the middle of its box there", async () => {
    const page = await mounted();
    const { store, clip } = page;
    const ringAt = (from: number) => {
      const ys = store.getState().model.atoms.slice(from).filter((_, i) => i >= 4 && i < 10).map((a) => a.y);
      return (Math.min(...ys) + Math.max(...ys)) / 2;
    };
    // (methyl salicylate: its fifth to its tenth atom the ring)
    await writeClipboard([{ flavor: "text", text: "COC(=O)c1ccccc1O" }]);
    await pasting(clip, { x: 0, y: 7 }).end;
    expect(page.atoms()).toBe(11);
    expect(ringAt(0)).toBeCloseTo(7, 9);
    const { atoms, bonds } = store.getState().model;
    await writeClipboard([{ flavor: "meno", text: recordText({ atoms, bonds }) }]);
    await pasting(clip, { x: 60, y: 7 }).end;
    const ys = store.getState().model.atoms.slice(11).map((a) => a.y);
    expect(ys).toHaveLength(11);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(7, 9);
  });

  it("arrives on a page wiped meanwhile, pasted or typed: only closing the page drops it", async () => {
    const page = await mounted();
    const { store, atoms, close, elements } = page;
    const wipe = () => {
      store.getState().selectAll();
      store.getState().deleteSelection();
      expect(atoms()).toBe(0);
    };
    page.drawn("Br");
    const p = await pastingHeld(page, "CCO");
    wipe();
    await letLayouts();
    await p.end;
    expect(elements()).toBe("CCO");
    // (typed in Quick Add, which was closed by a press elsewhere)
    Held.holds.add("layout");
    const asked = { at: { x: 0, y: 0 } } as never;
    const typed = smilesArriving("CCN").then((read) => putDownFound(store, asked, withoutStereoOpen(read), "add", () => false));
    await until(() => jobsWaiting() > 0);
    wipe();
    await letLayouts();
    expect(await typed).toBe(true);
    expect(elements()).toBe("CCN");
    const q = await pastingHeld(page, OPEN);
    await close();
    await q.end;
    expect(elements()).toBe("CCN");
  });

  it("is said to be laid out once that takes longer than a moment, how many of them, and Stop lets go of them all", async () => {
    const page = await mounted();
    const { shown, atoms, said, doc } = page;
    const waited = () => act(async () => void (await new Promise((go) => setTimeout(go, LAYING_SAID_AFTER_MS + 40))));
    // (one there at once: never said)
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    await pasting(page.clip, { x: 300, y: 0 }).end;
    await waited();
    expect(shown()).toEqual([]);
    const p = await pastingHeld(page, "CCN");
    expect(shown()).toEqual([]);
    await waited();
    expect(shown().map((l) => l.said)).toEqual(["Laying out the structure…"]);
    const q = await pastingHeld(page, "CCCl", { x: 100, y: 0 });
    await waited();
    expect(shown().map((l) => l.said)).toEqual(["Laying out 2 structures…"]);
    const was = doc.getState();
    await act(async () => shown()[0].stop());
    await p.end;
    await q.end;
    expect(shown()).toEqual([]);
    expect([atoms(), said]).toEqual([3, []]);
    expect(doc.getState()).toBe(was);
    // (one that comes: no longer said)
    const r = await pastingHeld(page, "CCN");
    await waited();
    expect(shown()).toHaveLength(1);
    await act(async () => void (await letLayouts(), await r.end));
    expect(shown()).toEqual([]);
    expect(atoms()).toBe(6);
  }, measured(1_600));

  // (toluene, benzene and anisole are first read as a SMILES, which they are not, and then by their names: laid out once, one line)
  it.each([["toluene", 7], ["benzene", 6], ["anisole", 8]])("a name whose letters could be a SMILES's, %s: said once, and no longer once it stands, or is stopped", async (name, count) => {
    const page = await mounted();
    const { shown, atoms, said, doc } = page;
    const waited = () => act(async () => void (await new Promise((go) => setTimeout(go, LAYING_SAID_AFTER_MS + 40))));
    const p = await pastingHeld(page, name);
    await waited();
    expect(shown().map((l) => l.said)).toEqual(["Laying out the structure…"]);
    await act(async () => void (await letLayouts(), await p.end));
    expect([atoms(), said]).toEqual([count, []]);
    await waited();
    expect(shown()).toEqual([]);
    const was = doc.getState();
    const q = await pastingHeld(page, name, { x: 100, y: 0 });
    await waited();
    await act(async () => shown()[0].stop());
    await q.end;
    expect(shown()).toEqual([]);
    expect(doc.getState()).toBe(was);
  }, measured(1_300));

  it("is put down between two of the chemist's steps: held while a bond is drawn, and while words are typed", async () => {
    const page = await mounted();
    const { store, elements } = page;
    page.drawn("Br");
    const idle = store.getState();
    for (const [n, under] of [{ extend: { ...idle.extend, active: true, atomId: 1 } }, { labelEdit: { ...idle.labelEdit, active: true } }].entries()) {
      const p = await pastingHeld(page, "CCO", { x: 200 * n, y: 0 });
      store.setState(under);
      await letLayouts();
      await new Promise((go) => setTimeout(go, 20));
      expect(p.said.ended).toBe(false);
      expect(elements()).toBe("Br" + "CCO".repeat(n));
      store.setState({ extend: idle.extend, labelEdit: idle.labelEdit });
      await p.end;
      expect(elements()).toBe("Br" + "CCO".repeat(n + 1));
    }
  });
});

describe("a hundred quick pastes and undos", () => {
  it("leave no job behind, and the page as it was", { timeout: measured(1500) }, async () => {
    Held.holds = new Set(["layout", "deciding"]);
    const { said, clip, atoms, undo } = await mounted();
    await writeClipboard([{ flavor: "text", text: OPEN }]);
    const all: Promise<void>[] = [];
    let landed = 0;
    for (let n = 0; n < 100; n++) {
      const p = pasting(clip, { x: 10 * n, y: 0 });
      all.push(p.end);
      if (n % 2) {
        // (dropped at whatever point of its making a few turns of the page bring it to)
        for (let k = 0; k < n % 8; k++) await new Promise((go) => setTimeout(go, 0));
        expect(undo()).toBe("held");
      } else {
        // (laid out, put down, and undone while what it leaves open is asked)
        await vi.waitFor(
          async () => {
            for (const w of Held.made) if (w.kind === "layout" && !w.ended) for (const q of w.got.splice(0)) await w.answer(q);
            expect(atoms()).toBeGreaterThan(0);
          },
          { timeout: 3000 },
        );
        landed++;
        undo();
      }
      expect(atoms()).toBe(0);
    }
    await Promise.all(all);
    expect(landed).toBe(50);
    expect(said).toEqual([]);
    await vi.waitFor(() => expect(jobsWaiting()).toBe(0), { timeout: 3000 });
  });
});
