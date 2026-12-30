/** Whether a page is seen, as its shell says it (./pageSeen), and that what it is given till then is drawn where it is at once: through the real layout of a drawing. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import { mountedOn } from "./pageMounted.fixture";
import { PageSeenContext, usePageShown } from "./pageSeen";

let mounted: Awaited<ReturnType<typeof mountedOn>> | null = null;
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  vi.unstubAllGlobals();
});

/** A page as a shell mounts it: `at` says how it stands now, and is told what of it is seen and drawn. */
type Stood = { wholeDrawn?: () => void; shown: boolean; seen?: () => boolean; drawn?: () => void; layout?: DrawnLayout };

function Page({ at }: { at: Stood }) {
  const { seen, drawn } = usePageShown(at.wholeDrawn, at.shown);
  useEffect(() => void Object.assign(at, { seen, drawn }));
  return (
    <PageSeenContext.Provider value={seen}>
      <DrawnLayoutProvider>
        <Layout at={at} />
      </DrawnLayoutProvider>
    </PageSeenContext.Provider>
  );
}
function Layout({ at }: { at: Stood }) {
  at.layout = useDrawnLayout();
  return null;
}

const ETHANE = { atoms: [{ id: 1, el: "C", x: 0, y: 0 }, { id: 2, el: "C", x: 1.5, y: 0 }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] };
const page = async (at: Stood) => {
  mounted = await mountedOn(() => <Page at={at} />);
  return mounted;
};
/** Ethane put down on it, its first carbon moved, and all of it taken off, each a step seen as it is drawn at its first frame. */
async function changed(at: Stood) {
  const { does, frame, store, again } = mounted!;
  const drawnAt = () => at.layout!.atoms.map((a) => a.x);
  await does(() => void store.getState().pasteModel(ETHANE as never, "add structure"));
  await again();
  await frame();
  const growing = at.layout!.growing?.size ?? 0;
  for (let i = 0; i < 60; i++) await frame();
  const ids = store.getState().model.atoms.map((a) => a.id);
  await does(() => void store.getState().moveAtoms(ids.map((id, i) => ({ id, x: 6 + 1.5 * i, y: 3 })), "move"));
  await frame();
  const moved = drawnAt()[0] === 6;
  for (let i = 0; i < 60; i++) await frame();
  await does(() => {
    store.getState().selectAll();
    store.getState().deleteSelection();
  });
  await frame();
  return { growing, moved, leaving: at.layout!.leaving?.size ?? 0 };
}

describe("a page its shell keeps out of sight till it is whole", () => {
  it("is seen from when that was told, as long as it is in front or seen beside it, and not once it is put by", async () => {
    let told = 0;
    const at: Stood = { wholeDrawn: () => told++, shown: true };
    const { again } = await page(at);
    expect(at.seen!()).toBe(false);
    at.drawn!();
    expect([told, at.seen!()]).toEqual([1, true]);
    await again();
    expect(at.seen!()).toBe(true);
    at.shown = false;
    await again();
    expect(at.seen!()).toBe(false);
    at.shown = true;
    await again();
    expect(at.seen!()).toBe(false);
  });

  it("is seen from the start where no shell asks: the app's", async () => {
    const at: Stood = { shown: false };
    await page(at);
    expect([at.seen!(), at.drawn]).toEqual([true, undefined]);
  });

  it("draws what it is given at once, where a page that is seen draws it coming, moving and going", async () => {
    const hidden: Stood = { wholeDrawn: () => undefined, shown: true };
    await page(hidden);
    expect(await changed(hidden)).toEqual({ growing: 0, moved: true, leaving: 0 });
    await mounted!.unmount();
    const app: Stood = { shown: true };
    await page(app);
    expect(await changed(app)).toEqual({ growing: 2, moved: false, leaving: 2 });
  });
});
