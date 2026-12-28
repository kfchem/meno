/**
 * A page that is not Meno's (site.html), with a few of Meno's parts in it: in
 * a root of their own, given Meno's look (src/App.css) and nothing of the
 * app's window (src/window.css). For the check (../smoke.ts).
 */
import look from "../../../src/App.css?inline";
import { sheetInRoot } from "../../../src/ui/theme/sheetInRoot";
import { partsIn } from "./parts";

const site = {
  /** The parts put into the page, and the values of each of their elements. */
  parts() {
    const sheet = sheetInRoot(look);
    // (a typeface is the page's: a browser loads none for a sheet that only a root of its own has)
    const faces = document.createElement("style");
    faces.textContent = [...sheet.cssRules].filter((rule) => rule instanceof CSSFontFaceRule).map((rule) => rule.cssText).join("\n");
    document.head.append(faces);
    const root = document.getElementById("meno")!.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [sheet];
    const holder = document.createElement("div");
    root.append(holder);
    return partsIn(holder);
  },
};
export type Site = typeof site;
Object.assign(window, { menoSite: site });
