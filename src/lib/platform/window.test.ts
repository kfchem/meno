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
    documentElement: {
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
