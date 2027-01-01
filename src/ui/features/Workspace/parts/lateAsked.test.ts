// A Clean-up, a ring by its size and a slide round the selection, asked before their parts (./cleaning, ./presenting) have come: about what was
// there as they were asked, as that then stands; not to be had, nothing is put down and the page says so.
import { expect, it, vi } from "vitest";
import "../../../../test/pluginsInPlace";
import { takeSteps, holdSteps } from "../../../../lib/doc/takeSteps";
import { ringReading } from "../chem/resolve";
import { cleanUp } from "../chem/cleaningAsked";
import { createWorkspaceDocument } from "../document";
import { printFrameAround } from "../presenting/printFrames";
import { boxOf, slideAround } from "../presenting/slides";
import { connectStoreToDocument, storeOf } from "../store";
import { putDownGroup } from "../utils/quickAddSmiles";
import { viewToShow } from "../utils/viewShow";
import { notFetched, saidOn, undoOfWaiting } from "./asked";
import { putAroundSelection } from "./askedAbout";
import { giveLater, need } from "./registry";

const settled = () => new Promise((r) => setTimeout(r, 20));
/** A page with a chain of three on it, selected. */
const pageOf = () => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  holdSteps(doc, (n) => undoOfWaiting(store, n));
  const said: string[] = [];
  saidOn(store, (words) => said.push(words));
  const st = store.getState;
  const chain = (at: readonly (readonly [number, number])[]) =>
    at.map(([x, y]) => (st().addAtom(x, y, "C"), st().model.atoms.slice(-1)[0].id)).map((id, k, ids) => (k && st().addBond(ids[k - 1], id, 1), id));
  const ids = chain([[0, 0], [1.4, 0], [2.8, 0]]);
  st().setSel({ atoms: new Set(ids), bonds: new Set() });
  const move = (by: number) => doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (ids.includes(a.id) ? { ...a, x: a.x + by } : a)) } }));
  return { doc, store, said, st, chain, ids, move, places: () => st().model.atoms.map((a) => [a.x, a.y]) };
};
type Page = ReturnType<typeof pageOf>;
const ring = (p: Page, size: number) => {
  p.st().setQuickAdd({ at: { x: 30, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 } });
  putDownGroup(p.store, p.st().quickAdd, ringReading(String(size), "molecule")!);
};
const slide = (p: Page) => putAroundSelection(p.store, "slide", slideAround, () => ({ zoom: 1 }));

it("a ring by its size is not put down where its part cannot be had, and the page says so; a layout that fails gives it plain", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  giveLater("cleaning", () => Promise.reject(new Error("offline")));
  const p = pageOf();
  const was = p.doc.getState();
  ring(p, 14);
  await settled();
  expect([p.doc.getState() === was, p.said]).toEqual([true, [notFetched("cleaning")]]);
});

it("the part come: a Clean-up of the page moves nothing drawn since it was asked, and a ring asked for twice is there once, laid out", async () => {
  let come = () => {};
  giveLater("cleaning", () => new Promise<void>((go) => (come = go)).then(async () => (await import("./cleaning")).cleaning));
  const [alone, more, undone, ringed] = [pageOf(), pageOf(), pageOf(), pageOf()];
  const asked = [alone, more, undone].map((p) => cleanUp(p.store));
  const drawn = more.chain([[20, 20], [21.4, 20], [22.8, 20]]);
  const kept = undone.doc.getState();
  takeSteps(undone.doc, -1);
  ring(ringed, 14);
  ring(ringed, 14);
  come();
  await Promise.all(asked);
  expect(alone.places()).not.toEqual([[0, 0], [1.4, 0], [2.8, 0]]);
  expect(more.places()).toEqual([...alone.places(), [20, 20], [21.4, 20], [22.8, 20]]);
  expect(more.st().model.atoms.slice(3).map((a) => a.id)).toEqual(drawn);
  // (an Undo with nothing done since takes back the asking alone)
  expect(undone.doc.getState()).toBe(kept);
  await vi.waitFor(() => expect(ringed.st().model.atoms).toHaveLength(17), 20_000);
  const [x, y] = ringed.places().slice(3).reduce(([sx, sy], [ax, ay]) => [sx + ax / 14, sy + ay / 14], [0, 0]);
  const far = ringed.places().slice(3).map(([ax, ay]) => Math.hypot(ax - x, ay - y));
  expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(1);
  await settled();
  expect(ringed.st().model.atoms).toHaveLength(17);

  // (and with its part there, one whose layout fails is put down as the plain ring it is)
  const { cleaning } = await import("./cleaning");
  vi.spyOn(cleaning, "drawnAfresh").mockRejectedValue(new Error("no layout"));
  const plain = pageOf();
  ring(plain, 13);
  await vi.waitFor(() => expect(plain.st().model.atoms).toHaveLength(16), 20_000);
  expect(plain.said).toEqual([]);
}, 30_000);

it("a slide stands round what was selected as it stands when its part comes, once; round nothing, none is made", async () => {
  let come = () => {};
  giveLater("presenting", () => new Promise<void>((go) => (come = go)).then(async () => (await import("./presenting")).presenting));
  const [moved, twice, gone, there] = [pageOf(), pageOf(), pageOf(), pageOf()];
  slide(moved);
  moved.move(50);
  // (another thing selected since: the slide is of what was selected then)
  moved.st().setSel({ atoms: new Set(moved.chain([[0, -30], [1.4, -30]])), bonds: new Set() });
  slide(twice);
  slide(twice);
  slide(gone);
  gone.doc.edit("delete", (d) => ({ ...d, model: { atoms: [], bonds: [] } }));
  const was = gone.doc.getState();
  come();
  await need("presenting");
  await settled();
  slide(there);
  expect(twice.st().slides).toEqual(there.st().slides);
  const { id: _, ...at } = there.st().slides[0];
  expect(at.w / at.h).toBeCloseTo(16 / 9, 9);
  expect(moved.st().slides).toEqual([{ id: 1, ...at, x: at.x + 50 }]);
  expect(moved.st().sel.atoms.size).toBe(2);
  expect([gone.doc.getState() === was, gone.said]).toEqual([true, []]);
}, 30_000);

it("a print frame put round a small structure asks for the view to show it whole; one in view moves nothing", async () => {
  giveLater("presenting", async () => (await import("./presenting")).presenting);
  await need("presenting");
  const p = pageOf();
  putAroundSelection(p.store, "print frame", (room) => printFrameAround(room, 0.05), () => ({ zoom: 40 }));
  await vi.waitFor(() => expect(p.st().slides).toHaveLength(1));
  const box = boxOf(p.st().slides[0]);
  expect(p.st().showRequest?.box).toEqual(box);
  const screen = { w: 800, h: 600, cover: 0 };
  const close = { x: 1.4, y: 0, zoom: 40 };
  const to = viewToShow(close, screen, box)!;
  expect(to.zoom).toBeLessThan(close.zoom);
  // (seen whole with room to spare)
  expect(viewToShow({ ...to, zoom: to.zoom * 0.9 }, screen, box)).toBeNull();
});
