import { describe, expect, it } from "vitest";
import type { Platform } from "../lib/platform";
import { none } from "../lib/platform/none";
import { crossed, plainOnly } from "./plainOnly";

const held = (storage: object) => plainOnly({ ...none, storage } as Platform).storage as unknown as Record<string, (...a: unknown[]) => unknown>;

describe("a platform held to plain data", () => {
  it("lets text, numbers, lists, records and bytes across, each a copy, a field left empty gone", () => {
    const given = { a: [1, "b", null, true], bytes: new Uint8Array([1, 2]), whole: new Uint8Array([3]).buffer, none: undefined };
    const got = crossed(given, "x") as typeof given;
    expect(got).toEqual({ a: [1, "b", null, true], bytes: new Uint8Array([1, 2]), whole: new Uint8Array([3]).buffer });
    expect("none" in got).toBe(false);
    expect(got.bytes).not.toBe(given.bytes);
  });

  it.each([["a map", new Map()], ["a set", new Set()], ["a date", new Date(0)], ["no number", NaN], ["a function", () => 1], ["an object of a class", new (class A {})()], ["an error", new Error("x")]])("refuses %s, wherever it is", (_, v) => {
    expect(() => crossed({ a: [v] }, "x")).toThrow("x.a[0] is no plain data");
  });

  it("says which call was given or answered such a thing", async () => {
    const p = held({ write: async () => undefined, read: async () => new Set() });
    expect(() => p.write("settings", new Map())).toThrow("storage.write, argument 2 is no plain data");
    await expect(p.read("settings")).rejects.toThrow("storage.read, answer is no plain data");
  });

  it("refuses an answer given at once, and gives any other a tick later", async () => {
    expect(() => held({ read: () => "now" }).read()).toThrow("storage.read answers at once");
    let came = false;
    const answer = (held({ read: async () => "later" }).read() as Promise<unknown>).then((a) => ((came = true), a));
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(came).toBe(false);
    expect(await answer).toBe("later");
  });

  it("lets a listener in, tells it plain data, and gives its end as it is", async () => {
    let tell: (x: unknown) => void = () => undefined;
    const end = () => undefined;
    const heard: unknown[] = [];
    expect(held({ watch: (f: typeof tell) => ((tell = f), end) }).watch((x: unknown) => heard.push(x))).toBe(end);
    tell({ a: 1 });
    expect(heard).toEqual([]);
    await new Promise((done) => setTimeout(done, 5));
    expect(heard).toEqual([{ a: 1 }]);
  });

  it("gives a listener's end as it is where it is promised, and no function in any other answer", async () => {
    const end = () => undefined;
    expect(await (held({ watch: async () => end }).watch(() => undefined) as Promise<unknown>)).toBe(end);
    await expect(held({ read: async () => end }).read()).rejects.toThrow("storage.read, answer is no plain data");
  });
});
