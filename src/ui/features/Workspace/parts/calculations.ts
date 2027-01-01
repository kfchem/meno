/**
 * The door (./registry) of a step's run (docs/WORKFLOWS.md, *Running*): what Meno's own steps work out, what is asked of a plugin and of
 * the programs it runs, and what they gave put on the page. What a step is, what it gave, and the runs kept with it are the document's,
 * and the page's without this; the store has the acts of a run whether or not it is there (store/slices/runs).
 */
import { createStepRuns } from "../store/slices/stepRuns";

export const calculations = { createStepRuns };
