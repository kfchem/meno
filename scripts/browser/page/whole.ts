/** A workspace's file with one of each kind of thing a site's page can show, made and written by the app's own code: for the checks of what opens one (../filesHere.ts), run by Node. */
import { holdPicture } from "../../../src/lib/picture/held";
import { createWorkspaceDocument, type WorkspaceDocument } from "../../../src/ui/features/Workspace/document";
import { connectStoreToDocument, storeOf } from "../../../src/ui/features/Workspace/store";
import { readMenoFile } from "../../../src/lib/doc/menoFile";
import type { Drawn, Molecule3D } from "../../../src/ui/features/Workspace/store/types";
import { workspaceIn } from "../../../src/ui/views/openFile";
import { openSaved } from "../../../src/ui/features/Workspace/utils/readEach";
import { keptNamedIn, workspaceFile } from "../../../src/ui/features/Workspace/utils/workspace";
import { piecesPutIn } from "../../../src/ui/features/Workspace/workflow/keptJobs";

/** Alanine's skeleton, drawn. */
const DRAWN = {
  atoms: [["C", 0, 0], ["C", 1.3, 0.75], ["N", 0, -1.5], ["C", -1.3, 0.75], ["O", 1.3, 2.25], ["O", 2.6, 0]].map(([el, x, y], i) => ({ id: i + 1, el, x, y })),
  bonds: [[1, 2, 1], [1, 3, 1], [1, 4, 1], [2, 5, 2], [2, 6, 1]].map(([a, b, order], i) => ({ id: 11 + i, a, b, order })),
} as unknown as Drawn;

/** Water, O-H 0.9572 Å and H-O-H 104.52 degrees. */
const WATER = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.7569, y: 0.586, z: 0 }, { el: "H", x: -0.7569, y: 0.586, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }] };

/** A PNG of four pixels by two, all one grey. */
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAAAAABawyK/AAAADklEQVR4nGOYAAQMIAIAFooEgQvkBh4AAAAASUVORK5CYII=";

/** The words of its text, and its slides' middles: one on the drawing, one off it. */
export const WORDS = "What was done.\nWhat was seen.";

/** The file's bytes; with a PDF's sheet beside the rest where `pdf` says so. */
export async function whole(pdf: boolean): Promise<Uint8Array> {
  const picture = await holdPicture(Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0)));
  if (!picture) throw new Error("The picture is not held.");
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().pasteModel(DRAWN);
  st().clearSel();
  st().addArrow(8, 0, 0, 5);
  st().addCaption("free words", 16, 0);
  st().addPictures([{ name: "dot.png", ...picture }], { x: 34, y: 0 });
  st().placeTable({ columns: [{ name: "Run", kind: "text" }, { name: "Yield", kind: "number", unit: "none" }], rows: [["one", 71], ["two", 84]], unread: [], left: [] } as never, { x: 0, y: -12 }, "yields");
  st().addTexts([{ name: "notes.txt", text: WORDS }], { x: 48, y: -14 });
  if (pdf) st().addPdfs([{ name: "sheet.pdf", sha256: "b".repeat(64), pages: [[595, 842]] }], { x: 62, y: -14 });
  st().addSlide({ x: -4, y: -4, w: 16, h: 9 });
  st().addSlide({ x: 12, y: -4, w: 16, h: 9 });
  doc.edit("add a molecule", (d) => ({ ...d, molecules3d: [{ ...WATER, at: { x: 50, y: 1 }, id: 1 } as Molecule3D], nextMolecule3dId: 2 }) as WorkspaceDocument);
  // (opened and saved once more: as it is from then on)
  const made = await savedAs(store);
  const other = createWorkspaceDocument();
  const again = storeOf(other);
  connectStoreToDocument(again, other);
  await openSaved(again, workspaceIn("whole.meno", made) ?? "", true);
  return savedAs(again);
}

async function savedAs(store: ReturnType<typeof storeOf>): Promise<Uint8Array> {
  const state = store.getState();
  const none = (["atoms", "arrows", "captions", "molecules3d", "texts", "sets", "pictures", "slides"] as const).filter((kind) => !(kind === "atoms" ? state.model.atoms : state[kind])?.length);
  if (none.length) throw new Error(`The file is to have one of each kind, and has none of: ${none.join(", ")}.`);
  const file = await workspaceFile(state);
  return piecesPutIn(file.bytes, [file]);
}

/** What a workspace's file holds, as its JSON says it. */
export const read = (bytes: Uint8Array): Record<string, unknown> => JSON.parse(readMenoFile(new Uint8Array(bytes), keptNamedIn).workspace) as Record<string, unknown>;
