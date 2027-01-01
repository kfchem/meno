// The element's module where there is no page - a site built beforehand, a server - and the drawing its own way of loading parts gives.
import { expect, it, vi } from "vitest";
import sampleRxn from "../../samples/diels-alder.rxn?raw";
import { measured } from "../../testing/timeouts";
import { PICTURED, PLACED_MOL } from "../../ui/features/Workspace/testdata/picturedStructures";
import { shownFrom } from "./element";
import { renderStructure } from "./renderStructure";

it("is imported where there is no page, and does nothing there", async () => {
  expect(typeof customElements).toBe("undefined");
  expect((await import("./meno-workspace")).WORKSPACE_ELEMENT).toMatch(/^[a-z]+-[a-z]+$/);
});

it("makes itself known once where elements can be", async () => {
  const known = new Map<string, unknown>();
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("customElements", { get: (n: string) => known.get(n), define: vi.fn((n: string, c: unknown) => void known.set(n, c)) });
  const { defineWorkspaceElement, WORKSPACE_ELEMENT } = await import("./element");
  defineWorkspaceElement();
  defineWorkspaceElement();
  expect([...known.keys()]).toEqual([WORKSPACE_ELEMENT]);
  expect(customElements.define).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});

/** (a molfile's atoms all at one point: it gives no places) */
const NO_PLACES = "\n\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n" + ["C", "C", "O"].map((el) => `    0.0000    0.0000    0.0000 ${el}   0  0  0  0  0  0  0  0  0  0  0  0\n`).join("") + "  1  2  1  0\n  2  3  1  0\nM  END\n";

it.each([...PICTURED.slice(0, 6).map((p) => [p.name, p.smiles]), ["a molfile", PLACED_MOL], ["a reaction's file", sampleRxn], ["a molfile with no places", NO_PLACES], ["a SMILES that does not read", "C1CC"]])(
  "draws %s as the function that makes a picture by itself does",
  async (_, text) => {
    for (const options of [{}, { zoom: 2 }]) expect(await shownFrom(text, options)).toMatchObject(await renderStructure(text, options));
  },
  measured(2_000),
);

it("draws a molfile with no places laid out, not in a pile", async () => {
  const shown = await shownFrom(NO_PLACES, {});
  expect(shown.svg).toMatch(/<line [^>]*x1="(?!0")/);
});

it.each([
  ["CC(=O)Oc1ccccc1C(=O)O", "C9H8O4"],
  ["O", "H2O"],
  ["CCO.O", "C2H6O and H2O"],
  ["[Na+].CC(=O)[O-]", "Na+ and C2H3O2-"],
  [PLACED_MOL, "C4H10O"],
  [sampleRxn, "C4H6, C4H2O3 and C8H8O3"],
])("says what a picture shows by its formulas: %j", async (text, named) => {
  expect(await shownFrom(text, {})).toMatchObject({ named });
}, measured(1_000));

// What a form has of it, with as little of a page round the element as it asks for; drawn, sent and filled in by a browser: scripts/browser/element.ts.
it("tells its form an empty value where nothing is given, and nothing where what is given is not read; a reset goes back to what its attributes give", async () => {
  const sent: [unknown, unknown][] = [];
  class Node {
    children: Node[] = [];
    dataset = {};
    style = { removeProperty() {} };
    kept = new Set<string>();
    classList = { contains: (c: string) => this.kept.has(c), remove: (c: string) => void this.kept.delete(c), toggle: (c: string, on: boolean) => void (on ? this.kept.add(c) : this.kept.delete(c)) };
    append() {}
    setAttribute() {}
    addEventListener() {}
    querySelector() {
      return null;
    }
    getBoundingClientRect() {
      return { width: 0, height: 0 };
    }
    get lastElementChild() {
      return new Node();
    }
  }
  class Element extends Node {
    given: Record<string, string> = { name: "compound" };
    isConnected = true;
    attachInternals = () => ({ setFormValue: (value: unknown, state: unknown) => void sent.push([value, state]) });
    attachShadow = () => new Node();
    getAttribute = (name: string) => this.given[name] ?? null;
    hasAttribute = (name: string) => name in this.given;
    dispatchEvent = () => true;
  }
  let made: (new () => Element & { value: string; ready: Promise<void>; connectedCallback(): void; formResetCallback(): void; formStateRestoreCallback(state: unknown): void }) | undefined;
  vi.stubGlobal("HTMLElement", Element);
  vi.stubGlobal("CSSStyleSheet", class { replaceSync() {} });
  vi.stubGlobal("getComputedStyle", () => ({ width: "0px", height: "0px" }));
  vi.stubGlobal("document", { readyState: "complete", createElement: () => new Node(), createElementNS: () => new Node() });
  vi.stubGlobal("customElements", { get: () => undefined, define: (_: string, c: typeof made) => void (made = c) });
  const { defineWorkspaceElement } = await import("./element");
  defineWorkspaceElement();
  expect({ ...made }).toMatchObject({ formAssociated: true, observedAttributes: expect.arrayContaining(["name", "form-value"]) });
  const el = new made!();
  el.connectedCallback();
  await el.ready;
  expect(sent).toEqual([["", null]]);
  // (kept for a browser that fills the form in again: what the visitor would find)
  el.formStateRestoreCallback("C1CC");
  await el.ready;
  expect(sent.slice(1)).toEqual([[null, "C1CC"]]);
  el.formResetCallback();
  expect([el.value, sent[2]]).toEqual(["", ["", null]]);
  await el.ready;
  expect(sent.slice(3)).toEqual([["", null]]);
  // (nothing to put back, and nothing kept by the browser)
  el.formResetCallback();
  el.formStateRestoreCallback(null);
  expect(sent).toHaveLength(4);
  vi.unstubAllGlobals();
}, measured(1_000));

const IN_DEPTH = "\n  made      3D\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n" + ["    0.0000    0.0000    0.0000 O", "    0.9600    0.0000    0.0000 H", "   -0.2400    0.7400    0.5600 H"].map((l) => `${l}   0  0  0  0  0  0  0  0  0  0  0  0\n`).join("") + "  1  2  1  0\n  1  3  1  0\nM  END\n";

it.each([
  ["an XYZ file", "a.xyz", "3\n\nO 0 0 0\nH 0.96 0 0\nH -0.24 0.93 0\n", true],
  ["a molfile whose atoms spread in depth", "a.mol", IN_DEPTH, true],
  ["an SD file of two records", "a.sdf", `${PLACED_MOL.trimEnd()}\n$$$$\n${PLACED_MOL.trimEnd()}\n$$$$\n`, true],
  ["a molfile cut short", "a.mol", PLACED_MOL.slice(0, PLACED_MOL.length / 2), undefined],
  ["words", "a.txt", "no molecule", undefined],
])("says of %s whether the app's page shows what no picture does", async (_, name, text, onPage) => {
  const shown = await shownFrom(text, { name });
  expect(shown.svg).toBeNull();
  expect("onPage" in shown ? shown.onPage : undefined).toBe(onPage);
});
