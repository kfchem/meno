/** A workspace with a workflow that has been run (./page/steps.ts), opened where the plugins that ran it are, and where none can be had, as in a page in a browser: each step says the same. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { platform, setPlatform } from "../../src/lib/platform";
import { page } from "../../src/lib/platform/page";
import { useReaders } from "../../src/lib/calc/workers";
import { setInstalled } from "../../src/lib/plugins/known";
import { createWorkspaceDocument } from "../../src/ui/features/Workspace/document";
import { connectStoreToDocument, storeOf } from "../../src/ui/features/Workspace/store";
import { openSaved } from "../../src/ui/features/Workspace/utils/readEach";
import { doerNamed, howKept } from "../../src/ui/features/Workspace/workflow/doerKept";
import { byOf } from "../../src/ui/features/Workspace/workflow/doers";
import { stateOf } from "../../src/ui/features/Workspace/workflow/flow";
import { updateStep } from "../../src/ui/features/Workspace/workflow/model";
import { workspaceIn } from "../../src/ui/views/openFile";
import lumen from "../../src/test/plugins/lumen/manifest.json?raw";
import sketchkit from "../../src/test/plugins/sketchkit/manifest.json?raw";
import { workspaceFile } from "../../src/ui/features/Workspace/utils/workspace";
import { withSteps } from "./page/steps";

const here = platform();
type Manifest = { id: string; version: string };
const put = (...manifests: string[]) => setInstalled(manifests.map((manifest) => { const { id, version } = JSON.parse(manifest) as Manifest; return { id, version, dir: `/data/plugins/${id}/${version}`, manifest, grammars: {} }; }));
beforeEach(() => put(sketchkit, lumen));
afterEach(() => setPlatform(here));

const openedDoc = async (saved: string) => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  await openSaved(store, saved, true);
  return { doc, store };
};
const opened = async (bytes: Uint8Array) => (await openedDoc(workspaceIn("steps.meno", bytes) ?? "")).doc.getState();
type Doc = Awaited<ReturnType<typeof opened>>;
const states = (d: Doc) => d.steps!.map((s) => `${s.kind} ${stateOf(d, s, byOf(s))}`);

describe("a workflow that has been run", () => {
  it("says of each step what it said, where no plugin can be had; and one set otherwise since, or whose input was changed, has changed", async () => {
    const bytes = await withSteps();
    const had = states(await opened(bytes));
    expect(had.filter((s) => s.startsWith("conformers"))).toEqual(["done", "changed", "failed", "stopped", "ready"].map((s) => `conformers ${s}`));
    setInstalled([]);
    // (where plugins could be there and one is not, as in the app: as ever)
    setPlatform({ ...page(), plugins: here.plugins ?? ({} as never) });
    expect(states(await opened(bytes)).filter((s) => s === "conformers done")).toEqual([]);
    setPlatform(page());
    const d = await opened(bytes);
    expect(states(d)).toEqual(had);
    const done = d.steps!.find((s) => s.kind === "conformers")!;
    const stateIn = (doc: Doc) => stateOf(doc, doc.steps!.find((s) => s.id === done.id)!, byOf(done));
    expect(stateIn(updateStep(d, done.id, { options: { ...done.options, [Object.keys(done.ran!.options!)[0]]: "another" } }))).toBe("changed");
    expect(stateIn({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => (i ? a : { ...a, el: "N" })) } })).toBe("changed");
  });

  it("names in every card the plugin that did it, and says its options, as where that plugin is; a file of before they were kept says what it said, and is not changed by being opened", async () => {
    const bytes = await withSteps();
    const cards = (d: Doc) => d.steps!.map((s) => [s.id, s.by, doerNamed(s, d.steps)?.name]);
    const had = await opened(bytes);
    const named = cards(had);
    expect(named.filter(([, by]) => by).map(([, , name]) => name)).toEqual(["Sketchkit", "Sketchkit", "Sketchkit", "Sketchkit", "Sketchkit", "Lumen", "Meno"]);
    put();
    setPlatform(page());
    const d = await opened(bytes);
    expect(cards(d)).toEqual(named);
    expect(d.steps!.filter((s) => s.by && s.by !== "meno").map((s) => !!howKept(s))).toEqual([true, true, true, true, false, true]);
    const text = workspaceIn("steps.meno", bytes)!;
    const before = text.replace(/,"doer":\{[^{}]*\}/g, "");
    expect([text.includes('"doer"'), before.includes('"doer"')]).toEqual([true, false]);
    const { doc, store } = await openedDoc(before);
    expect(states(doc.getState())).toEqual(states(d));
    expect(doerNamed(doc.getState().steps!.find((s) => s.by === "lumen")!, doc.getState().steps)!.name).toBe("a plugin Meno does not know the name of");
    expect(doc.history().dirty).toBe(false);
    expect(workspaceIn("steps.meno", (await workspaceFile(store.getState())).bytes)).not.toContain('"doer"');
  });

  it("says of a picture rendered with a plugin's look that it is done, by that plugin's version kept with it, and of one kept without that it has changed", async () => {
    const styling = { id: "styling", versions: ">=1.0.0 <2.0.0" };
    const renderer = JSON.parse(lumen) as Manifest;
    const looks = { ...renderer, id: "more-looks", name: "More looks", version: "1.0.0" };
    put(JSON.stringify({ ...renderer, interfaces: [{ id: "styling", version: "1.2.0" }] }), sketchkit, JSON.stringify({ id: looks.id, name: looks.name, version: looks.version, depends: [{ plugin: "lumen", versions: `>=${renderer.version} <100.0.0`, interfaces: [styling] }], presets: { interface: "styling", looks: [{ id: "felt", label: "Felt", file: "felt.py" }] } }));
    useReaders.setState({ state: { lumen: "added", sketchkit: "added", "more-looks": "added" }, problem: {} });
    const bytes = await withSteps("felt");
    const render = (d: Doc) => d.steps!.find((s) => s.kind === "render")!;
    const had = await opened(bytes);
    expect(render(had).ran!.doer).toMatchObject({ name: "Lumen", looks: ["more-looks@1.0.0"] });
    expect(stateOf(had, render(had), "lumen")).toBe("done");
    put();
    setPlatform(page());
    const d = await opened(bytes);
    expect(stateOf(d, render(d), "lumen")).toBe("done");
    const { doer, ...ran } = render(d).ran!;
    const { looks: _looks, ...without } = doer!;
    expect(stateOf(d, { ...render(d), ran: { ...ran, doer: without } }, "lumen")).toBe("changed");
  });
});
