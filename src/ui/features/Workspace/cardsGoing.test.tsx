import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { PresenceContext } from "motion/react";
import type { ReactElement } from "react";
import Ask3D from "./Ask3D";
import FoundCard from "./FoundCard";
import LargeWorkspaceAsk from "./LargeWorkspaceAsk";

// A card answered stays on the page while it fades (theme/motion `DROP`): it says so, and so takes no click, key or focus meanwhile
// (theme/leaving): a double-click's second would answer it again.

const none = () => undefined;
const CARDS: [string, ReactElement][] = [
  ["what a structure with open centres is made as in 3D", <Ask3D key="a" open={[{ atoms: [1], bonds: [], groups: [], isomers: 2 }]} onAll={none} onOne={none} onCancel={none} />],
  ["how a large workspace is saved", <LargeWorkspaceAsk key="b" bytes={5e8} threshold={1e8} steps={[]} onKeepNoRaw={none} onSaveAll={none} onCancel={none} />],
  ["what of a list is put down", <FoundCard key="c" id="found" title="2 structures" rows={2} row={(i) => i} placing={2} onPlace={none} onCancel={none} />],
];

describe("a card answered, as it goes out of view", () => {
  const drawn = (card: ReactElement, going: boolean) =>
    renderToString(<PresenceContext.Provider value={{ id: "t", initial: false, isPresent: !going, custom: undefined, onExitComplete: none, register: () => none } as never}>{card}</PresenceContext.Provider>);

  it.each(CARDS)("%s: it is going, and only then", (_, card) => {
    expect(drawn(card, true)).toContain("data-leaving");
    expect(drawn(card, false)).not.toContain("data-leaving");
  });
});
