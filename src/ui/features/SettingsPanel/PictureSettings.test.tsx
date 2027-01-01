import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PictureSettings from "./PictureSettings";
import { useCopiedPicture } from "../../../lib/settings/copiedPicture";

// Settings, Files, Copied pictures: the resolution, and - under it - that the last copy was too large for the one chosen.

const status = () => /<p role="status"[^>]*>([^<]*)<\/p>/.exec(renderToStaticMarkup(<PictureSettings />))?.[1];

describe("Copied pictures in Settings", () => {
  // (a store's first value is what a page drawn on a server shows: set there)
  const first = useCopiedPicture.getInitialState();
  const was = first.lowered;
  afterEach(() => void Object.assign(first, { lowered: was }));

  it("says nothing of the last copy where its picture has the resolution chosen", () => {
    expect(status()).toBeUndefined();
    expect(renderToStaticMarkup(<PictureSettings />)).toContain("600 dpi");
  });

  it("says in one line, where the resolution is chosen, that the last copy was too large for it", () => {
    Object.assign(first, { lowered: { asked: 600, made: 412 } });
    expect(status()).toBe("The last copy was too large for 600 dpi: its picture is at 412 dpi.");
  });
});
