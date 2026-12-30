// Sets and steps put on the page before what draws them (./workflow) has come: kept and then done, once; not to be had, nothing is done and
// the page says so.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Suspense } from "react";
import "../../../../test/pluginsInPlace";
import { DrawnLayoutProvider } from "../components/DrawnLayout";
import { mountedOn } from "../components/pageMounted.fixture";
import SelectionPort2D from "../components/SelectionPort2D";
import { createWorkspaceDocument } from "../document";
import type { HitHandlers } from "../pageGl/PageHits";
import { connectStoreToDocument, storeOf } from "../store";
import type { Molecule3D } from "../store/types";
import { putFound } from "../utils/putRows";
import { openSaved } from "../utils/readEach";
import { workspaceText } from "../utils/workspace";
import { saidOn } from "./asked";
import { giveLater, type Doors } from "./registry";

const LOST = "Workflow: a part of Meno could not be loaded, so nothing was done. Try again to load it once more.";
const SHOWN = "A part of Meno could not be loaded, so the structure is not shown.";

const layer = vi.hoisted(() => ({ on: null as unknown }));
vi.mock("../pageGl/PageLayer", () => ({ default: (props: { on: unknown }) => ((layer.on = props.on), null) }));

const asked: { come: (door: Doors["workflow"]) => void; fail: (why: unknown) => void }[] = [];
const settled = () => new Promise((r) => setTimeout(r, 20));
const refuse = async () => {
  asked.pop()!.fail("no file");
  await settled();
};
beforeEach(() => {
  asked.length = 0;
  giveLater("workflow", () => new Promise((come, fail) => asked.push({ come, fail })));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

const pageOf = () => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  saidOn(store, (words) => said.push(words));
  return { doc, store, said, st: store.getState };
};
const water = () => [{ atoms: [{ element: "O", x: 0, y: 0, z: 0 }], bonds: [] }] as unknown as Omit<Molecule3D, "id" | "at">[];

/** A page with one atom on it, selected, and its port; what the window hears said to it. */
async function selected() {
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Suspense fallback={null}>
        <SelectionPort2D />
      </Suspense>
    </DrawnLayoutProvider>
  ));
  const heard = new Map<string, Set<(e: unknown) => void>>();
  const of = (k: string) => heard.get(k) ?? heard.set(k, new Set()).get(k)!;
  vi.stubGlobal("window", { ...window, addEventListener: (k: string, f: () => void) => void of(k).add(f), removeEventListener: (k: string, f: () => void) => void of(k).delete(f) });
  Object.assign(document.documentElement, { dataset: {} });
  Object.assign(document, { elementFromPoint: () => Object.assign(p.three.gl.domElement, { closest: () => null }) });
  const said: string[] = [];
  saidOn(p.store, (words) => said.push(words));
  const st = p.store.getState;
  await p.does(() => void st().addAtom(0, 0, "O"));
  await p.does(() => st().setSel({ atoms: new Set([st().model.atoms[0].id]), bonds: new Set() }));
  const event = (type: string, x: number, y: number) => ({ type, button: 0, clientX: x, clientY: y, stopPropagation: () => undefined, preventDefault: () => undefined });
  return {
    ...p,
    st,
    said,
    on: () => layer.on as HitHandlers,
    press: () => p.does(() => (layer.on as HitHandlers).down!("port:selection", "port", { event: event("pointerdown", 400, 300) } as never)),
    say: (type: string, x: number, y: number) => p.does(() => [...of(type)].forEach((f) => f(event(type, x, y)))),
    listening: () => [...heard.values()].reduce((n, fs) => n + fs.size, 0),
  };
}

// (one after another: the part comes in the last, and is there from then on)
it("a set of structures is not put down where the part cannot be had, the page says so, and the next asks anew", async () => {
  const { doc, store, said } = pageOf();
  const before = doc.getState();
  putFound(store, water(), { x: 0, y: 0 }, "Found");
  expect([asked.length, doc.getState() === before]).toEqual([1, true]);
  await refuse();
  expect([said, doc.getState() === before]).toEqual([[LOST], true]);
  putFound(store, water(), { x: 0, y: 0 }, "Found");
  expect(asked).toHaveLength(1);
  await refuse();
});

it("a workspace that holds a workflow is not opened where the part cannot be had", async () => {
  const made = pageOf();
  made.st().addStep("filter", "meno", 0, 0);
  const file = workspaceText(made.st());
  const { doc, store } = pageOf();
  const before = doc.getState();
  const opened = openSaved(store, file, true);
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  const lost = expect(opened).rejects.toThrow(SHOWN);
  await refuse();
  await lost;
  expect(doc.getState()).toBe(before);
});

it("a press on the selection's port lets nothing be made where the part cannot be had, and hears the window no longer", async () => {
  const p = await selected();
  await p.press();
  expect([asked.length, p.st().sets.length, p.st().sel.atoms.size]).toEqual([1, 0, 1]);
  await p.does(refuse);
  await p.say("pointerup", 400, 300);
  expect([p.said, p.st().sets.length, p.st().wireDrag, p.listening()]).toEqual([[LOST], 0, null, 0]);
  await p.unmount();
});

it("the part come, a set asked for is there once; and a press on the selection's port let go meanwhile is done as it went, once", async () => {
  const p = await selected();
  putFound(p.store, water(), { x: 60, y: 0 }, "Found");
  await p.press();
  await p.say("pointermove", 420, 300);
  await p.say("pointermove", 480, 310);
  await p.say("pointerup", 480, 310);
  expect([asked.length, p.st().sets.length]).toEqual([1, 0]);
  // (nothing heard any longer of a press that has ended)
  expect(p.listening()).toBe(0);
  await p.does(async () => {
    asked[0].come({} as Doors["workflow"]);
    await settled();
  });
  expect(p.st().sets.map((b) => b.name)).toEqual(["Found", undefined]);
  expect(p.st().quickAdd).toMatchObject({ x: 480, y: 310, wire: { set: p.st().sets[1].id } });
  expect([p.st().wireDrag, p.listening(), p.said]).toEqual([null, 0, []]);
  await p.unmount();
  // (there now: done in the same turn)
  const q = pageOf();
  putFound(q.store, water(), { x: 0, y: 0 }, "Found");
  expect(q.st().sets).toHaveLength(1);
});
