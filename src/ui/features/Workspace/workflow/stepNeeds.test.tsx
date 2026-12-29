import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { WorkflowStep } from "../store/types";
import StepCard, { type StepCardProps } from "./StepCard";
import { kindInfo, optionsOf, type StepKind } from "./kinds";
import { howOf, needsOf, kindSaid } from "./kindSaid";
import { speciesSet } from "./structureSteps";
import { filter, filterNeeds } from "../../../../lib/nodes/filter";
import { tag, tagNeeds } from "../../../../lib/nodes/tag";
import { readLists } from "./enumerate";
import { NO_POSITIONS } from "./substituents";
import { notReadyFor } from "./stepNeeds";
import { cardState } from "./cardState";

// Vitest runs in Node, with no page to mount on: the server's renderer draws the card.

const step = (kind: StepKind, options: Record<string, string> = {}): WorkflowStep => ({ id: 1, kind, x: 0, y: 0, options }) as WorkflowStep;

/** A step's card, its inputs there and its state Ready, saying what Workflow2D has it say where it cannot run (stepNeeds `notReadyFor`). */
function card(s: WorkflowStep, more: Partial<StepCardProps> = {}): string {
  const info = kindInfo(s.kind);
  const noop = () => {};
  return renderToString(
    <StepCard
      step={s}
      info={info}
      who="Meno"
      how={howOf(info.options ?? [], s.options, kindSaid(info.kind).how)}
      state="ready"
      open={false}
      inputs={[]}
      missing={notReadyFor(s)}
      optionList={info.options ?? []}
      options={optionsOf(info.options ?? [], s.options)}
      kinds={[]}
      runs={[]}
      onOptions={noop}
      onKind={noop}
      onShowRun={noop}
      onKeepRun={noop}
      onCardDown={noop}
      onContextMenu={noop}
      onHover={noop}
      onClose={noop}
      {...more}
    />,
  );
}

describe("what a step still needs before it can run", () => {
  it("is said for Species with neither a charge nor a multiplicity, or one that does not read - nothing once it can run", () => {
    expect(needsOf(step("species"))).toBe("Give a charge, a multiplicity, or both");
    expect(needsOf(step("species", { charge: "one" }))).toBe('The charge "one" is not a whole number');
    expect(needsOf(step("species", { multiplicity: "0" }))).toBe('The multiplicity "0" is not a whole number of 1 or more');
    expect(needsOf(step("species", { charge: "-1" }))).toBeUndefined();
    expect(needsOf(step("species", { multiplicity: "2" }))).toBeUndefined();
  });

  it("is said for Measure with no measurements, and Tag with no name", () => {
    expect(needsOf(step("measure"))).toBe("No measurements yet");
    expect(needsOf(step("measure", { measurements: "1-2" }))).toBeUndefined();
    expect(needsOf(step("tag"))).toBe("Name the tag");
    expect(needsOf(step("tag", { name: "R" }))).toBeUndefined();
  });

  it("is said for Filter with no conditions, or a line that does not read - in the words its run is refused with", () => {
    expect(needsOf(step("filter"))).toBe("No conditions yet");
    expect(needsOf(step("filter", { conditions: "mw" }))).toBe('"mw" compares nothing: it takes a property, then < ≤ > ≥ = or ≠, then a value');
    expect(needsOf(step("filter", { conditions: "mw < 300" }))).toBeUndefined();
    expect(filter([], { conditions: [], match: "all" })).toEqual({ ok: false, said: filterNeeds("") });
  });

  it("is said for Tag with no name, in one phrase: its card's, its how's and its run's", () => {
    expect(tagNeeds(" ")).toBe("Name the tag");
    expect(tag([], { name: " " })).toEqual({ ok: false, said: "Name the tag" });
    expect(kindSaid("tag").how!({ name: "" })).toBe("Name the tag");
  });

  it("is said for Enumerate with no lists, an empty one, or no positions or groups - as its run says them", () => {
    // (by R groups, as a new step has it: R1 with nothing under it)
    expect(needsOf(step("enumerate"))).toBe("R1 has no options");
    expect(readLists("R1:\n").problems).toContain("R1 has no options");
    expect(needsOf(step("enumerate", { lists: "" }))).toBe("No lists yet");
    expect(needsOf(step("enumerate", { lists: "R1: Me\nEt" }))).toBeUndefined();
    // (by substituents)
    expect(needsOf(step("enumerate", { way: "substituents" }))).toBe(NO_POSITIONS);
    expect(needsOf(step("enumerate", { way: "substituents", positions: "3" }))).toBe("No groups yet: type one to a line");
    expect(needsOf(step("enumerate", { way: "substituents", positions: "3", groups: "Me" }))).toBeUndefined();
  });

  it("is nothing for a step that takes no such options, or whose defaults run", () => {
    expect(needsOf(step("combine"))).toBeUndefined();
    expect(needsOf(step("chart"))).toBeUndefined();
    expect(needsOf(step("populations"))).toBeUndefined();
  });

  it("is what Species' run is refused with, word for word", () => {
    for (const [charge, multiplicity] of [["", ""], ["one", ""], ["", "0"]])
      expect(speciesSet([], "molecules", charge, multiplicity)).toEqual({ ok: false, said: needsOf(step("species", { charge, multiplicity })) });
  });

  it("is said in the mark beside the card, the card saying Cannot run where Ready would be - never Ready while it cannot run - and its summary its kind alone", () => {
    const needing = card(step("species"));
    expect(needing).toContain(">Cannot run<");
    expect(needing).not.toContain(">Ready<");
    // (as shown: in the card's words, not its tooltips - the need itself said in its mark, drawn beside the card: cardState `why`)
    const shown = (html: string, words: string) => html.replace(/<[^>]*>/g, "\n").split("\n").filter((t) => t.includes(words)).length;
    expect(shown(needing, "Give a charge, a multiplicity, or both")).toBe(0);
    expect(shown(card(step("filter")), "No conditions yet")).toBe(0);
    expect(cardState("ready", undefined, undefined, 0, notReadyFor(step("species")))).toMatchObject({ text: "Cannot run", why: "Give a charge, a multiplicity, or both" });
    // (how it works, said where it can run)
    expect(card(step("species", { charge: "0" }))).toContain("Species \u00b7 Charge 0, its own multiplicity");
    expect(card(step("species", { charge: "0" }))).toContain(">Ready<");
  });
});

describe("a step whose last run brought nothing in", () => {
  it("says on its card whose results stand under it, open and shut alike: after Stopped, after Failed - never with a run that gave its own", () => {
    const from = "results from 14:02";
    expect(cardState("stopped", "Stopped after 0:31", undefined, 0, undefined, from)).toEqual({ icon: "stopped", text: "Stopped after 0:31 \u00b7 results from 14:02", tone: "quiet" });
    expect(cardState("failed", "It did not converge", undefined, 0, undefined, from)).toEqual({ icon: "failed", text: "Failed \u00b7 results from 14:02", tone: "attention", why: "It did not converge" });
    expect([cardState("stopped", "Stopped after 0:31", undefined, 0).text, cardState("failed", "Why", undefined, 0).text]).toEqual(["Stopped after 0:31", "Failed"]);
    const stopped = { ...step("species"), ran: { at: 0, ok: false, stopped: true, nothing: true, said: "Stopped after 0:31", input: "k" } } as WorkflowStep;
    expect(card(stopped, { state: "stopped", missing: undefined, from })).toContain(">Stopped after 0:31 \u00b7 results from 14:02<");
  });
});
