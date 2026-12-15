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
