// A name found in a dictionary on this computer before any service is asked (./nameLookupRun; docs/EDITOR-2D.md, *A name looked up*):
// a made-up dictionary of ten entries and a made-up service, every request to each counted - nothing goes out, no plugin is run.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import type { PluginWorker } from "../../../../lib/plugins/process";
import { answersSaid, lookedUpNotAdded } from "../quickAddSmiles";
import { fitting, foundOf, inTurn, isHere, lookUpAsked, NAMES_HERE_ROLE, NAMES_ROLE, NOT_READ, onlyFound, whereAsked } from "./nameLookup";
import { KeptAnswers, LOOKUP_HERE_MS, LOOKUP_MS, lookUpName, lookUpNames, lookUpRow, readyToLookUp, type LookupSteps } from "./nameLookupRun";

/** Ten entries, made up: names, and the structure each stands for - "twin oil" stands for two. */
const TEN = [
  { id: "T 1", names: ["methane", "メタン"], smiles: "C" },
  { id: "T 2", names: ["ethane", "エタン"], smiles: "CC" },
  { id: "T 3", names: ["propane", "プロパン"], smiles: "CCC" },
  { id: "T 4", names: ["methanol", "メタノール"], smiles: "CO" },
  { id: "T 5", names: ["ethanol", "エタノール", "酒精"], smiles: "CCO" },
  { id: "T 6", names: ["1-propanol", "twin oil"], smiles: "CCCO" },
  { id: "T 7", names: ["2-propanol", "twin oil"], smiles: "CC(C)O" },
  { id: "T 8", names: ["acetone", "アセトン"], smiles: "CC(C)=O" },
  { id: "T 9", names: ["benzene", "ベンゼン"], smiles: "c1ccccc1" },
  { id: "T 10", names: ["water", "水"], smiles: "O" },
];

const HOST = "names.example.org";
const dictionary = { id: "dictionary", name: "Names dictionary", version: "1.0.0", roles: [NAMES_HERE_ROLE] } as unknown as PythonPlugin;
const service = { id: "service", name: "Names Service", version: "1.0.0", roles: [NAMES_ROLE], roleHosts: { names: [HOST] } } as unknown as PythonPlugin;
const other = { id: "other", name: "Other Service", version: "1.0.0", roles: [NAMES_ROLE], roleHosts: { names: ["other.example.org"] } } as unknown as PythonPlugin;

/** What the made-up dictionary answers to `find_name`. */
function answered({ name, most }: { name: string; most: number }) {
  const found = TEN.filter((e) => e.names.includes(name)).map((e) => ({ id: e.id, title: e.names[0], smiles: e.smiles }));
  return found.length ? { found: found.slice(0, most), more: Math.max(0, found.length - most), unasked: [] } : { none: true };
}

/** The steps of a look-up, each request counted by its plugin; `at` what a service gives for any name - none, unless it says. */
function steps(over: Partial<LookupSteps> = {}, at: unknown = { none: true }) {
  const asked: { by: string; name: string; ms?: number }[] = [];
  const s: LookupSteps = {
    ask: vi.fn(async () => true),
    allowed: () => true,
    offline: () => false,
    ready: async () => true,
    worker: vi.fn(
      async (p: PythonPlugin) =>
        ({
          chem: {
            request: async (task: string, args: { name: string; most: number }, how?: { ms?: number }) => {
              expect(task).toBe("find_name");
              asked.push({ by: p.id, name: args.name, ms: how?.ms });
              return isHere(p) ? answered(args) : at;
            },
          },
        }) as unknown as PluginWorker,
    ),
    running: () => false,
    stop: vi.fn(async () => undefined),
    ...over,
  };
  return { s, asked, to: (id: string) => asked.filter((a) => a.by === id).length };
}

const record = { id: "S 1", page: `https://${HOST}/1`, title: "caffeine", smiles: "Cn1cnc2c1c(=O)n(C)c(=O)n2C" };

describe("a name in a dictionary on this computer", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is found there and asks no service: not one request, no question of the network", async () => {
    const { s, to } = steps({}, { found: [record], more: 0 });
    for (const e of TEN)
      for (const name of e.names.filter((n) => n !== "twin oil")) {
        const answers = await lookUpNames([dictionary, service, other], name, s);
        expect(onlyFound(answers)?.f, name).toMatchObject({ id: e.id, smiles: e.smiles });
        expect(answers.map((a) => a.by.id)).toEqual(["dictionary"]);
      }
    expect(to("dictionary")).toBe(TEN.flatMap((e) => e.names).length - 2);
    expect([to("service"), to("other")]).toEqual([0, 0]);
    expect(s.ask).not.toHaveBeenCalled();
  });

  it("not there, is asked of the services as before - all of them at once, each with its question - and the dictionary's none is no news where one has it", async () => {
    const { s, asked } = steps({}, { found: [record], more: 0 });
    const answers = await lookUpNames([dictionary, service, other], "caffeine", s);
    expect(asked.map((a) => a.by)).toEqual(["dictionary", "service", "other"]);
    expect(asked.map((a) => a.ms)).toEqual([LOOKUP_HERE_MS, LOOKUP_MS, LOOKUP_MS]);
    expect((s.ask as ReturnType<typeof vi.fn>).mock.calls.map(([r]) => (r as { purpose: string }).purpose)).toEqual([`lookup:service@${HOST}`, "lookup:other@other.example.org"]);
    expect(answers.map((a) => a.by.id)).toEqual(["service", "other"]);
    expect(answersSaid(answers)).toEqual({ none: null, errors: [expect.stringContaining("Other Service")] });
  });

  it("not there nor at a service, is said once, of all that were asked", async () => {
    const { s } = steps();
    const answers = await lookUpNames([dictionary, service], "no such name", s);
    expect(answersSaid(answers)).toEqual({ none: "Names dictionary and Names Service have no compound by this name", errors: [] });
    expect(lookedUpNotAdded("no such name", answers)).toBe("“no such name” was not added: Names dictionary and Names Service have no compound by this name.");
    expect(answersSaid(await lookUpNames([dictionary], "no such name", s)).none).toBe("Names dictionary has no compound by this name");
  });

  it("that two compounds share is offered as two, none drawn - and asks no service which", async () => {
    const { s, to } = steps();
    const answers = await lookUpNames([dictionary, service], "twin oil", s);
    expect(onlyFound(answers)).toBeNull();
    expect(answers).toHaveLength(1);
    expect(answers[0].found).toMatchObject({ found: [{ id: "T 6", smiles: "CCCO" }, { id: "T 7", smiles: "CC(C)O" }], more: 0 });
    expect(to("service")).toBe(0);
  });

  it("is found offline too; one not there says it is not, and that the service needs the network", async () => {
    const { s, to } = steps({ offline: () => true }, { found: [record], more: 0 });
    expect(onlyFound(await lookUpNames([dictionary, service], "エタノール", s))?.f.smiles).toBe("CCO");
    const answers = await lookUpNames([dictionary, service], "caffeine", s);
    expect(answersSaid(answers)).toEqual({ none: "Names dictionary has no compound by this name", errors: ["Names Service needs the network; Meno is offline"] });
    expect(to("service")).toBe(0);
    expect(s.ask).not.toHaveBeenCalled();
  });

  it("whose plugin was taken away while the field was open is asked of the services: before the look-up, or in the middle of it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // (taken away before: the row leaves it out, and the look-up with it)
    const row = lookUpRow("ethanol", [dictionary, service], (id) => id === "dictionary", false);
    expect(row).toMatchObject({ asking: [service], now: [service], says: "Look up “ethanol” at Names Service" });
    // (not known to the row yet: found not to be there as it is asked)
    const gone = steps({ ready: async (p) => p.id !== "dictionary" }, { found: [{ ...record, title: "ethanol", smiles: "CCO" }], more: 0 });
    const answers = await lookUpNames([dictionary, service], "ethanol", gone.s);
    expect(gone.asked.map((a) => a.by)).toEqual(["service"]);
    expect(onlyFound(answers)?.by.id).toBe("service");
    // (its worker stopped in the middle: its failure is not the look-up's end)
    const { s, to } = steps({}, { found: [record], more: 0 });
    const worker = s.worker;
    s.worker = async (p) => (p.id === "dictionary" ? ({ chem: { request: async () => Promise.reject(new Error("It was stopped.")) } } as unknown as PluginWorker) : worker(p));
    expect(onlyFound(await lookUpNames([dictionary, service], "ethanol", s))?.by.id).toBe("service");
    expect(to("service")).toBe(1);
  });

  it("let go of while the dictionary is read, goes to no service", async () => {
    const going = new AbortController();
    const { s, to } = steps();
    const worker = s.worker;
    s.worker = async (p) => (going.abort(), worker(p));
    await lookUpNames([dictionary, service], "caffeine", s, going.signal);
    expect(to("service")).toBe(0);
  });

  it("is kept as any answer known whole is: the same name reads the dictionary once", async () => {
    const { s, to } = steps({ kept: new KeptAnswers() });
    const first = await lookUpName(dictionary, "acetone", s);
    expect(await lookUpName(dictionary, "acetone", s)).toBe(first);
    expect(to("dictionary")).toBe(1);
  });
});

describe("a dictionary on this computer, beside the services", () => {
  it("is asked first, the services after - the order one list, which may be turned round, or all asked at once", () => {
    const all = [service, dictionary, other];
    expect(inTurn(all)).toEqual([[dictionary], [service, other]]);
    expect(inTurn(all, [[NAMES_ROLE], [NAMES_HERE_ROLE]])).toEqual([[service, other], [dictionary]]);
    expect(inTurn(all, [[NAMES_HERE_ROLE, NAMES_ROLE]])).toEqual([all]);
    // (a turn no plugin is of is no turn)
    expect(inTurn([service])).toEqual([[service]]);
    expect(whereAsked(all)).toBe("in Names dictionary, then at Names Service and Other Service");
    expect(whereAsked(all, [[NAMES_ROLE], [NAMES_HERE_ROLE]])).toBe("at Names Service and Other Service, then in Names dictionary");
    expect(whereAsked(all, [[NAMES_HERE_ROLE, NAMES_ROLE]])).toBe("in Names dictionary and at Names Service and Other Service");
    expect(whereAsked([service])).toBe("at Names Service");
    // (what a look-up goes out for: the services' purposes alone)
    expect(lookUpAsked(all)).toEqual({ where: "in Names dictionary, then at Names Service and Other Service", purposes: [`lookup:service@${HOST}`, "lookup:other@other.example.org"] });
    expect(lookUpAsked([dictionary])).toEqual({ where: "in Names dictionary", purposes: [] });
  });

  it("has its row under the field say where the name is asked, and why not where nothing can answer now", () => {
    const here = () => false;
    const said = (fit: PythonPlugin[], away: (id: string) => boolean, offline: boolean) => lookUpRow("水", fit, away, offline).says;
    expect(said([dictionary, service], here, false)).toBe("Look up “水” in Names dictionary, then at Names Service");
    // (offline: the dictionary alone answers now, the service still asked after it)
    expect(lookUpRow("水", [dictionary, service], here, true)).toEqual({ asking: [dictionary, service], now: [dictionary], says: "Look up “水” in Names dictionary" });
    expect(lookUpRow("水", [service], here, true)).toEqual({ asking: [service], now: [], says: "Names Service needs the network; Meno is offline" });
    // (the dictionary not added: never said to need the network)
    expect(said([dictionary], () => true, true)).toBe("Names dictionary is not added: add it in Settings, Plugins");
    expect(said([dictionary, service], (id) => id === "dictionary", true)).toBe("Names Service needs the network; Meno is offline");
    expect(said([dictionary, service], () => true, false)).toBe("Names dictionary and Names Service are not added: add them in Settings, Plugins");
  });

  it("is asked only what its manifest says it takes, under its own role", () => {
    const kana = { ...dictionary, roleAccepts: { [NAMES_HERE_ROLE]: { characters: ["kana", "kanji"] } } } as unknown as PythonPlugin;
    expect(fitting("アセトン", [kana, service])).toEqual([kana, service]);
    expect(fitting("acetone", [kana, service])).toEqual([service]);
  });

  it("is read as strictly as a service: whole, and with no page, as it has none - a page it gives, and the answer is refused", () => {
    const found = [{ id: "T 5", title: "ethanol", smiles: "CCO" }];
    expect(foundOf({ found, more: 0, unasked: [] }, 8, [])).toEqual({ found: [{ ...found[0], structureOnly: true }], more: 0, unasked: [] });
    for (const page of ["https://names.example.org/1", "file:///1", "", null]) expect(() => foundOf({ found: [{ ...found[0], page }], more: 0 }, 8, []), String(page)).toThrow(NOT_READ);
    // (a service's record without its page is none still)
    expect(() => foundOf({ found, more: 0 }, 8, [HOST])).toThrow(NOT_READ);
  });

  it("is started as a name is typed, offline and with nothing allowed - a service only once it may go out", async () => {
    const started = (over: Partial<LookupSteps>) => {
      const { s } = steps(over);
      readyToLookUp([dictionary, service], s);
      return vi.waitFor(() => expect(s.worker).toHaveBeenCalled()).then(() => (s.worker as ReturnType<typeof vi.fn>).mock.calls.map(([p]) => (p as PythonPlugin).id));
    };
    expect(await started({ offline: () => true })).toEqual(["dictionary"]);
    expect(await started({ allowed: () => false })).toEqual(["dictionary"]);
    expect(await started({})).toEqual(["dictionary", "service"]);
  });
});
