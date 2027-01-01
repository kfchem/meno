// The question each worker of the element's page is asked in a browser (workers.ts): one for every worker there is, and an answer told from a wrong one.
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { SHARING, WHOLE } from "../../vite.workers";
import { answeredRight, askedInPage, readMessage, WORKERS, writtenMessage } from "./workers";

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));

/** The workers the sources start, by their files' names before `Worker.ts`, each with the files that start it. */
function started(): Map<string, string[]> {
  const by = new Map<string, string[]>();
  for (const file of readdirSync(SRC, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
    for (const [, name] of readFileSync(join(SRC, file), "utf8").matchAll(/new URL\(\s*["'`][\w./-]*?(\w+)Worker\.ts["'`]/g)) by.set(name, [...(by.get(name) ?? []), file.split(sep).join("/")]);
  }
  return by;
}

it("has a question for every worker the page starts: a new one needs its own", () => {
  // (one the app's window alone starts is none of the element's)
  const ofThePage = [...started()].filter(([, files]) => files.some((f) => f !== "main.tsx")).map(([name]) => name);
  expect(Object.keys(WORKERS).sort()).toEqual(ofThePage.sort());
});

it("says of every worker the page starts, once, whether it imports the page's files or is built whole", () => {
  expect([...SHARING, ...Object.keys(WHOLE)].sort()).toEqual(Object.keys(WORKERS).sort());
});

it("knows what each is to answer, and tells it from another", () => {
  for (const [name, question] of Object.entries(WORKERS)) {
    const asked = question();
    expect(answeredRight(JSON.stringify({ failed: "it did not start" }), asked), name).toEqual({ same: false, said: "it did not start" });
    if (typeof asked.answer === "function") {
      expect(asked.answer({ ok: false }), name).toBe(false);
      continue;
    }
    const answer = JSON.stringify(writtenMessage({ ...asked.answer, id: asked.sent.length }));
    expect(answer, name).not.toMatch(/"(ok":false|failed|error)"/);
    expect(answeredRight(answer, asked), name).toEqual({ same: true, said: "to the byte" });
    expect(answeredRight(answer.replace(/\d(?=\D*$)/, (d) => String((Number(d) + 1) % 10)).replace(/true(?=\D*$)/, "false"), asked).same, name).toBe(false);
  }
});

it("writes what a message holds as text, and reads it back", () => {
  const message = { id: 1, by: new Map([[1, { at: Float32Array.of(0.5, 2) }]]), of: new Set(["C"]), xyz: Float64Array.of(1.25), png: Uint8Array.of(1, 2).buffer, none: null };
  expect(readMessage(JSON.parse(JSON.stringify(writtenMessage(message))) as never)).toEqual(message);
  expect(askedInPage("/x.js", { sent: [{ a: 1 }], answer: {} })).toContain('{"id":1,"a":1}');
});
