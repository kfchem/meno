/** What is drawn over the canvas as HTML knows the page it is on, though drei draws it with a React root of its own, which has none of the contexts round it. */
import { container, type FakeNode } from "../../../../test/fakeDom";
import { act, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Page, PageContext, usePage } from "../../../page";
import PageHtml from "./PageHtml";

const own = vi.hoisted(() => ({ root: null as null | { render: (what: ReactNode) => void } }));
vi.mock("@react-three/drei", () => ({
  Html: ({ children }: { children: ReactNode }) => {
    useEffect(() => own.root!.render(children));
    return null;
  },
}));
vi.mock("@react-three/fiber", () => ({ useThree: (pick: (s: unknown) => unknown) => pick({ events: { connected: {} } }) }));

it("is told its page again in the root it is drawn with", async () => {
  own.root = createRoot(container() as unknown as Element);
  const seen: Page[] = [];
  const Reads = () => {
    seen.push(usePage());
    return null;
  };
  const page = new Page();
  await act(async () =>
    createRoot(container() as FakeNode as unknown as Element).render(
      <PageContext.Provider value={page}>
        <PageHtml>
          <Reads />
        </PageHtml>
      </PageContext.Provider>,
    ),
  );
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every((p) => p === page)).toBe(true);
});
