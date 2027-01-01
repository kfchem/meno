/** What *Minimise with restraints* asks where Meno does it (./minimised): by the names a plugin's step of the kind gives them, so that a step changed from one to the other keeps what was chosen. */
import type { FieldName } from "../../../../lib/chem/forcefield/fieldFor";
import type { Option } from "../../../../lib/options";

/** The force fields it offers, the first unless another is chosen. */
export const FIELDS: readonly FieldName[] = ["MMFF94", "MMFF94s", "UFF"];

export const MINIMISE_OPTIONS: readonly Option[] = [
  {
    id: "field",
    label: "Force field",
    type: "choice",
    choices: FIELDS.map((value) => ({ value, label: value })),
    default: FIELDS[0],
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
