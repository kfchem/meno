import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { use } from "react";

// (a type that is never read: words that wait for it, as drei's do)
const never = new Promise<string>(() => {});
vi.mock("@react-three/drei", () => ({
  Text: ({ font, children }: { font?: string; children?: string }) => {
    if (!font) use(never);
    return <i>{children}</i>;
  },
}));
const { default: PageText } = await import("./PageText");

describe("words set on the page", () => {
  it("wait for their type alone: what is drawn beside them is drawn", () => {
    const html = renderToString(
      <div>
        <b>page</b>
        <PageText>notes.txt</PageText>
        <PageText font="read">name.pdf</PageText>
      </div>,
    );
    expect(html).toContain("<b>page</b>");
    expect(html).not.toContain("notes.txt");
    expect(html).toContain("<i>name.pdf</i>");
  });

  it("are set through it wherever nothing else waits in their place: the structures' labels and the stereo notes in 3D have their own", () => {
    const dir = join(__dirname, "..");
    const own = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
      .filter((f) => /import \{[^}]*\bText\b[^}]*\} from "@react-three\/drei"/.test(readFileSync(join(dir, f), "utf8")))
      .map((f) => f.replaceAll("\\", "/"))
      .sort();
    expect(own).toEqual(["components/Labels2D.tsx", "components/PageText.tsx", "components/StereoInk3D.tsx"]);
  });
});
