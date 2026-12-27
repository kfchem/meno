/**
 * The lines of a list of SMILES (./smilesList), as structures to be put on the page: each laid out in turn as one SMILES pasted is, through
 * the one door (chem/fromSmiles `smilesArriving`), with its name in its record; and what is said of them once they are there - those left
 * out, what a drawing does not show, and the stereo they leave open, counted together.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import type { Property } from "../../../../lib/entry";
import { OPEN_NOT_TOLD, smilesArriving, smilesSaid, withoutStereoOpen, type Arrived, type Opens, type OpenTold, type StereoOpen } from "../chem/fromSmiles";
import { drawnHashesAsked } from "../workflow/entries";
import type { DrawnModel } from "../store/types";
import type { ListedSmiles } from "./smilesList";

export type ListDrawn = {
  /** Those laid out, in the list's order. */
  drawn: DrawnModel[];
  /** What is said of them as they go down: none where there is nothing to say. */
  said: (open?: OpenTold) => string;
  /** What they leave open, their atoms told by their places among all of theirs. */
  opens: Opens;
};

/** What a drawn structure's name is in its record. */
const named = (name: string): Property => ({ value: name, unit: "none", label: true, status: "computed" });

/** What a line is called where something is said of it. */
const called = (row: ListedSmiles): string => row.name || row.smiles;

/** How many lines what is said names. */
const NAMED = 3;
const namesOf = (rows: readonly ListedSmiles[]): string => {
  const names = rows.slice(0, NAMED).map(called);
  if (rows.length > NAMED) names.push(`${rows.length - NAMED} more`);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
};

/** Each of `rows` laid out in `style`; one that cannot be is left out, and said. Let go of with `signal`: null. */
export async function smilesListDrawn(rows: readonly ListedSmiles[], style: DrawingStyle, signal: AbortSignal): Promise<ListDrawn | null> {
  const came: { row: ListedSmiles; arrived: Arrived }[] = [];
  const left: ListedSmiles[] = [];
  for (const row of rows) {
    if (signal.aborted) return null;
    try {
      came.push({ row, arrived: await smilesArriving(row.smiles, style, "ignore", signal) });
    } catch (e) {
      if (signal.aborted) return null;
      console.warn("a structure of the list pasted is left out", e);
      left.push(row);
    }
  }
  const drawn = came.map(({ row, arrived }): DrawnModel => ({ ...withoutStereoOpen(arrived), ...(row.name ? { record: { properties: { name: named(row.name) } } } : {}) }));
  // (what each is, worked out off the page's thread before its record asks it: workflow/entries `placedRecord`)
  for (const m of drawn) if (m.record) await drawnHashesAsked(m, [m.atoms.map((a) => a.id)]);
  if (signal.aborted) return null;
  // (what is said of each, the same words once with the lines they are of)
  const about = new Map<string, ListedSmiles[]>();
  for (const { row, arrived } of came) {
    const said = smilesSaid(arrived);
    if (said) about.set(said, [...(about.get(said) ?? []), row]);
  }
  return {
    drawn,
    opens: opensOfAll(came.map((c) => c.arrived)),
    said: (open) =>
      [
        ...(left.length ? [`${namesOf(left)} could not be laid out, and ${left.length === 1 ? "was" : "were"} left out.`] : []),
        ...[...about].map(([said, of]) => `${namesOf(of)}: ${said}`),
        smilesSaid({ stereoOpen: open }),
      ]
        .filter(Boolean)
        .join(" "),
  };
}

/** What several structures leave open, worked out one after another and counted together; not told only where nothing is known to be open and one of them could not be told. */
export function opensOfAll(all: readonly Pick<Arrived, "atoms" | "opens">[]): Opens {
  return async (stop) => {
    const sum: Required<StereoOpen> = { centres: 0, bonds: 0, axes: 0, ends: 0, at: [] };
    let untold = false;
    let first = 0;
    for (const { atoms, opens } of all) {
      const open = await opens?.(stop);
      if (stop?.aborted) return undefined;
      if (open === OPEN_NOT_TOLD) untold = true;
      else if (open) {
        for (const k of ["centres", "bonds", "axes", "ends"] as const) sum[k] += open[k] ?? 0;
        sum.at = [...sum.at, ...(open.at ?? []).map((i) => first + i)];
      }
      first += atoms.length;
    }
    return sum.centres || sum.bonds || sum.axes || sum.ends ? sum : untold ? OPEN_NOT_TOLD : undefined;
  };
}
