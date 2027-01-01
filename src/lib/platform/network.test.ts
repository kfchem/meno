import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import type { Platform } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

/** Longer than what is told takes to come across. */
const told = () => new Promise((done) => setTimeout(done, 5));
const TASK = { id: "t1", purpose: "ccd", label: "Components", started: 1 };
const CONNECTION = { id: 1, taskId: "t1", host: "files.wwpdb.org", port: 443, started: 1, sent: 0, received: 0, outcome: "open" };
const RECORD = { offline: true, granted: ["ccd"], tasks: [TASK], connections: [CONNECTION] };
const FOUND = { found: { HOH: "data_HOH" }, absent: [], missing: ["ATP"] };

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("the network, the platform %s,", (_, through) => {
  it("is recorded, allowed and stopped by the app, and components are fetched by it, from the hosts named alone", async () => {
    const shell = standInShell({ net_state: RECORD, ccd_components: FOUND });
    const n = through((await import("./app")).app()).network!;
    expect(await n.record()).toEqual(RECORD);
    await n.setOffline(false);
    await n.grant("ccd");
    await n.revoke("ccd");
    await n.noteBlocked("example.com", "kept from it");
    expect(await n.componentsKept(["HOH", "ATP"])).toEqual(FOUND);
    expect(await n.fetchComponents(["ATP"], ["files.wwpdb.org"])).toEqual(FOUND);
    expect(shell.lines).toEqual([
      "net_state {}",
      'net_set_offline {"offline":false}',
      'net_grant {"purpose":"ccd"}',
      'net_revoke {"purpose":"ccd"}',
      'net_note_blocked {"host":"example.com","reason":"kept from it"}',
      'ccd_components {"ids":["HOH","ATP"],"fetch":false}',
      'ccd_components {"ids":["ATP"],"fetch":true,"hosts":["files.wwpdb.org"]}',
    ]);
  });

  it("is kept up with, each task and connection told by its own listener, until the watch is stopped", async () => {
    const shell = standInShell();
    const n = through((await import("./app")).app()).network!;
    const heard: unknown[] = [];
    const stop = await n.watch((t) => heard.push(["task", t]), (c) => heard.push(["connection", c]));
    shell.tell("net:task", TASK);
    shell.tell("net:connection", CONNECTION);
    await told();
    expect(heard).toEqual([["task", TASK], ["connection", CONNECTION]]);
    stop();
    await told();
    shell.tell("net:task", TASK);
    shell.tell("net:connection", CONNECTION);
    await told();
    expect(heard).toHaveLength(2);
  });
});

describe("where Meno has no network of its own - a page, or no shell -", () => {
  it.each(["page", "none"])("nothing is asked of a shell, and components are not looked up, in words: %s", async (which) => {
    // (the desktop shell there to be asked, were it asked)
    const shell = standInShell({ net_state: RECORD, ccd_components: FOUND });
    const { setPlatform } = await import("./index");
    const p = which === "page" ? (await import("./page")).page() : (await import("./none")).none;
    expect(p.network).toBeNull();
    setPlatform(p);
    const { applyNetworkSettings, noteBlocked, revoke, setOffline, startNetwork, useNetwork } = await import("../net/network");
    await startNetwork();
    await noteBlocked("example.com", "kept from it");
    await applyNetworkSettings({ offline: false, granted: ["ccd"] });
    await revoke("ccd");
    await setOffline(true);
    expect(useNetwork.getState()).toMatchObject({ available: false, offline: true, granted: [], asking: null });
    const { componentsNamed } = await import("../net/components");
    await expect(componentsNamed(["ATP"])).rejects.toThrow("the dictionary is reached from the app only");
    expect(useNetwork.getState().asking).toBeNull();
    expect(shell.lines).toEqual([]);
  });
});
