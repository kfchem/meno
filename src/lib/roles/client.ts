/**
 * Asking the worker of a plugin that fills the chemistry roles (lib/plugins/
 * roles): one JSON
 * object a line each way, answers matched to questions by id. The worker
 * answers a fixed set of requests - these, the roles' contract - and runs
 * nothing else. Molecules go to it, and come back, as MOL blocks.
 *
 * The transport is handed in, so that the client knows nothing of how the
 * worker runs (a sidecar, here; anything that carries lines, in tests).
 */
import type { OptionValues } from "../options";
import type { SmilesRead } from "../chem/smilesWhy";
import type { IsomerConfiguration, IsomersMade, StereoElement } from "../chem/stereoOpen";
import type { ConfiguredAxis } from "../chem/perception/stereo/configuration";
import type { MetalHolds } from "../chem/metalHolds";
import { counter, isQueue, type Queue, type Watch } from "../calc/client";

/** The requests the worker answers, and what each answers with. */
export type ChemRequests = {
  /**
   * The language-model role's (docs/CONVERSATIONS.md, *Connections*): what
   * Meno tells the model, what has been said, the tools it may call and the
   * plugin's options - the person's key added on the way, by the backend
   * alone (src-tauri/src/model.rs). Its answer is read by the caller, as
   * whatever the plugin gave (conversation/modelConnection `replyOf`).
   */
  converse: { args: { told: string; said: readonly unknown[]; tools: readonly { name: string; does: string }[]; options: OptionValues; stream?: boolean }; result: unknown };
  /**
   * The names role's (docs/PLUGINS.md, *Roles*): the compounds a database
   * outside Meno holds under exactly this name, the first `most` in its own
   * order. Its answer is read by the caller, strictly, as whatever the plugin
   * gave (Workspace/chem/nameLookup `foundOf`).
   */
  find_name: { args: { name: string; most: number }; result: unknown };
  /**
   * The outside entrance's (docs/PLUGINS.md, *The contract*; docs/CONVERSATIONS.md, *Connections*): listen for one conversation -
   * `key`, a whole number core makes for this listening; `at`, the local socket's path (the named pipe's name, on Windows) the
   * backend made; `tools`, exactly what `converse` is sent; `about`, one line saying what the conversation's frame is. Answered at
   * once, listening, so that nothing waits behind it in the worker's queue: what the program then asks comes as events
   * (`EntranceEvent`), each answered by a short request of its own.
   */
  listen: { args: { key: number; at: string; tools: readonly OfferedTool[]; about: string }; result: unknown };
  /** The tools of a listening changed - a right switched: the worker tells the program its list changed. */
  tools: { args: { key: number; tools: readonly OfferedTool[] }; result: unknown };
  /** Meno's verdict on a program's connection (`open`): whether it is taken; not ok, the worker closes that connection. */
  opened: { args: { key: number; conn: number; ok: boolean }; result: unknown };
  /**
   * One call's answer (`call`), as a model's call is answered: `ok` false, a refusal in Meno's words, which the worker gives the
   * program as a tool's result marked an error - never as a failure of the protocol. `picture`, as `look`'s is given a model.
   */
  answered: { args: { key: number; conn: number; n: number; ok: boolean; answer: unknown; picture?: { type: "image/png"; data: string; width: number; height: number } }; result: unknown };
  /** Stop listening: the worker closes the socket and its connection. */
  unlisten: { args: { key: number }; result: unknown };
  to_smiles: { args: { molblock: string }; result: { smiles: string } };
  /** A reaction, as an RXN file holds it, as a reaction SMILES: "reactants>agents>products". */
  rxn_to_smiles: { args: { rxnblock: string }; result: { smiles: string } };
  /** A SMILES read: its drawing, and - from a plugin that sends it - the configuration it read, by the block's own atom and bond numbers (Meno lays its drawing out from that, not from the block's wedges). */
  from_smiles: { args: { smiles: string }; result: { molblock: string; configuration?: IsomerConfiguration } };
  /** What the toolkit makes of a SMILES, as facts - whether it reads, whether it parses at all, the problems its own check finds (lib/chem/smilesWhy): Meno says why in words. */
  smiles_read: { args: { smiles: string }; result: SmilesRead };
  /** Hydrogens, valence, aromaticity and stereo labels, per atom and bond. */
  analyse: { args: { molblock: string }; result: Analysis };
  /** What the toolkit makes of each structure drawn, its parts as MOL blocks, as facts (`StructureFacts`) for Meno's *Check structures* to decide on. */
  structure_facts: { args: { structures: { molblocks: string[] }[] }; result: { structures: StructureFacts[] } };
  /**
   * Every element of a structure that could be stereogenic, as the toolkit
   * perceives it - its parts' atoms and bonds in their order, one after
   * another - and how each is drawn (lib/chem/stereoOpen `StereoElement`):
   * what is left open is Meno's to say. One it cannot read: `read` false;
   * one it cannot make sense of: its `problem`, in its words.
   */
  stereo_elements: { args: { molblocks: string[] }; result: { read: boolean; problem?: string; elements?: StereoElement[] } };
  /**
   * A structure's stereoisomers as Meno asks for them (Workspace/chem/
   * openStereo `stereoisomersOf`): `configured` made first, the rest of what
   * is unassigned given each configuration - tried in 3D where `inThreeD` -
   * the C=N bonds `notEnumerated` passed by; at most `most`, refused whole
   * past it where `whole`; within `withinMs`. Each made: its configuration of
   * the `open` elements, its SMILES, and with `drawings` a drawing of it.
   * `axes`: those the drawing states, as `conformers` takes them.
   */
  stereoisomers: {
    args: {
      molblocks: string[];
      open: { atoms: number[]; bonds: number[] };
      configured?: IsomerConfiguration;
      axes?: ConfiguredAxis[];
      notEnumerated: number[];
      most: number;
      whole?: boolean;
      withinMs?: number;
      inThreeD: boolean;
      drawings?: boolean;
    };
    result: IsomersMade;
  };
  /**
   * Which stereoisomer each molecule in 3D is, read from its own geometry:
   * its elements that could be stereogenic and a key that two molecules
   * share exactly when they are one stereoisomer - or, for one it could not
   * read, why (lib/entry `EntryStereo`).
   */
  configurations: { args: { molblocks: string[] }; result: { molecules: Configured[] } };
  /**
   * Conformers of a structure, made in 3D (ETKDG, then MMFF94): of each
   * stereoisomer `isomers` names - its configuration of what the drawing
   * leaves open, which Meno chose (Workspace/chem/openStereo) - or, none
   * named, of the structure as drawn; a molecule with metals held as `holds`
   * says (lib/chem/metalHolds). Of two enantiomers, which one the page asks
   * for and gives the other as its mirror image is Meno's
   * (Workspace/chem/pageMirror): the plugin makes each as it is asked.
   */
  conformers: {
    /**
     * `options`: those the plugin declares for the role (its manifest's
     * roleOptions), as chosen in Settings. `draw`: which set of `count`
     * tries, where the search is asked in rounds (chem/conformerRounds) -
     * each draw another set, the same draw and options the same set; sent
     * only to a plugin whose role says it takes draws (lib/plugins/manifest
     * `draws`). `axes`: the axes the drawing states, as Meno reads them
     * from its wedges (chem/menoIsomers `axesSent`: a biaryl's, an
     * allene's), each stereoisomer's alike - the only ones the plugin
     * holds, none of its toolkit's own reading of a wedge; none sent where
     * it states none.
     */
    args: { molblock: string; isomers?: IsomerConfiguration[]; axes?: ConfiguredAxis[]; count?: number; draw?: number; holds?: MetalHolds; options?: OptionValues };
    result: { isomers: Omit<Conformers, "chosen">[] };
  };
  /**
   * A molecule in 3D as a formula to draw: its heavy atoms in their order,
   * laid out in 2D and wedged as it is in 3D; its bonds' orders found where
   * they are not known (`perceive`) - and whether they were (`perceived`):
   * never without hydrogens, which they are found by.
   */
  drawing_of: { args: { molblock: string; perceive?: boolean }; result: { molblock: string; configuration?: IsomerConfiguration; perceived?: boolean } };
  /**
   * A molecule in 3D whose file gives no bond orders given them from a
   * SMILES of the same molecule: its
   * atoms in their order, its bonds' orders and charges the SMILES's.
   */
  orders_from_smiles: { args: { molblock: string; smiles: string }; result: { molblock: string } };
  /**
   * A picture - a PNG or a JPEG, in base64 - read as the structure drawn in
   * it (docs/PDF.md, *Stage 5*): see `PictureRead`.
   */
  read_picture: { args: { picture: string }; result: PictureRead };
  /** A molecule in 3D, its bond orders known, given the hydrogens its file leaves out (placed by geometry): its atoms in their order, the hydrogens after. */
  add_hydrogens: { args: { molblock: string; hydrogens?: number[] }; result: { molblock: string } };
};

/** A tool as a conversation is offered it - its name, what it does, the form of its arguments - and as `listen` passes it on. */
export type OfferedTool = { name: string; does: string; takes: unknown };

/**
 * What the worker of a plugin filling the outside entrance says unasked, besides that it is ready - each for one listening, by its
 * `key`, and one program's connection to it, `conn` (lib/plugins/process `onEntranceEvent`):
 * - `open`: a program connected, answered by Meno's verdict on it (`opened`);
 * - `call`: one tool call, the `n`th of that connection - the next only once this one is `answered`;
 * - `closed`: the program went away.
 */
export type EntranceEvent =
  | { event: "open"; key: number; conn: number }
  | { event: "call"; key: number; conn: number; n: number; tool: string; args?: Record<string, unknown> }
  | { event: "closed"; key: number; conn: number };

/**
 * The structure drawn in a picture, as the plugin that reads pictures reads
 * it - its model's reading, as the model gives it: its atoms' places, as
 * the model gives them, across the picture as it cropped it - `pad`, the
 * white it keeps round what is drawn, in pixels - or across the structure
 * itself; each atom an element, with its charge and, where the model gives
 * one, its isotope's mass number, or a label as it is drawn (a group's:
 * OTBS) - neither, where the model gives no symbol; its bonds, by index -
 * a wedge or a hash saying which end lies nearer (`up`, `b` nearer than
 * `a`; `down`, farther), which is all a model tells; and the model's
 * confidence in each, from 0 to 1, where it gives one. No structure found:
 * no atoms. Meno lays it on the picture (lib/figure/inkFit).
 */
export type PictureRead = {
  atoms: { x: number; y: number; el?: string; charge?: number; isotope?: number; label?: string; confidence?: number }[];
  bonds: { a: number; b: number; order: 1 | 2 | 3; aromatic?: true; stereo?: "up" | "down"; confidence?: number }[];
  pad?: number;
};

/**
 * What a structure leaves open: its stereocentres and double bonds by
 * index; how many stereoisomers they make that can be made in 3D (a
 * bridgehead left open gives only the one its rings allow); of the double
 * bonds, those that are cumulated (an allene's axis, whose stereoisomers are
 * not counted); and whether none of its stereoisomers embeds with its
 * stereo held - made then as the embedding places it.
 */

/** One molecule's configuration, as the plugin answers it: its elements and key, or why it has none. */
export type Configured = { elements: { kind: "centre" | "double" | "axis" | "cumulene" | "other"; atoms: number[]; specified: boolean }[]; key: string } | { error: string };

/**
 * Some of a block's atoms, by index, where a molecule in 3D made from it
 * before has them: a stereocentre or double bond the block leaves open is
 * made as it is there, where it and the atoms bonded to it all have a place.
 */
export type Like = Record<number, [number, number, number]>;

/**
 * One stereoisomer's conformers: its atoms - those of the block in their
 * order, then the hydrogens made for them - its bonds by index, and every
 * conformer the search made, in the order it made them: its coordinates in
 * angstroms and its energy in hartrees - none where no force field had
 * parameters for a metal in it, and then those of the model it was optimised
 * in, where it gives them (`modelEnergies`); the force field's name ("none"
 * where none was used); and the CIP label of every stereocentre and double
 * bond, and of those that were left open and chosen, by the block's atom and
 * bond index. The page keeps each conformer once and lays them over each
 * other (Workspace/chem/pageConformers).
 */
export type Conformers = {
  atoms: { el: string; charge: number }[];
  bonds: { a1: number; a2: number; order: 1 | 2 | 3 }[];
  frames: number[][];
  energies?: number[];
  /**
   * The energies of the model the conformers were optimised in, in hartrees,
   * where that is not the molecule - a lighter metal of its group standing
   * in, eta rings held - and `energies` are not given: for their order alone.
   */
  modelEnergies?: number[];
  /** The stars at the centres of the rings or chains bound to a metal through all their atoms (V3000 ENDPTS), by atom: placed at each one's centre, and no atoms of the molecule. */
  stars?: number[];
  field: string;
  /** How they were made, as rows to show - what made them, the method, the force field - in the plugin's words. */
  how?: { label: string; text: string }[];
  /** How they were made, in one line - embedding, force field, and what was held that is no term of it: shown with them, kept with them. */
  method?: string;
  /** The CIP labels, by atom and bond index: Meno's own, read from the places (Workspace/chem/openStereo `withOwnCip`) - what the plugin sends here is never read. */
  cip: { atoms: Record<string, string>; bonds: Record<string, string>; said?: { atoms: Record<string, string>; bonds: Record<string, string> } };
  chosen: { atoms: Record<string, string>; bonds: Record<string, string> };
  smiles: string;
};

/**
 * One atom of a structure drawn as the toolkit makes it: its element, atomic
 * number and charge; the valence it gives it, and the most it could be where
 * the toolkit knows (`most`: by the element's valences, or a charged atom's
 * by those of the element it then has the electrons of); its unpaired
 * electrons; and which part of the structure it is in, by number.
 */
export type FactAtom = { el: string; z: number; charge: number; valence: number; most?: number; radicals: number; part: number };
/** A structure drawn as the toolkit makes it: each atom (`FactAtom`), and what it could not make sense of, in its words (`problem`) - or not read at all. */
export type StructureFacts = { read: false } | { read: true; atoms: FactAtom[]; problem?: string };

export type ChemOp = keyof ChemRequests;

export type Analysis = {
  atoms: {
    index: number;
    hydrogens: number;
    /**
     * More bonds than the atom can have: its valence, and the most it can
     * be, when that is known.
     */
    valenceError?: { valence: number; most?: number };
    /** Its R or S as the plugin says - never read: Meno's own are (Workspace/chem/cipMarks). */
    cip?: "R" | "S" | "r" | "s";
    aromatic?: boolean;
  }[];
  /**
   * Its bonds, and a descriptor on each as the plugin says (E or Z, an
   * axis's M or P) - never read, Meno's own being the page's (docs/CIP.md);
   * a plugin may send them or not, and any it sends are passed over.
   */
  bonds?: { index: number; aromatic?: boolean; cip?: string }[];
};

/** What carries lines to the worker and back. */
export type ChemTransport = {
  /** Sends a line; where the sending can fail in words (a converse request: no key kept), the promise of it. */
  send(line: string): unknown;
  /** Calls `onLine` for every line the worker writes; returns the unsubscribe. */
  listen(onLine: (line: string) => void): () => void;
};

/** An answer that is an error: the plugin could not do what was asked. */
export class ChemError extends Error {}

/** No answer in the time a request was given from its hand-over: the worker held on it is started afresh (lib/plugins/queue). */
export class ChemTimeout extends ChemError {}

/** A request let go of by whoever asked it (`Ask.signal`): Stop on a 3D structure being made, say. */
export class ChemStopped extends ChemError {}

/** A worker's answer that it could not do what it was asked (`{ok: false, error}`): its words, not written for the screen (lib/plugins/failureSaid). */
export class ChemRefusal extends ChemError {}

type Pending = {
  resolve: (value: unknown) => void;
  reject: (e: Error) => void;
  /** Its wait for the answer: from its hand-over to the worker - none while it waits its turn. */
  timer?: ReturnType<typeof setTimeout>;
  /** What is heard of its answer as it comes, where it was asked for so (`request`'s `heard`); and its wait, begun again at each. */
  heard?: (text: string) => void;
  again?: () => ReturnType<typeof setTimeout>;
  /** Stops hearing its signal, once it is answered or let go of. */
  unhook?: () => void;
};

/**
 * How a request is asked, besides what it asks: how long its answer may
 * take from its hand-over to the worker (`ms`); the signal that lets go of
 * it (`signal`: waiting, it is taken out of the queue; handed over, the
 * worker on it is stopped and started afresh for what waits); and whether
 * it gives way to a request that does not (`yields`: a later round of a
 * search, asked again after - lib/plugins/queue).
 */
export type Ask = { ms?: number; signal?: AbortSignal; yields?: boolean };

/** How long an answer may take before it is given up on. */
const TIMEOUT_MS = 30_000;

export class ChemClient {
  private pending = new Map<number, Pending>();
  private stop: () => void;
  /** Why it was closed, once it is: what it is asked from then on fails at once, saying so. */
  private closed: string | null = null;
  private notReady: (e: Error) => void = () => {};
  /** How each request is asked where it does not say (`asking`). */
  private more: Ask = {};
  /** The plugin's version, once the worker has said it is ready. */
  version: string | null = null;
  /** Its version, once its worker says it is ready - or why it never will, closed first. */
  readonly ready: Promise<string>;

  constructor(
    private transport: ChemTransport,
    private timeoutMs = TIMEOUT_MS,
    /** What the plugin is called, in what is said of it. */
    private name = "The plugin",
    /** Where its questions' ids come from: shared with the other clients of the same worker (lib/calc/client `counter`). */
    private ids: () => number = counter(),
    /** What hears each question asked, answered and given up on - or the worker's queue, which hands each over in turn (lib/calc/client `Queue`). */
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
    let m: {
      id?: number;
      ok?: boolean;
      result?: unknown;
      error?: string;
      event?: string;
      version?: string;
      partial?: unknown;
    };
    try {
      m = JSON.parse(line);
    } catch {
      return; // not an answer: what the plugin's library printed, say
    }
    if (m.event === "ready") {
      this.version = m.version ?? "";
      markReady(this.version);
      return;
    }
    // (a line no request of this client's waits for: dropped - an event of the outside entrance's is heard where the worker's lines
    //  are read, by what listens under its key alone: lib/plugins/process `onEntranceEvent`)
    const p = typeof m.id === "number" ? this.pending.get(m.id) : undefined;
    if (!p) return;
    // (a part of its answer as it comes - its words so far, said on: heard, and the answer waited for again from now; one not
    //  asked for so is no answer, and ends nothing)
    if ("partial" in m && !("ok" in m)) {
      if (typeof m.partial !== "string" || !p.heard || !p.again) return;
      clearTimeout(p.timer);
      p.timer = p.again();
      // (what hears it may fail: the request is not hurt, and the lines after it are still read)
      try {
        p.heard(m.partial);
      } catch {
        /* nothing to do: the answer still comes */
      }
      return;
    }
    this.drop(m.id!, p);
    this.watch?.settled(m.id!);
    if (m.ok) p.resolve(m.result);
    else p.reject(new ChemRefusal(m.error ?? `${this.name} could not answer`));
  }

  /**
   * Asks the worker; the answer, or an error saying why there is none -
   * after `ms` from its hand-over to the worker (a number alone is `ms`),
   * if given, for what takes long; or let go of by `signal`. With `heard`,
   * each part of the answer the worker sends as it comes (`{id, partial}`,
   * its words so far said on) is given to it, and the answer is waited for
   * `ms` again from each.
   */
  request<Op extends ChemOp>(op: Op, args: ChemRequests[Op]["args"], ask: number | Ask = {}, heard?: (text: string) => void): Promise<ChemRequests[Op]["result"]> {
    const o: Ask = { ...this.more, ...(typeof ask === "number" ? { ms: ask } : ask) };
    const ms = o.ms ?? this.timeoutMs;
    // (its worker gone: asked of no one, so failing at once - not after its time, nor stopping the worker that runs now)
    if (this.closed !== null) return Promise.reject(new ChemError(this.closed));
    if (o.signal?.aborted) return Promise.reject(new ChemStopped(`${this.name} was asked to stop ${op}`));
    const id = this.ids();
    return new Promise((resolve, reject) => {
      const wait = () =>
        setTimeout(() => {
          if (this.pending.get(id) !== p) return;
          this.drop(id, p);
          reject(new ChemTimeout(`${this.name} did not answer ${op} in time`));
          this.watch?.overdue(id);
        }, ms);
      const p: Pending = { resolve: resolve as (v: unknown) => void, reject, ...(heard ? { heard, again: wait } : {}) };
      this.pending.set(id, p);
      const watch = this.watch;
      const line = JSON.stringify({ id, op, ...args });
      // (handed over: its time runs from now - and a sending refused, a converse with no key kept, fails it at once, in the backend's words)
      const begun = (sent: unknown) => {
        if (this.pending.get(id) !== p) return;
        clearTimeout(p.timer);
        p.timer = wait();
        if (sent instanceof Promise)
          sent.catch((e: unknown) => {
            if (this.pending.get(id) !== p) return;
            this.drop(id, p);
            this.watch?.settled(id);
            reject(new ChemError(e instanceof Error ? e.message : String(e)));
          });
      };
      const signal = o.signal;
      if (signal) {
        const stop = () => {
          if (this.pending.get(id) !== p) return;
          this.drop(id, p);
          reject(new ChemStopped(`${this.name} was asked to stop ${op}`));
          if (isQueue(watch)) watch.cancel(id);
          else watch?.settled(id);
        };
        signal.addEventListener("abort", stop, { once: true });
        p.unhook = () => signal.removeEventListener("abort", stop);
      }
      if (isQueue(watch)) {
        watch.ask({
          id,
          op,
          line,
          ...(o.yields ? { yields: true } : {}),
          begun,
          paused: () => {
            clearTimeout(p.timer);
            p.timer = undefined;
          },
          fail: (why) => {
            if (this.pending.get(id) !== p) return;
            this.drop(id, p);
            reject(new ChemError(why));
          },
        });
        return;
      }
      watch?.sent(id);
      begun(this.transport.send(line));
    });
  }

  /**
   * This client, each request asked of it as `more` says where the request
   * does not say otherwise: the requests of one 3D structure's making, all
   * let go of by its Stop (`signal`), say. It shares everything else - its
   * worker, its questions, its closing - with this one.
   */
  asking(more: Ask): ChemClient {
    const scoped = Object.create(this) as ChemClient;
    scoped.more = { ...this.more, ...more };
    return scoped;
  }

  /** A request's wait ended - answered, failed or let go of: no longer waited for, nor its signal heard. */
  private drop(id: number, p: Pending): void {
    clearTimeout(p.timer);
    p.unhook?.();
    this.pending.delete(id);
  }

  /** Stops listening; whatever is still waiting fails, as does whatever it is asked from then on. */
  close(reason = "the chemistry worker stopped"): void {
    this.closed ??= reason;
    this.notReady(new ChemError(this.closed));
    this.stop();
    for (const [id, p] of this.pending) {
      this.drop(id, p);
      p.reject(new ChemError(reason));
      this.watch?.settled(id);
    }
  }
}
