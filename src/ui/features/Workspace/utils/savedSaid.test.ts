/** What a save says where not all of it is in the file, or the file as it was is kept beside it: each case written out. */
import { describe, expect, it } from "vitest";
import { jobFilesEarlierUnsaved, jobFilesNoRoomUnsaved, jobsNotFoundUnsaved, type NoRoom } from "../workflow/keptJobs";
import { leftOutUnsaved } from "./readNotes";
import { savedSaid } from "./savedSaid";
import { notKeptUnsaved, nowhereUnsaved } from "./workspace";

const full: NoRoom = { files: 1, most: "files", only: 0, going: 0, earlier: 0 };

describe("what a save says", () => {
  it("is nothing where all of it was saved and no file is kept beside it", () => {
    expect(savedSaid([null, null], null)).toBeNull();
    expect(savedSaid([], undefined)).toBeNull();
  });

  it("names the file kept beside it, where that is all there is to say", () => {
    expect(savedSaid([null], "Route.meno.bak")).toBe("Saved. The file as it was is kept beside it as Route.meno.bak: it may have files of steps' jobs that this one does not.");
  });

  it("is one sentence for one thing not saved, and then where it is and the file kept beside it", () => {
    expect(savedSaid([notKeptUnsaved(["a.out"], null)])).toBe("Saved, but a.out is not in the file: it could not be read.");
    expect(savedSaid([notKeptUnsaved(["a.out"], "R.bak")], "R.bak")).toBe("Saved, but a.out is not in the file: it could not be read. The file as it was is kept beside it as R.bak.");
    expect(savedSaid([notKeptUnsaved([], null, 2)])).toBe("Saved, but 2 files of steps' jobs are not in the file: they could not be read.");
    expect(savedSaid([nowhereUnsaved(1)], "R.bak")).toBe(
      "Saved, but 1 structure is not in the file: it has no place on the page, where nothing of it is seen. The file as it was is kept beside it as R.bak: it may have files of steps' jobs that this one does not.",
    );
    expect(savedSaid([jobFilesNoRoomUnsaved(full, true)])).toBe(
      "Saved, but 1 file of a step's job is not in the file: a workspace file keeps at most 10,000 files. It is in its job's folder. Don't keep raw outputs on a step makes room.",
    );
  });

  it("is one sentence for several, \"Saved\" said once, what is said of them after it and the file kept beside it last", () => {
    const said = savedSaid(
      [
        notKeptUnsaved(["a.out"], "R.bak"),
        leftOutUnsaved({ arrow: 1 }, null),
        jobFilesEarlierUnsaved(1),
        jobsNotFoundUnsaved([{ steps: ["Optimise"] }] as never),
        nowhereUnsaved(2),
        jobFilesNoRoomUnsaved(full, false),
      ],
      "R.bak",
    )!;
    expect(said.startsWith("Saved, but a.out is not in the file: it could not be read; ")).toBe(true);
    expect(said.match(/Saved/g)).toHaveLength(1);
    expect(said).toContain("; 1 file of a step's job, changed since, could not be read: the workspace keeps the earlier one; the files of 1 job of Optimise are not in the file: its folder was not found or could not be read; 2 structures are not in the file: they have no place on the page, where nothing of them is seen; and 1 file of a step's job is not in the file: a workspace file keeps at most 10,000 files. It is in its job's folder. The file as it was is kept beside it as R.bak.");
  });
});
