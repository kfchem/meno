/**
 * A workspace's file with a workflow that has been run, made and written by the app's own code, all of its values made up: for the check of
 * what an element shows of one (../stepsShown.ts), run by Node. Meno's own steps are run here; those a plugin does stand as a run of
 * theirs leaves them. It holds a table, molecules in 3D and conformers, an energy diagram, a ranked list, structures checked, a picture,
 * steps done, failed, stopped half-way, changed since, never run and saved while running, a job's log and the output a molecule was read
 * from, and a Repeat gone round.
 */
import { sha256Hex } from "../../../src/lib/binary/sha256";
import { rememberOutput } from "../../../src/lib/calc/asks";
import { JOB_FILE_MEDIA } from "../../../src/lib/doc/menoFile";
import { holdPicture } from "../../../src/lib/picture/held";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "../../../src/ui/features/Workspace/document";
import "../../../src/ui/features/Workspace/parts/all";
import { connectStoreToDocument, storeOf } from "../../../src/ui/features/Workspace/store";
import type { Drawn, Molecule3D, WorkflowStep } from "../../../src/ui/features/Workspace/store/types";
import { inputKey, resultOf, wireRefusal } from "../../../src/ui/features/Workspace/workflow/flow";
import type { StepKind } from "../../../src/ui/features/Workspace/workflow/kinds";
import { addSet, addStep, connect, holdMembers, markMade, repeatAround, setRan, setRunning, updateStep, withStepRuns } from "../../../src/ui/features/Workspace/workflow/model";
import { withDoer } from "../../../src/ui/features/Workspace/workflow/doneBy";
import { runStep, type RunWith } from "../../../src/ui/features/Workspace/workflow/run";
import { byOf, stepValues } from "../../../src/ui/features/Workspace/workflow/doers";
import { openSaved } from "../../../src/ui/features/Workspace/utils/readEach";
import { workspaceFile } from "../../../src/ui/features/Workspace/utils/workspace";
import { holdJobFilesOf, jobsToKeep, piecesPutIn } from "../../../src/ui/features/Workspace/workflow/keptJobs";
import { workspaceIn } from "../../../src/ui/views/openFile";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAAAAABawyK/AAAADklEQVR4nGOYAAQMIAIAFooEgQvkBh4AAAAASUVORK5CYII=";
/** The log of the one done: what a program would say. */
const LOG = new TextEncoder().encode("Made up: three conformers of ethanol\n");
/** A job's id, as Meno makes one. */
const JOB = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const WITH: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf, now: 1_000 };

/** Water by `title`, O-H 0.96 Å, a frame for each energy given (hartrees): several, a set of conformers. */
const water = (title: string, x: number, y: number, energies: readonly number[]): Omit<Molecule3D, "id"> => ({
  at: { x, y },
  title,
  atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }],
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
  ...(energies.length > 1 ? { frames: energies.slice(1).map((_, k) => [0, 0, 0, 0.97 + 0.02 * k, 0, 0, -0.24, 0.94 + 0.02 * k, 0]), conformerSet: true } : {}),
  energies: [...energies],
  calc: { readers: ["meno"], program: "made up", method: "none" },
});

const ETHANOL = {
  atoms: [["C", 0, 0], ["C", 1.3, 0.75], ["O", 2.6, 0]].map(([el, x, y], i) => ({ id: i + 1, el, x, y })),
  bonds: [[1, 2], [2, 3]].map(([a, b], i) => ({ id: 11 + i, a, b, order: 1 })),
} as unknown as Drawn;


/** A step's run as the app leaves it, on what comes in now: a plugin's with every option it ran with, however it ended, Meno's with the step's own. */
export const ranHere = (d: WorkspaceDocument, id: number, more: Partial<NonNullable<WorkflowStep["ran"]>>): WorkspaceDocument => {
  const s = d.steps!.find((x) => x.id === id)!;
  const options = byOf(s) === "meno" ? s.options : stepValues(s);
  return setRan(d, id, withDoer(d, id, { at: 1_700_000_000_000, ok: true, said: "", input: inputKey(d, s, byOf(s)), kind: s.kind, ...(options ? { options } : {}), ...more }));
};

/** The file; its picture rendered with `look`, one of a plugin's where that plugin is there. */
export async function withSteps(look?: string): Promise<Uint8Array> {
  const picture = await holdPicture(Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0)));
  const output = await rememberOutput("found.out", "Made up: what a program would say of water.\n", "quanta");
  const log = sha256Hex(LOG);
  await holdJobFilesOf({ files: [{ media: JOB_FILE_MEDIA, sha256: log, size: LOG.length, name: "log.txt" }], packed: () => undefined, data: () => LOG } as never);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().pasteModel(ETHANOL);
  st().clearSel();
  st().placeTable({ columns: [{ name: "Run", kind: "text" }, { name: "Yield", kind: "number", unit: "none" }], rows: Array.from({ length: 400 }, (_, i) => [`run ${i + 1}`, 71 + (i % 7)]), unread: [], left: [] } as never, { x: 0, y: 14 }, "yields");
  st().addPictures([{ name: "view.png", ...picture! }], { x: 60, y: -18 });
  doc.edit("a workflow run", (was) => {
    let d = was;
    const step = (kind: StepKind, x: number, y: number, from: number | null, by?: string, options?: Record<string, string>) => {
      const id = d.nextWorkflowId ?? 1;
      d = addStep(d, kind, x, y, options, by);
      const refused = from != null && wireRefusal(d, { set: from }, id);
      if (refused) throw new Error(`The made-up ${kind} step does not take that set: ${refused}`);
      if (from != null) d = connect(d, { set: from }, id);
      return id;
    };
    const set = (x0: number, y0: number, x1: number, y1: number, name: string) => {
      const id = d.nextWorkflowId ?? 1;
      d = addSet(d, { x0, y0, x1, y1 }, undefined, name);
      return id;
    };
    const ran = (id: number) => void (d = runStep(d, id, WITH));
    const out = (id: number, exit?: string) => resultOf(d, id, exit)!.id;
    // structures drawn, checked by Meno
    const drawn = set(-2, -3, 5, 3, "drawn");
    const checked = step("check-structures", 10, 0, drawn);
    d = ranHere(d, checked, { said: "1 structure kept" });
    // three species, a level each, and what Meno makes of them
    d = addMolecule3d(d, water("reactant", 0, -14, [-76.4]));
    d = addMolecule3d(d, water("saddle", 5, -14, [-76.375, -76.38]));
    d = addMolecule3d(d, water("product", 10, -14, [-76.42]));
    const species = set(-3, -17, 13, -10, "species");
    ran(step("energy-diagram", 18, -9, species));
    // a plugin's: done, its conformers in 3D; one set otherwise since; one failed; one stopped half-way; one never run
    const done = step("conformers", 0, -34, drawn, "sketchkit");
    d = ranHere(d, done, { said: "3 conformers", jobs: [JOB(1)], took: 12_000, kept: [{ job: JOB(1), files: [{ name: "log.txt", role: "log", sha256: log, size: LOG.length }] }] });
    const found = water("found", 14, -36, [-76.4, -76.399, -76.398]);
    d = addMolecule3d(d, { ...found, calc: { ...found.calc!, source: output } });
    d = markMade(holdMembers(d, out(done), [{ molecule: d.molecules3d!.slice(-1)[0].id }]), out(done), { ...resultOf(d, done)!.made!, holds: "conformers" });
    ran(step("rank", 26, -34, out(done)));
    const setAs = stepValues(d.steps!.find((s) => s.id === done)!);
    d = withStepRuns(d, done, [{ ...withDoer(d, done, { at: 1_600_000_000_000, ok: true, said: "2 conformers", input: "before", options: setAs, jobs: [JOB(0)] }), kind: "conformers" }]);
    const changed = step("conformers", 0, -46, drawn, "sketchkit");
    d = ranHere(d, changed, { said: "3 conformers", input: "before" });
    const failed = step("conformers", 26, -46, drawn, "sketchkit");
    d = ranHere(d, failed, { ok: false, said: "The program ended with an error.", jobs: [JOB(2)] });
    const stopped = step("conformers", 52, -46, drawn, "sketchkit");
    d = ranHere(d, stopped, { ok: false, stopped: true, said: "Stopped", jobs: [JOB(3)] });
    step("conformers", 78, -46, drawn, "sketchkit");
    // one saved while it ran
    const running = step("conformers", 104, -46, drawn, "sketchkit");
    const { input, options } = d.steps!.find((s) => s.id === failed)!.ran!;
    d = setRunning(d, running, { at: 1_700_000_000_000, input, options: options!, kind: "conformers", jobs: [{ id: JOB(4), entries: [0], reads: [] }] });
    // a picture a Render gave
    const render = step("render", 48, -14, out(done), "lumen", look ? { look } : undefined);
    d = ranHere(d, render, { said: "1 picture" });
    d = markMade(holdMembers(d, out(render), [{ picture: d.pictures!.slice(-1)[0].id }] as never), out(render), { ...resultOf(d, render)!.made!, holds: "pictures" as never });
    // a Repeat round one of Meno's own, gone round twice
    const inside = step("energy-window", 0, -62, out(done), undefined, { within: "3" } as never);
    d = repeatAround(d, [inside]);
    const repeat = d.steps!.find((s) => s.kind === "repeat")!;
    d = updateStep(d, repeat.id, { options: { times: "2" } as never });
    return ranHere(d, repeat.id, { said: "2 passes" });
  });
  // (opened and saved once more: as it is from then on)
  const other = createWorkspaceDocument();
  const again = storeOf(other);
  connectStoreToDocument(again, other);
  await openSaved(again, workspaceIn("steps.meno", await savedAs(store)) ?? "", true);
  return savedAs(again);
}

async function savedAs(store: ReturnType<typeof storeOf>): Promise<Uint8Array> {
  const jobs = await jobsToKeep(store.getState().steps);
  const file = await workspaceFile(store.getState(), jobs);
  return piecesPutIn(file.bytes, [file, file.jobs ?? jobs]);
}
