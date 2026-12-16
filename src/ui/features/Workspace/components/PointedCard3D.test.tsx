import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import PointedCard3D from "./PointedCard3D";
import { atomCardHead } from "../utils/atomNumbers";

// Vitest runs in Node, with no page to mount on: the card is drawn by the server's renderer, and read as its words in order.

/** The card's words, in the order they stand, tags taken out. */
const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");

const groups = [{ group: "Partial charges", rows: [{ label: "Mulliken", text: "-0.231" }] }];
// (iodoethane's CH2 as the map of cyclohexanol + iodoethane -> the ethyl ether + HI numbers it: second in its molecule, 9 in the map)
const atom = (el: string, map?: number) => ({ el, x: 0, y: 0, z: 0, ...(map ? { map } : {}) });
const iodoethane = { atoms: [atom("C", 8), atom("C", 9), atom("I", 10)] };

describe("The card of an atom pointed at in 3D", () => {
  it("says the element, then its Atom order and its Atom map side by side, each under its kind's name, then its results", () => {
    const html = renderToString(<PointedCard3D {...atomCardHead(iodoethane, [1])} groups={groups} />);
    expect(words(html)).toBe("C Atom order 2 Atom map 9 Partial charges Mulliken -0.231");
    // (the numbers in the rows the results are written in: name on the left, number on the right)
    expect(html.match(/text-right/g)?.length).toBe(3);
  });

  it("says a bond's two elements and both atoms' numbers of each kind", () => {
    const html = renderToString(<PointedCard3D {...atomCardHead(iodoethane, [1, 2])} groups={groups} />);
    expect(words(html)).toBe("C\u2013I Atom order 2\u20133 Atom map 9\u201310 Partial charges Mulliken -0.231");
  });

  it("leaves out a kind the atom has no number of, and has no rows for a card with none (a residue's)", () => {
    const html = renderToString(<PointedCard3D {...atomCardHead({ atoms: [atom("C"), atom("C")] }, [1])} groups={groups} />);
    expect(words(html)).toBe("C Atom order 2 Partial charges Mulliken -0.231");
    expect(words(renderToString(<PointedCard3D title="ALA 12 (A)" groups={[]} />))).toBe("ALA 12 (A)");
  });
});
