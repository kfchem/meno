// A plugin's set-up: its size said before, how far it has come while it runs, and ended as it is stopped.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConsentRequest, NetConnection } from "./net/network";

const files = new Map<string, string>();
const asked: ConsentRequest[] = [];
const commands: { cmd: string; args?: Record<string, unknown> }[] = [];
/** The backend's set-up under way: how it ends, given by each test, and whether it can be stopped yet. */
let ends: { ok: () => void; no: (why: string) => void } | null = null;
const backend = { begun: false, holds: 0 };

vi.mock("@tauri-apps/plugin-fs", () => ({
  BaseDirectory: { AppData: 1, Resource: 2, AppLocalData: 3 },
  exists: async (p: string) => files.has(p) || [...files.keys()].some((k) => k.startsWith(`${p}/`)),
  readTextFile: async (p: string) => {
    if (!files.has(p)) throw new Error(`no ${p}`);
    return files.get(p)!;
  },
  mkdir: async () => {},
}));
vi.mock("@tauri-apps/plugin-os", () => ({ platform: () => "macos", arch: () => "aarch64" }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => false,
  invoke: async (cmd: string, args?: Record<string, unknown>, options?: { headers?: Record<string, string> }) => {
    if (cmd === "write_app_file") return void files.set(decodeURIComponent(options!.headers!.rel), new TextDecoder().decode(args as unknown as Uint8Array));
    commands.push({ cmd, args });
    if (cmd === "py_env_python_path_uv") return "/data/venv/bin/python";
    if (cmd === "py_env_setup_uv" || cmd === "py_env_setup_uv_here") {
      // (its interpreter there from its first moments on, its packages not)
      files.set(PYTHON, "");
      backend.begun = true;
      // (`true`, of what is here already: it did)
      return new Promise<boolean>((ok, no) => (ends = { ok: () => ok(true), no }));
    }
    if (cmd === "py_env_setup_stop") {
      // (one only just asked for: not there to be stopped yet)
      if (!backend.begun || backend.holds-- > 0) return false;
      ends?.no("the set-up was stopped by you");
      return true;
    }
    if (cmd === "plugin_files") return { folder: "/data/files", missing: [], bytes: 0, changed: [], unreadable: [] };
  },
}));

(await import("../test/appsPlugins")).appsPlugins();
const { ensurePyEnv, packagesToFetch, pyEnvReady, SetUpStopped, stopSetUp, useDownloads, useFetched } = await import("./pyEnv");
const { useNetwork } = await import("./net/network");
const { PLUGINS } = await import("./calc/catalog");
const network = await import("./net/network");

const plugin = (id: string) => PLUGINS.find((p) => p.id === id)!;
const PYTHON = "uv/plugin-sketchkit/venv/bin/python";
const STAMP = "env-stamps/uv/plugin-sketchkit.json";
const stamp = () => JSON.parse(files.get(STAMP) ?? "{}") as { lockSha?: string; files?: string[] };
const LOCK = "alpha==1.0 \\\n    --hash=sha256:00\nbeta==2.0 \\\n    --hash=sha256:01\n";
const conn = (over: Partial<NetConnection>) =>
  ({ id: 1, taskId: "t", purpose: "python-env:plugin-sketchkit", label: "", host: "files.pythonhosted.org", port: 443, started: 1, ended: null, sent: 0, received: 0, outcome: "open", reason: null, ...over }) as NetConnection;
const till = async (what: () => boolean) => {
  for (let n = 0; n < 400 && !what(); n++) await new Promise((ok) => setTimeout(ok, 5));
  expect(what()).toBe(true);
};

describe("a plugin's set-up, its size, how far it has come, and stopped", () => {
  beforeEach(() => {
    files.clear();
    for (const id of ["sketchkit", "fragswap", "molgen"]) files.set(plugin(id).lock, LOCK);
    asked.length = commands.length = 0;
    ends = null;
    Object.assign(backend, { begun: false, holds: 0 });
    useNetwork.setState({ connections: [] });
    vi.spyOn(network, "askToConnect").mockImplementation(async (r) => (asked.push(r), true));
  });

  it("knows how much its packages are on this computer, by system and processor, and nothing where its manifest gives none", () => {
    expect(packagesToFetch(plugin("sketchkit"), "macos", "aarch64")).toBe(40e6);
    expect(packagesToFetch(plugin("sketchkit"), "macos", "x86_64")).toBe(44e6);
    expect(packagesToFetch(plugin("sketchkit"), "windows", "x86_64")).toBe(62e6);
    expect(packagesToFetch(plugin("sketchkit"), "linux", "x86_64")).toBeUndefined();
    expect(packagesToFetch(plugin("molgen"), "macos", "aarch64")).toBeUndefined();
  });

  it("says before it asks how much it downloads, and how much room it takes, each where it is known", async () => {
    const detail = async (id: string) => {
      const { setUpQuestions } = await import("./pyEnv");
      return (await setUpQuestions(`plugin-${id}`))[0].detail;
    };
    expect(await detail("sketchkit")).toContain("with the 2 packages it needs (about 40 MB to download), in its data folder");
    expect(await detail("fragswap")).toContain("with the 2 packages it needs (about 60 MB to download, 150 MB once set up), in its data folder");
    expect(await detail("molgen")).toContain("with the 2 packages it needs (about 900 MB once set up), in its data folder");
  });

  it("says how far its packages have come as a share of them, the tool's own download not counted, and none once all have come", async () => {
    const going = ensurePyEnv("plugin-sketchkit");
    await till(() => backend.begun);
    const share = () => useDownloads.getState().sketchkit;
    useNetwork.setState({ connections: [conn({ id: 1, host: "releases.astral.sh", received: 30e6 })] });
    expect(share()).toBeUndefined();
    useNetwork.setState({ connections: [conn({ id: 2, received: 10e6 })] });
    expect(share()).toBeCloseTo(0.25);
    useNetwork.setState({ connections: [conn({ id: 2, received: 10e6 }), conn({ id: 3, received: 20e6 })] });
    expect(share()).toBeCloseTo(0.75);
    useNetwork.setState({ connections: [conn({ id: 3, received: 30.5e6 })] });
    expect(share()).toBeUndefined();
    expect(useFetched.getState()).toEqual({});
    ends!.ok();
    await going;
    expect(useDownloads.getState()).toEqual({});
    expect(stamp().lockSha).toBeTruthy();
  });

  it("stopped: the backend's set-up is ended, and it says it was stopped, not that it failed; what is half made is not taken for whole", async () => {
    // (set up before, its environment taken away since: its record says it is whole)
    files.set(STAMP, JSON.stringify({ lockSha: await sha(LOCK), py: "3.12", files: ["f"] }));
    const going = ensurePyEnv("plugin-sketchkit").catch((e: unknown) => e);
    await till(() => backend.begun);
    // (the backend has nothing to stop yet at the first two asks: asked again)
    backend.holds = 2;
    await stopSetUp("plugin-sketchkit");
    const why = await going;
    expect(why).toBeInstanceOf(SetUpStopped);
    expect((why as Error).message).toBe("its set-up was stopped.");
    expect(commands.filter((c) => c.cmd === "py_env_setup_stop").map((c) => c.args)).toEqual(Array(3).fill({ purpose: "python-env:plugin-sketchkit" }));
    // (its interpreter is there, its packages are not: to be set up again - and what the user was told of still known)
    expect(files.has(PYTHON)).toBe(true);
    expect(stamp()).toEqual({ py: "3.12", files: ["f"] });
    expect(await pyEnvReady("plugin-sketchkit")).toBe(false);
    // (and again, from its start, to its end)
    backend.begun = false;
    const again = ensurePyEnv("plugin-sketchkit");
    await till(() => backend.begun);
    ends!.ok();
    await again;
    expect(await pyEnvReady("plugin-sketchkit")).toBe(true);
  });

  it("stopped while it is made of what is on this computer already: the same - never set up as ever then, nor taken for whole", async () => {
    files.set(STAMP, JSON.stringify({ lockSha: await sha(LOCK), py: "3.12" }));
    const going = ensurePyEnv("plugin-sketchkit", { fromHere: true }).catch((e: unknown) => e);
    await till(() => backend.begun);
    await stopSetUp("plugin-sketchkit");
    expect(await going).toBeInstanceOf(SetUpStopped);
    expect(asked).toEqual([]);
    expect(commands.map((c) => c.cmd).filter((c) => c.startsWith("py_env_setup_uv"))).toEqual(["py_env_setup_uv_here"]);
    expect(files.has(PYTHON)).toBe(true);
    expect(await pyEnvReady("plugin-sketchkit")).toBe(false);
  });

  it("stopped while it is still asked of: nothing is begun", async () => {
    let answer = (_: boolean) => {};
    vi.spyOn(network, "askToConnect").mockImplementation(() => new Promise((ok) => (answer = ok)));
    const going = ensurePyEnv("plugin-sketchkit").catch((e: unknown) => e);
    await new Promise((ok) => setTimeout(ok, 20));
    const stopped = stopSetUp("plugin-sketchkit");
    answer(true);
    expect(await going).toBeInstanceOf(SetUpStopped);
    await stopped;
    expect(commands.map((c) => c.cmd)).not.toContain("py_env_setup_uv");
  });

  it("stops the one asked for and no other, and nothing where none is under way", async () => {
    await stopSetUp("plugin-sketchkit");
    expect(commands).toEqual([]);
    const going = ensurePyEnv("plugin-sketchkit");
    await till(() => backend.begun);
    await stopSetUp("plugin-fragswap");
    ends!.ok();
    await going;
    expect(commands.map((c) => c.cmd)).not.toContain("py_env_setup_stop");
  });

  it("one that fails of itself says why it did", async () => {
    const going = ensurePyEnv("plugin-sketchkit").catch((e: unknown) => e);
    await till(() => backend.begun);
    ends!.no("uv pip install failed");
    expect(await going).toBe("uv pip install failed");
  });
});

describe("a plugin whose manifest gives no size of its packages", () => {
  it("says how much has come, from the first megabyte on", async () => {
    const orbit = PLUGINS.find((p) => !p.packageBytes && !p.env && p.id !== "sketchkit" && !p.downloads.length)!;
    files.set(orbit.lock, LOCK);
    Object.assign(backend, { begun: false, holds: 0 });
    vi.spyOn(network, "askToConnect").mockResolvedValue(true);
    const going = ensurePyEnv(orbit.profile);
    await till(() => backend.begun);
    const purpose = `python-env:${orbit.profile}`;
    useNetwork.setState({ connections: [conn({ id: 21, purpose, received: 400_000 })] });
    expect(useFetched.getState()).toEqual({});
    useNetwork.setState({ connections: [conn({ id: 21, purpose, received: 38_400_000 })] });
    expect(useFetched.getState()).toEqual({ [orbit.id]: 38_400_000 });
    expect(useDownloads.getState()).toEqual({});
    ends!.ok();
    await going;
    expect(useFetched.getState()).toEqual({});
  });
});

async function sha(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
