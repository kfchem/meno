import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { standInShell, takenAway } from "../../test/shellTrace/shell";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

const NONE = { made: false, top: 0, presenter: false };

/** Presenting, as a talk asks for it, in the shell of `which`. */
async function presentingIn(which: "app" | "page" | "none") {
  const { setPlatform } = await import("./index");
  setPlatform(which === "app" ? (await import("./app")).app() : which === "page" ? (await import("./page")).page() : (await import("./none")).none);
  return import("../../ui/presenting");
}

/** A browser's page: what it is asked, in order; its full screen refused, or a second screen there. */
function browserPage({ extended = false, opens = true, refuses = false, already = false } = {}) {
  const asked: string[] = [];
  const page = {
    fullscreenElement: already ? {} : (null as object | null),
    changed: [] as (() => void)[],
    addEventListener: (_: string, heard: () => void) => void page.changed.push(heard),
    removeEventListener: (_: string, heard: () => void) => void page.changed.splice(page.changed.indexOf(heard), 1),
    documentElement: {
      matches: () => page.fullscreenElement !== null,
      requestFullscreen: async () => {
        asked.push("full");
        if (refuses) throw new TypeError("refused");
        page.fullscreenElement = {};
      },
    },
    exitFullscreen: async () => {
      asked.push("back");
      page.fullscreenElement = null;
    },
  };
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", { screen: { isExtended: extended }, open: (...args: string[]) => (asked.push(args.join(" ")), opens ? { close: () => void asked.push("closed") } : null) });
  return asked;
}

describe("the window, for a talk", () => {
  it("is the app's to make full screen, and its two screens to change over", async () => {
    const given = { made: true, top: 32, presenter: true };
    const shell = standInShell({ present_window: given, present_swap: { ...given, top: 0 } });
    const p = await presentingIn("app");
    expect(await p.windowFullScreen(true)).toEqual(given);
    expect(await p.screensSwapped()).toEqual({ ...given, top: 0 });
    await p.windowFullScreen(false);
    expect(shell.lines).toEqual(['present_window {"on":true}', "present_swap {}", 'present_window {"on":false}']);
  });

  it("is given what it has where the app refuses", async () => {
    standInShell({ present_window: () => Promise.reject(new Error("no")), present_swap: () => Promise.reject(new Error("no")) });
    const p = await presentingIn("app");
    expect(await p.windowFullScreen(true)).toEqual(NONE);
    expect(await p.screensSwapped()).toBeNull();
  });

  it("is the page's own full screen in a browser, and back", async () => {
    const asked = browserPage();
    const p = await presentingIn("page");
    expect(await p.windowFullScreen(true)).toEqual({ ...NONE, made: true });
    expect(await p.windowFullScreen(false)).toEqual({ ...NONE, made: true });
    expect(asked).toEqual(["full", "back"]);
    // (no two screens of its own to change over)
    expect(await p.screensSwapped()).toBeNull();
  });

  it("is a second window beside the page where there is a second screen, closed as the talk ends", async () => {
    const asked = browserPage({ extended: true });
    const p = await presentingIn("page");
    expect(await p.windowFullScreen(true)).toEqual({ ...NONE, presenter: true });
    await p.windowFullScreen(false);
    expect(asked).toEqual(["/presenter.html meno-presenter popup,width=1280,height=760", "closed"]);
  });

  it("is the page's full screen where that second window is not let open; and as it is, full screen already or refused", async () => {
    const asked = browserPage({ extended: true, opens: false });
    expect(await (await presentingIn("page")).windowFullScreen(true)).toEqual({ ...NONE, made: true });
    expect(asked).toHaveLength(2);
    browserPage({ already: true });
    expect(await (await presentingIn("page")).windowFullScreen(true)).toEqual(NONE);
    browserPage({ refuses: true });
    expect(await (await presentingIn("page")).windowFullScreen(true)).toEqual(NONE);
  });

  it("is told left where the browser's own Escape leaves it, which no page hears as a key - and not where the talk ends it", async () => {
    browserPage();
    const p = await presentingIn("page");
    const left: string[] = [];
    const page = document as unknown as { fullscreenElement: object | null; changed: (() => void)[] };
    const change = (to: object | null) => ((page.fullscreenElement = to), page.changed.forEach((heard) => heard()));
    const unheard = p.fullScreenLeft(() => left.push("left"));
    await p.windowFullScreen(true);
    change(page.fullscreenElement);
    expect(left).toEqual([]);
    change(null);
    change(null);
    expect(left).toEqual(["left"]);
    await p.windowFullScreen(true);
    await p.windowFullScreen(false);
    change(null);
    expect(left).toEqual(["left"]);
    unheard();
    expect(page.changed).toEqual([]);
    // (the app's shell is told of its own Escape as a key)
    standInShell();
    (await presentingIn("app")).fullScreenLeft(() => left.push("app"))();
  });

  it("is one element's own in a site's page: no second window, and the site's full screen left as it is", async () => {
    const asked = browserPage({ extended: true });
    const { window: talkWindow } = await import("./page/window");
    let full = false;
    const el = { matches: () => full, requestFullscreen: async () => void ((full = true), asked.push("element")) } as unknown as Element;
    const own = talkWindow(() => el);
    (document as unknown as { fullscreenElement: object }).fullscreenElement = {};
    expect(await own.fullScreen(true)).toEqual({ ...NONE, made: true });
    expect(asked).toEqual(["element"]);
    // (left by the visitor: nothing more of the site's page is)
    full = false;
    await own.fullScreen(false);
    expect(asked).toEqual(["element"]);
    await own.fullScreen(true);
    await own.fullScreen(false);
    expect(asked).toEqual(["element", "element", "back"]);
    expect([own.say, own.onSaid]).toEqual([undefined, undefined]);
    expect(await talkWindow(() => null).fullScreen(true)).toEqual(NONE);
  });

  it("is left as it is where no shell is", async () => {
    const p = await presentingIn("none");
    expect([await p.windowFullScreen(true), await p.screensSwapped()]).toEqual([NONE, null]);
  });
});

describe("whether the window is seen", () => {
  it("is told in the app now and at each change, until stopped", async () => {
    const shell = standInShell({ window_seen: false });
    const { app } = await import("./app");
    const heard: boolean[] = [];
    const stop = await app().window.onSeen!((seen) => heard.push(seen));
    expect(heard).toEqual([false]);
    shell.tell("window:seen", true);
    stop();
    shell.tell("window:seen", false);
    expect(heard).toEqual([false, true]);
  });

  it("is not told where the shell has no word on it: a page, or none", async () => {
    const [{ page }, { none }] = [await import("./page"), await import("./none")];
    expect([page().window.onSeen, none.window.onSeen]).toEqual([undefined, undefined]);
  });
});

describe.each(["app", "page"] as const)("what a talk's two windows say to each other, in the shell of the %s,", (which) => {
  it("goes to the other, as it was said, until it is closed", async () => {
    const shell = standInShell();
    await presentingIn(which);
    const { toPresenter, toTalk } = await import("../../ui/presenter/link");
    const [talk, presenter]: [unknown[], unknown[]] = [[], []];
    const there = toPresenter((a) => talk.push(a));
    const back = toTalk((t) => presenter.push(t));
    await Promise.all([there.ready, back.ready]);
    const image = { is: "image", talk: "t", name: "held:1", url: "data:," } as const;
    there.send(image);
    back.send({ is: "here" });
    if (which === "app") {
      // (the shell takes it to the window named)
      expect(shell.lines.slice(-2)).toEqual([
        'plugin:event|emit_to {"target":{"kind":"AnyLabel","label":"presenter"},"event":"talk:told","payload":{"is":"image","talk":"t","name":"held:1","url":"data:,"}}',
        'plugin:event|emit_to {"target":{"kind":"AnyLabel","label":"main"},"event":"talk:asked","payload":{"is":"here"}}',
      ]);
      shell.tell("talk:told", image);
      shell.tell("talk:asked", { is: "here" });
    }
    await vi.waitFor(() => expect([talk, presenter]).toEqual([[{ is: "here" }], [image]]));
    there.close();
    back.send({ is: "here" });
    if (which === "app") shell.tell("talk:asked", { is: "here" });
    there.send(image);
    await new Promise((done) => setTimeout(done, 20));
    expect([talk.length, presenter.length]).toEqual([1, 1]);
    back.close();
  });
});

describe("a talk's two windows, where one cannot reach the other,", () => {
  it.each(["page", "none"] as const)("are ready at once and say nothing: %s", async (which) => {
    vi.stubGlobal("BroadcastChannel", undefined);
    await presentingIn(which);
    const { toPresenter } = await import("../../ui/presenter/link");
    const link = toPresenter(() => undefined);
    await link.ready;
    link.send({ is: "image", talk: "t", name: "held:1", url: "data:," });
    link.close();
  });

  it("have the shell said in the presenter's view too, before it asks for the talk", () => {
    const entry = readFileSync(new URL("../../presenter.tsx", import.meta.url), "utf8");
    const at = entry.indexOf('import "./lib/platform/start";');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(entry.indexOf('from "./ui/presenter/link";'));
  });
});
