import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePresence } from "motion/react";
import { useLeaving } from "../../theme/leaving";
import { columnOverOf } from "./components/columnOver";
import { useEditorStore } from "./store";

/**
 * A body of the column that is the page's HTML - a table, a conversation,
 * the slides' steps - by its name (`name`), coming, there or going as
 * another tab is chosen (components/columnOver, which says how strong it is
 * in each frame). It takes the pointer and the keys from its first frame;
 * going, it takes none, is not read out, and stays as wide as it was laid
 * out (`width`), whatever the column comes to. `covers`: the canvas is not
 * seen through it.
 */
export default function ColumnBody({ name, width, covers = true, children }: { name: string; width: number; covers?: boolean; children: ReactNode }) {
  const over = columnOverOf(useEditorStore());
  const at = useRef<HTMLDivElement>(null);
  const [here, gone] = usePresence();
  const { held } = useLeaving();
  const leave = useRef(gone);
  leave.current = gone;
  useLayoutEffect(() => {
    over.came(name, {
      covers,
      draw: (strength) => {
        const el = at.current;
        if (!el) return;
        el.style.opacity = strength === null ? "" : String(strength);
        el.style.willChange = strength === null ? "" : "opacity";
      },
      gone: () => leave.current?.(),
    });
    return () => over.left(name);
  }, [over, name, covers]);
  return (
    <div ref={at} {...held} inert={!here} data-column-body={name} className="absolute inset-y-0 left-0" style={{ width: here ? "100%" : width }}>
      {children}
    </div>
  );
}
