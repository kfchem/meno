import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import type { Platform } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

/** Longer than what is told takes to come across. */
const told = () => new Promise((done) => setTimeout(done, 5));
const STRUCTURE = { id: 7, record: "a record", name: "Document1" };

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("structures in Office documents, the platform %s,", (_, through) => {
  it("are asked for, given back and let go through the app's shell", async () => {
    const shell = standInShell({ ole_started_for_office: true, ole_in_use: true, ole_take_pending: [STRUCTURE] });
    const { setPlatform } = await import("./index");
    const { app } = await import("./app");
    setPlatform(through(app()));
    const o = await import("../ole");
    expect([await o.startedForOffice(), await o.officeInUse(), await o.takeOfficeStructures()]).toEqual([true, true, [STRUCTURE]]);
    await o.sendToOffice(7, "another", new Uint8Array([1, 0, 0, 0]));
    await o.letOfficeGo(7);
    expect(shell.lines.slice(-2)).toEqual(['ole_update {"id":7,"record":"another","emf":"AQAAAA=="}', 'ole_close {"id":7}']);
  });

  it("are told of as they are asked for and done with, until the watch is stopped", async () => {
    const shell = standInShell();
    const { setPlatform } = await import("./index");
    const { app } = await import("./app");
    setPlatform(through(app()));
    const heard: string[] = [];
    const stop = (await import("../ole")).watchOffice(() => heard.push("open"), (id) => heard.push(`close ${id}`), () => heard.push("idle"));
    await told();
    shell.tell("ole-open", null);
    shell.tell("ole-close", 7);
    shell.tell("ole-idle", null);
    await told();
    expect(heard).toEqual(["open", "close 7", "idle"]);
    stop();
    await told();
    shell.tell("ole-open", null);
    await told();
    expect(heard).toHaveLength(3);
  });
});

describe("where no document hands Meno a structure - a page, or no shell -", () => {
  it.each(["page", "none"])("there is none of it, and nothing is asked: %s", async (which) => {
    // (the desktop shell there to be asked, were it asked)
    const shell = standInShell({ ole_started_for_office: true, ole_in_use: true, ole_take_pending: [STRUCTURE] });
    const { setPlatform } = await import("./index");
    const p = which === "page" ? (await import("./page")).page() : (await import("./none")).none;
    expect(p.office).toBeNull();
    setPlatform(p);
    const o = await import("../ole");
    expect([await o.startedForOffice(), await o.officeInUse(), await o.takeOfficeStructures()]).toEqual([false, false, []]);
    o.watchOffice(vi.fn(), vi.fn(), vi.fn())();
    await o.sendToOffice(7, "another", new Uint8Array(4));
    await o.letOfficeGo(7);
    expect(shell.lines).toEqual([]);
  });
});
