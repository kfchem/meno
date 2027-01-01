import { motion } from "motion/react";
import { DROP } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { useEffect, useMemo, useState } from "react";
import { useCardEscape } from "../../controls/useCardEscape";
import { chargeText } from "../../../lib/chem/molecule";
import { FORMS, type SiteKind } from "../../../lib/chem/chainHydrogens";
import MenuChoice, { ChoicesEasing, type ChoiceSet } from "./MenuChoice";
import { ChoicesOpen } from "./choicesOpen";
import type { CardBeside } from "./components/cardBeside";
import { chosenOf, EACH, KIND_NAME, residueName, rowsOf, saidOfChains, saidOfWaters, totalOf, WATERS_AS, type ChainsAsked, type WatersAs } from "./chem/chainProtonation";

/**
 * A PDB entry's chains' hydrogens, chosen before they are added
 * (docs/WORKSPACE.md, *A protein's hydrogens*): a card over the canvas, as
 * a ligand's is (ProtonationCard). A row for each kind of residue, which
 * opens in place to the ways it can be - for all of them, or one by one,
 * each residue then a row of its own under it - and lights them on the
 * molecule while the pointer is over it. Every kind stands chosen but
 * histidine, and the hydrogens are added only once that is. It stands beside
 * the entry (`beside`), or at the canvas's side where that fills the view, the residues it lights beside it. Under the rows,
 * what of the chains is left as it is, by name; and the hydrogens and the
 * charge the choice gives. An entry with waters has a row for them, last:
 * as in the entry, with hydrogens, or taken off - alone, where its chains
 * have hydrogens already. While they are added it says what is being done,
 * its choices still; let go then, nothing is added.
 */
export default function ChainHydrogensCard({ asked: p, onAdd, onCancel, onMark, beside }: { asked: ChainsAsked; beside?: CardBeside; onAdd: (chosen: (string | null)[], waters: WatersAs) => Promise<void>; onCancel: () => void; onMark: (atoms: number[] | null) => void }) {
  // (going, it is answered no more as it fades - theme/leaving)
  const { held } = useLeaving();
  const { sites } = p.survey;
  const [chosen, setChosen] = useState<(string | null)[]>(() => sites.map((s) => s.start));
  const [watersAs, setWatersAs] = useState<WatersAs>("entry");
  // (the kinds whose residues are shown one by one; the row open among the kinds', and among each kind's residues)
  const [each, setEach] = useState<ReadonlySet<SiteKind>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [openIn, setOpenIn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => rowsOf(p.survey), [p]);
  const said = useMemo(() => [...saidOfChains(p), ...saidOfWaters(p, watersAs)], [p, watersAs]);
  const total = useMemo(() => totalOf(p, chosen, watersAs), [p, chosen, watersAs]);
  const waters = useMemo(() => {
    const all = new Set(p.waters.all);
    return p.of.biopolymer.residueOf.flatMap((r, i) => (all.has(r) ? [i] : []));
  }, [p]);
  const left = chosen.filter((c) => c == null).length;
  // (Escape shuts the row open, then lets the card go; while they are added, the card, and with it what is being done)
  useCardEscape(() => {
    if (busy) onCancel();
    else if (openIn) setOpenIn(null);
    else if (open) setOpen(null);
    else onCancel();
  });
  // (the molecule's atoms lit no more as the card goes)
  useEffect(() => () => onMark(null), [onMark]);

  const pick = (which: readonly number[], key: string) => setChosen((was) => was.map((c, k) => (which.includes(k) ? key : c)));
  const showEach = (kind: SiteKind, on: boolean) => {
    setOpenIn(null);
    setEach((was) => {
      const next = new Set(was);
      if (on) next.add(kind);
      else next.delete(kind);
      return next;
    });
  };
  /** One kind's row: the way all its residues are, or that they are chosen one by one. */
  const kindSet = (kind: SiteKind, its: readonly number[]): ChoiceSet => {
    const apart = each.has(kind);
    const same = its.every((k) => chosen[k] === chosen[its[0]]) ? chosen[its[0]] : undefined;
    return {
      name: `${KIND_NAME[kind]}, ${its.length}`,
      now: chosenOf(kind, its, chosen),
      options: [
        ...FORMS[kind].map((f) => ({
          name: f.name,
          on: !apart && same === f.key,
          pick: () => {
            pick(its, f.key);
            showEach(kind, false);
          },
        })),
        ...(its.length > 1 ? [{ name: EACH, on: apart, pick: () => showEach(kind, true) }] : []),
      ],
    };
  };
  /** What the choice gives: the hydrogens, with the charge of the chains given them, and the waters taken off. */
  const counted = ({ hydrogens, charge, off }: NonNullable<typeof total>) =>
    [
      ...(p.chains || hydrogens || !off ? [`${hydrogens.toLocaleString("en")} hydrogen${hydrogens === 1 ? "" : "s"}`] : []),
      ...(p.chains ? [`charge ${charge ? chargeText(charge) : "0"}`] : []),
      ...(off ? [`${off.toLocaleString("en")} water${off === 1 ? "" : "s"} taken off`] : []),
    ].join(", ");
  /** What is being done, while it is. */
  const doing = ({ hydrogens, off }: NonNullable<typeof total>) => {
    const [h, w] = [`${hydrogens.toLocaleString("en")} hydrogen${hydrogens === 1 ? "" : "s"}`, `${off.toLocaleString("en")} water${off === 1 ? "" : "s"}`];
    return hydrogens && off ? `Adding ${h}, taking off ${w}…` : off ? `Taking off ${w}…` : `Adding ${h}…`;
  };
  const add = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    onMark(null);
    try {
      await onAdd(chosen, watersAs);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const lit = (which: readonly number[]) => ({ onMouseEnter: () => onMark(which.flatMap((k) => sites[k].atoms)), onMouseLeave: () => onMark(null) });
  return (
    <motion.div
      role="dialog"
      aria-labelledby="chain-hydrogens-title"
      {...DROP}
      {...held}
      style={beside}
      className={`absolute ${beside ? "" : "top-3 right-3 max-h-[90%]"} z-50 w-[360px] max-w-[90%] flex flex-col rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black`}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id="chain-hydrogens-title" className="font-semibold mb-1">
        {p.chains ? "Hydrogens of its chains" : "Hydrogens of its waters"}
      </h2>
      <div className={`overflow-y-auto min-h-0 -mx-3 transition-opacity duration-150 ease-meno ${busy ? "opacity-50" : ""}`} inert={busy}>
        <ChoicesOpen value={{ open, setOpen }}>
          {rows.map(({ kind, sites: its }) => (
            <div key={kind}>
              <div {...lit(its)}>
                <MenuChoice set={kindSet(kind, its)} />
              </div>
              <ChoicesEasing open={each.has(kind)} name={`${KIND_NAME[kind]}, one by one`} className="pl-3">
                <ChoicesOpen value={{ open: openIn, setOpen: setOpenIn }}>
                  {its.map((k) => {
                    const name = residueName(p.of.biopolymer.residues[sites[k].residue]);
                    return (
                      <div key={k} {...lit([k])}>
                        <MenuChoice
                          set={{
                            name,
                            now: chosenOf(kind, [k], chosen),
                            options: FORMS[kind].map((f) => ({ name: f.name, on: chosen[k] === f.key, pick: () => pick([k], f.key) })),
                          }}
                        />
                      </div>
                    );
                  })}
                </ChoicesOpen>
              </ChoicesEasing>
            </div>
          ))}
          {p.waters.all.length > 0 && (
            <div onMouseEnter={() => onMark(waters)} onMouseLeave={() => onMark(null)}>
              <MenuChoice
                set={{
                  name: `Waters, ${p.waters.all.length.toLocaleString("en")}`,
                  now: WATERS_AS.find((w) => w.key === watersAs)!.name,
                  options: WATERS_AS.map((w) => ({ name: w.name, on: watersAs === w.key, pick: () => setWatersAs(w.key) })),
                }}
              />
            </div>
          )}
        </ChoicesOpen>
        {said.map((s) => (
          <p key={s.said} className="px-3 mt-2 text-xs text-gh-gray">
            {s.said}
            {s.residues.length ? ": " : ""}
            {s.residues.map((r, k) => (
              <span key={`${r.name} ${k}`} onMouseEnter={() => onMark(r.atoms)} onMouseLeave={() => onMark(null)} className="hover:text-gh-black">
                {r.name}
                {r.more ? ` ${r.more}` : ""}
                {k < s.residues.length - 1 ? "; " : ""}
              </span>
            ))}
          </p>
        ))}
      </div>
      <p className="mt-2 text-xs" aria-live="polite">
        {total ? (
          busy ? doing(total) : counted(total)
        ) : (
          <span className="text-gh-gray">{`${left.toLocaleString("en")} histidine${left === 1 ? "" : "s"} to choose`}</span>
        )}
      </p>
      {error && <p className="mt-1.5 text-xs text-accel-accent">{error}</p>}
      <div className="mt-2.5 flex justify-end gap-2">
        <button onClick={onCancel} className="h-7 px-2.5 rounded-md text-xs text-gh-gray hover:text-gh-black">
          Cancel
        </button>
        <button
          onClick={() => void add()}
          disabled={busy || (!total?.hydrogens && !total?.off)}
          className="h-7 px-3 rounded-md bg-accel-base text-white text-xs hover:opacity-90 disabled:opacity-40"
        >
          {!p.chains && watersAs === "off" ? "Take off" : "Add hydrogens"}
        </button>
      </div>
    </motion.div>
  );
}
