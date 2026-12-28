import { describe, expect, it } from "vitest";
import { pressUseMeno, type Before, type FormatDefault } from "./defaultApps";

const format = (more: Partial<FormatDefault>): FormatDefault => ({ ext: "md", app: "Some Viewer", path: "/Applications/Some Viewer.app", meno: false, offered: false, ...more });
const was = { txt: { name: "Other App", path: "/Applications/Other App.app" } };

describe("Use Meno pressed", () => {
  it("records the app replaced before the system is asked, so it is kept though no answer ever comes", () => {
    const done: unknown[] = [];
    void pressUseMeno(format({}), was, (b) => done.push(b), () => (done.push("asked"), new Promise<void>(() => {})));
    expect(done).toEqual([{ ...was, md: { name: "Some Viewer", path: "/Applications/Some Viewer.app" } }, "asked"]);
  });

  it("records nothing where no app opened it, or Meno did", async () => {
    const kept: Record<string, Before>[] = [];
    const asked: string[] = [];
    const make = (ext: string) => (asked.push(ext), Promise.resolve());
    await pressUseMeno(format({ app: null, path: null }), was, (b) => kept.push(b), make);
    await pressUseMeno(format({ app: "Meno", meno: true }), was, (b) => kept.push(b), make);
    expect([kept, asked]).toEqual([[], ["md", "md"]]);
  });
});
