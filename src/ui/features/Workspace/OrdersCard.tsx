import { motion } from "motion/react";
import { DROP } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { useEffect, useRef, useState } from "react";
import { useInFront } from "../../layouts/inFront";
import { ordersRefused } from "./chem/bondOrders";
import { faultInField } from "./quickAddSmiles";
import { useHost } from "../../../lib/page/host";

/**
 * A ligand's bond orders, which its file does not give and its shape cannot
 * say - no hydrogens to go by (docs/WORKSPACE.md, *Hydrogens and bond
 * orders*) - given from a SMILES of it: a card over the canvas, as Export's
 * is, so that the molecule stays in view. Enter gives them; Escape, or
 * Cancel, lets it go; what went wrong is said in it, the characters at fault
 * selected in the field. Given, it goes (`onDone`) - or, where there is
 * something to know of them (`onGive`'s answer: a centre the molecule shows
 * nearly flat), says that first, until Done, Enter or Escape.
 */
export default function OrdersCard({ onGive, onDone }: { onGive: (smiles: string) => Promise<string | null>; onDone: () => void }) {
  const host = useHost();
  // (going, it is answered no more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  const [smiles, setSmiles] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toKnow, setToKnow] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  // (the keys given to the field as it opens, once: not again each time the
  // canvas round it is drawn, which took them from wherever they had been put)
  useEffect(() => {
    field.current?.focus();
  }, []);
  // (Escape lets it go while its tab is in front: in another tab it is that tab's, the card waiting)
  const inFront = useInFront();
  useEffect(() => {
    if (!inFront || leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // (taken: nothing behind it - the column - answers it too)
      e.preventDefault();
      onDone();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [onDone, inFront, leaving, host]);
  const give = async () => {
    if (!smiles.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const said = await onGive(smiles);
      if (said) setToKnow(said);
      else onDone();
    } catch (e: unknown) {
      const refused = ordersRefused(e);
      setError(refused.error);
      const fault = refused.place && field.current ? faultInField(field.current.value, smiles.trim(), refused.place) : null;
      if (fault) {
        field.current?.focus();
        field.current?.setSelectionRange(fault[0], fault[1]);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <motion.div
      role="dialog"
      aria-labelledby="orders-title"
      {...DROP}
      {...held}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[380px] max-w-[90%] rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id="orders-title" className="font-semibold mb-1">
        Bond orders from SMILES
      </h2>
      {toKnow ? (
        <>
          <p role="status" className="text-xs text-gh-black">
            {toKnow}
          </p>
          <div className="mt-2.5 flex justify-end">
            <button autoFocus onClick={onDone} className="h-7 px-3 rounded-md bg-accel-base text-white text-xs hover:opacity-90">
              Done
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-gh-gray mb-2">The SMILES of this molecule: its bonds are given its orders.</p>
          <input
            ref={field}
            value={smiles}
            onChange={(e) => setSmiles(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                // (this key alone: not also the press of Done, there in its place at once)
                e.preventDefault();
                void give();
              } else if (e.key === "Escape") onDone();
            }}
            spellCheck={false}
            aria-label="SMILES"
            className="w-full h-8 rounded-md border border-gh-line bg-white px-2 font-mono text-xs outline-none focus:border-accel-base focus:ring-2 focus:ring-accel-lightbase"
          />
          {error && <p className="mt-1.5 text-xs text-accel-accent">{error}</p>}
          <div className="mt-2.5 flex justify-end gap-2">
            <button onClick={onDone} className="h-7 px-2.5 rounded-md text-xs text-gh-gray hover:text-gh-black">
              Cancel
            </button>
            <button
              onClick={() => void give()}
              disabled={!smiles.trim() || busy}
              className="h-7 px-3 rounded-md bg-accel-base text-white text-xs hover:opacity-90 disabled:opacity-40"
            >
              {busy ? "Giving…" : "Give bond orders"}
            </button>
          </div>
        </>
      )}
    </motion.div>
  );
}
