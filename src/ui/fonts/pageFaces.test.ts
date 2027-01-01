/**
 * The window's own faces loaded as Meno starts (./pageFaces): each face
 * App.css gives the window's text - Plex Sans JP and Bold apart - is one of them, and
 * nothing else is; each is asked for once, as Meno starts (main.tsx), and
 * one that cannot be had is no fault.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadPageFaces, PAGE_FACES } from "./pageFaces";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** App.css's faces as the page asks for them: "[italic ]<weight> 1em "<family>"", the first weight of each. */
function declared(): string[] {
  const css = read("App.css");
  return [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body]) => {
    const family = /font-family:\s*"([^"]+)"/.exec(body)![1];
    const style = /font-style:\s*(\w+)/.exec(body)![1];
    const weight = /font-weight:\s*(\d+)/.exec(body)![1];
    return `${style === "italic" ? "italic " : ""}${weight} 1em "${family}"`;
  });
}

describe("the window's own faces", () => {
  it("are each face App.css gives the window's text, Plex Sans JP and Bold apart, and no other", () => {
    const faces = declared();
    expect(faces).toContain('400 1em "IBM Plex Sans JP"');
    expect(faces).toContain('700 1em "IBM Plex Sans"');
    expect(faces).toContain('italic 700 1em "IBM Plex Sans"');
    expect(faces.length).toBe(12);
    expect([...PAGE_FACES].sort()).toEqual(faces.filter((f) => !f.endsWith('"IBM Plex Sans JP"') && !f.includes("700 ")).sort());
  });

  it("are each asked for once, nothing waiting on them, one that cannot be had no fault", async () => {
    const asked: string[] = [];
    const fonts = { load: (face: string) => (asked.push(face), face.includes("Mono") ? Promise.reject(new Error("none")) : Promise.resolve([])) };
    expect(loadPageFaces(fonts as unknown as FontFaceSet)).toBeUndefined();
    expect(asked).toEqual([...PAGE_FACES]);
    await new Promise((r) => setTimeout(r, 0)); // (a refused face rejects nothing unhandled)
    expect(() => loadPageFaces(undefined)).not.toThrow();
  });

  it("are asked for as Meno starts", () => {
    const main = read("main.tsx");
    expect(main).toMatch(/^import { loadPageFaces } from "\.\/ui\/fonts\/pageFaces";$/m);
    expect(main).toMatch(/^loadPageFaces\(\);$/m);
  });
});
