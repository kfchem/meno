import { platform } from "../../../../lib/platform";
import { tellWindowSeen } from "./runningTick";

let heard: Promise<void> | null = null;

/**
 * Hears the shell's word on whether Meno's window can be seen - minimised
 * or hidden, it cannot - and gives it to the running marks' gate
 * (runningTick): asked once as it starts (a window started minimised), then
 * told at each change - an answer to the ask dropped where an event came
 * after it was sent. Where the shell has no word on it, or asking fails: the
 * window taken as seen. Once for the page, however often it is called.
 */
export function hearWindowSeen(): Promise<void> {
  heard ??= (async () => {
    try {
      await platform().window.onSeen?.(tellWindowSeen);
    } catch (e) {
      console.warn(`whether the window is seen not heard: ${e instanceof Error ? e.message : String(e)}`);
    }
  })();
  return heard;
}
