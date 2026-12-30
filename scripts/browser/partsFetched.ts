/** The parts of the page with a door of their own (src/ui/features/Workspace/parts; docs/ARCHITECTURE.md, *A part fetched when it is needed*): that a page asked for none it had no need of, and how long one holds the page as it is read in. */
import { PART_FILES } from "../../src/ui/features/Workspace/parts/files";
import type { Page } from "../figure/still/browser";

/** The longest a part may hold the page as it comes, in ms: a frame or two missed would be seen in a view moved meanwhile. Wide, for a busy machine. */
export const HOLD_MOST = 100;

/** The parts the page's own menu, a selection's port or its menu asks for ahead, by what it offers, and a file with a text, a set or a slide in it: not had where a structure or a molecule is only looked at, and held by a check of its own where they are needed (stylesOpened.ts, textsFetched.ts, workflowFetched.ts). */
export const OFFERED_BY_THE_PAGE: readonly string[] = ["calculations", "cleaning", "column", "exporting", "looks", "presenting", "workflow"];

/** The part a copy asks for, of a page only looked at too: which copy first asked for it is held where that is made (./element.ts `lookedOver`, ./exportingFetched.ts). */
const ASKED_BY_A_COPY = "exporting";

/** How long, in ms, the page went without a turn at the longest, left ticking: before, and as `file`, a part's, is fetched and read in; and how long that took. */
export const ticking = (page: Page, file: string): Promise<number[]> =>
  page.evaluate<number[]>(`(async () => {
    let last = performance.now(), most = 0, on = true;
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { const now = performance.now(); most = Math.max(most, now - last); last = now; if (on) port2.postMessage(0); };
    port2.postMessage(0);
    // (a page just opened has work of its own yet: read once half a second has gone by with none that holds it, or ten)
    let still = 0;
    for (let k = 0; k < 20; k++) {
      most = 0;
      await new Promise((r) => setTimeout(r, 500));
      still = most;
      if (still < 50) break;
    }
    most = 0;
    const began = performance.now();
    await import(${JSON.stringify(file)});
    const whole = performance.now() - began;
    // (to when it is there, and no longer: a pause of the page's own after that is none of the part's)
    most = Math.max(most, performance.now() - last);
    on = false;
    return [still, most, whole];
  })()`);

/** `asked`: every file asked for so far; `looked`: those before a page was first edited. */
export async function partsFetched(page: Page, { looked, asked }: { looked: readonly string[]; asked: readonly string[] }, built: readonly { fileName: string }[], held: (what: string, is: boolean) => void): Promise<void> {
  for (const name of Object.keys(PART_FILES)) {
    const files = built.map((b) => b.fileName).filter((f) => f.startsWith(`editing/${name}-`));
    held(`${name} is a file of its own`, files.length === 1);
    if (name !== ASKED_BY_A_COPY) held(`no page asked for ${name}, needed by nothing on it`, !(OFFERED_BY_THE_PAGE.includes(name) ? looked : asked).some((a) => a.endsWith(files[0])));
    const [still, came, whole] = await ticking(page, `/meno/${files[0]}`);
    console.log(`${name}: fetched and read in within ${whole.toFixed(1)} ms, the page held ${came.toFixed(1)} ms at the longest (${still.toFixed(1)} ms with nothing coming)`);
    held(`${name} holds the page no longer than ${HOLD_MOST} ms as it is read in`, came <= Math.max(HOLD_MOST, 2 * still));
  }
}
