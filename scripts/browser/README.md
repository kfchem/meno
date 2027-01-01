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
by the pointer on it and `2`, and undone; and aspirin is written as SVG. It
ends with status 0 only where all of that happened and the page's console had
no error - an exception, `console.error`, or a file not found.

Then a few of Meno's parts (`page/SomeParts.tsx`) are put into that page, and
into one that is not Meno's (`page/site.html`), which has rules of its own for
every button and box and is longer than the window. There they are in a shadow
root, given Meno's look (`src/App.css`) and none of the rules of the app's
window (`src/window.css`). Every value the browser works out for each of their
elements must be the same in both, and the wheel turned over them must scroll
the page they are in.

Each step waits for its sign on the page (the field open, holding what was
typed and gone again, the atoms and bonds drawn, the bond taken as under the pointer), never
for a time, so that a slow machine only takes longer. Where a sign does not
come, what the page holds - the browser and its window, the pointer's and the
bond's places, what is under the pointer and the last keys heard - is said and written with a picture
of the page to `.cache/browser-page`, which the repository's checks keep as an
artifact of a failed run.

The page's entry (`page/entry.ts`) is the app's own `src/main.tsx` with one
door for the check besides: what the workspace's store holds, where the bond
lies on the screen, and the SVG by Export's writer. Export itself asks where
to write through the desktop shell's dialog, which a browser page does not
have, so the check does not go through it.

`npm run browser-examples` opens each example of the manual's page on Meno in one's
own web page (`site/manual/pages/en/web-pages.md`), taken out of its text, and the
website's page of elements, and holds each to what the manual says of it
(`examplesHeld.ts`); those with no script of their own under the content policy the
manual gives as well. With a folder after `--` it takes the manual's pictures there.

`npm run browser-element` does the same for the elements that show a structure
in a page that is not Meno's (docs/ARCHITECTURE.md, *A structure shown in any
page*): a tall page with a field, a key handler and styles of its own is given
a picture made beforehand, a file and a SMILES in turn. Each is held to the
picture Node makes, to its size and to the parts fetched for it, and the page
to scrolling and typing as before; each to its formula, the texts it gives and the
focus. One that may be edited is then worked as a visitor works it: reached into,
a bond drawn out of an atom, undone and done again, switched off and on, cleared.
Of two side by side the keys, the wheel and a finger are the site's till one is
pressed, tapped or entered, then that one's alone, and the site's again by Escape
or a press elsewhere; and the menus there are read for what the page has not.
Nothing is kept in the browser's storage of any of it.
Then (`asItIsLeft.ts`) a grey molecule is left and come back to: the frame kept has no
colour of a light or a mark, is as large as it was in an element of another size and lies
within the corners given; a press that comes with the pointer, or a finger's, turns the
molecule or moves the view, never both; and `turning` begins and ends as it should.
Alone: `npm run browser-element -- left`. A part named alone can be gone through as on a
slow machine, and more than once: `-- left slow=8 rounds=5` has the page's own thread
eight times slower and says of each round whether it held. What a line waits for is the
thing itself, never a time guessed: a picture that stands still or goes on being drawn
otherwise (`comesToRest`, `goesOn` in `ink.ts`), or a sign on the page (`until`, `once`).
Each part has such a name (the table in `element.ts`), several can be named at once, and
each is then gone through on a page of its own.

Two more numbers find a line that holds only on a quick machine (`pace.ts`). `rests=0.2`
takes each set pause at a fifth of its length: a line falls that looked after a pause
guessed long enough. `gap=150` waits 150 ms before each command to the page: a line falls
that needs one to come right after another. A line written anew is held with both, and with
`slow=6`, before it is kept: `-- <part> rests=0.2`, then `gap=150`, then `slow=6`. So what
comes of itself is waited for by its own sign; a pause (`rest`) is only what a hand leaves
between two things; one in which nothing is to happen, or that is itself what is done - a
key held, a pointer held still -, is `nothingFor`, which keeps its length; and a button that
goes down and up, or down and on, is sent as one (`clicked`, `draggedOn` in `hands.ts`). The
lines that measure a time are not affected by these two, the page taking it itself; on a
page slowed (`slow=6`) what a part may hold it is as many times as long.
`-- keys` and `-- pasted` are the elements' keys and clipboard alone; `-- parts` reads each part of the page in on a page that has nothing of Meno's yet, so that
all it needs comes with it: what the longest hold of a page is reckoned from.
Then (`filesHere.ts`; alone: `npm run browser-element -- files`) a workspace's file with one of
each kind of thing, made and read back by the app's own code run in Node (`page/whole.ts`), is
given by its address, chosen in the browser's chooser and dropped, looked at, saved both ways a
browser has, and a drawing exported: what is saved is what was given, and only the element with
the keys answers them. The site's own buttons open and save by the element's `open()` and `save()`.
Then (`talkHere.ts`; alone: `-- talk`) a talk is given in an element: on the whole screen, by
the element's own full screen with a second screen there too, left by Escape and by the
browser's own way, the site's page then as it was; and, full screen refused, in its box.
Then (`columnHere.ts`; alone: `-- column`) the column and a menu are the same to the pixel
whatever the size of the site's own letters; a file with its column open is seen whole beside
it; and a text is read in the column, looked at, shut and opened again, and typed in where it
is edited; in a narrow element the column stays in its box, and the wheel over it is the
site's till the element has the keys. These share a visitor's hands (`hands.ts`).
On a page with a form, elements are its fields: what is sent, before and after a bond
is drawn, reset, disabled by their fieldset, filled in again as the page is gone back
to, and sent to the site.
Then (`anyPage.ts`; alone: `-- any`) it is put into a page as authors do: by a library that sets
properties, before its script has come, moved while it is drawn, under a transform and `zoom` - where
it is held to one as large by itself -, among every style that comes down to an element, as the
browser itself lists them, taken out for good, when it must be freed, put back, and without WebGL.
Then (`heardHere.ts`; alone: `-- heard`) what a press in one is taken for, which the
window is told of as one on the element: an icon rested on says its name; words are put
down, typed and pressed among; a bond is made double by its key, the pointer on it; an
electron-pushing arrow is drawn by two presses, and a pen writes; an arrow drawn out by its
end and back is no step; and, the browser saying it is a Mac's, a press with Ctrl is the
right one. What came of each is read from the file saved.
Then (`comesWhole.ts`; alone: `-- whole`) the clock of a page is stopped as it is
reached into: it comes all the same, as it waits for no easing.
Then (`draggedMeanwhile.ts`; alone: `-- dragged`) a step's result is dragged by its tab
while four parts of the page, held back till then, come one after the other: it goes on
with the pointer to where it is let go.
Then the files are served from another site, and a page's policy forbids
workers: the SMILES is laid out all the same, to the byte.
Last (`pageFiles.ts`), each worker of the app's page is started from its built file and
asked one question (`workers.ts`), those too that nothing in an element comes to by
itself: its answer is Node's, or a structure known beforehand. And a structure and a
molecule looked at and a drawing edited fetch the files their sizes are reckoned from
(`npm run web-sizes`), each once. What a structure read out of a picture brings is held to its
own list where one is read.

`npm run browser-ground` lays an element on a transparent ground over white, a
dark, a middling and a patterned ground (docs/ARCHITECTURE.md, *A structure shown in
any page*): over white it is as on white, elsewhere no edge is lighter than its ink,
and its picture, its page and its selection come and go with no pixel off. With a
folder named after `--` it writes three pictures there.

`npm run browser-package` packs the element's build as the package it is published as
and works in its README's examples, a molecule in 3D added: with its folder beside the
page, on another site, and in a site built by Vite (docs/RELEASING.md, *The package for
web pages*). With a folder named after `--`, new or empty, it leaves all of it there.

`npm run browser-looked` mounts the app's page whole, given to be looked at
(docs/ARCHITECTURE.md, *The parts of the page*), on a document that holds one of
every kind of thing (`page/looked.tsx`), and walks over it: each kind is clicked,
every entry of its menu pressed on a menu opened anew, every key sent with it
selected and the pointer on it, and it is dragged; the frames' chip and the column
are dragged too; and words, structures and files are pasted and dropped. After each,
what was given is as it was, to the byte, nothing was thrown and no notice is there.
It is built as in development, where the document throws at a change it refuses.
A kind or more named after `--` are walked over alone. It takes about five minutes,
and the repository's checks do not run it.

The browser is found as the still script finds it
(`scripts/figure/still/README.md`: `STILL_BROWSER`, else the usual places);
nothing is downloaded. The repository's checks run it on Linux and on Windows,
with the browsers those runners have. A run takes under half a minute on a
desk machine, the build included.
