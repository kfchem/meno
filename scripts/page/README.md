# What the page does at rest

A development script, not part of the app: whether the page, emptied again,
comes to rest. It types a few SMILES in Quick Add - one large molecule, the
same one 2, 4, 8 and 16 times, fourteen different parts - deletes each drawing
after 2, 6 or 15 s, and reads the processor time of the page and all its
workers over 20 s, from 25 s after the delete: by then a notice has gone and
the browser has given the memory back, half a second of work of its own. It
ends with an error where any takes more than 2 % of a core: work goes on then
that nobody waits for (docs/ARCHITECTURE.md, *Work off the drawing thread*).

```
npm run dev                                   # the page, in a shell of its own
npm run page-rest -- http://localhost:5173/   # about ten minutes
```

It is run by hand, not with the tests: it needs a browser of the Chromium
family already on the machine, found as `scripts/figure/still` finds one
(`STILL_BROWSER`, `STILL_GL`), and a machine that is not busy with other work
gives the steadier numbers. A key pressed or a pointer moved in that browser is
work as well; it is started without a window, and nobody does.
