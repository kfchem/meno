/**
 * Settings › Dictionary as it opens (./AbbreviationSettings): putting the
 * page together draws no picture - the user's own included, each kept as
 * Meno's are (abbreviations/AbbreviationPicture) - and every entry has its
 * picture's box, of its size, from the first; Settings' tab coming back to
 * the front, the page around it made again, leaves its entries as they were
 * (mounted into a stand-in document, src/test/fakeDom).
 */
import { container } from "../../../test/fakeDom";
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
  useAppSettings.setState({ abbreviations: [] });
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
