/**
 * The conformers a search gives, held to the stereoisomer it was asked for: each one, of every answer as it comes, before anything counts,
 * ranks or compares it - a wrong one lower in energy would push the right ones out of the window. What is asked is all of it: what the
 * drawing shows and what was chosen of what it leaves open; every centre, double bond, axis and run. Those that have not all of it are set
 * aside, and how many is said with how the rest were made (docs/WORKSPACE.md, *Held to what is drawn*). It reads no drawing: what one asks
 * is told (`elementsAsked`, of identity's input: ./pageMirror `elementsOf`).
 */
import type { IdentityInput } from "../../../../lib/chem/identity";
import type { ConfiguredAxis, ConfiguredRun, IsomerConfiguration } from "../../../../lib/chem/perception/stereo/configuration";
import { cisAt, senseAt } from "../../../../lib/chem/perception/stereo/from3d";
import { sideOfLine, torsionSense } from "../../../../lib/chem/perception/stereo/geometry";
import type { Conformers } from "../../../../lib/roles/client";
import type { StructurePlace } from "./placesSaid";

/** A frame's place of atom `i`. */
export const placeOf = (f: readonly number[], i: number): [number, number, number] => [f[3 * i], f[3 * i + 1], f[3 * i + 2]];
/** Whether a frame has an axis's configuration (`ConfiguredAxis`): the torsion of its refs about it of its sense - the core's torsion, identity's (geometry `torsionSense`). */
export const axisHeld = (f: readonly number[], x: ConfiguredAxis) => torsionSense(placeOf(f, x.refs[0]), placeOf(f, x.atoms[0]), placeOf(f, x.atoms[1]), placeOf(f, x.refs[1])) === x.sense;
/** Whether a frame has a run's cis or trans (`ConfiguredRun`): its refs on one side of the line of its ends, or on two - the core's rule for a double bond (geometry `sideOfLine`). */
export const runHeld = (f: readonly number[], x: ConfiguredRun) => sideOfLine(placeOf(f, x.atoms[0]), placeOf(f, x.atoms[1]), placeOf(f, x.refs[0]), placeOf(f, x.refs[1])) > 0 === x.cis;

/**
 * One thing asked of a conformer: where it is, whether a frame has it (`mirrored`: a frame of the mirror image, asked to have the other),
 * and by which words one without it is told - an axis or a run, a centre named by three neighbours, or any other.
 */
export type AskedElement = { place: StructurePlace; told: "turned" | "pyramid" | "other"; held: (f: readonly number[], mirrored?: boolean) => boolean };

/** All that is asked of a stereoisomer's conformers: of `own`, its structure as identity reads it with what was chosen (`isomer`) given to it, and `isomer`'s own axes and runs. */
export function elementsAsked(own: IdentityInput, isomer: IsomerConfiguration): AskedElement[] {
  const byThree = new Set(isomer.centres.filter((c) => c.neighbours.length === 3).map((c) => c.atom));
  const axes = [...(own.axes ?? []), ...(isomer.axes ?? [])] as ConfiguredAxis[];
  const runs = [...(own.cumulated ?? []), ...(isomer.cumulated ?? [])] as ConfiguredRun[];
  return [
    ...own.atoms.flatMap(({ tetra }, i): AskedElement[] => {
      if (!tetra) return [];
      const [p, q, r] = tetra.neighbours;
      return [
        {
          place: { of: "atom", atoms: [i] },
          told: byThree.has(i) || tetra.neighbours.length === 3 ? "pyramid" : "other",
          held: (f, mirrored) => senseAt(placeOf(f, i), [placeOf(f, p), placeOf(f, q), placeOf(f, r)]) === (mirrored ? -tetra.volume : tetra.volume),
        },
      ];
    }),
    ...own.bonds.flatMap(({ a, b, stereo }): AskedElement[] =>
      stereo ? [{ place: { of: "double bond", atoms: [a, b] }, told: "other", held: (f) => (cisAt(placeOf(f, a), placeOf(f, b), placeOf(f, stereo.refs[0]), placeOf(f, stereo.refs[1])) === true) === stereo.cis }] : [],
    ),
    ...axes.map((x): AskedElement => {
      const turned: ConfiguredAxis = { ...x, sense: x.sense > 0 ? -1 : 1 };
      return { place: { of: "axis", atoms: [...x.atoms] }, told: "turned", held: (f, mirrored) => axisHeld(f, mirrored ? turned : x) };
    }),
    ...runs.map((x): AskedElement => ({ place: { of: "cumulated double bonds", atoms: [...x.atoms] }, told: "turned", held: (f) => runHeld(f, x) })),
  ];
}

type Made = Pick<Conformers, "frames" | "energies" | "modelEnergies" | "symmetryNumbers">;

/** Those of `c` whose place `stays`, each with its energies. */
function only<C extends Made>(c: C, stays: readonly boolean[]): C {
  const pick = <V,>(xs: readonly V[] | undefined) => (xs?.length === stays.length ? xs.filter((_, k) => stays[k]) : undefined);
  const [energies, modelEnergies, symmetryNumbers] = [pick(c.energies), pick(c.modelEnergies), pick(c.symmetryNumbers)];
  const { energies: _e, modelEnergies: _m, symmetryNumbers: _s, ...rest } = c;
  return { ...rest, frames: pick(c.frames)!, ...(energies ? { energies } : {}), ...(modelEnergies ? { modelEnergies } : {}), ...(symmetryNumbers ? { symmetryNumbers } : {}) } as unknown as C;
}

/** One search's conformers held to what was asked of it (`heldAsAsked`). */
export type HeldAsAsked = {
  /** Those of an answer that are as asked, counted. Until any has been, the answer whole: its asker makes it another way, or says what was not kept (./pageMirror `notKept`). */
  kept: <C extends Made>(c: C) => C;
  /** Those of all its answers together that are as asked, not counted again: what came whole before any was right among them. `c` whole where none is. */
  among: <C extends Made>(c: C) => C;
  /** What is said of those set aside, of all its answers together: none where every one was as asked, or none was. */
  rows: () => { label: string; text: string }[];
};

/**
 * What each answer of one search is held to: `asked` (`elementsAsked`; null where it cannot be said, and nothing is held) - of its mirror
 * image, where that is what the search makes (`mirrored`). `said` names the places of centres in the words of one set aside.
 */
export function heldAsAsked(asked: readonly AskedElement[] | null, said: (places: StructurePlace[]) => string, mirrored = false): HeldAsAsked {
  let [tried, right] = [0, 0];
  const aside = { turned: 0, pyramid: 0, other: 0 };
  const at = new Set<AskedElement>();
  return {
    kept: (c) => {
      if (!asked?.length) return c;
      const stays = c.frames.map((f) => {
        const missed = asked.filter((x) => !x.held(f, mirrored));
        if (!missed.length) return true;
        const told = (["turned", "pyramid", "other"] as const).find((k) => missed.some((x) => x.told === k))!;
        aside[told]++;
        if (told === "pyramid") for (const x of missed) if (x.told === "pyramid") at.add(x);
        return false;
      });
      tried += stays.length;
      right += stays.filter(Boolean).length;
      return !right || stays.every(Boolean) ? c : only(c, stays);
    },
    among: (c) => {
      const stays = c.frames.map((f) => !asked || asked.every((x) => x.held(f, mirrored)));
      return stays.every(Boolean) || !stays.some(Boolean) ? c : only(c, stays);
    },
    rows: () => {
      if (!right) return [];
      const row = (n: number, how: string) => (n ? [{ label: "Stereo", text: `${n} of ${tried} ${how}: set aside` }] : []);
      return [
        ...row(aside.turned, "embedded with the other configuration at its axis or run"),
        ...row(aside.pyramid, `came out as the mirror form at ${said([...at].map((x) => x.place))}`),
        ...row(aside.other, "came out as another stereoisomer"),
      ];
    },
  };
}
