import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import type { WorkflowStep } from "../store/types";
import StepCard from "./StepCard";
import OptionsForm from "../../../options/OptionsForm";
import { stepOptions, stepRole, stepValues } from "./doers";
import { optionsNeed } from "./stepNeeds";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { inputsOf, kindInfo, optionsOf } from "./kinds";
import { runRows } from "./runRows";

// Vitest runs in Node, with no page to mount on: the server's renderer draws the card.

/** A Filter step's card, open to its options. */
function card(): string {
  const s = { id: 1, kind: "filter", x: 0, y: 0, options: {} } as WorkflowStep;
  const info = kindInfo(s.kind);
  const noop = () => {};
  return renderToString(
    <StepCard
      step={s}
      info={info}
      who="Meno"
      how=""
      state="ready"
      open
      inputs={inputsOf(s.kind).map((p) => ({ id: p.id, name: p.name, look: "plain" as const }))}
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
    />,
  );
}

describe("a step's card open to its options", () => {
  it("shows its words and its Close as they are, with no stand-in for them: nothing in it is chosen by the zoom", () => {
    const html = card();
    expect(html).toMatch(/>Close</);
    expect(html).toMatch(/>Meno</);
    for (const gone of ["meno-barred", "meno-words", "aria-hidden=\"false\""]) expect(html).not.toContain(gone);
  });
});

describe("a step's card with the runs it lists", () => {
  /** A Filter step's card, open, of a step with these runs. */
  const listing = (more: Partial<WorkflowStep>) => {
    const s = { id: 1, kind: "filter", x: 0, y: 0, options: {}, ...more } as WorkflowStep;
    const noop = () => {};
    const html = renderToString(
      <StepCard step={s} info={kindInfo(s.kind)} who="Meno" how="" state="ready" open inputs={[]} optionList={[]} options={{}} kinds={[]} runs={runRows(s)}
        onOptions={noop} onKind={noop} onShowRun={noop} onKeepRun={noop} onCardDown={noop} onContextMenu={noop} onHover={noop} onClose={noop} />,
    );
    return { runs: html.includes(">Runs<"), shown: html.match(/>Shown</g)?.length ?? 0, show: html.match(/>Show</g)?.length ?? 0, keep: html.match(/>Keep</g)?.length ?? 0 };
  };
  const ran = { at: 2, ok: true, said: "2 kept", input: "k" };
  const run = { at: 1, ok: true, said: "1 kept", input: "k", kind: "filter" as const };

  it("lists the one it shows with an earlier one, not that one alone", () => {
    expect(listing({ ran, runs: [run] })).toEqual({ runs: true, shown: 1, show: 1, keep: 2 });
    expect(listing({ ran })).toEqual({ runs: false, shown: 0, show: 0, keep: 0 });
  });

  it("lists the run of a step pasted, which has not run, though it is one alone: to be shown", () => {
    expect(listing({ runs: [run] })).toEqual({ runs: true, shown: 0, show: 1, keep: 1 });
  });
});

describe("a step's card that still needs a value of its options", () => {
  /** An Energy window's card, open, with no window: asking (`asks`) or not. */
  const windowCard = (asks: boolean) => {
    const s = { id: 2, kind: "energy-window", x: 0, y: 0, options: {} } as WorkflowStep;
    const info = kindInfo(s.kind);
    const noop = () => {};
    return renderToString(
      <StepCard
        step={s}
        info={info}
        who="Meno"
        how=""
        state="ready"
        open
        asks={asks}
        inputs={inputsOf(s.kind).map((p) => ({ id: p.id, name: p.name, look: "plain" as const }))}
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
      />,
    );
  };
  it("opened to ask, has its window field asked for - and no field, opened otherwise", () => {
    expect(windowCard(true).match(/data-asked="true"/g)).toHaveLength(1);
    expect(windowCard(false)).not.toContain("data-asked");
  });
});

describe("a step with no window anywhere, its card opened as it is put down", () => {
  it("asks: its window field is the one taken - and with Settings' window, nothing is asked", () => {
    const bare = { id: 3, kind: "energy-window", by: "meno", x: 0, y: 0 } as WorkflowStep;
    const form = () =>
      renderToString(<OptionsForm options={stepOptions(bare)} values={stepValues(bare)} onChange={() => {}} asks={!!optionsNeed(bare)} />);
    expect(form().match(/data-asked="true"/g)).toHaveLength(1);
    useAppSettings.setState((s) => ({ ...s, options: { [stepRole("energy-window", "meno")]: { window: 2.5 } } }));
    try {
      expect(form()).not.toContain("data-asked");
    } finally {
      useAppSettings.setState((s) => ({ ...s, options: {} }));
    }
  });
});
