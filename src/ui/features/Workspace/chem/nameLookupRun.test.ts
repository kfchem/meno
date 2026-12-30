import { describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import type { PluginWorker } from "../../../../lib/plugins/process";
import { KeptAnswers, lookUpName, lookUpNames, MENO_WORK_OUT, notAddedSaid, offlineSaid, readyToLookUp, type LookupSteps } from "./nameLookupRun";
import "../../../../testing/cleaningThere";

// (a hand-written record in the answer's shape: no answer fetched from any service)
const HOST = "names.example.org";
const record = {
  id: "ID 2244",
  page: `https://${HOST}/compound/2244`,
  title: "aspirin",
  smiles: "CC(=O)OC1=CC=CC=C1C(=O)O",
  formula: "C9H8O4",
  charge: 0,
  centres: { defined: 0, undefined: 0 },
  doubleBonds: { defined: 0, undefined: 0 },
  parts: 1,
};
const plugin = { id: "finder", name: "Names Service", roleHosts: { names: [HOST] } } as unknown as PythonPlugin;

function steps(over: Partial<LookupSteps> = {}, answer: unknown = { found: [record], more: 0 }) {
  const request = vi.fn(async () => answer);
  const s: LookupSteps = {
    ask: vi.fn(async () => true),
    allowed: () => true,
    offline: () => false,
    ready: async () => true,
    worker: vi.fn(async () => ({ chem: { request } }) as unknown as PluginWorker),
    running: () => false,
    stop: vi.fn(async () => undefined),
    ...over,
  };
  return { s, request };
}

describe("a name looked up", () => {
  it("asks nothing and sends nothing for a plugin that cannot run - taken away, or its set-up not done - and says so", async () => {
    const { s, request } = steps({ ready: async () => false });
    expect(await lookUpName(plugin, "aspirin", s)).toEqual({ error: "Names Service is not added: add it in Settings, Plugins." });
    expect(s.ask).not.toHaveBeenCalled();
    expect(s.worker).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it("goes to the plugin's worker as find_name, the most asked for said, and comes back read strictly", async () => {
    const { s, request } = steps();
    expect(await lookUpName(plugin, "  aspirin ", s)).toEqual({ found: [record], more: 0 });
    expect(request).toHaveBeenCalledWith("find_name", { name: "aspirin", most: 8, unasked: true }, { ms: 90_000, signal: undefined });
    // (asked each time - the backend keeps the yes; with nothing to keep answers in, twice looked up, twice sent)
    await lookUpName(plugin, "aspirin", s);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("sends nothing where the person says no, where Meno is offline, or where the name is empty or too long", async () => {
    for (const [over, name, said] of [
      [{ ask: async () => false }, "aspirin", `Nothing was sent: looking names up at ${HOST} was not allowed.`],
      [{ offline: () => true }, "aspirin", "Names Service needs the network; Meno is offline"],
      [{}, "  ", "A name of 1 to 300 characters is looked up"],
      [{}, "x".repeat(301), "A name of 1 to 300 characters is looked up"],
    ] as [Partial<LookupSteps>, string, string][]) {
      const { s, request } = steps(over);
      expect(await lookUpName(plugin, name, s)).toEqual({ error: said });
      expect(request).not.toHaveBeenCalled();
      expect(s.worker).not.toHaveBeenCalled();
    }
  });

  it("starts its worker again where it ran before the yes - that one goes out nowhere - and not where it was allowed already", async () => {
    let granted = false;
    const { s } = steps({ allowed: () => granted, running: () => true, ask: async () => ((granted = true), true) });
    await lookUpName(plugin, "aspirin", s);
    expect(s.stop).toHaveBeenCalledWith("finder", "Names Service was started again: it may now look names up");
    const again = steps({ running: () => true });
    await lookUpName(plugin, "aspirin", again.s);
    expect(again.s.stop).not.toHaveBeenCalled();
  });

  it("refuses an answer it does not read, whole", async () => {
    const { s } = steps({}, { found: [{ ...record, page: "https://elsewhere.example.net/x" }], more: 0 });
    await expect(lookUpName(plugin, "aspirin", s)).rejects.toThrow("The plugin that looks names up gave what Meno does not read");
  });

  it("works out what is said of each structure given alone where several are offered - and leaves one the service told all of as it came", async () => {
    const { formula: _f, charge: _c, centres: _s, doubleBonds: _d, parts: _p, ...alone } = record;
    const worked: string[] = [];
    const workOut = { molblock: async (smiles: string) => (worked.push(smiles), null), pause: async () => undefined, ms: 3000 };
    const { s } = steps({ workOut }, { found: [alone, { ...record, id: "ID 1" }], more: 0 });
    // (no MOL block for its SMILES here: nothing more to say of it, so it comes as given, marked as given alone)
    expect((await lookUpNames([plugin], "aspirin", s))[0].found).toEqual({ found: [{ ...alone, structureOnly: true }, { ...record, id: "ID 1" }], more: 0 });
    expect(worked).toEqual([record.smiles]);
  });

  it("works nothing out for the one compound found among all the answers: it is drawn at once, no row saying anything of it", async () => {
    const { formula: _f, charge: _c, centres: _s, doubleBonds: _d, parts: _p, ...alone } = record;
    const molblock = vi.fn(async () => null);
    const { s } = steps({ workOut: { molblock, pause: async () => undefined, ms: 3000 } }, { found: [alone], more: 0 });
    expect((await lookUpNames([plugin], "aspirin", s))[0].found).toEqual({ found: [{ ...alone, structureOnly: true }], more: 0 });
    expect(molblock).not.toHaveBeenCalled();
    // (one from each of two plugins: two to choose from, so each is)
    await lookUpNames([plugin, { ...plugin, id: "second" } as PythonPlugin], "aspirin", s);
    expect(molblock).toHaveBeenCalledTimes(2);
  });

  it("keeps what was found, and that there is none, by plugin, version and name: the same name again asks nothing of anyone - an error is asked again", async () => {
    const kept = new KeptAnswers();
    const { s, request } = steps({ kept }, { found: [record], more: 0, unasked: [] });
    const first = await lookUpName(plugin, "aspirin", s);
    // (offline since, and the plugin's worker gone: there all the same)
    const later = steps({ kept, offline: () => true, ready: async () => false });
    expect(await lookUpName(plugin, " aspirin ", later.s)).toEqual(first);
    expect(later.request).not.toHaveBeenCalled();
    expect(later.s.ask).not.toHaveBeenCalled();
    await lookUpName(plugin, "caffeine", s);
    await lookUpName({ ...plugin, version: "2.0.0" } as PythonPlugin, "aspirin", s);
    await lookUpName({ ...plugin, id: "second" } as PythonPlugin, "aspirin", s);
    expect(request).toHaveBeenCalledTimes(4);
    const none = steps({ kept }, { none: true });
    await lookUpName(plugin, "nothing", none.s);
    await lookUpName(plugin, "nothing", none.s);
    expect(none.request).toHaveBeenCalledTimes(1);
    const failing = steps({ kept }, { error: "The service is busy." });
    await lookUpName(plugin, "busy", failing.s);
    await lookUpName(plugin, "busy", failing.s);
    expect(failing.request).toHaveBeenCalledTimes(2);
  });

  it("keeps no answer short of an entry that could not be looked up, nor one of a plugin that does not say: the same name asks again - and a whole one, come then, is kept", async () => {
    const kept = new KeptAnswers();
    const short = steps({ kept }, { found: [record], more: 0, unasked: [{ id: "ID 2", title: "aspirin" }] });
    expect(await lookUpName(plugin, "aspirin", short.s)).toEqual({ found: [record], more: 0, unasked: [{ id: "ID 2", title: "aspirin" }] });
    await lookUpName(plugin, "aspirin", short.s);
    expect(short.request).toHaveBeenCalledTimes(2);
    // (a plugin made before it could say: what it found as before, asked each time)
    const older = steps({ kept }, { found: [record], more: 0 });
    expect(await lookUpName(plugin, "aspirin", older.s)).toEqual({ found: [record], more: 0 });
    await lookUpName(plugin, "aspirin", older.s);
    expect(older.request).toHaveBeenCalledTimes(2);
    const whole = steps({ kept }, { found: [record], more: 0, unasked: [] });
    await lookUpName(plugin, "aspirin", whole.s);
    await lookUpName(plugin, "aspirin", whole.s);
    expect(whole.request).toHaveBeenCalledTimes(1);
  });

  it("works out what the row says of the one compound found where another could not be looked up: it is offered, and still said to be short", async () => {
    const { formula: _f, charge: _c, centres: _s, doubleBonds: _d, parts: _p, ...alone } = record;
    const unasked = [{ id: "ID 2", title: "aspirin" }];
    const molblock = vi.fn(async () => null);
    const { s } = steps({ workOut: { molblock, pause: async () => undefined, ms: 3000 } }, { found: [alone], more: 0, unasked });
    expect((await lookUpNames([plugin], "aspirin", s))[0].found).toEqual({ found: [{ ...alone, structureOnly: true }], more: 0, unasked });
    expect(molblock).toHaveBeenCalledTimes(1);
  });

  it("keeps the last names asked, the oldest let go of", () => {
    const kept = new KeptAnswers(2);
    for (const n of ["a", "b", "c"]) kept.put(plugin, n, { none: true });
    expect(["a", "b", "c"].map((n) => !!kept.get(plugin, n))).toEqual([false, true, true]);
  });

  it("let go of, sends nothing more and hands its signal to the plugin's worker, so that it is held on it no longer", async () => {
    const stop = new AbortController();
    const { s, request } = steps({ ask: async () => (stop.abort(), true) });
    await expect(lookUpName(plugin, "aspirin", s, stop.signal)).rejects.toThrow("let go of");
    expect(s.worker).not.toHaveBeenCalled();
    const going = new AbortController();
    const sent = steps();
    await lookUpNames([plugin], "aspirin", sent.s, going.signal);
    expect(sent.request).toHaveBeenCalledWith("find_name", { name: "aspirin", most: 8, unasked: true }, { ms: 90_000, signal: going.signal });
    expect(request).not.toHaveBeenCalled();
  });

  it("starts, before a name is sent, the worker of a plugin allowed already that can run - asking nothing, sending nothing - and no other", async () => {
    const settled = () => new Promise((go) => setTimeout(go, 0));
    const started = async (over: Partial<LookupSteps>) => {
      const { s, request } = steps(over);
      readyToLookUp([plugin], s);
      await settled();
      expect(s.ask).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
      return (s.worker as ReturnType<typeof vi.fn>).mock.calls.length;
    };
    expect(await started({})).toBe(1);
    expect(await started({ allowed: () => false })).toBe(0);
    expect(await started({ offline: () => true })).toBe(0);
    expect(await started({ ready: async () => false })).toBe(0);
    expect(await started({ running: () => true })).toBe(0);
    // (one that cannot start says nothing here: it says so when a name is sent)
    const failing = vi.fn(async () => Promise.reject(new Error("no")));
    expect(await started({ worker: failing })).toBe(1);
  });
});

describe("a name looked up at several plugins", () => {
  const other = { id: "other", name: "Other Names", roleHosts: { names: ["other.example.org"] } } as unknown as PythonPlugin;

  it("asks each at once and waits for every answer, each with who gave it, in the plugins' order - a failure one plugin's answer, not the others' end", async () => {
    const order: string[] = [];
    const { s } = steps({
      worker: vi.fn(async (p: PythonPlugin) => ({
        chem: {
          request: async () => {
            if (p.id === "other") throw new Error("The service is busy.");
            await new Promise((go) => setTimeout(go, 5));
            order.push(p.id);
            return { found: [record], more: 0 };
          },
        },
      })) as unknown as LookupSteps["worker"],
    });
    const answers = await lookUpNames([plugin, other], "aspirin", s);
    expect(answers.map((a) => a.by)).toEqual([
      { id: "finder", name: "Names Service" },
      { id: "other", name: "Other Names" },
    ]);
    expect(answers[0].found).toEqual({ found: [record], more: 0 });
    expect(answers[1].found).toEqual({ error: "The service is busy." });
    expect(order).toEqual(["finder"]);
    // (each asked whether names may go to its own hosts, one question each)
    expect((s.ask as ReturnType<typeof vi.fn>).mock.calls.map(([r]) => (r as { purpose: string }).purpose)).toEqual(["lookup:finder@names.example.org", "lookup:other@other.example.org"]);
  });

  it("says, before anything is asked, that they need the network or are not added - each by its name", () => {
    expect(offlineSaid([plugin])).toBe("Names Service needs the network; Meno is offline");
    expect(offlineSaid([plugin, other])).toBe("Names Service and Other Names need the network; Meno is offline");
    expect(notAddedSaid([plugin])).toBe("Names Service is not added: add it in Settings, Plugins");
    expect(notAddedSaid([plugin, other])).toBe("Names Service and Other Names are not added: add them in Settings, Plugins");
  });
});

describe("a structure a service gave only as a SMILES, worked out as Meno does it", () => {
  it("is the MOL block of Meno's own drawing of it - a name after it ignored - and none where Meno does not read it", async () => {
    const block = await MENO_WORK_OUT.molblock("CC(=O)OC1=CC=CC=C1C(=O)O aspirin");
    expect(block).toContain("M  V30 COUNTS 13 13 ");
    expect(await MENO_WORK_OUT.molblock("CC(C")).toBeNull();
  });
});
