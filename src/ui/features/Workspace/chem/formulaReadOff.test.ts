import { afterEach, describe, expect, it, vi } from "vitest";
import { formulaRead, type FormulaAsked } from "./formulaRead";

/** A row of carbons with their hydrogens, in a plane: C(n)H(2n+2). */
function alkane(n: number): FormulaAsked {
  const atoms: { el: string; x: number; y: number; z: number }[] = [];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  for (let i = 0; i < n; i++) {
    atoms.push({ el: "C", x: 1.26 * i, y: i % 2 ? 0.87 : 0, z: 0 });
    if (i) bonds.push({ a1: i - 1, a2: i, order: 1 });
  }
  for (let i = 0; i < n; i++) {
    const up = i % 2 ? 1 : -1;
    const ways = [[0, up * 0.63, 0.89], [0, up * 0.63, -0.89], ...(i === 0 ? [[-0.89, 0.63, 0]] : []), ...(i === n - 1 ? [[0.89, -up * 0.63, 0]] : [])];
    for (const [x, y, z] of ways) {
      bonds.push({ a1: i, a2: atoms.length, order: 1 });
      atoms.push({ el: "H", x: atoms[i].x + x, y: atoms[i].y + y, z });
    }
  }
  return [atoms, bonds, atoms.flatMap((a) => [a.x, a.y, a.z])];
}

describe("a molecule in 3D read as a formula off the page", () => {
  afterEach(() => void (vi.unstubAllGlobals(), vi.resetModules()));

  it("a small one here, a larger one in the worker, the same as read here", async () => {
    // (a worker as the page has one: what is posted to it copied, as is its answer)
    const made = vi.fn();
    const scope: { onmessage?: (e: { data: unknown }) => void; postMessage?: (m: unknown) => void } = {};
    vi.stubGlobal("self", scope);
    await import("./formulaReadWorker");
    class Here {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      constructor(url: URL) {
        made(String(url));
        scope.postMessage = (m) => this.onmessage?.({ data: structuredClone(m) });
      }
      postMessage(m: unknown) {
        const data = structuredClone(m);
        queueMicrotask(() => scope.onmessage!({ data }));
      }
      addEventListener() {}
      terminate() {}
    }
    vi.stubGlobal("Worker", Here);
    const { formulaReadOff } = await import("./formulaReadOff");
    expect(await formulaReadOff(...alkane(10))).toEqual(formulaRead(...alkane(10)));
    expect(made).not.toHaveBeenCalled();
    const large = await formulaReadOff(...alkane(60));
    expect(made).toHaveBeenCalledOnce();
    expect(made.mock.calls[0][0]).toContain("formulaReadWorker");
    expect(large).toEqual(formulaRead(...alkane(60)));
    expect([large.model.atoms.length, large.read.clear]).toEqual([60, true]);
  });
});
