import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Takes from "../../../controls/Takes";
import { takesSaid } from "../../../controls/number";
import { useRefused } from "../../../controls/refused";
import { COLORS } from "../../../theme/colors";
import { typedValue } from "../utils/typedValue";

/**
 * A measurement's value being typed, in its chip: the number as it is now,
 * selected, and its unit; Enter sets what is typed (a comma or a true minus
 * read as well) - or, where that is no number, goes back to the one it is,
 * selected again, and says what it takes (docs/LOOK.md, Controls). Escape or
 * leaving the field lets it go.
 */
export default function MeasureField({ text, onSet, onDone }: { text: string; onSet: (value: number) => void; onDone: () => void }) {
  const unit = text.endsWith("Å") ? " Å" : "°";
  const [now] = useState(() => text.replace(/\s*(Å|°)$/, "").replace("\u2212", "-"));
  const [value, setValue] = useState(now);
  const field = useRef<HTMLInputElement>(null);
  const [refused, refuse] = useRefused(field);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const set = () => {
    const v = typedValue(value);
    if (Number.isFinite(v)) return onSet(v);
    flushSync(() => setValue(now));
    field.current?.select();
    refuse(true);
  };
  return (
    <span className="inline-flex items-baseline">
      <input
        ref={field}
        value={value}
        inputMode="decimal"
        aria-label="Value"
        aria-invalid={refused || undefined}
        onChange={(e) => {
          refuse(false);
          setValue(e.target.value);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") set();
          else if (e.key === "Escape") onDone();
        }}
        onBlur={onDone}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto w-[5ch] bg-transparent text-right tabular-nums outline-none select-text transition-shadow duration-150 ease-meno"
        style={{ width: `${Math.max(3, value.length + 0.5)}ch`, boxShadow: `0 1px 0 ${refused ? COLORS.attention : "transparent"}` }}
      />
      <span>{unit}</span>
      <Takes field={field} refused={refused} said={takesSaid({})} />
    </span>
  );
}
