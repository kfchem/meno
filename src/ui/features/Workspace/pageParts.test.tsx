// What a workspace's page offers with the app's parts, and as the drawing alone, in a page that is not Meno's (./pageParts).
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import PartMenu from "./PartMenu";
import QuickAdd from "./QuickAdd";
import { EVERYTHING } from "../../../test/everyAbility";
import { none } from "../../../lib/platform/none";
import { EVERY_PART, PARTS, PagePartsGiven, offeredWith, ofPart, partsHere, type PageParts } from "./pageParts";

const nothing = () => {};

const names = (html: string, of: RegExp) => [...html.matchAll(of)].map((m) => m[1]);

function quickAdd(parts: PageParts): string[] {
  const html = renderToString(
    <PagePartsGiven.Provider value={partsHere(parts, EVERYTHING)}>
      <QuickAdd x={10} y={10} within={{ width: 800, height: 600 }} steps={[]} onChoose={nothing} onChain={nothing} onArrow={nothing} onShape={nothing} onSmiles={async () => {}} onStep={nothing} onClose={nothing} />
    </PagePartsGiven.Provider>,
  );
  return names(html, /<button[^>]*aria-label="([^"]+)"/g);
}

function menu(parts: PageParts): string {
  return renderToString(
    <PagePartsGiven.Provider value={partsHere(parts, EVERYTHING)}>
      <PartMenu
        scope={{ menu: "structure", thing: "", count: "These structures", more: false, ofKind: "", whole: true }}
        target={{ kind: "atom", id: 1, selection: "here", at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 } }}
        pageMap={{ held: { standing: "ready", shown: true, maps: 1, chosen: 0, onShow: nothing, onOther: nothing, onExport: nothing } }}
        onDelete={nothing}
        onCleanUp={nothing}
        onMake3d={nothing}
        onTurnOver={nothing}
        onCharge={nothing}
        onRadical={nothing}
        radical={false}
        onArrowStyle={nothing}
        onEditText={nothing}
        onRunStep={nothing}
        onStepOptions={nothing}
        onSaveAbbreviation={nothing}
        onSaveTemplate={nothing}
        clipboard={{ onCut: nothing, onCopy: nothing, onCopySmiles: nothing, onPaste: nothing, onSelectAll: nothing }}
        onClose={nothing}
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

it("every part is named once, with what it brings; all of them are given where the shell has everything, and the drawing always", () => {
  expect(Object.values(PARTS).every((p) => p.brings.endsWith("."))).toBe(true);
  expect(partsHere("all", EVERYTHING)).toEqual(EVERY_PART);
  expect([...partsHere([], EVERYTHING)]).toEqual(["drawing"]);
  expect([...partsHere("drawing", EVERYTHING)]).toEqual(["drawing"]);
  expect([...partsHere("slides", EVERYTHING)]).toEqual(["drawing", "slides"]);
  expect([...partsHere(["slides", "drawing"], EVERYTHING)]).toEqual(["drawing", "slides"]);
});

it("a part is not there where the shell has not what it cannot be without", () => {
  const without = { files: "files", pdf: "pdfs", jobs: "calculations", plugins: "conversations" } as const;
  for (const [ability, part] of Object.entries(without)) {
    const there = partsHere("all", { ...EVERYTHING, [ability]: null });
    expect([...EVERY_PART].filter((p) => !there.has(p))).toEqual([part]);
  }
  expect([...partsHere("all", none)].filter((p) => PARTS[p].needs.length)).toEqual([]);
});

it("an entry is offered with its part, one of two parts only with both; one that names none is of its list's", () => {
  const offered = offeredWith(new Set(["drawing", "molecules"]));
  expect([offered({ part: "drawing" }), offered({ part: "files" }), offered({ part: ["molecules", "files"] })]).toEqual([true, false, false]);
  expect(ofPart("steps", [{ name: "a" }, { name: "b", part: "files" as const }]).map((e) => e.part)).toEqual(["steps", "files"]);
});
