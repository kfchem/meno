/** What draws a pair of structures between the two (./InBetween) tells what stands on them how the page round them is just then. */
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Becoming } from "../utils/becoming";
import { InBetween } from "./InBetween";
import type { Round } from "./talkMotion";
import { Turn } from "./talkTurns";

const told = vi.hoisted(() => [] as { a: string; b: string; t: number; round: unknown }[]);
// (drawn once, as it is now: on a server, React asks for nothing else)
vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), useSyncExternalStore: (_: unknown, now: () => unknown) => now() }));
vi.mock("../components/Becoming2D", () => ({ Becoming2D: () => null }));
vi.mock("../components/RelationsOnWay", () => ({ default: (p: (typeof told)[number]) => (told.push(p), null) }));

it("what stands on a structure on its way hears how much of the page round it is there", () => {
  const turn = new Turn("structure:1", "structure:2", "one", () => null, null);
  const round: Round = { on: [], there: () => 0.25 };
  turn.show(0.5, round);
  renderToString(<InBetween way={{ structure: {} as Becoming }} side={0} turn={turn} ready={() => {}} />);
  expect(told).toEqual([expect.objectContaining({ a: "structure:1", b: "structure:2", t: 0.5, round })]);
});
