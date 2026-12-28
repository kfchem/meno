/**
 * Every notice in the lines over the canvas that a menu, a key or a field of the page brings about: its words, what takes it away and what
 * brings it back, by its kind (./tiedSaying). Each kind is walked for each of its notices, on a page that holds what the notice is of; and
 * the page's own code is read for its saying each so.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act, useState } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { useFailedSaying, useTiedSaying } from "./tiedSaying";
import { canvasAlerts } from "./alerts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Kind = "structure" | "molecules3d" | "arrows" | "pictures" | "pdfs" | "asked" | "failed";

/** What each kind of notice goes by, what it comes back by, and what leaves it where it is: the acts of `walk`, by name. */
const KINDS: Record<Kind, { goes: [by: string, back: string | null][]; stays: string[] }> = {
  // (of what is drawn: as it was, or not said)
  structure: { goes: [["undo", "redo"], ["delete", "undo"], ["change", "undo"], ["dismiss", null]], stays: ["ask next", "edit elsewhere"] },
  // (of another thing of the page: while it is there)
  molecules3d: { goes: [["undo", "redo"], ["delete", "undo"], ["dismiss", null]], stays: ["ask next", "change", "edit elsewhere"] },
  arrows: { goes: [["undo", "redo"], ["delete", "undo"], ["dismiss", null]], stays: ["ask next", "edit elsewhere"] },
  pictures: { goes: [["undo", "redo"], ["delete", "undo"], ["dismiss", null]], stays: ["ask next", "edit elsewhere"] },
  pdfs: { goes: [["undo", "redo"], ["delete", "undo"], ["dismiss", null]], stays: ["ask next", "edit elsewhere"] },
  // (of what was asked and could not be done: till the next thing is asked)
  asked: { goes: [["ask next", null], ["dismiss", null]], stays: ["undo", "delete", "edit elsewhere"] },
  // (of what Meno or a program failed at: till the same works)
  failed: { goes: [["the same works", null], ["dismiss", null]], stays: ["ask next", "another works", "undo", "delete", "edit elsewhere", "say another", "another fails"] },
};

const PAGE = "Workspace.tsx";
const MAPS = "chem/useAtomMaps.ts";

/** Each notice: its words (the start of them, as the page's code has them), its kind, and how the code says it, in which file. */
const NOTICES: [words: string, kind: Kind, says: string, file?: string][] = [
  ["O2 has two unpaired electrons, which O=O does not say.", "structure", "if (say) sayAbout(say, (drawnFrom ?? [])"],
  ["Clean-up failed: ", "structure", "if (said) sayAbout(said, aroundAtom == null ? model.atoms.map((a) => a.id)"],
  ["Clean-up failed: ", "structure", "if (said) sayAbout(said, rings.flat());"],
  ["No 3D structure could be made: ", "structure", "sayAbout(`No 3D structure could be made: ${why}`, blocks"],
  ["No 3D structure could be made: ", "structure", "sayAbout(`No 3D structure could be made: ${e instanceof Error"],
  ["Na+ has no 3D structure: ", "structure", "sayAbout(bareWords(bare, false), bare.map((a) => a.id))"],
  ["No atom map could be made: ", "structure", "sayAbout(`No atom map could be made: ", MAPS],
  ["The search for more conformers stopped: ", "molecules3d", "sayAboutMolecule(`The search for more conformers stopped: ${why}`, on3d)"],
  ["No residue of this entry is in the CCD as the entry draws it.", "molecules3d", "sayAboutMolecule(\"No residue of this entry is in the CCD as the entry draws it.\", id)"],
  ["The CCD could not be looked up: ", "molecules3d", "sayAboutMolecule(`The CCD could not be looked up: "],
  ["The formula could not be drawn: ", "molecules3d", "sayAboutMolecule(`The formula could not be drawn: "],
  ["Nothing to delete: what is selected in a molecule in 3D is deleted with the molecule.", "molecules3d", "sayAboutMolecule(nothingDeleted(st), st.chosen3d.id)"],
  ["(why its output is not shown)", "molecules3d", "sayAboutMolecule(e instanceof Error ? e.message : String(e), molecule)"],
  ["(why they are no conformers of one compound)", "molecules3d", "said && sayAboutMolecule(said, joinIds)"],
  ["(why one is not laid on another)", "molecules3d", "why && sayAboutMolecule(why, [...new Set([superposing.stays, ...superposing.ids])])"],
  ["(why its bond orders are not estimated)", "molecules3d", "sayAboutMolecule(e instanceof Error ? e.message : String(e), menuMolecule.id)"],
  ["Render failed: ", "molecules3d", "sayAboutMolecule(`Render failed: "],
  ["(why the arrow is mapped by no route)", "arrows", "sayAboutThing(noMap, arrowId, \"arrows\")", MAPS],
  ["An atom map is made for a reaction drawn with what reacts before its arrow and what it gives after it.", "arrows", "sayAboutThing(\"An atom map is made for a reaction", MAPS],
  ["No atom map could be made: ", "arrows", "sayAboutThing(`No atom map could be made: ", MAPS],
  ["(why no structure was read from a picture)", "pictures", "sayAboutMolecule(why, menu.id, menu.kind === \"pdf\" ? \"pdfs\" : \"pictures\")"],
  ["(why no structure was read from a box on a PDF)", "pdfs", "sayAboutMolecule(why, menu.id, menu.kind === \"pdf\" ? \"pdfs\" : \"pictures\")"],
  ["Combine failed: ", "pdfs", "sayAboutMolecule(`Combine failed: "],
  ["1 picked structure is not available: point at it again to read it.", "pdfs", "sayAboutMolecule(missing === 1 ?"],
  ["The drawing changed while its 3D structure was being made, so none was added.", "asked", "setChemError(\"The drawing changed while"],
  ["The reaction changed while its atoms were being mapped, so no map was kept.", "asked", "setChemError(\"The reaction changed while", MAPS],
  ["The structures changed while their atoms were being mapped, so no map was kept.", "asked", "setChemError(\"The structures changed while", MAPS],
  ["The cycle changed while the atoms of its step were being mapped, so no map was kept.", "asked", "setChemError(\"The cycle changed while", MAPS],
  ["There are no coordinates in what is selected.", "asked", "setChemError(\"There are no coordinates in what is selected.\")"],
  ["Nothing in Pasted text reads as a structure.", "asked", "setChemError(`Nothing in ${source} reads as a structure.`)"],
  ["Pasted text could not be read: ", "asked", "setChemError(e instanceof NotRead ? e.message : `${source} could not be read: "],
  ["(what of a calculation's output was left out)", "asked", "if (said) setChemError(said);\n    } catch (e) {"],
  ["Nothing to delete: words in a PDF cannot be deleted.", "asked", "else setChemError(nothingDeleted(st));"],
  ["(why what was let go here was refused)", "asked", "const said = dropSaid.said;\n    setChemError(said);"],
  ["(a name) was not added: ", "asked", "if (here.current) setChemError(words);"],
  ["(why a structure of a PDF was not taken)", "asked", "setStructureSay(store, setChemError);"],
  ["(what slides kept as a PDF left out)", "asked", "useSlidesPdf(store, setChemError, setWorking3d, sayFailed, works)"],
  ["Save failed: ", "failed", "trying(`save ${p.sha256}`, \"Save\", savePictureFile(p))"],
  ["Save failed: ", "failed", "trying(`save ${p.sha256}`, \"Save\", savePdfFile(p))"],
  ["Copy failed: ", "failed", "trying(\"copy\", \"Copy\", writeClipboard(clipItems(model)))"],
  ["Copy failed: ", "failed", "if (sayFailed) sayFailed(\"copy\", why);", "clipboardActions.ts"],
  ["Printing failed: ", "failed", "(said ? sayFailed(`print ${p.sha256}`, said) : works(`print ${p.sha256}`))"],
  ["Printing failed: ", "failed", "usePrintFrame(store, tabId, useCallback((said: string) => sayFailed(\"print frame\", said)"],
  ["No PDF was made: ", "failed", "if (sayFailed) sayFailed(\"slides\", why);", "presenting/useSlidesPdf.ts"],
];

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

/** The lines over the canvas on a page that has, put there by its last step, what a notice of `kind` is of. */
async function page(kind: Kind) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const list = kind === "structure" || kind === "asked" || kind === "failed" ? null : kind;
  const thing = { id: 71, x: 0, y: 0, w: 1, h: 1, at: { x: 0, y: 0 }, atoms: [], bonds: [], frames: [], angle: 0, length: 4 };
  const edit = (name: string, to: (d: Record<string, unknown>) => object) => doc.edit(name, (d) => ({ ...d, ...to(d as never) }) as never);
  const now: { lines: string[]; tied?: ReturnType<typeof useTiedSaying>; failing?: ReturnType<typeof useFailedSaying>; put?: (t: string | null) => void } = { lines: [] };
  function Lines() {
    const [said, setSaid] = useState<string | null>(null);
    now.tied = useTiedSaying(doc, said, setSaid);
    now.failing = useFailedSaying();
    now.put = setSaid;
    now.lines = canvasAlerts({ failed: { said: now.failing.failed, dismiss: now.failing.dismiss }, chem: { text: now.tied.shown, dismiss: () => setSaid(null) } }).map((a) => a.text);
    return null;
  }
  const none = () => undefined;
  const canvas = { style: {}, width: 10, height: 10, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: canvas, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Lines />);
  });
  unmounts.push(() => act(async () => void root.unmount()));
  const model = { atoms: [{ id: 71, x: 0, y: 0, el: "C", r: 1 }, { id: 72, x: 1.5, y: 0, el: "O", r: 1 }], bonds: [{ id: 1, a: 71, b: 72, order: 1 }] };
  edit("put", () => (list ? { [list]: [thing] } : { model }));
  const say = (text: string) => {
    if (kind === "structure") now.tied!.sayAbout(text, [71, 72]);
    else if (list) now.tied!.sayAboutMolecule(text, 71, list);
    else if (kind === "failed") now.failing!.sayFailed("this", text);
    else now.put!(text);
  };
  const acts: Record<string, () => void> = {
    undo: () => void doc.undo(),
    redo: () => void doc.redo(),
    delete: () => edit("delete", () => (list ? { [list]: [] } : { model: { atoms: [], bonds: [] } })),
    change: () => edit("change", () => (list ? { [list]: [{ ...thing, x: 3, at: { x: 3, y: 0 } }] } : { model: { ...model, bonds: [{ ...model.bonds[0], order: 2 }] } })),
    "edit elsewhere": () => edit("elsewhere", (d) => ({ captions: [...((d.captions as object[] | undefined) ?? []), { id: 5, x: 9, y: 9, text: "rt" }] })),
    "ask next": () => now.tied!.asked(),
    "the same works": () => now.failing!.works("this"),
    "another works": () => now.failing!.works("that"),
    "another fails": () => now.failing!.sayFailed("that", "Printing failed: no printer."),
    "say another": () => now.put!("Nothing in Pasted text reads as a structure."),
    dismiss: () => (kind === "failed" ? now.failing!.dismiss("this") : now.put!(null)),
  };
  return { now, say, run: (name: string) => act(async () => acts[name]()) };
}

/** What of the kind's rule does not hold for a notice of these words: nothing, where all of it does. */
async function walk(words: string, kind: Kind): Promise<string[]> {
  const off: string[] = [];
  const { goes, stays } = KINDS[kind];
  for (const by of stays) {
    const p = await page(kind);
    await act(async () => p.say(words));
    if (!p.now.lines.includes(words)) off.push("not said");
    await p.run(by);
    if (!p.now.lines.includes(words)) off.push(`gone by: ${by}`);
  }
  for (const [by, back] of goes) {
    const p = await page(kind);
    await act(async () => p.say(words));
    await p.run(by);
    if (p.now.lines.includes(words)) off.push(`still there after: ${by}`);
    await p.run(back ?? "undo");
    if (p.now.lines.includes(words) !== (back != null)) off.push(`${back ? "not back by" : "back by"}: ${back ?? "undo"}`);
  }
  return off;
}

const source = new Map<string, string>();
const codeOf = (file: string) => source.get(file) ?? source.set(file, readFileSync(`src/ui/features/Workspace/${file}`, "utf8")).get(file)!;

describe("every notice goes with what it was said of", () => {
  it.each(NOTICES)("%s (%s)", async (words, kind, says, file = PAGE) => {
    expect(codeOf(file)).toContain(says);
    expect(await walk(words, kind)).toEqual([]);
  });

  it("two that failed are both said while both hold, the newer first: each goes as the same works, or by its own X, and failing again it has its new words alone", async () => {
    const p = await page("failed");
    const at = (act: (f: ReturnType<typeof useFailedSaying>) => void) => act(p.now.failing!);
    const does = (f: Parameters<typeof at>[0]) => act(async () => at(f));
    await does((f) => f.sayFailed("save a", "Save failed: the disk is full"));
    await does((f) => f.sayFailed("copy", "Copy failed: refused"));
    expect(p.now.lines).toEqual(["Copy failed: refused", "Save failed: the disk is full"]);
    await does((f) => f.sayFailed("save a", "Save failed: no such folder"));
    expect(p.now.lines).toEqual(["Save failed: no such folder", "Copy failed: refused"]);
    await does((f) => f.works("copy"));
    expect(p.now.lines).toEqual(["Save failed: no such folder"]);
    await does((f) => f.sayFailed("print", "Printing failed: no printer"));
    await does((f) => f.dismiss("save a"));
    expect(p.now.lines).toEqual(["Printing failed: no printer"]);
  });

  it("the page says no words of another kind: each left untied is one of those above that go with the next thing asked", () => {
    for (const file of [PAGE, MAPS]) {
      const plain = NOTICES.filter(([, kind, says, f = PAGE]) => kind === "asked" && f === file && /setChemError\(/.test(says)).length;
      const said = [...codeOf(file).matchAll(/\bsetChemError\((?!null\)|why\);|\(now\))/g)].length;
      expect([file, said]).toEqual([file, plain]);
    }
  });

  it("a paste, a drop, a file opened and a structure typed, named or found are each a next thing asked", () => {
    const page = codeOf(PAGE);
    expect(page.match(/askedNext\(\);\s+void whileOnItsWay\(tabId, \(\) => clip\.paste\(/g)).toHaveLength(2);
    expect(page).toContain("if (dropping) nextAsked();");
    for (const field of ["onSmiles={async (smiles, drawing)", "onNamed={async (label, drawing)", "onFound={async (found, service, ask, drawing)"]) expect(page.slice(page.indexOf(field)).split("\n")[1].trim()).toBe("askedNext();");
    expect(page).toMatch(/openedFiles\.current = async \(opened\) => \{[^}]*?askedNext\(\);/);
    expect(page).toMatch(/const askedNext = \(\) => \{\s+nextAsked\(\);\s+dismissImportError\(\);\s+\};/);
  });
});
