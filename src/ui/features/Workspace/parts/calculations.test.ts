// A step's run where what runs one is fetched (docs/ARCHITECTURE.md, *A part fetched when it is needed*): asked for before it has come, it
// is kept and done once; nothing of the page is changed meanwhile, nor where it does not come.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as shell from "../../../../lib/platform";
import { tableOfText } from "../../../../lib/table";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { workspaceText } from "../utils/workspace";
import { notFetched, saidOn } from "./asked";
import { calculations } from "./calculations";
import { needsOf } from "./needs";
import { EVERY_PART, partsHere } from "../pageParts";
import { giveLater, part, type Doors } from "./registry";

const asked: { come: (door: Doors["calculations"]) => void; fail: (why: unknown) => void }[] = [];
beforeEach(() => {
  asked.length = 0;
  giveLater("calculations", () => new Promise((come, fail) => asked.push({ come, fail })));
});
afterEach(() => vi.restoreAllMocks());

const TABLE = tableOfText("a.csv", "n,E\n1,-3.2\n2,-4.1\n3,-1.0")!;

/** A page with a table wired to a step of Meno's own, that has not run. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const at = store.getState;
  const set = at().placeTable(TABLE, { x: 0, y: 0 }, "Table");
  const step = at().addStep("chart", "meno", 300, 0, { set });
  return { doc, store, at, step };
}
/** Words and state of a document with a step under way, as one saved while its job ran. */
const underWay = (d: WorkspaceDocument): WorkspaceDocument => (d.steps ? { ...d, steps: d.steps.map((s) => ({ ...s, running: { at: 1, input: "a", jobs: [{ id: "j1", label: "a" }] } as never })) } : d);

it("a document needs it for a run under way alone, and in a page that runs none for nothing", () => {
  const { doc } = page();
  // (what draws it, wherever it is: ./workflow)
  expect(needsOf(doc.getState(), EVERY_PART)).toEqual(["workflow"]);
  expect(needsOf(underWay(doc.getState()), EVERY_PART)).toEqual(["calculations", "workflow"]);
  expect(needsOf(underWay(doc.getState()), partsHere("all", { ...shell.platform(), jobs: null }))).toEqual(["workflow"]);
});

it("with nothing that runs a job, one a file names is neither looked at nor stopped, and what runs steps not asked for", async () => {
  const none = { ...shell.platform(), jobs: null };
  vi.spyOn(shell, "platform").mockReturnValue(none);
  const { doc, at, step } = page();
  doc.amend(underWay);
  await at().lookAtJobs();
  expect(at().jobsKept({ ran: { jobs: ["j1"] } as never })).toBe(true);
  expect(at().jobsKept({})).toBe(false);
  at().removeStep(step, true);
  at().leaveSteps();
  expect([at().steps, asked.length]).toEqual([[], 0]);
});

it("a run asked for before it has come: not done where it does not come, and said; asked for anew, kept, and done once as it comes; let go of by a page gone", async () => {
  const { store, at, step } = page();
  const said: string[] = [];
  saidOn(store, (words) => said.push(words));
  const before = workspaceText(at());
  const lost = at().runStep(step);
  asked[0].fail("no file");
  await lost;
  expect(said).toEqual([notFetched("calculations")]);
  expect(workspaceText(at())).toBe(before);
  const gone = page();
  const goneBefore = workspaceText(gone.at());
  const [run, none] = [at().runStep(step), gone.at().runStep(gone.step)];
  gone.at().stopAll();
  gone.at().leaveSteps();
  expect([asked.length, part("calculations"), workspaceText(at())]).toEqual([2, null, before]);
  const make = vi.fn(calculations.createStepRuns);
  asked[1].come({ createStepRuns: make });
  await Promise.all([run, none]);
  expect(at().steps.find((s) => s.id === step)!.ran).toMatchObject({ at: expect.any(Number) });
  expect(workspaceText(gone.at())).toBe(goneBefore);
  // (made once for the page, whatever is asked of it after: what it knows of its runs is kept in it)
  await at().runStep(step);
  expect(make).toHaveBeenCalledTimes(1);
  expect(asked).toHaveLength(2);
  // (there as a store is made, as it always is in the app: the store's own acts from the start)
  page();
  expect(make).toHaveBeenCalledTimes(2);
});
