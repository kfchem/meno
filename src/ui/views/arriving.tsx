/**
 * The tab of a file Meno was started with, while the file is read: named for
 * it from the first frame drawn, and plain white - the ground of what it
 * comes to, with no canvas seen before it. What the file holds then takes
 * its place in the same tab (App `arrivedIn`).
 */
import { isMarkdown } from "../../lib/text/isMarkdown";

/**
 * The name of the tab Meno begins with, started with the files at `paths`: the first PDF or text among them, as they open together on a
 * canvas of their own (./documents); else the first workspace file. None where there is another - a structure's file goes onto an empty
 * workspace, which is there from the first - or no file at all.
 */
export function arrivingName(paths: readonly string[]): string | undefined {
  const names = paths.map((p) => p.split(/[\\/]/).pop() || p);
  const document = names.find((n) => /\.pdf$/i.test(n) || isMarkdown(n));
  if (document != null) return document;
  return names.every((n) => /\.meno$/i.test(n)) ? names[0] : undefined;
}

export default function Arriving() {
  return <div aria-busy="true" className="w-full h-full bg-white" />;
}
