/**
 * Which PDFs are open, over all the workspaces there are (docs/PDF.md, *A
 * PDF being analyzed*): a PDF is as long as the workspace of some tab has
 * it - on its page or in its column, in front or not. Once none has, its
 * analysis ends (./compoundIndex `leaveIndex`); once one has it again -
 * its file opened again, its deletion undone - it goes on from where it
 * was (`returnIndex`), by the name it has there. A picture or a set made
 * from a PDF does not hold it: nothing of theirs waits for its pages.
 *
 * Told by the app's shell, which makes a tab's document and lets go of it
 * (`workspaceOpened`, `workspaceShut`). A document it was never told of
 * says nothing here.
 */
import type { DocumentStore } from "../../../../lib/doc";
import type { WorkspaceDocument } from "../document";
import { leaveIndex, returnIndex } from "./compoundIndex";
import { pdfNamed } from "./pdfAnalysis";

type Doc = DocumentStore<WorkspaceDocument>;

/** The workspaces open now, each with what stops listening to it. */
const open = new Map<Doc, () => void>();
/** What is done as each is shut (`whenShut`). */
const atShut = new WeakMap<Doc, (() => void)[]>();
/** The PDFs they had when last looked at, by SHA-256. */
let had: ReadonlySet<string> = new Set();

/** Each PDF open now, by its SHA-256, with its name where it is first held. */
function openNow(): Map<string, string> {
  const all = new Map<string, string>();
  for (const doc of open.keys()) for (const p of doc.getState().pdfs ?? []) if (!all.has(p.sha256)) all.set(p.sha256, p.name);
  return all;
}

let asked = false;
/** The PDFs open looked at once what goes on now is done: one taken from one workspace and put in another in one go was never shut. */
function look(): void {
  if (asked) return;
  asked = true;
  queueMicrotask(() => {
    asked = false;
    const now = openNow();
    const before = had;
    had = new Set(now.keys());
    for (const sha256 of before) if (!now.has(sha256)) leaveIndex(sha256);
    for (const [sha256, name] of now) {
      if (before.has(sha256)) continue;
      pdfNamed(sha256, name);
      returnIndex(sha256);
    }
  });
}

/** A workspace's document made for a tab: its PDFs are open from now on, those put in it later too. */
export function workspaceOpened(doc: Doc): void {
  if (open.has(doc)) return;
  let pdfs = doc.getState().pdfs;
  open.set(
    doc,
    doc.subscribe(() => {
      const now = doc.getState().pdfs;
      if (now === pdfs) return;
      pdfs = now;
      look();
    }),
  );
  look();
}

/** A tab's document let go of: its PDFs are open no longer, unless another workspace has them, and what was to be done as it is shut is. */
export function workspaceShut(doc: Doc): void {
  open.get(doc)?.();
  open.delete(doc);
  for (const f of atShut.get(doc) ?? []) f();
  atShut.delete(doc);
  look();
}

/** `f` done once, as workspace `doc` is shut: what goes on for it alone ended with it. */
export function whenShut(doc: Doc, f: () => void): void {
  const all = atShut.get(doc);
  if (all) all.push(f);
  else atShut.set(doc, [f]);
}
