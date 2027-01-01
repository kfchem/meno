import { useMemo } from "react";
import { useSeconds } from "../../../controls/seconds";
import { runningFor } from "../workflow/cardState";
import type { RunningClock } from "./cardFace";
import PageTexts from "./PageTexts";

/**
 * How long each running step has run, on its card, going on by the second
 * (docs/WORKFLOWS.md, *States*): those lines alone drawn again as a second
 * passes, by the page's one timer (ui/controls/seconds) - nothing else of the
 * page is laid out or set for it.
 */
export default function RunningClocks({ clocks, order }: { clocks: readonly RunningClock[]; order: number }) {
  const gone = useSeconds(clocks.map((c) => c.since)).join(" ");
  const items = useMemo(() => {
    const seconds = gone.split(" ").map(Number);
    return clocks.map((c, i) => ({ ...c.text, text: `${runningFor(seconds[i] ?? 0)}${c.rest}` }));
  }, [clocks, gone]);
  return <PageTexts items={items} order={order} />;
}
