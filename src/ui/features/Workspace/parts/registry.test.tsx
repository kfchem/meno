// Where a part is had (./registry): there at once and in the same turn where it was given; else fetched once, what was asked of it kept
// in its order; and one that did not come said, let go, and asked for anew.
import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type * as Registry from "./registry";
import type * as Use from "./usePart";

type Conversations = Registry.Doors["conversations"];
const DOOR = { COLUMN_TAB: { name: "", title: "Conversation" } } as Conversations;
let r: typeof Registry;
let usePart: typeof Use.usePart;

beforeEach(async () => {
  vi.resetModules();
  r = await import("./registry");
  ({ usePart } = await import("./usePart"));
});

/** A fetch settled by hand. */
function fetching() {
  const asked: { come: (door: Conversations) => void; fail: (why: unknown) => void }[] = [];
  r.giveLater("conversations", () => new Promise((come, fail) => asked.push({ come, fail })));
  return asked;
}
const lost = () => {
  throw new Error("Not lost");
};

it("a part given is there at once: what a gesture does with it is done in the same turn", () => {
  r.give("conversations", DOOR);
  expect(r.part("conversations")).toBe(DOOR);
  const calls: string[] = [];
  calls.push("before");
  r.whenThere("conversations", (door) => calls.push(door === DOOR ? "done" : "wrong"), lost);
  calls.push("after");
  expect(calls).toEqual(["before", "done", "after"]);
});

it("a part not there is null, and is fetched once, however many ask", async () => {
  const asked = fetching();
  expect(r.part("conversations")).toBeNull();
  expect(asked).toHaveLength(0);
  const both = Promise.all([r.need("conversations"), r.need("conversations")]);
  expect(asked).toHaveLength(1);
  asked[0].come(DOOR);
  expect(await both).toEqual([DOOR, DOOR]);
  expect(await r.need("conversations")).toBe(DOOR);
  expect(asked).toHaveLength(1);
});

it("gestures made before it is there are kept, and done in their order as it comes, one that fails taking none with it", async () => {
  const asked = fetching();
  const failed = vi.spyOn(console, "error").mockImplementation(() => {});
  const done: number[] = [];
  r.whenThere("conversations", () => done.push(1), lost);
  r.whenThere("conversations", () => { throw new Error("of its own"); }, lost);
  r.whenThere("conversations", () => done.push(3), lost);
  expect([asked.length, done]).toEqual([1, []]);
  asked[0].come(DOOR);
  await r.need("conversations");
  expect(done).toEqual([1, 3]);
  expect(failed).toHaveBeenCalledTimes(1);
});

it("one that could not be fetched: each gesture kept is told once and never done, and the next need asks anew", async () => {
  const asked = fetching();
  const told: unknown[] = [];
  const acted = vi.fn();
  r.whenThere("conversations", acted, (why) => told.push(why));
  asked[0].fail("no file");
  await expect(r.need("conversations")).rejects.toBe("no file");
  expect(told).toEqual(["no file"]);
  const again = r.need("conversations");
  expect(asked).toHaveLength(2);
  asked[1].come(DOOR);
  expect(await again).toBe(DOOR);
  expect(acted).not.toHaveBeenCalled();
  expect(told).toHaveLength(1);
});

it("what is drawn has null till the part comes, and is told once, when it comes; where it was given before, the part itself on its first drawing", () => {
  const Drawn = () => <p>{usePart("conversations")?.COLUMN_TAB.title ?? "not there"}</p>;
  const heard = vi.fn();
  const gone = vi.fn();
  r.onGiven("conversations", heard);
  r.onGiven("conversations", gone)();
  expect(renderToString(<Drawn />)).toBe("<p>not there</p>");
  r.give("conversations", DOOR);
  r.give("conversations", { ...DOOR });
  expect([heard, gone].map((f) => f.mock.calls.length)).toEqual([1, 0]);
  expect(r.part("conversations")).toBe(DOOR);
  expect(renderToString(<Drawn />)).toBe("<p>Conversation</p>");
});

it("one likely to be needed is fetched ahead once, a fetch that failed being said to nobody and left to the next need; one that is there is not asked for", async () => {
  const asked = fetching();
  r.ahead("conversations");
  r.ahead("conversations");
  expect(asked).toHaveLength(1);
  asked[0].fail("no file");
  await new Promise((r) => setTimeout(r));
  r.ahead("conversations");
  expect(asked).toHaveLength(1);
  const needed = r.need("conversations");
  expect(asked).toHaveLength(2);
  asked[1].come(DOOR);
  await needed;
  r.ahead("conversations");
  expect(asked).toHaveLength(2);
});

it("a gesture's part that could not be fetched is said once on the page it was made on, however many gestures waited, and the next gesture is done once it comes", async () => {
  const asked = fetching();
  const { doWith, doorFor, notFetched, saidOn } = await import("./asked");
  const [page, other] = [{}, {}];
  const marked = new Map<object, string>();
  const end = saidOn(page, (words) => marked.set(page, words));
  saidOn(other, (words) => marked.set(other, words));
  const said = () => [...marked.values()];
  const done: string[] = [];
  doWith("conversations", page, () => done.push("first"));
  doWith("conversations", page, () => done.push("second"));
  const waited = doorFor("conversations", page);
  expect([asked.length, said()]).toEqual([1, []]);
  asked[0].fail("no file");
  expect(await waited).toBeNull();
  expect([done, said()]).toEqual([[], [notFetched("conversations")]]);
  doWith("conversations", page, () => done.push("third"));
  const again = doorFor("conversations", page);
  expect(asked).toHaveLength(2);
  asked[1].come(DOOR);
  expect(await again).toBe(DOOR);
  expect(done).toEqual(["third"]);
  expect([marked.has(other), said()]).toEqual([false, ["Conversation: a part of Meno could not be loaded, so nothing was done. Try again to load it once more."]]);
  // (a page gone is told nothing)
  end();
  // (there: in the same turn)
  doWith("conversations", page, () => done.push("fourth"));
  expect(done).toEqual(["third", "fourth"]);
});

it("the app's list gives every door as it is loaded, with nothing awaited; the other list gives none, and says how each is had", async () => {
  await import("./onNeed");
  const { PART_FILES } = await import("./files");
  const names = Object.keys(PART_FILES) as Registry.PartName[];
  expect(names.map((name) => r.part(name))).toEqual(names.map(() => null));
  // (one after another: Node reads a package both as modules and through `require`, and two doors at once may meet it half read)
  const fetched: object[] = [];
  for (const name of names) fetched.push(await r.need(name));
  vi.resetModules();
  const app = await import("./registry");
  await import("./all");
  for (const [i, name] of names.entries()) expect(Object.keys(app.part(name)!)).toEqual(Object.keys(fetched[i]));
}, 60_000);
