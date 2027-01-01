/**
 * The ways a worker may be started in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure shown in any page*). A browser starts
 * one from the page's own site alone, and a page may forbid that too, so they are tried in turn: from the worker's own address, as the app
 * starts it; and from a line of script made in the page that imports that address. Which are refused is told by asking: a browser throws,
 * or says so on the worker later, and until one has answered nothing is known of it.
 */

/** The browser's `Worker`, or what is made as it is. */
export type WorkerClass = new (url: URL, options?: WorkerOptions) => Worker;

/** (made only where there are workers; the line's address is kept, each worker started later being started from it) */
function ways(): WorkerClass[] {
  const lines = new Map<string, string>();
  const lineFor = ({ href }: URL): string => {
    const line = lines.get(href) ?? URL.createObjectURL(new Blob([`import ${JSON.stringify(href)};`], { type: "text/javascript" }));
    lines.set(href, line);
    return line;
  };
  return [
    Worker,
    class extends Worker {
      constructor(url: URL, options?: WorkerOptions) {
        super(lineFor(url), options);
      }
    },
  ];
}

/** The worker `make` starts, once it has answered `question`; null where it is refused, or fails first. */
function answering(make: () => Worker, question: object): Promise<Worker | null> {
  return new Promise((done) => {
    try {
      const worker = make();
      worker.onmessage = () => done(worker);
      worker.onerror = () => {
        worker.terminate();
        done(null);
      };
      worker.postMessage({ ...question, id: 0 });
    } catch {
      done(null);
    }
  });
}

/**
 * How to start a worker that `startedBy` starts by the class it is given: by the first way in which one answers `question`, which costs it
 * nothing; that one is the first given. Null where no way is let be.
 */
export async function wayFound(startedBy: (by: WorkerClass) => Worker, question: object): Promise<(() => Worker) | null> {
  for (const way of ways()) {
    let first = await answering(() => startedBy(way), question);
    if (!first) continue;
    return () => {
      const worker = first ?? startedBy(way);
      first = null;
      return worker;
    };
  }
  return null;
}
