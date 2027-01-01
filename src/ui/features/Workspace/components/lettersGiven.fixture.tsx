/** Letters on their way (./Letters2D) as a test reads them: each where it is by then and as strong, in its group's `userData.texts` as whole texts are, said to be set as soon as they are given. */
import { useLayoutEffect } from "react";
import { lettersAt, type Letters } from "../presenting/wordsBetween";

export function Letters2D({ letters, u, ready }: { letters: readonly Letters[]; u: number; ready: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each set of letters
  useLayoutEffect(() => ready(), [letters]);
  const texts = letters.map((l) => {
    const { strength: opacity, ...at } = lettersAt(l, u, "black");
    return { text: l.text, ...at, opacity };
  });
  return <group userData={{ texts }} />;
}
