/** *Check structures*' options, and the two of its questions a kept answer names: apart from its work (`checkStructures`), which only its run asks for. */
import type { Option } from "../../../../lib/options";

/** The option that says what is done with a structure whose electrons in no bond the drawing does not say are paired: set aside, or asked about (workflow/asked). */
export const UNSAID = "unsaid";

/** The option that says what is done with a structure with an H on an aromatic ring that its file does not place: kept as drawn, or asked about (workflow/carriersAsked). */
export const CARRIER = "carrier";

/** Its options: each finding set aside, or kept. */
export const CHECK_OPTIONS: readonly Option[] = [
  { id: "parts", label: "More than one part (a salt, an adduct, a mixture)", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: "valence", label: "An atom with more bonds than it can have", brief: "Too many bonds", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep as drawn" }], default: "aside" },
  { id: "electrons", label: "A part with no electrons (H+)", brief: "H+", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: "radicals", label: "Radicals", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "keep", label: "Keep" }], default: "aside" },
  { id: UNSAID, label: "Electrons in no bond, paired or not", brief: "Paired or not", type: "choice", choices: [{ value: "aside", label: "Set aside" }, { value: "ask", label: "Ask" }], default: "aside", quiet: true, when: { id: "radicals", in: ["aside"] } },
  { id: CARRIER, label: "An aromatic N-H the file does not place", brief: "N-H not placed", type: "choice", choices: [{ value: "keep", label: "Keep as drawn" }, { value: "ask", label: "Ask" }], default: "keep", quiet: true },
];
