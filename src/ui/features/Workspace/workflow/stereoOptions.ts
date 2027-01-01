/** *Stereoisomers*' options: apart from its work (`stereoisomers`), which only its run and its card ask for. */
import { EXAMINE_MS, MOST_ISOMERS } from "../../../../lib/chem/stereoOpen";
import type { Option } from "../../../../lib/options";
import { MADE_OF_ONE } from "./programsKept";
import { ASK } from "./asked";

/**
 * *Stereoisomers*' options, Meno's: what is done with a structure that
 * leaves stereo open - every stereoisomer of it made, itself set aside, or
 * the chemist asked which (workflow/asked) -, and its two bounds - how many stereoisomers one may
 * be made into (lib/chem/stereoOpen `MOST_ISOMERS`, its basis there; up to
 * the most a step on structures drawn makes of one, workflow/programs
 * `MADE_OF_ONE`) and how long one is looked at (`EXAMINE_MS`; up to ten
 * minutes, the most a step on structures drawn waits at once).
 */
export const STEREO_OPTIONS: readonly Option[] = [
  { id: "open", label: "Stereo left open", type: "choice", choices: [{ value: "every", label: "Every stereoisomer" }, { value: "aside", label: "Set aside" }, { value: ASK, label: "Ask" }], default: "every" },
  { id: "most", label: "At most", type: "number", default: MOST_ISOMERS, min: 1, max: MADE_OF_ONE, step: 1 },
  { id: "within", label: "Time for one", type: "number", default: EXAMINE_MS / 1000, min: 1, max: 600, step: 1, unit: "s" },
];
