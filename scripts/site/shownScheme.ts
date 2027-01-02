/** The workspace the website's page of elements shows, made by the app's own code and run in Node by ./shownFiles.ts. */
import { createWorkspaceDocument } from "../../src/ui/features/Workspace/document";
import { connectStoreToDocument, storeOf } from "../../src/ui/features/Workspace/store";
import { workspaceFile } from "../../src/ui/features/Workspace/utils/workspace";
import { piecesPutIn } from "../../src/ui/features/Workspace/workflow/keptJobs";
import { shownFrom } from "../../src/web/workspace/element";

/** An esterification: two structures, a plus, an arrow with its words over and under it, the ester, and a table under them. */
export async function scheme(): Promise<Uint8Array> {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  /** `smiles` put down with its left end at `x`, about the scheme's line; where its right end is. */
  const put = async (smiles: string, x: number): Promise<number> => {
    const shown = await shownFrom(smiles, { name: smiles });
    if (shown.svg === null) throw new Error(shown.why);
    const { atoms } = shown.drawn;
    const [xs, ys] = [atoms.map((a) => a.x), atoms.map((a) => a.y)];
    const [dx, dy] = [x - Math.min(...xs), -(Math.min(...ys) + Math.max(...ys)) / 2];
    st().pasteModel({ ...shown.drawn, atoms: atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })) });
    st().clearSel();
    return Math.max(...xs) + dx;
  };
  const acid = await put("OC(=O)c1ccccc1", 0);
  st().addCaption("+", acid + 2.6, 0);
  const alcohol = await put("CO", acid + 4.4);
  const arrow = { x: alcohol + 2.2, length: 6 };
  const middle = arrow.x + arrow.length / 2;
  st().addArrow(middle, 0, 0, arrow.length);
  st().addCaption("H2SO4", middle, 0.9);
  st().addCaption("reflux, 4 h", middle, -0.9);
  await put("COC(=O)c1ccccc1", arrow.x + arrow.length + 1.6);
  const table = {
    columns: [{ name: "Entry", kind: "number", unit: "none" }, { name: "Methanol (equiv)", kind: "number", unit: "none" }, { name: "Yield (%)", kind: "number", unit: "none" }],
    rows: [[1, 2, 58], [2, 5, 74], [3, 20, 91]], unread: [], left: [],
  };
  st().placeTable(table as never, { x: middle, y: -6.5 }, "Yields");
  st().clearSel();
  const file = await workspaceFile(st());
  return piecesPutIn(file.bytes, [file]);
}
