/**
 * Enumerate's products made in a worker of their own (./enumerateOff): each laid out and its identity worked out, which for a
 * long list takes seconds the drawing is not to wait on. One run a message, answered by its id. *Check structures* on many
 * drawings besides (./checkOff), some of them a message.
 */
import { setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { checked, readOf } from "./checkStructures";
import { enumerated } from "./enumerate";
import { substituted } from "./substituents";
import type { WorkerMessage } from "./enumerateOff";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<WorkerMessage>) => void;
  postMessage: (message: unknown) => void;
};

/** The chemist's own labels as last given, told apart as text: what was read by them is kept until they change. */
let given = "[]";

scope.onmessage = (e) => {
  const { id, asked, own } = e.data;
  try {
    const now = JSON.stringify(own);
    if (now !== given) setCustomAbbreviations(own);
    given = now;
    const made =
      asked.way === "check"
        ? asked.drawn.map((m) => checked(readOf(m), new Set(asked.keep)))
        : asked.way === "substituents"
          ? substituted(asked.template, asked.positions, asked.text, asked.combine, asked.style)
          : enumerated(asked.template, asked.text, asked.style);
    scope.postMessage({ id, ok: true, made });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
