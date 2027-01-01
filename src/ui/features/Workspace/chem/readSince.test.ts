// How version 0.1.37 read a structure, against pages it saved (lib/fileForms/testdata, by its own code), each formula counted by hand: a
// ring's or a chain's carbons counted as if no metal held them, a pair lent to a metal a plain bond, Cp typed on a metal of group 1 or 2 by
// one carbon, and a label by its name alone.
import { describe, expect, it } from "vitest";
import faceOn from "../../../../lib/fileForms/testdata/faceOnOfForm5.json?raw";
import lent from "../../../../lib/fileForms/testdata/pairsLentOfForm5.json?raw";
import named from "../../../../lib/fileForms/testdata/namedFaceOnOfForm5.json?raw";
import nonMetal from "../../../../lib/fileForms/testdata/ringOnNonMetalOfForm5.json?raw";
import openShell from "../../../../lib/fileForms/testdata/openShellOfForm5.json?raw";
import ring from "../../../../lib/fileForms/testdata/ringNamedOfForm5.json?raw";
import { RECORD, inCurrentForm, electronsAsFiled, groupsAsFiled, pairsAsFiled } from "../../../../lib/fileForms";
import { readDrawn } from "../utils/copyPaste";
import { structuresOf } from "../workflow/entries";
import { partOf } from "./structuresIn";
import { readAnew } from "./readSince";
import { measured } from "../../../../testing/timeouts";

/** How each structure of a page is read otherwise, by its first atom's id; null where it is not. */
function anewOn(text: string) {
  type Page = { atoms: unknown[]; bonds: unknown[] };
  const file = JSON.parse(text) as Page | { page: Page };
  const { atoms, bonds } = "page" in file ? file.page : file;
  const form = inCurrentForm({ format: RECORD, version: 3, atoms, bonds }, RECORD);
  if ("problem" in form) throw new Error("unread");
  const data = form.data as { atoms: unknown[]; bonds: unknown[] };
  const filed = pairsAsFiled(electronsAsFiled(groupsAsFiled(data.atoms)), data.bonds);
  const [now, then] = [readDrawn(data)!, readDrawn(filed)!];
  return Object.fromEntries(structuresOf(now).map((ids) => [Math.min(...ids), readAnew(partOf(now, new Set(ids)), partOf(then, new Set(ids)))]));
}
const as = (now: string, then: string) => ({ now: `as ${now}`, then });
const pairs = (metal: string) => ({ now: `with pairs lent to ${metal}`, then: `with plain bonds to ${metal}` });
const onRing = (metal: string) => ({ now: `with ${metal} on the ring of Cp`, then: "with it on one carbon" });

describe("a structure as version 0.1.37 read it", () => {
  it("ferrocene, however its bonds to iron are drawn: two H more, or ten where its rings have no double bonds", () => {
    expect(anewOn(faceOn)).toEqual({
      // (two rings of C5: four CH in two double bonds and one CH2 each, C10H12; all single, five CH2 each, C10H20)
      1: as("C10H10Fe", "C10H12Fe"),
      32: as("C10H10Fe", "C10H12Fe"),
      63: as("C10H10Fe", "C10H20Fe"),
      94: as("C10H10Fe", "C10H12Fe"),
      125: as("C10H10Fe", "C10H12Fe"),
      // (Cp typed on it, and Cp2Fe: by name, as now)
      150: null,
      155: null,
    });
  });

  it("a ligand bound face-on by its name, and an open shell, as they are", () => {
    for (const [, anew] of [...Object.entries(anewOn(named)), ...Object.entries(anewOn(openShell))]) expect(anew).toBeNull();
  }, measured(3_100));

  it("a pair lent to a metal by a plain bond, and a covalent bond to one as it is", () => {
    const got = anewOn(lent);
    expect([got[1], got[22], got[106], got[189]]).toEqual([pairs("Pd"), pairs("Pt"), pairs("Cu"), pairs("Ni")]);
    expect([got[279], got[304], got[311], got[339], got[348]]).toEqual([null, null, null, null, null]);
  });

  it("Cp on lithium and magnesium by one carbon, on tin as now", () => {
    expect(anewOn(ring)).toEqual({ 1: onRing("Li"), 4: onRing("Mg"), 9: onRing("Mg"), 14: null, 17: null });
  });

  it("a label it read as another group, without saying which", () => {
    expect(anewOn(nonMetal)).toEqual({ 1: { now: "with Cp* as another group" }, 6: { now: "with Cp* as another group" }, 8: { now: "with C5Me5 as another group" }, 12: null });
  });
});
