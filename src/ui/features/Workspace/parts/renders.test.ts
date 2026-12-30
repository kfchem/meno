// Rendering asked for before its part (./renders) has come: kept and then done, by a menu's row and by a step.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import "../../../../test/pluginsInPlace";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import { SRC } from "../../../../testing/importsReached";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { renderScene } from "../render/renderScene";
import { connectStoreToDocument, storeOf } from "../store";
import { giveLater, type Doors } from "./registry";
import "../../../../testing/runsThere";

// (a job begun is told by its scene, and goes no further)
const begun = vi.hoisted(() => [] as string[]);
vi.mock("../../../../lib/jobs", async (real) => ({
  ...(await real<object>()),
  startJob: async (job: { files: { name: string; text: string }[] }) => {
    begun.push(job.files.find((f) => f.name === "scene.gltf")!.text);
    throw new Error("no program here");
  },
}));
vi.mock("../../../../lib/plugins/installed", async (real) => ({ ...(await real<object>()), lookFor: async () => "/opt/p" }));
vi.mock("../../../../lib/calc/workers", async (real) => ({
  ...(await real<object>()),
  pluginClient: async () => ({ version: "1", prepare: async () => ({ jobs: [{ entries: [0], program: "p", args: [], files: [], reads: [] }] }) }),
}));

const settled = () => new Promise((r) => setTimeout(r, 20));

it("a step run before the part has come writes its scene once it is there; one whose part does not come says so, nothing begun, and the next run asks anew", async () => {
  useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });
  const asked: { come: (door: Doors["renders"]) => void; fail: (why: unknown) => void }[] = [];
  giveLater("renders", () => new Promise((come, fail) => asked.push({ come, fail })));
  const doc = createWorkspaceDocument();
  doc.edit("make 3D structure", (d) => addMolecule3d(d, { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0, y: 0.76, z: 0.59 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 } }));
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = store.getState;
  const set = st().addSet({ x0: -60, y0: -30, x1: 60, y1: 30 });
  const at = st().addStep("render", PLUGINS.find((p) => p.steps.some((s) => s.kind === "render"))!.id, 150, 0);
  st().connect({ set }, at);
  const said = () => st().steps.find((s) => s.id === at)!.ran?.said;

  const lost = st().runStep(at);
  await settled();
  expect([asked.length, begun.length, said()]).toEqual([1, 0, undefined]);
  asked[0].fail("no file");
  await lost;
  expect(begun).toHaveLength(0);
  expect(said()).toBe("It could not be started: Render: a part of Meno could not be loaded, so nothing was done. Try again to load it once more.");

  const ran = st().runStep(at);
  await settled();
  expect([asked.length, begun.length]).toEqual([2, 0]);
  asked[1].come({ renderScene } as Doors["renders"]);
  await ran;
  expect(begun).toHaveLength(1);
  expect(JSON.parse(begun[0]).asset.version).toBe("2.0");
  expect(said()).toBe("It could not be started: no program here");
});

it("each row that asks for a render, or opens a panel of styles, does so with the part there: its card and its panels are drawn by the door alone", () => {
  const code = readFileSync(join(SRC, "ui/features/Workspace/Workspace.tsx"), "utf8");
  const times = (what: string) => code.split(what).length - 1;
  expect([times("askRender("), times('doWith("renders", store, () => askRender(')]).toEqual([2, 2]);
  expect([times("openArrowStyle("), times('doWith("looks", store, () => openArrowStyle(')]).toEqual([1, 1]);
  expect([times("run: openStyle"), times('run: () => doWith("looks", store, openStyle)')]).toEqual([0, 1]);
  for (const drawn of ["{renders && rendering && renderer() && (", "{renders && <renders.Frames />}", "looks && <looks.Document ", "looks && <looks.Arrow "]) expect(code, drawn).toContain(drawn);
});
