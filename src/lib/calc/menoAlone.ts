/** Meno's own reading with no plugin beside it, in any shell (./reading): loaded the first time a file Meno reads itself comes. */
import type { Kind } from "../io/kinds";
import type { StructureRead } from "../io/structures";
import { menoReader } from "./builtin";
import { MENO } from "./catalog";
import { structuresFound } from "./found";
import { MENO_READ_KINDS } from "./menoKinds";
import { nothingReads } from "./notRead";
import type { ReaderOutput } from "./output";
import { checked, combine } from "./together";

/** A calculation's file, as ./read `readOutput` gives it where Meno is its one reader; one of a kind Meno does not read, refused. */
export async function menoOutput(name: string, text: string, kind: Kind): Promise<{ output: ReaderOutput; readers: string[] }> {
  if (!(MENO_READ_KINDS as readonly string[]).includes(kind.id)) throw nothingReads(name);
  const { output, readers } = combine([{ from: MENO.id, version: MENO.version, output: await menoReader().read(kind.id, name, text) }]);
  return { output: checked(output, kind, name), readers };
}

/** A structure's own file, as ./read `readStructureFile` does. */
export async function menoStructure(name: string, text: string, kind: Kind): Promise<StructureRead> {
  return structuresFound(await menoReader().read(kind.id, name, text), MENO.name, name || "the file");
}
