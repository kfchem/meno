import { useEffect, useState } from "react";

/** A structure drawn as an SVG, for a row of Quick Add's field: laid out off the page's thread, and let go of with the row. */
export type Pictured = (smiles: string, signal: AbortSignal) => Promise<string>;

/** As large as its row has room for, and never larger than drawn. */
const fitted = (svg: string) => svg.replace(/^<svg([^>]*?) width="([\d.e+-]+)" height="([\d.e+-]+)"/, (_m, rest, w, h) => `<svg${rest} width="${w}" height="${h}" style="max-width:100%;max-height:100%;width:auto;height:auto"`);

/** The small drawing in a name's row, by which the compounds one name can be of are told apart. Its room is there from the first, and the drawing eases into it. Put into the page itself, not shown as an image: an image has none of the page's typefaces, and its labels would be in another. */
export default function NamePicture({ smiles, pictured }: { smiles: string; pictured: Pictured }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    const left = new AbortController();
    pictured(smiles, left.signal).then(
      (made) => !left.signal.aborted && setSvg(fitted(made)),
      // (not drawn: its room stays empty, its name and formula beside it)
      () => {},
    );
    return () => left.abort();
  }, [smiles, pictured]);
  return (
    <span className="flex h-10 w-16 shrink-0 items-center justify-center" aria-hidden>
      {svg && <span className="meno-in-a-moment flex h-full w-full items-center justify-center" dangerouslySetInnerHTML={{ __html: svg }} />}
    </span>
  );
}
