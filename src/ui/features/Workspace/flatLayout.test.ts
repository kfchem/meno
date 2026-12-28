// A flat drawing's picture is laid out with nothing in 3D at hand (./flatLayout): what it cannot measure or draw there it refuses, and never
// leaves out. The app's own, which has both at hand, is drawnPictures.test.ts's and utils/arrowWords.test.ts's.
import { expect, it } from "vitest";
import { MENO } from "../../../lib/chem/style";
import { emptyWorkspaceDocument } from "./emptyDocument";
import { flatSvg } from "./flatLayout";
import type { Drawn } from "./store/types";

const page = emptyWorkspaceDocument();
const atoms = [{ id: 1, x: 0, y: 0, r: 0.9, el: "O" }];
/** An arrow with words over it too long for it, which looks at what stands beside it. */
const scheme = {
  model: { atoms, bonds: [] },
  arrows: [{ id: 1, x: 10, y: 0, angle: 0, length: 2 }],
  captions: [{ id: 1, x: 10, y: 1, text: "a long name of conditions, wider than the arrow", arrow: 1 }],
};
const drawn = { ...scheme.model, arrows: scheme.arrows, captions: scheme.captions } as unknown as Drawn;

it("lays words over an arrow with nothing else on the page", () => {
  expect(flatSvg(drawn, { ...page, ...scheme }, MENO)).toContain("<text");
});

it("refuses to lay them as though a sheet of text or a molecule in 3D beside them were not there", () => {
  const texts = [{ id: 1, text: "a", at: { x: 11, y: 2 } }];
  const molecules3d = [{ at: { x: 11, y: 2 }, atoms: [] }];
  for (const beside of [{ texts }, { molecules3d }]) expect(() => flatSvg(drawn, { ...page, ...scheme, ...beside } as unknown as typeof page, MENO)).toThrow("Words cannot be laid beside a molecule in 3D or a sheet of text here.");
});

it("refuses a drawing that holds a molecule in 3D", () => {
  expect(() => flatSvg({ atoms, bonds: [], molecules3d: [{ at: { x: 0, y: 0 }, atoms: [], bonds: [] }] } as unknown as Drawn, page, MENO)).toThrow("A molecule in 3D is not drawn by a flat drawing's layout.");
});
