import { useCallback, useEffect, useState } from "react";
import { defaultsNote, defaultsState, offerMeno, openDefaultApps, rowFor, makeDefaultAgain, pressUseMeno, WAITING, withdrawMeno, type DefaultsState, type FormatDefault } from "../../../lib/defaultApps";
import { useAppSettings } from "../../../lib/settings/appSettings";

/** What opens a format now - or, while the system is asked, that Meno waits for it; the one eased in for the other. */
export function FormatOpens({ meno, opens, waiting }: { meno: boolean; opens: string; waiting: boolean }) {
  const text = waiting ? WAITING : opens;
  return (
    <span key={text} className={`meno-fade-in text-xs ${meno && !waiting ? "text-gh-black" : "text-gh-gray"}`}>
      {text}
    </span>
  );
}

/**
 * Files in Settings, *Opening files*: each format Meno is offered for, the
 * app that opens it now, and a button to make it Meno - or, on macOS, the
 * app it replaced again (lib/defaultApps). What the system says is read
 * again whenever Meno comes back to the front, so a default changed
 * elsewhere shows as it is.
 */
export default function DefaultAppSettings() {
  const [state, setState] = useState<DefaultsState | null>(null);
  const [busy, setBusy] = useState<{ ext: string; waits: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const files = useAppSettings((s) => s.files);
  const setFiles = useAppSettings((s) => s.setFiles);

  const read = useCallback(() => {
    void defaultsState().then(setState, (e) => setError(String(e)));
  }, []);
  useEffect(() => {
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, [read]);

  const act = async (f: FormatDefault, id: string) => {
    // (only these two wait on the system's answer, its own question up meanwhile)
    setBusy({ ext: f.ext, waits: id === "use" || id === "back" });
    setError(null);
    setSaid(null);
    try {
      if (id === "use") await pressUseMeno(f, files.before, (before) => setFiles({ ...useAppSettings.getState().files, before }));
      else if (id === "back") {
        const again = await makeDefaultAgain(f.ext, files.before);
        setFiles({ ...files, before: again.before });
        if (again.said) setSaid(again.said);
      } else if (id === "offer") await offerMeno(f.ext);
      else if (id === "settings") await openDefaultApps();
      else if (id === "withdraw") await withdrawMeno(f.ext);
    } catch (e) {
      setError(`.${f.ext}: ${String(e)}`);
    } finally {
      setBusy(null);
      read();
    }
  };

  if (!state) return null;
  // (Windows: whether a format is the last Meno is offered for - stopping then takes Meno out of Default apps)
  const lastOffered = state.formats.filter((f) => f.offered).length === 1;
  return (
    <div>
      {state.formats.length > 0 && (
        <div className="rounded-lg border border-gh-line bg-white divide-y divide-gh-line">
          {state.formats.map((f) => {
            const row = rowFor(state.can, f, files.before?.[f.ext], lastOffered);
            return (
              <div key={f.ext} className="px-4 py-2">
                <div className="grid grid-cols-[5rem_minmax(8rem,1fr)_auto] gap-4 items-center">
                  <span className="text-sm text-gh-black">.{f.ext}</span>
                  <FormatOpens meno={f.meno} opens={row.opens} waiting={busy?.ext === f.ext && busy.waits} />
                  <span className="flex gap-2">
                    {row.actions.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        disabled={busy != null}
                        onClick={() => void act(f, a.id)}
                        className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50"
                      >
                        {a.label}
                      </button>
                    ))}
                  </span>
                </div>
                {row.note && <p className="mt-1 text-xs text-gh-gray">{row.note}</p>}
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-xs text-gh-gray">{defaultsNote(state)}</p>
      {said && <p className="mt-1 text-xs text-gh-gray">{said}</p>}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
