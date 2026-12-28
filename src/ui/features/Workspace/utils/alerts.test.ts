import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canvasAlerts } from "./alerts";

const none = () => {};

describe("the canvas's alerts", () => {
  it("says what Save could not keep while what opening could not read is still said", () => {
    const shown = canvasAlerts({
      import: { text: "lost-notes.txt could not be read from the workspace.", dismiss: none },
      files: { text: "Saved, but lost-notes.txt is not in the file: it could not be read.", dismiss: none },
      chem: { text: null, dismiss: none },
    });
    expect(shown.map((a) => a.text)).toEqual([
      "lost-notes.txt could not be read from the workspace.",
      "Saved, but lost-notes.txt is not in the file: it could not be read.",
    ]);
  });

  it("dismisses each by itself", () => {
    const gone: string[] = [];
    const shown = canvasAlerts({
      import: { text: "a", dismiss: () => gone.push("import") },
      files: { text: "b", dismiss: () => gone.push("files") },
      chem: { text: "c", dismiss: () => gone.push("chem") },
    });
    shown[1].dismiss();
    expect(gone).toEqual(["files"]);
    expect(shown.map((a) => a.key)).toEqual(["import", "files", "chem"]);
  });

  it("says which only tells what was done, and is no warning: the chemistry's, where it is said so", () => {
    const of = (tells: boolean) => canvasAlerts({ import: { text: "a", dismiss: none }, files: { text: "b", dismiss: none }, chem: { text: "c", tells, dismiss: none } }).map((a) => a.tells);
    expect([of(true), of(false)]).toEqual([[undefined, undefined, true], [undefined, undefined, undefined]]);
  });

  it("draws one that only tells with the corner's mark of information, and any other with the warning sign", () => {
    // (the page's line and the corner's card, read from the source: each pressed only in the app)
    const read = (f: string) => readFileSync(join(process.cwd(), "src/ui", f), "utf8");
    const mark = '<InformationCircleIcon className="h-4 w-4 shrink-0 text-accel-base" />';
    expect(read("network/NetworkToasts.tsx")).toContain(mark);
    expect(read("features/Workspace/Workspace.tsx")).toContain(`{a.tells ? ${mark} : <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-accel-accent" />}`);
  });

  it("says nothing where there is nothing to say", () => {
    expect(canvasAlerts({ import: null, files: { text: null, dismiss: none }, chem: { text: null, dismiss: none } })).toEqual([]);
  });
});
