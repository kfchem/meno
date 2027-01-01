import { motion } from "motion/react";
import { useLeaving } from "../../theme/leaving";
import { DROP } from "../../theme/motion";
import { useEffect, useRef } from "react";
import { useInFront } from "../../layouts/inFront";
import { jobFilesNamed, megabytes, mostSaid, noRoomWhere, type NoRoom } from "./workflow/keptJobs";
import { useHost } from "../../../lib/page/host";

/**
 * Asked before a save that takes a workspace past the size Settings says
 * (docs/FILE-IO.md, *A step's jobs*): about how large it comes to, its
 * largest steps by what their jobs' files add, and whether to keep no raw
 * outputs of those - or save it all, as it is. Nothing is left out unless
 * asked. Where a workspace's file has no room for every file of its steps'
 * jobs (`noRoom`), it says how many, and where they are, and offers to save
 * what fits. A card over the canvas, not a dialog, so that the steps it
 * names stay in view.
 */
export default function LargeWorkspaceAsk({
  bytes,
  threshold,
  steps,
  files,
  noRoom,
  onKeepNoRaw,
  onSaveAll,
  onCancel,
}: {
  bytes: number;
  threshold: number;
  /** The largest steps, by name - those that share a job together - with what their jobs' files add. */
  steps: { name: string; bytes: number; files: number }[];
  /** How many files it would hold, where there is no room for them all. */
  files?: number;
  noRoom?: NoRoom;
  onKeepNoRaw: () => void;
  onSaveAll: () => void;
  onCancel: () => void;
}) {
  const host = useHost();
  const firstRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    firstRef.current?.focus();
  }, []);
  // (Escape cancels while its tab is in front)
  const inFront = useInFront();
  // (as it goes it is answered: no key, no second click is its)
  const { leaving, held } = useLeaving();
  useEffect(() => {
    if (!inFront || leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onCancel();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [onCancel, inFront, leaving, host]);
  const byFiles = noRoom?.most === "files";
  const { files: n = 0, more, going = 0 } = noRoom ?? {};
  return (
    <motion.div
      role="dialog"
      aria-labelledby="large-workspace-title"
      {...DROP}
      {...held}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[420px] max-w-[90%] rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id="large-workspace-title" className="font-semibold mb-1">
        {!noRoom ? "A large workspace" : byFiles ? "Too many files for one workspace" : "Too large to open again"}
      </h2>
      <p className="text-gh-gray mb-2">
        {noRoom
          ? `With every file of its steps' jobs it would ${byFiles ? `hold ${more ? "more than " : ""}${(files ?? 0).toLocaleString("en")} files` : `come to about ${megabytes(bytes)}`}: ${mostSaid(noRoom.most)}.${steps.length ? " The largest steps:" : ""}`
          : `Saved, it comes to about ${megabytes(bytes)}, past ${megabytes(threshold)}. It keeps every file its steps' jobs wrote. The largest:`}
      </p>
      {steps.length > 0 && (
        <ul className="mb-2 text-gh-black">
          {steps.map((s, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{s.name}</span>
              <span className="shrink-0 tabular-nums text-gh-gray">{byFiles ? `${s.files.toLocaleString("en")} ${s.files === 1 ? "file" : "files"}` : megabytes(s.bytes)}</span>
            </li>
          ))}
        </ul>
      )}
      {noRoom && (
        <p className="text-gh-gray mb-2">
          {`Save what fits leaves out ${more ? "more than " : ""}${jobFilesNamed(n)}. ${noRoomWhere(noRoom)}${going ? " The file as it was is kept beside it." : ""}`}
        </p>
      )}
      {steps.length > 0 && (
        <p className="text-gh-gray mb-3">
          Raw outputs are kept as the programs wrote them, and can name this computer's user, host and folders. Without them, these steps keep what their
          jobs were given, what Meno read back, and their logs.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gray-100">
          Cancel
        </button>
        {steps.length > 0 && (
          <button onClick={onKeepNoRaw} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gray-100">
            Don't keep their raw outputs
          </button>
        )}
        <button ref={firstRef} onClick={onSaveAll} className="rounded-md border border-accel-base bg-accel-lightbase px-3 py-1.5 hover:brightness-95">
          {noRoom ? "Save what fits" : "Save it all"}
        </button>
      </div>
    </motion.div>
  );
}
