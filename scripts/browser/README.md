# Meno in a browser page

A check that Meno still works in a browser page, without the desktop shell. It
is a development script, not part of the app.

```
npm run browser-page                      # the SVG into a temporary folder
npm run browser-page -- path/to/out.svg
```

It builds the app's page with Vite as the app is built, serves it on the
loopback and opens it in a browser without a window. There, by keys and the
pointer: aspirin is drawn from a SMILES typed in the field Space pressed twice
opens, deleted and brought back by undo; ethane is drawn, its bond made double
by the pointer on it and `2`, and undone; and aspirin is written as SVG. What
is on the page is read by copying it. It ends with status 0 only where all of
that happened and the page's console had no error - an exception,
`console.error`, or a file not found.

The page's entry (`page/entry.ts`) is the app's own `src/main.tsx` with one
door for the check besides: what was copied, read back, and its SVG by
Export's writer. Export itself asks where to write through the desktop shell's
dialog, which a browser page does not have, so the check does not go through
it.

The browser is found as the still script finds it
(`scripts/figure/still/README.md`: `STILL_BROWSER`, else the usual places);
nothing is downloaded. The repository's checks run it on Linux and on Windows,
with the browsers those runners have. A run takes under half a minute on a
desk machine, the build included.
