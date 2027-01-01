/**
 * A name typed or pasted, read by Meno itself (lib/chem/names, off the page's thread: ./patternOff `namesRead`): only where the text may be
 * one, and only what nothing else here reads. No plugin is asked, and nothing goes out.
 */
import { smilesListIn, type SmilesList } from "../utils/smilesList";
import { isOwnLabel, ownForCompound } from "../../../../lib/chem/abbreviations";
import { readsAsName } from "../utils/readsAsName";
import { namesRead } from "./patternOff";

/** The longest name asked about, in characters, and the most words in one: "tert-butyl methyl ether" is three; a sentence is no name. */
const LONGEST = 300;
const MOST_WORDS = 5;
/** The most lines of a paste read as names, a name each. */
const MOST_LINES = 200;

/** Whether a text is more like a name than anything else, and one line: what is asked about at all. */
export function mayBeName(text: string): boolean {
  const t = text.trim();
  return t.length > 2 && t.length <= LONGEST && !/[\n\r\t]/.test(t) && t.split(/\s+/).length <= MOST_WORDS && readsAsName(t);
}

/** How long a paste waits for its names to be read, in ms: what is not felt. The reader's first start takes some 50, and a name a few (measured); past it the text is words. */
export const MOST_WAIT_MS = 300;
/** How many compounds of one name pasted are given the names that tell them apart, some 5 ms each (measured); the rest stand under the name pasted. */
const MOST_NAMED = 24;

/** A text pasted that is the one name of several compounds: refused as a structure, with the list of them, none chosen. */
export class NameOfSeveral extends Error {
  constructor(readonly list: SmilesList) {
    super(SEVERAL_NAMED);
  }
}
/** What is said of such a name where no list can be shown. */
const SEVERAL_NAMED = "The name pasted is that of several compounds.";

/** A compound a name was read as, with the name Meno writes for it where the one read is the name of others too. */
type Compound = { smiles: string; name?: string };

/** The one compound a text pasted is the name of, as a SMILES; "unread" where it may be a name and was not read in time; none where it is no name. Throws `NameOfSeveral`. */
export async function compoundNamed(text: string, signal?: AbortSignal): Promise<{ smiles: string } | "unread" | null> {
  const name = text.trim();
  // (a label of the chemist's own goes before a compound named so, as before a common compound: lib/chem/abbreviations)
  if (!mayBeName(text) || isOwnLabel(name) || ownForCompound(name) !== undefined) return null;
  const read = await readInTime([name], signal);
  if (!read) return "unread";
  if (read[0].length > 1) throw new NameOfSeveral(listOf([name], read));
  return read[0].length ? { smiles: read[0][0].smiles } : null;
}

/** The compounds the lines of a text pasted name, as the list a list of SMILES is asked about in: of several lines, where every one is a name. None where it is not, or was not read in time. */
export async function namesListed(text: string, signal?: AbortSignal): Promise<SmilesList | null> {
  const lines = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2 || lines.length > MOST_LINES || !lines.every(mayBeName)) return null;
  const read = await readInTime(lines, signal);
  return read?.every((compounds) => compounds.length) ? listOf(lines, read) : null;
}

/** A row for each compound of each name: under the name pasted, or where that is the name of several, under each one's own. */
function listOf(names: readonly string[], read: readonly Compound[][]): SmilesList {
  const rows = names.flatMap((typed, i) => read[i].map(({ smiles, name }) => `${smiles}\t${name ?? typed}`));
  return { ...smilesListIn(`SMILES\tName\n${rows.join("\n")}`)!, of: "names" };
}

/**
 * Each name's compounds, as SMILES, none for one not read; null where they were not read in `MOST_WAIT_MS`, or could not be. The reader is
 * not let go of then: it reads on, and is there for the next paste. Let go of by who asked, refused as what was let go of is.
 */
async function readInTime(names: readonly string[], signal?: AbortSignal): Promise<Compound[][] | null> {
  let waits: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => (waits = setTimeout(() => done(null), MOST_WAIT_MS)));
  try {
    const read = await Promise.race([namesRead(names, signal, MOST_NAMED, true), late]);
    return read && read.map((r) => ("readings" in r ? r.readings.map(({ smiles, name }) => ({ smiles, name })) : []));
  } catch (e) {
    if (signal?.aborted) throw e;
    return null;
  } finally {
    clearTimeout(waits);
  }
}
