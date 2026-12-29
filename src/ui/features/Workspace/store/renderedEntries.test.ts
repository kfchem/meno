/**
 * A slide's step on a picture a Render made (docs/PRESENTING.md, *Steps*): rendered again, it is on the picture of the same molecule,
 * whatever came in besides - by the whole run, its jobs stand-ins, and through a file.
 */
import { describe, expect, it, vi } from "vitest";
import type { Job, JobAsk } from "../../../../lib/jobs";

const jobs = new Map<string, Job>();
vi.mock("../../../../lib/jobs", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/jobs")>()),
  startJob: async (ask: JobAsk) => {
    const id = `00000000-0000-4000-8000-${String(jobs.size + 1).padStart(12, "0")}`;
    jobs.set(id, { id, plugin: ask.plugin, program: ask.program, state: "done", created: Date.now(), started: 1000, ended: 2000 });
    return id;
  },
  listJobs: async () => [...jobs.values()],
  jobOf: async (id: string) => jobs.get(id)!,
  readJobLog: async () => ({ text: "", next: 0 }),
  jobFiles: async () => [],
  stopJob: async () => {},
  removeJob: async () => {},
  jobFolder: async (id: string) => `/jobs/${id}`,
}));
vi.mock("@tauri-apps/api/path", async (actual) => ({ ...(await actual<typeof import("@tauri-apps/api/path")>()), join: async (...parts: string[]) => parts.join("/") }));
vi.mock("@tauri-apps/plugin-fs", async (actual) => ({
  ...(await actual<typeof import("@tauri-apps/plugin-fs")>()),
  readFile: async () => Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0)),
}));
vi.mock("../../../../lib/plugins/installed", async (actual) => ({ ...(await actual<typeof import("../../../../lib/plugins/installed")>()), lookFor: async (_: string, name: string) => `/opt/${name}` }));
vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => ({
    version: "1",
    prepare: async () => ({ jobs: [{ entries: [0], program: "renderer", args: [], files: [], reads: [] }] }),
    collect: async () => ({ made: [{ file: "picture.png", media: "image/png" }] }),
  }),
}));

import { connectStoreToDocument, createEditorStore } from ".";
import { useNotices } from "../../../notices";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import { createWorkspaceDocument } from "../document";
import { thingsNamed } from "../presenting/slideSteps";
import { readWorkspace, workspaceText } from "../utils/workspace";
import type { Molecule3D } from "./types";
import { appsFiles } from "../../../../test/appsFiles";
import "../parts/all";

await appsFiles();

useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });
const RENDERER = PLUGINS.find((p) => p.steps.some((s) => s.kind === "render"))!.id;

/** Bromochlorofluoromethane without a name, of one hand or the other. */
const hand = (id: number, side: 1 | -1): Molecule3D => ({
  id,
  at: { x: 20 * id - 40, y: 0 },
  atoms: ([["C", 0, 0, 0], ["F", 1, 0, -0.3 * side], ["Cl", -0.5, 1, -0.3 * side], ["Br", -0.5, -1, -0.3 * side], ["H", 0, 0, side]] as const).map(([el, x, y, z]) => ({ el, x, y, z })),
  bonds: [1, 2, 3, 4].map((a2) => ({ a1: 0, a2, order: 1 })),
});
const water: Molecule3D = { id: 3, at: { x: 20, y: 0 }, atoms: [["O", 0], ["H", 1]].map(([el, x]) => ({ el: el as string, x: x as number, y: 0, z: 0 })), bonds: [{ a1: 0, a2: 1, order: 1 }] };

function editor() {
  const doc = createWorkspaceDocument(undefined, undefined, undefined, () => () => ({ x0: -2, x1: 2, y0: -2, y1: 2 }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, state: () => store.getState() };
}
/** Two hands and water in a set, rendered. */
async function rendered() {
  const e = editor();
  e.doc.edit("page", (d) => ({ ...d, slides: [{ id: 1, x: 0, y: 0, w: 4000, h: 2000 }], nextSlideId: 2, molecules3d: [hand(1, 1), hand(2, -1), water], nextMolecule3dId: 4 }));
  const set = e.state().addSet({ x0: -60, y0: -30, x1: 60, y1: 30 });
  const step = e.state().addStep("render", RENDERER, 150, 0);
  e.state().connect({ set }, step);
  await e.state().runStep(step);
  expect(e.state().pictures.map((p) => p.name)).toEqual([1, 2, 3].map((k) => `Render ${step}.${k}.png`));
  return e;
}
type Editor = ReturnType<typeof editor>;
/** A slide's step on each picture. */
const stepped = (e: Editor) =>
  e.doc.edit("steps", (d) => ({ ...d, slides: d.slides!.map((s) => ({ ...s, steps: d.pictures!.map((p, k) => ({ id: k + 1, motion: "in" as const, things: [{ thing: "picture" as const, id: p.id }], start: "click" as const, seconds: 0.5 })) })) }));
/** Each step by its id, and which of the pictures there now it is on, by its name's last number. */
const shown = (e: Editor) => (e.state().slides[0].steps ?? []).map((s) => [s.id, ...thingsNamed(s).map((t) => Number(/\.(\d+)\.png$/.exec(e.state().pictures.find((p) => "id" in t && p.id === t.id)?.name ?? "")?.[1]))]);
const lost = () => useNotices.getState().notices.filter((n) => n.id === "slide-steps-lost").length;
const saved = (e: Editor) => workspaceText(e.state());

describe("a step on a rendered picture", () => {
  it("is on the picture of the same molecule once one is taken out and the rest rendered again - undone and redone, the same", async () => {
    const e = await rendered();
    stepped(e);
    e.state().removeMolecule3d(1);
    await e.state().runStep(e.state().steps[0].id);
    expect(e.state().pictures).toHaveLength(2);
    // (the first's step gone, said; the second's on what is now the first picture)
    expect(shown(e)).toEqual([[2, 1], [3, 2]]);
    expect(lost()).toBe(1);
    useNotices.setState({ notices: [] });
    e.doc.undo();
    expect(shown(e)).toEqual([[1, 1], [2, 2], [3, 3]]);
    e.doc.redo();
    expect(shown(e)).toEqual([[2, 1], [3, 2]]);
    expect(lost()).toBe(0);
  });

  it.each([
    ["with its slide's steps", true],
    ["before its slide had steps", false],
  ])("is on it still once the file was saved %s, and opened", async (_, before) => {
    const e = await rendered();
    if (before) stepped(e);
    const text = saved(e);
    // (a file without steps says nothing of it; one with them never says which molecule of the page it was, whose number is given anew)
    expect(JSON.parse(text).pictures.map((p: { entry?: object }) => Object.keys(p.entry ?? {}))).toEqual(before ? [["at", "is"], ["at", "is"], ["at", "is"]] : [[], [], []]);
    const o = editor();
    o.state().openWorkspace(readWorkspace(text)!, true);
    expect(JSON.parse(saved(o)).pictures).toEqual(JSON.parse(text).pictures);
    if (!before) stepped(o);
    o.state().removeMolecule3d(1);
    await o.state().runStep(o.state().steps[0].id);
    expect(shown(o)).toEqual([[2, 1], [3, 2]]);
  });
});
