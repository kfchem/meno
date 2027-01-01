import { beforeEach, describe, expect, it } from "vitest";
import { loweredSaid, pictureCopiedAt, useCopiedPicture } from "./copiedPicture";

const lowered = () => useCopiedPicture.getState().lowered;

describe("what Settings says of the last copy's picture", () => {
  beforeEach(() => useCopiedPicture.setState({ lowered: null }));

  it("is nothing where it was made at the resolution asked for, a rounding aside", () => {
    pictureCopiedAt(600, 600);
    expect(lowered()).toBeNull();
    pictureCopiedAt(600, 599.9999999999);
    expect(lowered()).toBeNull();
    // (never more than asked for: a picture drawn finer is the one asked for)
    pictureCopiedAt(300, 605);
    expect(lowered()).toBeNull();
  });

  it("is the resolution it has, in whole dpi, where it was too large for the one chosen", () => {
    pictureCopiedAt(1200, 605.7);
    expect(lowered()).toEqual({ asked: 1200, made: 605 });
    expect(loweredSaid(lowered(), 1200)).toBe("The last copy was too large for 1200 dpi: its picture is at 605 dpi.");
    // (one dpi short of what was asked: said)
    pictureCopiedAt(600, 599.5);
    expect(lowered()).toEqual({ asked: 600, made: 599 });
  });

  it("goes with the next copy made as asked, and is not said beside a resolution the picture has", () => {
    pictureCopiedAt(1200, 605);
    expect(loweredSaid(lowered(), 600)).toBeNull();
    expect(loweredSaid(lowered(), 605)).toBeNull();
    expect(loweredSaid(lowered(), 606)).not.toBeNull();
    pictureCopiedAt(1200, 1200);
    expect(loweredSaid(lowered(), 1200)).toBeNull();
  });
});
