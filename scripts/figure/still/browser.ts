/**
 * A browser of the Chromium family already on this machine, started without
 * a window to draw Meno's pictures in (README.md): found, started with a
 * throwaway profile and its debugging port on the loopback only, spoken to
 * over the DevTools protocol with Node's own WebSocket, and ended by its
 * process id. Nothing is downloaded or installed.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/** The environment variable that names the browser to use, before any other is looked for. */
export const BROWSER_VARIABLE = "STILL_BROWSER";

/** The environment variable that chooses the GPU (`gpu`) over the browser's own software drawing (`software`, the default). */
export const GL_VARIABLE = "STILL_GL";

/** WebGL by ANGLE on SwiftShader, the browser's own software GL, allowed for WebGL: the same on any machine, with or without a GPU or a screen (README.md says why). */
const SOFTWARE_GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

/**
 * The options the browser is started with, besides its profile and port:
 * the new headless mode (no window, no screen needed); the software GL
 * unless `STILL_GL` is `gpu` (`env`); and none of its own traffic to the
 * network. Any other value of `STILL_GL` is an error.
 */
export function browserOptions(env: Record<string, string | undefined> = process.env): string[] {
  const gl = env[GL_VARIABLE] ?? "software";
  if (gl !== "software" && gl !== "gpu") throw new Error(`${GL_VARIABLE} is "${gl}": give gpu or software.`);
  return ["--headless", ...(gl === "software" ? SOFTWARE_GL : []), ...QUIET];
}

/** Options that keep the browser's own traffic off the network. */
const QUIET = [
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-sync",
  "--disable-extensions",
  "--disable-default-apps",
  "--disable-client-side-phishing-detection",
  "--disable-domain-reliability",
  "--no-pings",
  "--metrics-recording-only",
];

/** Where a Chromium-family browser is usually found on `platform`: paths to look at, and names to look for on the PATH. */
export function browserPlaces(platform: NodeJS.Platform, env: Record<string, string | undefined>): { paths: string[]; names: string[] } {
  if (platform === "darwin") {
    const apps = ["Google Chrome", "Chromium", "Microsoft Edge", "Brave Browser"];
    const roots = ["/Applications", ...(env.HOME ? [join(env.HOME, "Applications")] : [])];
    return { paths: roots.flatMap((r) => apps.map((a) => join(r, `${a}.app`, "Contents", "MacOS", a))), names: [] };
  }
  if (platform === "win32") {
    const roots = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter((r): r is string => !!r);
    const exes = [join("Google", "Chrome", "Application", "chrome.exe"), join("Chromium", "Application", "chrome.exe"), join("Microsoft", "Edge", "Application", "msedge.exe"), join("BraveSoftware", "Brave-Browser", "Application", "brave.exe")];
    return { paths: roots.flatMap((r) => exes.map((e) => join(r, e))), names: [] };
  }
  return { paths: ["/opt/google/chrome/chrome"], names: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable", "brave-browser"] };
}

/** The names of what is in the folder `dir`, none where it cannot be read. */
export function listed(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * The browsers that headless-browser tools keep under the home folder on
 * Linux, newest version first within each tool: Playwright's
 * `~/.cache/ms-playwright/<any>/chrome-linux*` `/chrome`, then Puppeteer's
 * `~/.cache/puppeteer/chrome/<any>/chrome-linux64/chrome`. `list` names what
 * is in a folder (`listed`; the test's to replace).
 */
export function cachedBrowsers(home: string, list: (dir: string) => string[] = listed): string[] {
  const newestFirst = (names: string[]) => [...names].sort().reverse();
  const playwright = join(home, ".cache", "ms-playwright");
  const puppeteer = join(home, ".cache", "puppeteer", "chrome");
  return [
    ...newestFirst(list(playwright)).flatMap((d) => newestFirst(list(join(playwright, d)).filter((e) => e.startsWith("chrome-linux"))).map((e) => join(playwright, d, e, "chrome"))),
    ...newestFirst(list(puppeteer)).map((d) => join(puppeteer, d, "chrome-linux64", "chrome")),
  ];
}

/**
 * Where a browser is looked for, in this order: the one `STILL_BROWSER`
 * names (`named`, the only place then); else the usual places of the
 * platform (`browserPlaces` paths), the usual names along the PATH, and, on
 * Linux, the caches of headless-browser tools under the home folder
 * (`cachedBrowsers`). `list` names what is in a folder.
 */
export function browserSearch(
  env: Record<string, string | undefined> = process.env,
  platform: NodeJS.Platform = process.platform,
  list: (dir: string) => string[] = listed,
): { named: string | null; looked: string[] } {
  const named = env[BROWSER_VARIABLE] || null;
  if (named) return { named, looked: [named] };
  const { paths, names } = browserPlaces(platform, env);
  const onPath = (env.PATH ?? "").split(delimiter).filter(Boolean);
  const cached = platform === "linux" && env.HOME ? cachedBrowsers(env.HOME, list) : [];
  return { named: null, looked: [...paths, ...names.flatMap((n) => onPath.map((d) => join(d, n))), ...cached] };
}

/**
 * The browser to draw with: the one the environment variable names, or the
 * first of the usual ones found (`browserSearch`); none, where there is
 * none - and a variable naming one that is not there is an error.
 */
export function foundBrowser(
  env: Record<string, string | undefined> = process.env,
  platform: NodeJS.Platform = process.platform,
  exists: (path: string) => boolean = existsSync,
  list: (dir: string) => string[] = listed,
): string | null {
  const { named, looked } = browserSearch(env, platform, list);
  if (named) {
    if (!exists(named)) throw new Error(`${BROWSER_VARIABLE} names ${named}, which is not there.`);
    return named;
  }
  return looked.find(exists) ?? null;
}

/** What to say where no browser is found. */
export const NO_BROWSER = `No Chromium-family browser was found: set ${BROWSER_VARIABLE} to the path of one (Google Chrome, Chromium, Microsoft Edge).`;

/**
 * A page in the browser: an expression evaluated in it, its value given
 * back; a command of the DevTools protocol sent to it (`send`: a key, the
 * pointer), or to the whole browser (`browser`); and its events heard (`on`: what it says in its console).
 */
export type Page = {
  evaluate<T>(expression: string): Promise<T>;
  send<T>(method: string, params?: object): Promise<T>;
  browser<T>(method: string, params: object): Promise<T>;
  on(method: string, heard: (params: unknown) => void): void;
};

/**
 * `withPage` given a page of the browser at `path` opened at `url`, once
 * `ready` (an expression) is true in it; the browser ended afterwards, by
 * its process id, and its profile folder deleted (`profileRemoved`: tried again for a few
 * seconds, a warning and no error where it stays), however `withPage` ends
 * - an interrupt too (`endedOnSignal`). Started with `options`.
 */
export async function withBrowserPage<T>(path: string, url: string, ready: string, withPage: (page: Page) => Promise<T>, options: readonly string[] = browserOptions()): Promise<T> {
  const profile = mkdtempSync(join(tmpdir(), "meno-still-profile-"));
  const child = spawn(path, [...options, `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  // (interrupted: the browser ended and its profile deleted all the same)
  const signals = (["SIGINT", "SIGTERM"] as const).map((s) => [s, () => void endedOnSignal(s, child, profile)] as const);
  for (const [s, h] of signals) process.once(s, h);
  try {
    const socket = await devtools(child);
    try {
      const cdp = protocol(socket);
      const { targetId } = await cdp.send<{ targetId: string }>("Target.createTarget", { url });
      const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
      const page: Page = {
        browser: (method, params) => cdp.send(method, params),
        async evaluate<V>(expression: string) {
          const r = await cdp.send<{ result: { value?: V }; exceptionDetails?: { text: string; exception?: { description?: string } } }>(
            "Runtime.evaluate",
            { expression, awaitPromise: true, returnByValue: true },
            sessionId,
          );
          if (r.exceptionDetails) throw new Error(`the page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
          return r.result.value as V;
        },
        send: <V>(method: string, params: object = {}) => cdp.send<V>(method, params, sessionId),
        on: (method, heard) => cdp.on(method, sessionId, heard),
      };
      // (the page loaded and its module run)
      const until = Date.now() + 60_000;
      while (!(await page.evaluate<boolean>(ready).catch(() => false))) {
        if (Date.now() > until) throw new Error("the page did not load in the browser");
        await new Promise((done) => setTimeout(done, 100));
      }
      return await withPage(page);
    } finally {
      socket.close();
    }
  } finally {
    for (const [s, h] of signals) process.off(s, h);
    await ended(child);
    await profileRemoved(profile);
  }
}

/** How long, and how often, the removal of the profile folder is tried: the browser may write a last file just after it has ended. */
export type RemovalWait = { every: number; upto: number };
const PROFILE_WAIT: RemovalWait = { every: 250, upto: 5000 };

/**
 * The folder `profile` removed, tried again every `wait.every` ms for up to
 * `wait.upto` ms while it is still being written. If it still cannot be
 * removed, a warning with its path is given to `warn` and nothing is thrown:
 * the pictures are drawn by then and must not be lost to a clean-up. `remove` is the removal itself (the test's to replace). True
 * where it is gone.
 */
export async function profileRemoved(profile: string, wait: RemovalWait = PROFILE_WAIT, warn: (line: string) => void = (line) => console.warn(line), remove: (path: string) => void = (path) => rmSync(path, { recursive: true, force: true })): Promise<boolean> {
  const until = Date.now() + wait.upto;
  for (;;) {
    try {
      remove(profile);
      return true;
    } catch (e) {
      if (Date.now() >= until) {
        warn(`The browser's profile folder could not be removed and was left at ${profile}: ${e instanceof Error ? e.message : String(e)}`);
        return false;
      }
      await new Promise((done) => setTimeout(done, wait.every));
    }
  }
}

/** The usual exit status after `signal`: 128 and its number. */
const SIGNAL_STATUS = { SIGINT: 130, SIGTERM: 143 } as const;

/**
 * What an interrupt does while the browser is up: `child` ended by its
 * process id, its `profile` folder deleted, and the script ended with the
 * signal's usual status (`exit`, Node's own where not given).
 */
export async function endedOnSignal(
  signal: keyof typeof SIGNAL_STATUS,
  child: ChildProcess,
  profile: string,
  exit: (code: number) => void = (code) => process.exit(code),
): Promise<void> {
  try {
    await ended(child);
  } finally {
    await profileRemoved(profile);
    exit(SIGNAL_STATUS[signal]);
  }
}

/** The browser ended by its process id, waited for. */
async function ended(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null || child.pid == null) return;
  const gone = new Promise<void>((done) => child.once("exit", () => done()));
  process.kill(child.pid);
  await Promise.race([gone, new Promise((done) => setTimeout(done, 5000))]);
  if (child.exitCode === null && child.signalCode === null) process.kill(child.pid, "SIGKILL");
}

/** Lines of the browser's error output that say it could not make its sandbox. */
const SANDBOX_LINE = /No usable sandbox|setuid sandbox|namespace sandbox|Failed to move to new namespace|clone\(\) failed|user namespaces?/i;

/**
 * Why the browser did not start, from all of its error output `said`: where
 * it says it could not make its sandbox, that said plainly with what a
 * person can do (the sandbox is never to be turned off); otherwise the end
 * of the output, as it is.
 */
export function startFailure(said: string): string {
  const all = said.trim();
  const line = all.split(/\r?\n/).find((l) => SANDBOX_LINE.test(l));
  if (line)
    return `this machine does not let the browser make its sandbox (${line.trim().slice(0, 200)}). A browser installed from its maker's system package works where a copy in a home folder is refused.`;
  return all.slice(-500);
}

/** The browser's DevTools socket, on the loopback, from where it says it listens. */
function devtools(child: ChildProcess): Promise<WebSocket> {
  return new Promise((done, failed) => {
    let said = "";
    const timer = setTimeout(() => failed(new Error(`the browser did not open its DevTools port: ${startFailure(said)}`)), 30_000);
    child.once("exit", (code) => {
      clearTimeout(timer);
      failed(new Error(`the browser ended (${code}) before it opened its DevTools port: ${startFailure(said)}`));
    });
    child.once("error", (e) => {
      clearTimeout(timer);
      failed(new Error(`the browser could not be started: ${e.message}`));
    });
    child.stderr!.on("data", (b: Buffer) => {
      said += b.toString();
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(said);
      if (!m) return;
      clearTimeout(timer);
      const url = new URL(m[1]);
      if (url.hostname !== "127.0.0.1") return failed(new Error(`the browser listens on ${url.hostname}, not the loopback`));
      const socket = new WebSocket(url);
      socket.onopen = () => done(socket);
      socket.onerror = () => failed(new Error("the browser's DevTools port could not be reached"));
    });
  });
}

/** The DevTools protocol over `socket`: a command sent, its answer awaited. */
function protocol(socket: WebSocket) {
  let next = 1;
  const waiting = new Map<number, { done: (v: unknown) => void; failed: (e: Error) => void }>();
  const hearing: { method: string; sessionId: string; heard: (params: unknown) => void }[] = [];
  socket.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: { message: string }; method?: string; params?: unknown; sessionId?: string };
    if (m.method) for (const h of hearing) if (h.method === m.method && h.sessionId === m.sessionId) h.heard(m.params);
    const w = m.id != null ? waiting.get(m.id) : undefined;
    if (!w) return;
    waiting.delete(m.id!);
    if (m.error) w.failed(new Error(m.error.message));
    else w.done(m.result);
  };
  socket.onclose = () => {
    for (const w of waiting.values()) w.failed(new Error("the browser closed its DevTools port"));
    waiting.clear();
  };
  return {
    on(method: string, sessionId: string, heard: (params: unknown) => void): void {
      hearing.push({ method, sessionId, heard });
    },
    send<T>(method: string, params: object, sessionId?: string): Promise<T> {
      const id = next++;
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      return new Promise<T>((done, failed) => waiting.set(id, { done: done as (v: unknown) => void, failed }));
    },
  };
}

/** True where `message` (a start failure from `startFailure`) says the browser could not make its sandbox. */
export function sandboxRefused(message: string): boolean {
  return message.includes("does not let the browser make its sandbox");
}
