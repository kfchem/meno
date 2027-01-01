/**
 * The typefaces a picture's letters are set in, put in place in a page that is not Meno's. A face declared inside an element's own root is
 * not taken by browsers, so each is made by script and added to the document's set (CSS Font Loading Module, `FontFace`,
 * `FontFaceSet.add`), once, under its own name: added, it costs nothing until a letter asks for it.
 */

/** The letters the Japanese face is asked for by, and no other: kana, Chinese characters, their marks and the full-width forms. */
const JAPANESE = "U+2E80-2FDF, U+3000-30FF, U+31F0-31FF, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FF00-FFEF";

/** Each weight a label can be set in (lib/chem/labelFonts), by the face the app draws it with; Bold is the file the page's canvas draws from too, so that it is fetched once. */
export const faces = (): [family: string, file: URL, as: FontFaceDescriptors][] => [
  ["IBM Plex Sans", new URL("../../assets/fonts/IBMPlexSans-Regular.woff2", import.meta.url), { weight: "400" }],
  ["IBM Plex Sans", new URL("../../assets/fonts/IBMPlexSans-Italic.woff2", import.meta.url), { weight: "400", style: "italic" }],
  ["IBM Plex Sans", new URL("../../assets/fonts/IBMPlexSans-Medium.woff2", import.meta.url), { weight: "500" }],
  ["IBM Plex Sans", new URL("../../assets/fonts/IBMPlexSans-MediumItalic.woff2", import.meta.url), { weight: "500", style: "italic" }],
  ["IBM Plex Sans", new URL("../../assets/fonts/IBMPlexSans-SemiBold.woff2", import.meta.url), { weight: "600" }],
  ["IBM Plex Sans", new URL("../../assets/fonts/IBMPlexSans-SemiBoldItalic.woff2", import.meta.url), { weight: "600", style: "italic" }],
  ["IBM Plex Sans", new URL("../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf", import.meta.url), { weight: "700" }],
  ["IBM Plex Sans", new URL("../../../src-tauri/resources/fonts/IBMPlexSans-BoldItalic.ttf", import.meta.url), { weight: "700", style: "italic" }],
  ["IBM Plex Sans JP", new URL("../../assets/fonts/IBMPlexSansJP-Regular.ttf", import.meta.url), { weight: "400", unicodeRange: JAPANESE }],
];

let added = false;

/** The faces added to the document's, once: for a picture, and for the page where one is edited. */
export function facesDeclared(): void {
  if (!added) for (const [family, file, as] of faces()) document.fonts.add(new FontFace(family, `url("${file.href}")`, { display: "block", ...as }));
  added = true;
}

/**
 * Waits until every face the letters of `picture`, an element in the page, are set in is there. One that cannot be had is not waited for:
 * the picture is then shown in the reader's nearest, as its list of typefaces says.
 */
export async function facesInPlace(picture: Element): Promise<void> {
  facesDeclared();
  const asked = new Map<string, string>();
  for (const run of picture.querySelectorAll("text, tspan")) {
    const { fontStyle, fontWeight, fontFamily } = getComputedStyle(run);
    const font = `${fontStyle} ${fontWeight} 16px ${fontFamily}`;
    asked.set(font, (asked.get(font) ?? "") + run.textContent);
  }
  await Promise.all([...asked].map(([font, letters]) => document.fonts.load(font, letters).catch(() => [])));
}
