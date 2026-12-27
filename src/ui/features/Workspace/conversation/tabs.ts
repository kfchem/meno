import { outsidePlugin, type Outside } from "./outside";
import type { FrameTab } from "../pageGl/frameParts";
import { connectionFor } from "./connections";
import { THIS_COMPUTER } from "./turn";
import type { Conversation } from "./types";

/**
 * What a conversation's tab says - it has no name: where what lies inside its
 * frame may go - sent to the hosts its model plugin's manifest names (the
 * ones its consent names and Meno holds it to: modelConnection), or kept on
 * this computer (the scripted test model, `THIS_COMPUTER`) - while it talks too; or that it sends nothing (the maintainer,
 * 2026-11-07: its frame shows that what is in it may be sent away).
 */
export function statusOf(c: Conversation, talking: boolean, outside?: Outside): string {
  // (a session outside Meno waited for or joined: that is what the conversation is with, whatever plugin a model would be talked through)
  if (outside?.kind === "waiting") return "Waiting for a session";
  if (outside?.kind === "joined") return `Joined to ${outside.client.slice(0, 40) || "a session"}`;
  const via = connectionFor(c);
  // (with a plugin for sessions outside Meno nothing is missing: one can be joined)
  if (!via) return outsidePlugin() ? "Sends nothing yet" : "Sends nothing: no model plugin";
  if (via.to === THIS_COMPUTER) return talking ? "Talking… · stays on this computer" : "Stays on this computer";
  return talking ? `Talking… · sending to ${via.to}` : `May be sent to ${via.to}`;
}

/** What the column's tab for a conversation read in it says: its icon alone, no name - a conversation has none - and what it is for those who point at it. */
export const COLUMN_TAB = { name: "", title: "Conversation" } as const;

/** Its tab's icon: something going away from this computer, a computer where it stays, or a conversation that sends nothing. */
export function iconOf(c: Conversation, outside?: Outside): string {
  if (outside?.kind === "waiting" || outside?.kind === "joined") return "this-computer";
  const via = connectionFor(c);
  return !via ? "chat" : via.to === THIS_COMPUTER ? "this-computer" : "sent-away";
}

/** The frames of the page's conversations (as drawn, `frames`, else as the document has them), as FrameTabs draws them (pageGl/FrameTabs): outward - their own line, not a set's - and a conversation's words. */
export function conversationTabs(
  conversations: readonly Conversation[],
  o: {
    hovered: number | null;
    shown: number | null;
    talking: Record<number, { running: boolean } | undefined>;
    frames?: ReadonlyMap<number, { x0: number; y0: number; x1: number; y1: number }>;
    /** Each conversation's state as far as a session outside Meno goes, by its number (conversation/outside). */
    outside?: Readonly<Record<number, Outside>>;
  },
): FrameTab[] {
  return conversations.map((c) => ({
    key: `conversation:${c.id}`,
    // (as it is drawn, on its way to where the document has it: a frame grown to hold its card is eased out to it)
    box: o.frames?.get(c.id) ?? { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 },
    ...(c.wholePage ? { tabOnly: true as const } : { edges: true as const }),
    tone: o.shown === c.id ? "chosen" : o.hovered === c.id ? "hover" : "rest",
    outward: true as const,
    tab: { icon: iconOf(c, o.outside?.[c.id]), status: statusOf(c, !!o.talking[c.id]?.running, o.outside?.[c.id]), ...(c.wholePage ? { warn: "Sees the whole page" } : {}) },
  }));
}
