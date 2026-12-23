import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useClipboardActions } from "./clipboardActions";
import { writeClipboard } from "../../../lib/clipboard";
import { layout2D, type LayoutInput } from "../../../lib/layout/engine";
import { decidingWaited } from "../../../lib/chem/isomers";
import type { IdentityInput } from "../../../lib/chem/identity";
import { jobsWaiting } from "../../../lib/work/keptWorker";
import { OPEN_NOT_TOLD_SAID } from "./chem/fromSmiles";
import { measured } from "../../../testing/timeouts";

// A SMILES pasted is on the page as soon as it is laid out, what stereo it leaves open said once it is worked out; and what is still to
// come of it is dropped as soon as nobody waits for it: an undo, a page wiped, the structure deleted. The hook as the page runs it, the
// layout and the open places worked out by a stand-in for their workers, which answers when the test lets it.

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
    const data = this.kind === "deciding" ? { deciding: await decidingWaited(q.input as unknown as IdentityInput, async () => undefined, undefined, 0) } : { layout: layout2D((q.apart ?? q.input)!) };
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
  const out: { clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    out.clip = useClipboardActions(store, (m) => said.push(m));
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
  return { doc, store, said, clip: out.clip!, close, atoms: () => store.getState().model.atoms.length };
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

  it("deleted, undone or drawn otherwise before that is told nothing of it, and the work is dropped where it is gone", { timeout: measured(1000) }, async () => {
    for (const how of ["wiped", "undone", "changed"] as const) {
      for (const w of Held.made) w.got = [];
      Held.holds = new Set(["deciding"]);
      const { doc, store, said, clip, atoms, close } = await mounted();
      await writeClipboard([{ flavor: "text", text: OPEN }]);
      const p = pasting(clip);
      await until(() => atoms() === 6 && Held.asked("deciding").length === 1);
      const w = Held.at("deciding");
      if (how === "wiped") {
        store.getState().selectAll();
        store.getState().deleteSelection();
        expect(atoms()).toBe(0);
      } else if (how === "undone") {
        doc.undo();
        expect(atoms()).toBe(0);
      } else {
        const { model } = store.getState();
        store.setState({ model: { ...model, atoms: model.atoms.map((a) => (a.el === "O" ? { ...a, el: "N" } : a)) } });
        await w.answer(w.got[0]);
      }
      await p.end;
      expect(said, how).toEqual([]);
      await vi.waitFor(() => expect(jobsWaiting(), how).toBe(0), { timeout: 3000 });
      expect(w.ended, how).toBe(how !== "changed");
      await close();
    }
  });
});

describe("a paste still being laid out", () => {
  it("is dropped by an undo asked meanwhile: nothing of it is put down, and nothing on the page is undone", async () => {
    const { doc, said, clip, atoms } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    await pasting(clip).end;
    expect(atoms()).toBe(3);
    Held.holds.add("layout");
    const before = Held.asked("layout").length;
    await writeClipboard([{ flavor: "text", text: OPEN }]);
    const p = pasting(clip);
    await until(() => Held.asked("layout").length > before);
    expect(clip.dropPaste()).toBe(true);
    await p.end;
    expect([atoms(), said]).toEqual([3, []]);
    // (a late answer of it changes nothing)
    for (const w of Held.made.filter((x) => x.kind === "layout")) await w.answer(w.got[w.got.length - 1]);
    expect(atoms()).toBe(3);
    // (none left: the next undo is of the page)
    expect(clip.dropPaste()).toBe(false);
    doc.undo();
    expect(atoms()).toBe(0);
  });

  it("is not put down where it came all the same: a drawing copied from the page, which nothing lays out", async () => {
    const { store, said, clip, atoms } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    await pasting(clip).end;
    store.getState().selectAll();
    await act(async () => void (await clip.copy()));
    const p = pasting(clip);
    let dropped = false;
    for (let k = 0; k < 50 && !dropped; k++) {
      dropped = clip.dropPaste();
      if (!dropped) await Promise.resolve();
    }
    expect(dropped).toBe(true);
    await p.end;
    expect([atoms(), said]).toEqual([3, []]);
    await pasting(clip).end;
    expect(atoms()).toBe(6);
  });

  it("is dropped with the page wiped, and with the page closed", async () => {
    const { store, said, clip, atoms, close } = await mounted();
    await writeClipboard([{ flavor: "text", text: "CCO" }]);
    await pasting(clip).end;
    Held.holds.add("layout");
    await writeClipboard([{ flavor: "text", text: OPEN }]);
    const p = pasting(clip);
    await until(() => jobsWaiting() > 0);
    store.getState().selectAll();
    store.getState().deleteSelection();
    await p.end;
    expect([atoms(), said]).toEqual([0, []]);
    const q = pasting(clip);
    await vi.waitFor(() => expect(jobsWaiting()).toBeGreaterThan(0));
    await close();
    await q.end;
    expect([atoms(), said]).toEqual([0, []]);
  });
});

describe("a hundred quick pastes and undos", () => {
  it("leave no job behind, and the page as it was", { timeout: measured(1500) }, async () => {
    Held.holds = new Set(["layout", "deciding"]);
    const { doc, said, clip, atoms } = await mounted();
    await writeClipboard([{ flavor: "text", text: OPEN }]);
    const all: Promise<void>[] = [];
    let landed = 0;
    for (let n = 0; n < 100; n++) {
      const p = pasting(clip, { x: 10 * n, y: 0 });
      all.push(p.end);
      if (n % 2) {
        // (dropped at whatever point of its making a few turns of the page bring it to)
        for (let k = 0; k < n % 8; k++) await new Promise((go) => setTimeout(go, 0));
        expect(clip.dropPaste()).toBe(true);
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
        doc.undo();
      }
      expect(atoms()).toBe(0);
    }
    await Promise.all(all);
    expect(landed).toBe(50);
    expect(said).toEqual([]);
    await vi.waitFor(() => expect(jobsWaiting()).toBe(0), { timeout: 3000 });
  });
});
