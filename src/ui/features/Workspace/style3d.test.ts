import { describe, expect, it } from "vitest";
import { STYLE_3D } from "../../../lib/chem/style3d";
import { workspace3dOf } from "../../../lib/chem/workspaceStyle3d";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { styleGoesOver } from "./style3d";
import { style3dOf } from "./style3dOf";

describe("the 3D style a workspace's molecules are drawn in", () => {
  it("is the workspace's own - its looks and light - with how a drag turns them Settings'", () => {
    const was = useAppSettings.getState().style3d;
    const made = workspace3dOf({ primary: "glossy", secondary: "space", looks: { glossy: { ballScale: 0.3 } }, shared: { keyLight: 0.5 }, own: [] });
    const st = { docStyle3d: made };
    expect(style3dOf(st).primary.ballScale).toBe(0.3);
    expect(style3dOf(st).primary.bondColor).toBe("#6b7280");
    expect(style3dOf(st).keyLight).toBe(0.5);
    // (Settings changed since: the workspace keeps its looks and light; how a drag turns, the viewer's)
    useAppSettings.setState({ style3d: { primary: "balls", secondary: "space", looks: { glossy: { ballScale: 0.1 } }, shared: { keyLight: 1.5, turnPerHalfWidth: 5 }, own: [] } });
    expect(style3dOf(st).primary.ballScale).toBe(0.3);
    expect(style3dOf(st).keyLight).toBe(0.5);
    expect(style3dOf(st).turnPerHalfWidth).toBe(5);
    // (one style for one workspace's and one viewer's)
    expect(style3dOf(st)).toBe(style3dOf(st));
    useAppSettings.setState({ style3d: was });
    // (a page that is no workspace's: Meno's own)
    expect(style3dOf({})).toEqual(STYLE_3D);
  });
});

describe("a style that comes for the one a canvas draws", () => {
  const other = { ...STYLE_3D, keyLight: STYLE_3D.keyLight / 2 };

  it("is gone over to, eased, where molecules were drawn in 3D before it came", () => {
    expect(styleGoesOver(other, STYLE_3D, true)).toBe("eased");
  });

  it("is taken at once where none was: a workspace opened, its style coming with its molecules", () => {
    expect(styleGoesOver(other, STYLE_3D, false)).toBe("at once");
  });

  it("is taken at once where its light is the same: its molecules go over to the looks by themselves, not one made anew in each frame", () => {
    const looks = { ...STYLE_3D, primary: { ...STYLE_3D.primary, bondRadius: 0.3 } };
    expect(styleGoesOver(looks, STYLE_3D, true)).toBe("at once");
    expect(styleGoesOver({ ...looks, keyLight: other.keyLight }, STYLE_3D, true)).toBe("eased");
  });

  it("changes nothing where it is the same", () => {
    expect(styleGoesOver(STYLE_3D, STYLE_3D, true)).toBe("same");
    expect(styleGoesOver(STYLE_3D, STYLE_3D, false)).toBe("same");
  });
});
