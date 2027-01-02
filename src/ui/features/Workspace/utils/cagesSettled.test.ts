// A small cage drawn plain, or with one bridgehead marked, has another identity since its bridgeheads say each other's hand; what a file of
// version 0.1.39 kept by the one before (lib/chem/identity `identityUntied`) is the structure's still.
import { describe, expect, it } from "vitest";
import { hashed, identityBefore, identityText, identityUntied } from "../../../../lib/chem/identity";
import { identityInputOf } from "../chem/identityOf";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { sameAsKept } from "../projections/flatAgain";
import type { DrawnRecord, Model } from "../store/types";
import { compoundHash, compoundHashUntied } from "../workflow/compoundOf";
import { drawnHash, drawnHashUntied, placedRecord, recordNow } from "../workflow/entries";
import { keyOfPart, namesSaid } from "./nameKeys";

const PLAIN = "CC12CCC(Cl)(CC1)CC2";
const HALF = "C[C@]12CCC(Cl)(CC1)CC2";
const idsOf = (m: Model) => m.atoms.map((a) => a.id);
const inputOf = (m: Model) => identityInputOf(m).input;
const before = (m: Model): string => identityUntied(inputOf(m))!.text;

describe.each([["plain", PLAIN], ["half drawn", HALF]])("1-chloro-4-methylbicyclo[2.2.2]octane, %s, in a file of version 0.1.39", (_, smiles) => {
  const cage = drawnFromSmiles(smiles);
  const ids = idsOf(cage);
  const other = drawnFromSmiles(smiles.replace("Cl", "Br"));

  it("had another identity: that of a search that follows no tie", () => {
    expect(before(cage)).not.toBe(identityText(inputOf(cage)));
    expect(before(cage)).toBe(identityBefore(inputOf(cage)).text);
  });

  it("keeps a step's values and its lasting id; another structure does not", () => {
    const record = { of: drawnHashUntied(cage, ids), id: "own", properties: { measured: { value: 7, status: "computed" } } } as unknown as DrawnRecord;
    expect(record.of).not.toBe(drawnHash(cage, ids));
    expect(recordNow(record, cage, ids)).toBe(record);
    expect(placedRecord(record, cage, ids, () => "given").id).toBe("own");
    expect(recordNow(record, other, idsOf(other))?.properties).toBeUndefined();
  });

  it("is the compound a step ran on", () => {
    expect(compoundHashUntied(cage, ids)).toBeTruthy();
    expect(compoundHashUntied(cage, ids)).not.toBe(compoundHash(cage, ids));
    expect(compoundHashUntied(cage, ids)).not.toBe(compoundHashUntied(other, idsOf(other)));
  });

  it("keeps its name as it goes out; another structure does not", () => {
    const page = (model: Model) => ({ model, captions: [{ id: 9001, x: 0, y: 0, text: "a name", of: { atom: model.atoms[0].id }, name: { of: before(cage) } }] }) as unknown as Parameters<typeof namesSaid>[0];
    expect(before(cage)).not.toBe(keyOfPart(cage));
    expect(namesSaid(page(cage)).captions).toHaveLength(1);
    expect(namesSaid(page(other)).captions).toHaveLength(0);
  });

});

it("the cage a flat drawing was kept of by version 0.1.39 is that one still, and no other", () => {
  const [cage, other] = [drawnFromSmiles(PLAIN), drawnFromSmiles(PLAIN.replace("CC12", "FC12"))];
  const labels = new Map<string, number>();
  for (const a of cage.atoms) labels.set(a.el, (labels.get(a.el) ?? 0) + 1);
  const kept = `${hashed(before(cage))}/${cage.atoms.length}/${cage.bonds.length}/${[...labels].sort(([p], [q]) => (p < q ? -1 : 1)).map(([el, n]) => `${el}${n}`).join(",")}`;
  expect(sameAsKept(cage, kept)).toBe(true);
  expect(sameAsKept(other, kept)).toBe(false);
});

it("no other structure is asked twice: none tied, or both bridgeheads drawn", () => {
  for (const s of ["CC1CCCCC1", "C[C@H](N)C(=O)O", "C[C@]12CC[C@](Cl)(CC1)CC2"]) expect(identityUntied(inputOf(drawnFromSmiles(s)))).toBeUndefined();
});
