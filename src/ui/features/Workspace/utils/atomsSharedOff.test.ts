import { afterEach, describe, expect, it, vi } from "vitest";
import { CORE_MOST_ATOMS } from "../../../../lib/layout/morph";
import type { Model } from "../store/types";
import { atomsShared, sharedAsked, type SharedAsked } from "./atomsShared";
import { sharedOff } from "./atomsSharedOff";

/** A worker played here: what it was given - answering when told to. */
const made: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  terminate() {}
  posted: (SharedAsked & { id: number })[] = [];
  constructor(public url: URL) {
    made.push(this);
  }
  postMessage(message: SharedAsked & { id: number }) {
    this.posted.push(structuredClone(message));
  }
  answer(of: number[] | null) {
    this.onmessage?.({ data: { id: this.posted[this.posted.length - 1].id, ok: true, of } } as MessageEvent);
  }
}

/** A chain of `n` carbons, an O on its every fifth, ended by `end`, lying along x, or, `up`, along y. */
function chain(n: number, end: string, up = false): Model {
  const m: Model = { atoms: [], bonds: [] };
  const add = (el: string, x: number, y: number, to?: number) => {
    const id = m.atoms.length + 1;
    m.atoms.push({ id, el, ...(up ? { x: -y, y: x } : { x, y }), r: 0.3 });
    if (to) m.bonds.push({ id: 5000 + id, a: to, b: id, order: 1 });
    return id;
  };
  let last: number | undefined;
  for (let k = 0; k < n; k++) {
    last = add("C", k * 0.87, k % 2 ? 0.5 : 0, last);
    if (k % 5 === 2) add("O", k * 0.87, k % 2 ? 1.5 : -1, last);
  }
  add(end, n * 0.87, n % 2 ? 0.5 : 0, last);
  return m;
}

describe("the atoms two structures share, worked out off the drawing's thread", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes to a worker as plain data, once for the same two however often it is asked, and keeps its answer", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const two = () => sharedAsked(chain(3, "N"), chain(3, "F"), new Map([[1, 1]]));
    const [one, again] = [sharedOff(two()), sharedOff(two())];
    expect(made).toHaveLength(1);
    expect(made[0].url.pathname).toMatch(/atomsSharedWorker\.ts$/);
    expect(made[0].posted).toHaveLength(1);
    expect(made[0].posted[0].said).toEqual([0, -1, -1, -1, -1]);
    made[0].answer([0, 1, 2, 3, -1]);
    expect(await Promise.all([one, again])).toEqual(Array(2).fill([0, 1, 2, 3, -1]));
    expect(await sharedOff(two())).toEqual([0, 1, 2, 3, -1]);
    expect(made[0].posted).toHaveLength(1);
  });

  it("finds what two of more atoms than are matched on the page's thread share, turned by a right angle", async () => {
    const [a, b] = [chain(130, "N"), chain(130, "F", true)];
    expect(a.atoms.length).toBeGreaterThan(CORE_MOST_ATOMS);
    expect(atomsShared(a, b)).toBeNull();
    expect(await sharedOff(sharedAsked(a, b))).toEqual(b.atoms.map((p, i) => (p.el === "F" ? -1 : i)));
  });
});
