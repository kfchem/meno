/**
 * Structures' identities (lib/chem/identity `identity`) worked out off the thread the drawing runs on
 * (identityWorker.ts), by the one rule every such worker goes by (lib/work/keptWorker); where there are no workers - tests - in
 * place. Each answer is kept by what was asked - the structure's content, not where it lies - so the same structure drawn
 * again, moved or put in a set, is answered at once.
 *
 * Read on the drawing thread (`identityKnown`), a structure not yet answered is worked out in place only where it is small
 * (`IN_PLACE_MOST` atoms, a grouped structure weighed by its writings: `inPlaceWeight`); else it is asked of the worker and said pending (undefined), and whoever shows it is told when
 * the answer lands (`useIdentitiesAnswered`). A caller that may wait asks first (`identitiesAsked`) and then reads.
 *
 * What only somebody showing it waits for is worked out while it is shown: every `SHOWN_MS` those that show one are told to read
 * again, and one nobody reads then is dropped. One not worked out in its time (`ANSWER_MOST_MS`), or that the worker failed on, is
 * kept as that (`late`): the same as no other structure, never worked out on the drawing thread, and asked of the worker again only
 * once it is read a while after (lib/work/keptWorker `AGAIN_MS`).
 */
import { create } from "zustand";
import { constitutionKey, identity, notStated, type Identity, type IdentityInput } from "../../../../lib/chem/identity";
import { keptWorker, LetGo } from "../../../../lib/work/keptWorker";
import { NO_ANSWER_CAME, NOT_YET } from "../../../../lib/table";
import { cageLabelled } from "./cageLabelled";

/** An identity found; `late`: not worked out, its `text` the same as no other's. */
export type Found = Identity & { late?: true };
/**
 * What is asked of a structure: its identity, or its constitution's key (lib/chem/identity `constitutionKey`) as the text, or
 * which of its cage atoms the CIP labels (chem/cageLabelled).
 */
export type Asked = "identity" | "constitution" | "cage labels";

/**
 * The most atoms a structure not yet answered may have to be worked out on the drawing thread. Not by its cost, which
 * cannot be told before - tetraphenylmethane, 25 atoms, took about 60 ms where imatinib, 37, took 20 - but small enough
 * that none of that size takes long.
 */
export const IN_PLACE_MOST = 16;

/**
 * What a structure's identity costs to work out, against `IN_PLACE_MOST`: its atoms - and, with AND or OR groups, as many times over
 * as the stereoisomers it stands for that identity writes (lib/chem/identity `grouped`: two to the power of its groups) - found in review.
 */
export const inPlaceWeight = (input: IdentityInput): number => input.atoms.length * 2 ** Math.min(input.groups?.length ?? 0, 8);

/**
 * The longest one structure's identity may take the worker, in ms, from its own turn: well past what the largest structures asked
 * of it take (Pd(PPh3)4, a few seconds). Past it, it is kept as not worked out (`late`).
 */
export const ANSWER_MOST_MS = 60_000;

/** How long what is asked only to be shown (`identityKnown`) is worked out before those that show it are told to read it again. */
export const SHOWN_MS = 3000;
/** How long they then have to: what nobody read is dropped. */
const READ_AGAIN_MS = 1000;

/** How much is kept, in characters of what was asked and answered; past it, what was read longest ago is let go, and asked again as needed. */
const KEPT_MOST = 32e6;

/** The answers kept, by what was asked (`keyOf`), the one read longest ago first. */
const known = new Map<string, Found>();
let held = 0;
/** What is asked only to be shown, by its key: when it was last read, and how to leave it. */
const shown = new Map<string, { read: number; leave: AbortController }>();
let telling: ReturnType<typeof setTimeout> | null = null;

/** How many answers have landed since the app started, or been asked for again: what shows an answer reads it, and renders again when it moves. */
export const useIdentitiesAnswered = create<{ answered: number }>(() => ({ answered: 0 }));

/** How many characters an answer takes. */
const sizeOf = (f: Found): number => f.text.length + (f.cut?.length ?? 0);
const keyOf = (input: IdentityInput, kind: Asked) => `${kind}|${JSON.stringify(input)}`;
/** What is asked, worked out here. */
const hereNow = (input: IdentityInput, kind: Asked): Found =>
  kind === "constitution" ? { text: constitutionKey(input), complete: true } : kind === "cage labels" ? { text: cageLabelled(input), complete: true } : identity(input);

/**
 * Whether what is asked is written afresh at each ask, never kept: the identity or the constitution of a structure with a metal
 * whose ligands are not stated (lib/chem/ligandsNotStated), which is the same as no other - another drawn alike included.
 */
const fresh = (input: IdentityInput, kind: Asked): boolean => kind !== "cage labels" && notStated(input);

function keep(key: string, found: Found): Found {
  known.set(key, found);
  held += key.length + sizeOf(found);
  for (const [k, f] of known) {
    if (held <= KEPT_MOST || k === key) break;
    known.delete(k);
    held -= k.length + sizeOf(f);
  }
  return found;
}

/** What is kept under `key`, now the last to be let go: nothing, where it was not worked out and it is time to try it again. */
function had(key: string): Found | undefined {
  const found = known.get(key);
  if (!found) return undefined;
  known.delete(key);
  if (found.late && !worker.givenUp(key)) {
    held -= key.length + sizeOf(found);
    return undefined;
  }
  known.set(key, found);
  return found;
}

/** How many are handed to the worker at once: most take far under a frame. */
const AHEAD = 16;
const worker = keptWorker<{ input: IdentityInput; kind?: Asked }, { found: Found }>(() => new Worker(new URL("./identityWorker.ts", import.meta.url), { type: "module" }), {
  most: ANSWER_MOST_MS,
  ahead: AHEAD,
});

let notWorkedOut = 0;
const session = Math.random().toString(36).slice(2, 10);
/** What stands for a structure whose identity was not worked out: a text no other has, another such one included. */
const late = (): Found => ({ text: `?not-worked-out:${session}:${++notWorkedOut}`, complete: false, late: true });

const landed = () => useIdentitiesAnswered.setState((s) => ({ answered: s.answered + 1 }));

/**
 * `input`'s identity (or what else `kind` asks), from what is kept, or worked out in the worker - in place where there are no workers.
 * Refused only where who asks leaves (`signal`): one that could not be worked out is an answer too (`late`).
 */
export function identityAsked(input: IdentityInput, kind: Asked = "identity", signal?: AbortSignal): Promise<Found> {
  if (fresh(input, kind)) return Promise.resolve(hereNow(input, kind));
  const key = keyOf(input, kind);
  const kept = had(key);
  if (kept) return Promise.resolve(kept);
  const answer =
    typeof Worker === "undefined"
      ? Promise.resolve().then(() => hereNow(input, kind))
      : worker.ask({ input, ...(kind === "identity" ? {} : { kind }) }, { key, signal }).then(
          (a) => a.found,
          (why: unknown) => {
            if (why instanceof LetGo) throw why;
            // (a small one takes no time here; a larger one is never worked out on the drawing thread)
            return inPlaceWeight(input) <= IN_PLACE_MOST ? hereNow(input, kind) : late();
          },
        );
  return answer.then((found) => {
    // (asked by several, it lands once)
    const first = known.get(key);
    if (first) return first;
    keep(key, found);
    landed();
    return found;
  });
}

/** Those that show what is still being worked out told to read it again; what none of them read within a moment dropped. */
function tellThem(): void {
  telling = setTimeout(() => {
    const told = Date.now();
    landed();
    telling = setTimeout(() => {
      telling = null;
      for (const [key, one] of [...shown]) {
        if (one.read >= told) continue;
        shown.delete(key);
        one.leave.abort();
      }
      if (shown.size) tellThem();
    }, READ_AGAIN_MS);
  }, SHOWN_MS);
}

/** Each of `inputs` answered (`identityAsked`): for a caller that may wait before it reads them (`identityKnown`). */
export function identitiesAsked(inputs: readonly IdentityInput[], signal?: AbortSignal): Promise<Found[]> {
  return Promise.all(inputs.map((input) => identityAsked(input, "identity", signal)));
}

/**
 * `input`'s identity where it is known, or small enough to work out here (`IN_PLACE_MOST`, or `most` where a caller's own
 * measure of what it asks says otherwise); else undefined - pending - and asked of the worker, so that it is known once its
 * answer lands.
 */
export function identityKnown(input: IdentityInput, kind: Asked = "identity", most = IN_PLACE_MOST): Found | undefined {
  if (fresh(input, kind)) return hereNow(input, kind);
  const key = keyOf(input, kind);
  const kept = had(key);
  if (kept) return kept;
  // (with no workers - tests - there is no drawing thread to keep free: worked out here, as before)
  if (inPlaceWeight(input) <= most || typeof Worker === "undefined") return keep(key, hereNow(input, kind));
  const asked = shown.get(key);
  if (asked) {
    asked.read = Date.now();
    return undefined;
  }
  const one = { read: Date.now(), leave: new AbortController() };
  shown.set(key, one);
  const done = () => {
    if (shown.get(key) === one) shown.delete(key);
    if (shown.size || !telling) return;
    clearTimeout(telling);
    telling = null;
  };
  identityAsked(input, kind, one.leave.signal).then(done, done);
  if (!telling) tellThem();
  return undefined;
}

/** `input`'s identity where it is kept, and nothing asked: for what works one out itself where nobody asked it ahead (`identitiesAsked`). */
export const identityKept = (input: IdentityInput, kind: Asked = "identity"): Found | undefined => (fresh(input, kind) ? hereNow(input, kind) : had(keyOf(input, kind)));

/**
 * Every answer let go, and the worker with what waits on it, never to land (tests): the next ask makes a worker as it then
 * is.
 */
export function forgetIdentities(): void {
  if (telling) clearTimeout(telling);
  telling = null;
  shown.clear();
  worker.letGo();
  known.clear();
  held = 0;
}

/**
 * A table's constitution cell (lib/table `moleculesAsTable`) as the drawing thread may write it: the structure's
 * `constitutionKey` where it is known, or small enough to work out here; else the words that say it is still being worked
 * out, the worker asked - or that it was not worked out in time.
 */
export function constitutionKnown(input: IdentityInput): string {
  const found = identityKnown(input, "constitution");
  return !found ? NOT_YET : found.late ? NO_ANSWER_CAME : found.text;
}
