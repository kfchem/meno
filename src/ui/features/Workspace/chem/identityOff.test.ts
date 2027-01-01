import { afterEach, describe, expect, it, vi } from "vitest";
import { constitutionKey, identity, type IdentityInput } from "../../../../lib/chem/identity";
import { NO_ANSWER_CAME, NOT_YET } from "../../../../lib/table";
import { AGAIN_MS, jobsWaiting } from "../../../../lib/work/keptWorker";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Bond } from "../store/types";
import { drawnHash, placedRecord, recordNow } from "../workflow/entries";
import { whenDrawnKnown } from "../workflow/entriesMade";
import { identityInputOf, labelsDrawnOut } from "./identityOf";
import { ANSWER_MOST_MS, constitutionKnown, forgetIdentities, identitiesAsked, identityKnown, IN_PLACE_MOST, SHOWN_MS, useIdentitiesAnswered } from "./identityOff";

// Identities worked out off the drawing thread (./identityOff): a worker stood in for by one that answers later, on a timer, as a
// real one answers after the drawing thread has gone on - what the drawing thread does in the meantime is what is tested.

/** How many structures the stand-in worker has been asked for. */
let asked = 0;
class LaterWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(m: { id: number; input: Parameters<typeof identity>[0]; kind?: "constitution" }) {
    asked++;
    const found = m.kind === "constitution" ? { text: constitutionKey(m.input), complete: true } : identity(m.input);
    setTimeout(() => this.onmessage?.({ data: { id: m.id, ok: true, found } } as MessageEvent), 0);
  }
  terminate() {}
}
const withWorker = () => {
  (globalThis as { Worker?: unknown }).Worker = LaterWorker;
  asked = 0;
  forgetIdentities();
};
afterEach(() => {
  delete (globalThis as { Worker?: unknown }).Worker;
  forgetIdentities();
});
const answered = () => new Promise((done) => setTimeout(done, 5));

const PPH3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
// (another, for a test that leaves its drawing's key kept: workflow/entries keeps keys by drawing)
const TOLYL = "P(c1ccc(C)cc1)(c1ccc(C)cc1)c1ccc(C)cc1";
// (an enol's O-H and a C=O beside it, which a hydrogen bond drawn between them holds: large enough to be asked of the worker)
const ENOL = "OC(=CC(=O)c1ccccc1)c1ccccc1-c1ccccc1";

describe("a structure's identity, off the drawing thread", () => {
  it("is pending on the drawing thread where it is large and not yet answered, asked of the worker once, and known once answered", async () => {
    withWorker();
    const large = identityInputOf(drawnFromSmiles(PPH3)).input;
    expect(large.atoms.length).toBeGreaterThan(IN_PLACE_MOST);
    const before = useIdentitiesAnswered.getState().answered;
    expect(identityKnown(large)).toBeUndefined();
    expect(identityKnown(large)).toBeUndefined();
    await answered();
    expect(asked).toBe(1);
    expect(identityKnown(large)).toEqual(identity(large));
    expect(useIdentitiesAnswered.getState().answered).toBe(before + 1);
  });

  it("is worked out here where it is small, the worker not asked", () => {
    withWorker();
    const small = identityInputOf(drawnFromSmiles("CC(O)C")).input;
    expect(identityKnown(small)).toEqual(identity(small));
    expect(asked).toBe(0);
  });

  it("is known by what it is, not where it lies: the same structure moved is answered at once", async () => {
    withWorker();
    const m = drawnFromSmiles(PPH3);
    await identitiesAsked([identityInputOf(m).input]);
    const moved = { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + 3, y: a.y - 2 })) };
    expect(identityKnown(identityInputOf(moved).input)).toBeDefined();
    expect(asked).toBe(1);
  });
  it("is asked as it is read: a structure with its own hydrogen bond drawn (an enol's) known once a step has waited on it", async () => {
    withWorker();
    const plain = drawnFromSmiles(ENOL);
    expect(plain.atoms.length).toBeGreaterThan(IN_PLACE_MOST);
    const [oh, co] = plain.atoms.filter((a) => a.el === "O").map((a) => a.id);
    const own = { id: Math.max(...plain.bonds.map((b) => b.id)) + 1, a: oh, b: co, order: 1, hydrogen: true } as Bond;
    const m = { ...plain, bonds: [...plain.bonds, own] };
    await new Promise<void>((go) => whenDrawnKnown([m], go));
    expect(drawnHash(m, m.atoms.map((a) => a.id))).toBeDefined();
    expect(asked).toBe(1);
  });
});

/** Stand-in workers that answer only when the test says, each saying what it was asked and whether it was let go. */
type StandIn = { posted: { id: number; input: IdentityInput }[]; ended: boolean; answer: (k: number, ok?: boolean) => void; onerror: ((e: ErrorEvent) => void) | null };
function standIns(): StandIn[] {
  const made: StandIn[] = [];
  (globalThis as { Worker?: unknown }).Worker = class {
    onmessage: ((e: MessageEvent) => void) | null = null;
    onerror: ((e: ErrorEvent) => void) | null = null;
    posted: { id: number; input: IdentityInput }[] = [];
    ended = false;
    constructor() {
      made.push(this);
    }
    postMessage(m: { id: number; input: IdentityInput }) {
      this.posted.push(m);
    }
    answer(k: number, ok = true) {
      const { id } = this.posted[k];
      this.onmessage?.({ data: ok ? { id, ok, found: { text: `from the worker ${id}`, complete: true } } : { id, ok, error: "it could not" } } as MessageEvent);
    }
    terminate() {
      this.ended = true;
    }
  };
  forgetIdentities();
  return made;
}
const inputOf = (smiles: string) => identityInputOf(drawnFromSmiles(smiles)).input;
const FLUORO = "P(c1ccc(F)cc1)(c1ccc(F)cc1)c1ccc(F)cc1";
const timed = (body: () => Promise<void>) => async () => {
  vi.useFakeTimers();
  try {
    await body();
  } finally {
    vi.useRealTimers();
  }
};

describe("an identity that does not come", () => {
  it("is asked again where it is read once a minute has gone by, and then is what it is", timed(async () => {
    const made = standIns();
    const input = inputOf(TOLYL);
    expect(identityKnown(input)).toBeUndefined();
    made[0].answer(0, false);
    await vi.advanceTimersByTimeAsync(AGAIN_MS - 1000);
    expect(identityKnown(input)?.late).toBe(true);
    expect(made[0].posted).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(identityKnown(input)).toBeUndefined();
    const last = made[made.length - 1];
    last.answer(last.posted.length - 1);
    await vi.advanceTimersByTimeAsync(1);
    expect(identityKnown(input)).toEqual({ text: expect.stringMatching(/^from the worker/), complete: true });
  }));

  it("is said so, and never worked out on the drawing thread: the same as no other's, and not asked again at once", async () => {
    const made = standIns();
    const input = inputOf(TOLYL);
    const asked = Promise.all([identitiesAsked([input]), identitiesAsked([inputOf(FLUORO)])]);
    made[0].answer(0, false);
    made[0].answer(1, false);
    const [[a], [b]] = await asked;
    expect([a.late, a.complete, b.late]).toEqual([true, false, true]);
    expect(a.text).not.toBe(b.text);
    expect(a.text).not.toBe(identity(input).text);
    expect(await identitiesAsked([input])).toEqual([a]);
    expect(identityKnown(input)).toEqual(a);
    expect(constitutionKnown(input)).toBe(NOT_YET);
    expect(made[0].posted).toHaveLength(3);
    made[0].answer(2, false);
    await vi.waitFor(() => expect(constitutionKnown(input)).toBe(NO_ANSWER_CAME));
    expect(made[0].posted).toHaveLength(3);
  });

  it("is worked out here where it is small enough to be", async () => {
    const made = standIns();
    const small = inputOf("CC(O)C");
    const asked = identitiesAsked([small]);
    made[0].answer(0, false);
    expect(await asked).toEqual([identity(small)]);
  });

  it("does not come where the worker is silent past the longest one may take, counted from its own turn; the rest go on", timed(async () => {
    const made = standIns();
    const [first, second] = [identitiesAsked([inputOf(TOLYL)]), identitiesAsked([inputOf(PPH3)])];
    await vi.advanceTimersByTimeAsync(ANSWER_MOST_MS + 1000);
    expect((await first)[0].late).toBe(true);
    expect(made.map((w) => w.ended)).toEqual([true, false]);
    expect(made[1].posted.map((m) => m.input)).toEqual([inputOf(PPH3)]);
    await vi.advanceTimersByTimeAsync(ANSWER_MOST_MS * 0.9);
    made[1].answer(0);
    expect((await second)[0].text).toMatch(/^from the worker/);
  }));

  it("is not one the worker is only slow to come to: each answered most of its time after the one before", timed(async () => {
    const made = standIns();
    const all = identitiesAsked([PPH3, TOLYL, FLUORO].map(inputOf));
    for (const k of [0, 1, 2]) {
      await vi.advanceTimersByTimeAsync(ANSWER_MOST_MS * 0.7);
      made[0].answer(k);
    }
    expect((await all).map((f) => f.late)).toEqual([undefined, undefined, undefined]);
    expect(made).toHaveLength(1);
  }));

  it("takes no other with it where the worker stops: the next is asked of a new one", async () => {
    const made = standIns();
    const [first, second] = [identitiesAsked([inputOf(TOLYL)]), identitiesAsked([inputOf(PPH3)])];
    made[0].onerror?.({ message: "stopped" } as ErrorEvent);
    expect((await first)[0].late).toBe(true);
    made[1].answer(0);
    expect((await second)[0].late).toBeUndefined();
  });

  it("is said where no worker can be made at all", async () => {
    (globalThis as { Worker?: unknown }).Worker = class {
      constructor() {
        throw new Error("no workers here");
      }
    };
    forgetIdentities();
    expect((await identitiesAsked([inputOf(TOLYL)]))[0].late).toBe(true);
  });

  it("holds up no step that waits on it, and is no reason to take a record from its structure", async () => {
    const made = standIns();
    const m = drawnFromSmiles(TOLYL);
    const ids = m.atoms.map((a) => a.id);
    const down = new Promise<void>((go) => whenDrawnKnown([m], go));
    made[0].answer(0, false);
    await down;
    expect(drawnHash(m, ids)).toBeUndefined();
    const properties = { x: { value: 1, unit: "none" as const, status: "computed" as const } };
    // (a record of a file opened: whether it is this structure's is not known)
    const record = { of: "kept with the file", properties };
    expect(recordNow(record, m, ids)).toBe(record);
    // (one given as the drawing is, its identity not come: of that drawing, and of no other)
    const placed = placedRecord({ properties }, m, ids, () => "an id");
    expect(recordNow(placed, m, ids)).toBe(placed);
    const edited = { ...m, atoms: m.atoms.map((a) => (a.el === "P" ? { ...a, el: "N" } : a)) };
    expect(recordNow(placed, edited, ids)?.properties).toBeUndefined();
  });
});

describe("an identity nobody shows any more", () => {
  it("is dropped: those that show one are told to read it again, and what none reads is let go of with its worker", timed(async () => {
    const made = standIns();
    const [read, unread] = [inputOf(PPH3), inputOf(TOLYL)];
    expect([identityKnown(unread), identityKnown(read)]).toEqual([undefined, undefined]);
    // (what shows the one reads it again at each telling; what showed the other is gone)
    const off = useIdentitiesAnswered.subscribe(() => void identityKnown(read));
    await vi.advanceTimersByTimeAsync(SHOWN_MS * 3);
    expect(jobsWaiting()).toBe(1);
    expect(made.map((w) => w.ended)).toEqual([true, false]);
    made[1].answer(0);
    off();
    await vi.advanceTimersByTimeAsync(1);
    expect(identityKnown(read)?.text).toMatch(/^from the worker/);
    expect(jobsWaiting()).toBe(0);
  }));

  it("is worked out to its end where a caller waits for it as well", timed(async () => {
    const made = standIns();
    const input = inputOf(TOLYL);
    expect(identityKnown(input)).toBeUndefined();
    const asked = identitiesAsked([input]);
    await vi.advanceTimersByTimeAsync(SHOWN_MS * 3);
    made[0].answer(0);
    expect((await asked)[0].text).toMatch(/^from the worker/);
    expect(made).toHaveLength(1);
  }));

  it("is dropped where who asked leaves", timed(async () => {
    const made = standIns();
    const leave = new AbortController();
    const asked = identitiesAsked([inputOf(TOLYL), inputOf(PPH3)], leave.signal);
    leave.abort();
    await expect(asked).rejects.toThrow("let go of");
    await vi.advanceTimersByTimeAsync(1000);
    expect(jobsWaiting()).toBe(0);
    expect(made.map((w) => w.ended)).toEqual([true]);
  }));
});

describe("what waits on an identity", () => {
  it("keeps a record as it stands while its structure's identity is pending - never taken for another - and judges it once known", async () => {
    withWorker();
    const m = drawnFromSmiles(PPH3);
    const ids = m.atoms.map((a) => a.id);
    const record = { of: "not this structure", properties: { x: { value: 1, unit: "none" as const, status: "computed" as const } } };
    expect(drawnHash(m, ids)).toBeUndefined();
    expect(recordNow(record, m, ids)).toBe(record);
    await answered();
    expect(recordNow(record, m, ids)?.properties).toBeUndefined();
  });

  it("puts a step's structures down once their identities are known: at once where they are, after the answer where not", async () => {
    withWorker();
    let ran = 0;
    whenDrawnKnown([drawnFromSmiles("CC(O)C")], () => ran++);
    expect(ran).toBe(1);
    whenDrawnKnown([drawnFromSmiles(PPH3)], () => ran++);
    expect(ran).toBe(1);
    await answered();
    expect(ran).toBe(2);
  });

  it("writes a table's constitution cell as still being worked out while pending, and its key once answered", async () => {
    withWorker();
    const input = identityInputOf(labelsDrawnOut(drawnFromSmiles(PPH3))).input;
    expect(constitutionKnown(input)).toBe(NOT_YET);
    await answered();
    expect(constitutionKnown(input)).toBe(constitutionKey(input));
  });
});

describe("what an identity costs, to work it out here or ask the worker", () => {
  it("weighs a structure by its atoms, and one with AND or OR groups by its writings as well (found in review)", async () => {
    const { inPlaceWeight, IN_PLACE_MOST } = await import("./identityOff");
    const atoms = Array.from({ length: 4 }, () => ({ el: "C" }));
    expect(inPlaceWeight({ atoms, bonds: [] })).toBe(4);
    expect(inPlaceWeight({ atoms, bonds: [], groups: [{ kind: "and", atoms: [0] }, { kind: "or", atoms: [1] }] })).toBe(16);
    // (eight groups on sixteen atoms: never worked out here)
    const big = Array.from({ length: 16 }, () => ({ el: "C" }));
    expect(inPlaceWeight({ atoms: big, bonds: [], groups: Array.from({ length: 8 }, (_, k) => ({ kind: "and" as const, atoms: [k] })) })).toBeGreaterThan(IN_PLACE_MOST);
  });
});
