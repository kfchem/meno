// A small cage drawn plain, or with one bridgehead marked, has another identity since its bridgeheads say each other's hand; what a file or a
// copy of version 0.1.39 keeps of one is the structure's still once it is read (./tiesSettled), and nothing of a file of this version is asked.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashed, identityUntied } from "../../../../lib/chem/identity";
import { identityInputOf } from "../chem/identityOf";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { sameAsKept } from "../projections/flatAgain";
import type { DrawnRecord, Model } from "../store/types";
import { compoundHash } from "../workflow/compoundOf";
import { recordNow } from "../workflow/entries";
import { readDrawn, readRecord } from "./copyPaste";
import { recordText } from "./copyRecord";
import { keyOfPart, namesSaid } from "./nameKeys";
import { tiesSettled } from "./tiesSettled";
import { readWorkspace, workspaceText } from "./workspace";

vi.mock("../../../../lib/chem/identity", async (original) => {
  const own = await original<typeof import("../../../../lib/chem/identity")>();
  return { ...own, identityUntied: vi.fn(own.identityUntied) };
});

const PLAIN = "CC12CCC(Cl)(CC1)CC2";
const idsOf = (m: Model) => m.atoms.map((a) => a.id);
const inputOf = (m: Model) => identityInputOf(m).input;
const before = (m: Model): string => identityUntied(inputOf(m))!.text;

/** Each cage: how it is drawn, and the hash of its identity's text and its record's key as version 0.1.39's own source wrote them. */
describe.each([
  ["1-chloro-4-methylbicyclo[2.2.2]octane, plain", PLAIN, "5ecbf934c82e8c46", "qawchg"],
  ["camphor, one bridgehead drawn", "CC1(C)[C@@H]2CCC1(C)C(=O)C2", "135b9bdb3239292f", "5dcyqj"],
  ["norbornene, half drawn", "C1=C[C@H]2CCC1C2", "f4d1a51beb90ca3d", "1vxfeor"],
  ["adamantane", "C1C2CC3CC1CC(C2)C3", "23f13f4bff0ee3bf", "9z0nrf"],
])("%s, in a file of version 0.1.39", (_, smiles, text, of) => {
  const cage = drawnFromSmiles(smiles);
  const ids = idsOf(cage);
  const record = { of, id: "own", properties: { measured: { value: 7, status: "computed" } } } as unknown as DrawnRecord;
  const fileOf = (model: Model) => ({
    atoms: model.atoms,
    bonds: model.bonds,
    captions: [{ id: 9001, x: 0, y: 0, text: "a name", of: { atom: model.atoms[0].id }, name: { of: before(cage) } }],
    sets: [{ members: [{ structure: idsOf(model), record }] }],
    steps: [{ ran: { on: { rest: "r", structures: [`drawing:${compoundHash(cage, ids, of)}`] } } }],
  });
  type File = ReturnType<typeof fileOf> & { tiesFollowed?: true };
  const settled = (file: File) => tiesSettled(file, readDrawn) as unknown as File;

  it("keeps its values, its lasting id, its name and the compound its step ran on", () => {
    expect(hashed(before(cage))).toBe(text);
    const now = settled(fileOf(cage));
    const kept = now.sets[0].members[0].record;
    expect(recordNow(record, cage, ids)).not.toBe(record);
    expect(recordNow(kept, cage, ids)).toBe(kept);
    expect([kept.id, kept.properties]).toEqual(["own", record.properties]);
    expect(now.captions[0].name.of).toBe(keyOfPart(cage));
    expect(now.steps[0].ran.on.structures).toEqual([`drawing:${compoundHash(cage, ids)}`]);
  });

  it("read, saved and read again, as a file and as a copy, says what it said, and the keys of then are asked the first time only", () => {
    const { captions } = fileOf(cage);
    for (const [write, read] of [[workspaceText, (t: string) => readWorkspace(t)?.drawn], [recordText, readRecord]] as unknown as [(d: unknown) => string, (t: string) => Parameters<typeof namesSaid>[0] & Model][]) {
      const page = { model: cage, molecules3d: [], ...cage, arrows: [], pluses: [], captions, shapes: [] };
      const { tiesFollowed, ...then } = JSON.parse(write(page));
      expect(tiesFollowed).toBe(true);
      vi.mocked(identityUntied).mockClear();
      const first = read(JSON.stringify(then));
      expect(identityUntied).toHaveBeenCalled();
      const model = { atoms: first.atoms, bonds: first.bonds } as Model;
      expect(namesSaid({ model, captions: first.captions }).captions).toHaveLength(1);
      vi.mocked(identityUntied).mockClear();
      const again = read(write({ ...page, ...first, model }));
      expect(again.captions).toEqual(first.captions);
      expect(identityUntied).not.toHaveBeenCalled();
    }
  });

  it("is another once it is edited: its record and its name stay those of the one before", () => {
    const file = fileOf({ ...cage, atoms: cage.atoms.map((a, i) => (i === cage.atoms.length - 1 ? { ...a, el: "Si" } : a)) } as Model);
    const now = settled(file);
    expect(now.sets).toEqual(file.sets);
    expect(now.captions).toEqual(file.captions);
  });
});

describe("what has nothing to settle", () => {
  beforeEach(() => void vi.mocked(identityUntied).mockClear());
  it("is given back as it is, and no structure of fewer than two rings is asked", () => {
    const file = { ...drawnFromSmiles("CC1CCCCC1") };
    expect(tiesSettled(file, readDrawn)).toBe(file);
    const marked = { ...drawnFromSmiles(PLAIN), tiesFollowed: true };
    expect(tiesSettled(marked, readDrawn)).toBe(marked);
    expect(identityUntied).not.toHaveBeenCalled();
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
