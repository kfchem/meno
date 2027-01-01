import { ChevronDownIcon } from "@heroicons/react/24/outline";
import type { NameKind } from "../../../lib/chem/names/write";
import type { NamesOfDrawn } from "./chem/namesOfDrawn";
import { useRowOpen } from "./choicesOpen";
import { ChoicesEasing } from "./MenuChoice";

/** Words under an item that come after the menu has opened: they ease in under it, the items below making room. */
export function NoteComing({ said }: { said: string | null | undefined }) {
  return (
    <div className="grid transition-[grid-template-rows,opacity] duration-200 ease-meno motion-reduce:transition-none" style={{ gridTemplateRows: said ? "1fr" : "0fr", opacity: said ? 1 : 0 }}>
      <div className="min-h-0 overflow-clip" style={{ width: 0, minWidth: "100%", height: "auto" }}>
        {said && <div className="px-3 pb-1.5 -mt-1 text-[11px] leading-4 text-gh-gray whitespace-normal">{said}</div>}
      </div>
    </div>
  );
}

/**
 * *Copy as name* and *Add name* (docs/EDITOR-2D.md, *What a right-click gives*): an item, pressed once, till it is known (`of`) that its
 * one structure has more than one name; then a chevron eases in on it, as high as it was, and it opens in place, as a set of choices does
 * (./MenuChoice), to the names themselves, the one given first on top. One pressed is taken, and the menu is done.
 */
export default function NamesRow({ name, of, take, done }: { name: string; of: NamesOfDrawn | null; take: (name?: string, kind?: NameKind) => void; done: () => void }) {
  const [open, setOpen] = useRowOpen(name);
  const none = of && "why" in of ? of.why : undefined;
  const each = of && "each" in of ? of.each : undefined;
  const taken = (...one: Parameters<typeof take>) => {
    done();
    take(...one);
  };
  return (
    <>
      <button
        role="menuitem"
        aria-haspopup={each ? "true" : undefined}
        aria-expanded={each ? open : undefined}
        disabled={none != null}
        // (the same button before and after: the keys stay on it)
        onClick={() => (each ? setOpen(!open) : taken())}
        className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none disabled:text-gh-gray disabled:hover:bg-transparent disabled:pointer-events-none"
      >
        <span>{name}</span>
        <ChevronDownIcon aria-hidden className={`h-3.5 w-3.5 text-gh-gray transition-[transform,opacity] duration-150 ease-meno ${each ? "opacity-100" : "opacity-0"} ${each && open ? "rotate-180" : ""}`} />
      </button>
      <NoteComing said={none != null ? `No name: ${none}` : of && "said" in of ? of.said : null} />
      {/* (as wide as the menu, never widening it: a name takes two lines at most, and is whole in its tip) */}
      <ChoicesEasing open={!!each && open} name={name} intoView className="w-0 min-w-full">
        {each?.map((o) => (
          <div key={o.name}>
            <button
              role="menuitem"
              data-tip={o.name}
              onClick={() => taken(o.name, o.kind)}
              className="w-full min-h-8 py-1.5 pl-6 pr-3 flex items-center text-left whitespace-normal text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base focus:bg-gh-base outline-none"
            >
              <span className="min-w-0 line-clamp-2 leading-5 [overflow-wrap:anywhere]">{o.name}</span>
            </button>
            {o.said && <div className="pl-6 pr-3 pb-1.5 -mt-1 text-[11px] leading-4 text-gh-gray whitespace-normal">{o.said}</div>}
          </div>
        ))}
      </ChoicesEasing>
    </>
  );
}
