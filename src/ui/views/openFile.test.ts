import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openable, openedAs, openedTexts, sayNoneTold, textsOf, unreadWorkspaceSaid, workspaceOfFile } from "./openFile";
import { useNotices } from "../notices";
import { useOnline } from "../../lib/plugins/listed";
import { saidOn } from "../features/Workspace/parts/asked";
import { give, giveLater } from "../features/Workspace/parts/registry";
import type { CatalogueEntry } from "../../lib/plugins/catalogue";
import { kindOf, MENO_KINDS, registerKinds } from "../../lib/io/kinds";
import { connectStoreToDocument, createEditorStore } from "../features/Workspace/store";
import { createWorkspaceDocument } from "../features/Workspace/document";
import { MANIFESTS } from "../../lib/plugins/known";
import { heldFile } from "../../test/keptFilesHeld";

const MOL = `ethanol
  Meno

  2  1  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.5000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0
M  END
`;

describe("openedAs", () => {
  it("holds a file of no kind as a text, as a drop does - but not bytes, which are read as a drop reads them", () => {
    expect(textsOf(openedAs("notes.txt", "line one\nline two\n"))).toEqual([{ name: "notes.txt", text: "line one\nline two\n" }]);
    const bytes = openedAs("blob.bin", "\u0000\u0001\u0002garbage");
    expect(textsOf(bytes)).toBeUndefined();
    expect(bytes.data).toMatchObject({ filename: "blob.bin" });
  });

  it("opens a chemical file on a workspace, named for the file", () => {
    expect(openedAs("ethanol.mol", MOL)).toEqual({
      kind: "workspace",
      label: "ethanol.mol",
      data: { filename: "ethanol.mol", payload: MOL, kind: "mol" },
    });
    // (told what it is, so that the canvas need not ask again; and where it is, where that is known)
    expect(openedAs("ethanol.mol", MOL, "/data/ethanol.mol").data).toMatchObject({ kind: "mol", path: "/data/ethanol.mol" });
  });

  it("opens an XYZ file and a Meno workspace on a workspace too, where 3D stands in 3D", () => {
    const xyz = "3\nwater\nO 0 0 0\nH 0.76 0.59 0\nH -0.76 0.59 0\n";
    expect(openedAs("water.xyz", xyz)).toEqual({ kind: "workspace", label: "water.xyz", data: { filename: "water.xyz", payload: xyz, kind: "xyz" } });
    // (known by its content, whatever it is called)
    expect(openedAs("water.out", xyz).kind).toBe("workspace");
    expect(openedAs("work.meno", "{}").kind).toBe("workspace");
  });

  it("opens text into a workspace's column, as it is - on a canvas of its own where none takes it", () => {
    expect(openedAs("run.py", "print(1)\n", "/w/run.py")).toEqual({
      kind: "workspace",
      label: "run.py",
      data: { texts: [{ name: "run.py", text: "print(1)\n", path: "/w/run.py" }], filename: "run.py", path: "/w/run.py" },
    });
    // (JSON too: its words kept as they are, to be written back as they were)
    expect(textsOf(openedAs("a.json", '{"a":1}'))).toEqual([{ name: "a.json", text: '{"a":1}' }]);
    expect(textsOf(openedAs("notes.abc", "plain words"))).toEqual([{ name: "notes.abc", text: "plain words" }]);
    expect(textsOf(openedAs("ethanol.mol", MOL))).toBeUndefined();
  });

  it("opens texts together on one canvas, named for the first - a new one, with no name, as Untitled", () => {
    const opened = openedTexts([{ name: "a.txt", text: "a" }, { name: "b.txt", text: "b" }]);
    expect(opened).toMatchObject({ kind: "workspace", label: "a.txt", data: { filename: "a.txt" } });
    expect(textsOf(opened)).toHaveLength(2);
    expect(openedTexts([{ name: "", text: "" }])).toEqual({ kind: "workspace", label: "Untitled.txt", data: { texts: [{ name: "", text: "" }] } });
  });

  it("offers chemical files, calculations' output - of the plugins added, and those only plugins not added read - and text to Open, and no kind nothing reads", () => {
    registerKinds([]);
    for (const ext of [".meno", ".mol", ".sdf", ".rxn", ".xyz", ".pdb", ".cube", ".log", ".txt", ".py", ".sh", ".bash", ".slurm", ".pbs", ".sge"]) expect(openable()).toContain(ext);
    // (nothing added or offered that reads or writes them: no calculation's files)
    expect(openable()).not.toContain(".out");
    expect(openable()).not.toContain(".orb");
    // (none added, all offered: what they read, to name one to add)
    registerKinds([], MANIFESTS);
    expect(openable()).toEqual(expect.arrayContaining([".out", ".ock", ".molden"]));
    // (what a plugin added writes, a calculation's input, as text to change)
    registerKinds(MANIFESTS.filter((m) => m.id === "orbitron"));
    expect(openable()).toEqual(expect.arrayContaining([".orb"]));
    expect(textsOf(openedAs("job.orb", "> M2/B-mid opt\n"))).toHaveLength(1);
    registerKinds(MANIFESTS);
    expect(openable()).not.toContain(".ket");
    // (each once)
    expect(new Set(openable()).size).toBe(openable().length);
  });

  describe("with plugins added that read calculations' output", () => {
    beforeEach(() => registerKinds(MANIFESTS));
    afterEach(() => registerKinds([]));

    it("opens a calculation's output on a workspace, a log of something else as text", () => {
      expect(openedAs("job.out", "\n                                 ~ Q   U   A   N   T   A ~\n")).toMatchObject({ kind: "workspace", label: "job.out" });
      expect(openedAs("run.log", "Orbitron run begins, stage 0=orb26\n")).toMatchObject({ kind: "workspace" });
      expect(textsOf(openedAs("build.log", "compiled in 3 s\n"))).toHaveLength(1);
    });
  });

  it("opens a calculation's output as text where no plugin added reads it: Meno knows no program", () => {
    expect(textsOf(openedAs("run.log", "Orbitron run begins, stage 0=orb26\n"))).toHaveLength(1);
  });
});

describe("texts nothing told, opened while the plugins online are not listed", () => {
  afterEach(() => {
    useNotices.setState({ notices: [] });
    useOnline.setState({ state: "unlisted", catalogue: undefined });
    vi.restoreAllMocks();
  });
  const none = async () => null;
  /** What lists the plugins online, as each test has it (Workspace/parts/plugins): not there at first, as in an element. */
  const listing = vi.fn(async (_again?: boolean) => {});

  it("say so by their page's mark where what lists them cannot be had, once, the button there again - and the next press asks anew", async () => {
    let fetched = 0;
    giveLater("plugins", () => (fetched++, Promise.reject(new Error("offline"))));
    const [page, marked] = [{}, [] as string[]];
    const over = saidOn(page, (said) => marked.push(said));
    vi.spyOn(console, "error").mockImplementation(() => {});
    sayNoneTold(["water.out"], () => {}, none, undefined, page);
    await vi.waitFor(() => expect(fetched).toBe(1));
    // (asked ahead as the button came, and not to be had: said only once it is pressed)
    await new Promise((r) => setTimeout(r));
    expect(marked).toEqual([]);
    useNotices.getState().notices[0].action!.run();
    expect(useNotices.getState().notices[0].text).toBe("Listing the plugins online…");
    await vi.waitFor(() => expect(marked).toEqual([expect.stringMatching(/^Plugins online: a part of Meno could not be loaded/)]));
    await vi.waitFor(() => expect([useNotices.getState().notices[0].text, useNotices.getState().notices[0].action?.label]).toEqual(["No plugin added reads water.out.", "List the plugins online"]));
    expect(fetched).toBe(2);
    listing.mockImplementation(async () => void useOnline.setState({ state: "failed", problem: "Listing them needs the network." }));
    giveLater("plugins", async () => (fetched++, { listOnline: listing }));
    useNotices.getState().notices[0].action!.run();
    await vi.waitFor(() => expect(useNotices.getState().notices[0].text).toBe("Listing them needs the network."));
    expect([fetched, marked.length]).toEqual([3, 1]);
    expect(listing).toHaveBeenCalledWith(true);
    over();
  });

  it("are said once, with the button that lists them - a plain text not - and nothing at all once they are listed", () => {
    sayNoneTold(["water.out", "notes.txt", "run.log"], () => {}, none);
    const [n] = useNotices.getState().notices;
    expect([n.title, n.text, n.action?.label, n.stays]).toEqual(["Opened as text", "No plugin added reads water.out, run.log.", "List the plugins online", true]);
    useNotices.setState({ notices: [] });
    sayNoneTold(["notes.txt", "table.csv"], () => {}, none);
    expect(useNotices.getState().notices).toEqual([]);
    useOnline.setState({ state: "listed", catalogue: { schema: 1, issued: "", plugins: [] } });
    sayNoneTold(["water.out"], () => {}, none);
    expect(useNotices.getState().notices).toEqual([]);
  });

  it("are not said of a file shown as what it is: a plain text, and any text Meno colours - a log or an output still is", () => {
    const bash = "#!/bin/bash\n#SBATCH -n 4\n";
    const known: [string, string, boolean][] = [
      ["job.sh", "", false],
      ["setup.bash", "", false],
      ["run.slurm", "", false],
      ["run.pbs", "#PBS -N water\n", false],
      ["run.sge", "#$ -cwd\n", false],
      ["submit", bash, false],
      ["fit", "#!/usr/bin/env python3\n", false],
      ["notes.md", "", false],
      ["notes.markdown", "", false],
      ["notes.txt", "", false],
      ["TABLE.CSV", "", false],
      ["set.json", "", false],
      ["set.xml", "", false],
      ["fit.py", "", false],
      ["water.log", "", true],
      ["water.out", "", true],
      ["run.OUT", bash, true],
      ["run.log", bash, true],
      ["water.gjf", "", true],
      ["water.inp", "", true],
      ["README", "plain words\n", true],
      ["submit", "#!/usr/bin/perl\n", true],
    ];
    for (const [name, head, said] of known) {
      useNotices.setState({ notices: [] });
      sayNoneTold([name], () => {}, none, () => head);
      expect([name, head, useNotices.getState().notices.length === 1]).toEqual([name, head, said]);
    }
  });

  it("listed, say in the notice's place what each is and the plugin that reads it, with Add - added, the file read again", async () => {
    give("plugins", { listOnline: listing });
    const workers = await import("../../lib/calc/addOnline");
    const far = { id: "far", name: "Far" } as CatalogueEntry;
    listing.mockImplementation(async () => void useOnline.setState({ state: "listed", catalogue: { schema: 1, issued: "", plugins: [far] } }));
    const added = vi.spyOn(workers, "addOnline").mockResolvedValue();
    const again = vi.fn();
    const kind = { id: "far-out", name: "Far output", extensions: [".far"], suggest: ["far"] };
    useNotices.getState().show({ id: "other", title: "Other", text: "Before it." });
    sayNoneTold(["water.out", "other.out"], again, async (name) => (name === "water.out" ? kind : null));
    useNotices.getState().notices[1].action!.run();
    await vi.waitFor(() => expect(useNotices.getState().notices[1].action?.label).toBe("Add Far"));
    // (in its place: after the one before it)
    expect(useNotices.getState().notices.map((n) => [n.id, n.text])).toEqual([
      ["other", "Before it."],
      ["none-told", "water.out is Far output: the Far plugin reads it."],
    ]);
    useNotices.getState().notices[1].action!.run();
    await vi.waitFor(() => expect(again).toHaveBeenCalledWith(["water.out"]));
    expect(added).toHaveBeenCalledWith(far);
    expect(useNotices.getState().notices.map((n) => n.id)).toEqual(["other"]);
  });

  it("listed, say so where none of them is read by a plugin online - or why the list is not here", async () => {
    give("plugins", { listOnline: listing });
    listing.mockImplementation(async () => void useOnline.setState({ state: "listed", catalogue: { schema: 1, issued: "", plugins: [] } }));
    sayNoneTold(["water.out"], () => {}, none);
    useNotices.getState().notices[0].action!.run();
    await vi.waitFor(() => expect(useNotices.getState().notices[0].text).toBe("No plugin online reads water.out."));
    listing.mockImplementation(async () => void useOnline.setState({ state: "failed", problem: "Listing them needs the network." }));
    useOnline.setState({ state: "unlisted", catalogue: undefined });
    useNotices.setState({ notices: [] });
    sayNoneTold(["water.out"], () => {}, none);
    useNotices.getState().notices[0].action!.run();
    await vi.waitFor(() => expect(useNotices.getState().notices[0].text).toBe("Listing them needs the network."));
  });
});

describe("a file told to be a workspace that does not read", () => {
  const told = (name: string, text: string) => kindOf(name, text);

  it("is said, by its name, and why: not a Meno file at all, cut short, saved by a newer Meno", () => {
    // (a .meno of plain text: no zip, no workspace JSON - once dropped without a word)
    expect(told("notes.meno", "hello, this is not a zip")?.id).toBe(MENO_KINDS.workspace.id);
    expect(unreadWorkspaceSaid("notes.meno", "hello, this is not a zip", told("notes.meno", "hello, this is not a zip"))).toBe("notes.meno could not be read: it is not a workspace Meno reads.");
    const newer = JSON.stringify({ format: "meno-workspace", version: 999 });
    expect(unreadWorkspaceSaid("new.meno", newer, told("new.meno", newer))).toBe("new.meno could not be read: it was saved by a newer Meno - update Meno to open it.");
    expect(unreadWorkspaceSaid("empty.meno", "", told("empty.meno", ""))).toContain("empty.meno could not be read");
  });

  it("is nothing to say of a file of another kind, nor of a workspace's own JSON", async () => {
    expect(unreadWorkspaceSaid("ethanol.mol", MOL, kindOf("ethanol.mol", MOL))).toBeNull();
    expect(unreadWorkspaceSaid("notes.txt", "line one", null)).toBeNull();
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const { bytes } = await heldFile(store.getState());
    const json = workspaceOfFile(bytes)!;
    expect(unreadWorkspaceSaid("mine.meno", json, kindOf("mine.meno", json))).toBeNull();
  });
});
