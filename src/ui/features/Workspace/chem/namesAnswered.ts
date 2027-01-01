/** Names read and structures named (lib/chem/names), as the page asks for them: in the worker (./patternWorker), and where there are none, here. */
import type { IdentityInput } from "../../../../lib/chem/identity";
import { readName, type Reading, type Stopped } from "../../../../lib/chem/names/read";
import { writeNames, type NamesWritten } from "../../../../lib/chem/names/write";

/** What a name was read as: of its first compounds (`shown`), each with the name Meno itself writes for it - of more than one, the one given first -, where it has one. */
export type NameShown = { readings: (Reading & { name?: string })[] } | { stopped: Stopped };

/** Names to be read, the first `shown` compounds of each given their own names (`several`: of a name of one compound, none); or structures to be named. */
export type NamesAsked = { names: readonly string[]; shown: number; several?: boolean } | { structures: readonly IdentityInput[] };
export type NamesAnswered = { read: NameShown[] } | { written: NamesWritten[] };

export function namesAnswered(asked: NamesAsked): NamesAnswered {
  if ("structures" in asked) return { written: asked.structures.map(writeNames) };
  return {
    read: asked.names.map((typed) => {
      const read = readName(typed);
      if ("stopped" in read) return read;
      const shown = asked.several && read.readings.length < 2 ? 0 : asked.shown;
      return { readings: read.readings.map((r, i) => (i < shown ? { ...r, ...nameOf(r.input) } : r)) };
    }),
  };
}

const nameOf = (input: IdentityInput): { name?: string } => {
  const written = writeNames(input);
  return "names" in written ? { name: written.names[0].name } : {};
};
