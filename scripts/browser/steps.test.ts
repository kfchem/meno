/** A workspace with a workflow that has been run (./page/steps.ts), opened where the plugins that ran it are, and where none can be had, as in a page in a browser: each step says the same. */
import { afterEach, describe, expect, it } from "vitest";
import { platform, setPlatform } from "../../src/lib/platform";
import { page } from "../../src/lib/platform/page";
import { setInstalled } from "../../src/lib/plugins/known";
import { createWorkspaceDocument } from "../../src/ui/features/Workspace/document";
import { connectStoreToDocument, storeOf } from "../../src/ui/features/Workspace/store";
import { openSaved } from "../../src/ui/features/Workspace/utils/readEach";
import { byOf } from "../../src/ui/features/Workspace/workflow/doers";
import { stateOf } from "../../src/ui/features/Workspace/workflow/flow";
import { updateStep } from "../../src/ui/features/Workspace/workflow/model";
import { workspaceIn } from "../../src/ui/views/openFile";
import { withSteps } from "./page/steps";

const here = platform();
afterEach(() => setPlatform(here));

const opened = async (bytes: Uint8Array) => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  await openSaved(store, workspaceIn("steps.meno", bytes) ?? "", true);
  return doc.getState();
};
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
});
