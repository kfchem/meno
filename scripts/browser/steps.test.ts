/** A workspace with a workflow that has been run (./page/steps.ts), opened where the plugins that ran it are, and where none can be had, as in a page in a browser: each step says the same. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readMenoFile } from "../../src/lib/doc/menoFile";
import { platform, setPlatform } from "../../src/lib/platform";
import { page } from "../../src/lib/platform/page";
import { useReaders } from "../../src/lib/calc/workers";
import { setInstalled } from "../../src/lib/plugins/known";
import { createWorkspaceDocument } from "../../src/ui/features/Workspace/document";
import { connectStoreToDocument, storeOf } from "../../src/ui/features/Workspace/store";
import { openSaved } from "../../src/ui/features/Workspace/utils/readEach";
import { doerNamed, howKept } from "../../src/ui/features/Workspace/workflow/doerKept";
import { byOf } from "../../src/ui/features/Workspace/workflow/doers";
import { cardState } from "../../src/ui/features/Workspace/workflow/cardState";
import { stateOf } from "../../src/ui/features/Workspace/workflow/flow";
import { findJobFiles, holdJobFilesOf, jobsToKeep, logHad } from "../../src/ui/features/Workspace/workflow/keptJobs";
import { runViews } from "../../src/ui/features/Workspace/workflow/runViews";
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
    expect(had.filter((s) => s.startsWith("conformers"))).toEqual(["done", "changed", "failed", "stopped", "ready", "running"].map((s) => `conformers ${s}`));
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
    expect(named.filter(([, by]) => by).map(([, , name]) => name)).toEqual([...Array<string>(6).fill("Sketchkit"), "Lumen", "Meno"]);
    put();
    setPlatform(page());
    const d = await opened(bytes);
    expect(cards(d)).toEqual(named);
    expect(d.steps!.filter((s) => s.by && s.by !== "meno").map((s) => !!howKept(s))).toEqual([true, true, true, true, false, false, true]);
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

  it("shows the log and the output the file kept, in a page in a browser, and offers no log it has not; and says of a step saved while it ran that it was running, no more", async () => {
    const bytes = await withSteps();
    put();
    setPlatform(page());
    const file = readMenoFile(bytes);
    await holdJobFilesOf(file);
    const { doc, store } = await openedDoc(workspaceIn("steps.meno", bytes)!);
    const steps = doc.getState().steps!;
    expect(steps.filter((s) => s.ran?.jobs || s.running).map((s) => [stateOf(doc.getState(), s, byOf(s)), logHad(s)])).toEqual([["done", true], ["failed", false], ["stopped", false], ["running", false]]);
    await store.getState().showStepLog(steps.find((s) => s.ran?.jobs)!.id);
    expect(doc.getState().texts!.map((t) => t.text)).toEqual(["Made up: three conformers of ethanol\n"]);
    const left = steps.find((s) => s.running)!;
    const view = runViews({ steps, jobsSeen: {}, readying: {}, menoWorking: {}, passes: {}, quietAfter: 10 }).get(left.id)!;
    expect(view.waiting).toBe(false);
    expect(cardState("running", undefined, view.view, Date.now())).toEqual({ icon: "running", text: "Running", tone: "base" });
    // (saved there, the log goes with it from the page, and a job the file kept nothing of is left so, nothing said)
    const kept = await jobsToKeep(steps, undefined, undefined, findJobFiles("steps.meno", null, true));
    expect([kept.pending.length, kept.records.size, kept.notFound, kept.notHad]).toEqual([1, 1, [], 0]);
    // (where jobs are, it is looked for, and a log asked for, as ever)
    setPlatform({ ...page(), jobs: {} as never });
    expect(steps.filter((s) => s.ran?.jobs || s.running).map(logHad)).toEqual([true, true, true, true]);
    expect(runViews({ steps, jobsSeen: {}, readying: {}, menoWorking: {}, passes: {}, quietAfter: 10 }).get(left.id)!.waiting).toBe(true);
  });

  it("says of a step that takes nothing in, where no plugin can be had, that it is done while it is set as its run was, and changed once it is not", async () => {
    put();
    setPlatform(page());
    const d = await opened(await withSteps());
    const made = (options: Record<string, string>) => {
      const s = { id: 900, kind: "generate", by: "not-here", x: 0, y: 90, options, ran: { at: 1, ok: true, said: "3 structures", input: "of its plugin's version", options: { count: "3", seed: "7" } } } as unknown as NonNullable<Doc["steps"]>[number];
      return stateOf({ ...d, steps: [...d.steps!, s] }, s, "not-here");
    };
    expect([made({ count: "3" }), made({ count: "4" })]).toEqual(["done", "changed"]);
  });
});
