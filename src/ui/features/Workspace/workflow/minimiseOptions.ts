/** What *Minimise with restraints* asks where Meno does it (./minimised): by the names a plugin's step of the kind gives them, so that a step changed from one to the other keeps what was chosen. */
import type { Option } from "../../../../lib/options";

export const MINIMISE_OPTIONS: readonly Option[] = [
  {
    id: "field",
    label: "Force field",
    type: "choice",
    choices: [
      { value: "MMFF94", label: "MMFF94" },
      { value: "MMFF94s", label: "MMFF94s" },
    ],
    default: "MMFF94",
  },
  { id: "steps", label: "Steps at most", type: "number", default: 5000, min: 1, max: 100_000, step: 1, whole: true },
  {
    id: "start",
    label: "Start from",
    type: "choice",
    choices: [
      { value: "as-it-comes", label: "Where it is" },
      { value: "first", label: "Where its restraints were first held" },
    ],
    default: "as-it-comes",
  },
];
