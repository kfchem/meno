/**
 * *Save as template...*'s panel (./SaveTemplatePanel), mounted into a stand-in document (src/test/fakeDom), its field typed in and its
 * form sent as React's own handlers have them: what it shows, what it lets be saved, and what is kept.
 */
import { container, type FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useAppSettings } from "../../../lib/settings/appSettings";
import SaveTemplatePanel from "./SaveTemplatePanel";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, EditorProvider, storeOf } from "./store";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { templateDrawing, templateSelected } from "./utils/templates";

const pictures = vi.hoisted(() => ({ atoms: [] as number[] }));
vi.mock("./fileActions", async (original) => ({
  ...(await original<typeof import("./fileActions")>()),
  drawingSvg: (model: { atoms: unknown[] }) => {
    pictures.atoms.push(model.atoms.length);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>`;
  },
}));

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  useAppSettings.setState({ templates: [], abbreviations: [] });
  pictures.atoms.length = 0;
});

/** What React gave an element: its handlers, and what it holds. */
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Record<string, never> & { onChange: (e: unknown) => void; onSubmit: (e: unknown) => void; disabled?: boolean };

/** Cyclohexane on a page of its own, selected, with the panel open on it. */
async function opened(more = false) {
  let closed = 0;
  const page = createWorkspaceDocument();
  const store = storeOf(page);
  connectStoreToDocument(store, page);
  store.getState().pasteModel(drawnFromSmiles("C1CCCCC1"));
  const { of } = templateSelected(store.getState());
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () =>
    root.render(
      <EditorProvider tabId="template-panel-test" document={page}>
        <SaveTemplatePanel of={of} more={more} onClose={() => closed++} />
      </EditorProvider>,
    ),
  );
  const save = () => at.all("button").find((b) => b.textContent === "Save")!;
  return {
    at,
    store,
    closed: () => closed,
    type: (text: string) => act(async () => props(at.all("input")[0]).onChange({ target: { value: text } })),
    send: () => act(async () => props(at.all("form")[0]).onSubmit({ preventDefault() {} })),
    saveable: () => !props(save()).disabled,
  };
}

describe("the Save as template panel", () => {
  it("shows the drawing, and saves it by the name typed: nothing before there is one, and closed when it is done", async () => {
    const p = await opened();
    expect(pictures.atoms[pictures.atoms.length - 1]).toBe(6);
    expect(p.saveable()).toBe(false);
    await p.send();
    expect(useAppSettings.getState().templates).toEqual([]);
    await p.type("  my ring ");
    expect(p.saveable()).toBe(true);
    await p.send();
    expect(p.closed()).toBe(1);
    const [t, ...others] = useAppSettings.getState().templates;
    expect(others).toEqual([]);
    expect(t.name).toBe("my ring");
    expect(templateDrawing(t)?.atoms).toHaveLength(6);
  });

  it("says why a name cannot be given, and does not save by it", async () => {
    const p = await opened();
    await p.type("Ph");
    expect(p.at.textContent).toContain("Ph already means phenyl.");
    expect(p.saveable()).toBe(false);
    await p.send();
    expect(useAppSettings.getState().templates).toEqual([]);
    expect(p.closed()).toBe(0);
  });

  it("says what is not kept only where more than the drawing is selected", async () => {
    const said = "Only the drawing is kept, not what else is selected.";
    expect((await opened(true)).at.textContent).toContain(said);
    expect((await opened()).at.textContent).not.toContain(said);
  });

  it("follows the drawing while it is open - moved, it is kept as it is then - and closes where an atom of it goes", async () => {
    const p = await opened();
    const first = p.store.getState().model.atoms[0];
    await act(async () => p.store.getState().colourParts({ atoms: [first.id], bonds: [] }, "color", "#cd4560"));
    await p.type("ring");
    await p.send();
    expect(templateDrawing(useAppSettings.getState().templates[0])!.atoms[0].color).toBe("#cd4560");
    const q = await opened();
    await act(async () => {
      const st = q.store.getState();
      st.setSel({ atoms: new Set([st.model.atoms[0].id]), bonds: new Set() });
      q.store.getState().deleteSelection();
    });
    expect(q.closed()).toBeGreaterThan(0);
  });

  it("names its close button by what it closes, as its title says", async () => {
    const p = await opened();
    expect(p.at.all("button")[0].getAttribute("aria-label")).toBe("Close Save as template");
  });
});
