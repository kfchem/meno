import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../../lib/chem/style";
import { BALL_AND_STICK, DEFAULT_STYLE_3D_CHOICE, style3dOf, type Style3DChoice } from "../../../lib/chem/style3d";
import { useAppSettings } from "../../../lib/settings/appSettings";
import Style3DEditor from "./Style3DEditor";
import StyleEditor from "./StyleEditor";
import StyleFileAsk from "./StyleFileAsk";
import StylePicker3D from "./StylePicker3D";
import { afterAnswer, withAsked } from "./styleAsks";
import { chosenCard, givenRole, presetCards, styleMenuItems3d } from "./styleMenus";

// Vitest runs in Node, with no page to mount on: the server's renderer
// draws each, and what it shows is read off that.

const none = () => {};
const was = useAppSettings.getState().ownDrawingStyles;
afterEach(() => useAppSettings.setState({ ownDrawingStyles: was }));

const withOwn: Style3DChoice = { ...DEFAULT_STYLE_3D_CHOICE, own: [{ id: "own-00000000-0000-4000-8000-000000000001", name: "Lab figures", look: { ...BALL_AND_STICK, ballScale: 0.16 } }] };

describe("Settings' 3D styles", () => {
  it("show the primary and the secondary in their slots, and every other style below - the built-in ones, then the user's own", () => {
    const html = renderToString(<StylePicker3D choice={withOwn} style={style3dOf(withOwn)} editing="balls" onEdit={none} onChange={none} />);
    expect(html).toContain('aria-label="Primary: Ball and stick"');
    expect(html).toContain('aria-label="Secondary: Space-filling"');
    const listed = [...html.matchAll(/role="listitem" tabindex="0" aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(listed).toEqual(["Glossy", "Outlined", "Print", "Pastel", "Model kit", "Sticks", "Lab figures"]);
    expect(html.match(/Built in/g)).toHaveLength(6);
    expect(html.match(/Your own/g)).toHaveLength(1);
  });

  it("offer, on a style's menu, its roles, Duplicate and Export - and Rename and Delete for the user's own alone", () => {
    const run = { onUse: none, onDuplicate: none, onExport: none, onRename: none, onDelete: none };
    const of = (role: "primary" | null, own: boolean) => styleMenuItems3d(role, own, run).map((i) => (i.disabled ? `(${i.name})` : i.name));
    expect(of("primary", false)).toEqual(["(Use as primary)", "Use as secondary", "Duplicate", "Export style…"]);
    expect(of(null, true)).toEqual(["Use as primary", "Use as secondary", "Duplicate", "Export style…", "Rename", "Delete"]);
  });
});

describe("a style given a slot", () => {
  it("is the one the editor sets and shows at once, whichever slot, the one it replaces going to the list", () => {
    const first = givenRole(DEFAULT_STYLE_3D_CHOICE, "primary", "print");
    expect(first.next.primary).toBe("print");
    expect(first.next.secondary).toBe(DEFAULT_STYLE_3D_CHOICE.secondary);
    expect(first.shown).toBe("print");
    const second = givenRole(first.next, "secondary", "pastel");
    expect([second.next.primary, second.next.secondary, second.shown]).toEqual(["print", "pastel", "pastel"]);
  });

  it("is, where it came from the other slot, shown as it lands there, the two changing places", () => {
    const c = DEFAULT_STYLE_3D_CHOICE;
    const swapped = givenRole(c, "primary", c.secondary);
    expect([swapped.next.primary, swapped.next.secondary, swapped.shown]).toEqual([c.secondary, c.primary, c.secondary]);
  });

  it("starts the editor on the primary, its preview named for it and drawn in it", () => {
    const choice = givenRole(DEFAULT_STYLE_3D_CHOICE, "primary", "print").next;
    const html = renderToString(<Style3DEditor choice={choice} onChange={none} />);
    expect(html).toContain('aria-label="A molecule drawn in Print"');
  });
});

describe("the drawing styles to pick from", () => {
  it("are the built-in presets, then the user's own - and a workspace's own style this computer has not got", () => {
    const own = [{ id: "own-00000000-0000-4000-8000-000000000001", name: "Group style", style: STYLE_PRESETS[2].style }];
    const cards = (choice: Parameters<typeof presetCards>[1]) => presetCards(own, choice).map((c) => `${c.name}:${c.whose}`);
    expect(cards({ preset: "meno", changes: {} })).toEqual(["Meno:built", "ACS 1996:built", "RSC:built", "Wiley:built", "Nature:built", "Slides:built", "Group style:own"]);
    expect(cards({ preset: "own-00000000-0000-4000-8000-000000000007", changes: {}, own: { name: "Their style", style: STYLE_PRESETS[3].style } }).slice(-1)).toEqual(["Their style:workspace"]);
    // (one the user has: listed once)
    expect(cards({ preset: "own-00000000-0000-4000-8000-000000000001", changes: {}, own: { name: "Group style", style: STYLE_PRESETS[2].style } })).toHaveLength(7);
  });

  it("tell a carried own style from the user's own of the same id by what it is - each its own card, the one used chosen", () => {
    const own = [{ id: "own-00000000-0000-4000-8000-000000000001", name: "Group style", style: STYLE_PRESETS[2].style }];
    // (as it is: the user's own card, chosen; no other)
    const same = { preset: "own-00000000-0000-4000-8000-000000000001", changes: {}, own: { name: "Group style", style: STYLE_PRESETS[2].style } };
    expect(chosenCard(own, same)).toBe("own-00000000-0000-4000-8000-000000000001");
    expect(presetCards(own, same).filter((c) => c.whose !== "built")).toHaveLength(1);
    // (other than it: the workspace's, a card of its own, chosen - the user's own as it is, beside it, to be picked)
    const other = { preset: "own-00000000-0000-4000-8000-000000000001", changes: {}, own: { name: "Group style", style: { ...STYLE_PRESETS[2].style, bondLengthPt: 9 } } };
    const cards = presetCards(own, other);
    expect(cards.filter((c) => c.whose !== "built").map((c) => [c.key, c.whose, c.style.bondLengthPt])).toEqual([
      ["own-00000000-0000-4000-8000-000000000001", "own", STYLE_PRESETS[2].style.bondLengthPt],
      ["workspace:own-00000000-0000-4000-8000-000000000001", "workspace", 9],
    ]);
    expect(chosenCard(own, other)).toBe("workspace:own-00000000-0000-4000-8000-000000000001");
    // (renamed here since: the workspace's, apart too)
    expect(chosenCard(own, { ...same, own: { ...same.own, name: "Old name" } })).toBe("workspace:own-00000000-0000-4000-8000-000000000001");
  });

  it("show the workspace's own style - carried by it - where this computer has not got it", () => {
    useAppSettings.setState({ ownDrawingStyles: [] });
    const choice = { preset: "own-00000000-0000-4000-8000-000000000007", changes: {}, own: { name: "Their style", style: STYLE_PRESETS[3].style } };
    const html = renderToString(<StyleEditor choice={choice} onChange={none} layout="narrow" />);
    expect(html).toContain("Their style");
    expect(html).toContain("In this workspace");
    expect(html).toContain("Save as style…");
  });
});

describe("a style file, opened", () => {
  const file = { drawing: [{ name: "Group figures", style: STYLE_PRESETS[0].style }], molecules3d: [{ name: "Group 3D", look: BALL_AND_STICK }] };

  it("asks whether to add its styles, by their names", () => {
    const html = renderToString(<StyleFileAsk file={file} picture={null} canUse onAdd={none} onCancel={none} />).replace(/<!-- -->/g, "");
    expect(html).toContain("Add the styles Group figures and Group 3D to your styles?");
    expect([...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1])).toEqual(["Cancel", "Add and use", "Add"]);
  });

  it("offers no use for a drawing style where no workspace is in front", () => {
    const html = renderToString(<StyleFileAsk file={{ ...file, molecules3d: [] }} picture={null} canUse={false} onAdd={none} onCancel={none} />).replace(/<!-- -->/g, "");
    expect(html).toContain("Add the style Group figures to your styles?");
    expect(html).not.toContain("Add and use");
  });
});

describe("style files opened together", () => {
  it("are each asked about in turn, in the order they came - none lost", () => {
    let waiting: string[] = [];
    waiting = withAsked(waiting, "lab.meno");
    waiting = withAsked(waiting, "group.meno");
    expect(waiting[0]).toBe("lab.meno");
    waiting = afterAnswer(waiting);
    expect(waiting).toEqual(["group.meno"]);
    expect(afterAnswer(waiting)).toEqual([]);
  });
});
