/**
 * How long a picture that is copied, written or printed waits for a
 * typeface's file, at most. Files are waited for until they are read or found
 * not to be had, so a slow computer gets its picture whole, only later; this
 * is for one whose reading never ends. The picture is then made without it -
 * its words kept as text, for the reader's own typefaces - and the page has
 * the file whenever it comes.
 */
export const FILE_WAIT_MS = 10_000;

/** Once `reading` has come to an end, well or not, or has been waited for as long as it may be. */
export function readOrNot(reading: Promise<unknown>): Promise<void> {
  return new Promise((done) => {
    const limit = setTimeout(done, FILE_WAIT_MS);
    const end = () => {
      clearTimeout(limit);
      done();
    };
    reading.then(end, end);
  });
}
