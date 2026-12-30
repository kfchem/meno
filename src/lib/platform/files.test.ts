import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import type { Files, Platform } from "./types";
import { measured } from "../../testing/timeouts";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

/** The runs of the trace that a file is chosen, written or looked at in. */
const OURS = ["a workspace saved and exported", "a workspace saved over another file, and one refused", "each kind of file exported", "a text of the column written to a file", "a folder shown", "what a render made read, and a step of renders"];
const PNG = { name: "PNG picture", extensions: ["png"] };
const JPEG = { name: "JPEG picture", extensions: ["jpg", "jpeg"] };
const bytes = new Uint8Array([1, 2, 3]);

describe("files, the platform held to plain data,", () => {
  it.each(OURS)("ask the same of the app's shell: %s", async (name) => {
    const asked = async (through: (p: Platform) => Platform) => {
      vi.resetModules();
      // (its answers afresh: some are given one after the other)
      const { RUNS: runs } = await import("../../test/shellTrace/runs");
      const { answers, go } = runs[name];
      const shell = standInShell(answers);
      const { setPlatform } = await import("./index");
      setPlatform(through((await import("./app")).app()));
      await go(shell);
      takenAway();
      return shell.lines.filter((l) => !l.startsWith("#")).sort();
    };
    const plain = await asked(plainOnly);
    expect(plain.length).toBeGreaterThan(0);
    expect(plain).toEqual(await asked((p) => p));
  }, measured(3_150));

  it("have the app told of them, and what it says of a page that stopped heard, as it is", async () => {
    const later = [{ words: "Saved.", files: [], opened: null }];
    const shell = standInShell({ page_saving: 41, page_hold_opens: ["/w/a.meno"], page_came_back: { words: "Back.", files: [], opened: null }, page_came_back_later: () => later.shift() ?? null });
    const { setPlatform } = await import("./index");
    setPlatform(plainOnly((await import("./app")).app()));
    const back = await import("../pageBack");
    const said: string[] = [];
    const stop = back.sayCameBack((words) => said.push(words));
    await vi.waitFor(() => expect(said).toEqual(["Back.", "Saved."]));
    later.push({ words: "Another.", files: [], opened: null });
    shell.tell("page-came-back", null);
    await vi.waitFor(() => expect(said).toEqual(["Back.", "Saved.", "Another."]));
    stop();
    expect(await back.openableNow(["/w/a.meno", "/w/b.meno"])).toEqual(["/w/a.meno"]);
    expect(await back.whileSaving("/w/a.meno", async () => back.saveTokenFor("/w/a.meno"))).toBe(41);
    expect(shell.lines).toContain('page_saved {"token":41}');
  });

  it("are chosen in the app by its dialogs, a file to write ending as its kind does, and read from the disk", async () => {
    const shell = standInShell({ "plugin:dialog|save": () => "/w/a.b", "plugin:dialog|open": ["/w/x.mol", "C:\\w\\y.sdf"], "plugin:fs|read_file": () => bytes.slice().buffer });
    const files = plainOnly((await import("./app")).app()).files!;
    expect(await files.askSave({ title: "Save", name: "a", kinds: [JPEG] })).toEqual({ target: "/w/a.b.jpg", name: "a.b.jpg" });
    expect(await files.askSave({ title: "Save", name: "a" })).toEqual({ target: "/w/a.b", name: "a.b" });
    const picked = await files.askOpen({ many: true, kinds: [PNG] });
    expect(picked!.map((p) => p.name)).toEqual(["x.mol", "y.sdf"]);
    expect(await files.read(picked![0].target)).toEqual(bytes);
    expect(shell.lines[2]).toBe('plugin:dialog|open {"options":{"multiple":true,"filters":[{"name":"PNG picture","extensions":["png"]}]}}');
  });

  it("give null where nowhere is chosen, and take an ending in any case", async () => {
    standInShell({ "plugin:dialog|save": (() => { const s = [null, "/w/A.JPEG"]; return () => s.shift(); })() });
    const files = (await import("./app")).app().files!;
    expect(await files.askSave({ title: "Save", name: "a", kinds: [JPEG] })).toBeNull();
    expect((await files.askSave({ title: "Save", name: "a", kinds: [JPEG] }))!.name).toBe("A.JPEG");
  });
});

/** A browser page: what is clicked in it, and what it was. */
type Clicked = { type?: string; accept?: string; multiple?: boolean; download?: string; files?: File[]; heard: Record<string, () => void> };
async function pageFiles(clicked: (e: Clicked) => void = () => undefined): Promise<Files> {
  vi.stubGlobal("document", {
    createElement: () => {
      const e: Clicked & Record<string, unknown> = { heard: {} };
      return Object.assign(e, { addEventListener: (n: string, l: () => void) => void (e.heard[n] = l), click: () => clicked(e) });
    },
  });
  return plainOnly((await import("./page")).page()).files!;
}

describe("files in a browser page", () => {
  it("are downloaded under their names where the browser has no picker to save with, again at each save", async () => {
    const downloads: string[] = [];
    const urls = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    const files = await pageFiles((e) => void downloads.push(e.download!));
    const picked = await files.askSave({ title: "Export", name: "/w/ethane", kinds: [PNG] });
    expect(picked!.name).toBe("ethane.png");
    expect(await files.write(picked!.target, bytes)).toEqual({ kept: null, now: null });
    await files.write(picked!.target, bytes);
    expect(downloads).toEqual(["ethane.png", "ethane.png"]);
    expect((urls.mock.calls[0][0] as Blob).size).toBe(3);
    await expect(files.read(picked!.target)).rejects.toThrow("cannot be read back");
  });

  it("are written through the browser's picker where it has one: none where called off, downloaded where it is refused", async () => {
    const files = await pageFiles();
    const did: unknown[] = [];
    const handle = { name: "b.png", createWritable: async () => ({ write: async (b: Uint8Array) => void did.push([...b]), close: async () => void did.push("closed") }), getFile: async () => new File([bytes], "b.png") };
    const picker = vi.fn(async (): Promise<unknown> => handle);
    vi.stubGlobal("showSaveFilePicker", picker);
    const picked = await files.askSave({ title: "Export", name: "a", kinds: [PNG] });
    await files.write(picked!.target, bytes);
    expect([picked!.name, did]).toEqual(["b.png", [[1, 2, 3], "closed"]]);
    expect(await files.read(picked!.target)).toEqual(bytes);
    picker.mockRejectedValueOnce(Object.assign(new Error("called off"), { name: "AbortError" }));
    expect(await files.askSave({ title: "Export", name: "a", kinds: [PNG] })).toBeNull();
    picker.mockRejectedValueOnce(Object.assign(new Error("in a frame"), { name: "SecurityError" }));
    expect((await files.askSave({ title: "Export", name: "a", kinds: [PNG] }))!.name).toBe("a.png");
  });

  it("are read as chosen in its own picker, each known apart; none where called off", async () => {
    const inputs: Clicked[] = [];
    let give = true;
    const files = await pageFiles((e) => {
      inputs.push(e);
      if (give) e.files = [new File([bytes], "a.mol"), new File(["CCO"], "a.mol")];
      e.heard[give ? "change" : "cancel"]();
    });
    const picked = await files.askOpen({ many: true, kinds: [JPEG, PNG] });
    expect([inputs[0].type, inputs[0].multiple, inputs[0].accept]).toEqual(["file", true, ".jpg,.jpeg,.png"]);
    expect(picked!.map((p) => p.name)).toEqual(["a.mol", "a.mol"]);
    expect(await files.read(picked![0].target)).toEqual(bytes);
    expect(new TextDecoder().decode(await files.read(picked![1].target))).toBe("CCO");
    give = false;
    expect(await files.askOpen({ many: false, kinds: [PNG] })).toBeNull();
  });

  it("have no path, no telling what is there and no folder: those are not there to be asked, and Meno goes without", async () => {
    const files = await pageFiles();
    expect(Object.keys(files).sort()).toEqual(["askOpen", "askSave", "read", "takesWhole", "write"]);
    const { page } = await import("./page");
    expect(page().open!.folderOf).toBeUndefined();
    const { setPlatform } = await import("./index");
    setPlatform(page());
    const chosen = await import("../io/chosen");
    expect([await chosen.isThere("1/a"), await chosen.trueOneOf("1/a")]).toEqual([false, "1/a"]);
    await expect(chosen.showFolderOf("1/a")).rejects.toThrow("no folder");
    const back = await import("../pageBack");
    expect([await back.cameBack(), await back.openableNow(["1/a"]), await back.whileSaving("1/a", async () => "saved")]).toEqual([null, ["1/a"], "saved"]);
  });

  it("are not written without the files of a workspace's calculations, unsaid", async () => {
    const files = await pageFiles();
    const picked = await files.askSave({ title: "Save", name: "a.meno" });
    await expect(files.write(picked!.target, bytes, { appended: [{ sha256: "a", job: "j", name: "log.txt" }] })).rejects.toThrow("cannot be written");
  });
});

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("a file in a folder the shell keeps, the platform %s,", (_, through) => {
  it("is read by its folder and its name in the app, and in words refused in a page", async () => {
    const shell = standInShell({ "plugin:path|join": (a: { paths: string[] }) => a.paths.join("/"), "plugin:fs|read_file": () => new Uint8Array([1, 2]).buffer });
    const { setPlatform } = await import("./index");
    setPlatform(through((await import("./app")).app()));
    const { readIn } = await import("../io/chosen");
    expect([...(await readIn("/jobs/j", "a.png"))]).toEqual([1, 2]);
    expect(shell.lines).toEqual(['plugin:path|join {"paths":["/jobs/j","a.png"]}', 'plugin:fs|read_file {"path":"/jobs/j/a.png"}']);
    setPlatform(through((await import("./page")).page()));
    await expect(readIn("/jobs/j", "a.png")).rejects.toThrow("There is no folder to read from here.");
    expect(shell.lines).toHaveLength(2);
  });
});

describe("files where no shell is", () => {
  it("are none, said in words", async () => {
    const { none } = await import("./none");
    expect(none.files).toBeNull();
    await expect((await import("../io/chosen")).askWhere({ title: "Save", name: "a" })).rejects.toThrow("Files are not written here.");
    await expect((await import("../io/writeDocument")).writeDocument("a", "")).rejects.toThrow("Files are not written here.");
  });
});
