/** What a browser's page has not - a reader of PDFs, plugins, jobs - as if it were there, so that every part of the page is: whatever is asked of it, no answer comes. */
import type { Platform } from "../../../src/lib/platform";

const never = new Promise<never>(() => {});
const silent = new Proxy({}, { get: () => () => never }) as never;

export const shownFirst: Pick<Platform, "pdf" | "plugins" | "jobs"> = { pdf: silent, plugins: silent, jobs: silent };
