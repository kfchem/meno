import { describe, expect, it } from "vitest";
import { colourMix } from "../../../theme/colors";
import { EASE, EASE_LEAVE, eased } from "../../../theme/motion";
import { FRAME_COLORS, FRAME_PX, frameLine, frameTabParts, LOOP_LINE, OUTWARD_LINE, tabCrossed, tabInside, tabSaidAt, tabSaidOf, tabStart, tabWidthPx, type FrameTab } from "./frameParts";
import { lookShaped } from "./faded";
import { FADE_MS } from "./presence";
import { NAME_DOWN, PX, TAB_INSET } from "../workflow/look";
import { pagePx } from "./units";
import { CURSORS } from "../../../theme/cursors";
import { textWidth } from "./texts";
import type { Box } from "./shapes";

const frame = (over: Partial<FrameTab> = {}): FrameTab => ({ key: "conversation:1", box: { x0: 0, y0: 0, x1: 20, y1: 10 }, tone: "rest", tab: { icon: "chat", name: "Esters", status: "through a model" }, ...over });

describe("a frame with its tab, drawn as a set's", () => {
  it("is a rounded box a hair thick, its line by its tone - nothing filled, so the page shows through", () => {
    for (const [tone, color] of [["rest", FRAME_COLORS.line], ["hover", FRAME_COLORS.hover], ["chosen", FRAME_COLORS.chosen]] as const) {
      const [box] = frameTabParts([frame({ tone })]).shapes as Box[];
      expect(box).toMatchObject({ kind: "box", key: "conversation:1:frame", x0: 0, y0: 0, x1: 20, y1: 10, radiusPx: FRAME_PX.radius, line: { widthPx: 1, color } });
      expect(box.fill).toBeUndefined();
    }
  });

  it("says along its top its icon, its name, its status - and its warning, in Meno's warning colour", () => {
    const read = frameTabParts([frame({ tab: { icon: "chat", name: "Esters", status: "talks", warn: "Sees the whole page" } })]);
    const mid = 10 - NAME_DOWN;
    expect(read.icons.map((i) => [i.icon, i.color, i.y])).toEqual([["chat", FRAME_COLORS.quiet, mid], ["warning", FRAME_COLORS.warn, mid]]);
    expect(read.texts.map((t) => [t.text, t.color, t.weight])).toEqual([["Esters", FRAME_COLORS.words, 500], ["talks", FRAME_COLORS.quiet, 400], ["Sees the whole page", FRAME_COLORS.warn, 400]]);
    // (in turn, left to right, from the tab's inset, each after a gap)
    const name = read.texts[0];
    expect(name.x).toBeCloseTo(TAB_INSET + pagePx(FRAME_PX.icon + FRAME_PX.gap));
    expect(read.texts[1].x).toBeCloseTo(name.x + pagePx(textWidth("Esters", 11, 500) + FRAME_PX.gap));
  });

  it("a set's: says its name and count from its padding, with no icon", () => {
    const set = frame({ key: "set:3", nameOnly: true, tab: { icon: "rings", name: "Input", status: "3 structures" } });
    const read = frameTabParts([set]);
    expect(read.icons).toEqual([]);
    expect(read.texts[0]).toMatchObject({ text: "Input", weight: 500 });
    expect(read.texts[0].x).toBeCloseTo(TAB_INSET);
    expect(read.texts[1].x).toBeCloseTo(TAB_INSET + pagePx(textWidth("Input", 11, 500) + FRAME_PX.gap));
    expect(tabWidthPx(set.tab, true)).toBeCloseTo(textWidth("Input", 11, 500) + FRAME_PX.gap + textWidth("3 structures", 11));
  });

  it("a set's is kept inside its frame: its name shortened first, then its count, all its words told for the tip; and as it is where there is room", () => {
    const tab = { icon: "copies", name: "Conformers lowest within the window", status: "600 conformers of 3 compounds" };
    const wide = (px: number) => ({ x0: 5, y0: 0, x1: 5 + 2 * TAB_INSET + pagePx(px), y1: 10 });
    const all = tabWidthPx(tab, true);
    expect(tabInside(tab, wide(all + 0.01))).toEqual({ tab });
    // (what stands at its right takes its part of the line)
    expect(tabInside(tab, wide(all + 100), 101).whole).toBe("Conformers lowest within the window \u00b7 600 conformers of 3 compounds");
    for (const [px, beside] of [[all - 1, 0], [260, 0], [260, 40], [200, 0], [98, 0]]) {
      const { tab: cut, whole } = tabInside(tab, wide(px), beside);
      expect(tabWidthPx(cut, true), `${px}`).toBeLessThanOrEqual(px - beside);
      expect([cut.name.endsWith("\u2026"), whole]).toEqual([true, `${tab.name} \u00b7 ${tab.status}`]);
      // (the count whole while a few letters of the name fit before it)
      expect(cut.status === tab.status, `${px}`).toBe(px - beside >= 40 + FRAME_PX.gap + textWidth(tab.status, 11));
    }
    // (a short name is left whole beside a count too long)
    expect(tabInside({ icon: "copies", name: "Input", status: tab.status }, wide(98)).tab.name).toBe("Input");
    expect(tabInside({ icon: "copies", name: tab.name }, wide(98)).tab.name).toMatch(/^Conformers.*\u2026$/);
  });

  it("starts its words where a set's name is written anew: the field over its tab stands where its name did (pageGl/PageField)", () => {
    const box = { x0: 3, y0: 0, x1: 23, y1: 10 };
    const set = frame({ key: "set:3", box, nameOnly: true, tab: { icon: "rings", name: "Input", status: "3 structures" } });
    const name = frameTabParts([set]).texts[0];
    expect([name.x, name.y]).toEqual([tabStart(box).x, tabStart(box).y]);
    expect(tabStart(box).y).toBeCloseTo(10 - NAME_DOWN, 12);
  });

  it("of the whole page, is its tab alone - a white box as wide as what it says - and takes the pointer there only", () => {
    const it = frame({ tabOnly: true, edges: true, tab: { icon: "chat", name: "Ideas", warn: "Sees the whole page" } });
    const parts = frameTabParts([it]);
    const [box] = parts.shapes as Box[];
    const width = TAB_INSET + pagePx(tabWidthPx(it.tab)) + TAB_INSET;
    expect(box).toMatchObject({ key: "conversation:1:tab", x0: 0, y0: 10 - 2 * NAME_DOWN, y1: 10, fill: FRAME_COLORS.fill });
    expect(box.x1).toBeCloseTo(width);
    // (no edges to size: it has no frame)
    expect(parts.regions.map((r) => r.part)).toEqual(["tab"]);
  });

  it("starts its tab's words as far from its left edge as its icon stands from its top - a conversation's and a set's alike", () => {
    // (11 px: the icon, 14 px, its middle NAME_DOWN down)
    expect(TAB_INSET).toBeCloseTo(11 * PX, 12);
    expect(TAB_INSET).toBeCloseTo(NAME_DOWN - pagePx(FRAME_PX.icon / 2), 12);
    const box = { x0: 3, y0: 0, x1: 23, y1: 10 };
    const talk = frameTabParts([frame({ box, outward: true })]);
    const icon = talk.icons[0];
    expect(icon.x - pagePx(FRAME_PX.icon / 2) - box.x0).toBeCloseTo(box.y1 - (icon.y + pagePx(FRAME_PX.icon / 2)), 12);
    // (a set's name where a conversation's icon starts)
    const set = frame({ key: "set:3", box, nameOnly: true, tab: { icon: "rings", name: "Input", status: "3 structures" } });
    expect(frameTabParts([set]).texts[0].x).toBeCloseTo(box.x0 + TAB_INSET, 12);
    // (a tab alone ends as far past its words as they start in: with its icon or without)
    for (const it of [frame({ box, tabOnly: true }), { ...set, tabOnly: true as const }]) {
      const [tab] = frameTabParts([it]).shapes as Box[];
      expect(tab.x1).toBeCloseTo(box.x0 + TAB_INSET + pagePx(tabWidthPx(it.tab, it.nameOnly)) + TAB_INSET, 12);
    }
  });

  it("takes the pointer at its tab, along its whole top, and - sized - at its eight edges; never inside", () => {
    const regions = frameTabParts([frame({ edges: true })]).regions;
    expect(regions.map((r) => r.part)).toEqual(["tab", "edge:n", "edge:s", "edge:e", "edge:w", "edge:ne", "edge:nw", "edge:se", "edge:sw"]);
    expect(regions[0]).toMatchObject({ rect: { x0: 0, y0: 10 - 2 * NAME_DOWN, x1: 20, y1: 10 } });
    expect(regions[1]).toMatchObject({ band: { widthPx: FRAME_PX.edge, side: "n" }, cursor: "updown" });
    // (Meno's own pointers at each, as a shape's handles have them: up and down, sideways, and aslant as each corner points on the screen)
    expect(Object.fromEntries(regions.slice(1).map((r) => [r.part, r.cursor]))).toEqual({
      "edge:n": "updown",
      "edge:s": "updown",
      "edge:e": "sideways",
      "edge:w": "sideways",
      "edge:ne": "corner-up",
      "edge:sw": "corner-up",
      "edge:nw": "corner-down",
      "edge:se": "corner-down",
    });
    for (const r of regions.slice(1)) expect(r.cursor! in CURSORS, r.part).toBe(true);
    expect(frameTabParts([frame()]).regions.map((r) => r.part)).toEqual(["tab"]);
  });

  it("is as present as the caller fades it: every part", () => {
    const parts = frameTabParts([frame({ opacity: 0.4, tab: { icon: "chat", name: "A", warn: "W" } })]);
    for (const p of [...parts.shapes, ...parts.texts, ...parts.icons]) expect(p.opacity, p.key).toBe(0.4);
  });

  it("going, is drawn but taken hold of nowhere", () => {
    const parts = frameTabParts([frame({ edges: true, noHits: true, opacity: 0.3 })]);
    expect([parts.shapes.length, parts.regions]).toEqual([1, []]);
  });
});

describe("an outward frame - what lies inside it may be sent away from this computer", () => {
  it("is never a set's hairline: dashed in Meno's colour, heavier pointed at and heavier still chosen, its weight eased between", () => {
    for (const tone of ["rest", "hover", "chosen"] as const) {
      const line = (frameTabParts([frame({ outward: true, tone })]).shapes[0] as Box).line!;
      expect(line).toMatchObject({ color: OUTWARD_LINE.color, dashed: OUTWARD_LINE.dashed, widthPx: OUTWARD_LINE[tone] });
      expect(line.dashed).toBeDefined();
      expect(frameLine({ tone }).dashed).toBeUndefined();
    }
    // (half-way from rest to pointed at: half-way in weight)
    expect(frameLine({ tone: "hover", outward: true, level: 0.5 }).widthPx).toBeCloseTo((OUTWARD_LINE.rest + OUTWARD_LINE.hover) / 2, 9);
    expect(frameLine({ tone: "chosen", outward: true, level: 1.5 }).widthPx).toBeCloseTo((OUTWARD_LINE.hover + OUTWARD_LINE.chosen) / 2, 9);
  });

  it("has its icon in Meno's colour, as its line is; of the whole page, its tab's box dashed the same", () => {
    expect(frameTabParts([frame({ outward: true })]).icons[0].color).toBe(OUTWARD_LINE.color);
    expect(frameTabParts([frame()]).icons[0].color).toBe(FRAME_COLORS.quiet);
    const tab = frameTabParts([frame({ outward: true, tabOnly: true })]).shapes[0] as Box;
    expect(tab.line).toMatchObject({ color: OUTWARD_LINE.color, dashed: OUTWARD_LINE.dashed });
  });
});

describe("a set's tab, at any zoom", () => {
  it("says its name and count in page pixels - as large on the page at every zoom, so on the screen in the zoom's ratio - and nothing else in their place", () => {
    const set = frame({ key: "set:3", nameOnly: true, tab: { icon: "rings", name: "Input", status: "3 structures" } });
    const parts = frameTabParts([set]);
    expect(parts.texts.map((t) => [t.text, t.sizePx])).toEqual([["Input", FRAME_PX.words], ["3 structures", FRAME_PX.words]]);
    expect(parts.icons).toEqual([]);
    // (a set's name 11 page px high: 11 screen px at a page scale of 1, 4.95 at 0.45, 2.2 at 0.2)
    for (const scale of [1, 0.45, 0.2]) expect(FRAME_PX.words * scale).toBeCloseTo(11 * scale, 12);
  });
});

describe("a Repeat's frame line", () => {
  it("is dashed and quiet, Meno's colour chosen - neither a set's hairline nor a conversation's", () => {
    const rest = frameLine({ tone: "rest", loop: true });
    expect(rest.dashed).toEqual(LOOP_LINE.dashed);
    expect(rest.color).toBe(FRAME_COLORS.quiet);
    expect(frameLine({ tone: "chosen", loop: true }).color).toBe(FRAME_COLORS.chosen);
    expect(rest.dashed).not.toEqual(OUTWARD_LINE.dashed);
  });
});

describe("a frame line eased between its looks", () => {
  const { line, hover, chosen, quiet } = FRAME_COLORS;
  it("is exactly today's tone colours and widths at the ends of each look", () => {
    for (const [tone, look] of [["rest", { pointed: 0, chosen: 0 }], ["hover", { pointed: 1, chosen: 0 }], ["chosen", { pointed: 0, chosen: 1 }], ["chosen", { pointed: 1, chosen: 1 }]] as const) {
      for (const loop of [undefined, true as const]) {
        expect(frameLine({ tone, look, ...(loop ? { loop } : {}) })).toEqual(frameLine({ tone, ...(loop ? { loop } : {}) }));
      }
    }
  });

  it("letting go of a chosen frame, the pointer away, goes straight to rest: halfway is the mix of those two, not pointed at", () => {
    expect(frameLine({ tone: "rest", look: { pointed: 0, chosen: 0.5 } }).color).toBe(colourMix(line, chosen, 0.5));
    expect(frameLine({ tone: "rest", look: { pointed: 0, chosen: 0.5 } }).color).not.toBe(hover);
  });

  it("letting go with the pointer on it goes from chosen to pointed at; pointed at halfway is halfway from rest", () => {
    expect(frameLine({ tone: "hover", look: { pointed: 1, chosen: 0.5 } }).color).toBe(colourMix(hover, chosen, 0.5));
    expect(frameLine({ tone: "hover", look: { pointed: 0.5, chosen: 0 } }).color).toBe(colourMix(line, hover, 0.5));
  });

  it("does the same for a Repeat's weight, and its colour goes quiet to Meno's colour by its chosen look alone", () => {
    expect(frameLine({ tone: "rest", loop: true, look: { pointed: 0, chosen: 0.5 } }).widthPx).toBe((LOOP_LINE.rest + LOOP_LINE.chosen) / 2);
    expect(frameLine({ tone: "hover", loop: true, look: { pointed: 0.5, chosen: 0 } })).toMatchObject({ widthPx: (LOOP_LINE.rest + LOOP_LINE.hover) / 2, color: quiet, dashed: LOOP_LINE.dashed });
    expect(frameLine({ tone: "rest", loop: true, look: { pointed: 0, chosen: 0.5 } }).color).toBe(colourMix(quiet, chosen, 0.5));
  });
});

describe("a look's arrival", () => {
  it("runs 0 to 1 and back, coming with EASE and going with EASE_LEAVE", () => {
    expect([lookShaped(0, 1), lookShaped(1, 1), lookShaped(0, 0), lookShaped(1, 0)]).toEqual([0, 1, 0, 1]);
    expect(lookShaped(0.3, 1)).toBe(eased(EASE, 0.3));
    expect(lookShaped(0.3, 0)).toBe(1 - eased(EASE_LEAVE, 0.7));
  });

  it("arrives softly in both directions: the last tenth of the way going down is no larger a step than the middle's", () => {
    const step = (a: number, b: number) => Math.abs(lookShaped(a, 0) - lookShaped(b, 0));
    expect(step(0.1, 0)).toBeLessThan(step(0.55, 0.45));
    const up = (a: number, b: number) => Math.abs(lookShaped(a, 1) - lookShaped(b, 1));
    expect(up(1, 0.9)).toBeLessThan(up(0.1, 0));
  });
});

describe("a tab's icon and words as what it says changes - a session waited for, joined, ended", () => {
  const joinedTab = { icon: "this-computer", status: "Joined to Scripted client" };
  const width = (s: string) => FRAME_PX.gap + textWidth(s, FRAME_PX.words);

  it("crosses the new over the old, each as present as told; an icon still the same is never faded under itself", () => {
    // (from a model plugin's to joined: the cloud fades out under the computer, the words under the words)
    const away = tabCrossed({ tab: joinedTab, tabIn: 0.75, was: [{ icon: "sent-away", status: "May be sent to api.example.com", opacity: 0.25 }] });
    expect([away.iconIn, away.statusIn, [...away.icons], [...away.statuses]]).toEqual([0.75, 0.75, [["sent-away", 0.25]], [["May be sent to api.example.com", 0.25]]]);
    expect(away.statusPx).toBeCloseTo(0.75 * width("Joined to Scripted client") + 0.25 * width("May be sent to api.example.com"));
    // (from waiting to joined: the computer stays whole, the words cross)
    const waited = tabCrossed({ tab: joinedTab, tabIn: 0.6, was: [{ icon: "this-computer", status: "Waiting for a session", opacity: 0.4 }] });
    expect([waited.iconIn, waited.statusIn, waited.icons.size, [...waited.statuses]]).toEqual([1, 0.6, 0, [["Waiting for a session", 0.4]]]);
    // (nothing changing: as it is, whole)
    const still = tabCrossed({ tab: joinedTab });
    expect([still.iconIn, still.statusIn, still.icons.size, still.statuses.size, still.statusPx]).toEqual([1, 1, 0, 0, width("Joined to Scripted client")]);
  });

  it("draws the old words where the new ones start, fading out as they fade in, one icon where it is still the same", () => {
    const read = frameTabParts([frame({ tab: joinedTab, tabIn: 0.6, was: [{ icon: "this-computer", status: "Waiting for a session", opacity: 0.4 }], opacity: 0.5 })]);
    expect(read.icons.map((i) => [i.icon, i.opacity])).toEqual([["this-computer", 0.5]]);
    expect(read.texts.map((t) => [t.text, t.opacity])).toEqual([["Joined to Scripted client", 0.3], ["Waiting for a session", 0.2]]);
    expect(read.texts[1].x).toBeCloseTo(read.texts[0].x);
    expect(read.texts[0].x).toBeCloseTo(TAB_INSET + pagePx(FRAME_PX.icon + FRAME_PX.gap));
  });

  it("of the whole page, widens or narrows its tab's box with its words, its warning after them - never a jump", () => {
    const tab = { ...joinedTab, warn: "Sees the whole page" };
    const was = { icon: "this-computer", status: "Waiting for a session", opacity: 0.5 };
    const parts = frameTabParts([frame({ tabOnly: true, tab, tabIn: 0.5, was: [was] })]);
    const [box] = parts.shapes as Box[];
    const status = 0.5 * width("Joined to Scripted client") + 0.5 * width("Waiting for a session");
    expect(box.x1).toBeCloseTo(TAB_INSET + pagePx(tabWidthPx(tab) - width("Joined to Scripted client") + status) + TAB_INSET);
    expect(parts.texts.find((t) => t.text === "Sees the whole page")!.x).toBeCloseTo(TAB_INSET + pagePx(FRAME_PX.icon + status + FRAME_PX.gap + FRAME_PX.icon + 4));
    // (crossed all the way: as wide as it says now)
    const done = frameTabParts([frame({ tabOnly: true, tab, tabIn: 1, was: [{ ...was, opacity: 0 }] })]).shapes[0] as Box;
    expect(done.x1).toBeCloseTo(TAB_INSET + pagePx(tabWidthPx(tab)) + TAB_INSET);
  });

  it("fades what it says in over Meno's base time as the old fades out; a frame new to the page says it at once, one going crosses nothing", () => {
    const t = (status: string, key = "conversation:1") => ({ key, tab: { icon: "this-computer", status } });
    let said = tabSaidAt(null, [t("Waiting for a session")], 0);
    expect(tabSaidOf(said, "conversation:1", 0)).toEqual({ tabIn: 1, was: [] });
    said = tabSaidAt(said, [t("Joined to Scripted client")], 1000);
    expect(tabSaidOf(said, "conversation:1", 1000)).toEqual({ tabIn: 0, was: [{ icon: "this-computer", status: "Waiting for a session", opacity: 1 }] });
    // (halfway, 80 ms of 160: in by the same share in each frame, out by EASE_LEAVE)
    const half = tabSaidOf(tabSaidAt(said, [t("Joined to Scripted client")], 1000 + FADE_MS / 2), "conversation:1", 1000 + FADE_MS / 2);
    expect(FADE_MS).toBe(160);
    expect(half.tabIn).toBeCloseTo(0.5);
    expect(half.was[0].opacity).toBeCloseTo(1 - eased(EASE_LEAVE, 0.5));
    // (the new words half there, the old half gone)
    expect([half.tabIn, half.was[0].opacity].map((v) => Number(v.toFixed(3)))).toEqual([0.5, 0.5]);
    // (done: the old dropped)
    said = tabSaidAt(said, [t("Joined to Scripted client")], 1000 + FADE_MS);
    expect(tabSaidOf(said, "conversation:1", 1000 + FADE_MS)).toEqual({ tabIn: 1, was: [] });
    // (a second conversation put down: its words there with it; the first taken away: nothing crossed for it)
    said = tabSaidAt(said, [t("Stays on this computer", "conversation:2")], 2000);
    expect(tabSaidOf(said, "conversation:2", 2000)).toEqual({ tabIn: 1, was: [] });
    expect(tabSaidOf(said, "conversation:1", 2000)).toEqual({ tabIn: 1, was: [] });
  });
});
