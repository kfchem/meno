/** The small drawing in a name's row stands in the page itself: as an image of its own it would have none of the page's typefaces, and its labels would be in another. */
import { container, type FakeNode } from "../../../../test/fakeDom";
import { expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import NamePicture from "./NamePicture";

const all = (n: FakeNode): FakeNode[] => [n, ...n.childNodes.flatMap(all)];

it("a name's compound is drawn in the page, in the page's typefaces, no larger than its room", async () => {
  const at = container();
  const root = createRoot(at as unknown as Element);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="90.5" height="120"><text font-family="'IBM Plex Sans'">Cl</text></svg>`;
  const pictured = () => Promise.resolve(svg);
  await act(async () => root.render(<NamePicture smiles="CCl" pictured={pictured} />));
  const put = all(at).map((n) => n.innerHTML).filter((m) => m.startsWith("<svg"));
  expect(put).toHaveLength(1);
  expect(put[0]).toContain("<text font-family=\"'IBM Plex Sans'\">Cl</text>");
  expect(put[0]).toContain("max-width:100%;max-height:100%");
  expect(all(at).some((n) => n.tagName === "IMG")).toBe(false);
  await act(async () => root.unmount());
});
