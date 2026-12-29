/** How a request to the worker of a plugin that fills a role fails (./client asks it), for whoever tells one failure from another. */

/** An answer that is an error: the plugin could not do what was asked. */
export class ChemError extends Error {}

/** No answer in the time a request was given from its hand-over: the worker held on it is started afresh (lib/plugins/queue). */
export class ChemTimeout extends ChemError {}

/** A request its worker was never handed after all: the backend refused to, as a `converse` with no key kept, in the backend's words. */
export class ChemNotAsked extends ChemError {}

/** A request let go of by whoever asked it (`Ask.signal`): Stop on a 3D structure being made, say. */
export class ChemStopped extends ChemError {}

/** A worker's answer that it could not do what it was asked (`{ok: false, error}`): its words, not written for the screen (lib/plugins/failureSaid). */
export class ChemRefusal extends ChemError {}
