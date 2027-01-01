import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crossed, plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import type { Platform } from "./types";
import { measured } from "../../testing/timeouts";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

/** Longer than what is told takes to come across. */
const told = () => new Promise((done) => setTimeout(done, 5));
const AT = { workspace: "t", conversation: 1 };
const CODE = { code: "K7Q2-M9XD", until: 5 };
const BRIDGE = { bridge: "/b/bridge.py", root: "/t/meno" };

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("programs outside Meno, the platform %s,", (_, through) => {
  it("are given a code for one conversation, and answered, through the app's shell", async () => {
    const shell = standInShell({ entrance_command: BRIDGE, entrance_code: CODE });
    const e = through((await import("./app")).app()).entrance!;
    await e.reset();
    expect(await e.command("p", { greeting: "Hello.", tools: [] })).toEqual(BRIDGE);
    expect(await e.code(AT, "frame")).toEqual(CODE);
    await e.scope(AT, "page");
    await e.cancel(AT);
    await e.end(AT);
    await e.end(AT, true);
    await e.answer({ pair: 2, n: 3, ok: false, text: "No." });
    await e.answer({ pair: 2, n: 4, ok: true, text: "A picture.", picture: { mime: "image/png", base64: "iVBORw==" } });
    expect(shell.lines).toEqual([
      "entrance_reset {}",
      'entrance_command {"plugin":"p","tools":{"greeting":"Hello.","tools":[]}}',
      'entrance_code {"workspace":"t","conversation":1,"scope":"frame"}',
      'entrance_scope {"workspace":"t","conversation":1,"scope":"page"}',
      'entrance_cancel {"workspace":"t","conversation":1}',
      'entrance_end {"workspace":"t","conversation":1}',
      'entrance_end {"workspace":"t","conversation":1,"closed":true}',
      'entrance_answer {"pair":2,"n":3,"ok":false,"text":"No."}',
      'entrance_answer {"pair":2,"n":4,"ok":true,"text":"A picture.","picture":{"mime":"image/png","base64":"iVBORw=="}}',
    ]);
  });

  it("are heard on this window alone, each thing told by its own listener, until the watch is stopped", async () => {
    const shell = standInShell();
    const e = through((await import("./app")).app()).entrance!;
    const heard: unknown[] = [];
    const stop = await e.watch((x) => heard.push(["joined", x]), (x) => heard.push(["call", x]), (x) => heard.push(["ended", x]), (x) => heard.push(["code ended", x]));
    const listens = shell.lines.map((l) => JSON.parse(l.slice(l.indexOf("{"))) as { event: string; target: unknown });
    expect(listens.map((l) => l.event)).toEqual(["entrance:joined", "entrance:call", "entrance:ended", "entrance:code_ended"]);
    for (const l of listens) expect(l.target).toEqual({ kind: "Window", label: "main" });
    const joined = { ...AT, pair: 2, scope: "frame", client: "a program", folder: "/work", code: CODE.code, at: 4 };
    const call = { ...AT, pair: 2, n: 1, tool: "list", args: { what: ["atom:1"] } };
    shell.tell("entrance:joined", joined);
    shell.tell("entrance:call", call);
    shell.tell("entrance:ended", { ...AT, pair: 2, why: "left" });
    shell.tell("entrance:code_ended", { ...AT, why: "timed out" });
    await told();
    const all = [["joined", joined], ["call", call], ["ended", { ...AT, pair: 2, why: "left" }], ["code ended", { ...AT, why: "timed out" }]];
    expect(heard).toEqual(all);
    stop();
    await told();
    for (const { event } of listens) shell.tell(event, call);
    await told();
    expect(heard).toEqual(all);
  });
});

describe("the tools a program outside Meno is given", () => {
  it("are plain data, the same on the other side", async () => {
    const { outsideTools } = await import("../../ui/features/Workspace/conversation/outside");
    const tools = outsideTools();
    expect(tools.tools.length).toBeGreaterThan(3);
    expect(crossed(tools, "tools")).toEqual(tools);
  }, measured(1_550));
});

describe("where no program outside Meno reaches it - a page, or no shell -", () => {
  it.each(["page", "none"])("there is no entrance, nothing is asked, and why is said: %s", async (which) => {
    // (the desktop shell there to be asked, were it asked)
    const shell = standInShell({ entrance_command: BRIDGE, entrance_code: CODE });
    vi.doMock("../roles/worker", async (real) => ({ ...(await real<object>()), rolePlugin: () => ({ id: "p" }) }));
    const { setPlatform } = await import("./index");
    const p = which === "page" ? (await import("./page")).page() : (await import("./none")).none;
    expect(p.entrance).toBeNull();
    setPlatform(p);
    const o = await import("../../ui/features/Workspace/conversation/outside");
    await expect(o.entranceCommand()).rejects.toThrow("Meno's backend is not there");
    expect(shell.lines).toEqual([]);
    vi.doUnmock("../roles/worker");
  });
});
