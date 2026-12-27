/** Two structures, the one of which becomes the other, as the list of steps draws them (./stepPicture): what stays in Meno's colour, and nothing else. */
import { describe, expect, it } from "vitest";
import { ACS_1996 } from "../../../../lib/chem/style";
import { COLORS } from "../../../theme/colors";
import { createWorkspaceDocument } from "../document";
import { storeOf } from "../store";
import type { Atom, Bond, Thing } from "../store/types";
import { sharedOff } from "../utils/atomsSharedOff";
import { matchedPictures } from "./stepPicture";

const the = (structure: number): Thing => ({ structure });
/** A ring of six carbons, numbered from `first`, with these on its first atoms. */
function ring(first: number, x: number, ...on: string[]): { atoms: Atom[]; bonds: Bond[] } {
  const at = (i: number, r: number) => ({ x: x + r * Math.cos((i * Math.PI) / 3), y: r * Math.sin((i * Math.PI) / 3), r: 0.3 });
  const atoms = [...Array.from({ length: 6 }, (_, i) => ({ id: first + i, el: "C", ...at(i, 1) })), ...on.map((el, i) => ({ id: first + 6 + i, el, ...at(i, 2) }))];
  const bonds = [...Array.from({ length: 6 }, (_, i) => ({ id: first + 20 + i, a: first + i, b: first + ((i + 1) % 6), order: (i % 2 ? 1 : 2) as 1 | 2 })), ...on.map((_, i) => ({ id: first + 30 + i, a: first + i, b: first + 6 + i, order: 1 as const }))];
  return { atoms, bonds };
}
async function pictures(a: ReturnType<typeof ring>, b: ReturnType<typeof ring>) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: { atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] }, nextId: 200 });
  return (await matchedPictures(storeOf(doc).getState(), the(a.atoms[0].id), the(b.atoms[0].id), ACS_1996, sharedOff))!;
}
const coloured = (svg: string | null) => (svg!.toLowerCase().split(COLORS.base.toLowerCase()).length - 1);

describe("the drawings of one structure and the one it becomes", () => {
  it("have what stays in Meno's colour: all of the first, where the second has more, and only that of the second", async () => {
    const [bare, more] = [ring(1, 0, "O"), ring(101, 10, "O", "Cl")];
    const { from, into, alike } = await pictures(bare, more);
    expect(alike).toBe(true);
    expect(coloured(from)).toBeGreaterThan(0);
    // (the chlorine and its bond, black)
    expect(coloured(into)).toBeGreaterThan(0);
    expect(into).toMatch(/#000|black/i);
    expect(from).not.toMatch(/#000|black/i);
    // (letters as well as lines, in both)
    const same = await pictures(bare, ring(101, 10, "O"));
    for (const svg of [same.from, same.into]) expect([coloured(svg) > 0, /#000|black/i.test(svg!)]).toEqual([true, false]);
  });

  it("of two with too little in common, have none of it: the one fades into the other", async () => {
    const chain = { atoms: ["N", "N", "S", "Br"].map((el, i) => ({ id: 101 + i, el, x: 10 + i, y: 0, r: 0.3 })), bonds: [1, 2, 3].map((i) => ({ id: 120 + i, a: 100 + i, b: 101 + i, order: 1 as const })) };
    const { from, into, alike } = await pictures(ring(1, 0, "O"), chain);
    expect([alike, coloured(from), coloured(into)]).toEqual([false, 0, 0]);
  });

  it("drop the colours the structures have of their own, and are none for a thing that is no structure", async () => {
    const own = ring(1, 0, "O");
    own.atoms[6] = { ...own.atoms[6], color: "#cc0000", highlight: "#ffee00" };
    expect((await pictures(own, ring(101, 10, "O"))).from).not.toMatch(/cc0000|ffee00/i);
    expect(await matchedPictures(storeOf(createWorkspaceDocument()).getState(), the(1), { thing: "picture", id: 1 }, ACS_1996, sharedOff)).toBeNull();
  });
});
