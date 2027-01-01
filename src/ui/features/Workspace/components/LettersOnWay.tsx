import { useCallback, useEffect, useRef, useState } from "react";
import { useDrawnClock } from "./drawnLayoutContext";
import { Letters2D } from "./Letters2D";
import { wayGone, type AnewLetters } from "./wordsAnew";

/** The letters of words changed by no hand (./wordsAnew), on their way by themselves: what holds them is drawn again as they set out (`ready`) and as they are there (`over`) alone. Not seen till they set out, but for those kept standing (`at`). */
export default function LettersOnWay({ way: { letters, off, since, ready, over }, typeface, strength = 1 }: { way: AnewLetters; typeface?: string; /** How strong the words themselves are: with what they belong to, or going. */ strength?: number }) {
  const [, setFrame] = useState(0);
  const [there, setThere] = useState(false);
  const clock = useDrawnClock(since != null && !there, useCallback(() => setFrame((n) => n + 1), []));
  const u = since == null ? 0 : wayGone(clock.now() - since);
  const done = since != null && u >= 1;
  if (done && !there) setThere(true);
  const told = useRef(over);
  told.current = over;
  useEffect(() => {
    if (done) told.current();
  }, [done]);
  return (
    <group position={[off.x, off.y, 0]} visible={since != null}>
      <Letters2D letters={letters} u={u} ready={ready} typeface={typeface} strength={strength} />
    </group>
  );
}
