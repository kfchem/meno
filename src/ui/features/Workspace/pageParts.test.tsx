// What a workspace's page offers with the app's parts, and as the drawing alone, in a page that is not Meno's (./pageParts).
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import PartMenu from "./PartMenu";
import QuickAdd from "./QuickAdd";
import { PagePartsGiven, type PageParts } from "./pageParts";

const none = () => {};

const names = (html: string, of: RegExp) => [...html.matchAll(of)].map((m) => m[1]);

function quickAdd(parts: PageParts): string[] {
  const html = renderToString(
    <PagePartsGiven.Provider value={parts}>
      <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={async () => {}} onStep={none} onClose={none} />
    </PagePartsGiven.Provider>,
  );
  return names(html, /<button[^>]*aria-label="([^"]+)"/g);
}

function menu(parts: PageParts): string {
  return renderToString(
    <PagePartsGiven.Provider value={parts}>
      <PartMenu
        scope={{ menu: "structure", thing: "", count: "These structures", more: false, ofKind: "", whole: true }}
        target={{ kind: "atom", id: 1, selection: "here", at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 } }}
        pageMap={{ held: { standing: "ready", shown: true, maps: 1, chosen: 0, onShow: none, onOther: none, onExport: none } }}
        onDelete={none}
        onCleanUp={none}
        onMake3d={none}
        onTurnOver={none}
        onCharge={none}
        onRadical={none}
        radical={false}
        onArrowStyle={none}
        onEditText={none}
        onRunStep={none}
        onStepOptions={none}
        onSaveAbbreviation={none}
        onSaveTemplate={none}
        clipboard={{ onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none }}
        onClose={none}
      />
    </PagePartsGiven.Provider>,
  );
}

it("Quick Add on the drawing alone has all that draws, and no conversation, calculation or slide", () => {
  const [all, drawing] = [quickAdd("all"), quickAdd("drawing")];
  const left = ["Conversation", "Slide", "Print frame", "Column print frame", "Calculations"];
  expect(all).toEqual(expect.arrayContaining(left));
  expect(drawing).toEqual(all.filter((name) => !left.includes(name)));
});

it("the menu of the page with the drawing alone cleans up, and makes nothing in 3D", () => {
  expect(menu("all")).toContain("3D structure");
  expect(menu("drawing")).toContain("Clean up these structures");
  expect(menu("drawing")).not.toContain("3D structure");
  // (nor writes a mapped reaction in 3D, its map shown and hidden all the same)
  expect(menu("all")).toContain("Export reaction in 3D");
  expect(menu("drawing")).not.toContain("in 3D");
  expect(menu("drawing")).toContain("Hide atom map");
});
