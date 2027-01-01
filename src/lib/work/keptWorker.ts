/**
 * A worker kept for one kind of job, and the one rule its jobs go by (docs/ARCHITECTURE.md, *Work off the drawing thread*):
 *
 * - A job is worked out as long as somebody waits for it. Each who asks may leave (`signal`); a job the last of them has left is
 *   dropped - at once while it waits its turn; where the worker is at it, it has a moment more to end (`MOMENT_MS`), and then the
 *   worker is let go and a new one made for the rest.
 * - A job has a limit suited to what it is (`most`), counted from its own turn and never from its asking. Past it the worker is let
 *   go, and the job refused as `NotInTime`, for whoever asked to say where its answer would stand.
 * - A worker that fails takes the job it was at with it, and no other: the rest go to a new one. No job is begun again by itself. Where
 *   two workers in a row fail with nothing answered, none can be had, and all that wait are refused.
 * - What was not done in its time, or failed, is given up under its `key`: asked again within a minute (`AGAIN_MS`) it is refused at
 *   once, and after that it is tried again - then refused for twice as long, should it be given up again, and so on, so that what the
 *   page asks by itself is never worked at in a circle. What a person asks for again has no key, and is tried again at once.
 * - Nothing is worked out on the drawing thread instead: who asks has the refusal, and says it.
 * - A worker with nothing to do is let go after a rest (`rest`), and the memory it held with it.
 *
 * An answer is a message with its question's `id`: `{ id, ok: true, ... }`, given whole to who asked, or `{ id, ok: false, error }`.
 */

/** What is said where a job was not done within its limit. */
export const NOT_IN_TIME = "not worked out in time";

/** A job refused because its limit was past. */
export class NotInTime extends Error {
  constructor() {
    super(NOT_IN_TIME);
  }
}

/** A job given up because who asked it left. */
export class LetGo extends Error {
  constructor() {
    super("let go of");
  }
}

/** How long a job nobody waits for any more may still take to end by itself, in ms: a new worker costs about as much to start. */
export const MOMENT_MS = 250;

/** How long a worker with nothing to do is kept, in ms, where its rules say nothing else. */
export const REST_MS = 60_000;

/** How long a question given up is refused at once when it is asked again under its key, in ms: twice as long each further time it is given up. */
export const AGAIN_MS = 60_000;

/** How many questions given up are remembered by their keys. */
const GIVEN_UP_MOST = 200;

/** The longest stretch counted at once, in ms: what the page was held or asleep past it is not counted against a job. */
const STRETCH_MS = 1000;

export type Rules = {
  /** The longest a job may take, in ms, from the moment the worker turns to it. */
  most: number;
  /** How many jobs the worker is handed at once, the one it is at among them: more than one where many short ones come together. */
  ahead?: number;
  /** How long it is kept with nothing to do, in ms (`REST_MS`); 0: let go as its last job ends. */
  rest?: number;
  /** Told as a worker is let go: what it held is gone. */
  ended?: () => void;
};

export type Asking = {
  /** Who asks leaves when it aborts: their promise is refused as `LetGo`. */
  signal?: AbortSignal;
  /** What the question is: asked again under one key while it waits, it is one job, done for all who ask it; given up, it is refused for a while (`AGAIN_MS`). */
  key?: string;
  /** This job's own limit, in ms, where it is not the worker's. */
  most?: number;
  /** What is handed over with the question, no copy made. Such a job is handed to the worker only at its turn. */
  transfer?: Transferable[];
  /** Told each message of the job's; whether it is one on the way, and not the answer. */
  onTheWay?: (message: never) => boolean;
};

export type KeptWorker<Q extends object, A> = {
  /** `question` answered, or refused: `NotInTime`, `LetGo`, or what went wrong. */
  ask(question: Q, how?: Asking): Promise<A>;
  /** All that waits refused as `LetGo`, and the worker let go. */
  letGo(): void;
  /** Why the question of this key would be refused at once now: given up not long enough ago (`AGAIN_MS`). None where it would be tried. */
  givenUp(key: string): Error | undefined;
  /** How many jobs it has, the one it is at among them. */
  jobs(): number;
};

type Message = { id: number; ok?: boolean; error?: string };
type Asker = { done: (answer: never) => void; fail: (why: Error) => void };
type Job = { id: number; question: object; most: number; key?: string; transfer?: Transferable[]; onTheWay?: (message: never) => boolean; askers: Set<Asker> };

const everyone = new Set<{ jobs(): number }>();

/** How many jobs wait or are worked out in all the workers there are: none, where nobody waits for anything. */
export const jobsWaiting = (): number => [...everyone].reduce((n, k) => n + k.jobs(), 0);

/** A worker kept for one kind of job: `make` makes one, the first time it is asked, and again after it was let go. */
export function keptWorker<Q extends object, A>(make: () => Worker, rules: Rules): KeptWorker<Q, A> {
  const ahead = rules.ahead ?? 1;
  // (in the order they are done: the worker is at the first, and has been handed the first `handed`)
  let jobs: Job[] = [];
  let handed = 0;
  let worker: Worker | null = null;
  let asked = 0;
  /** How many workers in a row failed with nothing answered. */
  let lost = 0;
  /** The first job's time: its timer, what is left of it, and whether it is past and only a late answer waited for. */
  let clock: { timer: ReturnType<typeof setTimeout>; left: number; past: boolean; of: Job } | null = null;
  let resting: ReturnType<typeof setTimeout> | null = null;
  const givenUp = new Map<string, { why: Error; until: number; wait: number }>();
  /** Since when the worker has been at jobs nobody waits for, one after another: they have one moment together. */
  let idleSince: number | null = null;

  const gone = (job: Job) => !job.askers.size;
  const refuse = (job: Job, why: Error) => {
    const { askers } = job;
    job.askers = new Set();
    for (const a of askers) a.fail(why);
  };
  const giveUp = (job: Job, why: Error) => {
    if (job.key !== undefined && !gone(job)) {
      const wait = 2 * (givenUp.get(job.key)?.wait ?? AGAIN_MS / 2);
      givenUp.delete(job.key);
      givenUp.set(job.key, { why, until: Date.now() + wait, wait });
      if (givenUp.size > GIVEN_UP_MOST) givenUp.delete(givenUp.keys().next().value!);
    }
    refuse(job, why);
  };
  const unclocked = () => {
    if (clock) clearTimeout(clock.timer);
    clock = null;
  };
  const end = () => {
    unclocked();
    if (resting) clearTimeout(resting);
    resting = null;
    handed = 0;
    idleSince = null;
    if (!worker) return;
    worker.terminate();
    worker = null;
    rules.ended?.();
  };
  const taken = (job: Job) => {
    const at = jobs.indexOf(job);
    if (at < 0) return;
    jobs.splice(at, 1);
    if (at < handed) handed--;
    if (clock?.of === job) unclocked();
  };

  const counted = (of: Job, left: number, past: boolean) => {
    unclocked();
    const stretch = Math.min(left, STRETCH_MS);
    const timer = setTimeout(() => {
      if (left > stretch) return counted(of, left - stretch, past);
      // (the page may have been held while the answer came: what is on its way is let in first)
      if (!past) return counted(of, MOMENT_MS, true);
      taken(of);
      jobs = jobs.filter((job) => !gone(job));
      end();
      giveUp(of, new NotInTime());
      go();
    }, stretch);
    clock = { timer, left, past, of };
  };

  const momentLeft = () => Math.max(0, MOMENT_MS - (Date.now() - (idleSince ??= Date.now())));

  /** The worker's error, or a question or an answer that could not be sent: the job it was at refused, the rest to a new worker. */
  const failed = (why: Error) => {
    const at = jobs[0];
    lost++;
    if (at) taken(at);
    end();
    const all = lost < 2 ? [] : jobs;
    if (all.length) jobs = [];
    if (at) giveUp(at, why);
    for (const job of all) giveUp(job, why);
    go();
  };

  const started = (): Worker => {
    const w = make();
    w.onmessage = (e: MessageEvent<Message>) => {
      if (w !== worker) return;
      lost = 0;
      const a = e.data;
      const job = jobs.find((x) => x.id === a.id);
      if (!job || job.onTheWay?.(a as never)) return;
      taken(job);
      if (a.ok) {
        if (job.key !== undefined) givenUp.delete(job.key);
        const { askers } = job;
        job.askers = new Set();
        for (const one of askers) one.done(a as never);
      } else giveUp(job, new Error(a.error));
      go();
    };
    w.onerror = (e) => {
      if (w === worker) failed(new Error(e.message || "the worker stopped"));
    };
    w.onmessageerror = () => {
      if (w === worker) failed(new Error("the worker's answer could not be read"));
    };
    return w;
  };

  /** The worker handed what it may have, and its first job's time counted. */
  const go = () => {
    if (!jobs.length) {
      if (rules.rest === 0) end();
      else if (worker && !resting) resting = setTimeout(end, rules.rest ?? REST_MS);
      return;
    }
    if (resting) clearTimeout(resting);
    resting = null;
    try {
      worker ??= started();
    } catch (e) {
      lost = 1;
      return failed(e instanceof Error ? e : new Error(String(e)));
    }
    while (handed < Math.min(ahead, jobs.length) && (!handed || !jobs[handed].transfer)) {
      const job = jobs[handed];
      try {
        worker.postMessage({ ...job.question, id: job.id }, job.transfer ?? []);
        handed++;
      } catch (e) {
        // (what cannot be sent is refused alone)
        jobs.splice(handed, 1);
        giveUp(job, e instanceof Error ? e : new Error(String(e)));
      }
    }
    const first = jobs[0];
    if (!first) return go();
    if (!gone(first)) idleSince = null;
    if (clock?.of !== first) counted(first, gone(first) ? momentLeft() : first.most, gone(first));
  };

  const leave = (job: Job, asker: Asker) => {
    if (!job.askers.delete(asker)) return;
    asker.fail(new LetGo());
    if (!gone(job)) return;
    const at = jobs.indexOf(job);
    if (at >= handed) jobs.splice(at, 1);
    else if (at === 0) counted(job, momentLeft(), true);
  };

  const refused = (key: string): Error | undefined => {
    const g = givenUp.get(key);
    return g && Date.now() < g.until ? g.why : undefined;
  };

  const kept: KeptWorker<Q, A> = {
    ask: (question, how = {}) =>
      new Promise<A>((done, fail) => {
        const { signal, key, transfer, onTheWay } = how;
        if (signal?.aborted) return fail(new LetGo());
        const before = key === undefined ? undefined : refused(key);
        if (before) return fail(before);
        let job = key === undefined ? undefined : jobs.find((x) => x.key === key && !gone(x));
        if (!job) {
          job = { id: ++asked, question, most: how.most ?? rules.most, key, transfer, onTheWay, askers: new Set() };
          jobs.push(job);
        }
        const mine = job;
        const left = () => leave(mine, asker);
        const asker: Asker = {
          done: (a) => (signal?.removeEventListener("abort", left), done(a)),
          fail: (why) => (signal?.removeEventListener("abort", left), fail(why)),
        };
        mine.askers.add(asker);
        signal?.addEventListener("abort", left);
        go();
      }),
    letGo: () => {
      const all = jobs;
      jobs = [];
      givenUp.clear();
      lost = 0;
      end();
      for (const job of all) refuse(job, new LetGo());
    },
    givenUp: refused,
    jobs: () => jobs.length,
  };
  everyone.add(kept);
  return kept;
}
