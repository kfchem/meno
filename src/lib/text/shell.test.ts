import { describe, expect, it } from "vitest";
import { colouringFor, type Colouring } from "./colouring";
import { Lines } from "./editing";

/** A job script made up: a queue's lines, settings, a loop, a function, strings and here-documents. */
const JOB = `#!/bin/bash
#SBATCH --job-name=scan   # the torsion scan
#SBATCH -n 16
# ordinary comment, #SBATCH named in it
##SBATCH --mem=2G
export OMP_NUM_THREADS=16
N=8 srun -n "$N" true
#SBATCH -t 1:00:00
function prepare() {
  mkdir -p "\${TMPDIR:-/tmp}/run_$SLURM_JOB_ID" && echo done
}
for f in *.xyz; do
  if [[ -s $f ]]; then
    n=$(head -n 1 "$f")
    echo "atoms: $((n + 1)) in \\"$f\\""
  fi
done
cat <<EOF > in.txt
charge $q for done
EOF
cat <<-'END'
\ttext $q
\tEND
echo \${#f} $# a#b
case $1 in
  start) echo 'it
is' ;;
esac
`;

const coloured = (name: string, text: string) => colouringFor(name, text, [], []);

/** The parts of a line coloured, as the words they colour. */
function toned(c: Colouring | null, text: string, line: number): [string, string][] {
  const lines = new Lines(text);
  const l = lines.line(line);
  return (c?.spans(lines, line) ?? []).map((s) => [l.slice(s.from, s.to), s.tone]);
}

/** The line of the script beginning so. */
const at = (start: string) => JOB.split("\n").findIndex((l) => l.startsWith(start));

describe("a shell script's colours", () => {
  const c = coloured("job.sh", JOB);
  const line = (start: string) => toned(c, JOB, at(start));

  it("tell the lines a queue reads from comments", () => {
    expect(line("#!/bin")).toEqual([["#!/bin/bash", "comment"]]);
    expect(line("#SBATCH --job")).toEqual([
      ["#SBATCH", "landmark"],
      [" --job-name=scan   ", "property"],
      ["# the torsion scan", "comment"],
    ]);
    expect(line("#SBATCH -n")).toEqual([
      ["#SBATCH", "landmark"],
      [" -n 16", "property"],
    ]);
    expect(line("# ordinary")).toEqual([["# ordinary comment, #SBATCH named in it", "comment"]]);
    expect(line("##SBATCH")).toEqual([["##SBATCH --mem=2G", "comment"]]);
    // (after a command, the queue reads it no more)
    expect(line("#SBATCH -t")).toEqual([["#SBATCH -t 1:00:00", "comment"]]);
  });

  it("tell PBS's lines, and Grid Engine's wherever they stand", () => {
    const pbs = "#!/bin/sh\n#PBS -l nodes=1\n#$ -cwd\nls\n#PBS -q long\n#$ -N water\n#$HOME is not read\n";
    const p = coloured("a.sh", pbs);
    expect(toned(p, pbs, 1)[0]).toEqual(["#PBS", "landmark"]);
    expect(toned(p, pbs, 2)[0]).toEqual(["#$", "landmark"]);
    expect(toned(p, pbs, 4)).toEqual([["#PBS -q long", "comment"]]);
    expect(toned(p, pbs, 5)[0]).toEqual(["#$", "landmark"]);
    expect(toned(p, pbs, 6)).toEqual([["#$HOME is not read", "comment"]]);
  });

  it("are the reserved words', where a command begins", () => {
    expect(line("export")).toEqual([
      ["export", "keyword"],
      ["16", "number"],
    ]);
    expect(line("N=8")).toEqual([
      ["8", "number"],
      ['"', "string"],
      ["$N", "property"],
      ['"', "string"],
    ]);
    expect(line("function")).toEqual([
      ["function", "keyword"],
      ["prepare", "name"],
      ["{", "keyword"],
    ]);
    expect(line("  mkdir")).toEqual([
      ['"', "string"],
      ["${TMPDIR:-/tmp}", "property"],
      ["/run_", "string"],
      ["$SLURM_JOB_ID", "property"],
      ['"', "string"],
    ]);
    expect(line("for f")).toEqual([
      ["for", "keyword"],
      ["in", "keyword"],
      ["do", "keyword"],
    ]);
    expect(line("  if")).toEqual([
      ["if", "keyword"],
      ["[[", "keyword"],
      ["$f", "property"],
      ["]]", "keyword"],
      ["then", "keyword"],
    ]);
    expect(line("done")).toEqual([["done", "keyword"]]);
    const named = "clean () {\n  :\n}\n";
    expect(toned(coloured("a.bash", named), named, 0)).toEqual([
      ["clean", "name"],
      ["{", "keyword"],
    ]);
  });

  it("are strings', substitutions' and numbers'", () => {
    expect(line("    n=$(head")).toEqual([
      ["1", "number"],
      ['"', "string"],
      ["$f", "property"],
      ['"', "string"],
    ]);
    expect(line('    echo "atoms')).toEqual([
      ['"atoms: ', "string"],
      ["1", "number"],
      [' in \\"', "string"],
      ["$f", "property"],
      ['\\""', "string"],
    ]);
  });

  it("are a here-document's, to the word that closes it", () => {
    expect(line("cat <<EOF")).toEqual([["EOF", "string"]]);
    expect(line("charge")).toEqual([
      ["charge ", "string"],
      ["$q", "property"],
      [" for done", "string"],
    ]);
    expect(line("EOF")).toEqual([["EOF", "string"]]);
    expect(line("\ttext")).toEqual([["\ttext $q", "string"]]);
    expect(line("\tEND")).toEqual([["\tEND", "string"]]);
    // (and the script goes on: `#` inside a word begins no comment)
    expect(line("echo ${#f}")).toEqual([
      ["${#f}", "property"],
      ["$#", "property"],
    ]);
  });

  it("go on over lines: a quoted string, a case", () => {
    expect(line("case")).toEqual([
      ["case", "keyword"],
      ["$1", "property"],
      ["in", "keyword"],
    ]);
    expect(line("  start)")).toEqual([["'it", "string"]]);
    expect(line("is'")).toEqual([["is'", "string"]]);
    expect(line("esac")).toEqual([["esac", "keyword"]]);
  });

  it("follow a change above the lines read", () => {
    const own = coloured("job.slurm", "x=1\n# a\nfi\n");
    const before = "x=1\n# a\nfi\n";
    expect(toned(own, before, 2)).toEqual([["fi", "keyword"]]);
    const after = "x='\n# a\nfi\n";
    expect(toned(own, after, 1)).toEqual([["# a", "string"]]);
    expect(toned(own, after, 2)).toEqual([["fi", "string"]]);
    expect(toned(own, before, 2)).toEqual([["fi", "keyword"]]);
  });

  it("are a text's that begins with #! and names a shell - and Python's, one that names Python", () => {
    const sh = "#!/usr/bin/env bash\nfi\n";
    expect(toned(coloured("job", sh), sh, 1)).toEqual([["fi", "keyword"]]);
    expect(toned(coloured("job.run", sh), sh, 1)).toEqual([["fi", "keyword"]]);
    const py = "#!/usr/bin/env -S python3 -u\ndef f(): pass\n";
    expect(toned(coloured("job", py), py, 1)[0]).toEqual(["def", "keyword"]);
    expect(coloured("job", "#!/usr/bin/perl\nif (1) {}\n")).toBeNull();
    expect(coloured("notes.txt", "a fi\n")).toBeNull();
    // (a name that says what it is stands over its first line)
    const named = "#!/bin/sh\n{}\n";
    expect(toned(coloured("a.json", named), named, 1)).toEqual([]);
  });
});
