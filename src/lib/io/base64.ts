/**
 * A file's bytes in base64, as a reader's question carries them (lib/calc/client): made a part at a time, the page let go on
 * between two, so that a large file does not hold it.
 */
import { lettersOf } from "./text";

/** How many bytes are made at once: a multiple of three, so that the parts put together are the whole's. */
const PART = 3 * 2 ** 18;

/** `bytes` in base64 (RFC 4648, 4), `part` of them - a multiple of three - at a time. */
export async function base64Of(bytes: Uint8Array, part = PART): Promise<string> {
  const made: string[] = [];
  for (let at = 0; at < bytes.length; at += part) {
    if (at) await new Promise((go) => setTimeout(go, 0));
    made.push(btoa(lettersOf(bytes.subarray(at, at + part))));
  }
  return made.join("");
}
