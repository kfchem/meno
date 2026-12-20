import { describe, expect, it } from "vitest";
import { MAKE3D_ICON_PATHS } from "../make3dIcon";
import { renderToStaticMarkup } from "react-dom/server";
import { KINDS, kindInfo } from "./kinds";
import { StepGlyph } from "./icons";
import { MENU_ICONS } from "../menuIcons";

describe("icons read without their names (docs/LOOK.md, Icons)", () => {
  it("gives each kind of step a picture of its own: none shared, none a stock chart, a bolt or a signal", () => {
    const drawn = new Map<string, string[]>();
    for (const k of KINDS) {
      const svg = renderToStaticMarkup(<StepGlyph icon={k.icon} size={20} stroke={2.1} />);
      drawn.set(svg, [...(drawn.get(svg) ?? []), k.name]);
    }
    // (a kind given in more than one place - the same name twice in KINDS - is one kind)
    for (const [, names] of drawn) expect(new Set(names).size, names.join(", ")).toBe(1);
    expect(renderToStaticMarkup(<StepGlyph icon="twins" />)).toContain("R/S");
  });

  it("draws Clean-up as a broom and 3D as its letters, drawn in lines, and no menu icon for Reset orientation", () => {
    const make3d = renderToStaticMarkup(MENU_ICONS.make3d);
    for (const d of MAKE3D_ICON_PATHS) expect(make3d).toContain(`d="${d}"`);
    expect(make3d).not.toContain("<text");
    expect(renderToStaticMarkup(MENU_ICONS.cleanUp)).not.toContain("M9 4.5"); // (not Heroicons' sparkles)
    expect("resetTurn" in MENU_ICONS).toBe(false);
  });

  it("names the step that keeps one of each alike set Remove duplicates, by the saved id duplicates, and gives it no copy icon", () => {
    const k = kindInfo("duplicates");
    expect(k.name).toBe("Remove duplicates");
    expect(KINDS.filter((x) => x.name === "Duplicates")).toEqual([]);
    expect(k.icon).not.toBe("copies");
    const drawn = renderToStaticMarkup(<StepGlyph icon={k.icon} />);
    expect(drawn).not.toBe(renderToStaticMarkup(<StepGlyph icon="copies" />));
    // (two equal squares side by side, the second struck through)
    expect(drawn.match(/<rect /g)).toHaveLength(2);
    expect(drawn).toContain('d="M10 16.5 L18 3.5"');
  });
});
