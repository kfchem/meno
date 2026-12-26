import { useState } from "react";
import type { OptionValues } from "../../../lib/options";
import type { Writer } from "../../../lib/io/writers";
import { AS_DRAWN, TYPED, widthAsked, widthName, widthSaid, type PictureDrawn } from "../../../lib/picture/askedWidth";
import { ChoicesOpen } from "./choicesOpen";
import MenuChoice from "./MenuChoice";
import { choicesOf, tooLarge } from "./utils/pictureTooLarge";

/**
 * How large a picture is written, on Export's card (docs/FILE-IO.md, *Save
 * and Export*): *Width* - as drawn, a journal's column, or one typed - and,
 * of a picture of pixels, *Resolution*, each one row whose choices ease open
 * in place (MenuChoice). Under the width, what it makes of the drawing
 * (`drawn`, once it is measured), said as it is chosen; under the resolution,
 * why it cannot be so fine, where it cannot. A column of the page has its
 * `own` width, said in the row's place: there is none to choose.
 */
export default function ExportSize({ writer, values, drawn, own, onChange }: { writer: Writer; values: OptionValues; drawn?: PictureDrawn; own?: string; onChange: (values: OptionValues) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  // (the last width typed, a choice of its own: the one there was as the row opened, no row coming under the pointer while another is typed)
  const typed = String(values.typedWidth ?? "");
  const [kept, setKept] = useState(typed);
  const width = String(values.width ?? AS_DRAWN);
  const widths = choicesOf(writer, "width").filter((c) => c.value !== TYPED);
  const resolutions = choicesOf(writer, "dpi");
  const refused = tooLarge(writer, values, drawn);
  return (
    <div className="-mx-3">
      <ChoicesOpen
        value={{
          open,
          setOpen: (name) => {
            if (name === "Width") setKept(typed);
            setOpen(name);
          },
        }}
      >
        {own ? <p className="h-8 px-3 flex items-center justify-between gap-4"><span>Width</span><span className="text-xs text-gh-gray">{own}</span></p> : <MenuChoice
          set={{
            name: "Width",
            now: width === TYPED ? typed : (widths.find((c) => c.value === width)?.label ?? ""),
            options: [
              ...widths.map((c) => ({ name: c.label, on: c.value === width, pick: () => onChange({ ...values, width: c.value }) })),
              ...(kept ? [{ name: kept, on: width === TYPED && typed === kept, pick: () => onChange({ ...values, width: TYPED, typedWidth: kept }) }] : []),
            ],
          }}
          more={(shut) => <TypedWidth give={(w) => onChange({ ...values, width: TYPED, typedWidth: w })} done={shut} />}
          note={drawn && <p className="px-3 pb-1.5 text-xs text-gh-gray">{widthSaid(drawn, widthAsked(values))}</p>}
        />}
        {resolutions.length > 0 && (
          <MenuChoice
            set={{
              name: "Resolution",
              now: resolutions.find((c) => c.value === values.dpi)?.label ?? "",
              options: resolutions.map((c) => ({ name: c.label, on: c.value === values.dpi, pick: () => onChange({ ...values, dpi: c.value }) })),
            }}
            note={
              refused && (
                <p role="alert" className="px-3 pb-1.5 text-xs text-accel-accent">
                  {refused}
                </p>
              )
            }
          />
        )}
      </ChoicesOpen>
    </div>
  );
}

/** A width typed, in millimetres or inches, under the choices: given as it is typed, so that what it comes to is seen - its box marked where it reads as none - and Enter shuts the row (`done`, told the width). */
export function TypedWidth({ give, done }: { give?: (width: string) => void; done: (width: string) => void }) {
  const [typed, setTyped] = useState("");
  const ok = !typed.trim() || widthName(typed) != null;
  return (
    <label className="h-9 pl-6 pr-3 flex items-center text-xs text-gh-gray">
      Other
      <input
        aria-label="Other width"
        data-native-undo=""
        placeholder="mm or in"
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value);
          const width = widthName(e.target.value);
          if (width) give?.(width);
        }}
        onKeyDown={(e) => {
          const width = e.key === "Enter" ? widthName(typed) : null;
          if (width) done(width);
        }}
        className={`ml-auto w-20 h-7 rounded-md border px-2 text-xs text-right text-gh-black tabular-nums outline-none ${ok ? "border-gh-line focus:border-accel-base" : "border-accel-accent"}`}
      />
    </label>
  );
}
