/** Settings, Conversations: the outside session's command copied says so on its button for a moment (docs/CONVERSATIONS.md). */
import { container, FakeNode } from "../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../lib/clipboard";
import { OutsideRows } from "./ConversationSettings";

vi.mock("../../../lib/clipboard", () => ({ writeClipboard: vi.fn(async () => {}) }));
vi.mock("../Workspace/conversation/outside", async (real) => ({ ...(await real<object>()), commandToCopy: async () => "the command" }));

let root: Root;
let host: FakeNode;
beforeEach(() => {
  vi.useFakeTimers();
  host = container();
  vi.stubGlobal("HTMLElement", class {});
  Object.defineProperty(FakeNode.prototype, "children", { configurable: true, get: () => [] });
  root = createRoot(host as unknown as Element);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (FakeNode.prototype as { children?: unknown }).children;
});

const all = (n: FakeNode): FakeNode[] => [n, ...n.childNodes.flatMap(all)];
const read = (n: FakeNode): string => (n.attributes["aria-hidden"] === "true" ? "" : n.nodeType === 3 ? (n.nodeValue ?? "") : n.childNodes.length ? n.childNodes.map(read).join("") : (n.textContent ?? ""));
const button = () => all(host).find((n) => n.nodeName === "BUTTON")!;
const press = () => act(async () => (Object.entries(button()).find(([k]) => k.startsWith("__reactProps$"))![1] as { onClick: () => void }).onClick());
const mount = () => act(async () => root.render(<OutsideRows plugin={{ id: "x", name: "X", profile: "plugin-x" } as never} />));

it("says Copied on the button for a moment, and then what it does again", async () => {
  await mount();
  expect(read(button())).toBe("Copy the command");
  await press();
  expect(writeClipboard).toHaveBeenCalledWith([{ flavor: "text", text: "the command" }]);
  expect(read(button())).toBe("Copied");
  await act(async () => void vi.advanceTimersByTime(2000));
  expect(read(button())).toBe("Copy the command");
});

it("says Copied after a first download too, however long it took: once the line is on the clipboard", async () => {
  let written!: () => void;
  vi.mocked(writeClipboard).mockImplementationOnce(() => new Promise<never>((done) => (written = done as () => void)));
  await mount();
  await press();
  await act(async () => void vi.advanceTimersByTime(60000));
  expect(read(button())).toBe("Copy the command");
  await act(async () => written());
  expect(read(button())).toBe("Copied");
  await act(async () => void vi.advanceTimersByTime(1900));
  expect(read(button())).toBe("Copied");
});

it("says nothing of the kind where the copy failed: why, under it", async () => {
  vi.mocked(writeClipboard).mockRejectedValueOnce(new Error("no clipboard"));
  await mount();
  await press();
  expect(read(button())).toBe("Copy the command");
  expect(read(host)).toContain("no clipboard");
});
