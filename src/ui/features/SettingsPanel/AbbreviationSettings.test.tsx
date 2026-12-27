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
import { circledRuns, labelRuns } from "../../../lib/chem/abbreviations";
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
  return { ...m, labelRuns: vi.fn(m.labelRuns), circledRuns: vi.fn(m.circledRuns) };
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
    // (a formula is set by the one, a label, its charge in a circle, by the other)
    const set = () => vi.mocked(labelRuns).mock.calls.length + vi.mocked(circledRuns).mock.calls.length;
    const made = set();
    expect(made).toBeGreaterThan(300);
    await act(async () => again());
    expect(at.all("div")[0].getAttribute("data-n")).toBe("1");
    expect(set()).toBe(made);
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
    // (Meno's own looked through for what none of them is, so that what is pressed is not each time drawn with all of them; the templates here have it in their names, and so stay)
    await act(async () => props(at.all("input").find((i) => i.getAttribute("type") === "search" || i.getAttribute("placeholder") === "Find a label, name or SMILES")!).onChange({ target: { value: "qqqq" } }));
    // (its card, by the name on it; and what is pressed in it)
    const card = (name: string) => at.all("article").find((a) => a.all("div").some((d) => d.getAttribute("title") === name));
    const press = (name: string, button: string) => act(async () => props(card(name)!.all("button").find((b) => b.textContent === button)!).onClick());
    const form = () => at.all("form")[0] as FakeNode | undefined;
    const type = (text: string) => act(async () => props(form()!.all("input")[0]).onChange({ target: { value: text } }));
    const send = () => act(async () => props(form()!).onSubmit({ preventDefault() {} }));
    const find = (text: string) => act(async () => props(at.all("input")[0]).onChange({ target: { value: text } }));
    return { at, card, press, form, type, send, find };
  }
  const headed = (at: FakeNode) => at.all("h4").some((h) => h.textContent === "Templates");
  const names = () => useAppSettings.getState().templates.map((t) => t.name);

  it("stand beside the user's abbreviations, each with its picture's box, name and formula - and no heading where there are none", async () => {
    expect(headed((await opened()).at)).toBe(false);
    useAppSettings.setState({ abbreviations: [{ label: "Pyz", smiles: "*c1cnccn1", name: "pyrazinyl" }], templates: [template("t-1", "qqqq methanol")] });
    const p = await opened();
    expect(headed(p.at)).toBe(true);
    expect(p.card("qqqq methanol")!.childNodes[0].className).toBe(BOX);
    expect(p.card("qqqq methanol")!.textContent).toContain("CH4O");
    expect(p.at.textContent).not.toContain("None yet.");
  });

  it("are renamed where they stand - not to what means something already, said so - and Escape leaves the name", async () => {
    useAppSettings.setState({ templates: [template("t-1", "qqqq one"), template("t-2", "qqqq two")] });
    const p = await opened();
    await p.press("qqqq one", "Rename");
    await p.type("Qqqq Two");
    expect(p.form()!.textContent).toContain("qqqq two is already one of your templates.");
    await p.send();
    expect(names()).toEqual(["qqqq one", "qqqq two"]);
    await p.type("Ph");
    expect(p.form()!.textContent).toContain("Ph already means phenyl.");
    let kept = false;
    await act(async () => props(p.form()!).onKeyDown({ key: "Escape", stopPropagation: () => void (kept = true) }));
    expect([kept, p.form(), names()]).toEqual([true, undefined, ["qqqq one", "qqqq two"]]);
    await p.press("qqqq one", "Rename");
    await p.type("qqqq three");
    await p.send();
    expect([p.form(), names()]).toEqual([undefined, ["qqqq three", "qqqq two"]]);
  });

  it("are taken out, and one whose drawing is in a form not known here is kept and shown so, and taken out too", async () => {
    const later = { ...drawing, version: 9999 };
    useAppSettings.setState({ templates: [template("t-1", "qqqq one"), template("t-2", "qqqq later", later)] });
    const p = await opened();
    expect(p.card("qqqq later")!.textContent).toContain("This version of Meno cannot read this drawing.");
    await p.press("qqqq one", "Remove");
    expect(useAppSettings.getState().templates).toEqual([template("t-2", "qqqq later", later)]);
    await p.press("qqqq later", "Remove");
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

  it("are found by their names with the user's abbreviations, the one being renamed there as long as it is, and shown once named what the search does not find", async () => {
    useAppSettings.setState({ abbreviations: [{ label: "Pyz", smiles: "*c1cnccn1", name: "pyrazinyl" }], templates: [template("t-1", "qqqq one"), template("t-2", "qqqq two")] });
    const p = await opened();
    const there = () => ["qqqq one", "qqqq two"].filter((name) => p.card(name));
    expect(there()).toEqual(["qqqq one", "qqqq two"]);
    await p.find(" QQQQ T");
    expect(there()).toEqual(["qqqq two"]);
    expect(p.at.textContent).not.toContain("Nothing of yours matches.");
    // (none of either kind: said, and no heading over nothing)
    await p.find("qqqq three");
    expect([there(), headed(p.at)]).toEqual([[], false]);
    expect(p.at.textContent).toContain("Nothing of yours matches.");
    await p.find("qqqq two");
    await p.press("qqqq two", "Rename");
    await p.find("qqqq one");
    expect([there(), p.at.all("form").length]).toEqual([["qqqq one"], 1]);
    await p.type("qqqq four");
    await p.send();
    expect([p.at.all("form").length, !!p.card("qqqq one"), !!p.card("qqqq four")]).toEqual([0, true, true]);
    expect(p.at.textContent).toContain("Pyz");
  });
});

describe("the Dictionary's search", () => {
  const PYZ = { label: "Pyz", also: ["pyraz"], smiles: "*c1cnccn1", name: "pyrazinyl" };
  const THQ = { label: "Thq", smiles: "*N1CCCc2ccccc12", name: "tetrahydroquinolinyl" };
  /** What React was given for an element: its handlers are called as the page calls them. */
  const given = (el: object) => (el as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find((k) => k.startsWith("__reactProps"))!];
  async function open() {
    useAppSettings.setState({ abbreviations: [PYZ, THQ] });
    const at = container();
    const root = createRoot(at as unknown as Element);
    roots.push(root);
    await act(async () => root.render(<AbbreviationSettings />));
    const find = (text: string) => act(async () => given(at.all("input")[0]).onChange({ target: { value: text } }));
    const labels = () => at.all("article").map((e) => e.all("span")[0].textContent);
    const press = (name: string, n = 0) => act(async () => given(at.all("button").filter((b) => b.textContent === name)[n]).onClick({}));
    return { at, find, labels, press };
  }

  it("narrows the user's own as Meno's: by label, another way it is written, name and SMILES, capitals or not", async () => {
    const { at, find, labels } = await open();
    expect(labels().slice(0, 2)).toEqual(["Pyz", "Thq"]);
    for (const text of ["pyz", "PYRAZ", " pyrazinyl ", "c1cnccn1"]) {
      await find(text);
      expect(labels(), text).toContain("Pyz");
      expect(labels(), text).not.toContain("Thq");
    }
    await find("tetrahydroquinolinyl");
    expect(labels()).toEqual(["Thq"]);
    expect(at.textContent).toContain("Nothing of Meno's matches.");
    // (Meno's found, none of one's own: said, not left to look as if there were none)
    await find("XPhos");
    expect(labels()).toContain("XPhos");
    expect(labels()).not.toContain("Pyz");
    expect(at.textContent).toContain("Nothing of yours matches.");
    expect(at.textContent).not.toContain("None yet.");
    await find("");
    expect(labels().slice(0, 2)).toEqual(["Pyz", "Thq"]);
    expect(at.textContent).not.toContain("matches.");
    // (7 s on a machine at some ten times its load, where it was written)
  }, 30_000);

  it("keeps the one being changed while it is, and shows it once saved though the search does not find it", async () => {
    const { at, find, labels, press } = await open();
    await find("pyrazinyl");
    await press("Change");
    await find("tetrahydroquinolinyl");
    expect(at.all("form")).toHaveLength(1);
    expect(labels()).toEqual(["Thq"]);
    await act(async () => given(at.all("form")[0]).onSubmit({ preventDefault: () => {} }));
    expect(at.all("form")).toHaveLength(0);
    expect(labels().slice(0, 2)).toEqual(["Pyz", "Thq"]);
  }, 30_000);
});
