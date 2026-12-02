/**
 * A tip's wait: it shows only once the pointer has rested on the same thing for `ms`, so that crossing a card's state line,
 * or a port, shows nothing. Moving to another thing starts the wait afresh; going off it shows nothing at once.
 */
export class TipWait {
  private rested: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private on: string | null = null;
  constructor(
    private readonly ms: number,
    private readonly wake: () => void,
  ) {}
  /** The key pointed at now (null for nothing): starts the wait where it is a new one. */
  follow(key: string | null): void {
    if (key === this.on) return;
    this.on = key;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (key === null) {
      this.rested = null;
      return;
    }
    if (this.rested !== key) this.rested = null;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.rested = key;
      this.wake();
    }, this.ms);
  }
  /** Whether the tip of `key` may show: the pointer has rested on it. */
  shows(key: string | null): boolean {
    return key !== null && this.rested === key;
  }
  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
