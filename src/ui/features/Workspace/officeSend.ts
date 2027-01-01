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

const links = new WeakMap<object, { send: SendNow; end: () => void }>();

/** `send` is how `store`'s canvas gives its document what it shows, `end` what ends that as the document is gone; what is given back takes both away. */
export function setOfficeSend(store: object, send: SendNow, end: () => void = () => {}): () => void {
  const link = { send, end };
  links.set(store, link);
  return () => {
    if (links.get(store) === link) links.delete(store);
  };
}

export const officeSendOf = (store: object): SendNow | undefined => links.get(store)?.send;

/** The document `store`'s canvas was opened from is gone: from now on nothing is sent to it, nor said of it. */
export function endOfficeLink(store: object): void {
  const link = links.get(store);
  links.delete(store);
  link?.end();
}
