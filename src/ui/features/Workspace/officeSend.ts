/**
 * The document in Office a canvas was opened from, as its Save knows it: what
 * sends it what it has not been given yet (hooks/useOfficeLink, which sends
 * each change by itself once the drawing settles). By the canvas's store, for
 * as long as the canvas is up.
 */

/**
 * What is not sent yet, sent now: whether the document has all of the canvas; why not, thrown - what it cannot hold among it, but where
 * the rest is kept (`restKept`), in a file of the canvas's own.
 */
export type SendNow = (restKept?: boolean) => Promise<boolean>;

const senders = new WeakMap<object, SendNow>();

/** `send` is how `store`'s canvas gives its document what it shows; what is given back takes that away. */
export function setOfficeSend(store: object, send: SendNow): () => void {
  senders.set(store, send);
  return () => {
    if (senders.get(store) === send) senders.delete(store);
  };
}

export const officeSendOf = (store: object): SendNow | undefined => senders.get(store);
