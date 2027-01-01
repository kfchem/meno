import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { compoundNumbers, compoundsAsked } from "../utils/compoundNumbers";
import { numbersLit } from "../utils/numbersLit";
import type { Arrow, Caption, Model } from "../store/types";
import type { DrawnEntry } from "../workflow/entries";
import { runDuplicatesDrawnInTurns } from "../workflow/meno";
import { forgetIdentities, useIdentitiesAnswered } from "./identityOff";

// Who shows, numbers or compares structures takes the identities worked out off the drawing thread (./identityOff). The worker is stood
// in for by one whose word is its own - every structure of one kind of atoms the same compound - so that what it said, and not what the
// drawing thread could have worked out, is what is seen.

let waits: (() => void)[] = [];
let hold = false;
class OwnWord {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  postMessage(m: { id: number; input: { atoms: readonly { el: string }[] } }) {
    const text = `from the worker ${m.input.atoms.map((a) => a.el).sort().join("")}`;
    const tell = () => this.onmessage?.({ data: { id: m.id, ok: true, found: { text, complete: true } } } as MessageEvent);
    if (hold) waits.push(tell);
    else setTimeout(tell, 0);
  }
  terminate() {}
}
beforeEach(() => {
  (globalThis as { Worker?: unknown }).Worker = OwnWord;
  [hold, waits] = [false, []];
  forgetIdentities();
});
afterEach(() => {
  delete (globalThis as { Worker?: unknown }).Worker;
  forgetIdentities();
});

// (two compounds of the same atoms, 20 each other than hydrogens: identity itself tells them apart)
const ONE = "CCCCCCCCCCCCCCCCCCCO";
const OTHER = "CCCCCCCCCCCCCCCCCC(O)C";
/** The structures of `smiles` side by side on one page, each `far` from the one before, and the atoms of each. */
function sideBySide(smiles: readonly string[], far = 60): { model: Model; of: number[][] } {
  const model: Model = { atoms: [], bonds: [] };
  const of = smiles.map((s, k) => {
    const m = drawnFromSmiles(s);
    const up = 1000 * (k + 1);
    model.atoms.push(...m.atoms.map((a) => ({ ...a, id: a.id + up, x: a.x + far * k })));
    model.bonds.push(...m.bonds.map((b) => ({ ...b, id: b.id + up, a: b.a + up, b: b.b + up })));
    return m.atoms.map((a) => a.id + up);
  });
  return { model, of };
}

describe("identities taken from off the drawing thread", () => {
  it("Remove duplicates: what the worker says is one is one; given up while it works, nothing", async () => {
    const entries: DrawnEntry[] = [ONE, OTHER].map((s, place) => ({ place, drawn: drawnFromSmiles(s) }));
    const out = await runDuplicatesDrawnInTurns(entries);
    expect(out?.ok && out.kept.map((e) => e.place)).toEqual([0]);
    forgetIdentities();
    hold = true;
    let stopped = false;
    const given = runDuplicatesDrawnInTurns(entries, {}, { stopped: () => stopped });
    await vi.waitFor(() => expect(waits.length).toBe(2));
    stopped = true;
    expect(await given).toBeNull();
  });

  it("numbers in words: the other drawing of a compound is lit once the answer lands, and not before", async () => {
    const { model, of } = sideBySide([ONE, OTHER]);
    const captions = of.map((ids, k) => ({ id: k + 1, x: 60 * k, y: -5, text: "1", of: { atom: ids[0] }, number: true })) as unknown as Caption[];
    const lit = () => [...numbersLit({ model, captions }, { atoms: new Set(), captions: new Set(), hovered: null, pointed: null, written: [of[0][0]] }).atoms].sort((a, b) => a - b);
    const before = useIdentitiesAnswered.getState().answered;
    expect(lit()).toEqual(of[0]);
    await vi.waitFor(() => expect(useIdentitiesAnswered.getState().answered).toBeGreaterThan(before + 1));
    expect(lit()).toEqual(of.flat());
  });

  it("Number compounds: numbered by the answers asked ahead", async () => {
    const { model, of } = sideBySide([ONE, OTHER]);
    const right = Math.max(...of[0].map((id) => model.atoms.find((a) => a.id === id)!.x));
    const left = Math.min(...of[1].map((id) => model.atoms.find((a) => a.id === id)!.x));
    const arrows = [{ id: 1, x: (left + right) / 2, y: 0, angle: 0, length: (left - right) / 2 }] as Arrow[];
    const page = { model, arrows, pluses: [], captions: [] } as unknown as Parameters<typeof compoundNumbers>[0];
    const numbers = () => compoundNumbers(page, [1]).map((n) => n.number);
    expect(numbers()).toEqual([1, 2]);
    await compoundsAsked(page, [1]);
    expect(numbers()).toEqual([1, 1]);
  });
});
