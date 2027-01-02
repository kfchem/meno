/**
 * The names on the page kept those of their structures (docs/EDITOR-2D.md, *Text*): once the page has been as it is for a moment, with no
 * press held and nothing being typed, the name of each structure changed is asked off the page's thread and written in its words, with no
 * step of its own. Until it comes the words stand as they were. An edit meanwhile lets go of what was asked.
 */
import { useEffect } from "react";
import type { DocumentStore } from "../../../../lib/doc";
import type { NameKind, NamesWritten } from "../../../../lib/chem/names/write";
import { namesOfParts } from "../chem/namesOfDrawn";
import { movingNow } from "../chem/crossings";
import type { WorkspaceDocument } from "../document";
import { documentOf, type EditorStore } from "../store";
import { lookedAt } from "../store/lookedAt";
import type { Model } from "../store/types";
import { followed, following, nameOf, namesFollowed, type Followed } from "../utils/nameFollows";
import { pressHeld } from "./pressHeld";

/** How long the page is as it is before a name is asked, in ms: one drawing bond after bond sees one change, as they stop. */
export const NAME_RESTS_MS = 250;
/** How many names are kept by their structures' keys. */
const KEPT = 400;

type Doc = Pick<DocumentStore<WorkspaceDocument>, "getState" | "subscribe" | "amend" | "lastChange">;
type With = { ask?: (parts: readonly Model[], signal: AbortSignal) => Promise<NamesWritten[]>; /** A press held, something being typed: asked once that is over. */ busy?: () => boolean; /** The page only looked at: nothing asked, nothing written. */ still?: () => boolean };

type Names = readonly { name: string; kind: NameKind }[];
/** The one of `names` of the kind `kind`, or - none asked for, or none of that kind - the one given first; empty where there is none. */
const nameOfKind = (names: Names, kind: NameKind | undefined): string => (names.find((n) => n.kind === kind) ?? names[0])?.name ?? "";

/** The names of `doc` followed from now on, till what it gives is called. */
export function followNames(doc: Doc, { ask = namesOfParts, busy = () => false, still = () => false }: With = {}): () => void {
  // (the names had, by key, none where there is none: the one used longest ago let go of first)
  const had = new Map<string, Names>();
  let known = new Map<number, Followed>();
  let seen: Pick<WorkspaceDocument, "model" | "captions"> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let left: AbortController | null = null;

  /** The names behind, those had before written at once. */
  const behind = (): Followed[] => {
    const page = doc.getState();
    known = followed(page, known);
    const late = following(page.captions).flatMap((c) => (nameOf(c.name.of, known.get(c.id)!) ? [] : [known.get(c.id)!]));
    write(late.filter((f) => had.has(f.key)));
    return late.filter((f) => !had.has(f.key));
  };
  const write = (of: readonly Followed[]) => {
    if (!of.length) return;
    const { model } = doc.getState();
    const kinds = new Map(following(doc.getState().captions).map((c) => [c.id, c.name.kind]));
    const names = new Map(of.map((f) => [f.id, { of: f.key, text: nameOfKind(had.get(f.key)!, kinds.get(f.id)) }]));
    for (const f of of) keep(f.key, had.get(f.key)!);
    // (in every state that has this drawing; another's is written as it is come to)
    doc.amend((d) => (d.model === model ? namesFollowed(d, names) : d));
  };
  const keep = (key: string, names: Names) => {
    had.delete(key);
    had.set(key, names);
    if (had.size > KEPT) had.delete(had.keys().next().value!);
  };
  const askNow = () => {
    timer = undefined;
    if (busy()) return rest();
    const late = behind();
    if (!late.length) return;
    const own = (left = new AbortController());
    const keys = [...new Map(late.map((f) => [f.key, f]))].map(([, f]) => f);
    ask(keys.map((f) => f.part), own.signal).then(
      (names) => {
        if (own.signal.aborted) return;
        left = null;
        names.forEach((n, i) => keep(keys[i].key, "names" in n ? n.names : []));
        behind();
      },
      // (not to be had now: the words stand as they are till the structure is next changed)
      () => {},
    );
  };
  const rest = (ms = NAME_RESTS_MS) => {
    clearTimeout(timer);
    timer = setTimeout(askNow, ms);
  };
  const changed = () => {
    const { model, captions } = doc.getState();
    if (seen?.model === model && seen.captions === captions) return;
    seen = { model, captions };
    const change = doc.lastChange();
    if (change === "amend") return;
    left?.abort();
    left = null;
    clearTimeout(timer);
    timer = undefined;
    if (still() || !following(captions).length) return;
    // (gone back to, or opened: a name had before is there in the same frame)
    if (change === "travel" && !busy()) behind();
    rest(change === "reset" ? 0 : undefined);
  };
  const stop = doc.subscribe(changed);
  changed();
  return () => {
    stop();
    left?.abort();
    clearTimeout(timer);
  };
}

/** Whether the chemist is in the midst of something in `store`: a press held, a thing being moved, a label or words being typed. */
export function busyIn(store: EditorStore): boolean {
  const { labelEdit, captionEdit } = store.getState();
  return pressHeld() || movingNow() || labelEdit.active || !!captionEdit;
}

/** The names on the page of `store` followed while it is edited: of a page only looked at, they stand as they were saved. */
export function useNamesFollowed(store: EditorStore): void {
  useEffect(() => {
    const doc = documentOf(store);
    return doc ? followNames(doc, { busy: () => busyIn(store), still: () => lookedAt(store) }) : undefined;
  }, [store]);
}
