import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { DrawAs } from "./QuickAdd";
import { readSmiles, notDrawnSaid, offerDone, faultInField } from "./quickAddSmiles";
import { SmilesNotRead } from "../../../lib/chem/smilesWhy";
import { readSmiles as readOwn, SmilesError } from "../../../lib/chem/smiles";
import { resolve } from "./chem/resolve";
import { lookUpName, type LookupSteps } from "./chem/nameLookupRun";
import { NoPlugin } from "../../../lib/roles/worker";
import { ChemRefusal, ChemTimeout } from "../../../lib/roles/client";
import type { PythonPlugin } from "../../../lib/calc/catalog";

// What Quick Add says where a plugin or the back end failed it: made-up failures, no plugin run, nothing sent.

/** What the back end says where it will not start a worker: made-up text naming a file, as such text does. */
const REFUSED = "forbidden path: /home/someone/data/uv/plugin-x/venv/bin/python";

describe("Quick Add, where Meno's own reader refuses a SMILES typed", () => {
  /** The reader's refusal of `smiles`, as the page's reading passes it on. */
  const refusal = (smiles: string) => {
    try {
      readOwn(smiles);
    } catch (e) {
      if (e instanceof SmilesError) return new SmilesNotRead(e);
    }
    throw new Error(`${smiles} was read`);
  };

  it("says why in the reader's words, and where: the characters at fault in the SMILES, no plugin offered", async () => {
    const said = await readSmiles("CC(C", async () => Promise.reject(refusal("CC(C")), "Sketchkit");
    expect(said).toEqual({ error: "This SMILES could not be read: a ( is not closed.", needs: null, place: { at: 2, length: 1 } });
    // (an error not the reader's: no place)
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await readSmiles("CCO", async () => Promise.reject(new Error("It could not be laid out.")), "Sketchkit")).toEqual({ error: "It could not be laid out.", needs: null });
  });

  it("says of a name with a slip in it that there is no such name, no letter of it at fault; of a SMILES with one, what is wrong with it", async () => {
    // (each a text neither the reader nor the dictionary reads)
    const NAMES = ["benzaldehide", "Benzaldehide", "acetanilde", "cocane", "4-nitrobenzaldehide", "2,4-dinitrophenl", "N,N-dimethylanilin", "acetic acd", "benzo[a]pyrn", "bicyclo[2.2.1]heptn", "(R)-carvn", "TBDPSX", "\u03b1-pinen"];
    const SMILES = ["CC(C", "Cq", "CCQ", "CC(=O)Xylene", "c1ccccc1Q", "c1ccccc1foo", "C[Xx]C", "C/C=C/Foo", "bonco", "NaCl", "CC-Q", "CH3CH2OH", "c1cc[nH]c1x"];
    const said = async (text: string) => readSmiles(text, async () => Promise.reject(refusal(text)), "Sketchkit");
    for (const name of NAMES) expect(await said(name), name).toEqual({ error: `Meno has no compound by the name \u201c${name}\u201d.`, needs: null });
    for (const smiles of SMILES) expect(await said(smiles), smiles).toMatchObject({ error: expect.stringMatching(/^This SMILES could not be read: /), place: { at: expect.any(Number) } });
    // (a compound found whose own SMILES is refused is no name typed)
    expect(await readSmiles("benzaldehide", async () => Promise.reject(refusal("benzaldehide")), "Sketchkit", "compound")).toMatchObject({ error: expect.stringMatching(/^This SMILES/) });
  });

  it("selects those characters in the field as it stands - past the spaces before it - and none once the field holds other text", () => {
    // (C[O-](C)C: the reader's 2nd to 5th characters, [O-], at fault)
    expect(faultInField("C[O-](C)C", "C[O-](C)C", { at: 1, length: 4 })).toEqual([1, 5]);
    expect(faultInField("  C[O-](C)C ", "C[O-](C)C", { at: 1, length: 4 })).toEqual([3, 7]);
    // (a ( not closed: that one character)
    expect(faultInField("CC(C", "CC(C", { at: 2, length: 1 })).toEqual([2, 3]);
    // (a place past its end held to it)
    expect(faultInField("CC", "CC", { at: 2, length: 3 })).toEqual([2, 2]);
    // (typed on since: nothing selected)
    expect(faultInField("CC(CC", "CC(C", { at: 2, length: 1 })).toBeNull();
  });
});

describe("Quick Add, where a plugin or the back end fails it", () => {
  afterEach(() => vi.restoreAllMocks());

  it("says a SMILES was not drawn by what kind of failure it was, never the back end's text", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const said = await readSmiles("CCO", async () => Promise.reject(REFUSED), "Sketchkit");
    expect(said).toEqual({ error: "This SMILES could not be drawn. Meno's log, in Settings, General, can be sent with a report.", needs: null });
    expect(warn).toHaveBeenCalledWith("Meno: Sketchkit: SMILES failed: outside.");
  });

  it("... and a plugin's answer for it without asking for it again; a plugin that did not answer, to be tried again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const refused = await readSmiles("CCO", async () => Promise.reject(new ChemRefusal("Traceback (most recent call last): KeyError 'x'")), "Sketchkit");
    expect(refused?.error).toBe("This SMILES could not be made into a structure.");
    const late = await readSmiles("CCO", async () => Promise.reject(new ChemTimeout("Sketchkit did not answer from_smiles in time")), "Sketchkit");
    expect(late?.error).toBe("Sketchkit did not answer. Try again.");
  });

  it("keeps Meno's own words, where they say why", async () => {
    const said = await readSmiles("C(C", async () => Promise.reject(new Error("This SMILES could not be read: a ( is not closed.")), "Sketchkit");
    expect(said).toEqual({ error: "This SMILES could not be read: a ( is not closed.", needs: null });
  });

  it("offers, for a compound found that no plugin here can draw, the plugin it needs - as for a SMILES typed", () => {
    const missing = new NoPlugin("smiles");
    expect(notDrawnSaid(missing, "compound", "Sketchkit")).toEqual({ error: missing.message, needs: "smiles" });
  });

  it("draws that compound once the plugin offered is added - not looked up again, nor what was typed read as a SMILES", () => {
    const found = { id: "ID 1", smiles: "CCO" };
    const read = vi.fn();
    const draw = vi.fn();
    const letGo = vi.fn();
    offerDone("smiles", found, "abc", false, { read, draw, letGo });
    expect(draw).toHaveBeenCalledWith(found);
    expect(read).not.toHaveBeenCalled();
    // (a SMILES typed, with no compound found: read again, as before)
    offerDone("smiles", null, "CCO", false, { read, draw, letGo });
    expect(read).toHaveBeenCalledWith("CCO");
  });

  it("says a plugin that looks names up and could not be started so, by why", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const plugin = { id: "finder", name: "Names Service", roleHosts: { names: ["names.example.org"] } } as unknown as PythonPlugin;
    const steps: LookupSteps = {
      ask: async () => true,
      allowed: () => true,
      offline: () => false,
      ready: async () => true,
      worker: async () => Promise.reject(REFUSED),
      running: () => false,
      stop: async () => undefined,
    };
    await expect(lookUpName(plugin, "abc", steps)).rejects.toThrow("Names Service could not be started: Meno may not reach its files. Meno's log, in Settings, General, can be sent with a report.");
  });
});

describe("Quick Add's rows under the SMILES field", () => {
  it("are each named by the words they show, the formula among them, and the lookup's by its own", () => {
    const readings = resolve("dmf", "molecule").readings;
    const html = renderToString(<DrawAs offered={readings} chosen={readings[0]} onChoose={() => {}} lookup={{ text: "Look up “abc” at Names Service", chosen: false, dim: false, onChoose: () => {} }} />);
    const names = [...html.matchAll(/role="radio"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(names.length).toBe(readings.length + 1);
    expect(names[0]).toMatch(/^N,N-dimethylformamide · C3H7NO$/);
    expect(names[names.length - 1]).toBe("Look up “abc” at Names Service");
  });
});
