import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import type { Platform } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

const ENV = { os: "macos", host: "uv", lockPath: "plugins/p/1/requirements.lock", venvHome: "uv/plugin-p/venv", venvPythonRel: "bin/python", stampPath: "env-stamps/uv/plugin-p.json", pythonVersion: "3.12", purpose: "python-env:plugin-p", label: "Setting up P" } as const;

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("plugins, the platform %s,", (_, through) => {
  it("are listed, got, put in place and taken away by the app", async () => {
    const manifest = "{}";
    const shell = standInShell({ catalogue_get: (a: { fetch: boolean }) => (a.fetch ? { catalogue: { schema: 1 } } : null), plugin_stage: { stage: "s1", manifest }, plugins_installed: [{ id: "p", version: "1", dir: "/p", manifest, grammars: {} }], plugins_set_up_before: ["p"] });
    const plugins = through((await import("./app")).app()).plugins!;
    expect([await plugins.listed(true), await plugins.listed(false)]).toEqual([{ catalogue: { schema: 1 } }, null]);
    expect(await plugins.stage("p", "1")).toEqual({ stage: "s1", manifest });
    await plugins.commit("s1");
    await plugins.discard("s2");
    expect((await plugins.inPlace()).map((p) => p.id)).toEqual(["p"]);
    expect(await plugins.setUpBefore()).toEqual(["p"]);
    await plugins.removeFiles("p");
    expect(shell.lines).toEqual([
      'catalogue_get {"fetch":true}',
      'catalogue_get {"fetch":false}',
      'plugin_stage {"id":"p","version":"1"}',
      'plugin_commit {"stage":"s1"}',
      'plugin_discard {"stage":"s2"}',
      "plugins_installed {}",
      "plugins_set_up_before {}",
      'plugin_files_remove {"id":"p"}',
    ]);
  });

  it("have an environment made by the one of two that makes it, from the hosts named alone", async () => {
    const shell = standInShell({ py_env_setup_uv_here: true });
    const plugins = through((await import("./app")).app()).plugins!;
    await plugins.setUp(ENV, ["example.org"]);
    await plugins.setUp({ ...ENV, host: "pixi" }, []);
    expect(await plugins.setUpFromHere(ENV)).toBe(true);
    expect(shell.lines).toEqual([
      `py_env_setup_uv ${JSON.stringify({ payload: { ...ENV, hosts: ["example.org"] } })}`,
      `py_env_setup_pixi ${JSON.stringify({ payload: { ...ENV, host: "pixi", hosts: [] } })}`,
      `py_env_setup_uv_here ${JSON.stringify({ payload: ENV })}`,
    ]);
  });

  it("have a worker heard line by line, until it is no longer listened to, and stopped, saying why where it was taken back", async () => {
    const shell = standInShell({ ext_spawn_sidecar: "w1" });
    const plugins = through((await import("./app")).app()).plugins!;
    const heard: unknown[] = [];
    const stops = [await plugins.onComplaint((m) => heard.push(["complains", m])), await plugins.onSaid((m) => heard.push(["says", m])), await plugins.onGone((id) => heard.push(["gone", id]))];
    expect(await plugins.start("/python", ["-u", "/worker.py"])).toBe("w1");
    const line = { id: "w1", line: '{"event":"ready"}' };
    shell.tell("ext:stdout", JSON.stringify(line));
    shell.tell("ext:stderr", JSON.stringify(line));
    shell.tell("ext:exit", JSON.stringify({ id: "w1", code: 1 }));
    await vi.waitFor(() => expect(heard).toHaveLength(3));
    expect(heard).toEqual(expect.arrayContaining([["says", line], ["complains", line], ["gone", "w1"]]));
    stops.forEach((stop) => stop());
    shell.tell("ext:stdout", JSON.stringify(line));
    await new Promise((done) => setTimeout(done, 5));
    expect(heard).toHaveLength(3);
    await plugins.kill("w1", false);
    await plugins.kill("w1", true);
    expect(shell.lines.filter((l) => l.startsWith("ext_"))).toEqual(['ext_spawn_sidecar {"payload":{"entry":"/python","args":["-u","/worker.py"]}}', 'ext_kill {"id":"w1"}', 'ext_kill {"id":"w1","takenBack":true}']);
  });

  it("know this computer at once, as the shell names it", async () => {
    standInShell();
    const { setPlatform } = await import("./index");
    setPlatform(through((await import("./app")).app()));
    const { processorHere, systemHere } = await import("../plugins/here");
    expect([systemHere(), processorHere()]).toEqual(["macos", "aarch64"]);
  });
});

describe("where no plugin can be added - a page, or no shell -", () => {
  it.each(["page", "none"])("nothing is asked of a shell, no system is known, and what is asked for is refused in words: %s", async (which) => {
    // (the desktop shell there to be asked, were it asked)
    const shell = standInShell({ plugins_installed: [], model_key_held: true, program_where: { path: "/p" } });
    const { setPlatform } = await import("./index");
    const p = which === "page" ? (await import("./page")).page() : (await import("./none")).none;
    expect(p.plugins).toBeNull();
    setPlatform(p);
    const { forThisSystem, processorHere, systemHere } = await import("../plugins/here");
    expect([systemHere(), processorHere(), forThisSystem({ systems: ["windows"] })]).toEqual([null, "", true]);
    const { refreshPlugins } = await import("../plugins/inPlace");
    await expect(refreshPlugins()).rejects.toThrow("Plugins run in the app only.");
    const { keyHeld } = await import("../roles/modelKey");
    expect(await keyHeld("p")).toEqual({ why: "Plugins run in the app only." });
    const { lookFor } = await import("../plugins/installed");
    expect(await lookFor("p", "p")).toBeNull();
    const { readPicture } = await import("../../ui/features/Workspace/utils/readFigure");
    expect(await readPicture({ sha256: "", media: "image/png" }, "plugin")).toEqual({ none: "Plugins run in the app only." });
    expect(shell.lines).toEqual([]);
  });
});
