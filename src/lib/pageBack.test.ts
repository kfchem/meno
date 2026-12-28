import { describe, expect, it, vi } from "vitest";
import { documentsBy } from "../test/appsFiles";
import type { Transport } from "./platform/app/transport";
import { namesBeingWritten } from "./doc/beingWritten";
import { type Back, cameBack, openableNow, openUnlessHeld, saveTokenFor, sayCameBack, tellOpenFiles, whileSaving } from "./pageBack";

type Heard = (event: string, handler: () => void) => Promise<() => void>;

/** The app's part of the platform, its commands answered by `to`. */
const by = (to: (command: string, args: Record<string, unknown>) => Promise<unknown>, hear: unknown = async () => () => {}) => documentsBy({ call: to, listen: hear } as unknown as Transport);

/** An app that answers as src-tauri/src/pagestop.rs does: the words once, after a stop, and what is said later once; none at any other start. */
function app(now: Back | null, ...later: Back[]) {
  const left: Record<string, Back[]> = { page_came_back: now ? [now] : [], page_came_back_later: later };
  const asked: [string, Record<string, unknown>][] = [];
  let tokens = 0;
  let told: () => void = () => {};
  const to = async (command: string, args: Record<string, unknown>) => {
    asked.push([command, args]);
    if (command === "page_saving") return ++tokens;
    return left[command]?.shift() ?? null;
  };
  const hear: Heard = async (_event, handler) => {
    told = handler;
    return () => {};
  };
  return { to, asked, hear: hear as never, tell: () => told(), setLater: (w: Back) => left.page_came_back_later.push(w) };
}

const settle = () => new Promise((done) => setTimeout(done, 0));

const back = (words: string, files: string[] = [], opened: string | null = null): Back => ({ words, files, opened });
const STOPPED = "Meno's window stopped working and was started again. What was not saved is lost.";
const DURING = `${STOPPED} Route.meno was being saved, and that save did not happen: Route.meno is as it was before.`;
const PENDING = `${STOPPED} Route.meno was being saved: what came of that save is said here once it has ended.`;
const ENDED = "Route.meno was being saved, and the save was finished: Route.meno is as saved.";
const OPEN = "The files that were open are open again, as they were last saved.";

describe("the page started again after it stopped", () => {
  it("says what came of the work once, in the app's words, either way", async () => {
    for (const words of [STOPPED, DURING]) {
      const { to, hear } = app(back(words));
      const said: string[] = [];
      sayCameBack((w) => said.push(w), by(to, hear));
      // (asked again - as a second mount asks - nothing more)
      sayCameBack((w) => said.push(w), by(to, hear));
      await settle();
      expect(said).toEqual([words]);
    }
  });

  it("holds a save the page before it left as a file being written till that has ended, however it ends and whoever hears it", async () => {
    for (const written of [true, false]) {
      const { to, hear, setLater, tell } = app({ ...back(PENDING), waits: [{ token: 3, path: "C:\\w\\Route.meno" }], ended: null });
      const said: string[] = [];
      // (mounted twice, the first let go of at once: the second hears of the end)
      sayCameBack((w) => said.push(w), by(to, hear))();
      await settle();
      expect(namesBeingWritten()).toEqual(["Route.meno"]);
      sayCameBack((w) => said.push(w), by(to, hear));
      await settle();
      setLater({ ...back(ENDED), waits: [], ended: { token: 3, written } });
      tell();
      await settle();
      expect(namesBeingWritten()).toEqual([]);
      expect(said).toEqual([PENDING, ENDED]);
    }
  });

  it("says what came of a save being written once it has ended, after what it said at once", async () => {
    const { to, hear, setLater, tell } = app(back(PENDING));
    const said: string[] = [];
    sayCameBack((w) => said.push(w), by(to, hear));
    await settle();
    expect(said).toEqual([PENDING]);
    // (two saves ended before it asked: each said, in its turn)
    setLater(back(ENDED));
    setLater(back("a.meno too"));
    tell();
    await settle();
    tell();
    await settle();
    expect(said).toEqual([PENDING, ENDED, "a.meno too"]);
  });

  it("says that the files are open again only once each is, and never where one could not be read", async () => {
    for (const damaged of [false, true]) {
      const files = ["a", "b"].map((n) => `/w/${damaged ? "damaged" : "whole"}/${n}.meno`);
      const { to, hear } = app(back(STOPPED, files, OPEN));
      const said: string[] = [];
      sayCameBack((w) => said.push(w), by(to, hear));
      await settle();
      expect(said).toEqual([STOPPED]);
      let read: () => void = () => {};
      const opened = openUnlessHeld(files, () => new Promise((done) => (read = () => done(new Set(damaged ? [files[0]] : files)))), by(to));
      await settle();
      expect(said).toEqual([STOPPED]);
      read();
      await opened;
      await settle();
      expect(said).toEqual(damaged ? [STOPPED] : [STOPPED, OPEN]);
    }
  });

  it("says it too where the files were open before it asked, and not where opening them failed as a whole", async () => {
    const { to, hear } = app(back(STOPPED, ["/w/early.meno"], OPEN), back(ENDED, ["/w/failed.meno"], "Route.meno is open again."));
    await openUnlessHeld(["/w/early.meno"], async (now) => new Set(now), by(to));
    await expect(openUnlessHeld(["/w/failed.meno"], () => Promise.reject(new Error("no")), by(to))).rejects.toThrow("no");
    const said: string[] = [];
    sayCameBack((w) => said.push(w), by(to, hear));
    await settle();
    expect(said).toEqual([STOPPED, OPEN, ENDED]);
  });

  it("says what was said later even where the app told it before the page listened", async () => {
    const { to, hear } = app(back(PENDING), back(ENDED));
    const said: string[] = [];
    sayCameBack((w) => said.push(w), by(to, hear));
    await settle();
    expect(said).toEqual([PENDING, ENDED]);
  });

  it("says nothing at an ordinary start, nor where the app cannot be asked", async () => {
    const said: string[] = [];
    const ordinary = app(null);
    sayCameBack((w) => said.push(w), by(ordinary.to, ordinary.hear));
    sayCameBack((w) => said.push(w), by(() => Promise.reject(new Error("no app")), ordinary.hear));
    await settle();
    expect(said).toEqual([]);
    expect(await cameBack(by(() => Promise.reject(new Error("no app"))))).toBeNull();
  });
});

describe("what the page tells the app as it goes", () => {
  it("tells of a save by its file's name as it begins, sends its write with the save's token, and ends it however it ends", async () => {
    const { to, asked } = app(null);
    let during: number | undefined;
    expect(await whileSaving("/home/someone/Route.meno", async () => ((during = saveTokenFor("/real/Route.meno")), "saved"), by(to))).toBe("saved");
    expect(during).toBe(1);
    // (a file of another name written meanwhile is not the save's)
    await whileSaving("C:\\w\\Other.meno", async () => expect(saveTokenFor("C:\\w\\Other.svg")).toBeUndefined(), by(to));
    await expect(whileSaving("C:\\w\\Other.meno", () => Promise.reject(new Error("full")), by(to))).rejects.toThrow("full");
    expect(asked.filter(([c]) => c === "page_saving" || c === "page_saved").map(([c, a]) => `${c} ${String(a.name ?? a.token)}`)).toEqual([
      "page_saving Route.meno",
      "page_saved 1",
      "page_saving Other.meno",
      "page_saved 2",
      "page_saving Other.meno",
      "page_saved 3",
    ]);
    // (two saves at once of files of one name: each its own)
    await whileSaving("/w/Route.meno", () => whileSaving("/x/Route.meno", async () => expect([saveTokenFor("/w/Route.meno"), saveTokenFor("/x/Route.meno")]).toEqual([4, 5]), by(to)), by(to));
    // (none once it has ended)
    expect(saveTokenFor("/home/someone/Route.meno")).toBeUndefined();
  });

  it("begins the save only once the app is told of it", async () => {
    const order: string[] = [];
    let tell: () => void = () => {};
    const to = (command: string) => {
      if (command !== "page_saving") return Promise.resolve(null);
      return new Promise((done) => (tell = () => (order.push("told"), done(7))));
    };
    const saved = whileSaving("/w/a.meno", async () => void order.push("written"), by(to));
    await Promise.resolve();
    expect(order).toEqual([]);
    tell();
    await saved;
    expect(order).toEqual(["told", "written"]);
  });

  it("tells the files the tabs hold where they changed, not again where they did not", () => {
    const { to, asked } = app(null);
    tellOpenFiles(["/w/a.meno"], by(to));
    tellOpenFiles(["/w/a.meno"], by(to));
    tellOpenFiles(["/w/a.meno", "/w/b.meno"], by(to));
    tellOpenFiles([], by(to));
    const sent = asked.filter(([c]) => c === "page_files");
    expect(sent.map(([, a]) => a.paths)).toEqual([["/w/a.meno"], ["/w/a.meno", "/w/b.meno"], []]);
    // (each with its number, in its turn: the app lets an older list be)
    const numbers = sent.map(([, a]) => a.told as number);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(new Set(numbers).size).toBe(3);
  });

  it("opens now only what the app does not hold back, and everything where it cannot be asked", async () => {
    const to = async (command: string, args: Record<string, unknown>) =>
      command === "page_hold_opens" ? (args.paths as string[]).filter((p) => !p.endsWith("Route.meno")) : null;
    expect(await openableNow(["/w/a.meno", "/w/Route.meno"], by(to))).toEqual(["/w/a.meno"]);
    expect(await openableNow(["/w/a.meno", "/w/Route.meno"], by(() => Promise.reject(new Error("no app"))))).toEqual(["/w/a.meno", "/w/Route.meno"]);
    expect(await openableNow([], by(to))).toEqual([]);
  });

  it("asks the app before any file is read, and reads only what it does not hold back", async () => {
    const order: string[] = [];
    const to = async (command: string, args: Record<string, unknown>) => {
      if (command !== "page_hold_opens") return null;
      order.push("asked");
      return (args.paths as string[]).filter((p) => !p.endsWith("Route.meno"));
    };
    await openUnlessHeld(["/w/a.meno", "/w/Route.meno"], async (now) => (order.push(`read ${now.join(" ")}`), new Set(now)), by(to));
    expect(order).toEqual(["asked", "read /w/a.meno"]);
  });

  it("tells of the files it has tried to open, once each is open or could not be read, never of one held back", async () => {
    vi.resetModules();
    const own = await import("./pageBack");
    const lists: unknown[] = [];
    const to = async (command: string, args: Record<string, unknown>) => {
      if (command === "page_files") lists.push([args.paths, args.tried]);
      return command === "page_hold_opens" ? (args.paths as string[]).filter((p) => !p.endsWith("Route.meno")) : null;
    };
    own.tellOpenFiles([], by(to));
    await own.openUnlessHeld(["/w/a.meno", "/w/damaged.meno", "/w/Route.meno"], async () => (own.tellOpenFiles(["/w/a.meno"], by(to)), new Set(["/w/a.meno"])), by(to));
    expect(lists).toEqual([
      [[], []],
      [["/w/a.meno"], []],
      [[], ["/w/a.meno", "/w/damaged.meno"]],
    ]);
  });

  it("sends each list with this page's own mark, the same each time", () => {
    const { to, asked } = app(null);
    tellOpenFiles(["/w/p.meno"], by(to));
    tellOpenFiles(["/w/q.meno"], by(to));
    const pages = asked.filter(([c]) => c === "page_files").map(([, a]) => a.page);
    expect(pages.length).toBe(2);
    expect(typeof pages[0]).toBe("string");
    expect(pages[0]).toBe(pages[1]);
  });
});
