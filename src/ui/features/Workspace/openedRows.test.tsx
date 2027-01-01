/**
 * The rows of a right-click menu that open in place, all by one rule (./MenuChoice `ChoicesEasing`): what opens is as high as what
 * it holds - a line that comes into it later has its room - and no part of the menu that is cut off at its edge can be scrolled, so
 * that a field that takes the keys as its row opens stands where it opened. Each menu is mounted into a stand-in document
 * (src/test/fakeDom) and every row of it that opens is pressed. Nothing is laid out there: the heights read are those set.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { rowsFor } from "../../../lib/chem/cleanUpOptions";
import type { NamesOfDrawn } from "./chem/namesOfDrawn";
import PartMenu, { type MenuTarget } from "./PartMenu";
import WordsFont from "./WordsFont";
import { EditorProvider } from "./store";

// (what eases stands at once where it eases to: no frame is drawn here)
vi.mock("motion/react", async (importOriginal) => {
  const { createElement } = await import("react");
  type Eased = { animate?: object; style?: object; initial?: unknown; exit?: unknown; transition?: unknown; onAnimationComplete?: unknown; children?: unknown };
  const kinds = new Map<string, (p: Eased) => unknown>();
  const eased = (tag: string) => {
    if (!kinds.has(tag)) kinds.set(tag, ({ animate, style, initial: _i, exit: _e, transition: _t, onAnimationComplete: _c, ...rest }) => createElement(tag, { ...rest, style: { ...style, ...animate } }));
    return kinds.get(tag);
  };
  return { ...(await importOriginal<object>()), motion: new Proxy({}, { get: (_, tag: string) => eased(tag) }), AnimatePresence: ({ children }: Eased) => children };
});
const none = () => {};
type Given = ComponentProps<typeof PartMenu>;

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  vi.restoreAllMocks();
});

const target = (t: Partial<MenuTarget>): MenuTarget => ({ kind: null, id: null, selection: "none", at: { x: 0, y: 0 }, x: 10, y: 10, within: { width: 800, height: 600 }, ...t });

/** The menu on `t`, mounted: the whole of it, and it drawn again with more given. */
async function mounted(t: MenuTarget, extra: Partial<Given>) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  const drawn = (more: Partial<Given>) =>
    act(async () =>
      root.render(
        <PartMenu
          target={t}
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
          {...more}
        />,
      ),
    );
  await drawn(extra);
  return { at, again: drawn };
}

/** Every element under `at`. */
const everything = (at: FakeNode): FakeNode[] => at.childNodes.flatMap((c) => (c.nodeType === 1 ? [c, ...everything(c)] : []));
const classes = (el: FakeNode) => (el.getAttribute("class") ?? "").split(/\s+/);
const pressed = (el: FakeNode) =>
  act(async () => {
    const props = Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as { onClick: (e: unknown) => void };
    props.onClick({ detail: 1, button: 0, preventDefault() {}, stopPropagation() {} });
  });
const row = (at: FakeNode, name: string) => {
  const b = at.all("button").find((x) => x.childNodes[0]?.textContent === name || x.getAttribute("aria-label") === name);
  if (!b) throw new Error(`no row ${name}: ${at.all("button").map((x) => x.textContent || x.getAttribute("aria-label")).join(" | ")}`);
  return b;
};

/** What of `at` breaks the rule: cut off in a box that can still be scrolled, or cut off at a height that is not its own. */
const broken = (at: FakeNode) =>
  everything(at).flatMap((el) => {
    const c = classes(el);
    const said = el.getAttribute("aria-label") ?? el.textContent.slice(0, 40);
    if (c.includes("overflow-hidden")) return [`${said}: can be scrolled`];
    // (a row of icons, all one height, has that height)
    if (c.includes("overflow-clip") && el.getAttribute("aria-label") !== "Other kinds" && el.style.height !== "auto") return [`${said}: ${el.style.height} high`];
    return [];
  });

/** A scheme's arrow, its compounds numbered from 1, `count` numbers in words read as theirs. */
const scheme = (count: number) => ({
  arrow: {
    kind: null, setKind: none, heads: 1, setHeads: none, full: false, setFull: none, dash: false, setDash: none, weight: "regular", setWeight: none,
    numberCompounds: { from: 1, run: none, ...(count ? { found: { count, tie: none, light: none } } : {}) },
  } as never,
});
const arrow = target({ kind: "arrow", id: 1 });

describe("a menu's rows that open in place", () => {
  it("Number compounds opens as high as what it holds: the field, the numbers in words read as these and Tie them", async () => {
    const { at } = await mounted(arrow, scheme(13));
    await pressed(row(at, "Number compounds"));
    const part = everything(at).find((el) => el.getAttribute("role") === "group" && el.getAttribute("aria-label") === "Number compounds")!;
    expect(part.style.height).toBe("auto");
    expect(part.textContent).toContain("Start at");
    expect(part.textContent).toContain("13 numbers in words read as these");
    expect(part.textContent).toContain("Tie them");
    expect(broken(at)).toEqual([]);
  });

  it("numbers found while it is open come into it, and it has their room; gone, it is as high as the field alone", async () => {
    const { at, again } = await mounted(arrow, scheme(0));
    await pressed(row(at, "Number compounds"));
    expect(at.textContent).not.toContain("Tie them");
    await again(scheme(2));
    expect(at.textContent).toContain("Tie them");
    expect(broken(at)).toEqual([]);
    await again(scheme(0));
    expect(at.textContent).toContain("Start at");
    expect(at.textContent).not.toContain("Tie them");
    expect(broken(at)).toEqual([]);
  });

  it("a field that takes the keys as its row opens scrolls nothing", async () => {
    const focused = vi.spyOn(FakeNode.prototype, "focus");
    const { at } = await mounted(arrow, scheme(13));
    focused.mockClear();
    await pressed(row(at, "Number compounds"));
    expect(focused.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect((focused.mock.contexts[0] as unknown as FakeNode).getAttribute("aria-label")).toBe("Start at");
    expect(at.all("input").filter((i) => i.hasAttribute("autofocus"))).toEqual([]);
  });

  const frame = { paper: { width: 84 }, onPrint: none, onPaper: none, onSelectOn: none };
  const menus: [string, MenuTarget, Partial<Given>, number][] = [
    ["an arrow", arrow, scheme(3), 4],
    ["a print frame", target({ kind: "slide", id: 1, selection: "here" }), { printFrame: frame, onExport: none } as never, 2],
    ["words", target({ kind: "caption", id: 1 }), { words: { font: <EditorProvider tabId="t"><WordsFont id={1} label={10} drawing="Arial" onSize={none} onLines={none} onFont={none} /></EditorProvider>, bold: false, italic: false, list: false, onBold: none, onItalic: none, onList: none } } as never, 3],
    ["a structure", target({ kind: "atom", id: 1, selection: "here", drawing: true }), { scope: { menu: "structure", thing: "This structure", count: "This structure", more: true, ofKind: "6 atoms", whole: true }, cleanUpWith: { rows: rowsFor({ whole: true, sugar: true, turnable: false, bond: false, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false }), run: none } } as never, 1],
    ["a bond", target({ kind: "bond", id: 2 }), { bondKind: { current: "dashed", choose: none } } as never, 0],
  ];
  it.each(menus)("on %s: each, opened, is as high as what it holds, and none can be scrolled", async (_, t, extra, least) => {
    const { at } = await mounted(t, extra);
    expect(broken(at)).toEqual([]);
    const opens = at.all("button").filter((b) => b.getAttribute("aria-expanded") === "false" || b.textContent === "Number compounds").map((b) => b.childNodes[0].textContent);
    expect(opens.length).toBeGreaterThanOrEqual(least);
    for (const name of opens) {
      await pressed(row(at, name));
      expect([name, broken(at)]).toEqual([name, []]);
    }
  });
});

describe("Add name, on the menu of a structure", () => {
  const nameRows = (found: NamesOfDrawn) => ({ of: async () => found, add: none });
  const under = (at: FakeNode, name: string) => row(at, name).nextSibling?.textContent ?? "";
  const whole = target({ selection: "here", drawing: true });

  it("is greyed where there is none, and says why; says a name that may not be the preferred one", async () => {
    const no = await mounted(whole, { nameRows: nameRows({ why: "Meno does not name this yet." }) });
    expect([under(no.at, "Add name"), row(no.at, "Add name").hasAttribute("disabled")]).toEqual(["No name: Meno does not name this yet.", true]);
    const so = await mounted(whole, { nameRows: nameRows({ text: "ethane", said: "A right name, though it may not be the preferred one." }) });
    expect([under(so.at, "Add name"), row(so.at, "Add name").hasAttribute("disabled")]).toEqual(["A right name, though it may not be the preferred one.", false]);
  });

  it("is Remove name where it has one, saying why an empty one is empty", async () => {
    const { at } = await mounted(whole, { nameRows: { of: async () => ({ why: "Meno does not name this yet." }), remove: none } });
    expect([under(at, "Remove name"), row(at, "Remove name").hasAttribute("disabled")]).toEqual(["No name: Meno does not name this yet.", false]);
  });
});

describe("Copy as name, on the menu of whole structures", () => {
  const whole = target({ selection: "here", drawing: true });
  const clipboard = (found: NamesOfDrawn) => ({ onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none, onCopyName: none, nameOf: async () => found });
  const under = (at: FakeNode) => row(at, "Copy as name").nextSibling?.textContent ?? "";

  it("says under it why there is no name, and is not to be pressed then", async () => {
    const { at } = await mounted(whole, { clipboard: clipboard({ why: "Meno does not name this yet." }) });
    expect(under(at)).toBe("No name: Meno does not name this yet.");
    expect(row(at, "Copy as name").hasAttribute("disabled")).toBe(true);
    expect(broken(at)).toEqual([]);
  });

  it("says under it where the name may not be the preferred one, and nothing where it is", async () => {
    const said = "A right name, though it may not be the preferred one.";
    expect(under((await mounted(whole, { clipboard: clipboard({ text: "ethanol", said }) })).at)).toBe(said);
    expect(under((await mounted(whole, { clipboard: clipboard({ text: "ethanol" }) })).at)).toBe("");
  });
});

describe("a structure's two names, on Copy as name and on Add name", () => {
  const whole = target({ selection: "here", drawing: true });
  const [first, other] = ["17\u03b2-hydroxyandrost-4-en-3-one", "(a name of the systematic rules, as long as such names are)"];
  const two: NamesOfDrawn = { text: first, each: [{ name: first, kind: "class" }, { name: other, kind: "systematic", said: "Said of it." }] };
  const chevron = (b: FakeNode) => /(^| )opacity-100( |$)/.test(b.all("svg")[0]?.getAttribute("class") ?? "");

  for (const name of ["Copy as name", "Add name"]) {
    const given = (of: () => Promise<NamesOfDrawn>, took: (...a: unknown[]) => void): Partial<Given> =>
      name === "Add name"
        ? { nameRows: { of, add: took } }
        : { clipboard: { onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none, onCopyName: took, nameOf: of } };

    it(`open in place under ${name}, and one pressed is taken and the menu done`, async () => {
      const [took, onClose] = [vi.fn(), vi.fn()];
      const { at } = await mounted(whole, { ...given(async () => two, took), onClose });
      const b = row(at, name);
      expect([chevron(b), b.getAttribute("aria-expanded"), b.textContent]).toEqual([true, "false", name]);
      await pressed(b);
      expect([took.mock.calls.length, onClose.mock.calls.length, b.getAttribute("aria-expanded")]).toEqual([0, 0, "true"]);
      const rows = at.all("button").filter((x) => [first, other].includes(x.textContent ?? ""));
      // (the first on top, each in two lines at most and whole in its tip)
      expect(rows.map((x) => [x.textContent, x.getAttribute("data-tip"), /line-clamp-2/.test(x.all("span")[0].getAttribute("class") ?? "")])).toEqual([[first, first, true], [other, other, true]]);
      expect(rows.map((x) => x.nextSibling?.textContent ?? "")).toEqual(["", "Said of it."]);
      expect(broken(at)).toEqual([]);
      await pressed(rows[1]);
      expect(onClose.mock.calls.length).toBe(1);
      expect(took.mock.calls).toEqual([name === "Add name" ? ["systematic"] : [other, "systematic"]]);
    });

    it(`are not waited for: ${name} pressed before they are known is done as with one name`, async () => {
      const [took, onClose] = [vi.fn(), vi.fn()];
      let come = (_: NamesOfDrawn) => {};
      const { at } = await mounted(whole, { ...given(() => new Promise((r) => (come = r)), took), onClose });
      const b = row(at, name);
      const tall = b.getAttribute("class");
      expect([chevron(b), b.getAttribute("aria-expanded")]).toEqual([false, null]);
      await pressed(b);
      expect([took.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 1]);
      await act(async () => come(two));
      // (the same button, as high as it was)
      expect([row(at, name) === b, b.getAttribute("class") === tall, chevron(b)]).toEqual([true, true, true]);
    });
  }
});
