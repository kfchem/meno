// Slides put on the page, a talk asked for and what is written for paper before their part (./presenting) has come: kept and then done, once;
// not to be had, nothing is done and the page says so.
import { beforeEach, expect, it, vi } from "vitest";
import "../../../../test/pluginsInPlace";
import { heard, scrolled } from "../components/pressHeld";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, storeOf } from "../store";
import type { Presenting } from "../store/types";
import { putIcon } from "../utils/quickAddPut";
import { openSaved } from "../utils/readEach";
import { workspaceText } from "../utils/workspace";
import { saidOn } from "./asked";
import { ahead, giveLater, part, type Doors } from "./registry";

const LOST = "Slides and print frames: a part of Meno could not be loaded, so nothing was done. Try again to load it once more.";
const SHOWN = "A part of Meno could not be loaded, so the structure is not shown.";
const SEEN = { x0: -40, y0: -30, x1: 40, y1: 30 };
const SLIDE = { x: 0, y: 0, w: 32, h: 18 };

const asked: { come: (door: Doors["presenting"]) => void; fail: (why: unknown) => void }[] = [];
const settled = () => new Promise((r) => setTimeout(r, 20));
const refuse = async () => {
  asked.pop()!.fail("no file");
  await settled();
};
beforeEach(() => {
  asked.length = 0;
  giveLater("presenting", () => new Promise((come, fail) => asked.push({ come, fail })));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const pageOf = () => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  saidOn(store, (words) => said.push(words));
  return { doc, store, said, st: store.getState };
};
/** A page with two slides on it, which came by no way that waits for their part; and each beginning of a talk on it. */
const talkOn = () => {
  const p = pageOf();
  p.st().addSlide(SLIDE);
  p.st().addSlide({ ...SLIDE, x: 60 });
  const begun: Presenting[] = [];
  p.store.subscribe((s, was) => void (s.presenting && !was.presenting && begun.push(s.presenting)));
  return { ...p, begun };
};

// (one after another: the part comes in the last, and is there from then on)
it("a slide and a print frame are not put down where the part cannot be had, the page says so, and the next asks anew", async () => {
  const { doc, store, said } = pageOf();
  const before = doc.getState();
  putIcon(store, "slide", { x: 0, y: 0 }, SEEN);
  putIcon(store, "print", { x: 0, y: 0 }, SEEN);
  expect([asked.length, doc.getState() === before]).toEqual([1, true]);
  await refuse();
  expect([said, doc.getState() === before]).toEqual([[LOST, LOST], true]);
  putIcon(store, "column", { x: 0, y: 0 }, SEEN);
  expect(asked).toHaveLength(1);
  await refuse();
});

it("a workspace that holds a slide is not opened where the part cannot be had", async () => {
  const made = pageOf();
  made.st().addSlide(SLIDE);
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

it("a talk is not begun where the part cannot be had, nothing let go of for it; and none is asked for on a page with no slide", async () => {
  const none = pageOf();
  none.st().present(0);
  expect(asked).toHaveLength(0);
  const { st, said, begun } = talkOn();
  st().selectSlides([1]);
  st().present(1);
  expect([asked.length, st().presenting, st().selSlides.size]).toEqual([1, null, 1]);
  await refuse();
  expect([said, st().presenting, st().selSlides.size, begun]).toEqual([[LOST], null, 1, []]);
});

it("the part come: a talk asked for begins, once, from its first slide's steps on; not where the person went on meanwhile; and a slide asked for is there once", async () => {
  const [stays, pressed, turned, shown] = [talkOn(), talkOn(), talkOn(), pageOf()];
  // (each before what the others' person does: one window has them all)
  pressed.st().present(0);
  heard({ type: "pointerdown", buttons: 0 });
  turned.st().present(0);
  scrolled();
  // (asked again, the first not there yet: begun once)
  stays.st().present(1);
  stays.st().present(1);
  putIcon(shown.store, "slide", { x: 0, y: 0 }, SEEN);
  ahead("presenting");
  expect([asked.length, stays.st().presenting, shown.st().slides.length]).toEqual([1, null, 0]);
  const { presenting } = await import("./presenting");
  const hears = vi.spyOn(presenting, "talkFadesOf");
  asked[0].come(presenting);
  await settled();
  expect(part("presenting")).toBe(presenting);
  expect([stays.st().presenting, stays.begun]).toEqual([{ at: 1 }, [{ at: 1 }]]);
  // (what draws its steps hears of the talk before it begins)
  expect(hears.mock.calls).toEqual([[stays.store]]);
  expect([pressed.begun, turned.begun, pressed.st().presenting, turned.st().presenting]).toEqual([[], [], null, null]);
  expect(shown.st().slides).toHaveLength(1);
  expect([stays, pressed, turned, shown].flatMap((p) => p.said)).toEqual([]);
  // (there now: done in the same turn, whatever the person does)
  heard({ type: "keydown" });
  pressed.st().present(0);
  expect(pressed.st().presenting).toEqual({ at: 0 });
  pressed.st().presentOn();
  expect(pressed.st().presenting).toEqual({ at: 1 });
  expect(hears).toHaveBeenCalledTimes(1);
});
