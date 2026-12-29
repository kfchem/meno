import { doWith } from "../parts/asked";
import { toCome } from "../parts/registry";
import type { EditorState } from "./types";

/** What opens the column, or puts down a text: each, by whether it does as it is called. */
const OPENS = {
  addTexts: () => true,
  newText: () => true,
  showText: () => true,
  readText: () => true,
  readPdf: () => true,
  showPdf: () => true,
  readSetTable: () => true,
  showSetTable: () => true,
  readConversation: () => true,
  showStepList: (shown: boolean) => shown,
} satisfies { [K in keyof EditorState]?: (...with_: never[]) => boolean };

/**
 * `acts`, the store's own, each of `OPENS` kept till the column and the texts are there (../parts/column) where they are still to come, and
 * done then, once; never so in the app. `on`: the store, whose page says that they could not be fetched.
 */
export function onceColumnThere<S extends Pick<EditorState, keyof typeof OPENS>>(acts: S, on: () => object): S {
  const kept: Record<string, unknown> = {};
  for (const name of Object.keys(OPENS) as (keyof typeof OPENS)[]) {
    const act = acts[name] as (...a: unknown[]) => void;
    const opens = OPENS[name] as (...a: unknown[]) => boolean;
    kept[name] = (...a: unknown[]) => (toCome("column") && opens(...a) ? doWith("column", on(), () => act(...a)) : act(...a));
  }
  return { ...acts, ...kept };
}
