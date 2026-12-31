/**
 * A role Meno does itself, asked of the plugin the chemist chose for it (./worker `filledByMeno`): first and alone, Meno's own answer not
 * used in its place. Where nobody chose one, Meno does it, and no plugin is asked.
 */
import { failureKind, failureSaid, type FailureWhere } from "../plugins/failureSaid";
import type { RoleId } from "../plugins/roles";
import type { ChemClient } from "./client";
import { ChemRefusal } from "./errors";
import { chemWorker, filledByMeno, rolePlugin } from "./worker";

/** The worker of the plugin chosen for `role`, set up and started where it is not yet; null where Meno does it. */
export const chosenWorker = async (role: RoleId): Promise<ChemClient | null> => (filledByMeno(role) ? null : chemWorker(role));

/** Several lines, or a file's place in one: what a chemist is never shown. */
const NOT_WORDS = /[\r\n]|(?:^|[\s"'(])(?:~|[A-Za-z]:)?[\\/][\w.-]+[\\/]/;

/** What a plugin says of a thing it could not do, where it is words in a line; none, where it is an interpreter's. */
export const wordsOf = (said: string): string => (NOT_WORDS.test(said.trim()) ? "" : said.trim());

/**
 * Why the plugin chosen for `role` did not do it, as an error Meno shows as it is: by its name and in its own words, where it refused in
 * a line of them - several lines, or a file's place, are an interpreter's, not words - else by what kind of failure it was
 * (lib/plugins/failureSaid).
 */
export function chosenFailed(e: unknown, role: RoleId, where: FailureWhere): Error {
  if (failureKind(e) === null) return e as Error;
  const plugin = rolePlugin(role)?.name ?? "Its plugin";
  const words = e instanceof ChemRefusal ? wordsOf(e.message) : "";
  return new Error(words ? `${plugin}: ${words}` : failureSaid(e, where, plugin));
}
