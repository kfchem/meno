/**
 * A list of SMILES pasted on the page (docs/EDITOR-2D.md, *A list of SMILES pasted*), from the paste to the set on the page and back: the
 * paste as the page runs it, the card it shows, *Place* pressed, one undo.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, useCallback, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { writeClipboard } from "../../../lib/clipboard";
import { InFront } from "../../layouts/inFront";
import { useClipboardActions } from "./clipboardActions";
import { createWorkspaceDocument } from "./document";
import SmilesListCard, { leftOfList } from "./SmilesListCard";
import { connectStoreToDocument, storeOf } from "./store";
import { layingLines, useLayingOut, type Laying } from "./layingOut";
import type { SmilesList } from "./utils/smilesList";
import { formulaOfDrawn, formulaWritten } from "./chem/nameLookup";
import { partOf } from "./chem/structuresIn";
import { setStructuresTable } from "./workflow/structuresSeen";
import "../../../testing/cleaningThere";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
MotionGlobalConfig.skipAnimations = true;

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

type Props = { onClick?: (e: unknown) => void; onChange?: (e: unknown) => void; onScroll?: (e: unknown) => void; [k: string]: unknown };
const propsOf = (el: FakeNode): Props => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))?.[1] as Props;

/** A page with the paste's hook, and the card it shows as the Workspace shows it. */
async function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  const began: Omit<Laying, "since">[] = [];
  const out: { clip?: ReturnType<typeof useClipboardActions>; working?: Promise<unknown> } = {};
  function Page() {
    const [listed, setListed] = useState<{ list: SmilesList; at: { x: number; y: number }; asText: () => void } | null>(null);
    const { begun } = useLayingOut();
    const laying = useCallback<typeof begun>((one, after) => (began.push(one), begun(one, after)), [begun]);
    out.clip = useClipboardActions(store, (m) => said.push(m), undefined, undefined, laying, undefined, undefined, undefined, undefined, (list, at, asText) => setListed({ list, at, asText }));
    const shut = () => setListed(null);
    return (
      <InFront.Provider value={true}>
        {listed && (
          <SmilesListCard
            list={listed.list}
            onPlace={(chosen) => {
              shut();
              out.working = out.clip!.pasteList(chosen, listed.at);
            }}
            onText={() => {
              shut();
              listed.asText();
            }}
            onCancel={shut}
          />
        )}
      </InFront.Provider>
    );
  }
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(<Page />));
  const all = (tag: string) => at.all(tag) as FakeNode[];
  const button = (words: string) => all("button").find((b) => b.textContent?.startsWith(words));
  const click = async (el: FakeNode) => {
    await act(async () => propsOf(el).onClick!({ detail: 1, button: 0, preventDefault() {}, stopPropagation() {} }));
  };
  return {
    doc,
    store,
    said,
    began,
    out,
    all,
    button,
    press: (words: string) => click(button(words)!),
    tick: (i: number) => click(all("button").filter((b) => propsOf(b).role === "checkbox")[i]),
    rename: (i: number, value: string) => act(async () => propsOf(all("input")[i]).onChange!({ target: { value } })),
    paste: async (text: string) => {
      await writeClipboard([{ flavor: "text", text }]);
      await act(async () => void (await out.clip!.paste({ x: 3, y: 4 })));
    },
    placed: () => act(async () => void (await out.working)),
    sets: () => doc.getState().sets ?? [],
    /** Each structure of the set: its formula as drawn, and its name in its record. */
    held: () =>
      (doc.getState().sets?.[0]?.members ?? []).map((m) =>
        "structure" in m ? [formulaWritten(formulaOfDrawn(partOf(doc.getState().model, new Set(m.structure)))!), m.record?.properties?.name?.value ?? null] : null,
      ),
  };
}

describe("a list of SMILES pasted on the page", () => {
  it("is shown, and its structures placed as one set in the list's order, each with its name, a salt one of them: one step to undo", async () => {
    const p = await page();
    await p.paste("CCO\tethanol\nCC(=O)[O-].[Na+]\tsodium acetate\nc1ccccc1\nC1CC\tbroken\nCCN\tethylamine");
    // (nothing yet but the card: every line, the one that does not read unticked, and said)
    expect([p.doc.getState().model.atoms.length, p.sets().length, p.said]).toEqual([0, 0, []]);
    expect(p.all("input").map((i) => propsOf(i).value)).toEqual(["ethanol", "sodium acetate", "", "broken", "C1CC", "ethylamine"]);
    expect(p.all("button").filter((b) => propsOf(b).role === "checkbox").map((b) => propsOf(b)["aria-checked"])).toEqual([true, true, true, false, true]);
    expect(p.button("Place")!.textContent).toBe("Place 4");
    await p.press("Place");
    await p.placed();
    expect(p.button("Place")).toBeUndefined();
    expect(p.sets()).toMatchObject([{ name: "Pasted structures" }]);
    expect(p.sets()[0].compounds).toBeUndefined();
    expect(p.held()).toEqual([["C2H6O", "ethanol"], ["C2H3NaO2", "sodium acetate"], ["C6H6", null], ["C2H7N", "ethylamine"]]);
    expect([...p.store.getState().selFlow.sets]).toEqual([p.sets()[0].id]);
    expect(p.said).toEqual([]);
    // (each within the set's frame, none on another)
    const [set] = p.sets();
    const atoms = p.doc.getState().model.atoms;
    for (const a of atoms) expect(a.x > set.x0 && a.x < set.x1 && a.y > set.y0 && a.y < set.y1).toBe(true);
    await act(async () => p.doc.undo());
    expect([p.doc.getState().model.atoms.length, p.sets().length]).toEqual([0, 0]);
    await act(async () => p.doc.redo());
    expect(p.held().map((h) => h![1])).toEqual(["ethanol", "sodium acetate", null, "ethylamine"]);
  });

  it("gives each its name as a value of its own, a column of the set's table - and none once it is edited into another structure", async () => {
    const p = await page();
    await p.paste("CCO ethanol\nO.CCN ethylamine hydrate");
    await p.press("Place");
    await p.placed();
    const names = () => {
      const t = setStructuresTable(p.store.getState(), p.sets()[0]);
      const at = t.columns.findIndex((c) => c.name === "name");
      return at < 0 ? null : t.rows.map((r) => r[at]);
    };
    expect(names()).toEqual(["ethanol", "ethylamine hydrate"]);
    const [first] = p.sets()[0].members as { structure: number[] }[];
    const oxygen = first.structure.find((id) => p.doc.getState().model.atoms.find((a) => a.id === id)!.el === "O")!;
    await act(async () => p.store.getState().stepCharge(oxygen, 1));
    expect(names()).toEqual([null, "ethylamine hydrate"]);
  });

  it("places those ticked alone, by the names they were given on the card", async () => {
    const p = await page();
    await p.paste("CCO ethanol\nCCN ethylamine\nCCC propane");
    await p.tick(1);
    await p.rename(2, "  C3 ");
    expect(p.button("Place")!.textContent).toBe("Place 2");
    await p.press("Place");
    await p.placed();
    expect(p.held()).toEqual([["C2H6O", "ethanol"], ["C3H8", "C3"]]);
  });

  it("goes in as text instead, or not at all", async () => {
    const p = await page();
    await p.paste("CCO ethanol\nCCN ethylamine");
    await p.press("Paste as text");
    expect(p.doc.getState().captions).toMatchObject([{ text: "CCO ethanol\nCCN ethylamine" }]);
    expect([p.sets().length, p.button("Place")]).toEqual([0, undefined]);
    await p.paste("CCO ethanol\nCCN ethylamine");
    await p.press("Cancel");
    expect([p.doc.getState().captions?.length, p.sets().length, p.button("Place")]).toEqual([1, 0, undefined]);
  });

  it.each(["an undo", "Stop"])("says how many are being laid out, and is taken back whole by %s meanwhile", async (how) => {
    const p = await page();
    await p.paste("CCO\nCCN\nCCC");
    await p.press("Place");
    expect(layingLines(p.began.map((l) => ({ ...l, since: 0 }))).map((l) => l.said)).toEqual(["Laying out 3 structures\u2026"]);
    if (how === "Stop") p.began[0].stop();
    else expect(p.out.clip!.dropPaste(-1)).toBe(true);
    await p.placed();
    expect([p.doc.getState().model.atoms.length, p.sets().length, p.said]).toEqual([0, 0, []]);
    // (nothing left waiting: the next undo is the page's)
    expect(p.out.clip!.dropPaste(-1)).toBe(false);
  });

  it("says the stereo they leave open, counted together, once they are there", async () => {
    const p = await page();
    await p.paste("CC(O)CC\nCCO\nCC(N)CC\nC[C@H](O)CC");
    await p.press("Place");
    await p.placed();
    expect(p.said).toEqual(["structures 1 and 3: 2 stereocentres not specified"]);
  });
});

describe("a reaction SMILES pasted on the page", () => {
  /** The arrows, "+" signs and atoms there are. */
  const there = (p: Awaited<ReturnType<typeof page>>) => {
    const { arrows, pluses, model } = p.doc.getState();
    return [arrows.length, pluses.length, model.atoms.length];
  };

  it("comes in as the reaction drawn, where the pointer is, selected, its atoms' numbers kept: one step to undo", async () => {
    const p = await page();
    await p.paste("[CH3:1][OH:2].Cl>O>[CH3:1]Cl.[OH2:2]");
    expect(p.button("Place")).toBeUndefined();
    expect([there(p), p.said, p.sets().length]).toEqual([[1, 2, 7], [], 0]);
    const { selArrows, selPluses, sel } = p.store.getState();
    expect([selArrows.size, selPluses.size, sel.atoms.size]).toEqual([1, 2, 7]);
    expect(p.doc.getState().model.atoms.map((a) => a.map ?? 0)).toEqual([1, 2, 0, 0, 1, 0, 2]);
    await act(async () => p.doc.undo());
    expect(there(p)).toEqual([0, 0, 0]);
    await act(async () => p.doc.redo());
    expect(there(p)).toEqual([1, 2, 7]);
  });

  it("says why it is not one, and puts nothing down", async () => {
    const p = await page();
    await p.paste("CCO>>C1CC");
    expect(there(p)).toEqual([0, 0, 0]);
    expect(p.said.join()).toMatch(/^Paste failed: This SMILES could not be read: in its products, /);
  });

  it("in a list, puts each line on a row of its own with its name before it, and no set: one step to undo", async () => {
    const p = await page();
    await p.paste("CCO>>CC=O\toxidation\nCC=O.N>>CC=N.O\nCCO\tethanol");
    expect(p.button("Place")!.textContent).toBe("Place 3");
    await p.press("Place");
    await p.placed();
    expect([there(p), p.sets().length, p.said]).toEqual([[2, 2, 17], 0, []]);
    const { arrows, captions, model } = p.doc.getState();
    expect(captions!.map((c) => c.text)).toEqual(["oxidation", "ethanol"]);
    // (the rows one under another, clear of each other; a name before its row, at its arrow's height)
    const rows = [model.atoms.slice(0, 6), model.atoms.slice(6, 14), model.atoms.slice(14)];
    for (const [above, below] of [[rows[0], rows[1]], [rows[1], rows[2]]]) expect(Math.min(...above.map((a) => a.y)) - Math.max(...below.map((a) => a.y))).toBeGreaterThan(1.5);
    expect(captions![0].y).toBeCloseTo(arrows[0].y, 6);
    expect(captions![0].x).toBeLessThan(Math.min(...rows[0].map((a) => a.x)));
    await act(async () => p.doc.undo());
    expect([there(p), p.doc.getState().captions ?? []]).toEqual([[0, 0, 0], []]);
  });
});

describe("the card of a list of SMILES", () => {
  it("says what of the text is not in its rows", () => {
    const of = (named: string[], more = 0, heading?: string) => leftOfList({ heading, left: { named, more } });
    expect(of([])).toEqual([]);
    expect(of(["yield (%)"])).toEqual(["Another column is left out: yield (%)."]);
    expect(of(["entry", "yield (%)"])).toEqual(["Other columns are left out: entry and yield (%)."]);
    expect(of(["a", "b", "c", "d"], 1)).toEqual(["Other columns are left out: a, b, c and 2 more."]);
    expect([of([], 1), of([], 2)]).toEqual([["1 other column is left out."], ["2 other columns are left out."]]);
    expect(of([], 0, "I made these:")).toEqual(["The first line is left out as a heading: I made these."]);
  });

  it("has a line that does not read put right on it: its SMILES a field, read again as it is typed, ticked as it reads and placed so", async () => {
    const p = await page();
    await p.paste("CCO\tethanol\nC1CC\tring\nCCN\tethylamine");
    const field = () => p.all("input").filter((i) => propsOf(i)["aria-label"] === "SMILES");
    const type = (value: string) => act(async () => propsOf(field()[0]).onChange!({ target: { value } }));
    const ticks = () => p.all("button").filter((b) => propsOf(b).role === "checkbox").map((b) => propsOf(b)["aria-checked"]);
    // (the lines that read are words: only the one with the slip is open to the hand)
    expect(field().map((i) => propsOf(i).value)).toEqual(["C1CC"]);
    expect([p.button("Place")!.textContent, ticks()]).toEqual(["Place 2", [true, false, true]]);
    const words = () => p.all("p").map((x) => x.textContent);
    expect(words()).toEqual(["1 of 3 lines does not read as a SMILES."]);
    await type("C1CC(");
    expect(ticks()).toEqual([true, false, true]);
    await type(" C1CC1 ");
    expect([p.button("Place")!.textContent, ticks(), words()]).toEqual(["Place 3", [true, true, true], []]);
    // (its tick taken away stays so while it reads, and it is no line of words again)
    await p.tick(1);
    await type("C1CCC1");
    expect([ticks(), field().length]).toEqual([[true, false, true], 1]);
    await p.tick(1);
    await p.press("Place");
    await p.placed();
    expect(p.held()).toEqual([["C2H6O", "ethanol"], ["C4H8", "ring"], ["C2H7N", "ethylamine"]]);
  });

  it("says in an empty name's field that a name goes there, and sets the formulas' counts low", async () => {
    const p = await page();
    await p.paste("CC(=O)[O-].[Na+]\nCCN ethylamine\n[O-]C(=O)C(=O)[O-]");
    expect(p.all("input").map((i) => [propsOf(i).value, propsOf(i).placeholder])).toEqual([["", "Name"], ["ethylamine", "Name"], ["", "Name"]]);
    // (each run of a formula: its letters, or a count below the line, or its charge above it)
    const runs = (p.all("span") as (FakeNode & { style?: { top?: string } })[]).flatMap((s) => (s.all("span").length || !/^\d+\u2212?$/.test(s.textContent) ? [] : [s.textContent]));
    expect(runs).toEqual(["2", "3", "2", "2", "7", "2", "4", "2\u2212"]);
  });

  it("has the focus on Place as it opens", async () => {
    const focus = vi.spyOn(FakeNode.prototype, "focus");
    const p = await page();
    await p.paste("CCO\nCCN");
    expect(focus.mock.contexts.map((el) => (el as FakeNode).textContent)).toEqual(["Place 2"]);
    focus.mockRestore();
  });

  it("draws only the rows in view of a long list, and ticks and counts them all", async () => {
    const p = await page();
    await p.paste(Array.from({ length: 600 }, (_, i) => `CCO ethanol ${i + 1}`).join("\n"));
    expect(p.button("Place")!.textContent).toBe("Place 600");
    expect(p.all("input").length).toBeLessThan(60);
    const list = p.all("ul")[0];
    await act(async () => propsOf(list).onScroll!({ currentTarget: { scrollTop: 48 * 400, clientHeight: 400 } }));
    expect(p.all("input").map((i) => propsOf(i).value)).toContain("ethanol 401");
    expect(p.all("input").map((i) => propsOf(i).value)).not.toContain("ethanol 1");
  });
});
