import { describe, expect, it } from "vitest";
import { base64, jpegBytes, partLines, pngBytes } from "../../test/pictureBytes";
import { pictureBytes, sha256OfBytes } from "../picture/held";
import { PICTURE_LIMITS } from "./drawingGiven";
import { picturesComing, picturesGiven, type PartLine } from "./picturesGiven";

const PNG = pngBytes();
const said = (more: object = {}) => ({ id: 1, x: 2, y: -3, w: 4, h: 5, media: "image/png", bytes: PNG.length, ...more });
/** What is made of `pictures`, the parts given come before. */
const given = (pictures: unknown, parts: readonly PartLine[] = partLines(1, PNG)) => {
  const coming = picturesComing();
  for (const p of parts) coming.part(p);
  return picturesGiven({ pictures }, coming, "one.doodle");
};
const LOST = { pictures: [], damaged: 1, details: 0 };

describe("the parts of pictures, as they come", () => {
  const small = { count: 2, one: 10, all: 15, part: 8 };
  const line = (picture: unknown, at: unknown, bytes: unknown): PartLine => ({ picture, at, bytes });
  const of = (...n: number[]) => base64(Uint8Array.from(n));

  it("are put together in order, each picture's own", () => {
    const c = picturesComing(small);
    expect(c.takes).toEqual({ pictures: { one: 10, all: 15, part: 8 } });
    for (const l of [line(1, 0, of(1, 2, 3)), line(2, 0, of(9)), line(1, 1, of(4, 5, 6)), line(1, 2, of(7))]) c.part(l);
    expect([...c.taken(1)!]).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect([...c.taken(2)!]).toEqual([9]);
    // (had once, and none that never came)
    expect([c.taken(1), c.taken(3)]).toEqual([null, null]);
  });

  it.each([
    ["with a gap", [line(1, 0, of(1)), line(1, 2, of(2))]],
    ["not from the first", [line(1, 1, of(1))]],
    ["out of order", [line(1, 0, of(1)), line(1, 2, of(3)), line(1, 1, of(2))]],
    ["sent twice", [line(1, 0, of(1)), line(1, 0, of(1))]],
    ["begun again after one that did not read", [line(1, 0, "!"), line(1, 0, of(1))]],
    ["not base64", [line(1, 0, "a?==")]],
    ["with nothing in it", [line(1, 0, "")]],
    ["no text", [line(1, 0, 7)]],
    ["longer than a line may be", [line(1, 0, of(1, 2, 3, 4, 5, 6, 7))]],
    ["past the most of one", [0, 1, 2, 3].map((at) => line(1, at, of(1, 2, 3)))],
  ])("%s: that picture let go of, the other kept", (_, parts) => {
    const c = picturesComing(small);
    for (const l of [...parts, line(2, 0, of(8))]) c.part(l);
    expect(c.taken(1)).toBeNull();
    expect([...c.taken(2)!]).toEqual([8]);
  });

  it("past the most of all, or of a number that is none or past the most of them, are dropped", () => {
    const c = picturesComing(small);
    for (const at of [0, 1, 2]) c.part(line(1, at, of(1, 2, 3)));
    for (const at of [0, 1, 2]) c.part(line(2, at, of(1, 2, 3)));
    for (const id of ["1", 0, 1.5, null, 3]) c.part(line(id, 0, of(1)));
    expect([c.taken(1)?.length, c.taken(2), c.taken(3)]).toEqual([9, null, null]);
  });

  it("are let go of where the question is asked again: what comes then is taken from the first", () => {
    const c = picturesComing(small);
    c.part(line(1, 0, of(1, 2, 3)));
    c.again();
    c.part(line(1, 0, of(4)));
    expect([...c.taken(1)!]).toEqual([4]);
  });
});

describe("the pictures of a drawing given", () => {
  it("are held for the session, each where it says and as its header says", async () => {
    const jpeg = jpegBytes(3, 2);
    const got = await given([said({ turn: 0.5 }), said({ id: 7, media: "image/jpeg", bytes: jpeg.length })], [...partLines(1, PNG), ...partLines(7, jpeg, 9)]);
    const at = { x: 2, y: -3, w: 4, h: 5 };
    expect(got).toEqual({
      pictures: [
        { id: 1, name: "one.doodle 1", sha256: await sha256OfBytes(PNG), media: "image/png", px: [1, 1], ...at, turn: 0.5 },
        { id: 7, name: "one.doodle 2", sha256: await sha256OfBytes(jpeg), media: "image/jpeg", px: [3, 2], ...at },
      ],
      damaged: 0,
      details: 0,
    });
    expect(pictureBytes(got.pictures[0].sha256)).toEqual(PNG);
  });

  it("are none where the drawing says none, and one lost where what it says is no list", async () => {
    for (const none of [undefined, null, []]) expect(await given(none)).toEqual({ pictures: [], damaged: 0, details: 0 });
    for (const odd of [{}, "all", 3]) expect(await given(odd)).toEqual(LOST);
    expect(await picturesGiven(null, picturesComing(), "a")).toEqual({ pictures: [], damaged: 0, details: 0 });
  });

  it.each([
    ["no id", { id: undefined }],
    ["an id past the most", { id: 1e9 + 1 }],
    ["an id whose bytes did not come", { id: 2 }],
    ["no place", { x: undefined }],
    ["a place too far", { y: 5000.1 }],
    ["no width", { w: 0 }],
    ["a height past the most", { h: 10_001 }],
    ["another kind", { media: "image/gif" }],
    ["a film", { media: "video/mp4" }],
    ["a kind its header is not", { media: "image/jpeg" }],
    ["more bytes than came", { bytes: PNG.length + 1 }],
    ["fewer bytes than came", { bytes: PNG.length - 1 }],
    ["bytes past the most", { bytes: PICTURE_LIMITS.one + 1 }],
    ["bytes that are no number", { bytes: "68" }],
  ])("%s: left out alone, and counted", async (_, more) => {
    const other = pngBytes(9);
    const got = await given([said(more), said({ id: 5, bytes: other.length })], [...partLines(1, PNG), ...partLines(5, other)]);
    expect([got.pictures.map((p) => p.id), got.damaged, got.details]).toEqual([[5], 1, 0]);
  });

  it("drop a field that does not read, or that no table lists, and are kept", async () => {
    const got = await given([said({ turn: 7, name: "mine" })]);
    expect([got.pictures.length, got.damaged, got.details]).toEqual([1, 0, 2]);
    expect(got.pictures[0]).not.toHaveProperty("turn");
    expect(got.pictures[0].name).toBe("one.doodle 1");
  });

  it("are left out where the header says no picture, or one past the most pixels", async () => {
    const { side, pixels } = PICTURE_LIMITS;
    const sized = async (w: number, h: number) => {
      const bytes = pngBytes(0, w, h);
      return (await given([said({ bytes: bytes.length })], partLines(1, bytes))).damaged;
    };
    expect(await sized(side, 1)).toBe(0);
    expect(await sized(side + 1, 1)).toBe(1);
    expect(await sized(1, side + 1)).toBe(1);
    expect(await sized(8000, pixels / 8000)).toBe(0);
    expect(await sized(8000, pixels / 8000 + 1)).toBe(1);
    const words = Uint8Array.from([1, 2, 3, 4]);
    expect(await given([said({ bytes: 4 })], partLines(1, words))).toEqual(LOST);
    expect(pictureBytes(await sha256OfBytes(words))).toBeNull();
  });

  it("have an id once, and are at most so many", async () => {
    expect(await given([said(), said()])).toMatchObject({ pictures: [{ id: 1 }], damaged: 1 });
    const many = Array.from({ length: PICTURE_LIMITS.count + 3 }, (_, i) => i + 1);
    const got = await given(many.map((id) => said({ id })), many.flatMap((id) => partLines(id, PNG)));
    expect([got.pictures.length, got.damaged]).toEqual([PICTURE_LIMITS.count, 3]);
  });
});
