/** A grid's surface asked of its worker (surfaces, surfaceWorker): the page hands the grid's text over unread, once, and the worker reads it and gives the surface a picture works out here. */
import { afterEach, expect, it, vi } from "vitest";
import { floatsText, type Grid } from "../../../../lib/calc/results";
import type { Vec3 } from "./isosurface";

const read = vi.hoisted(() => ({ on: "page", by: [] as string[] }));
vi.mock("../../../../lib/calc/results", async (whole) => {
  const real = await whole<typeof import("../../../../lib/calc/results")>();
  return { ...real, floatsOf: (t: string) => (read.by.push(read.on), real.floatsOf(t)) };
});
afterEach(() => vi.unstubAllGlobals());

const grid = (f: (x: number, y: number, z: number) => number, signed?: true): Grid => {
  const v: number[] = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 6; k++) v.push(f(i - 2.5, j - 2.5, k - 2.5));
  return { origin: [-2.5, -2.5, -2.5], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], counts: [6, 6, 6], values: floatsText(Float32Array.from(v)), ...(signed ? { signed } : {}) };
};

it("hands over the text and reads nothing on the page; the worker's surface is a picture's", async () => {
  // (the worker's own code, answering in a turn of its own; what goes between them copied, as between threads)
  const page = { onmessage: null as ((e: { data: unknown }) => void) | null };
  const thread = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (d: unknown) => page.onmessage?.({ data: structuredClone(d) }) };
  vi.stubGlobal("self", thread);
  await import("./surfaceWorker");
  const sent: Record<string, unknown>[] = [];
  vi.stubGlobal("Worker", class {
    set onmessage(f: (e: { data: unknown }) => void) { page.onmessage = f; }
    postMessage(d: Record<string, unknown>) {
      sent.push(d);
      const data = structuredClone(d);
      queueMicrotask(() => {
        read.on = "worker";
        thread.onmessage!({ data });
        read.on = "page";
      });
    }
    terminate() {}
  });
  const { placedGrid, surfaceNow, surfaceOf, surfaceSeen } = await import("./surfaces");
  const orbital = grid((x, y, z) => x * Math.exp(-(x * x + y * y + z * z) / 4), true);
  const density = grid((x, y, z) => Math.exp(-(x * x + y * y + z * z) / 4));
  const about: Vec3 = [0.1, 0.2, 0.3];
  const lobes = await surfaceOf(orbital, about, 0.3);
  const colour = { grid: orbital, from: -1, to: 1 };
  const coloured = await surfaceOf(density, about, 0.4, colour);
  await surfaceOf(density, about, 0.5, colour);
  expect(read.by).toEqual(["worker", "worker"]);
  expect((sent[0].sent as { data: { text: string } }[])[0].data.text).toBe(orbital.values);
  expect(sent[2].sent).toBeUndefined();
  expect(lobes.plus.positions.length).toBeGreaterThan(0);
  expect(lobes).toMatchObject(surfaceNow(orbital, about, 0.3));
  expect(coloured.plus.colours!.length).toBe(coloured.plus.positions.length);
  expect(coloured).toMatchObject(surfaceNow(density, about, 0.4, colour));
  // on its way from one to the other: the grids the worker has, by their ids; sent again where it has let them go
  const seen = { was: { grid: placedGrid(orbital, about), iso: 0.3, signed: true }, is: { grid: placedGrid(density, about), iso: 0.4, signed: false }, e: 0.5 };
  const pair = { plus: [1, 0, 0] as Vec3, minus: [0, 0, 1] as Vec3 };
  const between = (await surfaceSeen(seen, pair, [0, 0, -1]))!;
  expect(sent[3].sent).toBeUndefined();
  expect(between.index.length).toBeGreaterThan(0);
  expect(Array.from(between.colours.slice(0, 3))).toEqual([1, 0, 0]);
  for (let k = 0; k < 5; k++) await surfaceOf(grid((x) => x - k), about, 0.4);
  const asked = sent.length;
  expect(await surfaceSeen(seen, pair, [0, 0, -1])).toEqual(between);
  expect(sent.slice(asked).map((q) => (q.sent as unknown[] | undefined)?.length ?? 0)).toEqual([0, 2]);
});
