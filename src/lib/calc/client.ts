/**
 * Asking a plugin's worker that reads or writes files
 * (plugins/<id>/<version>/worker.py): one JSON object a line each way,
 * answers matched to questions by id, as the worker of a plugin that fills
 * a role is asked (lib/roles/client). It reads what it is sent, and writes
 * what it is given, and nothing else.
 *
 * The transport is handed in, so that the client knows nothing of how the
 * worker runs (a sidecar, here; anything that carries lines, in tests).
 */
import type { GridPlace } from "./grids";
import type { ReaderOutput } from "./output";
import type { OptionValues } from "../options";
import type { WrittenMolecule } from "../io/writers";
import { base64Of } from "../io/base64";
import type { PartLine, PicturesComing } from "../io/picturesGiven";

/**
 * A reader, however it runs - a plugin's worker, or Meno's own: what it
 * makes of a file of a kind - Meno says which, having told what the file is
 * (lib/io/kinds) - a promise it gave, asked for, and whether a file is of a
 * kind it told Meno it tells itself.
 */
export interface Reader {
  /** Its version, once it has said; Meno's own, empty. */
  version: string | null;
  /** `held` is the file's text - or its bytes, for a kind that is bytes. `coming`, where its reader gives a drawing: what is taken of pictures, said in the question, and what gathers their parts as they come before the answer. */
  read(kind: string, name: string, held: string | Uint8Array, coming?: PicturesComing): Promise<ReaderOutput>;
  /** What a promise it gave stands for - by its key - the file's name and text sent again; and the grid Meno lays values about a molecule on, where it has one to give (./grids `gridAbout`). */
  ask(kind: string, key: string, name: string, text: string, grid?: GridPlace): Promise<unknown>;
  /** Whether a file - by its name and its start, as text, or as bytes for a kind that is bytes - is of `kind`, one the reader tells itself (`probe` in its manifest). */
  probe(kind: string, name: string, head: string | Uint8Array): Promise<boolean>;
  /**
   * A file of `kind`, one it writes (`writes` in its manifest), named
   * `name`: what it holds, made of the molecules given with the options
   * chosen. Meno writes it where the chemist said.
   */
  write(kind: string, name: string, molecules: readonly WrittenMolecule[], options: OptionValues): Promise<string>;
}

export type ReaderTransport = {
  send(line: string): void;
  /** Hears each line the worker writes; the function returned stops it. */
  listen(onLine: (line: string) => void): () => void;
};

/** How long a reader may take over one file: a long output, a slow machine. */
const TIMEOUT_MS = 120_000;

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer?: ReturnType<typeof setTimeout>; coming?: PicturesComing };

/**
 * Hears a worker's questions, by id, as its clients ask them, have them
 * answered (or let go of them) and give up on them for want of an answer in
 * time: its clock and what keeps the computer awake (lib/plugins/idle,
 * awake), shared by the clients of one worker.
 */
export type Watch = { sent(id: number): void; settled(id: number): void; overdue(id: number): void };

/**
 * A question as a worker's queue on the host takes it (lib/plugins/queue):
 * its id, its request's name and its line - or how its line is made, once,
 * as it is handed over, where what it holds is to be as it is then; whether
 * it gives way to one that does not (`yields`: a later round of a search); and what its client
 * is told - handed over (`begun`, with the promise of its sending where that
 * can fail in words), its time running from then; taken back from a worker
 * stopped to let another go first (`paused`), its time stopped till it is
 * handed over again; failed by the queue (`fail`: its worker gone).
 */
export type Asked = {
  id: number;
  op: string;
  line: string | (() => string);
  yields?: boolean;
  begun(sent: unknown): void;
  paused(): void;
  fail(why: string): void;
};

/**
 * A worker's queue on the host (lib/plugins/process), where its clients'
 * questions wait to be handed over one at a time: asked (`ask`, in place of
 * a watch's `sent`), answered (`settled`), given up on for want of an
 * answer in time (`overdue`), or let go of by whoever asked (`cancel`).
 */
export type Queue = Omit<Watch, "sent"> & { ask(q: Asked): void; cancel(id: number): void };

/** A watch that is a queue: what the clients hand their questions to rather than send them themselves. */
export const isQueue = (w: Watch | Queue | undefined): w is Queue => !!w && "ask" in w;

/** Ids counted from 1: a worker's, for the clients that share it. */
export function counter(): () => number {
  let next = 1;
  return () => next++;
}

export class ReaderClient implements Reader {
  private pending = new Map<number, Pending>();
  private stop: () => void;
  /** Why it was closed, once it is: what it is asked from then on fails at once, saying so. */
  private closed: string | null = null;
  private notReady: (e: Error) => void = () => {};
  /** The reader's version, once its worker has said it is ready. */
  version: string | null = null;
  /** Its version, once its worker says it is ready - or why it never will, closed first. */
  readonly ready: Promise<string>;

  constructor(
    /** What it is called in messages: "cclib". */
    private name: string,
    private transport: ReaderTransport,
    private timeoutMs = TIMEOUT_MS,
    /** Where its questions' ids come from: shared with the other clients of the same worker, so that each hears only its own answers. */
    private ids: () => number = counter(),
    /** What hears each question asked, answered and given up on - or the worker's queue, which hands each over in turn (`Queue`). */
    private watch?: Watch | Queue,
  ) {
    let markReady!: (v: string) => void;
    this.ready = new Promise((resolve, reject) => {
      markReady = resolve;
      this.notReady = reject;
    });
    // (a client closed before its worker was ready, that no one waited on: nothing to say)
    this.ready.catch(() => {});
    this.stop = transport.listen((line) => this.receive(line, markReady));
  }

  private receive(line: string, markReady: (v: string) => void) {
    let m: { id?: number; ok?: boolean; result?: unknown; error?: string; event?: string; version?: string; of?: number } & PartLine;
    try {
      m = JSON.parse(line);
    } catch {
      // an answer it could not write as JSON - a number that is not one, say: the question it answers given up
      // now, rather than waited out
      const said = /^\s*\{\s*"id"\s*:\s*(\d+)\s*,/.exec(line);
      const p = said ? this.pending.get(Number(said[1])) : undefined;
      if (p) {
        this.pending.delete(Number(said![1]));
        clearTimeout(p.timer);
        this.watch?.settled(Number(said![1]));
        p.reject(new Error(`${this.name} answered in a form Meno cannot read`));
      }
      return; // else not an answer: what the reader's library printed, say
    }
    if (m.event === "ready") {
      this.version = m.version ?? "";
      markReady(this.version);
      return;
    }
    // (a part of a picture of the answer to come: of a question of another client's, or of none waiting, passed over)
    if (m.event === "part") {
      this.pending.get(m.of!)?.coming?.part(m);
      return;
    }
    const p = typeof m.id === "number" ? this.pending.get(m.id) : undefined;
    if (!p) return;
    this.pending.delete(m.id!);
    clearTimeout(p.timer);
    this.watch?.settled(m.id!);
    if (m.ok) p.resolve(m.result);
    else p.reject(new Error(m.error ?? `${this.name} could not read it`));
  }

  /** What the reader makes of a file of `kind`: its name, as given, and its text - or, of a kind that is bytes, its bytes in base64 and no text. */
  read(kind: string, name: string, held: string | Uint8Array, coming?: PicturesComing): Promise<ReaderOutput> {
    const ask = (what: { text: string } | { bytes: string }) => this.request({ op: "read", kind, name, ...(coming ? { takes: coming.takes } : {}), ...what }, `reading ${name}`, undefined, coming) as Promise<ReaderOutput>;
    return typeof held === "string" ? ask({ text: held }) : base64Of(held).then((bytes) => ask({ bytes }));
  }

  /**
   * What a promise the reader gave stands for, by its key: the file it read
   * sent again, and the grid Meno lays values about the molecule on, where
   * it has one to give (./grids `gridAbout`): a reader that works values out
   * works them out there.
   */
  ask(kind: string, key: string, name: string, text: string, grid?: GridPlace): Promise<unknown> {
    return this.request({ op: "ask", kind, key, name, text, ...(grid ? { grid } : {}) }, `working out ${key} of ${name}`);
  }

  /** Whether a file is of `kind`, by its name and its start: the reader's own answer, yes only where it says so. */
  async probe(kind: string, name: string, head: string | Uint8Array): Promise<boolean> {
    const start = typeof head === "string" ? { head } : { bytes: await base64Of(head) };
    const said = (await this.request({ op: "probe", kind, name, ...start }, `looking at ${name}`)) as { yes?: unknown } | null;
    return said?.yes === true;
  }

  /** A file of `kind`, as the plugin writes it: its text. */
  async write(kind: string, name: string, molecules: readonly WrittenMolecule[], options: OptionValues): Promise<string> {
    const made = (await this.request({ op: "write", kind, name, molecules, options }, `writing ${name}`)) as { text?: unknown } | null;
    if (typeof made?.text !== "string") throw new Error(`${this.name} wrote nothing for ${name}`);
    return made.text;
  }

  /**
   * What a plugin's jobs for a step are (docs/WORKFLOWS.md, *What changes in
   * the contract*): each one's input files, the program and arguments that
   * run it, the entries it is for, and the files it reads back once done.
   */
  prepare(step: string, entries: readonly unknown[], options: OptionValues, cores?: number, programs?: Readonly<Record<string, string>>): Promise<unknown> {
    // (where each program installed separately was found, by its name: what its jobs will run, the PATH they get begun with its folder)
    return this.request({ op: "prepare", step, entries, options, ...(cores ? { cores } : {}), ...(programs && Object.keys(programs).length ? { programs } : {}) }, `preparing ${step}`);
  }

  /** What a job for a step gave, read back by its plugin from the files asked for and its log - or why it did not, where it did not end done. */
  collect(step: string, entries: readonly unknown[], options: OptionValues, files: Record<string, string>, log: string, ended: string): Promise<unknown> {
    return this.request({ op: "collect", step, entries, options, files, log, ended }, `reading what ${step} gave`);
  }

  /**
   * A step a plugin does at once, on the entries that came in - a conformer set's (`holds`) or a compound set's:
   * what it did (docs/WORKFLOWS.md, `run`). `ms`, how long it may take, where a kind needs longer than a request
   * has - past it, the step fails whole.
   */
  run(step: string, entries: readonly unknown[], options: OptionValues, holds: string, ms?: number): Promise<unknown> {
    return this.request({ op: "run", step, entries, options, holds }, `doing ${step}`, ms);
  }

  /**
   * Asked of the worker: at once, or - through its queue - once the
   * questions before it are answered, its time `ms` running from when it is
   * handed over, not from its asking.
   */
  private request(question: Record<string, unknown> & { op: string }, what: string, ms = this.timeoutMs, coming?: PicturesComing): Promise<unknown> {
    // (its worker gone: asked of no one, so failing at once - not after its time, nor stopping the worker that runs now)
    if (this.closed !== null) return Promise.reject(new Error(this.closed));
    const id = this.ids();
    return new Promise((resolve, reject) => {
      const p: Pending = { resolve, reject, ...(coming ? { coming } : {}) };
      this.pending.set(id, p);
      const line = JSON.stringify({ id, ...question });
      const begun = () => {
        if (this.pending.get(id) !== p) return;
        clearTimeout(p.timer);
        p.timer = setTimeout(() => {
          if (this.pending.get(id) !== p) return;
          this.pending.delete(id);
          reject(new Error(`${this.name} did not finish ${what} in time`));
          this.watch?.overdue(id);
        }, ms);
      };
      const watch = this.watch;
      if (isQueue(watch)) {
        watch.ask({
          id,
          op: question.op,
          line,
          begun,
          paused: () => {
            clearTimeout(p.timer);
            p.timer = undefined;
            // (asked again from the start, of a worker started anew: so are the parts it sends)
            coming?.again();
          },
          fail: (why) => {
            if (this.pending.get(id) !== p) return;
            clearTimeout(p.timer);
            this.pending.delete(id);
            reject(new Error(why));
          },
        });
        return;
      }
      watch?.sent(id);
      this.transport.send(line);
      begun();
    });
  }

  /** Stops listening; whatever is still waiting fails, as does whatever it is asked from then on. */
  close(reason = `the ${this.name} reader stopped`): void {
    this.closed ??= reason;
    this.notReady(new Error(this.closed));
    this.stop();
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error(reason));
      this.watch?.settled(id);
    }
    this.pending.clear();
  }
}
