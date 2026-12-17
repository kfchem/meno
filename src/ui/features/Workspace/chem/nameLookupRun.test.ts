import { describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import type { PluginWorker } from "../../../../lib/plugins/process";
import { lookUpName, lookUpNames, MENO_WORK_OUT, notAddedSaid, offlineSaid, type LookupSteps } from "./nameLookupRun";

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
    expect(request).toHaveBeenCalledWith("find_name", { name: "aspirin", most: 8 }, 90_000);
    // (asked each time - the backend keeps the yes; nothing kept here: twice looked up, twice sent)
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

  it("works out what is said of a structure given alone, each at once - and leaves one the service told all of as it came", async () => {
    const { formula: _f, charge: _c, centres: _s, doubleBonds: _d, parts: _p, ...alone } = record;
    const worked: string[] = [];
    const workOut = { molblock: async (smiles: string) => (worked.push(smiles), null), pause: async () => undefined, ms: 3000 };
    const { s } = steps({ workOut }, { found: [alone, { ...record, id: "ID 1" }], more: 0 });
    // (no MOL block for its SMILES here: nothing more to say of it, so it comes as given, marked as given alone)
    expect(await lookUpName(plugin, "aspirin", s)).toEqual({ found: [{ ...alone, structureOnly: true }, { ...record, id: "ID 1" }], more: 0 });
    expect(worked).toEqual([record.smiles]);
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
