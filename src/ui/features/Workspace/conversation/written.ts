import type { EditorState } from "../store/types";
import { exportedDrawn, seenDrawingSvg, setRecordsAsked, structureFileText } from "../fileActions";
import { style3dOf } from "../style3dOf";
import { embeddableFacesReady } from "../../../fonts/embeddableFaces";
import { styleOf } from "../../../../lib/chem/style";
import { inScope, type Scope } from "./scope";
import { oneNamed, oneTaken } from "./oneThing";
import { FORM_SAID, READ_KIND, asSentence, theSaid } from "./said";
import type { FileForm, Written } from "./types";

/**
 * `read` in a form (docs/CONVERSATIONS.md, *Meno's tools to read*; its entry in conversation/table): one structure or molecule in 3D
 * in a conversation's scope as a file's text - a molfile, an SD file, an XYZ file or an SVG picture - as Export writes that file of it,
 * taken as Export takes it alone (conversation/oneThing), on Export's own path (fileActions `structureFileText`, `seenDrawingSvg`):
 * the same text, titled with the thing's own name where Export would title it with the file's (a molecule in 3D with a name of its
 * own keeps it, as Export writes it). Nothing of its own: no chemistry, no writer, no plugin.
 */

/** The most characters a form's text is given at: past it, none - a file cut short is no file - and said why. */
export const FORM_MOST = 200_000;

/** The forms each kind is written in, as Export offers them (fileActions `exportKinds`): a drawing has no places in 3D, and a molecule in 3D is written in a molfile within an SD file. */
const FORMS_OF: Readonly<Record<"structure" | "molecule", readonly FileForm[]>> = { structure: ["molfile", "sdf", "svg"], molecule: ["sdf", "xyz", "svg"] };

/** A form's file, by its extension: what Export's writer goes by. */
const EXTENSION: Readonly<Record<FileForm, string>> = { molfile: "mol", sdf: "sdf", xyz: "xyz", svg: "svg" };

/** Why a kind is not written in a form, and the forms it is: said to a model, with a call that works. */
function notIn(ref: string, kind: "structure" | "molecule"): string {
  const forms = FORMS_OF[kind].map((f) => `"${f}"`);
  const why = kind === "structure" ? "is drawn: it has no places in 3D, which an XYZ file holds" : "is in 3D: Export writes its molfile, in 3D, in an SD file";
  return `${asSentence(theSaid(kind))} ${why}. It is written as ${forms.slice(0, -1).join(", ")} or ${forms[forms.length - 1]}: {"id": "${ref}", "as": "${FORMS_OF[kind][0]}"}`;
}

/**
 * One thing in the scope, by its name - a structure by any of its atoms - in a form: its text as Export writes the file of it, on the
 * page as it is now (`state`); or why there is none, in words.
 */
export async function writtenAs(state: EditorState, scope: Scope, id: string, as: FileForm): Promise<Written> {
  const s = inScope(state, scope);
  const named = oneNamed(state, s, id);
  if ("why" in named) return { ok: false, why: named.why };
  if (named.kind !== "structure" && named.kind !== "molecule") return { ok: false, why: `Only a structure or a molecule in 3D is written as a file: read ${READ_KIND[named.kind]} as it is` };
  if (!FORMS_OF[named.kind].includes(as)) return { ok: false, why: notIn(named.ref, named.kind) };
  const one = oneTaken(state, s, named);
  if (!one) return { ok: false, why: `${asSentence(theSaid(named.kind))} holds nothing to write` };
  let text: string;
  try {
    if (as === "svg") {
      // (the faces it carries the letters of, ready, as Export has them)
      await embeddableFacesReady();
      text = await seenDrawingSvg(one.part, state, styleOf(state.docStyle), true);
    } else {
      const drawn = exportedDrawn(state, one.part);
      await setRecordsAsked(drawn);
      text = structureFileText(drawn, `${named.ref}.${EXTENSION[as]}`, {}, style3dOf(state));
    }
  } catch (e) {
    return { ok: false, why: `Nothing was written: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (text.length > FORM_MOST) return { ok: false, why: `${asSentence(theSaid(named.kind))} as ${FORM_SAID[as]} is ${text.length.toLocaleString("en-US")} characters, more than are given (${FORM_MOST.toLocaleString("en-US")})` };
  return { ok: true, answer: { ref: named.ref, as, text }, things: one.shows };
}
