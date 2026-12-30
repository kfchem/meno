import { useEffect, useState } from "react";
import { useOnline } from "../../../lib/plugins/listed";
import type { RoleId } from "../../../lib/plugins/roles";
import { addOffered, listShown, offeredHere } from "./offerSteps";
import { doorFor } from "./parts/asked";
import { part } from "./parts/registry";
import { useEditorStoreIfAny } from "./store";

const BUTTON = "shrink-0 rounded-md border border-gh-line px-2 py-0.5 transition-colors duration-150 ease-meno hover:bg-gh-base disabled:opacity-60";

/**
 * What the canvas offers where a role is asked of and no plugin here fills
 * it (docs/PLUGINS.md, *Plugins online*): the plugins online that fill it,
 * each to add - got, then set up as any plugin is, asking first - and,
 * where the list of them is not here yet, the button that lists them,
 * asking first too. Nothing is fetched without the person's consent: asked
 * first, or given for the list already. Nothing is added of itself. Added,
 * it says so to the caller (`done`), which lets the line go. What lists them
 * may be still to come where the page is not Meno's (./parts/plugins): asked
 * for as the line appears, and the button says that it lists them from the
 * press on, whether or not it is there.
 */
export default function RoleOffer({ role, done }: { role: RoleId; done: () => void }) {
  const online = useOnline();
  const page = useEditorStoreIfAny();
  const [coming, setComing] = useState(false);
  const [getting, setGetting] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => listShown(), []);
  const list = () => {
    const there = part("plugins");
    if (there) return void there.listOnline(true);
    setComing(true);
    void doorFor("plugins", page).then((door) => {
      setComing(false);
      void door?.listOnline(true);
    });
  };
  if (online.state !== "listed" || !online.catalogue) {
    const listing = coming || online.state === "listing";
    return (
      <>
        <button
          disabled={listing}
          onClick={(e) => {
            e.stopPropagation();
            list();
          }}
          className={BUTTON}
        >
          {listing ? "Listing the plugins online…" : "List the plugins online"}
        </button>
        {online.state === "failed" && online.problem && <span className="text-accel-accent">{online.problem}</span>}
      </>
    );
  }
  const entries = offeredHere(role, online.catalogue);
  if (!entries.length) return <span className="text-gh-gray">No plugin online does it yet.</span>;
  return (
    <>
      {entries.map((entry) => (
        <button
          key={entry.id}
          disabled={getting != null}
          onClick={(e) => {
            e.stopPropagation();
            setGetting(entry.id);
            setProblem(null);
            void addOffered(entry, done, setProblem).finally(() => setGetting(null));
          }}
          className={BUTTON}
        >
          {getting === entry.id ? `Adding ${entry.name}…` : `Add ${entry.name}`}
        </button>
      ))}
      {problem && <span className="text-accel-accent">{problem}</span>}
    </>
  );
}
