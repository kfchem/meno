/**
 * Structures in Office documents, on Windows (src-tauri/src/ole.rs): Word
 * or PowerPoint asks Meno to open one - a double-click on it - and Meno
 * hands the document the structure back, its record and its picture, as it
 * is edited. Nothing of this happens elsewhere, or where the shell Meno runs
 * in has no such documents (lib/platform `office`).
 */
import { platform } from "./platform";

/** A structure a document asked to have opened: which object, what it holds, and what the document calls it. */
export type OfficeStructure = { id: number; record: string; name: string };

/** Whether Windows started this Meno for a document (src-tauri/src/ole.rs). */
export async function startedForOffice(): Promise<boolean> {
  return platform().office?.startedFor() ?? false;
}

/** Whether Office still holds any of this Meno's structures. */
export async function officeInUse(): Promise<boolean> {
  return platform().office?.inUse() ?? false;
}

/** The structures asked for since the last look. */
export async function takeOfficeStructures(): Promise<OfficeStructure[]> {
  return platform().office?.take() ?? [];
}

/**
 * `onOpen` when a document asks for a structure to be opened, `onClose`
 * (with the object) when it is done with one, and `onIdle` when Office
 * holds none any more; stops listening when the function returned is called.
 */
export function watchOffice(onOpen: () => void, onClose: (id: number) => void, onIdle: () => void): () => void {
  return platform().office?.watch(onOpen, onClose, onIdle) ?? (() => {});
}

/** The structure drawn afresh: its document takes the record and the picture. */
export async function sendToOffice(id: number, record: string, emf: Uint8Array): Promise<void> {
  await platform().office?.send(id, record, emf);
}

/** Done with the structure: its document is told, and shows it as its own again. */
export async function letOfficeGo(id: number): Promise<void> {
  await platform().office?.letGo(id);
}
