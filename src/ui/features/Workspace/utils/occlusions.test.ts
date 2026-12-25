import { afterEach, expect, it, vi } from "vitest";
import { askOcclusion, occlusionKnown } from "./occlusions";
import { AGAIN_MS } from "../../../../lib/work/keptWorker";

// A molecule in 3D's occlusion asked of its worker: once, however often it is asked for, and again a while after where it did not come.

let asked = 0;
let fails = true;
class Shading {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: unknown = null;
  onmessageerror: unknown = null;
  postMessage(q: { id: number }) {
    asked++;
    const data = fails ? { id: q.id, ok: false, error: "no answer" } : { id: q.id, ok: true, atoms: new Float32Array(1), bonds: new Float32Array(1) };
    void Promise.resolve().then(() => this.onmessage?.({ data } as MessageEvent));
  }
  terminate() {}
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("is refused while it is not to be tried again, then asked anew; come, it is kept", async () => {
  vi.stubGlobal("Worker", Shading);
  const [places, radii, lines] = [new Float32Array([0, 0, 0]), new Float32Array([1]), new Float32Array(0)];
  const ask = () => askOcclusion(places, radii, lines).then(() => "came", (e: Error) => e.message);
  expect([await ask(), await ask(), asked]).toEqual(["no answer", "no answer", 1]);
  const later = Date.now() + AGAIN_MS;
  vi.spyOn(Date, "now").mockImplementation(() => later);
  fails = false;
  expect([await ask(), await ask(), asked]).toEqual(["came", "came", 2]);
  expect(occlusionKnown(places, radii, lines)).toBeDefined();
});
