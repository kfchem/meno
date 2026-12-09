import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { letDropSaidGo } from "./dropSaid";

// A drop's refusal in the line for the chemistry goes by itself, as Meno's other short notes do, and at the next gesture.

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

const STAYS = 2600;

describe("a drop's refusal goes", () => {
  it("by itself, once the time is up and not before", () => {
    const store = page();
    const goes = vi.fn();
    letDropSaidGo(store, goes, STAYS);
    vi.advanceTimersByTime(STAYS - 1);
    expect(goes).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(goes).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(goes).toHaveBeenCalledTimes(1);
  });

  it("at the next gesture, not at the drag that was refused, which is under way as it is said", () => {
    const store = page();
    // (the refused drag is under way when its refusal is said)
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: true } });
    const goes = vi.fn();
    const stop = letDropSaidGo(store, goes, STAYS);
    expect(goes).not.toHaveBeenCalled();
    // (the refused drag ends; the next begins)
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: false } });
    expect(goes).not.toHaveBeenCalled();
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: true } });
    expect(goes).toHaveBeenCalledTimes(1);
    stop();
  });

  it("and the page's wait is over once it has gone", () => {
    const store = page();
    const goes = vi.fn();
    letDropSaidGo(store, goes, STAYS);
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: true } });
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: false } });
    store.setState({ moveDrag: { ...store.getState().moveDrag, active: true } });
    vi.advanceTimersByTime(STAYS * 2);
    expect(goes).toHaveBeenCalledTimes(1);
  });
});
