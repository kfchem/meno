/** The parts of the page with a door of their own (src/ui/features/Workspace/parts; docs/ARCHITECTURE.md, *A part fetched when it is needed*): that a page asked for none it had no need of, and how long one holds the page as it is read in. */
import { PART_FILES } from "../../src/ui/features/Workspace/parts/files";
import type { Page } from "../figure/still/browser";
import { given } from "./pace";

/** The longest a part may hold the page as it comes, in ms: a frame or two missed would be seen in a view moved meanwhile. Wide, for a busy machine; as many times as long on a page slowed (`slow=6`). */
export const HOLD_MOST = 100 * given("slow", 1);

/** The parts the page's own menu, a selection's port or its menu asks for ahead, by what it offers, and a file with a text, a set or a slide in it: not had where a structure or a molecule is only looked at, and held by a check of its own where they are needed (stylesOpened.ts, textsFetched.ts, workflowFetched.ts). */
export const OFFERED_BY_THE_PAGE: readonly string[] = ["calculations", "cleaning", "column", "exporting", "looks", "presenting", "workflow"];

/** The part a copy asks for, of a page only looked at too: which copy first asked for it is held where that is made (./element.ts `lookedOver`, ./exportingFetched.ts). */
const ASKED_BY_A_COPY = "exporting";

/**
 * How long, in ms, the page went without a turn at the longest, left ticking: before, and as `file`, a part's, is fetched and read in; and how
 * long that took. What reading it in holds is the least of three times, each under an address of its own and so evaluated anew: a busy
 * machine only adds to it, and what the file itself does it does each time. A file that came with it, which the page had not, is read in with
 * it in one go: its own least is added.
 */
export const ticking = (page: Page, file: string): Promise<{ still: number; holds: number; whole: number; brought: string[] }> =>
  page.evaluate(`(async () => {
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
    const readIn = async (address) => {
      most = 0;
      await import(address);
      // (to when it is there, and no longer: a pause of the page's own after that is none of the part's)
      return Math.max(most, performance.now() - last);
    };
    const own = new URL(${JSON.stringify(file)}, location.href).href;
    performance.clearResourceTimings();
    const began = performance.now();
    const first = await readIn(own);
    const whole = performance.now() - began;
    const brought = performance.getEntriesByType("resource").map((r) => r.name).filter((name) => name !== own && name.endsWith(".js"));
    let least = 0;
    for (const address of [own, ...brought]) {
      const times = [];
      for (const k of [1, 2, 3]) {
        // (the 3D engine marks the page and warns of a second of its kind there, which is a fault of a part's: these are ours, and unmarked)
        const mark = window.__THREE__;
        delete window.__THREE__;
        times.push(await readIn(address + "?" + k));
        window.__THREE__ = mark ?? window.__THREE__;
      }
      least += Math.min(...times);
    }
    on = false;
    return { still, holds: Math.min(first, least), whole, brought: brought.map((name) => name.split("/").at(-1)) };
  })()`);

/** `asked`: every file asked for so far; `looked`: those before a page was first edited. */
export async function partsFetched(page: Page, { looked, asked }: { looked: readonly string[]; asked: readonly string[] }, built: readonly { fileName: string }[], held: (what: string, is: boolean) => void): Promise<void> {
  for (const name of Object.keys(PART_FILES)) {
    const files = built.map((b) => b.fileName).filter((f) => f.startsWith(`editing/${name}-`));
    held(`${name} is a file of its own`, files.length === 1);
    if (name !== ASKED_BY_A_COPY) held(`no page asked for ${name}, needed by nothing on it`, !(OFFERED_BY_THE_PAGE.includes(name) ? looked : asked).some((a) => a.endsWith(files[0])));
    const { still, holds, whole, brought } = await ticking(page, `/meno/${files[0]}`);
    console.log(`${name}: fetched and read in within ${whole.toFixed(1)} ms, the page held ${holds.toFixed(1)} ms at the longest (${still.toFixed(1)} ms with nothing coming; with it came ${brought.join(", ") || "nothing"})`);
    held(`${name} holds the page no longer than ${HOLD_MOST} ms as it is read in`, holds <= Math.max(HOLD_MOST, 2 * still));
  }
}
