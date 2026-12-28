/**
 * What work that can be done in turns comes to, done all at once: a
 * generator that stops where its turn is up, saying how much it has been
 * through (in turns, with the page going on between them: the Workspace's
 * utils/inTurns).
 */
export function drained<T>(turns: Generator<number, T>): T {
  for (;;) {
    const turn = turns.next();
    if (turn.done) return turn.value;
  }
}
