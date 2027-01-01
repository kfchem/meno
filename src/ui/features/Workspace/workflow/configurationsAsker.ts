/**
 * Who perceives configurations now (workflow/configurations): Meno itself, from where each entry's atoms are (lib/chem/stereoIn3d), off the
 * drawing thread (./stereoOff) - apart from the rest, which is plain data and is read where no worker runs. No plugin is asked, and none is
 * needed.
 */
import { axesOf, type Asker } from "./configurations";
import { stereoRead } from "./stereoOff";

/** Which way of reading a key was made by: another, should the same molecule's key ever be written otherwise. */
const READING = "2";

export function askerFor(): Asker {
  return { version: READING, read: (entries) => stereoRead(entries.map((e) => [e.atoms, e.bonds, e.xyz, axesOf(e)])) };
}
