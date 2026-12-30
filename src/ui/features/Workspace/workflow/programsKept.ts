/** What a workspace's file and its cards ask of what a program answered (./programs), without what reads one: a refusal read back, how many names one keeps, and a time told. */
import { failureKindOf, WORDS_MOST } from "./failures";
import type { Refusal } from "./programs";

/**
 * The entries a plugin refused as it prepared the others' jobs (`refused`
 * beside `jobs`: `{"entry": 2, "why": "..."}`), each among the `count`
 * sent and named once; none where it named none, or named one wrongly.
 */
export function readRefused(raw: unknown, count: number): Refusal[] {
  const list = (raw as { refused?: unknown } | null)?.refused;
  if (!Array.isArray(list) || list.length > count) return [];
  const out: Refusal[] = [];
  for (const r of list) {
    const g = r as { entry?: unknown; why?: unknown; kind?: unknown } | null;
    const entry = g?.entry;
    if (!Number.isInteger(entry) || (entry as number) < 0 || (entry as number) >= count || out.some((o) => o.entry === entry) || typeof g?.why !== "string") return [];
    out.push({ entry: entry as number, kind: g.kind === undefined ? "refused" : failureKindOf(g.kind), why: g.why.trim().slice(0, WORDS_MOST) || "It did not say why" });
  }
  return out;
}
/** The most structures a step on structures drawn makes of one. */
export const MADE_OF_ONE = 64;
/** The most characters of a run's options in words (`StepRan.doer`) a page keeps: a card shows four short lines of it. */
export const HOW_KEPT = 600;
/** The most characters of what a step names where its line is pointed at (`StepRan.named`) a saved page keeps (workflow/saved). */
export const NAMED_KEPT = 4000;
/** How long, as a clock says it: 0:42, 12:03, 1:02:03. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
