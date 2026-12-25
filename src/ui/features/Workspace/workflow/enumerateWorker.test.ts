// @vitest-environment node
/**
 * Enumerate's worker (./enumerateWorker), run as a worker runs it: with no window, document or localStorage, `self` standing for the
 * worker's scope. It loads; it answers a message, by lists and by substituents, with what a worker can post (it survives
 * `structuredClone`) and what Enumerate gives in place - and *Check structures*' the same way; and an error inside is answered, not
 * thrown (found in review).
 */
import { describe, expect, it } from "vitest";
import { isDeepStrictEqual } from "node:util";
import type { Model } from "../store/types";
import type { Enumerated } from "./enumerate";
import type { WorkerAsked, WorkerMessage } from "./enumerateOff";
import { measured } from "../../../../testing/timeouts";

type Posted = { id: number; ok: boolean; made?: unknown; error?: string };

describe("Enumerate's worker, as a worker runs it: no DOM, messages in and out", () => {
  it("loads with no window or document, and answers each message with what a worker can post, as Enumerate gives it in place", async () => {
    const scope: { postMessage?: (m: Posted) => void; onmessage?: (e: { data: WorkerMessage }) => void } = {};
    (globalThis as { self?: unknown }).self = scope;
    const posted: Posted[] = [];
    scope.postMessage = (m) => posted.push(m);
    await import("./enumerateWorker");
    expect(typeof scope.onmessage).toBe("function");
    const { drawnFromSmiles } = await import("../chem/testdata/identityCases");
    const { template } = await import("./testdata/enumerationCases");
    const { enumerated } = await import("./enumerate");
    const { substituted } = await import("./substituents");
    const t = template("F[C@H](*)Cl");
    const text = "R1: Me\nEt\nPh\nH\nOMe";
    scope.onmessage!({ data: { id: 7, own: [], asked: { way: "lists", template: t, text } } });
    expect(posted[0]).toMatchObject({ id: 7, ok: true });
    expect(isDeepStrictEqual(structuredClone(posted[0].made), enumerated(t, text))).toBe(true);
    const xyl = drawnFromSmiles("Cc1ccc(C)cc1");
    scope.onmessage!({ data: { id: 8, own: [], asked: { way: "substituents", template: xyl, positions: [3, 8], text: "Cl\nBr", combine: "one" } } });
    expect(posted[1]).toMatchObject({ id: 8, ok: true });
    expect(isDeepStrictEqual(structuredClone(posted[1].made), substituted(xyl, [3, 8], "Cl\nBr", "one", undefined))).toBe(true);
    // (*Check structures* on some drawings: what each is found to be in place, its findings kept as asked)
    const { checked, readOf } = await import("./checkStructures");
    const drawn = ["CCO", "[Na+].[Cl-]", "[CH3]"].map((s) => drawnFromSmiles(s));
    scope.onmessage!({ data: { id: 10, own: [], asked: { way: "check", drawn, keep: ["parts"] } } });
    expect(posted[2]).toMatchObject({ id: 10, ok: true });
    expect(structuredClone(posted[2].made)).toEqual(drawn.map((m) => checked(readOf(m), new Set(["parts"] as const))));
    expect((posted[2].made as object[]).map((a) => Object.keys(a)[0])).toEqual(["as", "as", "aside"]);
    // (a label of the chemist's own, sent with the message: read as the page reads it, in a drawing and in a list - and no more once it is theirs no more)
    const own = [{ label: "Npe", name: "4-nitrophenethyl", smiles: "*CCc1ccc([N+](=O)[O-])cc1" }];
    const labelled: Model = { atoms: [{ id: 1, el: "O", x: 0, y: 0, r: 0.9 }, { id: 2, el: "Npe", x: 1.5, y: 0, r: 0.9 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] };
    const ask = (id: number, asked: WorkerAsked, mine: typeof own) => {
      scope.onmessage!({ data: { id, own: mine, asked } });
      return structuredClone(posted.pop()!.made);
    };
    expect(ask(11, { way: "check", drawn: [labelled], keep: [] }, own)).toEqual([{ as: "drawn" }]);
    expect(ask(12, { way: "check", drawn: [labelled], keep: [] }, [])).toEqual([{ as: "drawn", untold: ["Npe"] }]);
    const listed = (mine: typeof own) => (ask(13, { way: "lists", template: t, text: "R1: Npe" }, mine) as Enumerated).ok;
    expect([listed(own), listed([])]).toEqual([true, false]);
    // (an error inside: answered, not thrown)
    scope.onmessage!({ data: { id: 9, own: [], asked: { way: "lists", template: undefined as never, text } } });
    expect(posted[3]).toMatchObject({ id: 9, ok: false });
  }, measured(3_500));
});
