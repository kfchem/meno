/**
 * Settings › Dictionary as it opens (./AbbreviationSettings): putting the
 * page together draws no picture - the user's own included, each kept as
 * Meno's are (abbreviations/AbbreviationPicture) - and every entry has its
 * picture's box, of its size, from the first; Settings' tab coming back to
 * the front, the page around it made again, leaves its entries as they were
 * (mounted into a stand-in document, src/test/fakeDom).
 */
import { container, type FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { labelRuns } from "../../../lib/chem/abbreviations";
import { useAppSettings } from "../../../lib/settings/appSettings";
import AbbreviationSettings from "./AbbreviationSettings";

const drawn = vi.hoisted(() => ({ count: 0 }));
vi.mock("../Workspace/fileActions", () => ({
  drawingSvg: () => {
    drawn.count++;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>`;
  },
}));
vi.mock("../../../lib/chem/abbreviations", async (original) => {
  const m = await original<typeof import("../../../lib/chem/abbreviations")>();
  return { ...m, labelRuns: vi.fn(m.labelRuns) };
});

const BOX = "flex h-32 items-center justify-center border-b border-gh-line p-2";
const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  useAppSettings.setState({ abbreviations: [], templates: [] });
  drawn.count = 0;
});

describe("the Dictionary as it opens", () => {
  it("draws nothing while it is put together, the user's own entries as Meno's, each in a box of its size", async () => {
    useAppSettings.setState({ abbreviations: [{ label: "Pyz", smiles: "*c1cnccn1", name: "pyrazinyl" }] });
    const at = container();
    const root = createRoot(at as unknown as Element);
    roots.push(root);
    await act(async () => root.render(<AbbreviationSettings />));
    expect(drawn.count).toBe(0);
    const entries = at.all("article");
    expect(entries.length).toBeGreaterThan(300);
    expect(entries.map((e) => e.childNodes[0].className).every((c) => c === BOX)).toBe(true);
    expect(entries[0].textContent).toContain("pyrazinyl");
  });

  it("is not made again when what is around it is: Settings' tab back in front", async () => {
    let again = () => {};
    function Around() {
      const [n, setN] = useState(0);
      again = () => setN(n + 1);
      return (
        <div data-n={n}>
          <AbbreviationSettings />
        </div>
      );
    }
    const at = container();
    const root = createRoot(at as unknown as Element);
    roots.push(root);
    await act(async () => root.render(<Around />));
    const made = vi.mocked(labelRuns).mock.calls.length;
    expect(made).toBeGreaterThan(300);
    await act(async () => again());
    expect(at.all("div")[0].getAttribute("data-n")).toBe("1");
    expect(vi.mocked(labelRuns).mock.calls.length).toBe(made);
  });
});

// (each opens the whole Dictionary, which takes seconds where the machine is busy)
describe("the templates in the Dictionary", { timeout: 60_000 }, () => {
  const drawing = { format: "meno-structure", version: 1, atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.5, y: 0, el: "O" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] };
  const template = (id: string, name: string, of: Record<string, unknown> = drawing) => ({ id, name, saved: 0, drawing: of });
  /** What React gave an element. */
  const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as { onClick: () => void; onChange: (e: unknown) => void; onSubmit: (e: unknown) => void; onKeyDown: (e: unknown) => void; disabled?: boolean };
  async function opened() {
    const at = container();
    const root = createRoot(at as unknown as Element);
    roots.push(root);
    await act(async () => root.render(<AbbreviationSettings />));
    // (Meno's own looked through for what none of them is, so that what is pressed is not each time drawn with all of them; the user's own stay)
    await act(async () => props(at.all("input").find((i) => i.getAttribute("type") === "search" || i.getAttribute("placeholder") === "Find a label, name or SMILES")!).onChange({ target: { value: "qqqq" } }));
    // (its card, by the name on it; and what is pressed in it)
    const card = (name: string) => at.all("article").find((a) => a.all("div").some((d) => d.getAttribute("title") === name));
    const press = (name: string, button: string) => act(async () => props(card(name)!.all("button").find((b) => b.textContent === button)!).onClick());
    const form = () => at.all("form")[0] as FakeNode | undefined;
    const type = (text: string) => act(async () => props(form()!.all("input")[0]).onChange({ target: { value: text } }));
    const send = () => act(async () => props(form()!).onSubmit({ preventDefault() {} }));
    return { at, card, press, form, type, send };
  }
  const headed = (at: FakeNode) => at.all("h4").some((h) => h.textContent === "Templates");
  const names = () => useAppSettings.getState().templates.map((t) => t.name);

  it("stand beside the user's abbreviations, each with its picture's box, name and formula - and no heading where there are none", async () => {
    expect(headed((await opened()).at)).toBe(false);
    useAppSettings.setState({ abbreviations: [{ label: "Pyz", smiles: "*c1cnccn1", name: "pyrazinyl" }], templates: [template("t-1", "methanol, mine")] });
    const p = await opened();
    expect(headed(p.at)).toBe(true);
    expect(p.card("methanol, mine")!.childNodes[0].className).toBe(BOX);
    expect(p.card("methanol, mine")!.textContent).toContain("CH4O");
    expect(p.at.textContent).not.toContain("None yet.");
  });

  it("are renamed where they stand - not to what means something already, said so - and Escape leaves the name", async () => {
    useAppSettings.setState({ templates: [template("t-1", "one"), template("t-2", "two")] });
    const p = await opened();
    await p.press("one", "Rename");
    await p.type("Two");
    expect(p.form()!.textContent).toContain("two is already one of your templates.");
    await p.send();
    expect(names()).toEqual(["one", "two"]);
    await p.type("Ph");
    expect(p.form()!.textContent).toContain("Ph already means phenyl.");
    let kept = false;
    await act(async () => props(p.form()!).onKeyDown({ key: "Escape", stopPropagation: () => void (kept = true) }));
    expect([kept, p.form(), names()]).toEqual([true, undefined, ["one", "two"]]);
    await p.press("one", "Rename");
    await p.type("three");
    await p.send();
    expect([p.form(), names()]).toEqual([undefined, ["three", "two"]]);
  });

  it("are taken out, and one whose drawing is in a form not known here is kept and shown so, and taken out too", async () => {
    const later = { ...drawing, version: 9999 };
    useAppSettings.setState({ templates: [template("t-1", "one"), template("t-2", "later", later)] });
    const p = await opened();
    expect(p.card("later")!.textContent).toContain("This version of Meno cannot read this drawing.");
    await p.press("one", "Remove");
    expect(useAppSettings.getState().templates).toEqual([template("t-2", "later", later)]);
    await p.press("later", "Remove");
    expect(names()).toEqual([]);
    expect(headed(p.at)).toBe(false);
  });

  it("keep their names from the user's abbreviations: a label that is a template's name is not taken", async () => {
    useAppSettings.setState({ templates: [template("t-1", "Tax")] });
    const p = await opened();
    await act(async () => props(p.at.all("button").find((b) => b.textContent.includes("Add"))!).onClick());
    const label = p.at.all("input").find((i) => i.getAttribute("placeholder") === "e.g. Npe")!;
    await act(async () => props(label).onChange({ target: { value: "Tax" } }));
    expect(p.at.textContent).toContain("Tax is already one of your templates.");
  });
});
