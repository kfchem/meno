/**
 * The pace the check of the elements goes at (./element.ts), and with it every set pause of its parts. A slow machine is late with what the
 * check waits a set time for, and long between two of its commands; a line that only holds at a quick one's pace falls there, now this one
 * and now that. Two numbers, given by name, find such a line on any machine (README.md):
 *
 *   rests=0.2   # each set pause a fifth of its length: what only holds because a pause was guessed long enough falls
 *   gap=150     # so many ms before each command to the page: what holds only while one comes right after another falls
 *
 * Neither is for a line that measures a time: a part's reading in (./partsFetched.ts, ./pictureRead.ts, ./cleaningFetched.ts) has no set
 * pause of these, and what else is timed is timed by the page itself, in one command.
 */
import type { Page } from "../figure/still/browser";

/** A number given by its name, as `slow=8`; `otherwise` where it is not given. */
export const given = (name: string, otherwise: number): number => Number(process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? otherwise);

/** How long a set pause of `ms` is at this pace. */
export const paced = (ms: number): number => Math.round(ms * given("rests", 1));

const wait = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));

/** A set pause, for what a hand would leave between two things. What is to come of itself is waited for by its own sign (`came` and `until`, ./served.ts), never by this. */
export const rest = (ms: number): Promise<void> => wait(paced(ms));

/** The same by the page's own clock, which a page that is busy is late with. */
export const restIn = (page: Page, ms: number): Promise<unknown> => page.evaluate(`new Promise((go) => setTimeout(go, ${paced(ms)}))`);

/** A pause of its full length at any pace: what is looked for after it is that nothing happened meanwhile, or it is itself what is done (a key held so long). */
export const nothingFor = (ms: number): Promise<void> => wait(ms);

/** `page`, each command to it sent as much later as `gap` says; those given at once are sent together all the same. */
export function atPace(page: Page): Page {
  const gap = given("gap", 0);
  if (!gap) return page;
  return {
    evaluate: async (expression) => (await wait(gap), page.evaluate(expression)),
    send: async (method, params) => (await wait(gap), page.send(method, params)),
    browser: async (method, params) => (await wait(gap), page.browser(method, params)),
    on: page.on,
  };
}
