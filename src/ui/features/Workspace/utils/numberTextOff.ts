/** A drawn atom as a file keeps it: the kind of number it shows, not the number as written - written again as it opens (utils/drawnNumbers `numbersSettled`). */
export function numberTextOff<A extends { numberText?: unknown }>(a: A): A {
  if (!("numberText" in a)) return a;
  const { numberText: _t, ...rest } = a;
  return rest as A;
}
