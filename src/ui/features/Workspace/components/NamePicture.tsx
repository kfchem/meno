import { useEffect, useState } from "react";

/** A structure drawn as an SVG, for a row of Quick Add's field: laid out off the page's thread, and let go of with the row. */
export type Pictured = (smiles: string, signal: AbortSignal) => Promise<string>;

/** The small drawing in a name's row, by which the compounds one name can be of are told apart. Its room is there from the first, and the drawing eases into it. */
export default function NamePicture({ smiles, pictured }: { smiles: string; pictured: Pictured }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    const left = new AbortController();
    pictured(smiles, left.signal).then(
      (made) => !left.signal.aborted && setSvg(made),
      // (not drawn: its room stays empty, its name and formula beside it)
      () => {},
    );
    return () => left.abort();
  }, [smiles, pictured]);
  return (
    <span className="flex h-10 w-16 shrink-0 items-center justify-center" aria-hidden>
      {svg && <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="" className="meno-in-a-moment max-h-full max-w-full object-contain" />}
    </span>
  );
}
