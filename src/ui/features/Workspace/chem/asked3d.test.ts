/**
 * What a 3D structure needs a plugin for (chem/asked3d): one that leaves nothing open - ethanol, or butan-2-ol with its wedge drawn -
 * the plugin that makes structures in 3D alone, and where that one is missing it is the one named and offered; one drawn without a
 * configuration the same, its stereoisomers Meno's to count - or, where the chemist chose a plugin to find them, that plugin's
 * alone. The same from the page and through a conversation. The plugins stood in
 * for where their workers are started (lib/plugins/process): which of them are here is each test's to say, and each says what it was asked.
 */
import "../parts/all";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { butanol3d, ETHANOL_3D, testPrograms } from "../../../../testing/conversationPrograms";
import type { RoleId } from "../../../../lib/plugins/roles";

const here = vi.hoisted(() => ({ roles: [] as string[], started: [] as string[], asked: [] as string[], signals: [] as unknown[], refuses: null as string | null, finds: [1, -1] }));
vi.mock("@tauri-apps/api/core", async (actual) => ({ ...(await actual<object>()), invoke: async () => undefined }));
vi.mock("../../../../lib/calc/catalog", async (actual) => {
  const catalog = await actual<typeof import("../../../../lib/calc/catalog")>();
  const plugin = (role: string) => ({ id: `for-${role}`, name: `For ${role}`, version: "1", profile: role, roles: [role], roleOptions: {}, roleDraws: [] });
  return { ...catalog, pluginsFilling: (role: string) => (here.roles.includes(role) ? [plugin(role)] : []) };
});
vi.mock("../../../../lib/plugins/process", async (actual) => ({
  ...(await actual<object>()),
  workerRunning: () => true,
  workerOf: async (p: { id: string }) => {
    here.started.push(p.id);
    const chem = {
      asking: (more: { signal?: AbortSignal }) => {
        here.signals.push(more.signal);
        return chem;
      },
      request: async (op: string, args: Record<string, unknown>) => {
        here.asked.push(op);
        // (butan-2-ol's two, or those the test says it finds)
        if (op === "stereoisomers") return { free: !here.finds.length, isomers: here.finds.map((sense) => ({ configured: { centres: [{ atom: 1, neighbours: [0, 2, 4], sense }], doubles: [] }, smiles: "" })) };
        const heavy = (args.molblock as string).split("\n")[3].slice(0, 3).trim();
        const sense = (args.isomers as { centres?: { sense?: number }[] }[] | undefined)?.[0]?.centres?.[0]?.sense ?? 1;
        if (here.refuses) throw new ChemRefusal(here.refuses);
        return { isomers: [heavy === "3" ? ETHANOL_3D : butanol3d(sense)] };
      },
    };
    return { id: p.id, version: "1", chem };
  },
}));

const { NOMINAL_BOND_LENGTH: L } = await import("../../../../lib/chem/acs");
const { ChemRefusal } = await import("../../../../lib/roles/client");
const { noPluginSaid, useRoleOffer } = await import("../../../../lib/roles/worker");
const { useAppSettings } = await import("../../../../lib/settings/appSettings");
const { createWorkspaceDocument } = await import("../document");
const { connectStoreToDocument, createEditorStore } = await import("../store");
const { setConnectionMaker } = await import("../conversation/connections");
const { setPrograms } = await import("../conversation/programs");
const { scriptedModel } = await import("../conversation/scripted");
const { asked3d, makes3d, stereoAsked } = await import("./asked3d");
const { asksFirst, blocksOf, openIn } = await import("./blocks3d");
const { conformersOnPage } = await import("./make3d");
const { isomersToMake } = await import("./openStereo");
type Model = import("../store/types").Model;

const c = L * Math.cos(Math.PI / 6);
const ETHANOL: Model = {
  atoms: [
    { id: 1, el: "C", x: 2, y: 6, r: 0.3 },
    { id: 2, el: "C", x: 2 + c, y: 6 + L / 2, r: 0.3 },
    { id: 3, el: "O", x: 2 + 2 * c, y: 6, r: 0.3 },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
  ],
};
/** Butan-2-ol, its C-O bond plain or a wedge. */
const butanol = (stereo?: "up"): Model => ({
  atoms: [
    { id: 1, el: "C", x: 2, y: 6, r: 0.3 },
    { id: 2, el: "C", x: 2 + c, y: 6 + L / 2, r: 0.3 },
    { id: 3, el: "C", x: 2 + 2 * c, y: 6, r: 0.3 },
    { id: 4, el: "C", x: 2 + 3 * c, y: 6 + L / 2, r: 0.3 },
    { id: 5, el: "O", x: 2 + c, y: 6 + 1.5 * L, r: 0.3 },
  ],
  bonds: [
    { id: 6, a: 1, b: 2, order: 1 },
    { id: 7, a: 2, b: 3, order: 1 },
    { id: 8, a: 3, b: 4, order: 1 },
    { id: 9, a: 2, b: 5, order: 1, ...(stereo ? { stereo, narrow: 2 } : {}) },
  ],
});

/** The page's *3D structure*, as the menu makes it: what is open first, then - where nothing is to be asked - its conformers. */
async function onPage(model: Model): Promise<number | "asks"> {
  const [block] = blocksOf(model, model.atoms.map((a) => a.id));
  await makes3d();
  if (asksFirst(openIn(block, await isomersToMake(stereoAsked(), block.molblock, block.like, "all")))) return "asks";
  const { chem, stereo, options } = await asked3d(new AbortController().signal);
  return (await conformersOnPage(chem, stereo, block, "one", options, useAppSettings.getState())).length;
}

/** The same asked in a conversation over the page: whether it was made, what it answered, and how many molecules in 3D there are. */
async function inConversation(model: Model) {
  setPrograms({ ...testPrograms(), asked3d });
  setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "put", args: { what: "3D structure", of: "structure:1" } }] }, { text: "Done." }]));
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const frame = { x0: -5, y0: -5, x1: 70, y1: 45 };
  const id = store.getState().addConversation(frame)!;
  store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
  await store.getState().sendToConversation(id, "Go.");
  const said = doc.getState().conversations!.find((x) => x.id === id)!.said.flatMap((x) => (x.by === "tool" ? [{ ok: x.ok, answer: x.answer }] : []));
  setPrograms(null);
  setConnectionMaker(() => null);
  return { ...said[0], molecules: (doc.getState().molecules3d ?? []).length };
}

const withPlugins = (...roles: RoleId[]) => (here.roles = roles);
/** What Settings says of the plugins: which was chosen for each role, and those taken away. */
const chosen = (roles: Partial<Record<RoleId, string>>, removed: string[] = []) => useAppSettings.setState((s) => ({ ...s, plugins: { ...s.plugins, roles: roles as Record<string, string>, removed } }));

beforeEach(() => {
  withPlugins();
  here.started.length = 0;
  here.asked.length = 0;
  here.signals.length = 0;
  here.refuses = null;
  here.finds = [1, -1];
  chosen({});
  useRoleOffer.setState({ role: null });
});

describe("a 3D structure with no plugin here", () => {
  it("names, and offers, the plugin that makes structures in 3D for ethanol: nothing of it is open", async () => {
    await expect(onPage(ETHANOL)).rejects.toThrow("Needs a plugin: Structures in 3D, and their conformers.");
    expect(useRoleOffer.getState().role).toBe("conformers");
  });

  it("names, and offers, the same for butan-2-ol drawn without a wedge: a structure in 3D is what was asked for", async () => {
    await expect(onPage(butanol())).rejects.toThrow("Needs a plugin: Structures in 3D, and their conformers.");
    expect(useRoleOffer.getState().role).toBe("conformers");
    useRoleOffer.setState({ role: null });
    expect(await inConversation(butanol())).toEqual({ ok: false, answer: `No 3D structure could be made: ${noPluginSaid("conformers")}`, molecules: 0 });
    expect(useRoleOffer.getState().role).toBe("conformers");
  });

  it("says so in a conversation too", async () => {
    expect(await inConversation(ETHANOL)).toEqual({ ok: false, answer: `No 3D structure could be made: ${noPluginSaid("conformers")}`, molecules: 0 });
    expect(useRoleOffer.getState().role).toBe("conformers");
  });
});

describe("a 3D structure with only a plugin that makes structures in 3D", () => {
  beforeEach(() => withPlugins("conformers"));

  it("is made of ethanol, and of butan-2-ol with its wedge drawn: no other plugin asked for", async () => {
    expect(await onPage(ETHANOL)).toBe(1);
    expect(await onPage(butanol("up"))).toBe(1);
    expect(new Set(here.started)).toEqual(new Set(["for-conformers"]));
    expect(new Set(here.asked)).toEqual(new Set(["conformers"]));
    expect(useRoleOffer.getState().role).toBeNull();
  });

  it("is made of ethanol in a conversation", async () => {
    expect(await inConversation(ETHANOL)).toMatchObject({ ok: true, molecules: 1 });
    expect(useRoleOffer.getState().role).toBeNull();
  });

  it("is made of butan-2-ol drawn without a wedge, on the page and in a conversation: which is meant asked first, no other plugin asked for", async () => {
    expect(await onPage(butanol())).toBe("asks");
    expect(here.started).toEqual([]);
    expect(await inConversation(butanol())).toEqual({ ok: false, answer: expect.stringContaining('"stereoisomers" "one", or "all"'), molecules: 0 });
    // (and answered: each of its two, or one)
    const { chem, stereo, options } = await asked3d(new AbortController().signal);
    const made = (which: "one" | "all") => conformersOnPage(chem, stereo, blocksOf(butanol(), [1, 2, 3, 4, 5])[0], which, options, useAppSettings.getState());
    expect(await made("all")).toHaveLength(2);
    expect(await made("one")).toHaveLength(1);
    expect(new Set(here.asked)).toEqual(new Set(["conformers"]));
    expect(useRoleOffer.getState().role).toBeNull();
  });
});

describe("a 3D structure the plugin refuses", () => {
  const WORDS = "all 50 structures made of it came out as another stereoisomer";

  it("says why, on the page and in a conversation, where nothing is left open: never that a plugin for stereoisomers is needed", async () => {
    withPlugins("conformers");
    here.refuses = WORDS;
    for (const model of [ETHANOL, butanol("up")]) {
      await expect(onPage(model)).rejects.toThrow(WORDS);
      expect(await inConversation(model)).toEqual({ ok: false, answer: expect.stringContaining(WORDS), molecules: 0 });
    }
    expect(new Set(here.started)).toEqual(new Set(["for-conformers"]));
    expect(new Set(here.asked)).toEqual(new Set(["conformers"]));
    expect(useRoleOffer.getState().role).toBeNull();
  });

  it("says why too where the drawing leaves its stereoisomers open and none of them can be made", async () => {
    withPlugins("conformers", "stereoisomers");
    const [block] = blocksOf(butanol(), [1, 2, 3, 4, 5]);
    const { chem, stereo, options } = await asked3d(new AbortController().signal);
    const made = (which: "one" | "all") => conformersOnPage(chem, stereo, block, which, options, useAppSettings.getState());
    expect(await made("all")).toHaveLength(2);
    here.refuses = WORDS;
    await expect(made("all")).rejects.toThrow(WORDS);
    await expect(made("one")).rejects.toThrow(WORDS);
  });
});

describe("whose the stereoisomers of a drawing left open are, with both plugins here", () => {
  const CHOSEN = { stereoisomers: "for-stereoisomers" };
  const both = async (which: "one" | "all" = "all") => {
    const { chem, stereo, options } = await asked3d(new AbortController().signal);
    return conformersOnPage(chem, stereo, blocksOf(butanol(), [1, 2, 3, 4, 5])[0], which, options, useAppSettings.getState());
  };
  beforeEach(() => withPlugins("conformers", "stereoisomers"));

  it("Meno's, where nobody chose: no plugin that finds them started or asked, though one is here", async () => {
    expect(stereoAsked()).toBeNull();
    expect(await onPage(butanol())).toBe("asks");
    expect(await both()).toHaveLength(2);
    expect(await inConversation(butanol())).toMatchObject({ ok: false, answer: expect.stringContaining("either of 2 stereoisomers") });
    expect(new Set(here.started)).toEqual(new Set(["for-conformers"]));
    expect(new Set(here.asked)).toEqual(new Set(["conformers"]));
  });

  it("the plugin's, where it was chosen: asked first, once, for all of them, and what it finds taken as it is - never beside Meno's count", async () => {
    chosen(CHOSEN);
    expect(await onPage(butanol())).toBe("asks");
    expect([here.started, here.asked]).toEqual([["for-stereoisomers"], ["stereoisomers"]]);
    expect(await inConversation(butanol())).toMatchObject({ ok: false, answer: expect.stringContaining("either of 2 stereoisomers") });
    // (one of the two alone, by the plugin: one, though Meno counts two)
    here.finds = [-1];
    expect(await onPage(butanol())).toBe(1);
    expect(await both()).toHaveLength(1);
    // (and none that holds: made with its stereo free, no stereoisomer of Meno's put in)
    here.finds = [];
    expect(await isomersToMake(stereoAsked(), blocksOf(butanol(), [1, 2, 3, 4, 5])[0].molblock, undefined, "all")).toMatchObject({ count: 1, free: true, isomers: [{ centres: [], doubles: [] }] });
  });

  it("Meno's again, where the plugin chosen is taken away, or fills it no longer - and the plugin's once it is back", async () => {
    here.finds = [1];
    chosen(CHOSEN, ["for-stereoisomers"]);
    expect(await both()).toHaveLength(2);
    chosen(CHOSEN);
    expect(await both()).toHaveLength(1);
    withPlugins("conformers");
    expect(await both()).toHaveLength(2);
    expect(useAppSettings.getState().plugins.roles).toEqual(CHOSEN);
    withPlugins("conformers", "stereoisomers");
    expect(await both()).toHaveLength(1);
  });

  it("stays whose it was as one is made, the choice changed meanwhile: never two counts of one", async () => {
    here.finds = [1];
    const begun = await asked3d(new AbortController().signal);
    chosen(CHOSEN);
    expect(await conformersOnPage(begun.chem, begun.stereo, blocksOf(butanol(), [1, 2, 3, 4, 5])[0], "all", begun.options, useAppSettings.getState())).toHaveLength(2);
    expect(here.asked).not.toContain("stereoisomers");
  });

  it("lets the plugin chosen go as the making is stopped: asked with the same signal", async () => {
    chosen(CHOSEN);
    const { signal } = new AbortController();
    const { stereo } = await asked3d(signal);
    expect(here.signals).toEqual([signal]);
    const [block] = blocksOf(butanol(), [1, 2, 3, 4, 5]);
    await isomersToMake(stereo, block.molblock, undefined, "all");
    expect(here.signals).toEqual([signal, signal]);
    expect(here.started).toEqual(["for-conformers", "for-stereoisomers"]);
  });
});

it("a plugin for stereoisomers is asked for in two places alone, each where one was chosen: `stereoAsked`, wherever a drawing is made in 3D, and the step Stereoisomers - Generate reads what each it made leaves open itself", () => {
  const root = join(process.cwd(), "src");
  const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
  const asks = files.filter((f) => readFileSync(join(root, f), "utf8").includes('chemWorker("stereoisomers")')).map((f) => relative(root, join(root, f)).split("\\").join("/"));
  expect(asks.sort()).toEqual(["ui/features/Workspace/chem/asked3d.ts", "ui/features/Workspace/store/slices/stepRuns.ts"]);
  for (const f of asks) {
    const text = readFileSync(join(root, f), "utf8");
    expect([text.split('chemWorker("stereoisomers")').length, text.split('filledByMeno("stereoisomers")').length]).toEqual([2, 2]);
  }
});
