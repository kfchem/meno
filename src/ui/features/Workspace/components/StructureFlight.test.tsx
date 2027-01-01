/** A structure carried out of a PDF is drawn in the page itself: as an image of its own it would have none of the page's typefaces, and its letters would change as it lands. */
import { container, type FakeNode } from "../../../../test/fakeDom";
import { expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createWorkspaceDocument } from "../document";
import { EditorProvider, storeOf } from "../store";
import StructureFlight from "./StructureFlight";

// (the page's clock, which the bare window of the tests has none of)
Object.assign(window, { setTimeout, clearTimeout });

const all = (n: FakeNode): FakeNode[] => [n, ...n.childNodes.flatMap(all)];

it("it flies in the page's typefaces, as large as its place, and its drawing is put in once however it moves", async () => {
  const at = container();
  const root = createRoot(at as unknown as Element);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 12" width="90.5" height="120"><rect width="4" height="5"/><text font-family="'IBM Plex Sans'">Cl</text></svg>`;
  const from = { left: 10, top: 20, width: 90, height: 120 };
  const flight = { svg, w: 9, h: 12, start: 1, from, grab: { x: 20, y: 30 }, now: { x: 20, y: 30, over: false } };
  await act(async () => root.render(<EditorProvider tabId="t" document={doc}><StructureFlight /></EditorProvider>));
  expect(all(at).some((n) => n.innerHTML.startsWith("<svg"))).toBe(false);
  for (const x of [20, 40, 60]) await act(async () => store.setState({ pdfStructureFlight: { ...flight, now: { ...flight.now, x } } as never }));
  const put = all(at).filter((n) => n.innerHTML.startsWith("<svg"));
  expect(put).toHaveLength(1);
  expect(put[0].innerHTML).toContain(`<text font-family="'IBM Plex Sans'">Cl</text>`);
  expect(put[0].innerHTML).toMatch(/^<svg[^>]* viewBox="0 0 9 12" width="100%" height="100%" style="display:block"><rect width="4" height="5"/);
  expect(all(at).some((n) => n.tagName === "IMG")).toBe(false);
  await act(async () => root.unmount());
});
