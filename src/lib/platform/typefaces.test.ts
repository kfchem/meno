import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import { plainOnly } from "../../test/plainOnly";
import type { Platform, Typefaces } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("typefaces beyond Meno's own, the platform %s,", (_, through) => {
  async function ofTheApp() {
    const { app } = await import("./app");
    return through(app()).typefaces!;
  }

  it("are the computer's in the app: listed, and a file given by its name and its cut", async () => {
    const shell = standInShell({ font_families: ["Arial", "Georgia"], font_file: new Uint8Array([1, 2, 3]).buffer });
    const own = await ofTheApp();
    expect(await own.families()).toEqual(["Arial", "Georgia"]);
    expect([...new Uint8Array((await own.file("Georgia"))!)]).toEqual([1, 2, 3]);
    await own.file("Georgia", { weight: 400, italic: true });
    expect(shell.lines).toEqual(["font_families {}", 'font_file {"family":"Georgia"}', 'font_file {"family":"Georgia","weight":400,"italic":true}']);
  });

  it("are none, one by one, where the computer refuses a file, and the list's refusal is told", async () => {
    standInShell({ font_families: () => Promise.reject(new Error("no")), font_file: () => Promise.reject(new Error("no such face")) });
    const own = await ofTheApp();
    expect(await own.file("Georgia")).toBeNull();
    await expect(own.families()).rejects.toThrow("no");
  });

  it("are listed and read through the platform alone, never past it", async () => {
    const shell = standInShell({ font_families: ["Past"], font_file: new ArrayBuffer(4) });
    const { setPlatform } = await import("./index");
    const { none } = await import("./none");
    const asked: string[] = [];
    const typefaces: Typefaces = {
      // (a name no style keeps is left out of the list: chem/styleFields)
      families: async () => ["Georgia", ""],
      file: async (family, cut) => (asked.push(JSON.stringify([family, cut])), family === "Liberation Sans" && !cut ? new ArrayBuffer(4) : null),
    };
    setPlatform(through({ ...none, typefaces }));
    const t = await import("../../ui/fonts/typefaces");
    expect(await t.systemTypefaces()).toEqual(["Georgia"]);
    await t.typefaceRead("Arial");
    t.useLabelFonts.setState((s) => ({ state: { ...s.state, Arial: "ready" } }));
    await t.cutRead("Arial", { bold: true });
    expect(asked).toEqual(['["Arial",null]', '["Liberation Sans",null]', '["Liberation Sans",{"weight":700,"italic":false}]']);
    expect(shell.lines).toEqual([]);
  });

  it("are none in a page, and where no shell is: nothing listed, any other than Meno's own missing", async () => {
    const { page } = await import("./page");
    const { none } = await import("./none");
    expect([page().typefaces, none.typefaces]).toEqual([null, null]);
    const { setPlatform } = await import("./index");
    setPlatform(through(page()));
    const t = await import("../../ui/fonts/typefaces");
    expect(await t.systemTypefaces()).toEqual([]);
    await t.typefaceRead("Georgia");
    expect(t.useLabelFonts.getState().state).toEqual({ Georgia: "missing" });
  });
});
