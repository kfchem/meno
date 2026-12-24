import { Suspense, type ComponentProps } from "react";
import { Text } from "@react-three/drei";

/**
 * Words set on the page (drei's `Text`), which come in once their type has
 * been read, the first time each type is used - only they waiting for it. A
 * `Text` with nothing round it to wait in its place holds up the whole
 * canvas meanwhile: the first text or PDF brought to a page, the column
 * opened over a page that was not drawn again until its name's type had come.
 */
export default function PageText(props: ComponentProps<typeof Text>) {
  return (
    <Suspense fallback={null}>
      <Text {...props} />
    </Suspense>
  );
}
