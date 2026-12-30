/** *Enumerate*'s lists read as they are typed, line by line: what its option says beside each. What is made of them is `enumerate`'s. */
import type { LineRead } from "../../../../lib/options";
import { formulaCharged, resolve } from "../chem/resolve";
import type { OptionRead, OptionProblem } from "./enumerate";

/**
 * A line of a list, read as an R group is wherever one is typed
 * (chem/resolve, `"group"`): its one reading, or why it cannot be an R
 * group - or which of two it may be, neither taken unsaid (Cys: `asks`).
 */
export function readOption(typed: string): OptionRead | OptionProblem {
  const { readings, problem, asks } = resolve(typed, "group");
  return asks ? { typed, problem: asks } : readings[0] ?? { typed, problem: problem! };
}

/** A line that starts an R number's list - R1:, r1: - and what follows on it. */
export const HEAD = /^R(\d+)\s*:\s*(.*)$/iu;

/**
 * The options a line holds: one, or several apart by commas or semicolons
 * ("Me, Et; Cl"), each as typed, trimmed - a comma between two digits, a
 * locant's, kept within its option (2,4-(MeO)2C6H3). An option empty
 * between two of them is one, "" (said, not passed over); one after the
 * last, ending the line, is none.
 */
export function optionsOn(line: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === ";" || (ch === "," && !(/[\d'\u2032]/u.test(line[i - 1] ?? "") && /\d/u.test(line[i + 1] ?? "")))) {
      out.push(line.slice(from, i).trim());
      from = i + 1;
    }
  }
  const last = line.slice(from).trim();
  if (last || !out.length) out.push(last);
  return out.length === 1 && !out[0] ? [] : out;
}

/** What makes two options of a list the same option, as typed and read: a label's, an element's or a SMILES's reading. */
export const sameAs = (o: OptionRead) => (o.as === "element" ? o.formula : o.label);

/**
 * What each line of the step's text was read as, line for line, as the
 * step shows it beside the lines (`LinesOption.readAs`), as `readLists`
 * reads them: an R number's start, each option's reading and formula
 * ("OTBS · C6H15OSi"; several apart by commas), or why one cannot be read
 * or is not wanted there - blank for a blank line.
 */
export function listsReadAs(text: string): LineRead[] {
  const seen = new Map<number, string[]>();
  let at: number | null = null;
  return text.split(/\r?\n/).map((raw): LineRead => {
    const line = raw.normalize("NFKC").trim();
    if (!line) return { said: "" };
    const head = HEAD.exec(line);
    if (head) at = Number.parseInt(head[1], 10);
    else if (at == null) return { said: "Start with an R number, as R1: Me, Et", problem: true };
    const options = optionsOn(head ? head[2] : line);
    if (!options.length) return { said: `R${at}` };
    const had = seen.get(at!) ?? [];
    seen.set(at!, had);
    const said: string[] = [];
    for (const typed of options) {
      if (!typed) return { said: "An empty option between two commas", problem: true };
      const read = readOption(typed);
      if ("problem" in read) return { said: read.problem, problem: true };
      if (had.includes(sameAs(read))) return { said: `${sameAs(read)} is in R${at}'s list already`, problem: true };
      had.push(sameAs(read));
      // (the group's formula; and its label, where it reads as other than typed: otbs as OTBS)
      said.push(read.as === "label" && read.label !== typed ? `${read.label} \u00b7 ${formulaCharged(read)}` : formulaCharged(read));
    }
    return { said: said.join(", ") };
  });
}
