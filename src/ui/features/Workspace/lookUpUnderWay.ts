/**
 * The names still being looked up once the Quick Add they were sent from
 * has closed, said on the page (docs/EDITOR-2D.md, *A name looked up*): on
 * the network's card for each, in the page's corner (../../network/askedOnPage),
 * with what is looked up, of whom, how long, and Stop, which lets it go.
 */
import { useAskedOnPage, type Asked } from "../../network/askedOnPage";
import { listSaid } from "./chem/nameLookup";
import type { LookUpUnderWay } from "./quickAddSmiles";

/** How long after Quick Add closed a look-up still going is said on the page, in ms: one answered sooner shows nothing. */
export const GOES_ON_MS = 250;

/** Where they are said: the network's cards, unless a test gives its own. */
type OnPage = Pick<ReturnType<typeof useAskedOnPage.getState>, "put" | "end" | "takeBack">;

/** A look-up said on the page once `GOES_ON_MS` have gone by with it still going, till it ends - or is taken back by its Stop there. */
export function goesOnSaid(under: LookUpUnderWay, page: OnPage = useAskedOnPage.getState()): void {
  let key: string | null = null;
  const stop = () => {
    if (key) page.takeBack(key);
    under.stop();
  };
  const timer = setTimeout(() => (key = page.put({ ...askedFor(under), stop })), GOES_ON_MS);
  const ended = () => {
    clearTimeout(timer);
    if (key) page.end(key);
  };
  void under.done.then(ended, ended);
}

/** What a look-up going on says - "Looking up “aspirin” at PubChem…" - and what it goes out as. */
const askedFor = ({ name, services, since }: LookUpUnderWay): Omit<Asked, "stop"> => ({
  said: { before: "Looking up “", name, after: `” at ${listSaid(services.map((s) => s.name))}…` },
  purposes: services.map((s) => s.purpose),
  since,
});
