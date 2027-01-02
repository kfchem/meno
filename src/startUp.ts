import { loadAppSettings } from "./lib/settings/appSettings";

/** How long the first draw waits at most for the files Meno was started with, once all else is there, in ms. */
export const OPENED_WAIT_MS = 50;

/**
 * What is done before Meno draws anything: the plugins it knows of taken from
 * its backend (lib/plugins/known) - where that fails, Meno starts knowing of
 * none, and says so in its log (lib/log: the reason given only as what it is,
 * as it may name a folder) - and Settings read. A workspace opens in Settings'
 * style as it is made, and is asked about a style that changes in Settings
 * only after (docs/WORKSPACE.md, *Drawing style*): one made before they are
 * read would be in the built-in style, and ask at once. They are read here,
 * not after the network (App): it is a file read; where it fails the defaults
 * are in use, and `loaded` says so.
 *
 * And the files Meno was started with (`opened`, lib/openedFiles), which it gives: the first tab drawn is then theirs, not an empty
 * workspace's that goes again. They are asked for first, before the other two and beside them; the app has them in memory, where the
 * others are read from files, so the answer is there by the time those are, and a start with no file waits for nothing more. Where it is
 * late all the same, it is waited for no longer than `OPENED_WAIT_MS`, and the page starts as with none, the files opened as they come.
 */
export async function beforeFirstDraw(plugins: () => Promise<unknown>, opened: () => Promise<string[]> = async () => []): Promise<string[]> {
  const files = opened().catch((): string[] => []);
  await Promise.all([plugins().catch((e) => console.error("Meno: the plugins in place could not be read.", e)), loadAppSettings()]);
  let limit: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string[]>((none) => (limit = setTimeout(() => none([]), OPENED_WAIT_MS)));
  return Promise.race([files, late]).finally(() => clearTimeout(limit));
}
