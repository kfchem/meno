# Does a written picture show what the page shows?

A development script, not part of the app, with no promised interface. It puts each of some forty pages (`pages.ts`: common molecules and made-up pages that between them hold the kinds of things a page can hold) on the app's own page, takes what the screen shows, makes each written form of the same drawing with the app's own writers, and lays the two over each other.

```
npm run dev -- --port 5199                 # in another terminal
node scripts/figure/written/compare.mjs --url http://localhost:5199/ --out <folder> [page ids]
```

It needs Node 22, a browser of the Chromium family (`STILL_BROWSER` to name it) and `pdftoppm`. All forty pages take about five minutes.

The forms: `svg` (Export), `png` (a copy, at 600 dpi), `emf` and `gdi` (a copy's metafile, its two drawings, each played by `emfToSvg.ts`), `pdf` (a print frame's document, printed by the headless browser). For each page and form the folder gets the written picture, the overlay (`-over`: red is ink the page alone has, blue the written form alone, orange another colour) and, in `results.json`, the places where they part: how many, their area, and how far the furthest ink lies from any ink of the other, in points.

What to know when reading it:

- A browser cannot read the system's typefaces, which the app reads through its shell, so the script hands the page the files of the few the pages use, each with its bold, italic and bold italic. Without them every Arial label differs, which is the harness and not the app.
- A copy's metafile names its typefaces and does not carry them: a Japanese word in it names a Japanese typeface of Windows (`src/lib/chem/readerFaces.ts`), drawn here in the system's where that is not installed, and differs in its strokes, not its places. A copy's PNG has its letters drawn as shapes, the page's own.
- The metafile and the PDF are drawn here by stand-ins (`emfToSvg.ts`, the headless browser's print), not by the programs that would show them.
- Not compared: pictures and PDF pages lying on the page, films, stacks, surfaces and ribbons. Marks that are the page's alone (a frame's edge and name, a warning's box, the ring of a structure something covers, on the page `front-and-back`) are never written.
- A difference under 0.22 pt is taken as the anti-aliasing of an edge.
