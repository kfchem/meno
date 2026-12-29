/** That nothing reads a file: apart from ./found, so that the registry (./reading) loads nothing that reads or checks one. */

/**
 * Why a file is not read: no plugin added reads it. `suggest` holds the
 * plugins not added that read it, by id - those here, and those on offer
 * online, made for this system - each to add.
 */
export class NotRead extends Error {
  constructor(
    message: string,
    readonly suggest: readonly string[] = [],
  ) {
    super(message);
  }
}

/** What is said of file `name` where nothing here reads its kind. */
export const nothingReads = (name: string) => new NotRead(`No plugin added reads ${name}.`);
