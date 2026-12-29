import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import type { Platform, Target } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

const SHA = "a".repeat(64);
const file = (path: string) => path as unknown as Target;
const JOB = { id: "j1", plugin: "p", program: "p", state: "done", created: 1 };

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("jobs, the platform %s,", (_, through) => {
  it("are begun, looked at and stopped together by the app, why told of each that could not be", async () => {
    const shell = standInShell({ job_start: "j1", job_state: JOB, jobs_stop: { gone: "no job gone" }, job_folder: "/jobs/j1" });
    const jobs = through((await import("./app")).app()).jobs!;
    expect(await jobs.start({ plugin: "p", program: "p", cores: 2 })).toBe("j1");
    expect(await jobs.state("j1")).toEqual(JOB);
    expect(await jobs.stop(["j1", "gone"])).toEqual({ gone: "no job gone" });
    expect(await jobs.folder("j1")).toBe("/jobs/j1");
    expect(shell.lines).toEqual(['job_start {"payload":{"plugin":"p","program":"p","cores":2}}', 'job_state {"id":"j1"}', 'jobs_stop {"ids":["j1","gone"]}', 'job_folder {"id":"j1"}']);
  });

  it("are made in a folder the chemist chooses, or in Meno's own again", async () => {
    let chosen: string | null = "/other";
    const shell = standInShell({ "plugin:dialog|open": () => chosen, jobs_folder_choose: (a: { path: string | null }) => ({ path: a.path ?? "/own", own: !a.path, missing: false }) });
    const jobs = through((await import("./app")).app()).jobs!;
    expect(await jobs.makeIn(await jobs.askFolder("Where"))).toEqual({ path: "/other", own: false, missing: false });
    expect(await jobs.makeIn(null)).toEqual({ path: "/own", own: true, missing: false });
    chosen = null;
    expect(await jobs.askFolder("Where")).toBeNull();
    expect(shell.lines.filter((l) => l.startsWith("jobs_"))).toEqual(['jobs_folder_choose {"path":"/other"}', 'jobs_folder_choose {"path":null}']);
  });

  it("have a file kept of them set down and written back out as its bytes, with what is said of it beside them", async () => {
    const shell = standInShell({ job_write_back: { work: "/jobs/j1/work", differs: false } });
    const jobs = through((await import("./app")).app()).jobs!;
    await jobs.setDown("s1", SHA, new Uint8Array([104, 105]));
    const of = { job: "j1", name: "work/a.txt", sha256: SHA };
    await jobs.writeBack(of, { bytes: new Uint8Array([104, 105]) });
    await jobs.writeBack(of, { from: "/w/\u00e4 b.meno" });
    const said = `"job":"j1","name":"work/a.txt","sha256":"${SHA}"`;
    expect(shell.lines).toEqual([
      `job_file_staged {"bytes":2,"text":"hi"} {"headers":{"save":"s1","sha256":"${SHA}"}}`,
      `job_write_back {"bytes":2,"text":"hi"} {"headers":{${said}}}`,
      `job_write_back {"bytes":0,"text":""} {"headers":{${said},"from":"%2Fw%2F%C3%A4%20b.meno"}}`,
    ]);
  });

  it.each([
    ["/jobs/j1/work", "/jobs/j1/log.txt"],
    ["C:\\jobs\\j1\\work", "C:\\jobs\\j1\\log.txt"],
  ])("have a log written back out read beside their work folder: %s", async (work, log) => {
    const shell = standInShell({ "plugin:fs|read_text_file": () => new TextEncoder().encode("done\n").buffer });
    const jobs = through((await import("./app")).app()).jobs!;
    expect(await jobs.logWrittenBack({ work, differs: false })).toBe("done\n");
    expect(shell.lines).toEqual([`plugin:fs|read_text_file ${JSON.stringify({ path: log })}`]);
  });

  it("have their files looked for where a workspace was saved, and where it is to be", async () => {
    const shell = standInShell({ kept_files_where: { found: [null], holds: true } });
    const jobs = through((await import("./app")).app()).jobs!;
    expect(await jobs.keptFilesWhere({ to: file("/b"), saved: null, places: [file("/a")], asked: [{ sha256: SHA }], lost: [], whole: false })).toEqual({ found: [null], holds: true });
    expect(shell.lines).toEqual([`kept_files_where {"target":"/b","saved":null,"places":["/a"],"asked":[{"sha256":"${SHA}"}],"lost":[],"whole":false}`]);
  });
});

describe("where no program can be run - a page, or no shell -", () => {
  it.each(["page", "none"])("nothing is asked of a shell, and no copy is made of a file opened: %s", async (which) => {
    // (the desktop shell there to be asked, were it asked)
    const shell = standInShell({ jobs_list: [JOB], opened_kept: "/copy", "plugin:fs|read_file": new ArrayBuffer(1) });
    const { setPlatform } = await import("./index");
    const p = which === "page" ? (await import("./page")).page() : (await import("./none")).none;
    expect(p.jobs).toBeNull();
    setPlatform(p);
    const { listJobs, openedKept, stopJob } = await import("../jobs");
    await expect(listJobs()).rejects.toThrow();
    await expect(stopJob("j1")).rejects.toThrow();
    expect(await openedKept("/a.meno", 1, 1, [])).toBeNull();
    const { outputOf } = await import("../calc/asks");
    expect(await outputOf({ name: "x.out", path: "/x.out", sha256: SHA })).toBeUndefined();
    expect(shell.lines).toEqual([]);
  });
});
