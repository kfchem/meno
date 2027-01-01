/**
 * A name typed or pasted, read by Meno itself (lib/chem/names, off the page's thread: ./patternOff `namesRead`): only where the text may be
 * one, and only what nothing else here reads. No plugin is asked, and nothing goes out.
 */
import { smilesListIn, type SmilesList } from "../utils/smilesList";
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

/** The one compound a text pasted is the name of, as a SMILES: none where it is no name, or the name of several (`namesListed`). */
export async function compoundNamed(text: string, signal?: AbortSignal): Promise<string | null> {
  if (!mayBeName(text)) return null;
  const [read] = await readOrNone([text.trim()], signal);
  return read?.length === 1 ? read[0] : null;
}

/**
 * The compounds a text pasted names, as the list a list of SMILES is asked about in: the lines of several, where every line is a name; or
 * the compounds one name can be of, none chosen. None where it is neither.
 */
export async function namesListed(text: string, signal?: AbortSignal): Promise<SmilesList | null> {
  const lines = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length || lines.length > MOST_LINES || !lines.every(mayBeName)) return null;
  const read = await readOrNone(lines, signal);
  const rows = lines.flatMap((name, i) => (read[i] ?? []).map((smiles) => `${smiles}\t${name}`));
  return rows.length > 1 && lines.every((_, i) => read[i]?.length) ? smilesListIn(`SMILES\tName\n${rows.join("\n")}`) : null;
}

/** Each name's compounds, as SMILES: none for one not read - nor for any, where they were not read in their time. Let go of, refused as what was let go of is. */
async function readOrNone(names: readonly string[], signal?: AbortSignal): Promise<string[][]> {
  try {
    return (await namesRead(names, signal)).map((r) => ("readings" in r ? r.readings.map((x) => x.smiles) : []));
  } catch (e) {
    if (signal?.aborted) throw e;
    return [];
  }
}
