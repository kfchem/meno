# PDFs, pictures and texts on the page

A specification of stage 4 (WORKSPACE.md, *Stages*): a PDF, a picture
and a text each a thing on the page, as a molecule is. Each is read
where it lies or in the column beside the canvas, and its parts - words,
figures - are taken out onto the page. Stage 5 - figures read as
structures - builds on it.

Written on 2026-10-09, before anything is built, and revised the same
day with the maintainer's answers, twice. What is left to decide is at
the end.

Judge it against [PURPOSE.md](PURPOSE.md). A chemist reads a paper to
find a molecule, how it was made and what was found about it. Here the
paper lies on the page beside that molecule. A figure from it sits
beside the structure drawn from it, and later, in stage 5, is drawn as
that structure. Moving between a PDF reader, a text editor and Meno
stops being part of the work.

## Decided by the maintainer (2026-10-09)

1. **PDFium.** Meno reads and draws PDFs with PDFium, the engine Chrome
   reads PDFs with: the maintainer's choice. No way of changing engines is
   to be kept: Meno is built on PDFium.
2. **The best of what drawing with WebGL allows, joined to the
   workspace.** A PDF's pages are drawn on the canvas, not beside it.
   - Zoomed into, what a page holds comes up out of its preview.
   - Movement has depth: pages lift and settle as molecules rise.
   - Words selected in a PDF and dragged come away from it, moving, and
     become words on the page.

   It all follows Meno's own design, not another app's.
3. **Every file the workspace holds is a thing on the page**, which
   shows what it holds and through which its content is reached:
   - a PDF, its pages;
   - a text, its sheet;
   - a picture, itself;
   - a calculation's output, the molecule in 3D it gave - as it is now.

   Texts are drawn with WebGL as well, if that serves them better than
   HTML (*Texts*, below).
4. The answers to the first draft's questions:
   - **A PDF is read on the page, and in the column**, both.
   - **A figure is cut out by a drag.**
   - **Pictures from anywhere go on the page**: image files, the
     clipboard, and figures out of a PDF.
   - **A picture is drawn as a structure is**, in the drawing, and is
     moved, scaled and turned.
   - **Search looks in the PDF shown or in every PDF**, which of the two
     being chosen at the search field.
   - **PDFium runs in a process of its own**, and **is carried in the
     app**.
   - **Previews are made.** Every part of the interface is joined to
     every other.
5. The answers to the second draft's questions:
   - **A drag that starts on text selects it; one that starts where there
     is no text draws a box - and inside a figure, a box from anywhere**,
     where PDFium says the figure's paths and pictures lie (*Taking
     things out*).
   - **Words dragged out become words on the page**, the kind #177 made.
   - **Texts are coloured by Lezer** (*A text*).
   - **Texts are drawn with WebGL**, as VS Code draws its own text: Meno
     draws the text, the caret and the selection, and takes typing from a
     field kept out of sight.
   - **What is on the page is drawn as its labels are, in signed-distance
     type (troika)**, sharp at every zoom: atoms' labels and words on the
     page, as now, and a text's sheet. **What is in the column is drawn
     by the system's own type**, made into pictures line by line: the
     column is zoomed into only as a thing opens or closes.

## What a thing on the page is

- **It lies on the page** with the drawing and the molecules, in the
  order things were put there, and is handled as they are:
  - moved by a drag;
  - selected by a click, a box or a lasso (its middle inside), or
    Ctrl/⌘ and a click;
  - deleted, copied, cut and pasted with the rest of a selection;
  - undone.
- **Its name lies under it**, as a file's name lies under its icon,
  in the drawing's type.
- **It shows more of itself the nearer it is seen.** Far off it is a
  small sheet with its name; nearer, its first page or first lines come
  up, softly, then sharp; near enough, it is read where it lies.
- **It is opened beside the canvas** by a double-click, or *Read* in its
  right-click menu. Its content goes into the column, rising from where
  it lies on the page and settling there. Closed, the column's content
  goes back to it.
- **The two are one thing**:
  - the page the column shows is the page on top of the PDF on the
    canvas;
  - what is selected in one is selected in the other;
  - hovering a page in the column lights the PDF it belongs to.

## A PDF

### On the page

- **A stack of its pages**, the first on top, the others just under it.
  The stack is a little thicker the more pages it has, up to a few
  sheets' worth.
- **Read where it lies**:
  - Zoomed into, the top page's text and figures come up, sharp at
    any zoom.
  - Its pages are turned by the top page's corners, folding as the stack
    is hovered, by the arrow keys over it, or by its menu, the top page
    lifting off and going under (*Movement*, below). The wheel and two
    fingers zoom and move the view over it, as over the rest of the page.
  - The right-click menu has *Spread pages*. The pages lift off the
    stack one after another and lie side by side on the page, in rows,
    to be read and compared at once. *Gather pages* puts them back.
  - Spread, each page can be put where it is wanted - beside a structure
    drawn from it, or next to another page to compare - and gathered
    again (*Pages placed one by one*, below).
- **It comes onto the page as an icon**, its top page on it and its name
  under it. The name is set in the drawing's type, at the size of its
  labels, and the icon is five times as tall as it, as a file's icon is
  to its name on a desktop: three and a half bonds in ACS 1996's style.
  *Show full size*, in its menu, makes it the stack at the size it is
  printed, and the view eases to take it in where it is not seen whole -
  along, or out as little as needed, as for anything put down; *Minimize
  to an icon* makes it small again. An icon is moved,
  read in the column and deleted as the stack is.
- **Its figures and words are taken out from here** as from the column
  (*Taking things out*, below).
- **Selected with the rest of the page** by a click, a box or a lasso,
  and moved, copied and deleted with it (*With the rest of the page*,
  below).

### In the column

- **Its pages one under another**, as wide as the column, scrolled
  there. A page number shows as it scrolls (*3 / 12*); a click on it asks
  for a page to go to.
- **A finger on a touch screen moves them** as the wheel does: dragged
  up or down, or across, the pages go with it, and let go while still
  moving, they go on and slow, as the page does under a finger. A finger
  put down and taken up where it was is a click: on a structure of a
  figure, words selected, words or empty space - a link among them - it
  does what a click does there, and two in quick succession select a
  word. A finger's drag never selects words - a mouse or a pen does.
  (Until 2026-11-27 a finger there moved nothing: the pages are drawn on
  the canvas under the column, with no box of the web view's own to
  scroll, and only the wheel moved them.
  A text and a Markdown text read in the column were the same, and move
  under a finger now as well; a conversation and a table there scroll in
  a box of their own, and always did.)
- **Larger or smaller** by a pinch over the column - on a trackpad, or
  two fingers on a touch screen - or Ctrl/⌘ with the wheel there - the
  column's own, never the canvas's. Two fingers on a touch screen spread
  make the pages larger, closed smaller, what lies midway between them
  staying there, and moved together they carry the pages with them; lifted
  one at a time, the one left goes on as a finger's drag. The zoom, its
  limits, and the marks and found structures on the pages go with it as
  with any other pinch. A text and a Markdown text read in the column
  have no zoom, by a pinch or otherwise: two fingers there move them as
  one does. A touch begun in the column is the column's, every finger of
  it; one begun on the page is the page's, though its second finger land
  in the column (EDITOR-2D.md, *Touch and pinch*). *Fit width* comes
  back with a double-click on the number. The column is as wide as its
  edge is dragged.
- **Its name among the texts' names** along the column's top. Closing it
  there closes the column's view of it; the PDF stays on the page. A
  text's name chosen there shows that text at once, the PDF kept where it
  was read for when its name is chosen again (until 2026-11-27 the PDF's
  pages went on showing under a text chosen after it).
- **Links in the PDF** work from their right-click menu, never from a
  click (*Links*, under *Step 2*, below):
  - one to a figure, a reference or a section goes there - *Go to page
    3* - in the column or on the stack, and back with the system's Back
    keys (⌘[ on a Mac, Alt+← on Windows) or the mouse's back button;
  - one to a web page opens in the system's browser - *Open link*.

### Quick, then sharp

- **A page shows at once**, from a small picture of it, and the parts in
  view are then drawn at the screen's resolution, in tiles that fade in
  over it. The small picture alone is kept only where the page is shown at
  half its pixels or fewer: shown larger, its letters were all but white
  (a page put on the canvas small, found on Windows, 2026-10-16), and the
  page is drawn in tiles, as at any size.
- **A page is white to its picture's last pixel.** A page rarely comes to a
  whole number of pixels: the picture is as large as holds all of it, and
  PDFium paints it to the nearest whole number, so that the last row or
  column could stay unpainted, black - an A4 page's small picture had such a
  row at its foot, seen as a dark line while the column was opened or
  dragged. What is unpainted there is made paper (`pdf.rs`
  `paper_to_the_edge`).
- **While a pinch or a zoom goes on**, the tiles there are scaled on the
  graphics card, and drawn again sharper once it stops. Nothing waits
  for PDFium.
- **Drawn as it scrolls** (the maintainer, 2026-10-16: nothing was
  drawn again until a scroll stopped). While the view moves across a page
  at the same zoom - a scroll in the column, a pan on the canvas - the
  tiles coming into view are asked for every eighth of a second at the
  level the page has (in the column, a page new in view takes the quick
  one), the way it is going first; one that has left the view a moment
  before its turn is dropped. A zoom still waits for the view to stop,
  the level changing. Tiles that come are shown one a frame, each put on
  the graphics card as it is, so that none waits on several at once: one
  picture a frame however many views draw (the column and the page both ask
  each frame; a 1024 px picture is some milliseconds on the card), and a
  page's small picture waits its turn with them - put on the card there,
  not all together inside the frame's draw.
- **A page a fast scroll comes to is never white.** While the column is
  still, the small pictures of the twelve pages either side of the one in
  view are drawn ahead, nearest first, two at a time and behind every tile
  of what is seen; a scroll stops them. A page the column then comes to
  shows its small picture at once, and sharpens as its tiles come (before,
  a page far from where the column rested was an empty frame until they
  did).
- **Light on the graphics card** (found on Windows, 2026-10-16: a PDF
  scrolled in the column kept the graphics card full).
  - A picture of a page come and faded in is drawn opaque, and its tiles
    before anything else, so that the graphics card leaves out, pixel by
    pixel, all of the page behind them - its small picture, tiles of
    another level kept under - instead of drawing each and blending the
    next over it. A page's white sheet is not drawn under its small
    picture once that is whole.
  - With the column open the full height of the window, the page is drawn
    only beside it: under it, the column's own background covers all of it.
  - Nothing is drawn again while nothing moves or changes.
- **Only what is in view is drawn**, nearest first, then the pages next
  in the way the view is going: once it stops, the column asks for the
  next screen's worth the way it last scrolled, and the canvas for half a
  screen further the way it was last moved - after all that is seen, so
  that what it goes on to is there (the maintainer, 2026-10-15). A tile no longer wanted when its turn
  comes is dropped, never sent to PDFium; one sent is drawn to the end.
  Pages far out of view are let go, and drawn again when they come back.
- **Sharp again soon after a zoom stops** (2026-10-15, after a report of
  pages staying blurred a while on a Windows tablet):
  - Pages are drawn in two passes once the view is still: first at
    about 1.41 times the screen's scale, sharp soon; then, once those
    tiles have come and faded in, at twice it, faded in over them. The
    levels lie on a grid a sixteenth of a doubling apart, so a view
    stopped a hair from where it was keeps the tiles it has.
  - Why twice: a page's small letters drawn at the screen's own scale come
    out lighter than drawn finer and shrunk to it. At 1 to 1.41 times, a
    paper's text was a tenth to a third lighter than 0.1.12's 1 to 2
    times (found on Windows, 2026-10-16); at twice, it is as dark at every
    zoom. Drawn at twice alone, a page of heavy figures on a slow machine
    took seconds to come; the quick pass first keeps it sharp as soon as
    before.
  - What a zoom leaves stays: tiles of any level had, finer or coarser,
    are drawn under the new level's own until those over the part seen
    have come and faded in, never the page's small picture between -
    however long the view stood still before. Parts out of view are not
    waited for, and at most 24 tiles are kept under, those of the nearest
    levels first, so that panning and zooming a long while keeps no more
    than a few screens' worth.
  - A tile let go gives back its texture at once and the bitmap it was put
    up from a second later (`letPicGo`), its page by then drawn without it;
    one that comes for a tile no longer asked for, or for a workspace
    closed meanwhile, is closed as it comes.
  - Tiles are 1024 pixels a side, four on their way at once: a quarter as
    many requests as at 512, each carrying the page's part from PDFium
    to the window.
  - Parts of pages are drawn by up to three readers side by side, one
    fewer than the machine's cores, each a process with its own PDFium:
    PDFium draws on one thread at a time in a process, so pages are drawn
    side by side only in processes of their own. The first reader is
    asked everything else, and draws only where it is the only one, so
    that a hover or a figure read never waits behind a page drawn large.
    Each keeps the six PDFs last asked about open, closing the rest.

### Text

- **In the column, a drag that starts on text selects text**, as in any
  reader: a double-click selects a word, a triple-click a line. On a
  stack, a drag moves the view, and a drag with ⌘ held as it is pressed
  (Alt on Windows) selects its words, from the word under the press
  (*As built*, step 3). ⌘C copies it, and the right-click menu has
  *Copy words*, the key beside it.
- **A line's band is its words'** (2026-10-23): a press in the white
  between two lines - half way to each - or up to a line's height past its
  ends selects from the line it is in, so a press between the rows of a
  table of coordinates, or in the gaps between its numbers, selects text
  and never draws a box. In a figure, a line of twenty letters or more (a
  table's row, a sentence) is text too; a figure's labels are the
  figure's, as before. A box is drawn from where there are no words.
- **Shift-click** in the column draws the selection on from where it was
  begun to the point clicked, on the same page or a later one - as a drag
  across pages, the column scrolling on at its top and foot, does.
- **PDFium says where each letter is**, and Meno selects and marks by
  that, on the stack and in the column alike.

### Search

- **⌘F** in a workspace holding a PDF, or *Find in PDF…* in the
  right-click menu on empty space, opens a field at the column's top, on
  the PDF it shows or else the one under the pointer. It has two choices
  beside it, *This PDF* and *All PDFs*.
- **What it finds**:
  - each place is marked on the pages, in the column and on the stacks;
  - the places are counted (*3 of 12*);
  - Enter goes to the next, Shift+Enter to the one before, and Esc
    closes the field.
- **With *All PDFs***, the places are listed under each PDF's name, and
  going to one shows that PDF.
- **How letters are matched**: by Meno's own search, over the letters
  PDFium reads, without regard to case. A line's end reads as a space,
  and a word broken by a hyphen at a line's end is found whole (*The
  trial*, below).

## Taking things out

- **Words**: a selection dragged comes off the page as Meno's own words,
  each rising from the word it was toward the viewer and going to its
  place in Meno's lines, following the pointer.
  - Let go on the canvas, they settle there as words on the page (as
    #177 made them), in the drawing's type - by a reaction arrow, as that
    arrow's, over it or under it, of several heads by the one they are let
    go by, as words of the page dragged there are (docs/EDITOR-2D.md,
    *Words typed in the field*).
  - Let go by a conversation's frame, they lie whole in it or outside it,
    never across its side, as words pasted there do (docs/CONVERSATIONS.md,
    *The frame is its scope*); so does a picture carried out.
  - Let go anywhere else, they go back.
  - The words keep where they came from: *Show in the PDF* in their
    right-click menu shows that place, marked for a moment.
- **A figure**: a drag that starts where there is no text - in a margin,
  or anywhere inside a figure, its own labels included - draws a box.
  Where a figure lies is known from what the page is made of: PDFium
  says where its paths and pictures are. Let go, the box stays,
  outlined.
  - Dragged on, the box lifts off as a picture and follows the pointer,
    and settles where it is let go.
  - Its right-click menu has *Put picture on the page*, which places it
    beside what is in view, clear of what is there, as a new molecule in
    3D is placed - the view easing to it where the column or the view's
    edge hides it - and *Copy picture*.
  - Esc, or a click elsewhere, lets the box go.
- **A picture taken out is drawn from the PDF itself**, not from the
  screen, at the resolution Settings, *Files*, sets for copied pictures
  (600 dpi by default). It is as sharp as the figure was printed.
- **Tied to where it came from**: a picture keeps which PDF, which page
  and which box, and its right-click menu has *Show in the PDF*.

## A new PDF from pages

Asked for by the maintainer on 2026-10-18: simple editing of the PDFs a
workspace holds, as a chemist needs it for a paper's supporting information.
**The PDF it is made from is never changed**: what is made is a new PDF of
its own, put on the page beside it - an icon, as one opened is, clear of the
PDFs there - one step, which an undo takes back. It is held as any other
(its bytes in Meno's cache by their SHA-256, and in the workspace's file).

- **Where.** On a PDF's right-click menu: *Page numbers…* and *Pages…*
  in the group of its pages, and *Save as PDF…*, which writes a PDF's
  bytes, as they are, to a file picked, in the last group with *Print…*.
  *Combine into one PDF* is the selection's: two or more PDFs selected,
  right-clicked on one of them or on the page beside them.
- **Page numbers…** A card shows the first page with its number where it will
  be, as it is chosen: 1, 2, 3 or S1, S2, S3 (supporting information's); the
  first page's number; at the foot's left, middle or right. *Make numbered
  copy* makes "paper (numbered 1).pdf" - "(numbered S1)", "(numbered 12)":
  the first page's number, as chosen - each page's number in Helvetica, 9 pt,
  its foot 28 pt from the page's foot (a corner's 28 pt from the side), upright
  on the page as it is shown, however the page is turned.
- **Pages…** A card of the PDF's pages, drawn small as they come into view: a
  page dragged goes where it is let go, the others making room, eased; a
  click selects that page alone, Shift and a click the run from the page
  clicked last, Ctrl (⌘ on a Mac) and a click adds a page or takes it away,
  and pages typed ("3-5", "1, 4, 7-9") select those. *Turn left* and *Turn right* turn those selected a
  quarter; *Take out* leaves them out. *Make new PDF* makes one of the pages
  as they are now ("paper (arranged).pdf"); *Extract selected* one of those
  selected alone ("paper (pages 3–5).pdf", an en dash, for a run; "paper
  (page 2).pdf" for one).
- **Names** (the Windows pre-release check, 2026-10-18): one already on the
  page is counted on - "paper (numbered S1) 2.pdf", "Combined 3.pdf" - so no
  two share a name; and the part in brackets is kept on one line under its
  icon (its spaces and dashes shown as ones a line does not break at).
- **Combine into one PDF** makes "Combined.pdf" of the PDFs selected, in the
  order they are read on the page - rows top to bottom, each left to right -
  each one's pages in order. Put in another order after, with *Pages…*.
- **How it is made** (src-tauri/src/pdfmake.rs): in the PDF reader's own
  process (*Where it runs*), as its `make`, with PDFium alone: a new
  document, each page copied into it in the order given
  (`FPDF_ImportPages`), its turn added to the one it had (`/Rotate`), and a
  page's number a text object in the standard Helvetica, which needs no font
  embedded. Pages are copied whole - their words stay words, as they were
  drawn; a link to another page of the PDF it came from may lead nowhere in
  a copy without that page.
- **What a copy does not hold**: writing by hand on a PDF in Meno (*Write on
  it*) is the workspace's, over its pages, not the PDF's - it stays with the
  PDF it was written on.

## Printing

- **Where**: *Print…* on a PDF's right-click menu (under *Save as PDF…*), the
  printer button in the column's header while the column shows a PDF, and
  Ctrl/Cmd+P while it does.
- **How it is printed**: each page is drawn by PDFium at 300 dots an inch
  (the reader's `render`, the page whole), one picture a page, and laid out
  in a document of its own that only the printer sees - the rest of Meno is
  hidden from it - which the window's own print operation gives to the
  system's dialog (Tauri's `WebviewWindow::print`, as WebKit's `window.print()`
  shows no dialog in the app: macOS's print panel, WebView2's and GTK's
  dialogs). The print document's `html` and `body` are let grow to hold every
  picture (the app's own are the window's height with the rest cut off, which
  printed one page), and each page's own size is given as a named CSS page. Chromium
  (WebView2, on Windows) takes the paper from it, so letter stays letter; WebKit's
  dialog on a Mac does not (the named page is not honoured there): it prints on
  the paper the dialog has chosen, the Mac's default, A4 or letter, and each
  picture is fitted to it whole.
  On a Mac the first print raises the system's "find devices on your local
  network" prompt (printer discovery); printing to a PDF file works whichever
  answer is given. The print document stays in the window, out of sight, until the
  window says it has printed or the next print replaces it, as the dialog is
  not waited on.
  Where to print, how many copies and which pages are that dialog's, as a
  file dialog is the system's, not a control of Meno's. A page so large that
  300 dots an inch would be more than 8191 dots along a side is drawn at the
  most that fits.
- **Memory**: the pages are drawn one at a time and held as pictures only
  until the dialog is done with them (see above); their addresses are let go
  of whether it printed or was cancelled, or a page could not be drawn.
- **What its author allows**: the PDF's permissions are read from the PDF
  (`FPDF_GetDocPermissions`, with its security handler's revision: ISO 32000-1,
  table 22, bits 3 and 12). Where printing is not allowed, the command is
  shown and cannot be pressed: the printer button says why in its tip,
  and Ctrl/Cmd+P as its notice - "Its author does not allow printing." -
  while *Print…* on the menu is greyed, the reason in the manual (a menu
  row names what it does, not a rule; docs/EDITOR-2D.md). Where it
  is allowed only in a quality from which a faithful copy could not be made (bit 3 set, bit 12 clear), the pages are drawn at 150 dots
  an inch. A PDF whose permissions cannot be read is taken as not allowing
  it. Never worked around. A PDF with no security handler, or with an owner
  password alone that leaves printing on, prints.
- **Not done**: a page is made to fit the paper, whole, as it lies: a
  landscape page on portrait paper is printed small, until the dialog is
  told *Landscape*. Pages are printed as pictures, so printed words cannot be
  selected from the paper's PDF.

## A picture

- **From anywhere**: a figure taken out of a PDF, an image file (PNG,
  JPEG) opened or dropped, or a picture pasted from the clipboard, such
  as a screenshot - or a render of molecules in 3D, a picture or a film
  that plays where it lies ([`RENDER.md`](./RENDER.md)).
- **Drawn as a structure is**: in the drawing, in the order things were
  put there. A picture is never drawn over a molecule in 3D.
- **Moved, scaled and turned.** It is selected as a structure is, and
  the selection's frame and handles scale and turn it. A picture keeps
  its proportions.
- **Saved** in the workspace as the file it is (`files/<sha256>`). The
  workspace keeps its place, size, turn and source.
- **Read as a structure in stage 5**, from its right-click menu.

### A picture traced (`lib/figure/trace`, `lib/figure/tracedRead`)

A picture of a drawing is traced to the shapes a PDF's paths make, so that
Meno's own figure reader reads it as it reads a PDF's figure (2026-11-18).

- **Where it is used**: *Read as structure* on a figure of a PDF that is a
  picture, and on any picture on the page that is not a film, reads it so
  first (*A picture read*), in a worker of its own, the drawing never
  kept waiting. Where it reads nothing, the line says why - drawn too
  small to read, shaded as a photograph is, no structure found - and the
  plugin chosen to read pictures, if any, is offered by name, never run
  unasked. The lens reads a PDF's figures that are pictures so too, in its
  worker, as it reads ahead (*In the column, as built*): the pointer on a
  compound's number in such a PDF finds its structure. A picture there
  drawn too small to read, nothing else read in its figure, is one
  structure refused: lit along its lines as traced where the pointer
  comes over it, and a press says why, as any structure refused does.
  Its lines are too small to aim at, so it is taken anywhere over them,
  and reached and lit as a structure drawn with the least bond a picture
  is read at.
- **How finely**: a figure of a PDF is drawn as finely as the picture
  covering most of it is stored - the PDF says how many pixels each
  picture holds - at most 600 dpi, and never finer: a finer drawing only
  enlarges its pixels, and the tracer does that itself where a picture is
  drawn small (*Not read*, below); where the PDF does not say, at 300 dpi.
  A picture on the page is read as it is stored.
- **What is kept**: as a figure's, a structure with an atom with more bonds
  than it takes is left out and said; a lone atom left is no structure
  (the ring of a charge read as an O, once its structure is left out).

- **Its ink**: the paper is the picture's commonest colour; a pixel is ink
  as far as its farthest channel lies from the paper's, above one
  threshold between the two classes of the histogram (N. Otsu, IEEE
  Trans. Syst. Man Cybern. 9 (1979) 62-66). Coloured and light-on-dark
  drawings are traced so too.
- **Its patches**, each the ink that touches, in two passes over the
  pixels (A. Rosenfeld, J. L. Pfaltz, J. ACM 13 (1966) 471-494). A patch
  lying within the letters the PDF writes over the picture is theirs:
  those letters are read as written.
- **How deep each pixel of ink lies** from the paper, exactly (P. F.
  Felzenszwalb, D. P. Huttenlocher, Theory Comput. 8 (2012) 415-428).
- **Its centre lines**, by thinning (T. Y. Zhang, C. Y. Suen, Commun. ACM
  27 (1984) 236-239), a pixel taken away only with three to six of its
  neighbours inked, as H. E. Lü and P. S. P. Wang amend it (Commun. ACM
  29 (1986) 239-242): a slanting line two pixels thick, as a bond is at
  300 dpi, is kept, where the method as first written takes it away.
- **Straight pieces** along each centre line (U. Ramer, Comput. Graph.
  Image Process. 1 (1972) 244-256; D. H. Douglas, T. K. Peucker, Can.
  Cartogr. 10 (1973) 112-122), each fitted away from its ends, and set
  where it meets others where their lines cross. Two pieces cut at a bend
  that their fitted lines do not have - they run on one way within 4
  degrees, both no thicker than a line - are one: beside a wedge's tip thinning leads the centre line
  aside (else a cage's bond had a carbon in it).
- **A corner behind other bonds is no letter.** What is left at an atom
  whose bonds are cut round bonds in front of them is as small as a
  letter, its lines joined as a letter's are. Where two of its lines or
  more run on, past a bond that crosses the gap, in a line of a
  structure, they are lines. What crosses is a bond where its patch is
  longer than a letter: an S's strokes may run on in the 3's beside it
  (H3Si), and only a stroke of the 3 crosses there.
- **Joints closed again** (2026-11-18): where lines meet, thinning may
  leave the joint as two or three nodes a short piece apart - a wedge's
  wide end cut along the bond that goes on from it, a centred double
  bond's two lines each run into a node of its own. A piece between two
  joints shorter than 0.35 of the bond is no bond: its ends are one joint,
  where the lines into it cross, a double bond's two lines each kept on
  its own line.
  First, a bond passing behind others with no gap there - drawn so in heavy
  lines, where its pieces between gaps would be too short to see - is made
  whole again (`crossedThrough`): four pieces at a joint, in two lines, each
  longer than three widths of the line, one pair of them together no longer
  than one bond. A spiro carbon's four are each a bond long, and stay. Read
  as a joint, the crossing was a carbon more or took a corner near it.
  A wedge's wide end is broad, and the line of the bond it meets may be
  drawn out of its corner: a piece under 0.6 of the bond between the two,
  met there by the wedge alone and running on along it within 30 degrees,
  is that corner's and closed alike (`widePieces`) - kept, it made a
  carbon more.
- **How wide each piece is**, from how much ink lies across it, along it,
  to a fraction of a pixel. A piece is a **wedge** where its widths rise
  one way along it surely enough - Kendall's rank correlation of width
  with place 0.3 at the least (M. G. Kendall, Biometrika 30 (1938)
  81-93) - its wide end twice the drawing's line at the least and its
  narrow end half its wide end at most, its ends' widths those of the
  line most of its widths agree on, the median of the slopes between
  each two (H. Theil, Proc. K. Ned. Akad. Wet. 53 (1950) 386-392; P. K.
  Sen, J. Am. Stat. Assoc. 63 (1968) 1379-1389). A piece between two
  joints, both its ends hidden by the lines meeting there, needs the rank
  correlation at 0.4: under it the piece is drawn bold, its way not known,
  and that is said. A wedge from a corner to a label is short, and the
  lines at its corner hide a part of it: where fewer than eight widths are
  left and they do not tell a wedge, it is measured again a pixel apart,
  each width with the two beside it (2,3-dimethyltropane's wedge to its N,
  in the smallest style, was read as drawn bold). Ink nearer the way of
  another line out of the same corner is that line's, not the wedge's:
  morphine's bridge leaves its corner on a wedge 30 degrees from a ring's
  bond, whose ink made its tip measure as wide as its end. Ranks, not a straight
  line's fit (2026-11-18): at 300 dpi the widths are measured a line
  apart and the pixels' grid makes them uneven by a fifth, so the fit
  failed most wedges.
- **The bond** is measured as the reader measures a PDF's, on the lines
  of the patches at least six tenths as large as the largest: a
  structure's, not its letters'. An H or a D is three strokes, and a small
  molecule's labels hold more strokes than its bonds (2026-11-18). The
  largest is the largest patch that is not a line - one piece spanning
  three quarters of it, the others at most a third of that piece, as a
  reaction arrow and its head are: a scheme's arrow may be far longer
  than any of its structures, and measured beside it the structures
  were taken for letters (2026-11-19).
- **What else it is**: a round line closed on itself, with four lines or
  more of patches larger than a letter round it, each running across the
  way out of its middle within 30 degrees and lying within a bond of it,
  a curve (an aromatic ring's circle, its ring's bonds round it); one with
  fewer is a letter - an O, an o, a 0 - however large, the lines by a
  letter pointing at it (2026-11-18). A short bar or a dot on its own, a
  stroke (a hash's line, a charge's). Anything else up to a bond across,
  its pieces each up to 0.85 of a bond and joined, bent or closed, a
  letter: its outlines, for the letters' matcher (2026-11-18: a drawing's
  letters stand up to four fifths of its bond where its bonds are drawn
  short). One upright line alone, free at both ends and as tall as a
  letter, is a letter where a letter as tall stands beside it on its line
  - the l of Cl, the 1 of 13 - and a line where none does. A patch up to
  a bond across of two such pieces bent at a corner, no line of a patch
  larger than a letter within three tenths of a bond of it - a 7, a 1
  with its flag, standing apart - is matched as a letter first, among the
  picture's other letters, and is a letter where the matcher reads it
  surely, else lines (2026-11-19): a compound's number, a yield's digits
  are words, not bonds. One straight line alone never is: a bond from a
  label to its free end, a methyl's, is one, and read so it was an l or
  an I - an iodine on the round trip. A patch up to a bond across of
  three lines or more, joined, whose pieces are longer than that - an N
  printed large beside short bonds, its slant a bond long - is a letter
  where two lines of the structure or more stop short of it, each end
  within half a bond of its box and pointing into it, as bonds to a
  label do (2026-11-19): read as lines, its strokes joined those ends
  as carbons, and the label's element was lost with nothing said. Every
  tolerance is in the drawing's own line width or bond.
- **Not read** (2026-11-18): a picture whose bond is under 20 of its
  pixels is drawn too small to read, and is said to be: the round trip
  read such pictures wrong, with no mark, more often than it said them
  (as at 100 dpi and under, and for small structures at 150). One whose
  bond is under 36 of its pixels, not too small, is read again from its
  pixels drawn twice as finely - each new pixel between the four nearest
  old ones, by how near it lies to each, as a reader draws a picture
  larger than it is stored - and what that reads is taken: on Meno's own
  pictures, drawn with bonds of 20 to 32 pixels, read so they were read
  right more often than as stored, and wrong with no mark never more
  often, at each size; read as stored, bonds of 20 to 25 pixels were too
  small to read. Its bond
  here is the bond as read - the median of its bonds from atom to atom,
  once read - not the length most of its traced lines share: a bond to
  a label is as long as any other however short its line stops of the
  label, and a structure of many labels, most of its lines short, was
  measured short and turned away beside one of the same bond let in. A picture a
  tenth of whose ink lies in grey fields - pixels between a fifth and four
  fifths inked with all eight round them so too - is shaded, as a
  photograph or a rendering of a model is, and is no drawing to read; a
  drawing's grey lies at the edges of its lines.
- **Ink read as nothing** (2026-11-18): read from a picture, the atom
  nearest a letter-sized patch the matcher reads as no letter, within 0.6
  of a bond, or nearest letters read in no label, within 1.2 bonds, is
  unsure, and says so. A label the matcher cannot read, or whose bond was
  lost, would otherwise be left out with what it holds, and what is left
  can be a whole structure that is not the picture's. A lone ion's word
  that no atom took - a metal or a halide, alone, with or without its
  count and sign: Na, K+, Cl- - standing farther off than that is said
  where the structure nearest it is not whole without an ion: charged as
  read, or with an atom left open (below). It is said as that
  structure's counter-ion, and, where an atom is open, in that atom's one
  sentence. A lone ion read as an atom of its own - a sodium with its plus
  drawn in a ring by it, alone, no bond - counts the same for an open atom:
  the open atom of the structure nearest it names it in its one sentence.
  A structure charged as read, its counter-ion read with it, is whole and
  nothing is said. A molecule's formula - a reagent's or a solvent's, NaOH,
  MeOH, K2CO3, NaBH4 - is no lone ion, and a lone Na by a structure read
  whole and neutral is a reagent's: neither is said.
- **Ink by a label read as nothing**: a patch, a dot or a line no longer
  than the label's letters are tall, beside, over or under one of its
  letters - whichever it is, however far from the label's atom - within 0.4
  of their height, that is no letter, no charge's sign and no part of a
  bond, leaves the label's atom unsure in the same words: an i's dot whose
  stem was not read, a sign at the far end of a Me2S or a Bu3P, a star, a
  lone pair, a stop. So does an i there whose stem was taken for a line of
  a bond's hash, none of whose lines lies more than a tenth of a bond off
  its middle; and a letter read there that is in no label says which it is.
  (A double bond's second line is the bond's within a quarter of its own
  length: among labels a figure's bond length comes out short.)
  So does a line that touches a carbon without a label and is none of its
  bonds (an I alone, an S whose ink runs into the bond), and a round dot by
  an atom, wider than the lines and at no line's end, that was traced as a
  line without length. (Traced as a patch, it is read as a radical's
  electron, as a PDF's is.) A kink of a line, hardly longer than it is
  wide, is none, nor is a speck smaller than a line is wide.
- **A sign told weakly**: a plus or a minus by an atom, read from a shape
  that is not like enough to one - an asterisk is as near to a plus - is
  its charge, and the atom says so ("The mark by it is drawn as a shape:
  read as "+".").
- **One bold bond alone**: read from a picture, the only bond drawn bold,
  no wedge or hash running on from it as at a ring's front edge, is said:
  a wedge, a hash or the two lines of a double bond may have run together.
- **An atom its bonds do not fit**: read from a picture, an atom written
  as its element alone - no H, no charge, no charge drawn by it, no
  radical's dots - whose bonds its element cannot hold uncharged, by the
  valences Meno fills hydrogens to (B 3; N 3 or 5; O 2; P 3 or 5; S 2, 4
  or 6; F, Cl, Br, I 1), is unsure and says so. Too few - an acetate's O
  whose minus was not traced, a Cl read alone with no bond - would
  otherwise be filled with H; too many - an N or a B with four bonds, an
  O with three, a nitro's N drawn with two double bonds - has a plus or a
  minus not shown or not read. Too many is Meno's one rule, the one the
  canvas rings atoms by (EDITOR-2D.md, *Too many bonds is one rule*), and
  an S or a P whose bonds are none of its valences (an S of three, a P of
  four: a sulfonium's or a phosphonium's charge) is said with it; a
  halogen's higher valences (an iodane's I, a perchlorate's Cl) are as
  drawn. So it is never said on an atom bonded to a metal donors
  coordinate, whose donor bond is often drawn as a plain line (a
  pyridine's N on Pd, a phosphine's P, an ether's O on Mg), nor on an
  adduct drawn with a plain line (an amine-borane, an etherate); but an
  N of four bonds, one to tin, is said. A B of four bonds with no such
  donor - a tetrafluoroborate whose minus is not shown - is said. An
  element the table does not hold, such as Se, is not judged. A bond
  counts as its order, one of a ring drawn with a circle as one and a
  half (an atom of such a ring is not judged to have too many: its ring's
  order is open), a dative bond as Meno counts its hydrogens: none of its
  donor's valence, two of an O's or an S's it points into (Me3N→O's O is
  whole). A chemist writes a hetero atom's H's, so a ring's
  or an ether's O, a carbonyl's O, an amine's, an imine's or a nitrile's
  N are never said; a sulfoxide's or a sulfone's S and a phosphate's P
  are as drawn. This is said wherever the atom stands and however large
  its structure.
- **A small piece of carbons alone** (2026-11-19): read from a picture,
  a piece - atoms joined by bonds - of six atoms or fewer, all of them
  carbons with no label, is unsure and says that it may be a number or
  letters read as bonds: a digit or a letter the matcher does not read
  is traced as a line or two. So is such a piece holding a carbon with
  no label beside a larger one - an atom of it as near an atom of the
  larger one as the longest bond read in the picture - of those no
  longer than two bonds: a longer one is a rule, a bracket or an arrow
  read as a bond - and half a bond more, never under a bond and a half: a group cut off by one bond not
  traced stands one drawn bond off, and a bond to a label or a
  stretched one is longer than most - saying it may be part of the
  structure, its bond not read: an OH come off with a stray carbon, a
  tert-butyl
  with its CH-OH. Neither is ever left out - a cyclohexane or a hexane
  drawn alone is such a piece, and comes through said. Six is inferred,
  not measured on papers: set on Meno's made pictures, above every stray
  piece of carbons read there, and so that a cyclohexane or a hexane
  drawn alone is said.
- **Two bonds in line at a carbon** (2026-11-19): read from a picture, a
  carbon with no label and exactly two bonds, both single, lying within
  ten degrees of a line, is unsure and says one bond may have been read
  as two: a skeletal drawing sets carbons in line only on a triple bond
  or cumulated double bonds, and a bond traced broken reads so - an extra
  CH2 in a chain or a ring. So is one whose two bonds lie within thirty
  degrees of a line and are together no longer than 1.3 bonds: a wedge
  traced as two lines bends more. Ethyne's, a nitrile's, an allene's and a
  cumulene's straight carbons are not said.
- **A line ending on another bond**: read from a picture, a carbon with no
  label and three single bonds, none a wedge or a hash, two of them within
  four degrees of a line and together one bond long (0.88 to 1.12 of it),
  is no corner of that bond: a methyl on a cage's bridge, its end drawn on
  the ring bond behind it. The two are read as the one bond they are, the
  carbon keeps its third bond, and says its bond ends at the middle of
  another bond. A carbon's own two bonds in line are a bond long each.
- **A label lost** (2026-11-19): read from a picture, two carbons with
  no label and one bond each, whose bonds carried on past them cross
  within three quarters of a bond of each, where no atom was read
  within half of that, are unsure and say a label there was not read:
  bonds stop so short of a label, and of nothing else - two methyls'
  ends point apart. A heteroatom's letter faint in a picture, or not
  traced, would otherwise leave its ring open with nothing said.
- **A small piece beside a structure** (2026-11-26): read from a picture,
  a piece of two to four atoms, labels and all, none of them charged,
  as near a larger piece as *A small piece of carbons alone* has it
  (atom to atom, the longest bond read and half a bond more), is unsure
  and says it may
  be part of the structure, its bond not read - a joint traced open cuts
  off a side chain's carbons, a C-N or a C-OH so. A counter-ion is
  charged or a single atom and is not said; a piece further off is a
  structure of its own. Nothing is joined or left out: Meno does not
  claim which bond was lost.
- **An alkali metal on a carbon** (2026-11-26): read from a picture, Li,
  Na, K, Rb or Cs with no charge, bonded to a carbon, is unsure and says
  such a metal is mostly drawn as an ion, and a charge's sign may have
  been read as a bond (a sodium salt's O- so becomes a carbon). The bond
  is kept as read - an organolithium is drawn so - and nothing else is
  claimed.
- **Two atoms at one place** (2026-11-26): read from a picture, two
  atoms not bonded to each other and within 0.35 of a bond of each other
  are both unsure and say they may be one atom, its bonds traced apart -
  a ring so read gains a carbon, or opens. They are not merged.
- **A cage's corner with no wedge**: read from a picture or from lines, a carbon in
  a bridged ring system with three single bonds, all in its rings and
  leading to three different neighbours, that has no wedge or hash though
  two atoms or more of the system have theirs, is unsure and says how its
  bonds point was not read (`bareInCage`). A cage drawn in perspective
  tells such a corner by how it lies alone - paeoniflorin's two, one of
  them in its ring of four, on no two rings that are bridged - and
  where neither reading of how the cage lies (the next two) can tell it, the corner
  is left with no arrangement.
- **A cage drawn in perspective** (`lib/figure/cages`,
  `lib/figure/structure` `cageDepth`), from a picture or from lines: where
  one of its bonds is drawn broken and another of them crosses it at the
  gap, within a quarter of a bond of its middle, the broken one is the
  farther there (`drawnBehind`). With that mark the drawing is read as the
  page reads a cage with no depth (docs/EDITOR-2D.md, *A chair recognised
  where the drawing gives no depth*): only where it is one of the ways Meno
  draws that cage, by the bounds kept there, and all its marks say the
  same. Its atoms then have their depth, as a cage Meno draws has. Each centre so read says "Read from the ring as drawn in
  perspective.": a cage may be drawn so with no configuration meant, a
  camphor's. A bridgehead N is given none: the other end of its bridges
  says it. With no gap, or with a bold or a gap that says otherwise, no
  depth is read, none guessed, and each centre says its configuration is
  not drawn. A cage drawn another way than Meno draws one from its rings
  alone is read as the next entry says. (Limit: a bond broken right at a
  label, only one piece of it drawn, is no gap: quinuclidin-3-ol's in
  three styles.)
- **A cage read by which bond passes in front** (2026-12-30,
  `lib/chem/perception/projection/cageModels`): a cage in space drawn any
  other way - one whose drawing depends on its centres, or one drawn by
  hand - where a bond of it is broken behind another. For each centre without a mark it is asked whether a cage can be made, with
  that centre one way round and the other, that looks like the drawing: its
  bonds as long and as far open as bonds are, no two atoms on one another,
  the same bond in front at every gap, the centres with marks as their
  marks say. The centre is read only where the best such model with it the
  other way round fits clearly worse, and where the page reads the same of
  the depth the model gives. Otherwise it stays unread and says so. Nothing
  is read of a cage drawn flat, of one no model fits, of one of over 40
  atoms with the groups on it, or where a line at one of its atoms was not
  read. A cage is drawn flat where two regular rings meet at one atom of
  four bonds, or where a bridge passes over a bond of a single regular ring
  two in three of whose atoms are such: a benzomorphan drawn as its rings lie on
  the page has no centre but by its marks. How far from regular still
  counts goes by how uneven the drawing's bonds are, so that a rough flat
  drawing is taken for one too; a ring of five must be all but regular, for
  some cages in space show one nearly so, paeoniflorin's.
  By trial on models of cages drawn from sides taken by lot, their bonds
  brought to about one length and each atom then moved at random, by 0.05
  to 0.12 of a bond each way in the mean: of 6189 centres 3031 were read,
  none of them wrong. (Limits: of rough flat drawings with no mark at all,
  their atoms a tenth of a bond off in the mean, 6 of 732 centres were
  still read, 2 of them wrong; a single flat ring of five with a bridge
  across it, its atoms moved, is often taken for a cage in space; and a
  cage drawn in space roughly, a ring of it near regular, is left unread.
  One drawn further from any model, as aconitine's is, stays unread. A cage
  takes 0.05 to 1.2 s, off the drawing thread.)
- **A label shown one way and read another**: read from a picture, NC
  with its bond at the N (right of the bond, or upright) is read as a
  nitrile, as NC typed is, and the atom says it may be an isocyanide.
  ONO2 left of its bond is read as O-O-N=O, and the atom says it may be
  a nitrate, which is written O2NO on that side. A label left of its bond
  is written unit by unit from the bond outward, and some texts split into
  units two ways: CltBuP is PtBuCl, by Cl and tBu, or PBuClt, by Clt (a
  2-chlorotrityl) and Bu. Where both are groups Meno knows and are not one
  compound, it is read as one of them and the atom says what else it may
  be. MeO2SiPrN, no group by Si and Pr, is not read, and the atom says that
  it may be NiPrSO2Me, by S and iPr.
- **Its letters traced** (2026-11-18): a picture holds no text, so its
  letters are traced too and read by the matcher, as a PDF's letters
  drawn as outlines are (*Letters drawn as outlines*). Where a PDF writes
  letters over the picture, those are read as written. A small i's stem
  comes traced as a line and its dot as a patch or a short line, each less
  than a letter: a stem shorter than the letters by it (under 0.88 of the
  tallest) with one mark just over it is an i, the two together (SiMe3,
  OiPr, CO2iPr, Li). An I or an l, as tall as its letters, keeps its own
  reading, a mark over it a mark.
- **Measured** on Meno's own round trip: each drawing printed as a PDF,
  its figure drawn as a picture at a resolution and traced, then read
  and compared with what it was drawn from (`scripts/figure/roundtrip`,
  `RT_DPI`), its letters traced too (`RT_LETTERS=traced`), and spoilt as
  pictures in papers are - saved as JPEG at qualities down to 25, or made
  a scan of, turned a little, blurred, black and white and speckled
  (`RT_JPEG`, `RT_SCAN`) - at 600 to 72 dpi. The drawings of one way of
  printing were kept apart, never looked at while the rules above were
  set, and measured once at the end of each stage.

## A text

- **A sheet on the page** with its first lines, in Meno's monospaced
  type, and its name under it. A text opened, dropped or made new
  (*New text file*) lies on the page as well as being in the column. Seen
  nearer, more of it shows, and it is read where it lies.
  - A plain text's sheet is as wide as its longest line among its first
    40, up to 80 letters, and as tall as those lines; a longer line is
    cut at its edge. A text of more than 40 lines shows its first 39,
    and its last line says, in the grey of the sheet's name, how many
    more it has ("21 more lines"); a Markdown text's sheet ends so too,
    under the rows it holds, counting the lines of the text from the
    one its first row left out begins on. The text itself is kept whole
    and read whole in the column. A Chinese, Japanese or Korean letter,
    or a full-width form, counts 1.75 letters across: the type takes it
    from a fallback, a whole em wide where a letter of its own is 0.6 of
    one, and a twentieth of an em is spared - so that a line of them is
    as wide on its sheet as its words (`utils/textSheets`). A Markdown
    text's sheet is broken into lines as the column breaks it, between
    such letters too.
- **It comes onto the page as an icon**, as a PDF does: its sheet made
  small, its longer side as long as a PDF's icon is tall, its name
  under it at the size of the drawing's labels. *Show full size* and
  *Minimize to an icon*, in its menu, change it as they change a PDF.
- **A calculation's output keeps its molecule as its body**: the
  molecule's *Show <name>* opens the output in the column, rising from
  the molecule. No sheet is laid beside it.
- **Drawn with WebGL**, as VS Code draws its own text:
  - **On the page**, a text's sheet is set in the type atoms' labels are
    set in, signed-distance glyphs made as they are needed (troika),
    sharp at every zoom.
  - **In the column**, each line is drawn by the system's own type into a
    picture, and the pictures are textures; any letter Meno's own fonts lack is taken from the system's, as a
    browser takes it.
  - **Between the two**, a text rising from the page into the column
    moves in the page's type, and once it has settled its lines come up
    sharp in the system's - as a PDF's tiles do.
  - **Only the lines in view are set or drawn**, so a calculation's log
    of a hundred thousand lines scrolls as a short file does.
  - **Typing**, IME included, goes into a field kept out of sight and
    kept at the caret, so that the IME's candidates show where they
    should; Meno draws the text, the caret, the selection and what the
    IME is composing. The lines around the caret are kept in that field
    too, so that a word already written can be converted again.
    Words on the page are typed in place the same way (*As built*,
    step 5).
  - **The keys are an editor's**: arrows, by word and by line, to a
    line's ends and the text's, page by page, with Shift to select, each
    as the system has them on a Mac and on Windows.
  - **What the system's text services give** - a word looked up,
    reading aloud - is not offered in the column at first; a copy of
    the text in view, kept out of sight, can bring them back later.
- **Coloured by what it is**, where that is known, by Lezer (MIT, the
  parsers CodeMirror is built on, which take up an edit without starting
  over). Lezer says which part of the text is what; Meno draws the
  colours.
  - a Python script, JSON or XML by their usual grammars;
  - a calculation's input or output by its plugin's grammar for its
    kind - its keywords, its options and values, its atoms and numbers;
    what a reader of an output looks for, what says a run went well, its
    warnings and errors - so that Meno knows no program's format of
    itself. What does not read as the grammar says - a block left open,
    a molecule with no charge - is marked.
- **A Markdown text is read formatted** (*Markdown*, below), and written
  in its source.

### A shell script

A text is coloured as a shell script where its name ends `.sh`, `.bash`,
`.slurm`, `.pbs` or `.sge`, and where its first line, `#!`, names a shell
(one that names
Python is coloured as Python; one that names anything else is left plain).
The reader is Meno's own (lib/text/shell), a line at a time, as far as the
text is read:

- comments, strings in each kind of quote and here-documents, variables,
  numbers, the shell's reserved words where a command begins, and the name
  a function is defined by;
- **the lines a queue reads** are told apart from comments: `#SBATCH` and
  `#PBS` before the first command, where those queues read them, and `#$`
  with its option anywhere. One further down is a comment to the queue, and
  is coloured as one.

Nothing in a script is marked as wrong.

### Markdown

A text is Markdown when the file it came from was - opened or dropped,
its file's name ending `.md` or `.markdown` - and is read as what it says,
not as its marks (the maintainer asked that Markdown files open formatted,
to be read). The text keeps that as its own, saved with it, copied and
pasted with it: its name does not decide, so a Markdown text named "Aim" is
read formatted, and one named "x.md" that came from plain text is not. A
new text (*New text file*) is plain text. Exported, a Markdown text whose name
has no `.md` is suggested a name ending `.md`, so that it opens formatted
again.

- **As CommonMark 0.31.2 reads it, with GitHub's tables, task lists,
  strikethrough and autolinks** (GitHub Flavored Markdown 0.29, its
  extensions). Markdown is a general text format, not a program's, so it
  is Meno's own, as Python, JSON and XML are, not a plugin's. Lezer's
  Markdown parser (`@lezer/markdown`, MIT) reads it; what each part means
  is as the two specifications say, and Meno sets it.
- **In the column, and on its sheet**: formatted in both, from one layout
  - in the column as wide as the column, on the page as wide as a
  sheet's 80 letters, its first rows, its type as much smaller as the
  sheet's monospaced type is. An icon shows them too, made small.
- **Set as GitHub sets Markdown, in Meno's type**: IBM Plex Sans, its
  code in IBM Plex Mono, on the palette the column's look is taken from.
  - Headings in six sizes, the first two ruled under.
  - Strong, emphasised and struck-through words, inline code on its
    ground.
  - Lists, ordered from their first number or marked by a disc - a ring
    deeper in, then a square - tight or loose as CommonMark says; a
    task's box, checked or not.
  - Block quotes in grey beside a bar.
  - Code blocks on their ground, coloured as a text is where their
    language is known: Python, JSON and XML by Lezer's grammars, a
    calculation's input by its plugin's, by the language named as a
    file's name ends (`inp`, `gjf`). On a sheet they are black, as a
    sheet's lines are.
  - Tables, their columns as wide as their cells, aligned as the
    delimiter row says, shared out where too wide, every other row on a
    ground.
  - Rules.
- **Lines broken as a reader expects**: after a word and its spaces, and
  between Chinese and Japanese letters, never before a closing mark nor
  after an opening one; a word wider than the column between its
  letters; a line's end in a paragraph a space, a break where it says.
- **Footnotes** (`[^1]`, and `[^1]: its words`, further lines indented by
  four columns). The reference is a small raised number, the notes numbered
  in the order they are first referred to and set at the text's foot under
  a line. A note nobody refers to is shown after them; a reference with no
  note stays as typed. The number leads to its note, and an arrow after the
  note's last words leads back - from their right-click menu, as a link
  does: no click moves the text.
- **Links** are followed from their right-click menu alone, as a PDF's
  are (the maintainer, 2026-12-16: as for a PDF's links, 2026-12-15, a
  viewer that jumps to a link at a click made by mistake is a nuisance;
  until then a click followed one). No click follows a link - not a plain
  click, not one with a key, not a double-click: each does what it does on
  the words anywhere else, the caret placed, a word or a paragraph
  selected (`markdownLinks`, TextEditor).
  - A right-click on a link gives the words' menu with one row more,
    first, a rule under it: *Open link* for one to the web or to mail
    (`http`, `https`, `mailto`), opened by the system, the address the
    row's tip; *Go to “Results”* for one to a heading of the text's, by the
    name GitHub gives it (`#results`), the heading named as it reads - cut
    past 40 letters, the whole name its tip - and the text moving there.
    A link of any other kind, or to a heading the text does not have,
    gives no row, as it is never followed.
  - Over a link, the pointer is the text cursor, as over the words there,
    never the system's hand; a hint says what its menu does - *Right-click
    to open* the address, *Right-click to go to “Results”*.
- **Nothing a text names is fetched**: an image is its description in a
  frame. Meno reaches no network for a text, and the text's place on the
  disk is not kept (*Texts*, WORKSPACE.md), so a picture beside it could
  not be found again.
- **HTML is shown as it is written**, grey, never drawn as HTML; its
  comments are left out, and `<br>` breaks the line.
- **Read**: the wheel moves it; a drag selects its words, two clicks a
  word, three a paragraph; Cmd/Ctrl+C copies them as they read -
  paragraphs and list items on lines of their own, a table's cells apart
  by tabs - and Cmd/Ctrl+A selects it all. The arrows, Page Up and Down
  and the space bar, Home and End move it.
- **Written in its source**: *Source*, at the column's top (the brackets),
  shows the text as it is written, typed as any text is, IME and all, its
  marks coloured - headings, code, addresses, and its marks grey - and
  its code in Python, JSON or XML as those are. Pressed again, it is read
  formatted. Either way, what was at the top stays there, as near as the
  two allow.

## Movement

All movement follows Meno's rule: nothing jumps, and linked parts move
together, in short eased transitions.

- **Depth.** A page or a picture taken up rises toward the viewer, a
  little larger and with a soft shadow under it, and settles as it is
  let go. The same perspective is used for a moment as for a molecule
  rising out of the drawing (#174): only what rises is seen in
  perspective, and the page is not.
- **Turning a page** on the stack: the top page lifts at its corner,
  goes up and over, and lies under the others; or comes back.
- **Spreading and gathering**: the pages lift off one after another and
  go to their places in a short wave; gathered, they come back the same
  way. Pages put back in their rows, or moved by an undo, glide there.
- **Into the column and back**: a page or a sheet rises from where it
  lies and goes into the column as it opens, growing to the column's
  width; closed, it goes back down to its place.
- **Coming up into view**: zoomed into, a page's content fades up from
  the soft picture to the sharp one, tile by tile, never flickering.

## How it is built

### PDFium

- **PDFium** (the PDFium Authors, BSD-3-Clause, with some parts under
  Apache-2.0) reads and draws the PDF. It is part of Meno, not a plugin:
  it needs no Python and nothing fetched while Meno runs.
- **The build**: PDFium's own, as Chrome builds it, from the prebuilt
  libraries of `bblanchon/pdfium-binaries` (their build scripts MIT).
  It is built without JavaScript and without XFA forms
  (`pdf_enable_v8 = false`, `pdf_enable_xfa = false`). The release and
  each file's SHA-256 are pinned in Meno, and fetched and checked when
  Meno is built, never kept in the repository - as uv and pixi are
  pinned.
- **What PDFium carries within itself**: the fourteen standard fonts a
  PDF may name without carrying them, and the CMaps for Chinese,
  Japanese and Korean text. Nothing besides is bundled for it. A font a
  PDF names but does not carry is found among the system's, as Chrome
  finds it, and after them among Meno's own (IBM Plex Sans, Mono and
  Sans JP).
- **Reached from Rust** through `pdfium-render` (MIT or Apache-2.0).
- **What Meno asks of it**: a part of a page drawn at a scale, its text
  with where each letter is, links, and what a page is made of - paths,
  text and pictures - which stage 5 reads. Meno searches the text itself.

### Where it runs

- **In a process of its own**, as calculations' jobs are (`Meno --job`).
  Meno starts itself as a PDF reader, `Meno --pdf`, when a workspace
  first shows a PDF, and talks to it by its standard input and output.
- **A PDF that breaks the reader breaks that process only.** The PDF says
  so on the page and in the column, with *Open again*; Meno, and the
  work not yet saved, go on.
- **It answers one request at a time**, on one thread, in the order they
  come. Parts to draw wait in the window, nearest first, three at most
  sent at a time; one no longer wanted before it is sent is dropped.
- **Pictures come back as PNGs**, previews, tiles and figures alike:
  PDFium's pixels, in the order a WebGL texture takes them
  (`FPDF_REVERSE_BYTE_ORDER`), packed by the reader, a page being mostly
  white. They go to the window as bytes, not as text (Tauri's binary
  response), and are unpacked off its main thread: decoded whole in a
  worker before they come back, so that putting one on the graphics card
  is a copy and not a decode as well (the Mac's WebKit otherwise decodes a
  picture at its first use, inside the frame that shows it).

### Never in the way of a frame (2026-11-12)

Drawing and input come first, always. What a PDF is read for besides being
shown - its letters, its figures, its structures, its index of compounds'
numbers - is background work, and it never stalls a frame:
- **Off the drawing's thread.** A figure's structures are read in a worker
  (`utils/structuresRead`, `structuresWorker`, `structuresOff`; the one
  *Read as structure* asks for in a third, `askedOff`), two of them:
  one for the figure the pointer is on, which is never kept waiting behind
  the other, the one that reads a whole PDF's figures ahead, one after
  another. A figure taking seconds - a large scheme drawn with thousands of
  paths can - holds nothing up. Its drawn lines come from the reader as
  bytes (`pdf_figure_raw`) and are unpacked in the worker, so that even
  the parsing of megabytes of them is not done on the drawing's thread.
  What is left there - handing a figure's page over, taking its structures
  back - is milliseconds. A worker has nothing to draw letters on, so the
  system's letters that labels drawn as outlines are read against (*Letters
  drawn as outlines*) are drawn by the window, once, and handed over with
  each figure: its labels are read as Read as structure reads them, and a
  figure whose letters are written is read without them.
- **It waits for the hands to rest** (`lib/core/calm`). Nothing read ahead
  starts while a wheel turns (scroll, a touchpad's pinch), a button is
  down on a drag or a pan, or a touch moves, and for 200 ms after the last
  of it: the window's idle callback, where macOS' has none, was a fixed wait
  that scrolling did not stop. The pointer coming to a figure begins its
  reading at once, as it did - one still waiting for the hands is begun then;
  a figure already begun in the background is not hurried: it goes on in its
  own worker, which the pointer's never waits behind.
- **The reader is not held up by a page's words.** Listing what a page is
  made of (`pdf_objects`) asked each text object for its words, each
  loading the page's text again, so that a page of a thousand words kept
  the one reader that answers everything but pages' pictures busy for
  seconds; the page's text is loaded once.
- **Results land in small pieces:** a figure at a time, the page's own
  letters and objects having come before it.

### One canvas

- **The column is drawn on the canvas**: one WebGL canvas spans the
  workspace and the column, each with a view of its own (a camera, and
  the part of the canvas it draws in). A page or a text can then go from
  one to the other as one moving thing. The column's header - its names,
  its buttons - stays as it is, in HTML, in Meno's look.
- **A page is a sheet with textures**, its tiles. A text's sheet on the
  page is set with the type the drawing's labels are set with (troika);
  in the column, its lines are pictures the system's type draws, line by
  line as they come into view.
- **Selection, search and the caret** are drawn over them, from where
  PDFium says the letters are, or where the text's type sets them.
- **A double-click on the canvas shuts the column** (the maintainer,
  2026-10-10): on empty space, with a PDF or a text open there, the work
  comes back to the canvas; what was read goes back down to its place, as
  when the column is hidden. The next double-click opens Quick Add.
- **Escape shuts the column** too, as its hide control does, eased -
  the last thing Escape does. Each press goes, in turn, to the first of
  these there is, and goes no further:
  - a menu, a card or a question open over the page closes;
  - words being typed keep it: in a field, written on the page, or
    composed by an input method;
  - a gesture under way - a bond being drawn, a box, ink, the view being
    panned - ends;
  - the search of PDFs closes;
  - the column filling the workspace goes back beside the canvas;
  - words selected in the column - in a PDF, a Markdown text or a plain
    text - or what is selected on the page are let go;
  - and then the column shuts. A text in the column with the keys is no
    field for Escape: it lets its selected words go, and the next Escape
    shuts the column.

  An Escape Meno sends itself, to end a gesture it lets go of - an undo
  made in the middle of one, the window left, a pinch taking over - never
  shuts the column (`columnEscape.ts`).

  With the column shut, the same Escape, after all of the above, shuts the
  panels beside the canvas (Styles, an arrow's style, saving an
  abbreviation), eased as their close buttons do.
- **A picture is a texture on a sheet**. A figure at 600 dpi - a whole
  A4 page is about 5000 × 7000 pixels - fits within what the graphics
  card takes.
- **In the document**, as texts are:
  - `pdfs`: each PDF's name, the SHA-256 of its file, its place on the
    page, which page is on top or whether its pages are spread, and
    where the column was left;
  - `pictures`: each picture's file, place, size, turn and source;
  - each text, as now, with its place on the page.

  Undo, saving, the clipboard's record and the workspace file all carry
  them.

### Size

- **PDFium's library**: 7.3 MB on a Mac (Apple silicon), about 3.4 MB
  compressed (2.5 MB as the Windows installer compresses). For Windows
  and Linux, the prebuilt archives are 3.9 and 3.8 MB.
- **What it adds**: about 3 MB to each system's download (the Mac's
  disk image was 8.1 MB for 0.1.8, the Windows installer 6.6 MB), and
  about 7 MB once installed.
- **The text colouring** (Lezer): some tens of kilobytes for each
  grammar.

### Licences

Checked on 2026-10-09 against the licences shipped with the prebuilt
PDFium (chromium/8086). All allow Meno to carry PDFium within an
Apache-2.0 app:

| Part | Licence |
| --- | --- |
| PDFium | BSD-3-Clause, some files Apache-2.0 |
| FreeType (fonts) | The FreeType Project License |
| HarfBuzz (text shaping) | "Old MIT" |
| ICU (Unicode) | Unicode License v3 |
| libjpeg-turbo | IJG License, BSD-3-Clause, zlib |
| OpenJPEG (JPEG 2000) | BSD-2-Clause |
| libpng | PNG Reference Library License v2 |
| zlib | zlib License |
| Little CMS (colour) | MIT |
| Abseil | Apache-2.0 |
| Anti-Grain Geometry 2.3 | its own permissive notice |
| dragonbox, LLVM's libc | Apache-2.0 with LLVM Exceptions (dragonbox also Boost) |
| fast_float, simdutf | MIT |
| pdfium-binaries' build scripts | MIT |
| pdfium-render (Rust) | MIT or Apache-2.0 |

- **No copyleft code is in the library.** GPL text appears only in
  ICU's notice, for build scripts (Autoconf's) that are not part of it,
  under Autoconf's exception.
- **What Meno must do**:
  - ship every one of these licences, in `src-tauri/resources/licenses/`
    (`PDFium-*.txt`, and pdfium-render's in `pdfium-render-MIT.txt`);
  - credit them in the README;
  - and, as two of them ask of a program shipped without its source,
    say in its documentation that it is "based in part on the work of
    the Independent JPEG Group" and that "portions of this software are
    copyright © The FreeType Project (www.freetype.org). All rights
    reserved."

### Safety

A PDF is a file from anywhere, and is treated as such.

- **Nothing in a PDF runs.** PDFium is built without JavaScript and XFA,
  and Meno runs no form, action or launch a PDF holds.
- **Nothing a PDF names is fetched.** Its fonts and images are its own,
  read from the file, or the system's; there is no remote content. A
  web link opens in the system's browser only when *Open link* is chosen
  on its right-click menu; no click opens it.
- **PDFium runs apart** (*Where it runs*, above), so a PDF made to break
  the reader takes nothing else with it.
- **Its text and pictures go no further than the page, the column and
  the clipboard**, as the chemist moves them.

### Locked with a password (2026-11-11)

A PDF that asks for a password to be opened is held, and put on the page, like any other - locked.

- **What it is.** It lies as one sheet, an A4 page with a padlock on it, until it is opened with its password; its real pages are not known before. Nothing of it is drawn, read, searched or linked meanwhile, and nothing is asked of the reader for it.
- **Asking for the password.** Read in the column (a double-click on it), the PDF's place there is a card: *Locked with a password*, its name, a password field of Meno's own and *Open*. Enter or *Open* tries the word typed. A wrong one is said so in words (*That is not its password*), and may be tried again as often as there is need. Right, the PDF draws as any other, and each of its items on the page has its pages' real sizes, kept at the next save.
- **Where the password lives.** The word typed goes to Meno's reader and is kept there, in memory, for this session and this PDF - so that its pages are drawn, its words read and a new PDF made from its pages. It is never written to the disk, a log, a workspace's file, the settings or an event, and never said back in a message; the copy Meno keeps is wiped from memory as it is let go, and so is each request line once it is sent (the copies PDFium's loader and the app's own plumbing make while a request is under way are not). Saved, the workspace keeps the PDF's own bytes, locked, as it was put in: opened again, the PDF is locked again, and asks again.
- **A PDF made from pages of one opened with its password** has none of its lock: it is a new PDF, the chemist's own.
- **What is not asked.** A PDF locked another way - a certificate, a handler PDFium cannot open - is refused, with *it is locked in a way Meno cannot open*, and not worked round. A PDF with only an owner password (open to all, print or copy restricted) opens as any other.

### Platforms

- **The same PDFium on every system**: the library for macOS (Apple
  silicon) and Windows (x64), from the same release; Linux's (x64) is
  pinned and fetched by the same script, for a Linux build Meno does not
  make yet.
- **Carried in the app**:
  - on a Mac, inside the app, signed with it;
  - on Windows, beside Meno's program, with a line in the installer's
    hook for when it is renamed or goes (RELEASING.md);
  - on Linux, nowhere yet: there is no Linux build.

- **On a Mac, signed as Meno is - ad hoc, with the hardened runtime -
  the app cannot load PDFium's library**: macOS's library validation
  takes a library only from the app's own team, and an ad hoc signature
  has none (the trial, below). Decided by the maintainer (2026-10-09):
  until Meno is signed with a Developer ID, which is to come soon, the
  app carries the entitlement `com.apple.security.cs.disable-library-validation`.
  Signed with a Developer ID, the app and the library are the same
  team's, and the entitlement goes.

## The trial (step 0), 2026-10-09

Built on `agent/pdf-trial`, kept off main:
- `Meno --pdf`, the reader;
- the PDF fetched and checked by `scripts/fetch-pdfium.mjs`;
- one canvas with a workspace view and a column view;
- a page's stack sharpening in tiles as it is zoomed into;
- a page rising into the column;
- a search.

It was tried on PDFs made for it - two columns of text, a figure drawn
as paths, a picture, a word broken by a hyphen at a line's end, and a
page of 30000 paths - on the Mac and on Windows (release builds), and on
Windows on a journal's article as published (8 pages, 3.2 MB: text,
figures, structures and pictures).

| | Mac (Apple M4, 2x) | Windows (WebView2, 100 %) |
| --- | --- | --- |
| Opened | 19 ms in PDFium, 32 ms all told | 44 ms, 95 ms |
| First preview | 2.7 ms, 4 ms | 2.4 ms, 10 ms |
| A 512-pixel tile | 1.7 ms, 9 ms | 1.0 ms, 15 ms |
| A page in the column | 5.5 ms, 26 ms (832 × 1178) | 2.1 ms, 33 ms (416 × 589) |
| Bytes to the window | 127-261 MB/s | 42-66 MB/s |
| Frames while zooming | 17 ms (95th: 18) | 10 ms (95th: 10) |
| Search, all pages | 22 ms | 18 ms |

The journal's article, on Windows: opened in 14 ms in PDFium (36 ms all
told); its first preview in 8.0 ms (14 ms); a tile in 3.2 ms (17 ms); a
page in the column in 10.6 ms (27 ms); searches in 0.5-19 ms; frames at
10 ms. PDFium takes three to five times as long on it as on the PDFs
made for the trial, and still far less than carrying the pictures.

What it showed:
- **Drawing is not where the time goes**: a tile takes a millisecond or
  two, a dense page of paths 3.
- **The time is in carrying the pictures to the window**, most of all
  on Windows: a megabyte takes some 20-30 ms there. Step 1 carries them smaller - compressed without loss in the
  reader, a page being mostly white, and unpacked off the main thread -
  or through WebView2's shared buffers, whichever measures better on
  Windows; a tile is to reach the window within 5 ms of PDFium.
- **Zoomed into, the page is sharp a quarter of a second after the
  zoom stops** (on Windows: soft at 0.38 s, the first sharp tiles at
  0.52 s, all of them at 0.63 s). Step 1 asks for the tiles sooner:
  when the zoom slows, at the level it is going to.
- **Meno searches the page's text itself.** PDFium gives a hyphen at a
  line's end as U+0002 and the line's end as `\r\n`; Meno reads a line's
  end as a space and a broken word whole (the article's *computa-tional*
  among them), each letter pointing back to its box - found and marked on
  both lines.
- **One canvas draws both views** at the display's own rate, a page
  rising from one into the other.
- **The Mac app needs the entitlement** above.
- **The reader stays** once started, until Meno closes, ready for the
  next PDF.
- **The app is 8.8 MB larger installed**: 28.4 MB against 19.6 MB.

## As built

### Step 1: a PDF on the page (2026-10-09)

Built:
- **Putting a PDF on the page.**
  - A PDF opened (*Open…*) goes onto the page of the workspace in front, at the middle of the view, or onto a canvas of its own where none is in front.
    - That canvas is made for the PDFs, and they are where its document starts: it is not changed, so it is not marked unsaved and closing it asks nothing, until anything on it is changed. Save suggests the first PDF's name with `.meno`. A PDF added to a workspace that is open is a change, as anything put on its page is.
    - A PDF opened from outside Meno - double-clicked, or opened with Meno from the system - always takes a canvas of its own (in place of a blank one in front), never the page of a workspace in front. The PDF is placed on its page, and read in the column, which fills the workspace (*Fill the workspace*). The workspace is hidden by it, not gone: *Back beside the canvas*, or its key, shows the canvas with the PDF beside it, and *Fill the workspace* hides the canvas again. One a tab holds already (the same PDF, by its bytes) brings that tab forward, in the view it was left in. A PDF opened with *Open…* or dropped still goes onto the page of the workspace in front. A text opened from outside goes by the same rule (`ui/views/documents.ts`; docs/WORKSPACE.md, *Texts*); several PDFs and texts opened at once share one canvas, named for the first, which is the one read.
    - The column is there, filling the workspace, in the first drawing of that canvas: it does not slide in, and the canvas is not seen before it. What the column shows is known as the page's store is made (`columnAsMade`), not once the page is there. The column slides where a person opens it, or has it fill the workspace. The page behind it is fitted for the room the column leaves once it is back beside the canvas (`fitCover`). Meno started by the file: docs/FILE-IO.md, *Opening a workspace file from the system*.
  - A PDF dropped goes where it is dropped.
  - The view eases to take it in where it was not all in view.
- **Holding and saving it.**
  - It is held in Meno's cache by its SHA-256.
  - It is refused, and the reason said, where it is larger than 1 GiB, the most a workspace's file keeps of any one file (*it is too large*); where it does not begin as a PDF does, `%PDF-` in its first kilobyte (*it is not a PDF*); or where it cannot be opened: one locked with a password is not refused but held, locked (*Locked with a password*, below), one locked another way (*it is locked in a way Meno cannot open*), one damaged past mending - cut short, or no PDF inside (*it is damaged, or is not a PDF*) - or, where PDFium gives another reason, *Meno could not open it*, the reason to the log. A PDF whose cross-reference table is wrong, but whose objects are all there, is mended as it is opened and read. One refused is not kept in Meno's cache. Opened (*Open…*, or from outside Meno), a notice at the window's top says so, after the file's name; dropped or pasted, the canvas's alert names each refused and says why, and the rest dropped with it are put down. Kept in a workspace's file and refused as the workspace opens - or not held whole by the file - a notice in the window's corner names it and says why: drawn, it would be blank.
  - It is kept in the workspace's file, and is held again when the file is opened.
  - Its place, the page on top and whether it is spread are saved with it.
- **The stack.**
  - Its name lies under it.
  - It comes up sharp as it is zoomed into.
  - It is moved by a drag, and deleted by Delete or its menu, each as one step to undo.
- **Its pages turned, spread and gathered**, with depth. How it works: ARCHITECTURE.md, *PDFs*.

Measured on the Mac (Apple M4) on the reader, for the PDFs made for the trial:
- **Pictures sent as PNGs are 3.6-5 times smaller.** A 512-pixel tile is 0.2-0.29 MB in place of 1.05 MB, and a page at the column's width is 1.0 MB in place of 4.4 MB.
- **Packing costs little**: 0.3-1.4 ms more in the reader.

The picture is unpacked off the main thread. Windows, where carrying bytes took the time, is to be measured again.

Decided while building it, for the maintainer to confirm:
- **Turning a page: its folded corner, the arrow keys, or its menu.**
  - As the stack is hovered, its top page's lower corners fold: the right one turns to the next page, the left one to the page before.
  - Over it, the arrow keys and Page Up and Page Down turn too, and its menu has *Next page* and *Previous page*.
  - The wheel and two fingers stay the canvas's zoom and pan. Over a stack they would take the zoom away from whoever is reading the page at hand; the first draft had them turn pages.
- **Its menu:** *Next page*, *Previous page*, *Spread pages* (or *Gather pages*), and *Delete PDF*.
- **Printed size.** A PDF lies on the page at the size it is printed, at the workspace's point: a bond is as many points as the workspace's drawing style prints it - 14.4 in ACS 1996's - and a change of style keeps a PDF as large in print on a page with nothing drawn on it; beside a scheme it is larger or smaller by the ratio the scheme is (docs/WORKSPACE.md, *Drawing style*).
- **Spread pages** lie in rows of four, the first where the stack's top page lay.
- **PDFs lie under the drawing** for now. Their place among the other things, by when they were put there, comes with pictures (step 4).
- **The cache is never cleared yet.** A PDF stays in Meno's cache once held, so that a workspace opened later finds it, and the cache grows with the PDFs opened.

Not yet, and where it comes:
- **Selecting PDFs with others**: by a click, a box or a lasso, and copying, cutting and pasting them. Built 2026-10-11 (*With the rest of the page*, below).
- **Pasting a PDF copied in the Finder or Explorer.** Built 2026-10-11 (*With the rest of the page*, below).
- **A double-click opening it in the column**: came in step 2.

### Step 2: a PDF read in the column (2026-10-09)

Built:
- **The column lies over the canvas.** The canvas spans the window, and the column of texts lies over its right side; its header stays in HTML, and what it shows of a PDF is drawn by the canvas under it, in a view of its own (`PdfColumn.tsx`). As the column opens, shuts or is dragged wider:
  - the view moves with it, by half as much, so that what was in the middle of what could be seen stays there - and what was seen whole stays whole: the view moves along to keep it, and is made smaller, by as little as holds it and at the most to half, only where that is not enough (`utils/viewRoom.ts`). Shut again, or dragged back, the view is where it stood before, unless it has been moved meanwhile. What a canvas was made with, the column over it from the first - a file given to an element of a site's page - is made as small as holds it, to a tenth, till the view is moved (`LEAST_OPENED`);
  - the page, the column's edge and what the canvas draws in the column are one picture in every frame: the canvas draws itself as the column's new width is told, before the screen shows it (`followRoom` in `components/coverLayer.tsx`), and so with a panel sliding beside the canvas, where the canvas itself gives way. A window made larger or smaller is another matter: the page keeps its size, about the same middle;
  - fitting, pasting and bringing a PDF into view use the part it does not cover;
  - what is on the page in HTML (a step's card, words being written) is cut off where the column begins.
  - that HTML is laid in a layer clipped to the canvas, not hidden past it (`overflow: clip`): no box that can be scrolled, so a focus or a selection never moves what it holds off where the page has it. A frames chip's card opened past the canvas's foot stays where it hangs, below its molecule, and runs past the edge (2026-10-29).
- **Reading a PDF there.** A double-click on its stack, or *Read* in its menu, opens it in the column. Its page rises from the stack, growing to the column's width as the column opens. Closed by its ×, or the column hidden, the page lifts from where it is and goes back down to the stack.
  - A PDF is read in three quarters of the canvas, a page being for reading; a text keeps the column's narrower width. Each keeps its own width once dragged, up to 85 % of the canvas.
  - The column hidden on a PDF and shown again (*Show texts*) opens on it, its page rising again.
  - As the column opens on a PDF, the view eases with it so that the PDF is all in what is left in view, in its middle: made smaller where it would not be, never larger, and left as it is where it already would be (`viewBesideColumn`), or where it, and all else seen whole, can stay so. The view goes there in step with the column, and both are there at once.
  - Its name is among the texts' along the column's top. Its × closes the column's view of it; the PDF stays on the page.
  - Several can be read there, each kept where it was read; closing the one shown shows the next.
- **Its pages** lie one under another, as wide as the column.
  - The wheel and two fingers move them. A notch is eased, fingers are followed as they go.
  - A finger on a touch screen moves them too, followed as it goes and gliding on once let go; still, it is a click (`fingerScroll`: the column's body takes no pan of the system's own, `touch-action: none`, and follows the finger itself, as the canvas does).
  - A pinch, or Ctrl or ⌘ with the wheel, makes them larger or smaller about the pointer, from a quarter of the column's width to eight times it.
  - Two fingers on a touch screen pinch them as well (`fingerScroll`'s `pinch`, `ColumnReader.pinch`): a second finger put down with the first ends the first's press or drag, and from then on the column is shown at once as the two have pinched it since they came down - zoomed by how far they have spread or closed, within the same limits, and placed so that the point of a page midway between them when they came down is midway between them now, kept within the pages (`pinchedColumn` in `lib/pdf/column.ts`, with the point between two fingers and how far they have spread from `fingersSince` in `lib/input/pinch.ts`). Worked out from where they came down rather than step by step, a long pinch out and back in comes back to where it began. Fingers come nearer than a pinch can be measured (`LEAST_SPREAD_PX`, as on the canvas) count as that near: closing further holds the zoom reached there, and a pinch begun with them nearer begins to zoom from there as they part, with no jump either way; a place that is not a number changes nothing. Lifted, either finger leaves the other a drag from where it is; a third finger, a mouse and a pen are not part of it; a finger taken by the system lets go of what it held. The page's pan and zoom, which hears every finger on the window before anything under it, leaves a touch begun off the page alone, every finger of it, and no part of the page hears a finger of such a touch that comes down on it, nor a third one while two pinch the column (`pageTouches`), so the column hears both fingers of its pinch and the page beside it moves for none. A first finger put down (the system's primary pointer: no other finger is on the screen) always starts afresh, so a finger or two whose lift never came leave nothing held. As with a trackpad's pinch, the pages already drawn are shown scaled to each zoom it passes through, so they are never blank, and the tiles for the zoom shown are asked for as it goes and come in sharper as they arrive.
  - With the pointer over them, the arrow keys, Page Up and Page Down, Home and End move them, and ← and → go a page.
- **Joined to its stack.**
  - The page most in view is the page on top of the stack. The column moves it quietly, with no turn on the stack.
  - A page turned on the stack (its corner, the arrow keys, its menu, an undo) is gone to in the column.
  - A page under the pointer in the column lights the stack, as the stack is lit when hovered on the page.
- **The page number** (*3 / 12*) shows at the column's foot as it moves, and while the pointer is over it. A click asks for a page to go to; a double-click makes the pages as wide as the column again.
- **Links.**
  - A link is followed only from its right-click menu, in the column and on the page alike - at full size, its pages spread, and in the column; an icon shows none (the maintainer, 2026-12-15: a viewer that jumps to a link at a click made by mistake is a nuisance. From 2026-10-18 until then a ⌘-click, Ctrl+click on Windows, followed one). No click follows a link: not a plain click, not ⌘ or Ctrl with it, not a double-click - each does what it does anywhere else there: in the column the caret, a word, a box; on the page the PDF selected, or with ⌘ (Ctrl) taken into the selection or out of it.
  - A right-click on a link gives the PDF's menu with one row more, first among its rows: *Open link* for a web page or a mail, the address its tip; *Go to page 3* for a place in the PDF (`linkRow`, `followLink`). A link of any other kind gives no row, as it is never followed.
  - Over a link, the pointer is as over the words there (the text cursor in the column), never the system's hand, and nothing is drawn over the PDF; a hint says what its menu does - *Right-click to open* the address, *Right-click to go to page 3* (`linkHint`).
  - A link to a place in the PDF goes there: in the column where the column shows the PDF, else on the stack, its page turned.
  - Back returns to where it was: ⌘[ on a Mac, Alt+← on Windows, or the mouse's back button.
  - A link to a web page opens in the system's browser.
  - PDFium reads each page's links when the pointer first comes over it (`pdf_links`).
- **Saved** with the workspace: where each PDF read in the column is read (`reading`: pages down, and how large), and which one the column showed (`pdfShown`).
- **A PDF comes as an icon** (*Show full size* in its menu, and *Minimize to an icon* back), shrinking to it about its middle and growing back, its name going under its middle.
  - Its name is set in the drawing's type at its labels' size (10 points in ACS 1996's style), zoomed with the drawing; the icon is five times as tall (`ICON_TO_NAME`), as a file's icon is to its name on a desktop - 64 to 12 points in the Finder, 48 to 12 pixels in Explorer: three and a half bonds.
  - PDFs put down where others lie are moved along to the right, clear of them and their names.
  - Double-clicked, it is read in the column, its page rising from the icon. Saved with the workspace (`icon`).
- **Its size checked**: a benzene ring printed as ACS 1996 prints it, 14.4-point bonds, in a PDF lies the size of one Meno draws beside it.

Decided while building it, for the maintainer to confirm:
- **Three quarters of the canvas for a PDF** (the maintainer asked for a wider column for reading PDFs, about three quarters), the stack brought beside it into the quarter left (the maintainer asked for that too).
- **The column over the canvas, not beside it.** The canvas no longer narrows as the column opens. One canvas then draws the page and the column, and a page goes from one to the other as one thing (*One canvas*). The view follows the column instead.
- **The page shown** is the one most in view. After a link, *Go to page* or Back, it is the page gone to, until the column is moved by hand: a place low on a page, or the last pages all in view at the end, would otherwise show the page after it.
- **Reading is not a step to undo**, as where a text is scrolled to is not. The page the column brings on top of the stack is not one either. Turns made on the stack still are, and undoing them goes back past the column's pages, not through them.
- **Closing a PDF in the column** forgets where it was read; read again, it opens at its page on top.
- **Only the web's and mail's links open** (`http`, `https`, `mailto`). Any other a PDF holds (a file, a script, another program) is not followed.
- **Links on the stack** are followed from their right-click menu, as in the column (`linkOnPdf`: the link under the right-click, on its top page or a page of it spread); a click on one, with ⌘ (Ctrl) or without, does what it does anywhere else on the PDF.
- **An icon at first** (the maintainer chose it, the full-size page being too large to put down among the drawing), its size set by its name's type (the maintainer suggested the labels' size). An icon gathers a PDF's pages first; it shows its top page's small picture alone (no tiles), and its corners do not turn. A full-size stack's name stays as small on the screen as before.
- **The look:** the column's pages on Meno's pale grey, 12-pixel margins and 10-pixel gaps; the page number a chip at the foot of the column.

Not yet, and where it comes:
- **Selecting and copying text, and search**: step 3.
- **The mouse's back button on a Mac** is not checked yet. It is heard where WebKit passes it on; ⌘[ is the Mac's own.

### Step 3: text and search (2026-10-09)

Built:
- **Each page's letters, as PDFium reads them** (`pdf_text`). Each comes with its box, in points from the page's top left as it is drawn; the letters PDFium adds itself (a space, a line's end) have none. Each says too whether it is set bold (2026-11-04, for a compound's number, which most journals set bold) - as its font says of itself, nothing measured from the glyphs: its font's weight 600 or more, as the font says it, or its font's name saying Bold, Black or Heavy (Semibold and Demibold among them) after a subset's tag, and before a suffix a PDF's maker may add after a "+" ("ABCDEF+Arial-Bold+22") - the name for a font whose weight is not given, or not given right, as pdfium-render warns of built-in fonts (`set_bold`); or its style, after the family's hyphen or comma, shortened as type foundries name a font's styles: Bd, Smbd, Blk or Hv, each a part of the style begun by a capital or a hyphen ("SerifPro-Smbd", "SerifPro-SmbdItalic", "SansStd-BdCn", "SerifPro-Smbd-Identity-H"), never Md, a medium. A journal may set its text's compounds' numbers in such a semibold whose font gives no weight of its own, and every number of its text would read as set plain. `lib/pdf/text` keeps them a page at a time and works out:
  - the place between letters nearest the pointer;
  - a word, and a line;
  - the boxes that mark a selection;
  - the words to copy;
  - where a search finds something.
- **Selecting words**, in the column and on a stack or its pages spread.
  - In the column, a drag on words selects them at once; two clicks select a word, three a line. A selection can run across pages, and the column moves on as the pointer nears its top or foot.
  - On a stack at full size, or its pages spread, a drag moves the view, as a drag on empty space does. With the select key held as it is pressed - ⌘ on a Mac, Alt on Windows - a drag on its words selects them: the word under the press first, the selection drawn on from it by letters as the pointer goes. Over its words with the key held, the pointer is the text cursor; nothing is drawn on the PDF. (Before, the words were selected by a press held still on them, the ring of a box begun on empty space spreading; a hold now takes the PDF whole, *Moving a stack*.) A click selected nothing then (it selects the PDF since: *With the rest of the page*, below); two read the PDF in the column.
  - The key is the one that holds the guides off once a move is under way (⌘ on a Mac, Alt on Windows), so the two match by Meno's own keys; Option on a Mac stays the copy key, and ⌥ (Alt) over a compound's number still shows its card. With the key and a click, not a drag, a PDF is put in the selection or taken out on a Mac, as ⌘ and a click does on anything; on Windows, Alt and a click is a click.
  - From the press with the key until the button comes up, a compound's card is let go, easing out, and comes again where the pointer is after.
  - A press between two lines, or just past a line's end, counts as on the line beside it.
  - The words selected are marked in Meno's light, the same on the stack and in the column.
  - Cmd/Ctrl+C copies them, or *Copy words* in the PDF's menu, the key beside it; a right-click in the column opens that menu too, by the pointer. They are copied as a PDF viewer copies them (2026-10-15): each of the page's lines on a line of its own, a blank line where the next stands further below than a line is tall (a paragraph's end, a heading set apart), a word broken at a line's end whole, and each page's on from the last's. Before, a line's end was copied as a space.
  - Selecting words lets the drawing's selection go. Esc, or a click elsewhere, lets the words go.
- **Searching**, with Cmd/Ctrl+F or *Find in PDF…* in the right-click menu on empty space.
  - A field opens over the top of the column, holding the words selected, if any.
  - *This PDF* or *All PDFs* choose where to look, and the count shows as *3 of 12*.
  - Enter goes to the next place and Shift+Enter to the one before. Esc closes the field.
  - Every place found is marked on the pages, in the column and on the stacks; the one gone to is marked more strongly.
  - With *All PDFs*, the places are listed under each PDF's name, with the words round each. A click goes there, showing that PDF.
- **Words taken out.** A selection pressed and dragged comes off the page as Meno's own words, the PDF left as it is - a morph, word by word.
  - Each of Meno's words first lies over the word it was in the PDF, as wide and as tall, unseen. One after another, outward from where they were pressed, each is seen as it rises toward the viewer - a little larger, its shadow falling under it - and goes to its place in Meno's lines, set as the words will be on the page. They follow the pointer, held where it pressed them; over the canvas they are as large as the canvas shows the page.
  - Let go on the canvas, they settle onto it and are words on the page there, in the drawing's type, as one step. Taken from more than one line, they are as wide as their lines were (at the size the page is printed: a point is a fourteenth and a half of a bond), broken into lines at it (EDITOR-2D.md, *Text*), and lie as those lines did: spread to both edges, to the left, to the right or about the middle.
  - Let go anywhere else, or on the PDF they came from, each word goes back down onto the word it was.
  - The words keep where they came from. *Show in the PDF*, in their menu, reads that PDF in the column, goes there, and marks the words for a moment.
- **Moving a stack.** At full size, a drag on it moves the view, as on empty space. Held still a moment anywhere on it - its words, a figure, its pages' edges, its name, a page of its pages spread - the PDF is taken hold of whole and selected alone: the selection's shade spreads over it from the pointer, as over a structure held, and the drag then moves it, as one step. (Before, only its rim - 16 pixels in from a page's edge - took it, a hold elsewhere selecting words or drawing a box, and a page spread was taken hold of alone.) An icon is moved by a drag at once; held still a moment instead, it is taken hold of and selected alone in the same way, as every other thing on the page is.

Decided while building it, for the maintainer to confirm:
- **On a stack, words are selected by a drag with the select key held as it is pressed** (the maintainer: ⌘ on a Mac, Alt on Windows - before, a long press), and only where they can be read: a point at least 0.6 pixels on the screen; smaller, the drag draws a box. In the column, a drag selects at once (the maintainer).
- **A full-size stack is moved by a long press anywhere on it** (the maintainer: a long press takes the whole thing, as on a structure), and a drag on it moves the view.
- **How words taken out lie is read from the lines about them too**: the paragraph they come from and those before and after it in the same column, of the same size and as far apart. Most reaching both edges is spread, most starting at the left is to the left, and so on; a line ending in a word broken by PDFium's hyphen is not counted at its right. From two lines alone, a paragraph's last line short, they lie to the left.
- **Copying and searching treat line ends and hyphens alike.** A line's end reads as a space. A word PDFium marks as broken at a line's end (U+0002) reads whole, and a search with its hyphen finds it too. A hyphen PDFium left at a line's end is a word's own, as in Diels-Alder, and is kept.
- **The search field lies over the top of what is read**, as a browser's does, so that the pages stay where the canvas draws them.
- **A selection of several pages copies as one run of words**, a page's end read as a space.
- **Words carried out come off as Meno's own, in WebGL** (the maintainer: the PDF's words stay as they are, and Meno's peel up from the pointer, fading in, close to a morph). They are drawn on the canvas in its last pass, over the column too, each word a text of its own; let go on the canvas, the words on the page take their place once they have settled, the two drawn together a moment.

Not yet, and where it comes:
- **A figure cut out by a box**: step 4.

### Step 4a: pictures on the page (2026-10-09)

Step 4 comes in two parts: pictures on the page first (4a), then figures cut out of a PDF (4b).

- **Where pictures come from.**
  - A PNG or a JPEG opened (Open offers them) or dropped on the canvas: on the page of the workspace in front, where it is looked at, or where it was dropped; on a canvas of its own where none is in front.
  - A picture pasted, such as a screenshot, where nothing on the clipboard reads as a structure. On Windows, a bitmap (CF_DIB), which is what a screenshot puts there, is taken too.
  - Several at once lie in a row, and all are put down clear of the pictures and PDFs already there. The view eases to them where they are not all in view, and they come selected, to be moved straight on.
- **How large.** A picture comes at the size it would be printed: at the resolution its file gives (a PNG's pHYs, a JPEG's JFIF density), or a screen's 96 to the inch where it gives none or 72. It is never wider or taller than a page's text (6.5 inches). A photograph turned by its camera comes turned.
- **Drawn** under the drawing and over the PDFs, each one put there later over the one before. Until it is decoded it shows as a light grey sheet. Lit round while the pointer is on it.
- **Handled as a structure is.**
  - A drag on it moves the view, as on empty space.
  - Held still a moment, it is taken hold of: the selection's shade spreads over it from the pointer, and the drag then moves it.
  - A click selects it alone. Ctrl/Cmd and a click adds it to the selection or takes it out. A box or a lasso takes those whose middle it holds, and *Select all* takes them all.
  - Selected, its frame shows, with a handle at each corner. A corner dragged makes it larger or smaller, keeping its proportions, the opposite corner where it was (Meno's own diagonal pointer). A drag on it moves the whole selection, and the selection's handle turns it with the rest, in steps of 15 degrees or freely after a pause.
  - Deleted, copied, cut and pasted with the rest of the selection, each as one step to undo. Delete over one deletes it.
  - Its right-click menu has *Cut* and *Copy* - a PNG for other programs, and Meno's record for Meno - and *Delete picture*.
- **Saved** in the workspace: its image kept as it is (`image/png` or `image/jpeg`, stored, by its SHA-256), and `pictures` in `workspace.json` listing each one's place, size, turn, size in pixels and name. A workspace's file opened holds its pictures, each read from it when first drawn.
- **Fitting the view (Cmd/Ctrl+1) takes in the pictures** with everything else.

Decided while building it, for the maintainer to confirm:
- **A picture is moved as a full-size PDF is** (the maintainer's rule for PDFs): a drag on it moves the view, and a long press takes hold of it. A click selects it.
- **Pictures lie under the drawing, over the PDFs.** Among themselves they lie in the order they were put there. A structure drawn over a picture is never hidden by it; their order among structures is left for later.
- **No name is shown under a picture.** The picture shows itself; its name is kept, for a copy and the workspace.
- **One picture copied alone goes to other programs as itself.** A selection with structures copies the drawing's picture as before, without the pictures (*Not yet*, below: pictures in Export and *Copy picture* of the drawing).
- **Pictures copied inside Meno are carried by their SHA-256.** A paste in any tab of the same Meno finds them; one copied in another Meno running is left out.

Not yet, and where it comes:
- **A figure cut out of a PDF by a box**, with *Show in the PDF*: built in step 4b, below.
- **A JPEG on the clipboard**, as some browsers copy a photograph: built 2026-10-11 (*With the rest of the page*, below).
- **Reading a picture as a structure**: stage 5.

### Step 4b: figures cut out of a PDF (2026-10-09)

Built:
- **Where a page's figures lie** (`pdf_objects`, `lib/pdf/figures`). PDFium lists what a page is made of - its words, paths, pictures and shadings - each with its box, in points from the page's top left as it is drawn. A form, which holds more, is opened (2026-11-18): each of its things is listed where the form's transforms put it, a form within it too. A journal sets a whole scheme, or a page's figures together, as one form; taken whole, it was one figure as large as the scheme or the page, however many compounds and panels it held. From them:
  - A figure is where pictures and paths lie within 8 points of one another. It is at least 24 points one way and 4 the other (a chain drawn flat is a figure, a word's underline none), or it holds a picture. A smaller one is a figure where it is a small structure: at least 8 points one way and 4 the other, of three lines or more, its own labels taking it to 18 points - an acetate or a cisplatin drawn small - and not set in a line of running words, as an icon or an arrow in a sentence is. One line with an atom's label at an end of it, along it - CH3NH3+ - is one too, however thin: the label read as a structure's labels are (NH3+, OMe, CH3 - never a number nor a word), the line a bond and a half long at most (a bond drawn as long as its label's letters are tall and half again). A word's underline, its word over it, is none, nor a rule with a word or a number at its end ("Date ____", "____ 12", a leader).
  - A rule (at most 1.5 points thick and at least 150 long) is no part of one, nor is anything over most of the page, such as its frame, nor a filled shape across nearly all of the page's width - a panel's ground, behind an abstract's words and its figure.
  - Nor is page furniture (2026-11-13): a banner or a button - one shape round words, the words a quarter of its area or more ("Read Online") - or anything no taller than 40 points in the page's header or footer band (the top or bottom twentieth of a page as high as a page of text, 400 points), a journal's logo; and a picture in a frame - its pictures half of what the figure spans, the little else drawn level and upright lines - a cover's thumbnail, is no drawing: its frame's lines are no structure (`framedPicture`).
  - Nor is a page scanned after all: a figure over most of the page, most of it picture, with the page's words within it - its picture in strips further apart than a scan is told by, the words read over them widening it (2026-10-14). A figure drawn with lines as large, on a page cut close round it - a scheme exported as a PDF of its own - is still one.
  - A reaction scheme is one figure (2026-10-13). An arrow is a long, thin part holding a straight line at least 25 points long, level or upright; it joins what lies beyond its ends, level with it, within 36 points. A "+" set alone (`pdf_objects` tells it from other words) joins what lies either side of it, level with it. A "+" drawn with lines - one filled cross, or a stroke each way - square, at least 2.5 points across and at most 14, by no word (a charge drawn with lines is as small, but by its label), joins them as a written one does; and a "+" written is never a line beside a structure (*Structures picked from a PDF*).
  - Words over a figure or within 6 points of it, each narrower than six tenths of it, are its labels, and its box takes them in. A short word under a figure or over it, such as a compound's number, can be up to 14 points off. The words over and under an arrow, its conditions, can be up to 24 points off, a line or two of them. A counter-ion - a short word with its charge drawn by it, a "+" or "-" in a ring or set high, as Na+ or Br- beside a structure - can be up to 30 points off, or as far from the ion before it in a row of them (three K+); a short word with no charge by it is not taken so far. Its caption is not a label, nor is a column's line beside it: no line wider than three tenths of the page (and than 150 points) is ever one. What is written under one compound (150 points wide at most) - its number, its name, its yield - is its whole: up to three lines, the first at most 14 points under it, each no wider than the compound; of four lines, or of one that runs on past the compound, nothing is taken by this - nor where a line of it lies nearer the next compound under it, or is running text, a title or a footnote. A caption that names a compound - "13 (R = Me), 82%", "Lactone (13)", or a name with its number on a line under it (`captionSays`, by the reading a caption's number is found by) - is that compound's by what it says and where it stands, however wide it is (`captionBy`): its first line within three of its own heights under the compound, or alone over it, within 14 points; its column whole, however deep - each line within a line's height of the one above, or half as far again before one that names the next, and at most two lines on end that name none; lying across it, under no other compound's middle and nearer no other; no rule between. Running text (five words of small letters or more on a line, the head of a paragraph, a line as wide as a column's with one like it next to it), a title, a footnote and a table's cells (something that names no compound level with it, close by) are never taken so, nor a caption for which the figure's box would come to lie over running text beside the compound. Labels are taken a line at a time, two lines at most: each word is judged against the figure as it stood before that line was taken (2026-11-18; taken word by word, each against the box the words before it had widened, a column's lines under a scheme were taken one after another, down to the page's foot). No word is taken across a rule that lies between it and the figure, over all the width they share: the rule a journal sets under a scheme, with the column beyond it.
  - A page's figures are worked out once, when its words are first wanted: as it comes into the column, or onto the screen at a size its words can be read.
- **A box, in the column.** A press in a figure, or where no word is near, begins a box.
  - Let go where it was pressed, in a figure, it is that figure's box, labels and all - on a link too, with a key or without one.
  - Dragged, the box is drawn by hand from the press to the pointer, on that page. The column moves on as the pointer nears its top or foot.
  - Two clicks and three still select a word and a line.
- **A box, on a stack at full size.** A drag there moves the view, so a box is drawn by a drag with the select key held as it is pressed (⌘ on a Mac, Alt on Windows) - in a figure, where no word is near, or where the words are too small to read - by hand, from the press to the pointer, on that page. Over a figure with the key held, the pointer is a cross. (Before, a box began with a long press, the figure's box coming at once.)
- **The box** is outlined, and shaded in Meno's light, on the stack and in the column alike. A box smaller than 6 points either way is let go. Esc, a click elsewhere, or anything else selected lets it go.
- **Carried out.** The box pressed and dragged lifts off the page toward the viewer: a white sheet, a soft shadow falling under it, its picture coming into it as soon as it has been drawn. Held where it was pressed, it follows the pointer; over the canvas it is as large as the canvas shows the page. It is drawn in the column's last pass, as words carried out are, over the column too.
  - Let go on the canvas, it settles there and is a picture on the page, just where it was let go, selected, as one step.
  - Let go anywhere else, it goes back down onto the box.
  - Pressed and let go where it was - a click on it - the box is let go, as words selected are (2026-10-14: kept, a page boxed whole held every click on it).
- **Its menu.** With a box on it, the PDF's right-click menu starts with *Copy picture* and *Put picture on the page* - beside what is in view, clear of what is there, as a picture opened is, and shown as one is: the view eases to it where it is not all in view beside the column (docs/WORKSPACE.md, *Putting things down*).
- **Drawn from the PDF itself**, by PDFium, at the resolution Settings, *Files*, sets for copied pictures (600 dpi by default), lowered where the picture would come to more than 48 million pixels. On the page, it is the size the figure is printed.
- **Where it came from.** The picture is named after the PDF and its page (*figures, page 2.png*), and keeps the PDF's SHA-256, the page and the box (`from` in `workspace.json`'s `pictures`, and in what a copy carries). *Show in the PDF*, in its menu, reads that PDF in the column, goes to the box and marks it for a moment.

Decided while building it, for the maintainer to confirm:
- **In the column, a click in a figure takes it whole; a drag draws a box by hand.** The click is the quick way for the common case; the drag stays for part of a figure, or for one Meno does not see as one.
- **On a stack, a box is drawn with the select key**, as words are selected there: a drag on a full-size stack moves the view (the maintainer).
- **A figure's caption is not part of it.** It is words, to be taken out as words.
- **The box lifts as a white sheet**, its picture fading in once drawn: a picture of the screen's resolution for the flight, drawn in a moment, and the one at the copy resolution drawn beside it for the page.
- **A picture carried out lies just where it was let go**, over another picture if it was let go there; one opened or put on the page is put clear of the rest.

Not yet, and where it comes:
- **A scanned page**: it is one picture over most of the page - or several, strips or tiles that cover it together - so no figure is found on it. A box drawn by hand takes part of it.
- **Reading a figure as a structure**: stage 5.

### Step 5: texts drawn by Meno (2026-10-10, under way)

Step 5 comes in parts: the trial of typing alone, shown first; the column's text drawn on the canvas, typed through Meno's field (5a); texts' sheets on the page (5b); the movement between the page and the column; colouring; and words on the page typed in place.

**The trial of typing** (its work goes on in 5a, with the fixes the checks on a Mac and on Windows asked for):
- **A text in the column drawn by Meno** with WebGL: each line a picture drawn by the system's own type - Meno's monospaced first, any letter it lacks from the system's - only the lines in view, numbered; the caret, what is selected and what the IME is composing drawn over them. As sharp as the textarea it took the place of, at 100% and at 175%; a log of 5000 lines scrolls as a short file does.
- **Typing through a field kept out of sight**, where the IME's candidates show at the caret, holding the caret's line and two either side, and what is selected, so that a word already written can be converted again.
  - **On a Mac** (WebKit), a textarea, lying just where the drawn lines lie. Composing, its clauses, committing, Escape, and converting again (the kana key twice) were tried with Apple's Japanese input in the built app.
  - **On Windows** (WebView2), an EditContext on the text's own element: through it, the clause being converted is underlined thick, and the candidates follow it. Converting again from within a word, Microsoft's IME may first take away the part before the caret, then put the whole word in again at the caret: Meno takes that as one change of the word (lib/text/field `composingIn`, `withTakenAway`), undone at once, or none where it comes back as it was.
- **The keys are each system's** (lib/text/keys): on a Mac, Option by words, Command to the ends, Control's keys (A, E, B, F, P, N, H, D, K), Home, End and a page moving the view, with Option the caret; on Windows, Ctrl by words, Home and End a line's ends, Ctrl with Home or End the text's, Ctrl with an arrow up or down the view a line. A page on moves the view a page with the caret.
- **As quick to show as the textarea**: an EditContext's change comes in an event outside React's, and was drawn a frame late, 30-40 ms after the textarea's; it is now drawn in the frame after it, whatever event it came in (measured on Windows, 5-23 ms from the key to the frame).
- **What the IME composes kept in view**, its caret where it says, as typing keeps the caret in view: begun scrolled away from the caret, or at the end of a long line.

**5a: the column's text on the canvas.** A text read in the column is drawn by the workspace's one canvas, in the column's pass, as a PDF read there is (*One canvas*): on a white sheet of its own, cut off where the column is, sliding with it. Its HTML half over it is see-through: it takes the pointer - a click puts the caret, two clicks a word, three a line, a drag selects on - the wheel, and holds the field it is typed through. Each text keeps where it was read, and what was selected, while the workspace is open.

**5b: texts' sheets on the page.**
- **A text opened, dropped or made new** lies on the page as a sheet, made an icon, as well as being read in the column: where it was dropped, or, where it would lie over something there, in the free room nearest; opened, near the middle of the view, clear of all that lies there - drawings, sets and steps' cards too (`utils/textsPlace`) -, its name's room as a PDF's icon's. A calculation's output shown from its molecule, and a step's log, have no sheet: their molecule, or their step, is their body.
- **The sheet** shows the text's first lines as they would be printed - Meno's monospaced type at 9 points, a line every 12 - as wide as its longest line among them (at most 80 letters, at least 32), as tall as its first 40 lines (at least 3); its name lies under it, as a PDF's does. Its words scale with the page at every zoom, sharp (troika). Seen from far off - its type under 6 pixels on the screen - the sheet is a picture of its own words, drawn once at the size the sheet has on the screen where its type is 6 pixels (as many device pixels, at most 2048 a side, with smaller copies so that it stays calm as the view zooms; `components/sheetPictures.ts`, `utils/sheetPicture.ts`): the same words in the same place, only smaller, so nothing changes to the eye as its type passes 6 pixels; between 4.5 and 6 pixels the picture fades over the live words as they take over. The picture is made again only as the words, their type or the sheet's size change - never as the view zooms - in idle time, while the view is still and no press is held, and let go of as the sheet leaves the page or the page closes. Until it is made, and while the text is open in the column, the sheet is its live words at every zoom. A line with a letter Meno's monospaced type lacks takes it from IBM Plex Sans JP.
- **Handled as a picture is**: a drag on it moves the view; held still, it is taken hold of, the selection's shade spreading from the pointer, and the drag moves it; a click selects it, Ctrl/Cmd and a click adds it or takes it out; a box or a lasso takes it by its middle; selected, it moves with the selection, and is deleted with it, each as one step. Delete over one deletes it. Fit takes sheets in.
- **An icon at first**, as a PDF is: the sheet made small about its middle, its longer side as long as a PDF's icon is tall (`ICON_HEIGHT`), its name under its middle at the drawing's labels' size. *Show full size* in its menu makes it the sheet; *Minimize to an icon* makes it small again - each one step, the sheet shrinking or growing about its middle as a PDF does (380 ms). An icon is moved, selected, read and deleted as the sheet is.
- **Read in the column** by two clicks, or *Read* in its right-click menu (*Read*, *Show full size* or *Minimize to an icon*, *Delete text*). A text's tab closed in the column leaves its sheet on the page, read there no longer; a text with no sheet goes, as before.
- **Saved** in the workspace: each text's sheet's place (`at`, its top left), whether it is an icon (`icon`) and whether it is read in the column (`reading`).

**Between the page and the column.**
- **Read**, by two clicks, *Read*, or as it is opened or made new, a text's lines rise from its sheet - from its icon, as small as the icon shows them - a white sheet with a soft shadow under it, and go into the column as it opens, growing to its width; the view eases so that the sheet lies beside the column, as a PDF's does. **Closed**, they go back down to the sheet as the column shuts. A tab gone to in the column, the column open already, comes as it did.
- **On the way they move in the page's type** - signed-distance glyphs, as large as the sheet shows them at one end and as the column's at the other - and once settled, the column's own lines, drawn in the system's type, take their place under them as they fade (140 ms). The flight sets off once its lines are laid out, a frame or two after, so as never to be blank.
- **A calculation's output shown from its molecule** (*Show <name>*) rises out of the molecule likewise, coming up as the column's lines made as small as the molecule, and goes back down into it as the column shuts. This holds for any output read as a molecule, opened from outside Meno or brought in by a step: its molecule is the one whose menu showed it. Shown again from another molecule read from the same file, it is that one's.
- **A step's log** (*Show log*) - what the program said as Meno ran it, read as no molecule - rises out of its step's card likewise, and goes back down into it.
- **A text without a sheet keeps what it is the text of** (`of`): its step, or its molecule. Saved in the workspace, a step by its id and a molecule by its place among the molecules, as they are numbered again when it opens. Its body gone - the step or the molecule deleted - it comes into the column and goes with it, as a text with no body does.

**Colouring** (`lib/text/colouring.ts`):
- **A Python script, JSON or XML**, told by its name (`.py`, `.json`, `.xml`), is coloured by Lezer's grammar for it: keywords, strings, numbers, comments, and what a definition names, a JSON object's keys, an XML element's names and attributes. It is parsed as far as the lines shown, 128 KB on at a time, and after an edit from where it changed, the rest of the tree kept: a long file opens and is typed in at once.
- **A calculation's input or output** is coloured by its plugin's grammar for its kind (`grammar` on a kind it knows - one it reads, writes, or only colours, told by its files' names and what its lines begin with: `kinds`, docs/PLUGINS.md): a grammar in Lezer's form, in a file in the plugin's folder, and the tone each of its parts is drawn in, by the name the grammar gives it.
  - The grammar is made into a parser as it is first wanted (`lib/text/grammars.ts`): tried in a worker within 5 s, then made on the page and kept. A grammar asking for code (`@external`, `@context`) is refused, so a plugin gives Meno data alone, and no text can hold the page up: Lezer's tokenizer reads each letter once and its parser never goes back.
  - A *value*, as a grammar's tones say, Meno colours as a number where it is one (a sign, a point, an exponent, a Fortran D's) and leaves as it is where it is not: 6-31G, def2-SVP.
  - Which grammar: a kind a plugin brings is told by what the text holds, as a file is (lib/io/kinds); a kind it writes, or knows besides, by the text's name and, where it says, what one of its first lines begins with (an ORCA input's `!`, `%` or `*`). Of two plugins that bring a kind, the first's grammar. A plugin not added colours nothing.
- **What does not read as its grammar says is marked**: underlined in Meno's attention colour (#cd4560, `COLORS.attention`) - a part read wrongly, or where something is missing, a letter's width. Not on the line the caret is on while the text is typed in, until it is left. An output's grammar takes any text, so nothing in an output is marked.
- **The grammars the plugins Meno knows of bring**, each from the program's own words - its manual, or what it printed in runs made with Meno:
  - **ORCA's input** (the ORCA interface, `.inp`): simple keyword lines, blocks with their options and values and sub-blocks with their own `end`, `%maxcore` with its one value, the geometry and its atoms, a geometry read from a file, comments (ORCA's manual, *General Structure of the Input File* and *Input of Coordinates*). Marked: a block left open - at the next block or geometry - and a geometry with no closing `*`.
  - **Gaussian's input** (the Gaussian interface, `.gjf`, `.com`): Link 0 commands, the route section and its lines on, the title, the charge and multiplicity, the atoms (Cartesian or a Z-matrix), further sections, `--Link1--`, comments (Gaussian's *Input* page). Marked: no route section, and a molecule with no charge and multiplicity line.
  - **Gaussian's output** (the Gaussian interface): *SCF Done:*, the energies with thermal corrections, *Optimization completed.*, *Converged?* as what a reader looks for; *Stationary point found.*, *Normal termination of Gaussian* and a criterion's *YES* as a run gone well; a line from *Warning* on as a warning - as Gaussian 16 printed them.
  - **ORCA's output** (the ORCA interface): *FINAL SINGLE POINT ENERGY*, *SCF CONVERGED AFTER*, the geometry's convergence, the free energy and enthalpy, the frequencies; *THE OPTIMIZATION HAS CONVERGED* and *ORCA TERMINATED NORMALLY* as a run gone well - as ORCA 6.1 printed them; *ORCA finished by error termination* as an error (ORCA's manual, *Troubleshooting*).
  - **xTB's output** (the xTB plugin): *TOTAL ENERGY*, *TOTAL FREE ENERGY*, *HOMO-LUMO GAP*, *SCC energy*; *GEOMETRY OPTIMIZATION CONVERGED* and *normal termination of xtb*; *[WARNING]* lines as warnings; *ERROR STOP* and *Error termination* as errors - as xTB 6.7 printed them.
  - Rules of dashes, equals signs, stars or dots in outputs are grey.
- **Drawn in the column**: each line's parts in their tones, the line drawn whole in each colour and kept to its parts, so that its letters lie just where they would in one. What the IME is composing is drawn uncoloured, as it is. The colours are from the palette the column's look is taken from: red keywords, dark blue strings, blue numbers, options and keys, grey comments, purple definitions and what an output's reader looks for, green XML names and atoms, a deeper green for a run gone well, amber warnings, and Meno's attention colour (#cd4560) for errors.

**Words on the page typed in place** (`components/CaptionTyping2D.tsx`, `utils/wordsEditor.ts`), in place of the field shown over them in HTML:
- **Drawn by Meno as they will be kept**: set as the drawing sets its labels (a formula's counts low, a prefix in italics), in its typeface at its size, broken into lines as wide as they were made where they were given a width, laid as they will lie - so that what is written is what is kept, its lines broken as they will be. Lit round while they are written.
- **The caret, what is selected and what the IME composes** are drawn over them, in the drawing's units: the caret blinking, the selection in Meno's light, what is composed underlined clause by clause. Where each place lies comes from how the words are set (lib/chem/captions `captionPlaces`): before each letter, a formula's count no wider than it is set, each space between words its own place, and spaces at a line's ends hanging off it, a space apart.
- **Typed through the column's field** (TextEditor/typingField, now typing into any text Meno draws, `FieldHost`): an EditContext on Windows, a textarea on a Mac, laid with its caret on the drawn one, in the words' type at the size they are seen, so that the IME's candidates show at the caret.
  - **Drawn in the frame after a change**, as the column's text is: a change through the EditContext came in an event outside React's and was drawn a frame late - 10 ms at 100 Hz, 33 ms over Remote Desktop. Drawn at once, a conversion shows before the clauses the IME gives just after it: those it gave before are kept to what it has now (lib/text/field `clausesWithin`), where the conversion made it shorter.
  - **Checked on Windows** with Microsoft's IME (2026-10-10): composing, its clauses, Enter, Escape, converting again a word selected, the candidates at the caret after the view is zoomed or moved. Shown, the candidates stay where they are while the view moves under them, as the IME keeps them, and come to the caret again as they are next shown.
- **The keys**: an editor's, as in the column - up and down by the lines as they are set, Home and End (Command with the arrows on a Mac) to a set line's ends. Enter keeps the words, Shift+Enter starts another line, Escape lets them go; their own undo while they are written (a run of typing one step), one step for the document once kept.
- **The pointer**: a click among them puts the caret, two select a word, three a line, a drag selects on; the press is theirs - no box begun, no view moved. A press elsewhere keeps them, as before, and does what it does there.

Decided while building it, for the maintainer to confirm:
- **On a Mac the textarea, on Windows the EditContext**: each the one Meno takes the IME through in its system's webview.
- **A Mac's Home, End and Page keys move the view**, the caret staying, as in the Mac's own texts; with Option, a page moves the caret too. Tab moves the keys on, as the textarea did.
- **A sheet's size** (above), and its top left where it lies, so that a text growing at its end grows down.
- **A text's icon is its sheet made small**, not a page's shape: its longer side as long as a PDF's icon is tall, so that a few lines make a wide, low icon and a long log a tall one, as their sheets are.
- **Closing a text's tab leaves its sheet on the page**; deleting the sheet takes the text out of the workspace.
- **Colours in the column only.** A sheet on the page shows its lines as they would be printed, in black; a text rising from it takes its colours as the column's lines take its place.
- **A plugin's grammar, not patterns** (the maintainer, 2026-10-10, from a sketch of an ORCA input and a Gaussian output coloured part by part): a grammar is data that Meno makes into tables, which no text can hold up as a pattern could, and it reads an input's structure - so that what does not read as it should can be marked (the maintainer: very good). Regular expressions are still taken from no plugin (docs/FILE-IO.md, *Marks are data*).
- **Errors and landmarks only where a program's own words say them.** Gaussian's error line was found neither in Gaussian's own pages nor in what it printed here, so Gaussian's output marks its warnings, not its errors, for now.
- **The colours**, from the palette the column's look is taken from, as GitHub colours code, with purple for what an output's reader looks for and green for a run gone well (the maintainer agreed to both).
- **A letter no typeface of Meno's has - an emoji - is a white square on the page** (labels, words on the page, sheets, names), measured as one, the rest of its text drawn as ever. The window reaches no network, so the page has no typeface for it. The column draws it in the system's type, as it is. Drawing it on the page will come with a typeface fetched with leave (the maintainer, 2026-10-10: later): a purpose of its own asked about once, as Python's download is, the app fetching the typeface and keeping it, the window drawing from it - the window itself reaching nothing still (docs/ARCHITECTURE.md, *The network*). One letter at a time in one colour, as troika draws. Arabic and Hebrew letters are white squares on the page too: no typeface for them is planned (the maintainer, 2026-10-13); only emoji is to come with the typeface fetched with leave.
- **troika changed where it is installed** (`scripts/patch-troika.mjs`, after every install; the maintainer chose it): it applies kerning and marks alone, and takes each letter from the first font that has it, as a browser does.
- **Lenient grammars.** A text written as its program reads it should never be marked: an ORCA block's `end` closes the block on the line it opens, and a sub-block's on its own line; a value block (`%maxcore`) is told by its name; Gaussian's route may go on over lines. What a grammar cannot tell without a program's list of keywords is not marked: a missing blank line after Gaussian's route section reads as more of the route.

Not yet, and where it comes:
- **Copying and pasting sheets**, and turning them with the selection's handle: built 2026-10-11 (*With the rest of the page*, below).
- **A step's card lies over the canvas**, in HTML, as all a workflow's cards do: a log's lines come out from under its step's card, and pass under the other cards on their way, as a PDF's page does.
- **More grammars**: a language Lezer has a grammar for is a line here and its few tens of kilobytes; Python, JSON and XML for now, as the specification lists.

### Markdown read formatted (2026-10-10)

Built, as *Markdown*, above, says:
- **Read**: `lib/text/markdown.ts` reads a text into blocks and runs, each rule citing its section of CommonMark 0.31.2 or GFM 0.29; `TextEditor/markdownLayout.ts` lays them out at a width, in rows, each a line of words and what is drawn under and round it; `TextEditor/markdownReader.ts` holds where it is read and what is selected, in its words read as one text.
- **In the column**: `components/MarkdownText.tsx` draws each row in view as a picture drawn by the canvas in IBM Plex (`TextEditor/markdownPictures.ts`), its HTML half `TextEditor/MarkdownBody.tsx` taking the wheel, the pointer and the keys.
- **On the page**: a Markdown text's sheet (`utils/textSheets`) shows its first rows laid out as a sheet is wide (`components/MarkdownRows.tsx`), in troika's type: IBM Plex Sans and Mono, a strong part thickened by an outline of its own colour and an emphasised one slanted, each stretched to the width its own face sets it at - the page's type has one face of each. Far off, it is a picture of its own words, as a sheet of lines is.
- **On the way between them**: rising, its sheet's rows fade, and the column's come up in their place, both growing with it (`MarkdownFlight` in `components/TextFlight.tsx`); going back down, the other way.
- **Its source**: *Source* in the column's header switches a Markdown text between read and written (`TextEditor/columnText.ts`, not saved: a Markdown text opens formatted); the source coloured by Lezer's Markdown grammar, its code by Python's, JSON's or XML's (`lib/text/colouring.ts`).

Decided while building it, for the maintainer to confirm:
- **The look is GitHub's**, as the column's colours already are: body 15 pixels on 24, headings 2 to 0.85 times it, code 13 pixels, lists 30 pixels in.
- **A sheet is as wide as 80 letters of a sheet's type**, about six inches, as a page's text is; its rows' type as much smaller than the column's as the sheet's monospaced type is.
- **A sheet's code is black**, as a sheet's lines are; the column colours it.
- **Selected words copy as they read**, not as they are written; the source is there to copy the marks.
- **The source shown is not saved**: a Markdown text opens formatted.
- **Rising to the column, the sheet's rows fade before the column's come**, the two laid out at different widths: shown at once, both together read as a blur.
- **A link's row names the heading it goes to** (*Go to “Results”*), as a PDF's names its page, so the reader knows where it leads before choosing it; a name past 40 letters is cut, the whole of it the row's tip, so that a long heading does not widen the menu. Back does not return from a heading gone to, as it does in a PDF: a Markdown text never had it, and the text can be moved back by the wheel.

Not yet, and where it comes:
- **Editing in the formatted text** (the maintainer chose read formatted, written in the source).
- **Pictures in a Markdown text**, and links to other texts: Meno does not keep where a text was opened from, and reaches no network.
- **A letter no typeface of Meno's has on a sheet** - a superscript minus, as in mol⁻¹ - is a white square there, as on any sheet; the column draws it in the system's type.
- **Math** (`$...$`), footnotes and other extensions GitHub draws, outside GFM 0.29, are shown as written.
- **Searching a text** (Cmd/Ctrl+F looks in PDFs).

### With the rest of the page (2026-10-11)

Built (the maintainer's choice of the *Not yet* items):
- **A PDF is selected as a picture is.** A click on it selects it alone - on a link too; Ctrl/Cmd and a click adds it to the selection or takes it out, on a link too (a link is followed from its right-click menu alone, *Links*); a box or a lasso takes it by the middle of what it covers; *Select all* takes it. A PDF spread is selected whole by a click on its name, its pages with it; a click on a page of it selects that page alone (*Pages placed one by one*, below). Selected, it is framed in the selection's colour, round each of its pages where they are spread.
- **Selected, it goes with the rest.** A drag on it moves the whole selection - the view no longer - and a press held still on it takes it hold of, as on any PDF; a drag with the select key still selects its words or draws a box. Delete, Cut, Copy and Paste take it with the rest, each as one step. The selection's handle carries it round, upright, by its place. Selecting words in a PDF, or drawing a box on one, lets the PDFs selected go, and selecting a PDF lets them go: one selection.
- **Copied**, a PDF goes in Meno's record by its file's SHA-256, as it lies - full size or an icon, spread, its pages' own places - but not where it was read; it is pasted from Meno's cache, where every PDF opened is kept, in any tab. Export is not offered for PDFs and texts' sheets alone, which it does not write.
- **Texts' sheets too**: copied and pasted with the selection - each text whole, a sheet of its own where it is pasted, as large in print as it was, in a drawing style of another bond length too, and not read in the column; a sheet alone also goes to other programs as its words - and carried round by the selection's handle, upright.
- **Files copied in the Finder or Explorer are pasted** as they would be dropped where the paste goes: PDFs, pictures, texts, workspaces and structures' files (`clipboard_file_names`, `clipboard_file`: the app reads the files the clipboard holds - the Finder's file URLs, Explorer's list of files - and the page names no path).
- **A JPEG on the clipboard**, as a browser copies a photograph, is pasted as a picture, kept as it is (`public.jpeg` on a Mac, `JFIF` on Windows).
- **A stack moved by an undo or a redo glides there** (320 ms), as pages spread do; one dragged, or moved with the selection, follows the pointer.

Decided while building it, for the maintainer to confirm:
- **A click on a full-size PDF selects it** (the maintainer), on a link too: the link is followed from its right-click menu alone.
- **A PDF spread is selected whole** (the maintainer), by a click on its name, a box, a lasso or a long press anywhere on it; a click on a page selects that page.
- **Selected, a drag moves the selection** at once, as for a picture; a press held still keeps its meaning, and so does the select key.

Not yet, and where it comes:
- **A PDF copied to another program** goes as nothing yet; its file could go, as the Finder copies one.

### Pages placed one by one (2026-10-10)

Built:
- **A page spread is selected alone, and moved.** A click on a page spread selects it alone, framed in the selection's colour - the rest of the selection let go, as anything selected lets a page go; a click on it again does nothing more. A drag on it then moves it to a place of its own, as one step, lined up as it goes with what is near - the PDF's other pages each, and the rest of the page - and the arrow keys move it as they move any selection. It then lies over the other pages; of those put in places of their own, the last put there lies on top. A drag on a page not selected moves the view; a long press anywhere on the PDF, its name or a page, takes it hold of whole, and all its pages move together.
- **Delete, on a page selected, puts it back in its row** - nothing is deleted - as one step; on one in its row already, it does nothing. Copy and Cut put its whole PDF on the clipboard, and Cut takes the whole PDF off the page - its pages placed one by one and the writing on them with it - as one step; one undo brings it back as it was. The menu counts it as one PDF. A box or a lasso takes the PDF, never a page. The page selected is let go as its PDF is gathered, made an icon or taken away.
- **Where each lies is kept from the PDF's place** (`placed` in `workspace.json`'s `pdfs`: each page's middle from where the PDF lies, in the order they were put there), so the pages go with the PDF wherever it is moved. A page in a place of its own leaves its place in its row empty; the others keep theirs.
- **Gathered, they go back to the stack's own place**, as before, and their places are kept: spread again, each page goes back to where it was put. *Put pages in rows*, in the PDF's menu while some lie in places of their own, puts them all back in their rows, as one step.
- **A page in a place of its own shows its number under it** (*3 / 12*), as small on the screen as the PDF's name, which stays under the pages left in their rows - under the first page, where none is left there.
- **The light, hovered or taken hold of, lies round each page**, not round all of them, since they may lie far apart.
- **They glide.** Put back in their rows, or moved by an undo or a redo, the pages glide to where they now lie (320 ms), lying over one another as they did until they are there, a page's number fading as it leaves its own place or comes to one; the one being dragged follows the pointer, on top.

Decided while building it, for the maintainer to confirm:
- **A page is selected by a click and moved by a drag** (the maintainer), as a thing on the page is; a long press takes the whole PDF. Its words are selected, and a box drawn, with the select key. (Before, a page was taken hold of alone by a long press on its rim.)
- **The number under a page is *3 / 12***, as the column's page number reads.

Not yet, and where it comes:
- **A stack moved by an undo still jumped** there, as before; only pages spread glided. Done since (*With the rest of the page*, above).
- **Selecting PDFs, or pages, with others**, to be moved, copied or deleted together: done since for PDFs, whole (*With the rest of the page*, above).

## Stage 5: figures read as structures

A figure in a paper is most often a structure, and a chemist who reads it
wants it as a structure: to look at in 3D, to calculate, to change. Meno
reads it and draws it beside where it came from, tied to it atom by atom,
for the chemist to check and put right (WORKSPACE.md, *Stages*, 5).

Two kinds of figure, read two ways:
- **A figure drawn with lines and letters** - as drawing programs export
  them, and as most journals print them - is read from what it is drawn
  with: PDFium gives its paths and its letters, and Meno reads those as
  bonds and labels. Nothing is guessed from a picture of it, and no model
  is needed: it is Meno's own, built in (part A, below).
- **A figure that is a picture** - a scanned page, a screenshot, a bitmap
  a journal printed - is read by a model that has learnt structures from
  pictures, as a plugin, its weights fetched with the chemist's consent
  (part B, below).

### Decided by the maintainer (2026-10-11)

1. **The structure keeps the figure's shape**: its atoms where the figure
   has them, its bonds as long as Meno draws a bond and drawn in Meno's
   style. Clean-up is there to lay it out as Meno would.
2. **Read from a box drawn on a PDF's page, the structure is put beside
   the PDF**, tied to where on the page each atom was drawn. Read from a
   picture cut out of a PDF, it is put beside the picture, tied the same
   way - the picture keeps where it came from.
3. **What Meno is unsure of is marked**, as a stereocentre the drawing
   shows only by luck is (LAYOUT-2D.md): a dashed ring, saying what is
   unsure while the pointer is on it. A mark goes once that atom or bond
   is changed.
4. **Structures first.** A reaction scheme's arrows, plus signs,
   conditions and compound numbers, and letters drawn as outlines, come
   after (both built, below).
5. **Two plugins read pictures, each standing alone** - MolScribe and
   MolNexTR - and the chemist chooses which, as any role's plugin is
   chosen. Meno does not read a picture with both to see whether they
   agree.
6. **What a plugin is unsure of is marked without a number**: unclear in
   the picture, no more.
7. **A figure in a PDF that is a picture is read by the chosen plugin**
   from the same *Read as structure*, without being asked again.
   (Since 2026-11-18 Meno reads a picture itself first, traced, and offers
   the chosen plugin by name only where it reads nothing: *A picture
   traced*.)

### Coordinates in a PDF (built 2026-10-15)

*3D structures* is in the PDF's menu where words are selected on it, or a
box is drawn on it: the coordinates in them - a paper's supporting
information - read where each word lies, a page's two columns one after
the other and its running heads and feet left out, and shown as the
structures they hold before any is placed in 3D (docs/FILE-IO.md,
*Coordinates in a text*). Where there are none, it says so.

### A figure read (part A, built 2026-10-11)

*Read as structure* is in the PDF's menu when a box is drawn on it (a click
in a figure in the column draws the figure's box, a drag with the select
key one on the stack), and in a picture's menu when it was cut out of a PDF this
workspace holds. What it reads is put on the page beside the PDF or the
picture, to the right, clear of all there is on the page - structures,
words, arrows and signs, pictures, PDFs, sheets, shapes, molecules in 3D,
a workflow's sets and cards - as what Open puts down is (`pageBoxes`), its
own labels and words measured as far as they are set; the view eases to
it where it lies out of view.

**What is read** (`pdf_figure`; `lib/figure`):
- **What the figure is drawn with**: within the box, each path's steps -
  lines and curves - filled or stroked and how thick; each letter with
  its box, where its line starts and its size; through a form, a figure
  a journal placed whole, under the matrices that placed it.
- **Which way its words read**: each letter's line, as the page is shown.
  A figure whose words read down the page or up it - a scheme printed
  sideways, a page turned a quarter - is turned by that quarter and read
  upright. Its structure is drawn upright, and each atom is tied to where
  it lies on the page as shown.
- **Lines drawn again**: a short line lying on a longer one, along it and
  within it - a joint drawn as short pieces along the bonds meeting
  there, as RDKit draws one - is that line's, and left out before
  anything is measured (a piece only a few widths long need only lie
  within the line: its ends, written to a hundredth of a point, may turn
  it a few degrees). A line drawn in two colours - a bond black to
  its middle and its atom's colour on, as RDKit draws one by default -
  is one line: two lines of different colours, end to end along one
  way, with nothing else ending where they meet (a double bond's other
  line, side by side, its colour changing there too, is nothing else) -
  once: a line so joined is a bond whole, and an sp carbon's single bond
  going straight on into its triple bond's middle line is another. The two
  are about as wide, the one no more than twice the other: a bond's line on
  a band of colour across the figure, its end within the band's width of
  the band's, was taken for the band's other half, and a nitrile's methyl
  was lost with nothing said. So is a wedge drawn in
  two colours: a filled four-cornered shape of another colour going on
  from its wide end, the same way and wider, is its wide half. A wedge
  drawn with thick lines ends as wide as a line, near half its wide end: a
  filled shape of four to six corners, one edge as long as the figure's
  lines are wide, widening from it to near twice as wide or more, is a
  wedge, where its shape alone would not tell it from a bar. A wedge
  filled and then stroked round - as RDKit draws one, its outline a path
  of its own in the PDF - has its edges as its own: a line from one of
  its corners to another is no bond. A short line with both its ends by
  one corner is no edge, and is kept: a wedge's wide end drawn into the
  bonds it meets has a corner carried out along a hashed bond's line,
  and the hash's line beside that corner stays the hash's. A line drawn
  down a wedge is the wedge's own as well,
  within it - or reaching up to a tenth of its length past where its tip
  is taken to be, to the point a narrow end may come to - at least half
  as long: its middle line, under the fill or
  over it, as some programs draw one; else it is read as a second bond
  beside the wedge, to an atom of its own at the wide end.
- **Traces, and too much drawn**: a chart's or a spectrum's trace is no
  structure's and is left out before anything is read - an open line of
  more than a hundred corners; a path of more than 150 lines, most of them
  under 0.6 points long or four in five of them running one way (a
  spectrum's sticks up from its baseline), or of more than a thousand under
  1.5 points; however the path is split into parts. A ring's circle drawn
  as many short lines is closed and kept, and hashes drawn in one path are
  too few. A structure drawn in a spectrum's corner is read as ever. A
  figure still of more than 5,000 lines - a chart or a spectrum drawn a
  dot or a stick at a time, each a path of its own - is read as nothing:
  "This looks like a chart or a spectrum", at once, rather than holding
  Meno up for minutes (no structure has so many; a scheme page of many
  has a thousand or so). The passes that look at every line against the
  others look only at those near it, on a grid, so that a figure of many
  thousands of lines is read in time.
- **A chart in a figure** (`withoutCharts`, lib/figure/charts): its lines
  are no bonds, and are taken out before the figure's bond is measured, so
  that a plot of many short lines does not say how long a bond is. Its axes
  are a level and an upright line meeting at an end, with three ticks or
  more along one of them or three numbers or more outside it; with neither,
  both longer than any line between them and nothing meeting their other
  ends - a frame's side, a table's rule and a ring's bond do meet another.
  What is drawn between them goes too: plots, bars, the marks of points,
  grid lines, error bars. What is drawn there as a structure is stays and
  is read: lines with a double bond's second line beside one, a wedge or a
  label at an end, a ring of sides alike that stands on no axis, a chain
  bent evenly. It is said ("A chart is drawn there: its lines are read as
  no bonds."), beside the structure read or, there being none, as the
  reason. A chart in a plain frame, or with no axes, is not told from a
  chain: its line is read as one, and marked (*Marked as unsure*).
- **A curve or a circle drawn in pieces** (`withCurves`, lib/figure/charts;
  `withRounds`, lib/figure/rounds): an open run of twelve lines or more,
  each turning a little from the last, is a curve; and eight lines or arcs
  or more, closed, turning evenly all the way round, their sides under six
  tenths of the figure's bond - or twenty-four or more under eight tenths,
  or with no structure to say how long a bond is -, in one path or a path
  each, in dashes, or with a side or two hidden under a bond's end, are a
  circle. So is a round band filled between its two edges. Neither is a
  chain or a ring of atoms. The small filled pieces that round off a
  circle's joints go with it. But a round with such a piece at most of its
  corners and no structure beside it is drawn bond by bond: a ring of
  atoms, however many, and said to be perhaps a circle. And a round of
  lines with a letter in most of its gaps, cut back to its labels, is a
  ring of atoms wherever it stands: a crown ether, a cyclic peptide.
- **How long its bonds are drawn**: the length most of its lines that
  meet another share; a ring's inner lines and a hash's strokes, which
  meet none, do not count, nor a line shorter than its letters are tall,
  nor one more than six times as long as its labels' letters would have a
  bond (the capitals by a line's end; a caption's letters, set larger or
  smaller, are not taken, unless no letter lies by a line's end). Where no
  line meets another and no wedge is drawn - a molecule with every atom
  written, each bond cut short at both ends - the lines are measured on to
  the middles of the letters they end at, but not where a number alone
  stands by a line's end, a chart's by its tick. The
  small filled pieces that round off a joint are no wedges and do not
  count (`jointPieces`): each lies where two lines end, is at most twice as
  long as those are wide and as it is wide itself (a sliver, as at a corner
  nearly straight, is shorter than 0.6 of the lines' width), and a drawing
  has them at two joints or more, or slimmer ones at five or more. A ring
  of seven or more drawn alone, a
  smaller one drawn flat, and a chain with narrow corners have more of them
  than bonds: a ring of seven came out as seven propanes, a chain as no
  structure. A wedge with a thick line's end beside it - a bar, a band, a
  highlight, a frame's corner - counts as the bond it is, and so do two
  wedges with a bent bar beside each; not so a stub of a wedge, no longer
  than twice its width, with a bent bar beside it in a drawing that has such
  pieces at its other joints.
  Of the lines that meet, those meeting another other than square count,
  where any do: where every line meets the others square - a frame, a
  graph's axes - and no wedge is drawn, no structure is drawn, and none
  is read. A cyclobutane drawn alone, a square, and a schematic box (rings
  drawn edge-on as rectangles) are read as no structure so too. A table's
  lines are no bonds, wherever in the figure it stands: level and upright
  lines bounding cells - two level lines over each other's stretch, two
  upright between them from one to the other - where two cells or more
  share a side, as a table's rows and columns do, and short level or
  upright lines set within those cells, its dashes; a structure beside it
  is read as ever. A ring is never drawn so; a Fischer projection's
  crossing lines make no cells. Its words - those in a cell that holds no
  part of a structure nor of an arrow, a data table's cell - are the
  table's, not the scheme's, and are not put on the page with the
  structure. Words outside its cells (its caption, a footnote) and an
  arrow's words come through as ever, and a cell holding a structure or an
  arrow is a panel framing part of the scheme, whose words are kept.
  Where every line is drawn short between labels - a metal's bonds, Pt to
  N and Cl - each is measured on to the middles of the letters it is cut
  short of. Where more than half of the lines of the length found are cut
  short at a label - a chain of amides, a sugar - that length is a cut
  bond's, and the bond is taken from the lines that run from corner to
  corner, two at the least and none over 2.2 times as long: measured by
  its cut lines, a structure's whole bonds came out too long to be one
  bond, and a carbon more was read.
- **Bonds**:
  - a line stroked, or a thin box filled, is a single bond, and a line
    much thicker than the rest - at least 1.8 times: a perspective drawing's
    near edge is a little over twice - a bold one - but not one more than two
    and a half bonds long that meets others only square, or none: a frame's
    side, a graph's axis, a page's rule. A bold line is a bond drawn thick,
    toward the viewer (2026-11-13) - from a stereocentre to an end group, or
    to an atom that is no place for a stereocentre, a
    single one read as the solid wedge it stands for (*A hashed or bold
    line read*, EDITOR-2D.md; since 2026-12-03): single, or double where a thin line,
    shorter than it (under 0.85 of its length), runs inside it within the
    usual double-bond spacing - the double bond kept bold; never one line of
    three, and never joined by a thin line as long as it, whatever its spacing,
    as a chair's back bond beside its front one is not. A line lying along
    another - the same middle line, within a sixteenth of a bond, within its
    stretch: the hairline a program draws along a bold bar - is that line, never
    a second line of a multiple bond. (Read as a triple bond, a near edge's double
    bond was an alkene lost to a carbon with five bonds.);
  - lines side by side - the second may be short, from three twentieths
    of a bond, where it lies alongside the first within its stretch - a fifth of a bond or so apart and alongside each
    other for most of the shorter (seven tenths: a cube's parallel edges,
    drawn in perspective half past each other, are none), are a double or a
    triple bond, its ends taken to an atom within a quarter of a bond
    where its lines run a little past it or stop short of it (not an end
    inside a label's box: that is the label's) - its ends the longer line's where one is longer, as a
    ring's second line is drawn inside it (but where the two end together at one end and the longer runs on alone past
    the other, to nothing, while the shorter ends there by other lines, that end is the shorter's), else the middle line's;
  - a filled wedge is a bond in front, narrow at its stereocentre - its
    narrow end a point, rounded, cut flat a line's width across, or
    capped with a short point its sides are cut in to (its width there
    measured nearer its end, where the point narrows it; and, its sides
    running in only to near half its wide end, filling up to three
    quarters of its narrowest box - a bar, more, is a line), and
    its wide end cut slanting along the bond it meets however far; one
    under three tenths of a bond long only where its wide end points
    into a label (a stereocentre's H set close, the wedge cut back at it),
    and one cut back so far it is wider than long - three corners, two
    sides from its tip as long, its wide end longer - narrow at that tip,
    or, its three sides near as long, at the one corner a line ends at;
  - a chain or a ring of bonds drawn as ONE filled outline - the thin polygon
    a program leaves where it draws a chain's lines joined, its corners mitred
    or rounded, a ring as its outer outline and its inner one the other way
    round - is read as the bars it is made of (`barsOfOutline`, lib/figure/drawn):
    each bond's two long edges, a line's width apart (a tenth of their length at
    the most), running opposite ways and over each other for most of the
    shorter, are one bar, its ends where it meets the next bar's line (a
    mitred corner's two points brought back to the one corner). A polygon is a
    chain only of two bars or more that meet at corners, one fewer than they are
    (a ring as many), and whose bars fill it; which chains are the drawing's
    bonds is then told by the drawing's own bond (that of the lines it has
    besides or that of its bars, whichever has the more of that length: a
    drawing's bonds are most of what it is drawn with - `barBond`,
    `outlineChains`, lib/figure/read; the scheme reader tells them before it
    reads anything of them, and the figure's own bond, for all else, is that of
    what is drawn besides its chains, whether they are kept or not - but where
    chains are kept, only of its lines joined at both ends, each end within
    0.15 of the bars' bond of another line's at an angle of 15 degrees or more,
    and the bars' bond where their bars are four times as many as those lines
    of theirs (2026-11-18: an outline drawing's own lines are its wedges and
    its bonds cut short at labels, a C=O to its O, each with an end free, and
    taken alone a drawing in its own box read short; the joined lines beside
    a drawing in outlines may be a chart's, at twice its bond - `bondOf`)): a chain 1.3 bonds across at the least (two bonds at a right angle are 1.4), or
    1.1 where one of its bars is a whole bond (0.85 to 1.15 bonds) - a chain whose end bars are cut short where its labels are set, as a dioxolane's
    O-CH2-CH2-O is, 1.2 to 1.3 across - every bar
    from 0.45 to 1.9 bonds long. A chart's line (bars several bonds long), a
    speck, a letter's stems (under 1.3 bonds across, and none of them a whole bond, or under 1.1), a frame, an arrow
    of one polygon, a big letter's stems (they meet at no corner) are none, and
    the polygon is read as it was before;
  - short strokes side by side across a line, evenly spaced - a
    twenty-fifth of a bond apart or more, or two and a half of their
    widths where a long bond's many lines are set close - are a bond
    behind, narrow where its lines are shortest - lines all of one length
    a hashed line, no end narrow, read by the reader's one rule for a
    hashed line (*A hashed or bold line read*, EDITOR-2D.md; since 2026-11-19) (its lines, not the joints
    of the bonds at its ends, drawn as dots or thinner pieces; the first
    of its own lines may be a dot: a small filled shape, or a line next to
    nothing long whose round ends make it one, as Meno's own style draws
    it) - one of them at least a line of some width: dots alone are a
    joint's. A line drawn as a filled round-capped mark, a stadium, or a dot
    drawn so is one too, where it is thin (under 0.16 of a bond across) and
    shorter than 0.3 of a bond (2026-11-13: a label's hashed bond of three such
    marks was not read, and the label with it). Its
    lines all go one way, so two hashes meeting at an atom, joined there
    through its joints' dots, are two; its lines are of one thickness, so a
    piece over three times as thick as most of them - of a thick curve drawn
    in short lines past the atom - is none of them; and a hash's narrow end
    set off from its atom, its first line taken as a joint's or stopping
    short, is carried on to the bond end it points at, under half a bond on -
    such a hash may be two lines; and so may one between an atom and a label
    that reads (an OH, an NH2; an H's may be one line), cut back at the
    label, and one bar of a thick hash is still a line across it. Where
    there is room for one line only, square across the way from the atom to
    such a label and centred on it, it is that hash, and the bond says so
    ("Only one line is drawn across its way: read as a hashed bond."); the
    two lines of an = set between an atom and the words under it, the first
    well off the atom, are none. Two hashes drawn end to end at an atom,
    the one's wide end where the next one's narrow end starts, their lines
    near enough one way to be taken together, are two as well: a hash longer
    than 1.4 bonds is cut where its lines, growing toward one end, fall
    under three fifths of the one before at once, and each piece is read as
    a hash of its own (2026-11-26: such a pair in a cage was read as one
    hash through its carbon, the ring at that carbon lost, with nothing
    said); a long hash with no such fall is read as it is. Where the two go
    off at an angle, the dot the second starts from goes with its lines: a
    hash has its dots at its narrow end, never past its wide one. A hash
    to an H, or to another label, cut by a wedge or a bond in front of it
    is one bond to the label: its part before the cut, under three quarters
    of a bond long, ends at no carbon. So is any hash cut round a bond in
    front of it one hash, with an atom at each end alone: its lines on both
    sides of a gap of up to 0.65 of a bond, a bond passing between them, are
    taken together where there are three at the least, their middles lie on
    one way at even steps with those in the gap left out, and their lengths
    grow evenly all along - two hashes whose wide ends face each other
    across a bond stay two. And one short line by a corner with the filled
    pieces that round the corner off is no hash where the line runs on to
    that corner under a bond in front: it is the bond's. A disc
    over a line's end, up to 1.3 of the line's width across - a joint, or a
    round end, as many programs write one - is part of the line: taken for
    a hash's first line, it made a carbon more. In a picture, a
    hash's widest line, where it meets the bonds at its atom, may be traced
    cut short; an end line shorter than the line inside it by more than a
    line's width, where the lines grow toward that end, is taken as cut, and
    the line inside it tells that end's width, so the narrow end is still read;
  - a curve that goes to and fro along a line is a wavy bond, drawn as one
    path or piece by piece: twelve lines or more one after another, each
    from where the last ended, none longer than it is wide, are one curve
    (`lib/figure/waves`), and are taken so before any of them is left out
    as lying on another line. A bow turns once and an S twice: neither is
    one, unless a single step of it crosses from side to side;
  - a wedge broken where another bond passes in front of it is one wedge
    (`lib/figure/brokenWedge`): its narrow piece, and past a gap of nine
    twentieths of a bond at most a filled shape on the same line, no
    narrower where it goes on and wider at its far end, that other bond
    crossing the gap. With no bond there the two are left apart;
  - a bond broken where another passes in front of it - a line, or a wedge
    (a perspective drawing's near edge is often one) - a bridge's, a
    cage's back edge, a double bond's two lines - is joined again, however
    short one of its pieces, and its pieces are never a hash's lines; its
    gap may be near half a bond (nine twentieths), as a figure with many
    labels, more of its lines cut short of them than drawn whole, has its
    bonds read shorter than they are. Only a line that passes across the
    gap breaks it: a line that only ends at one of its ends (within a tenth
    of a bond, a joint's lines meeting there) meets a bond at an atom and
    passes across nothing (2026-11-26: in a picture, a bond ending where a
    double bond ends was carried on into a hash's bar lying on its line,
    a carbon too many, with nothing said); a line that does pass across
    still breaks it where a third line ends beside the gap. Where two lines
    side by side, a double bond's, and no third, pass across, the gap may
    be three quarters of a bond, the whole no longer than one and three
    quarters (else the broken bond was lost, and two hydrogens
    more were read); and a plain line cut short right at its atom, a bond
    passing in front of it there, is carried on along its own line to the
    atom, a piece as short as 0.15 of a bond too where its other end comes
    to a label. A bond behind two others is in three pieces, a cage's back edge
    behind both methyls of its bridge: joined at each gap, and no row of
    dashes. A short piece's way is told no better than a fiftieth of a
    bond at its ends, so pieces are on one line where their ends at the
    gap lie on the line from the one's far end to the other's;
  - a bond led through the corner of a label's letters to the next label,
    which it points at, goes to that one where the first has as many bonds
    as it takes without it; a wedge's or a hash's wide end that points at
    an H alone, with another bond's end by it that points at another label,
    meets it at no carbon: each goes to its own;
  - a label and an H set close by it, OHH or HOH, with a wedge or a hash
    that comes to the H at its end and another bond to the element, are two
    atoms: a stereocentre's H by an OH. A plain bond's end there says
    nothing, and the letters stay one label;
  - a wedge's wide end cut slantwise along the bond it meets, two wedges
    at a bridge's carbon, has its middle off its atom, up to two fifths of
    a bond: it comes to the nearest line's end that lies in the wedge
    itself, where no bond's end is by it;
  - a ring with a circle drawn in it is given its double bonds, as an
    aromatic ring is, the circle one curve, lines, dashes or a filled band;
    a circle too small to be that one, or a dot in the ring, is not read,
    and the ring's bonds say so;
  - no line drawn wider than 1.2 times the figure's usual letter size -
    a band: a table's shaded row, drawn as wide lines end to end, half as
    tall again as its letters - since a bond is drawn thinner than its
    labels' letters are tall, a bold one a third of them, and a highlight
    laid along a bond about as wide as them, which may be the bond's only
    line, is kept (2026-11-20; a table's shaded row was read as a straight
    chain of carbons, its headings that chain's compounds' numbers);
  - no wide line - four times as wide as the figure's thinnest, or more -
    that is laid behind a bond as a highlight (`withoutHighlights`): along
    its middle, over half its length, the bond's own ink in another colour,
    a thin line or a wedge, or a hashed bond's lines across it. It hid the
    first lines of a hashed bond at its end, and the bond's carbon was lost
    with nothing said. A highlight in pieces end to end, as wide as each
    other and in one line - a bond's two halves in its atoms' colours - is
    one, measured whole: under the half at a label the bond stops short,
    and that half was read as a bond and the label lost. A bold bond's own
    middle line is of the bond's colour, and the bond stays bold; and a
    line that meets at its end another as wide, of its colour, with no
    bond's ink on it - a frame's side that lies along a bond by chance - is
    kept as a line;
  - a line that lies along another is that one drawn again only where it is
    no more than twice as wide: under a wider bar the bonds are kept, which
    it hides (`drawnOver`). They were left out as drawn again, and a ring's
    side or a hashed bond's lines were lost with nothing said;
  - no filled area behind a structure, a coloured ground, which is read as
    one wide line: another colour than what is drawn on it, three lines,
    wedges or pieces and more lying wholly on it, and none that crosses
    its edge (`withoutGrounds`);
  - no line more than six bonds long - a table's rule, a graph's axis, a
    frame round part of the figure - nor a short line or dash between two
    words of a line of text, a caption's "3aa, R = H, 73%": the line goes
    on past both, a word that reads as no label on each side within a
    space and a comma (a row of labels, HO-P-O-P, is a chain); nor the = after a
    variable's name - R, R', R1, Ar - in an R' = OH under a structure: two
    level lines, each under six tenths of a letter long, a space from each
    word; it says what R' is, never a double bond to it;
  - nor a short level line set at the side of a word that reads as no
    label, all but touching it (three tenths of a letter at most), at the
    word's height and no longer than six tenths of a letter: a hyphen, in a
    trans-TS1, a t-BuOOH, a cis-II whose numeral is drawn as lines;
  - nor an upright line by a letter of a line of text, standing on that
    letter's baseline, as tall as its capitals (0.55 to 0.85 of its size)
    and within six tenths of a letter of it: an I drawn as a line, the I of
    an I2 written under a label over it;
  - a short dash between two labels - two words, not one word's ends - as between S and O in a sulfonyl, is
    a bond between them, two side by side a double one, three a triple
    one (N≡N+) - never a hash, however evenly they are set (but a short
    line side by side with another that runs to no label is a hash's: its
    widest line by an H set close, the hash two lines and the dots at its
    narrow end), where both words read as labels and the dash is not at
    their foot (a comma between two words side by side, a "Cs2CO3,
    acetone", lies a quarter of a letter or more under their middle, as
    a bond between labels never does; a colon by a word that reads as no
    label, a yield's "8: 40%", is the text's too); and so is a
    short line from a joint of bonds to a label stacked tall - an NH with
    its H over its N - cut back short of its H;
  - a short line, a sixth of a bond long or more, running straight out
    of a label to nothing - no line's end and no other word by its far
    end - is a bond to a methyl: an N-methyl in a bridge squeezed short
    and cut back at its N;
  - a line more than three twentieths of a bond long, from a joint - another
    bond's end, a wedge's or a hash's, at its own - into a label, is that
    label's bond: one cut back at the label further than most.
- **Letters drawn as outlines** - a figure whose labels were turned into
  filled shapes, as some journals print them - are read from their shapes:
  each shape as tall as a letter beside the bonds (its holes and an i's
  dot with it, an upright bar as thick as a stem beside it or touching no
  bond, a short level bar set high beside a letter a minus) is laid on a
  grid and matched against the letters as the system's own typefaces draw
  them - a sans serif and a serif, drawn by the window when first wanted:
  no letter's shape is carried in Meno. A word drawn as one shape, all
  its letters one path (Boc, MeO), is read letter by letter, each sized on
  its own. A letter whose small form is its capital made smaller (c C,
  o O, s S, v V, w W, x X, z Z) is told by the capitals beside it on its
  line, or, between letters of its kind alone (the s of a BuOsC), by those
  one letter further: as tall as they, a capital; well under, small (not by
  those further off where the letter nearest it stands off its line: a
  count between an H and a C is no small z) - and one set alone, no letter
  beside it (an O at a bond's end), by the height most of the figure's
  other capitals share. A round dot, solid - one outline, as wide
  as it is tall, filling its box as a disc does, nothing drawn within it -
  is no letter: a mark a scheme sets at a bond's end (an o and an e have
  their holes). A letter that could
  be another (l or I, O or 0) is read as the one that makes its label
  read - a count that begins with a naught makes none (0H is OH, Ph02S
  PhO2S; an R0 is a group's number), nor do two deuteriums or more on a
  sulfur beside its bond, written either way (SD2Ph and PhD2S are SO2Ph), a
  thallium in a TlPS (TIPS), and a neon or a helium with a bond to it is
  none (Me, its M as near to an N); written as text, a label is never
  doubted so;
  one that matched weakly is marked ("Its letters are drawn as
  shapes: read as "Cl"."). So is one of whose letters another reading is as
  near, within 0.03 of the likeness, and makes another group ("Its letters
  are drawn as shapes: read as "BiPh3", as near to "SiPh3"."), or that is
  drawn far less often than another of its shape, however near: a D than an
  O, an Os than an OS (a sO at a label's beginning is one turned round), a
  Co than a CO, a CI than a Cl, a Pb than a Ph, a Mc than a Me, a PF than
  a Pr, a K than an R. The R of what a compound varies by, alone or in an
  OR, a CO2R, an NHR, stays the R that is printed, as it does where it is
  text: never the B, P or K its shape is nearly like, and marked where it is
  as near to one. An o set high beside a Pr or a Bu is the n, i, s or t it is
  most like, and marked: a small raised n is as round as an o, and the Pr of
  a propyl with an o after it would be Pro, proline. An o on the line is that
  proline's, and an oPr is never turned round into one. A stem
  with a dot just over it, however thin and however it leans (an italic i set small, as the i of an iPr is), is
  an i or a j, the nearer of the two. A minus set high after a subscript's
  digit is told by the letter before it (the - of a PF6-). A filled shape
  of straight lines with many corners and far from convex - an F, wide at
  one end - is no wedge: a wedge of more than six corners is all but
  convex. A letter read surely from its shape is no
  arrow's head, however like one an S or an N of one part is. A figure is
  taken to draw its letters so where it has a shape filled in several
  parts, or curved, or with many corners (an N, an H, of straight lines
  alone); one with no letter written, turned a quarter as a page set
  sideways is, is turned upright the way its outlines read best as
  letters.
- **Atoms**: where bonds' ends meet, a carbon (but two ends pointing into
  one word do not meet each other there: bonds drawn short of a metal
  from two sides - unless they lie together, a tenth of a bond apart, as
  a bold bar's end and a wedge's do at a ring's corner set just over a
  Me: a carbon, the Me left to the line that runs into it; and an end by both ends of a bond shorter than ends lie
  apart where they meet - a hash to an H set close - meets the nearer);
  where a bond points into a
  word within a third of a bond - for a word that reads as an element's
  label, its hydrogens with it, a bond as long as its letters say one is
  drawn, 1.4 times their size, where the drawing's lines measure its
  bonds under 0.7 of that: a drawing whose every bond runs
  between labels, each cut back at both ends, measures its bonds short.
  An agent written large by a scheme's arrow, a chart's number by
  its tick, a legend's word, a group's name keep the drawing's own
  (2026-11-20) - (one so short both its ends lie in the word's box, its other end
  coming to another label - a metal's - at the end nearer its element;
  of two it comes by, the nearer, unless it points away from that one and
  into the other - an H set under the NH it goes to)
  - its letters side by side on one line (their ink near, or their
  rooms as the PDF sets them: a 1's ink stands well inside its room, and
  small letters may be set apart; but two letters as large set over each
  other, their rooms well into each other, are two, and a letter as large
  as the word's own whose baseline is a tenth of a letter off theirs
  starts a word; two labels set touching, the first
  ending in its charge - Cl- HN+ - are two, where the word reads as
  nothing and its pieces do, but not an onium's + before a carbon with
  its H first, H3N+H2C, which is CH2NH3+ read outward): two capitals as large set
  off one line, two H's of atoms side by side drawn half over each other,
  are two - the word is its atom's label (at its element: an end outside it,
  much nearer its H than its element, is a carbon set close; and a label
  with its hydrogens written - NH2, OH - takes no more bonds than they
  leave it, and an O alone two, a double bond counted twice, the ends
  nearest its element; an H set right over or under an
  N, O, S or P is that label's - an NH set between two bonds, its H stacked
  - and a bond cut back at the H, pointing on at the element, is the
  label's too; a group's name set right over or under an N, P, O or S's
  label with no bond drawn to it - a MOM written over its imidazole's N -
  is bonded to that atom, where it has a bond to spare and the name stands
  alone on its line: the Me of an R = Me is the line's), read as a label typed is read - an
  element with its hydrogens and charge, or a group's name - and turned
  round where it is written on its bond's left (HO is OH, TBSO is OTBS,
  MeO2C is CO2Me, BocHN is NHBoc), a charge written last staying last
  (H3N+ is NH3+). A subscript is a count, a superscript
  a charge (a letter the PDF gives no character for, a control code,
  drawn flat - more than twice as wide as tall - a minus: a hyphen as
  WebKit prints one), and digits set high before the element its isotope's mass
  number (13C, 18F, 2H); a count set low before any letter - the H of an
  H3N left outside the box - is no one's. Two labels set close - a group's
  name by an atom's, Me by an O - are two only where the bonds say so, and one
  word where they do not: a word is cut at a capital where both pieces read,
  one a group's name and the other an atom's label (neither a lone H), and two
  different FREE bond ends come to it - the end of a bond as drawn, at which no
  other bond ends: where two bonds meet at an angle is a corner, a carbon, never
  a label's bond, while the two lines of a double bond, side by side, are one
  bond's end and a hash's marks are no bonds, the hash one - each counted
  for the piece it is nearer, one for each; and a cut is kept only where each
  piece is an atom with a bond of its own in what is read, else the word is read
  whole again - so that each is an atom with a bond of its own: an ether or an
  ester has its one bond at the O, OMe, OAc and OPMB are one label, however
  near another bond passes. Cut where the size - a part at nine tenths of the
  other's or less - or the line - a part set off the other's by a twelfth of
  its size or more - show it too, the atoms say nothing; cut by the bonds alone,
  both say so; no bond at both is one word, as MeOH is. The
  cut comes before the number rule: Me7OH is Me7 and OH. A number set smaller than the
  label's letters, after the first of them, is an atom's number - the small
  atom numbers a drawing sets by its atoms ("Me" and its 7) - and no part of
  the label (2026-11-13), by these rules: an atom's number stands at the END of its label - a small digit with a letter of the label after it is never one (inside a label it is a count, or the mass number of the letter after it: CO2Me, NH4Cl, an OCH3 with a 13 set high before its C), each run judged on its own, primes after it no letters. (1) After the name of a point of
  variability the number stays, high or level: the name is the unit just
  before the digit, not the whole label (R1, X1, Ar1, Het1, OR2, NR1R2,
  CO2R1, OAr1; the names are `VARIABLE_NAMES`, lib/chem/abbreviations, after
  Brecher 2008, GR-9.1 and 9.2, with Meno's own class symbols; B and P stay
  elements, so B1 and P1 lose their number - a stated limit: with one bond or two the atom's missing hydrogens are said). (2) A digit
  set clearly high - a quarter of the letter size or more - with no charge's
  sign after it, is an atom's number: a count is never set high. (3) A digit
  set about level or a little low cannot be told by its place, for a
  subscript is drawn so by many papers: it is left out only where the label
  reads as nothing with it and reads without it (Meno's label reader decides:
  O14, Me7, C7, N1 and H3 lose theirs; CH2Cl2, K2CO3, Et3N, N3 and CO2Me
  keep theirs), and the atom says so - a level number's place cannot tell a count
  from an atom's number - while one clearly high needs no mark. A level number
  that also reads as a count stays (N3, O3, Me2: a stated limit. An N with one bond has hydrogens, which its label writes, so an N3 there is an
  azide; O3 and Me2 are whole molecules, and one with a bond to it, to no metal, says that what is bonded there is not read). A CH3 and a level 7
  after it are a methyl and its number: one atom holds no ten hydrogens. Deuterium and mass numbers: a D alone on one bond is hydrogen of mass 2, as
  a 2H with its 2 set high is; one on two bonds or more is not read, and one past the end of a bond drawn its full length, longer than those cut short at other labels, where a letter
  that names a part of the figure may stand by a methyl, says so. A label of one atom that writes D among its hydrogens (CD2, CHD, D2C, ND) is that atom, each D an atom of its own
  bonded to it, set in the widest room its bonds leave (`deuteriumRead`, lib/figure/structure); a group's label with D (CD3, OD, ND2, OCD3) stays the
  group (docs/CTFILE.md); C6D5 and T are not read, and marked. A mass number is its atom's, written before the symbol (13CH3) or between its hydrogens
  and the symbol, as on a bond's left. Inside a label it is never let run into a count: a 2 set high before an H is a D (OD, not the O2H of a
  hydroperoxide), and says that it may be the number of the atom before it, for nothing tells the two apart; any other keeps its digits high, and a
  label with one that is no single atom's (a cyano group's 15N) is not read, and marked. A number no isotope of the atom has (lib/chem/isotopes) is left
  out and said; one that an isotope has but few compounds are labelled with - C, N, O, B, F and H, the masses `LABELLED` does not list - is kept and
  says that it may be the atom's own number. An atom's number that is also a common mass, a 13 high before a C or a 15 before an N, cannot be told from
  one: a stated limit. Two labels set close share a line of small digits (`massesToTheirLetters`): the digits at the first one's end are the second
  one's mass number where they stand high before its first letter and nearer to it, and its element has an isotope of that mass; as near to both, the
  first says that it may be the other's; digits low before a label's first letter are no part of it, and go to the one under it in the same way (a 13CH2
  right under an HO). An N2 or N2+ is read by its bonds, never by its letters (IUPAC, glossary of class names, 1995): N2 at the end of ONE double bond to a carbon is a diazo group, =N+=N-, and N2+ at the end of ONE single bond to a carbon a diazonium group, N+ triply bonded to an N - each written out as its atoms (`diazoRead`, lib/figure/structure), so that files and 3D have them; any other N2 - on two bonds or more, on one single bond uncharged - stays unread and marked, as a label is that is not read: a word N2 may land on the atom beneath it, and that atom is a carbon, left as drawn. O2 at a bond's end has no one meaning (a peroxyl radical, dioxygen on a metal, two oxo groups written short) and stays unread and marked; SO2, CO2 and NO2 are as they were, and an N2 with no bond is a word of the conditions, no atom. A label that is a variable's name and an element's symbol too is read by Meno's own rule (docs/CTFILE.md): an Ar with a bond is an aryl group's, the atom unmarked and written to a MOL file as a star atom with its alias, never as argon; a Y with one bond is a variable's, as X and Z are, and the atom says it was taken so and not as yttrium (a label cannot tell them); a Y with two bonds or more, or a charge, is yttrium. A charge drawn in a small circle - a "+" or a "-" in a ring,
  as Meno draws one and as many papers do - is the charge of the atom it is
  by, however the page is turned and where a box drawn across it cuts some
  of its ring off; never a bond, nor a scheme's "+". A bar in the ring
  under three times as long as it is wide is no "-": it may be a "+" run
  together in a small picture, and is no sign read. Its ring may be drawn
  as many short pieces, as Meno draws it, or as one filled ring - its outer
  and its inner circle in one outline, as some papers draw it and as a
  picture's ring is traced - with its sign one filled shape in its hole: a
  cross for a "+", a bar for a "-"; or as one circle stroked, its sign lines
  or a letter. Such a ring is taken before letters
  drawn as outlines are matched, and only where both its outlines are
  round and about one middle, its hole at least half as wide as the ring,
  and its sign lies wholly in the hole, set at its middle and reaching
  across most of it, with nothing else there: a letter O, a zero, a D or
  an o has nothing in its hole, and a "+" set beside a ring or over its
  edge is not in it. It goes to the nearest atom within 1.2 bonds, as a
  ring of pieces does - where that is a label that writes its own charge
  (Fe2+), to another label the ring touches or nearly, if there is one: a
  porphyrin's N under its metal; one farther from every atom is no atom's and no
  letter. A ring within a label, a letter of its line close on either side
  (Me3N+H2C, CH(NH3+)CO2-), is a letter of that label (`signsWithin`), and
  the label turned round is read outward from its bond: Me3N+H2C is
  CH2NMe3+. An ion's formula with a ring by it is read with its sign: BF4
  and a minus are BF4-. In a small picture the ring is some fourteen pixels
  across: its outlines may be a pixel off their circles, its "+" may be a
  pixel thick, and the sign may touch its ring, the two traced as one shape
  - then read by where its ink is, from the middle out to either side, up
  and down too for a "+", none between (`signByInk`), which no letter in a
  ring has. A charge's sign set
  alone by a label that reads as an atom or a group, a word of its own, is
  that atom's too (2026-11-20). A minus - a "-", a minus sign or an en
  dash, with its count where it has one (2-) - right over the label's
  letters or under them, less than a letter's height off, as a mechanism
  sets a borate's minus over the B of its Bpin - or close over a corner of the
  label, as a metal's 3- is set between its bonds -; or beside the label,
  level with it or set high, within four fifths of the label's height, with nothing
  written on its other side within as much - a dash between two words is a
  bond written between them - and no bracket's side drawn between them: a
  sign at a bracket's corner ([BF4]-) is the whole ion's, and left as words. A minus by a label
  that is no atom's charge by these rules is said there ("A minus stands by
  it: not read as a charge."). A plus only beside the label and set high, as
  Py+ is: one over a word, under it or level beside it is a scheme's "+".
  A sign within 0.65 bonds of an atom with no label, no word by it, is that
  atom's charge - a benzyl cation's - and says so; but a "+" with another
  structure or a word across it, within four bonds, is the scheme's, and
  the atom says that. A minus drawn as a line there is not read, and said:
  a short line is as often a part of something else.
  A charge drawn so lets the atom take the bonds it takes charged: a
  borate's B its four. A lone H at no
  bond's end, a short line or two across the way to it from an atom by
  it, is that atom's H behind, its hash the rest hidden by the joint at
  the atom and by the H. A small round dot
  by an atom - curved, or a polygon of a dozen corners or more, as RDKit
  draws one - half as wide again as a line or more, under a sixth of a
  bond, filled as a disc is (0.65 of its box or more: a star or a cross
  fills about half), and at no line's end nor a hash's, nor on a bond, is a
  radical's unpaired electron, and one up to 0.32 of a bond too, marked;
  two side by side a pair, read as a singlet
  and marked so (a triplet is drawn the same). A lone H takes one
  bond: its wedge's, where it has one. A word with a charge - written,
  or drawn in a ring beside it, within three tenths of a bond of the
  letters - by the structure (within two and a half bonds of its ink, its
  labels and all; a bond from atom to atom, as lines
  all cut short at labels are no measure), at no bond's end and
  not an H by another atom's label (an element's ion set close by one is
  still an ion), is an ion (Na+, Br-, PF6-), as is one in parentheses,
  counted ((Cl-)2), and several set in a
  row each by the one before (three K+). In a scheme, one over or under an
  arrow is a word of its conditions (below). A word written as a compound's
  number - 1, 12b, 3', (4) - is no atom's label, however close under a
  bond it is set.
- **A dative bond** (`dativeArrows`, lib/figure/read; 2026-11-20): an
  arrow from the donor to the acceptor, as Meno draws one - a line no
  longer than a bond and a fifth (the arrow as a whole no shorter than
  0.15 of one), a small filled head at its end (no
  longer than half a bond, nor than three times as wide; its base at the
  line's end, its point on along the line) and, in some styles, a dot at
  the line's tail. It is one dative bond, from the atom at its tail to
  the atom at its point (each within half a bond, a label measured from
  its box): never a bond and a wedge, nor a scheme's arrow. A word at
  either end is an atom alone, as an ion is - an NH3 lending its pair to
  a platinum - for the arrow to bond. It takes none of either atom's
  valence, as the core counts one, but two of a carbon's: an NH3 keeps
  its three hydrogens, a BH3 by an amine its three. An arrow with an atom
  at one end only is no bond, and that atom says so: "A dative bond's
  arrow meets it, with no atom read at its other end: read as no bond."
  A wedge bond is long for its width; a scheme's arrow is longer. In a
  picture, such an arrow between two labels is traced as one piece; it
  is its line and its head (`arrowOf`, lib/figure/trace) where its ink,
  free at both ends and no longer than a bond and a fifth, swells to
  twice the figure's line and thins again at both ends - at once on its
  line's side, steadily to its point on the other - and its line is as
  thin as the figure's lines. A wedge never thins again at its wide end.
- **What stands alone and is no structure** (`withoutStrays`): a point with
  no label and no bond, and a line alone - single, double or triple, both
  its ends bare, no other bond at either - more than a fifth off the
  figure's bond: a chart's energy level, a dagger's strokes, a numeral or
  a letter drawn as lines (II, III). A double line about a bond long
  stays, marked unsure ("A double line alone: read as ethylene."): a
  scheme draws an ethylene so, beside a "+", and losing it would lose a
  reactant. A single or a triple line about a bond long is left out too,
  and the figure says so ("A line standing alone was not read as ethane.",
  "A triple line standing alone was not read as ethyne."): a bare line
  that long in a figure is a dash, a minus, a rule or a letter, a bare
  triple line a sign of equivalence or a separator, and an ethane or an
  ethyne is all but never drawn so. A long straight line alone is no chain
  either, though it is drawn in pieces end to end: two or more single
  lines in one straight line (no atom off it by more than a tenth of a
  bond), joined to nothing else, with no label, wedge, hash or second line
  on any - a table's rule drawn cell by cell, or broken where a column
  starts - is left out, so the bold headings over it are no compound's
  numbers. A chain of carbons is drawn bent at each atom; what is drawn
  straight, an alkyne's or an allene's, has its second lines and is read
  as before, as is a line with a label at an end (H3C-CH3, Cl-Cl). A line
  bonded to anything is read as before. What lies within one of the
  figure's pictures stays, for what is
  drawn over a picture, below; and a picture traced from its pixels keeps
  all of it, its reading saying each small piece (2026-11-20). (Ruled in
  review, 2026-11-18.)
- **What is drawn over a picture** (`marksOver`, lib/figure/scheme;
  2026-11-18, narrowed 2026-11-20 by the chemistry check's ruling): a 3D
  model's rendering placed as an image, with its distances and their
  numbers drawn over it. Of a piece - atoms joined by bonds, or an atom
  alone - whose atoms all lie within one of the figure's pictures, a mark
  is left out, and the figure says so ("Marks drawn over a picture: not
  read."): a line drawn dashed or dotted, whatever is at its ends (a
  distance, a contact, between two element labels); a bare line of one or
  two bonds, no label and no ring (a distance's line, an angle's two); an
  atom alone. A labelled piece of one or two bonds there (Pd1 and O2
  joined by a plain line) is read but said ("Drawn over a picture: it may
  be a label of the picture."); a ring, or three bonds or more, is a
  structure, read as before. Of the words wholly within a picture, a
  measurement - a number with a decimal point or a unit: Å, °, pm, nm,
  kcal, kJ - is left out; a compound's number (3, 12a, 4') stays, for the
  lens. A structure that reaches out of the picture is kept whole. Where
  nothing of the figure lies outside its pictures, the picture is a
  background - a graphical abstract's, a panel placed as an image - and
  nothing is taken. So a rendering with only its distances and angles
  drawn over it, nothing else in the figure, has them read, as before:
  a mark over a rendering and a structure over a background cannot be
  told apart there, and the structure is kept (found in review). An ion
  alone over a picture is an atom alone, a mark.
- **Marked as unsure**, rather than guessed silently (what is drawn at a
  structure and read as nothing is said there, so that no bond, and with it
  no two hydrogens, go amiss in silence):
  - a line beside a single or a double bond, along it, that was not taken
    for its second or third line - further off than one is set (to 0.65 of
    a bond), aslant, or drawn in dashes ("A line drawn beside it is not
    read: it may be a bond of a higher order."); within a sixteenth of a
    bond the two are one line, as above;
  - a bond to a bare end almost along another from the same atom, within
    17 degrees ("It runs almost along another bond: it may be the second
    line of a double bond.");
  - a line, a wedge or a mark within a third of a bond of an atom, longer
    than an eighth of a bond and than two of the figure's line widths, that
    is no part of a bond, a label, a hash, a bracket or a table read; and
    two short lines or small filled marks or more one way from an atom,
    or one and beyond it a label that no bond took, with no bond read that
    way - a hash whose lines are drawn thicker than they are long ("A line or a mark drawn at it is not read: a bond
    may be missing.");
  - a bare end with letters ahead of it, within six tenths of a bond, that
    are not its label ("Letters stand at its end that are not read as its
    label: it is read as a carbon.");
  - a bond drawn as a dashed line, or with one of its lines dashed ("It is
    drawn as a dashed line: it may be a weak bond, or one forming or
    breaking.");
  - a bare end that stops short of the middle of a double or triple bond, a
    metal's bond to it ("Its bond ends at the middle of another bond: read
    as a carbon there.");
  - a label nothing reads ("Xq" was not read as an element or a group);
  - a row of dashes along one line - three short lines or more, each a
    tenth to two fifths of a bond, evenly spaced, the gaps shorter than
    the dashes and longer than a twentieth of a bond, half a bond long in
    all: a bond forming or breaking in a transition state, a weak bond, a
    chart's line drawn dashed. It is read as no bond, and each atom at an
    end of it (within a third of a bond) says so: "A dashed line meets
    it - a bond forming or breaking, or a weak bond: read as no bond." A
    hash's strokes lie across their line, not along it; and where a bond
    passes in front at every gap, the row is one bond behind them;
  - **a repeat unit in brackets, counted** (2026-11-05), where it is not
    read: a pair of brackets drawn across bonds - square, a line and its
    ticks, or round, a curve - with a count at the foot of one: digits, as
    (CH2)6 drawn out, or a small letter, a polymer's n. Its brackets are
    read as no bonds and its count as no word (lib/figure/read
    `repeatBrackets`). A bracket is a line or a curve half a bond to two
    and a half long that crosses a line of the figure square enough, away
    from both their ends - or a wedge, hashes or a wavy line, across the
    line its bond lies along (2026-11-06) - its own ends free - at no other line's end but
    its ticks', and into no label - with its count by its lower end (a
    count in reach of two brackets' lower ends is the nearer's); its
    partner is the nearest other such line or curve, uncounted. A line
    that crosses brackets alone is none: a double bond's second line, a
    bracket drawn over it. A line across a bond with no count is read as
    before, and a number by no bracket - a compound's - is left as it
    was. A label written as one word, (CH2)6, is not read either (above).
    A picture read by a model (part B) comes with no brackets nor counts:
    there, nothing tells one.
    - **A whole count is read** (2026-11-06; `repeatsRead`, then
      lib/figure/structure). Where each bracket crosses one bond (a double
      bond's two lines one bond), the two bonds are other bonds of one
      order, and what lies between them is joined to the rest by those two
      alone, the unit is read that many times: (CH2)6 as six CH2. Its
      copies follow it head to tail, each joined to the next by the second
      bracket's bond, the last to what that bond joined. The structure is
      the molecule drawn out in full, its formula and identity the same.
      The copies are set on from it back and forth, as a chain is drawn,
      and what lies past them is moved on with them; in a ring it is left
      where it is. An odd number of atoms put in leaves one bend straight
      where they meet what lies past: turning it would draw its mirror
      image. Each copy is tied to where the figure draws the unit. It is
      kept a multiple group (CTfile MUL: its count, its first unit the
      paradigm), so a file written of it says so. Counted 1, the unit is
      read once, as drawn.
    - **Not read, saying why**, where it cannot be, the atoms of each bond
      a bracket crosses marked: a count that is a letter, a polymer's n
      ("A repeat unit in brackets, counted n, is not read: it is drawn
      here once."); or a whole count whose shape breaks a rule above - one
      bracket with no partner, a bracket across more than one bond or
      across a line that is no bond, both across one bond, the two bonds
      of two orders (or a ring's drawn with its circle), what lies between
      not cut off by them, a count of 0, a unit within another or holding
      one, two units whose brackets cross one bond, a bracket across a
      wedged, hashed or wavy bond (which way each copy's would face is not
      drawn) - each saying which ("A repeat
      unit in brackets, counted 6, is not read: its two brackets cross the
      same bond. It is drawn here once.");
  - a label that writes more or fewer hydrogens than its atom's bonds leave
    it;
  - hashes as wide at both ends, where both ends could be a stereocentre or
    neither could (where only one could, it is that one);
  - more bonds meeting at an atom than it takes, by Meno's one rule (the
    one the canvas rings atoms by: EDITOR-2D.md, *Too many bonds is one
    rule*) - an element's valence, a heavier one's highest (P(V), S(VI),
    I(VII)), as its charge leaves it; a group's label (OMe) what its atom
    has left past the group's own bonds; an H with two, or one charged; a
    halogen bonded to more than one atom that is not O nor F (an iodine to
    more than two that are not a halogen, O nor C - PhICl2 and Ph3I take
    theirs; one more for each positive charge: a diaryliodonium's iodine);
    a metal never - however its label is drawn ("More bonds meet here than
    oxygen has."), and a charge more than its atom carries. And the
    structure is checked again by the same rule as a file has it, each
    label written out as the atoms it stands for, which marks the atom or
    label drawn. Where an atom has more bonds than it takes, written out as
    a file has it - not a charge alone - that structure is not taken
    (2026-11-13: not put down, even marked unsure): a structure picked from a
    page gives none and says why ("As read, more bonds meet at a carbon than it
    takes: none of it is taken."); a figure read whole leaves out each such
    structure on its own - the rest placed - and says how many it left out. A
    drawing can itself show five bonds, a transition state's forming bond: the
    words say "as read". A donor's bond to a metal it lends a pair to is left
    out of the donor's count: to a transition metal, or to a Lewis-acidic
    metal of groups 1, 2 or 13 (Li to Fr, Be to Ra, Al to Tl) - a fluorine on
    carbon bridging to a magnesium, an ether's O on a Grignard reagent's Mg,
    a carbonyl's O on a lithium; these metals take any number of bonds, as
    a transition metal does, so a Grignard reagent with two ethers on its
    Mg, a chloride bridging two magnesiums, (MeLi)4 read; not tin, lead nor
    bismuth, whose bonds to O, N and a halogen are drawn covalent
    (2026-11-20; lib/chem/perception/elements `coordinatedByDonors`). A
    picture read by the plugin that reads pictures is that plugin's, and is
    not refused so;
  - a radical's dots by an atom whose bonds leave it no unpaired electron:
    no radical is read - a speck, or a letter's round shape, lies there
    as often ("A dot by it, but its bonds leave it no unpaired electron:
    no radical is read.");
  - a dot larger than a radical's is drawn, read as one ("A large dot is
    drawn by it: read as an unpaired electron.");
  - a bead - a circle or a dot at a bond's end, on a corner or on a bond -,
    which stands for a support, a surface, a hydrogen, or nothing: what it
    stands for is left out ("A circle or a dot is drawn at it that is not
    read: what it stands for is left out.");
  - a circle too small for an aromatic ring's, a dot, an open curve or six
    short lines or more, in a ring ("A circle or a mark drawn in the ring is
    not read: the ring may be aromatic, or bonded there.");
  - two double bonds of a ring of up to seven atoms meeting at one without a
    label ("Two double bonds of a small ring meet at it: a line drawn beside
    the ring may be no bond.");
  - a sign by an atom with no label: its charge, a scheme's "+", or a short
    line that may be a minus;
  - a chain with no label, of single bonds alone, drawn as no chain is - its
    longest line over 1.35 times its shortest, most of its corners far from a
    chain's angle, or every line over 1.8 times the other structures' bonds
    - which may be a chart's line ("A line of uneven
    pieces with no label on it: read as a chain, but it may be a line of a
    chart.");
  - a ring of seven or eight sides alike, much shorter than the other
    bonds, or one of thirteen or more alike, standing alone, which may be a
    circle ("An even ring with no label on it: read as a ring of atoms, but
    it may be a circle.");
  - a bond drawn twice over, its lines not quite the same ones - a line, a
    wedge or a letter's shape drawn again on itself is seen once, and is
    read once (`withoutCopies`), with nothing said;
  - a bond's open end drawn short (under 0.72 of a bond, a hash under 0.8),
    as a bond to a label is, with no label
    read at it - a letter there not read (an I set alone), or a wavy line
    across it, the point a group is attached at: never a methyl, sure
    ("Its bond is drawn short, as one to a label is, but no label is read
    at its end."). From a label read from shapes its line is measured from
    the label's edge too, and said under half a bond - a dash or a sign by
    the label, read as a bond - or, where its end lies a bond off the
    label's atom as a carbon's does (0.9 to 1.15), under a quarter;
  - a bond's open end drawn more than 2.2 of the figure's bonds away, with
    no label read at it: a pointer, a rule or a bar that touches the
    structure is read as a bond there ("Its bond is drawn far longer than
    the figure's others, with no label at its end: it may be a line beside
    the structure."), but for one whose line, from the edge of a wide label,
    is no longer than a bond (1.15);
  - a bond drawn far thicker than the others (`tellThicker`): over 3.8
    times the thinnest line it hangs together with, or, where all of those
    are as thick, the thinnest of another part of two bonds or more; or as
    thick as a bold bond is but of another colour than the thin ones,
    where its end is bare or its whole part is drawn so; or as thick as a
    bold bond and over 1.6 of the figure's bonds long; or, where no line of
    the figure is thinner, over 0.12 of a bond thick and of another colour
    than every wedge - a frame round a molecule drawn in wedges alone. A
    bar over a bond, a frame's side or a pointer is read as a bond there
    ("It is drawn far thicker than the figure's other bonds: it may be a
    bar or a frame's side beside the structure."). The bold front of a
    ring in perspective, between the broad ends of the two wedge-shaped
    bonds beside it, is none, however it is drawn. A bold bond is three
    times and a half as wide as the others at the most, and a thin arrow or
    rule elsewhere in the figure says nothing of a structure drawn in
    thicker lines;
  - a stereocentre whose configuration the figure does not show - no
    wedge narrow at it, no wavy bond at it, and a centre left open by
    the one answer every reader asks (docs/CIP.md, *Open places*:
    lib/chem/identity `placesOpen`), asked of the structure with what
    the reading the page makes of it reads (lib/layout/drawn
    `readStereo`: its wedges, its hashed and bold lines, a ring drawn in
    perspective, its depth recognised, a cage's fit): a candidate centre
    (four groups, a P=O's or an S=O's too, or three and a lone pair it
    keeps, a sulfoxide's S; never a metal's, nor an N+ with an H:
    docs/WORKFLOWS-FOUNDATION.md) with none read, whose configuration
    would say something while every other open place keeps where it is.
    So the middle carbon of a pentane-2,3,4-triol is noted where its two
    neighbours are drawn one R and one S, or either is open, and not
    where they are drawn both R or both S; both centres of a
    1,4-dimethylcyclohexane drawn flat, and the far one where the near
    one is wedged; a carbon bearing a deuterium (2H) as an atom of its
    own, CHD(OH)CH3; never an isopropyl's CH, nor a phosphate diester's
    P, whose end oxygens are alike. None is read, and none
    guessed. Where a hashed or bold line at it says why, in the reader's
    words ("A bold bond to a group of this size does not say which end it
    belongs to: none is read here.", "A hashed line between two
    stereocentres states neither: none is read here." - the one sentence
    the page's mark on such a centre gives too, `lineOpenSaid`); four plain bonds
    as a cross, the Fischer cross's words; else "A stereocentre whose
    configuration is not drawn: none is read.". One with a wedge
    or a hash that states nothing - its other bonds in one line, or on one
    another - says that too. A centre lies where its plain lines meet, or
    at the tip of a wedge, not at the first line of a hash, which is drawn
    up to a tenth of a bond off it. A wedge of which the
    figure shows only the nearer end is narrow at the end that is a place
    for a configuration, nothing read (the same answer) - a sulfoxide's
    S, a phosphine's P among them;
  - an O alone, or a label with its hydrogens written, with more bonds
    coming to it than it takes, where one let go was all but as near as
    those kept ("More bonds come to it than it takes: those nearest its
    letter kept."). A line far thicker than the figure's thinnest, a bar's,
    goes first, however near the letter it ends;
  - a molecule written as words in a scheme (below).

**What is put on the page**: the structure, beside the PDF or the picture -
its left two bonds past their right edge, its top level with theirs, and on
to the right past whatever lies there - selected, as one step. Where it
is not seen whole - out of view, or under the column, which is not counted
as what can be seen - the view eases to it: along first, as little as takes
it in with a margin, and out only as far as it must, never in
(docs/WORKSPACE.md, *Putting things down*; the maintainer, 2026-10-18: read
with the PDF in the column, the structure was lost from sight).

**Tied to the figure, atom by atom**: each atom keeps where on its PDF's
page it was drawn (`seen`: the PDF's SHA-256, the page, the point, and how
long the figure's bonds are there). As a molecule in 3D and its drawing
are:
- an atom under the pointer in the drawing is ringed where it was drawn -
  on the PDF's stack and its pages spread, in the column, and on a picture
  cut out of it - as the drawing rings it, the ring coming and going;
- a place under the pointer in the figure, within a third of a bond of
  where an atom was drawn, rings that atom in the drawing.

The tie is kept with the drawing - saved in the workspace, copied and
pasted with it - and goes with the atom when it is deleted.

**How well**: on PDFs made for it - twenty structures (stereocentres,
wedges and hashes, double and triple bonds, charges, ions, groups written
on either side, an aromatic ring drawn with its circle), drawn seven ways
(lines stroked; every bond a filled shape; aromatic rings as circles; end
methyls written CH3; and the letters as outlines, in Helvetica, Arial and
Times), each placed in a page as a journal places a figure - every
structure is read right, its stereochemistry with it, in about 35 ms for
the figure of twenty, 65-75 ms where its letters are outlines.

**Checked by a round trip** (`scripts/figure/roundtrip`): structures whose
SMILES is known - the layout benchmark's, and charges, isotopes,
stereochemistry, radicals and metals - drawn by Meno, exported as SVG in
each drawing style, printed to PDF (as it is, the page turned a quarter,
and in another typeface), read back as *Read as structure* reads them, and
compared with the truth by canonical SMILES, stereochemistry, isotopes and
charges kept. Every difference there is a bug of the worst kind: nothing
on the page shows it.

### A reaction scheme read (built 2026-10-12)

Decided by the maintainer (2026-10-11): Meno's arrows first gained the
kinds a scheme draws (EDITOR-2D.md, *Arrows*), and each arrow is read as
that kind. A compound's number is bold words on the page where it is
drawn, not tied to a structure. Conditions over or under an arrow are
written Meno's way, as words typed are. The scheme keeps the figure's
layout.

*Read as structure* reads a box as a scheme (`lib/figure/scheme`). Its
arrows and "+" signs are taken out of what the figure is drawn with
first; its structures are read from the rest, as above; and its letters
that no structure took are read as words - but a word on a side of the
scheme, over or under no arrow, that a "+" on its line joins to the rest,
within a bond of it (or two and a half of its letters' height, where
that is further), and that reads as a whole molecule is that
molecule: a reagent Meno reads it as (H2O, HCl, NaCl), or an element its
hydrogens and charge leave nothing to bond (I-, Na+, NH3). It is marked
("Written as words beside a "+": read as a molecule."). Words over or
under an arrow stay words, charged or not - the H+ of "MeOH, H+", a K+,
as an HCl (`conditionsOf`) - unless it is an ion within two and a half
bonds of a structure drawn over that arrow and charged the other way: its
counter-ion. So does any word that is no whole
molecule (decided 2026-10-14). Its bonds' length is its
lines' (above) where three or more of them that long meet another long
line at an end - a structure's joints; else, where its lines are more
than twice as long as its letters are tall, by its letters, its lines
being arrows.

- **Arrows**: a line - or a row of dashes, or lines joined at corners -
  with a head at its end. The head can be filled, whole or half (its
  edges stroked as well, as some programs draw one, go with it); an open
  chevron of two strokes or an outline; or a single barb, a half head's.
  Two strokes that each go on at their far end into another line, not one
  line from the one to the other, are bonds: prismane's top corner over the
  bond broken behind it. So are two strokes under a third as thick as the
  line that ends by them: a thick line drawn over a structure takes none
  of its bonds for a head.
  A head may be small beside the bonds, as RDKit's reaction drawing
  draws one - a twelfth of a bond - but is two of its line's widths long
  at least. It narrows to its point: a quarter of its length back from
  its point it is under 0.6 as wide as at its widest (a triangle is a
  quarter). A filled disk a bond runs into - an atom marked, as a scope
  table marks where its compounds differ - is as wide there as 0.87 of
  it, and no head; nor is a dative bond's arrow, an atom at each end (a
  letter, or another line's end) - the structure's bond, *A dative bond*
  (2026-11-20); nor is a filled bar, a hash's line, of four corners each
  near a right angle (a head's point is sharp); nor
  is a bond cut short at its label, by a line whose other end runs into a
  label too, stops short of a line passing in front, or meets two lines or
  more - a cage's bonds, at a sharp angle: a half head of one stroke ends
  at no label, its arrow's tail in the open; nor is a stroke where a wedge
  begins too, a stereocentre's next bond, or one under a third as wide as
  the arrow's line, a bond beside a bar; nor is a letter drawn as its outline, round as a C or
  an O is, by a bond's end (2026-11-20).
  An arrow drawn as one filled outline, its line and its head in one
  shape, is read by how wide it is along its length, measured from its
  line's middle fitted along it.
  - heads at both ends: two heads;
  - two arrows side by side, pointing opposite ways, a short way apart
    and alongside each other: an equilibrium, its heads full where both
    are whole. It goes the way its upper line goes, as an equilibrium
    is printed (the right-hand line where they stand upright);
  - two lines ending within an open head: a retrosynthesis's arrow;
  - a cross on its middle, of two strokes or a letter x on its line and
    alone (an x in the words over it, as in 3 x 10 min, is a word's): a
    reaction that does not go;
  - a line stroked dashed, or drawn as dashes: dashed;
  - its corners, where its lines turn;
  - its weight, from its line against the bonds' (thin under three
    quarters of it, thick over 1.6 times), and its colour, where it is
    drawn in one rather than black or near it.
- **"+" signs**: a "+" set alone, two strokes crossing at their middles,
  square to each other and as long, touching nothing - no other line
  ending at its arms' ends, though a molecule may stand a little past
  them - or a filled cross; but not one within a quarter of a letter's
  height after a letter drawn as an outline, nearer than a space is wide:
  that is the sign of its label's charge (NH3+; an SiMe3+ is said).
- **Words**: letters set in lines - a smaller letter set high or low with
  its line - and lines one close under another in blocks. A space goes
  where letters stand apart, measured by how they are set: each letter's
  room as the PDF gives it, from where it starts to where the next would
  (a 1's ink stands well inside its room), or by their ink where it gives
  none.
  - A block over or under an arrow, along its longest stretch and near
    it, is that arrow's words.
  - The rest stand where they are drawn: a compound's number among them,
    bold as its typeface is.
  - Bold and italics come from the typeface. A letter set high or low is
    marked so, except a formula's count and a charge, which Meno sets low
    and high itself, and a raised o, which is a degree.
  - Each block is written as Meno writes words typed (lib/text/smartWords
    `writtenAsMeant`): a minus for a hyphen or a dash before a number, an
    en dash in a range, one space before °C.
- **The scale**: how long most of its bonds are drawn; with no structure
  in the box, as its letters are tall.

**What is put on the page**: the structures, the arrows of their kinds,
the "+" signs and the words, as they stand to each other in the figure,
with one middle and one scale for all of it (a bond as long as Meno draws
one). All of it goes beside the PDF as one step, the words selected with
the atoms. Words over an arrow are over it, and grow it to fit them, as
words put over an arrow do.

**How well**: on a scheme drawn for it - two reactants with a "+" and a
product, an arrow with words over it and under it, three compounds'
numbers in bold - and on a row of arrows of each kind, everything is read
as drawn. So is everything in 29 more figures drawn many ways:
- heads filled, barbed, curved, open, as one outline with the line, or
  filled and stroked, and lines as filled bars;
- arrows going right, left, down and at a slant;
- equilibria with half heads, with barbs, with lines of unequal length,
  and with full heads;
- retrosynthetic, dashed, crossed, thick and coloured arrows;
- words beside a downward arrow, words under an arrow with a structure
  drawn over it, and words with an x or a "+" in them, in italics, with
  formulas and footnotes;
- a "+" larger than the words, a charge's "+" beside its atom, and two
  steps one after the other.

Not yet:
- **A curved arrow** (an electron-pushing arrow's curve) is not read as
  an arrow. It is kept out of the structure it is drawn over: its curve,
  stroked or drawn as a filled outline, and its head - a dart, four
  corners, the fourth cut in from its wide end, the curve's end there -
  are no bond, no wedge and no label (a wedge has no corner cut in).
- **An equilibrium drawn with corners** is read as its two arrows, each
  a reaction's. One whose lines differ in length, one way favoured, is
  read as a plain equilibrium.
- **A scheme in a picture** - a figure that is a picture - is read by
  Meno, traced as any picture is (*A picture traced*), for its structures
  alone, each its own: its arrows, "+" signs and words are no part of any
  structure and are not put down with them.

### Structures picked from a PDF (decided 2026-10-23)

In a PDF whose structures are drawn with lines, a structure is picked as
words are: by itself, not by a box drawn round it.
- **Pointed at, it is lit whole**, as a word under the pointer is: its
  bonds and its own labels. Never another structure, an arrow, a "+", or
  words beside it.
- **Dragged out, it comes off the page as Meno's own drawing of it**,
  following the pointer, and let go on the canvas it is put down there:
  read from the lines, with its labels, wedges and charges, a bond as long
  as Meno draws one. Let go anywhere else, it goes back.
- **Each structure is taken at its own scale**: the length most of its own
  bonds are drawn at (those between two corners, where it has two or
  more), not the figure's, so that one drawn smaller or larger than the
  structures beside it comes in at the style's bond length too, wherever it
  is let go and however far the canvas is zoomed. With too few bonds to
  say, the figure's is used. A scheme taken whole by a box keeps one scale
  for all of it, its structures' bonds the length most are drawn at.
- **It comes in at the style's geometry, its arrangement kept** (the
  maintainer, 2026-10-27). Kept as drawn: which atom is bonded to which,
  where its rings are and how they are turned, the side each substituent
  and branch is on, and every bond's mark - which bond is wedged or hashed
  and its narrow end, wavy and bold bonds, a double bond's side. Made the
  style's: every bond its length, the standard angles, regular rings. A
  ring drawn unevenly is the regular one, where it is and turned as it is,
  as a fused system is; a chain goes the way it is drawn, a third of a turn
  at each atom, on the side it is drawn. An atom of four bonds in no ring
  keeps the form it is drawn in, told by all four of its angles at once, at
  the style's angles: the cross, four bonds at 90 degrees; the fan of a
  tert-butyl or a CF3, three at 60 opposite the fourth; or two at 60
  opposite two at 120, as a CMe2 in a chain - a fan drawn 70 degrees wide
  is a fan, never a cross (`inFormsDrawn`, lib/figure/fourBonds). A figure
  that draws a cross is read as a cross. A ring drawn as a chair, a bridged
  system and a cage are drawings in perspective, kept as drawn at the
  style's scale, with the bonds out of them; so is a molecule with a Haworth
  ring whose near edge is marked: its front bond bold and the two ring bonds
  that run to it wedge-shaped, which show how near they are and no
  configuration (`nearEdgeSides`, lib/figure/nearEdge) - its groups are read
  up or down, as in one Meno draws. Drawn askew, 12 degrees say, such a
  structure is stood level (`turnedLevel`), for the page reads a ring as one
  seen from above only where its front is level within ten degrees: turned
  only where every bond out of the ring goes up or down of the ring itself,
  and where all such rings of the structure are turned alike; else it is
  left as drawn, its open centres said. A Haworth ring in plain lines is kept
  where its groups, drawn straight up and down, say its configuration.
  Crowded, or crossing what the
  drawing does not cross, it is cleared, its arrangement kept; where it
  cannot be, or where its stereochemistry would read otherwise, it is left
  as drawn (lib/layout/regularise).
- **Clicked, it is selected**, and Shift adds another. Its right-click menu
  has *Copy structures* and *Put structures on the page*. Put down so, or
  dragged out of its figure or a number's card, it has the PDF's number
  under it as its compound's (docs/EDITOR-2D.md, *Numbers in words read as
  compounds'*), in the same step, where the index has read one that is its
  own (`utils/compoundIndex` `ownNumberIn`): none where the caption names
  several, where the drawing stands for its number's family, and none for a
  name (S3, A).
- **Its own labels are its**: a press on a label's letters takes the
  structure, not the text. Words outside a structure, a compound's number
  under it among them, stay text.
- **A structure in a scheme is taken alone.** The whole scheme, its arrows
  and words with it, is still taken by a box and *Read as structure*.
- **A picture**, not lines, is still taken by a box, as before.
- **What is read is taken; the rest is marked** (the maintainer, 2026-10-24,
  reversing "never read in part"). A structure with letters inside it that no
  atom took, words at an open end of a bond not read as its label, or words
  or lines of the page outside its figure lying by it, is taken still: the
  atom nearest what is not read marked unsure, saying what lies there
  ('"OTBS" lies at this end, not read as its label.'), so its note counts it
  and the chemist puts it right. A label not read stays an atom, its words as
  written, marked unsure: nothing is dropped. A piece of three heavy atoms
  or fewer that would be so marked is refused still, as before, with why -
  most likely a cut-off bit of a drawing, or none (the maintainer,
  2026-10-24); a small molecule read whole (MeOH, CO2, a lone ion) is taken
  as ever. And what is no structure - a line of words, a chart - is refused,
  with why.
- In the column first. The PDF on the page, whose presses move the view,
  comes later.

**Read from a figure** (`utils/figureNotes`, `components/FigureNotes2D`; the look as LOOK set it, 2026-10-24; shown only while parts are unsure, the maintainer, 2026-10-24): every structure taken from a figure - picked out of a PDF, or read from a box of it or a picture - keeps where it came from with its atoms (`seen`), saved with the workspace. It has a notice (WORKSPACE.md, *A thing's notice*): a small mark at its top right, as a 3D molecule's notes are - the warning sign while parts of it are still marked unsure and it is not said to be checked, else the grey ring - its words in the page's tip as the mark is pointed at, the parts unsure first, then where it came from; and where it came from in its menu:
- **What it says**: in the mark's tip, while the pointer rests on the mark, a line each: "Read from a figure: check it", and "2 parts unsure" - how many parts are still marked unsure (the dashed rings). How it was read is never said; where it came from is said in its menu (below).
- **How it looks**: the mark of a 3D molecule's notes (WORKSPACE.md, *Notes*; `components/NotesMark3D`): the warning sign a compound set's table shows before a row to check, in the same accent colour, drawn by WebGL with the page and scaled with it - 18 page pixels square (`NOTES_SIGN_PX`; a bond is 48), its line growing with it so that its "!" reads - at the top right of the structure's ink, its labels and all - its top level with the ink's top, 6 page pixels out from the furthest right the ink reaches beside it (`figureNotePlaces`, `noteCorner`), so clear of a label there, a nitrile's N, and not out in the corner of the ink's box where that is empty, where it read as under the drawing above; its words in the page's tip (`PageTip`), never under the drawing. It follows the structure as it is dragged, eased, as the magnification mark does; where the structure is shown magnified the two stand in one row, the sign first, by the same end of its ink (WORKSPACE.md, *Magnified display*). It takes the pointer in a round a little wider than itself, as one of the page's regions: a set's port beside it is pressed first, never the mark, and an atom under it is the drawing's. The frame of a set a chemist made, or of a PDF's compounds, stands a quarter of a bond past the mark, checked or not (`noteRoom`), so that a port at the mark's height does not lie on it.
- **When it goes**: when no part of it is marked unsure any longer - each part's dashed ring goes as that part is changed - or when *Checked against the figure*, in the structure's menu (a right-click on the mark gives the same menu), says it was checked: one step to undo, kept with its atoms (`seen.checked`) and saved with the workspace; the mark fades over `DURATION.base`, as what leaves does, and the dashed rings of its parts with it - drawn only on what is not said to be checked, as they are counted (`readMarksShown`); they stay in the drawing, so undoing the check brings both back.
- **Where it came from**: its mark's last line says "From <file>, p. <page>" - the grey ring's only line once none of it is unsure, or all of it is said to be checked. Its menu has the same words, greyed, over *Checked against the figure* (that item only while it is not said to be checked); the mark right-clicked opens the same menu.
- **Joined to another**: a structure stays unchecked while any atom of it read from a figure is not said to be checked - a checked one bonded to an unchecked one leaves the unchecked one's mark - and its count of unsure parts, and where it was read from, are of the unchecked atoms.
- **When it comes**: once the structure has landed, not while it is carried out of the PDF, fading in.
- **Copied**: a noted structure copied and pasted in Meno keeps its mark - it is still from the figure - and one said to be checked stays checked (`seen` goes with its atoms in Meno's own record); pasted into another program, it carries neither.
- **Its cost**: the notes are worked out again only when what they depend on changes - which atoms each bond joins, which atoms were read from a figure and which of those are checked, and whether each marked part is still as it was read (as its dashed ring is) - and where each stands only for a structure that moved or changed: dragging one structure moves only its own mark, never at each frame for all.
- **Never in a picture**: a picture of the drawing - copied as one, exported or printed - has no mark, as R and S marks are Meno's. Nor has a talk (docs/PRESENTING.md).

**In the column, as built** (`TextColumn`, `utils/pdfStructures`, `components/structureDrag`, `components/StructureFlight`):
- a page's letters and figures, for a press on them, are read once it is shown - the column still, its tiles come - once the hands rest, one page at a time, and its figures worked out once its parts have come (`lib/core/calm`; *Never in the way of a frame*): never with its turn, and never while it is scrolled. A figure under the pointer, pressed, or looked for is asked for at once and worked out at once - one read ahead and waiting for idle time is hurried - and a page whose reading failed, or a PDF gone from the column and come back, is read again;
- a figure is read the first time the pointer comes over it (`pdf_figure`, as *Read as structure* reads it), with all of its page that does not reach into it beside it, and kept - but lines whose box holds all of a structure (a page's background, a frame round it, a coloured panel behind it and its neighbours) are no lines beside it; lines crossing into it are;
- the structure under the pointer is lit along its bonds and over its labels, the cursor a hand; one picked is lit stronger;
- a press within half a bond of a structure takes it, before any words about it (a scheme's conditions set close by);
- dragged, Meno's drawing of it lifts off where it lay on the page, as large as it was there, and grows to the canvas's size over the canvas, held where it was pressed; let go there, it is put down with its middle under the pointer, one step, selected; let go anywhere else, it eases back and fades;
- clicked, it is picked; ⌘-click (Ctrl-click on Windows) adds it to those picked or takes it out, as everywhere in Meno, and Shift-click does the same, structures having no range between them (in words, Shift-click still draws the selection on, onto another page too); a link under a structure is not followed, the structure taken first; a right-click on one picks it, and the menu has *Copy structures* and *Put structures on the page* (beside the PDF, all picked in a row, one step) - no key beside them: Ctrl/Cmd+C copies words selected, never structures picked;
- one refused - a line of words, or a picture drawn too small to read, lit along its lines as traced - is never carried: a press says why, where the chemistry's notices are said; one taken with parts not read is carried, those marked.

**A structure, and where it lies** (`utils/pageStructures`):
- each figure of the page is read as *Read as structure* reads one (the
  one reading, `schemeDrawn`), and split into its structures: an atom and
  every atom bonded to it, on and on. A lone ion (Na+, Cl-) within 1.6
  bonds of a structure - or within 3, set level with the atom nearest it
  or with the structure's middle, as a salt's counter-ion is in a row
  beside it (Meno lays a salt's pieces out so, each centred on the row,
  ink to ink; measured from its label's ink to that atom's) - with no
  arrow nor "+" between them, is that
  structure's where the ions so by it make it neutral - it carrying their
  charge the other way: sodium acetate, an ammonium chloride, NMe4+ Br-,
  are each one structure. Any other ion by a structure - as near as that, or
  within the box round the figure's bonds - is its own, never a neutral
  molecule's nor taken across a scheme; one further out (a "Na+" of a
  caption or a table) is words. A lone label that is no ion - a lone
  metal - is the structure's it lies by so, and by none, words. A
  structure charged still, with an ion of the other charge within 4.5
  bonds of it that it did not take - the 3 and as far again as Meno sets
  one piece of a drawing from the next; level or not, read as an ion or
  left a word - one written as an ion though it reads as no label, a
  Bu4N+, too - with no arrow nor "+" between them - has
  each of its charged atoms marked unsure, saying so ('"K+" beside it is
  not taken with it: a counter-ion of it, perhaps.'): never a salt read
  without its counter-ion and none the wiser;
- a line of words read as a structure - its signs taken for bonds, "R2 =
  SPh", "PG = Boc", "t-BuNH2·BH3": every atom a label, all on one line,
  each bond level, with an "=" read as a double bond beside a label that
  names no element nor group (R2, PG, X; Ar there the aryl group, argon
  taking no double bond), or a label that reads as nothing, or a legend's
  term - a lone small letter, a bare number: "n = 1" - is refused, as a
  line of words, its labels named. A molecule
  written so - O=C=O, Me3Si-C≡C-SiMe3, Ph-N=N-Ph - is read;
- where each lies is its bonds and its labels' boxes, on the page;
- the pointer takes the nearest within a third of a bond of one of its
  bonds or labels, and none where an arrow, a "+" or words lie nearer.

### A compound's number (2026-11-04, under way)

The pointer on a compound's number in a PDF's text - "12", "3a", "compound
12" - is to bring up that compound's structure, read from the figure it is
numbered in, wherever in the PDF that is: the compound-number lens, built in
three parts - which number names which structure, and each PDF's index of
them; each letter's weight (*Each page's letters*); and the words that
mention a number, and the card.

- **A structure's number** (`utils/pageStructures` `compoundLabelsOf`): a
  word of a figure - drawn in it, or the page's own words within it - of a
  compound number's shape (12, 3a, 12b, 7', in parentheses or not; a
  Roman numeral of two letters or more, IV,
  XII - a lone I, V or X is an element's or a variable's; a number with its
  enantiomer's, racemate's or rotation's mark, ent-21, rac-3, (+)-12, its
  sign and dash written as typed, (-)-12 for one set with a minus or an en
  dash (2026-11-20); a supporting information's, S3, S14a, only where set
  bold, as a page's number (S14) and an excited state's are set
  plain (2026-11-20): `labelText`), lying within a bond of a structure -
  of the box
  round all of it, as a number is set under a structure as a whole, however
  its lowest bonds lie - under or over it (its middle within the
  structure's breadth) or beside it (within its height); where two
  structures' boxes are as near - the word within both, a ring's within a
  macrocycle's - the one whose bonds or labels are nearer. The page's own
  words in the figure are joined where a PDF sets each glyph apart: on one
  line (their middles within 0.3 of a glyph's height), left to right, no
  more than 0.2 of a glyph's height between them; the figure's drawn words
  first - but never a run set bold onto one set plain (2026-11-20): a
  scope table sets a compound's number bold on one line with its yield
  plain ("21, 83%, 1:1 d.r.", "From the alcohol 12, 64%"), and the bold
  number is a word of its own. Where the line is one weight, the number
  heading it before its first comma is taken (`leadingLabel`), lying the
  line's first share of its box, as many of its characters - but not
  where another number of that shape follows the comma with a comma of
  its own: a list of atoms' locants ("6', 8a', 11'") or a table's
  ("2, 4, 5"). The figure's own drawn words are read so line by line
  (`numbersIn`): a series of lines under one structure, each its number;
  a run set bold within a line, its letters' typeface bold and the rest
  plain ("R = Me, 14, 41%"), that number; each lying its line's share of
  the words' box. A number whose line sets its yield after it - a comma,
  then a percentage - may lie up to two bonds from its structure, as a
  scope table sets them (2026-11-20); a bare number stays within one: an
  NMR figure's atoms' locants, beside their shifts, lie further. Such a
  number lies under its own structure: one lying over the nearest
  structure, and under another within its reach, is the one's it lies
  under - a scope table's row of numbers, set under one row of structures
  and a little nearer the next row's tops (2026-11-20). A
  second number with its own yield on the line, after the structure's
  ("8, 72%  S3, 90%"), is another compound's - one made beside it or
  brought back - and none of the structure's, as a second number set bold
  within one line is (2026-11-20). A
  label's script - the 2 of an NH2, the 1 or 2 of an R1 or R2 - set
  within the label's box past its first letter or against its right
  side, smaller than the label and its foot no higher than the label's
  middle, is none, as no compound's number is set so. A structure read
  that reads the word as an atom's label - a number an arrow's tail ends
  at, read as an atom bonded to the arrow - is passed over, and the word
  is the nearest other structure's (2026-11-20). It is the
  nearest structure's, and none where an arrow or a
  "+" lies nearer it: a scheme's conditions ("2"), a step's number. Nor is
  a piece of a name set in another weight or as a word of its own (the 4
  of a ligand's "L4", the 24 of "24l", the 1 of "1-dodecanethiol"), an
  amount or an ordinal set with no space (5ml, 10mg, 3eq, 2nd; a 2h, set
  plainly, may be hours, and is a number only where the figure names another
  of its family, a 2a or a 2g, or its line says its R: `mayBeHours`), or a
  table's row: plain numbers in a
  column from 1 on, two or more, each with two words or more apart to its
  right and no "=" among them (`tableRows`). A structure within 1.2 bonds
  of one of twice its bonds or more is a piece of it, read apart, and takes
  no number: it is the whole's, or nobody's (`piecesBeside`). A word
  much shorter than the figure's other words (under 0.7 of their usual
  height: a superscript, a footnote's mark) is none - their usual height
  measured of its words alone, not of a structure's atoms' labels set as
  the page's own letters: an OH set larger than the one line of words under
  its structure would make that line's number seem a superscript, and a structure not
  read takes none. Written as Meno writes it: its parentheses and spaces
  set aside, a prime as ' (`labelText`). "12 h", "Table 2", "1.5" are none.

  Then each structure seeks its caption from its own side (`captionsWon`),
  so that a number written with more on its line, or on a caption's second
  line, is found too. Every line of the figure's words that is no atom's
  label is read loosely (`captionOf`): the number alone ("12", "(12)",
  "ent-12", "(±)-12", "IV"); two or three single characters set apart,
  digits then at most one letter ("1 2" for 12, "1 2 a"); the number
  heading the line before a comma, a semicolon, a parenthesis, a colon, a
  centred dot or a variable's "X =" ("12 (R = H)", "12, 85%", "12: R = Me",
  "12 R = Me", "12 · HCl"); or in parentheses after a name of at most four
  words, no display item's name right before it ("alkaloid (12)"). Where
  no punctuation follows the number at the head, it is taken too before a
  space and its yield ("12 85%", "12 92 ee", "12 yield 85%"); before a
  space and a variable - R, X, Y, Z or Ar, up to two digits or primes -
  then "=", ":", a dash or the line's end, its value cut off or its "="
  set as a dash ("12 R", "12 R1 -", "12 X: Br"); or before a space and a
  capitalised word of at least four letters, at most four words in all,
  no display item's word nor "entry" or "step" ("12 Lactone A", but not
  "12 Scheme 2"). Two or three tokens of at most two characters, at least
  one of one character, the first beginning with a digit and none a lone
  letter, that together are one number, are spaced characters too ("1 2a"
  for 12a, "1 01" for 101; never "12 h", "1 23 45", "3 80 °C"). A single
  capital letter, then the number, a comma and its yield or ratio, is a
  method's letter before it ("B 12, 80%": 12; "B 12" alone is none). None in
  a title's line ("Scheme 3. Synthesis of 12", "Table 1", "entry 4", or one
  that says what is made, "Synthesis of X (6)": its number names the
  product, wherever that is drawn), after
  a comma followed by a digit that is no yield or ratio ("2, 3", "10, 20
  nm"), before a ratio's colon ("1:1 d.r."), a yield alone ("85%"), two
  numbers ("12 (13)"), or a sentence ending in one in parentheses (more
  than four words before it, or a comma). Where the loose reading takes
  nothing, a bold run mid-line is read as above (`numbersIn`); a supporting
  information's number only set bold, as above. A number shorter than 0.7
  of the smaller of the figure's usual word and its usual line is a
  script - in a figure of words of several lines the usual word is taller
  than any one line, and a number as tall as those lines is none; spaced
  characters wider than 0.8 of their height for each character of the
  number they make (its primes not counted) are separate numbers; a formula's subscript is none, as above; and the words
  set on its line (middles within 0.3 of its height, gaps within one
  height) are read with it as one line, which must give the same number -
  "see (1) then" gives none. Two captions side by side that each begin with
  their number and say more ("10 R = Me", "11 R = Et") are lines of their
  own, however near. Each structure then wishes for the numbers in
  its places, never one an arrow or a "+" lies nearer than the structure
  does: below it - the number's top from 0.3 of a bond inside the box's
  foot (a group hanging below) to 2.5 bonds below it, its middle within the
  structure's breadth widened half a bond each side (for a number at the
  head or the end of a line longer than the structure is wide, the line's
  middle, within a bond of the structure's), the first or second line of its
  word - or, alone on its line, after a name of up to three - and between the two no other structure and no line of
  another word at least 0.85 of the figure's usual line high (a bold
  number is set apart by its weight and passes); else level beside it, its
  middle within the structure's height, within a bond of its box and not
  inside it; else above it, its foot from a bond above the box to 0.3 of a
  bond into it, its middle within the breadth; else inside the box, as a
  caption is set in the room a group hanging below the structure leaves
  beside it - its middle inside the box and below the box's middle, its
  whole line at least 0.6 of a bond from the structure's bonds, atoms and
  labels, and no bond of the structure reaching lower than the number's
  foot across the line's breadth - costed as below it. A structure read of fewer
  than three bonds - a piece read apart from its structure - wishes for
  none. The wishes are granted over the whole figure, cheapest first: the
  cost is 10 for each place past below (level 10, above 20), plus the
  distance in bonds, plus the offset of the middles over the structure's
  breadth and a bond; one number to a structure and one structure to a
  number; at equal cost the structure whose key sorts first. A structure
  not read may win a caption and then takes nothing: its caption is
  nobody's. A number from the reading above that lies inside its
  structure's box, set plain, is an atom's locant - none - where that
  structure won another number and the inside one is shorter than 0.85 of
  it, or the won one's line is set (partly) bold; a bold number inside the
  box stays where it stands in the room beside a hanging group, and is a
  position's too where it lies on the structure's lines and the number won
  stands under it, bold. Plain numbers inside one structure's box, two or
  more, and a row of three plain numbers or more on a line, two or more of
  them across one structure's breadth - a spectrum's positions, its axis -
  are positions, and number nothing (`locantRows`). So is one plain number
  alone, by a structure or inside its box and no higher than it has atoms,
  where every other number of the figure's structures is set bold
  (`maybePosition`); where nothing tells it from a compound's number, it is
  taken as one. Each structure read with
  no number left takes the caption it won, unless the reading above gives
  that same number there to another structure.

  One drawing with an R group may stand for several compounds, their
  numbers set in a column under it ("12 R = Me", "13 R = Et", "14 R =
  Ph"). From the caption a structure read has won, the column is followed
  down: the next number not granted to any structure, not a bold run
  mid-line, its top from 0.3 of the last's height above the last's foot
  to one height below it, its left edge within one height of the last's,
  its height within a quarter of the last's, and no arrow or "+" nearer
  it than the lesser of its distance to the last caption plus one height
  and the mark's own distance to the last caption; each taken goes on to
  the next. Where the structure holds its won caption's number, it takes
  each number of the column too, unless a structure of the figure has
  that number already: one structure then carries several numbers, and
  each of them shows that drawing.

  One drawing with a variable group may also stand for a whole family
  numbered by the family's number alone: "12" under the drawing, its
  members 12a, 12b, 12c told in a table, in the text or not at all. The
  drawing is 12c with its R left open, so it may be shown for each number
  it stands for (the maintainer's ruling). A structure's number is marked
  as standing for its family (`generic`) where all of these hold: the
  number has no member's letter (12, S4, ent-12, 12' - not 12a, nor a
  Roman numeral); its structure is read and shows a variable group, an
  atom labelled R, Ar, X, Y or Z alone with at most two digits or primes
  after it (R, R1, R', Ar2), or a label holding a capital R no lower-case
  letter follows (OR, NR2, CO2R - never Rh, Br); the number's middle lies
  outside its structure's box (one inside is too often an atom's locant);
  and the number stands alone on its line - the line of the word holding
  it reads as that number and nothing else ("12", "(12)", spaced "1 2"),
  and no other word's middle lies within 0.3 of the number's height of its
  middle with a gap under one height to either side. "12 R = Me",
  "12, 85%", "12 (trace)", "B 12" are not: a line that gives its variable a
  value, or says more, names one member, not the family. The mark changes
  nothing of which structure carries which number. A number's family is
  the number with the one or two letters after its digits taken off, its
  mark and primes kept (12c to 12, ent-12c to ent-12, 12c' to 12', S4b to
  S4: `familyOf`).
- **Each PDF's index** (`utils/compoundIndex`): each number, and every
  structure it is set by - its page, its figure and its key there - in the
  order of the pages, so that a compound drawn again in a later scheme keeps
  each place. Kept as figures are read, by the pointer on one or through the
  whole PDF once the hands rest (`indexPdf`): a page, then the next moment
  they rest, then the next, each page's figures read as the column reads them
  (`pdfPageLabels`), never holding up what is shown; a page that could not
  be read is gone through again the next time. It starts the first time
  the pointer moves over the PDF's words, in the column or on the page
  (`utils/compoundLens` `indexOnce`), or when the PDF's compounds are asked
  for as a set - by its menu, or by a conversation's `read` or `put` -
  hurried at once (`utils/compoundRowsNow` `readCompounds`). Once the pointer rests on a number
  the index has not placed yet, it is hurried (`hurryIndex`): someone is
  waiting, so it no longer waits for idle moments - on Windows, whose
  webview is seldom idle while the pointer moves, a page could wait half a
  second - but still reads one page at a time, the window's next turn
  between them, so a long PDF never holds the pointer up. The card asks
  it for a number's structures (`cardPlaces`): the number's own, wherever
  any is - a number's own drawing always wins; where it has none, and only
  once the whole PDF has been gone through, those of its family's number
  marked as standing for the family, in page order (12's for 12c); else
  none. While pages are still unread, a number with no place of its own
  waits as before: its own drawing may be on a page not yet read, and a
  family's drawing is never shown and then replaced.
- **A number mentioned** (`utils/compoundMentions`): the word under the
  pointer, of a compound number's shape, set as a compound's number is -
  bold, as most journals set one in their text, or after a word that names
  a compound ("compound 12", "products 3, 4 and 5": compound, product,
  intermediate, substrate, adduct, derivative, past other numbers and "and",
  "or", "to"). A plain "12" - hours, a year, a table, a reference - is none;
  so is a display item's number, however set: after the word naming a
  scheme, a figure (Fig.), a chart, a table or an equation (eq), singular
  or plural, past other numbers and "and", "or", "to" within the sentence
  ("Scheme 4" in a caption, set bold; "Schemes 2 and 3", "Figures 1-3"),
  but not one set otherwise than the item's first number ("Scheme 1, 4a",
  its 4a bold);
  with ⌥ (Alt) held, every number of that shape is. A number with its
  rotation's mark before it, (+)-12, is taken with its mark - its
  parentheses, sign and en dash are no word's letters - and asked whether it
  is set as one by the number alone (2026-11-20).
- **The card** (`components/CompoundCard`): the pointer resting on a number
  mentioned (350 ms) whose structure the PDF's figures number, a calm card
  by its word - over its line, covering only what has been read, its left
  edge on the word's and a little gap above the letters; under the line
  only where there is no room above - holds the PDF's own picture of the
  region of its page where the compound is drawn, with the caption that
  gave it its number, and under the picture its page and the pages it is
  drawn on again ("p. 1 · also on p. 4"). A number drawn nowhere but in
  its family's drawing shows that drawing with the family's own caption
  as the figure prints it - "12" under the drawing the pointer on "12c"
  brings - so it is seen to be the family's; the member's own line, in a
  table or the text, is elsewhere and not shown. It never shows
  the structure Meno read from there (the maintainer, 2026-11-13: where the
  reading is wrong, the chemist would be shown a wrong structure): that
  appears only once the compound is on the canvas, where it can be checked
  and edited. The picture is the structure's own box in its figure - the
  tightest the reader knows, not the whole scheme - joined with the region
  of the caption its number was read from, two points more on each side
  where the caption reaches past the structure: the number is shown as the
  PDF prints it, "13 R = Et" under the drawing, so that a number tied to
  the wrong drawing is seen at once (the maintainer's ruling); Meno writes
  no number of its own under the picture. The caption's region is the
  whole line the number was read from - every word read with it as one
  line, spaced characters all of them; where that line is wider than three
  times the structure's breadth (a sentence with a bold number in it), only
  the words from the gap between words nearest outside the left of the
  structure and its number to the nearest such gap on the right, never an
  edge through a word and the number's own word always whole; a number set
  inside its structure's box, its own word (`utils/pageStructures`
  `captionRegion`). Each number's caption is the line that names it alone
  (the maintainer's ruling): a number taken from a column under a drawing
  with an R group shows its own line, "28 R = Et" without "27 R = Me"
  above it, and a family's members sharing one caption block show each
  its own line, "4b, R = Cl" without "4a, R = Me". Where a number's text
  cannot be told apart from another number's - "4a,b" on one line, or
  another member of its family on its line - the whole line is shown, and
  in *A PDF's compounds as a set* its row is to check. The picture is one
  rectangle round the structure and the caption, so for a number low in a
  column the lines between pass through it. It is drawn again from the PDF at the scale
  the structure alone would be shown at - a point a pixel and a little
  enlarged where small, the structure at most 220 by 150 pixels - so the
  structure is as large as without its caption and the picture reaches
  further to hold it; only where the whole passes 320 by 240 pixels is all
  of it reduced to fit. At the screen's own resolution, so it is crisp
  (`utils/lensPicture`); PDFium draws it in its own process, so the window
  is never held up, and the card is there at once with the picture's place
  held, the picture fading in. Pictures are kept, the oldest let go
  past 48. It fades in and out (`DURATION.base`), lingering a moment so the
  pointer can come onto it. While the PDF is still being gone through for
  numbers, or the number's figure is still being read, it says so ("12
  Analyzing this PDF's figures…") and grows into the picture once it comes,
  its size and place eased, never a jump, the number fading out with the
  words it stood by (`cardHolds`); gone through whole
  and the number drawn nowhere in it, it says so in words ("No drawing of
  this compound was found in this PDF."), never a guess. Where pages are
  left and nothing goes on with them, it never says that it waits: stopped,
  it says so, with *Go on* (*A PDF being analyzed*); pages that could not be
  read, how many ("Not found: 2 pages of this PDF could not be analyzed.").
  The picture
  dragged onto the canvas - pressed on the structure or on its caption -
  puts the structure there, its number under it but nothing else of the picture, lifted from where it is drawn within the
  picture, as one dragged out of its
  figure is (*Structures picked from a PDF*: the same reading, its note and
  unsure marks) - where it was read whole; a structure not read whole is
  shown by its picture and not carried. Its page clicked shows the figure in
  the column, the structure marked a moment. A number no structure is set
  by has the card's words above.
- **In the column and on the page alike** (`utils/compoundLens`
  `mentionUnder`, read the same in both). On the page (`components/Pdfs2D`),
  a PDF's words bring a card where they can be read - at the size a long
  press there selects them (`READABLE_PX_PER_PT`), not as an icon or seen
  too small - its word's box taken through the view to the window. Not on a
  structure of a figure, which is the structure's own, as in the column. As
  the view moves, the card goes - its word is no longer where it stood -
  and comes again by the word's new place once the pointer rests there; so
  too in the column, scrolled or zoomed by a hand (`utils/compoundLens`
  `lensGoesWhenMoved`), the card eased out as when the pointer leaves. ⌥
  pressed or let go over a number reads it again, in both.

### A PDF being analyzed

While Meno goes through a PDF's pages for its compounds' numbers - begun
from the reading column or from the page, for a number's card or for
*Compounds as a set* - a pill at the window's bottom right, with all else
that is under way (LOOK.md, *What is under way*), says so: "Analyzing
paper.pdf", how much of it has been, and *Stop*. "Reading" is not the word:
it says where the chemist reads.

- **How much** is in percent of its pages, a whole number rounded down
  (`utils/compoundIndex` `analyzedPercent`): a page that could not be read
  is gone past too, it never goes back, and 100 is never said, as the pill
  goes once it is done. It keeps the room of two figures of one width, so
  the pill stays as wide as it came; a long name is cut in its middle, its
  last letters, the percent and *Stop* always there.
- **Several PDFs** have a pill each, in the order they were begun. They are
  the window's, shown whichever tab is in front; over a talk they are held
  back.
- **Stop** ends that PDF's analysis after the page under way; the pill goes
  at once. What was found is kept and used: a number found shows its card, a
  set keeps its rows. Nothing begins it again by itself - not the pointer
  over the PDF, not a set's next turn, not a conversation's call, which is
  told that the person stopped it (`indexStopped`). What waited for the rest
  says so and offers *Go on*, which reads the pages not come to, from the
  percent it was stopped at - one that could not be read is not tried again
  in the same going: a number's card
  ("Not found yet: the analysis of this PDF was stopped.") and the head of
  the set's table ("12 compounds · analysis stopped at 35 %"). *Compounds as
  a set* chosen again goes on too. A set of several PDFs goes on with the
  next of them.
- **Shut**, the PDF is analyzed no further. It is open as long as the
  workspace of some tab has it, on its page or in its column, in front or not
  (`utils/pdfsOpen`); once none has, its analysis ends as at *Stop* - the
  pill goes at once, the page under way is read still, what was found is kept
  for as long as Meno runs - but it is not stopped: opened again, it goes on
  by itself from the percent it had come to, by the name it has then, and
  nothing is asked. What the person had stopped stays stopped.
  - *Two tabs of one PDF*: the one left has it, and its analysis goes on,
    its pill never gone.
  - *Opened again at once*, the page under way not read yet: the same going,
    no page read twice.
  - *Deleted from the page*: shut, where no other tab has it; the deletion
    undone, open again. A conversation's call that waited for its pages is
    told that there is no such object, never that the PDF has no such
    compound.
  - *Pictures cut from it and sets of its compounds* do not hold it: what
    they show they have. A set being filled as its PDF is deleted keeps its
    rows, and its table's head says how far it had come ("12 compounds · the
    PDF no longer on the page, analyzed to 35 %"), with nothing to press; the
    deletion undone, it fills on. A set whose own workspace is shut is filled
    no further, nor the next of its PDFs begun for it, be that open in
    another tab; in the workspace opened again it has the rows it was saved
    with, and *Compounds as a set* fills it on.
  - *The window closed*, Meno goes, and every analysis with it.
- **Done**, the pill goes and nothing is said. Only pages that could not be
  analyzed are, in one notice for a notice's while: "2 of 40 pages could not
  be analyzed."; they are gone through again when it is asked for again.

Nothing is drawn over the PDF itself, on the page or in the column (the
maintainer's ruling): a mark there could be taken for the paper's own. A PDF
whose pages were all read before says nothing. Built in `ui/AnalysisPills`,
kept by `utils/pdfAnalysis`, told by `utils/compoundIndex` `onIndexRead`;
the shell says which workspaces there are (`App.tsx` `getDocument`,
`letGoOf`), and `utils/pdfsOpen` which PDFs are open by them, ending and
going on with each (`compoundIndex` `leaveIndex`, `returnIndex`).

### A PDF's compounds as a set

Every structure a PDF draws, numbered or not, in one set beside it: a row
for each structure, with all its numbers and every place the PDF draws it -
to check, to put on the page, to write as an SD file, to copy out, or to
wire into a step (*Conformers*, *Remove duplicates*): the rows read with
certainty from the set's own port, those to check from its *To check*.

**How a chemist uses it.**

- **Finding it.** The PDF's right-click menu, on the page or in the column:
  *Compounds as a set*.
- **Doing it.** Chosen, a set named "Compounds of" the PDF's name is put
  beside the PDF, to its right and level with its top where that is clear
  for rows as wide as it lays them, and opened as a table in the column. It
  is seen beside the column, whole across, and stays so as it gets wider
  with the compounds put in it: the view eases along, or out as little as
  needed, until the chemist presses, types or scrolls (`compoundSetFill`
  `shownAsFilled`). How tall it will be nobody knows before the pages are
  read: where the rows put in it would take it over something else on the
  page, the set glides, with all it holds, to the nearest place where the
  whole of it has room, and what stands there stays (`roomAsFilled`). It
  does so only as it was made and filled: once the chemist has moved,
  named or sized it, changed what it holds or wired it to a step, it stays
  where it is. The PDF's pages are then gone
  through for their numbers at once, not waiting for the hands to rest,
  and the set fills as each page is read; the table's head says how far
  it is ("12 compounds · analyzing the PDF, 33 %") while its pages are gone
  through, and no more once none is: a page that could not be read is left,
  not said to be going on. A figure that is a picture gives no structure,
  and the head says how many there are ("3 figures are pictures"), their
  pages where the pointer rests on it. A shape drawn across the whole page
  is a ground behind it, no figure; but one that reads as a structure from
  edge to edge, of bonds each at most a tenth of its width - a chain of
  forty carbons drawn in one line - is counted, and said as the pictures
  are ("1 drawing as wide as the page left out"; `wideDrawings`). Chosen again, the same set is
  opened, any page left gone through again, and filled on from where it
  was. On the page, too, its structures lie in the PDF's order, by page and
  then down and across it, row by row and each row from the left, in
  whatever order the pages were read. Two drawings are of one row where
  they share most of the height of the less tall one, whichever begins higher
  (`utils/downAndAcross`, the one rule for the set on the page, its table
  and the PDF's numbers wherever they are listed). One found
  later on an earlier page goes in at its place, those after it moving on.
  Once a person has a layout of their own there - a structure moved, taken
  out, put in, drawn to another size, words set among them, or more asked
  for of a conversation - what the set holds stays where it lies, and new
  ones come under it, in that order (`utils/compoundSetPage`
  `compoundsFilled`).
- **Seeing it.** One row for each structure (the maintainer's ruling):
  - its numbers as the PDF prints them - each its caption's own picture,
    drawn from the PDF, never a number Meno writes. Its letters are as tall
    as the table's own, however large the PDF sets them (lib/pdf/text
    `lettersTall`: their size, not the caption's height, which may be
    several lines); where the PDF's words cannot be read, the picture has
    the size it is printed at, or up to one and a half times that;
  - its drawing as it is on the page, which can be edited there;
  - its SMILES as Meno writes it from the drawing (*A structures set as a
    table*, docs/WORKFLOWS.md); its tip says where the drawing states
    stereo that the SMILES does not write;
  - the pages that draw it: "p. 3 · also p. 7".

  A number, or a page, pressed shows that place in the PDF in the column,
  marked a moment, as a compound's card does. The table opens in number
  order, as a reader orders numbers - 2 before 10, 4a before 4b before 5,
  a row by the first of its numbers in that order - with the rows that
  have no number after the rest, in the PDF's order: by page, then row by
  row down it, each from the left (`COMPOUND_ORDER`, the one place that sets it). A column's name pressed - *Number*, *SMILES* or *Source* - puts the
  rows in its order, up, and pressed again, down, with the chevron the
  structures table shows (`workflow/compoundOrder`, by that table's
  `sortedRows`); *Source* goes in the PDF's order; the drawing's column is a picture, not
  ordered by. A row to check has the warning sign before its numbers,
  wherever it stands, and why only while the pointer rests on the sign: a
  number the PDF sets under two different structures, a number whose
  caption names another number with it ("4a,b": its picture the whole
  line), a group filled in from what the PDF says of the number (*Its
  groups filled in*, below), or a part of the drawing Meno did not read
  with certainty (its mark on the page says which). There are no groups and no lines over
  them; the table's head counts the compounds alone ("8 compounds"), the
  signs saying which to check.
- **Sending rows on.** Rows are chosen as in any of the column's tables,
  and go on in the table's order, whichever column it is ordered by:
  - *Put on the page* copies those chosen to a set of their own, named
    "From" and this set's name, beside it where that is clear, and shows
    it. Each row is drawn as it is here, and keeps its numbers, its pages
    and why it is to check, so the new set opens as the same table, with
    the same two ports. It is a set of copies: an edit in one is not in
    the other, and nothing the PDF's reading finds later comes into it.
    Words tied to a structure on the page stay with the one they are on.
  - *Export...* writes those chosen - *Export all...* where none is - in
    Export's own card, under the button (`components/cardBeside`), an SD
    file suggested: a record each, as drawn, with its numbers, its
    pages, the PDF's name and why it is to check (docs/FILE-IO.md, *An
    SD file of a PDF's compounds*).
  - *Copy* puts those chosen - *Copy all* where none is - on the clipboard
    as text, a line each under a line naming the columns: number, SMILES
    and page ("1, 1'", "CCO", "3, 7"), tabs between - and, where the
    drawing of any of them states stereo that its SMILES does not write, a
    column that says which, *stereo in the drawing*, as a structures set's
    table has it.
- **Wiring it on.** The set gives from two ports on its right side: its
  own, half way down, gives the rows that need no check, and *To check*,
  a port's step below and named so, the rows with the warning sign - by
  the one rule the sign goes by (utils/rowCheck). Of forty compounds,
  three unsure, the three come out of *To check* and the thirty-seven go
  on. A row answered goes from *To check* to the set's own port at once,
  and only that row: an edit of its unsure part - the chemist's, or a
  conversation's kept (*Discard* leaves it in *To check*) - or
  *Checked against the figure*, which answers it whole, its number's
  doubt too. The steps wired on say *Changed · run again*.
  docs/WORKFLOWS.md, *A set that sets aside what is unsure*.
- **Asked beside To check** (`workflow/rowsAsked`). A card stands beside
  that exit while it gives any row, folded to its head: *Compare with the
  PDF*, "3 of 40 structures to check". It opens only as it is pressed, and
  then asks of one row at a time, *Earlier* and *Later* going on to the
  others; a new one never opens it. One answered gives way to the next in its
  place: the card goes from the one's height straight to the other's. It is
  the card a workflow's step asks by (docs/WORKFLOWS.md, *A step that asks*;
  components/QuestionCard2D), with the page's own figure over each question.
  - *The figure* (`workflow/figureAsked`, components/CardFigure2D) is drawn
    from the PDF, the number under it with it, its letters 13 page pixels
    tall where there is room and never under 8 - as large as they are read
    from the card. One too large for that is shown round the part in doubt,
    as much of it as fits. Drawn again finer as the page is zoomed into; a
    PDF taken off the page has none.
  - *A structure read with a doubt*: its drawing, the part in doubt lit, why
    in the words of its mark, and *Checked against the figure*, the same
    edit as that line of its menu. Its only answer, it is a button on the
    row at once, with nothing to open first (`workflow/askedCard`
    `soleAnswer`), as any question's is that has one answer alone.
  - *One number under two structures* is one question for both rows, *Which
    structure is 3?*, the two figures and the two drawings called *This one*
    and *That one*, and *Both* (of three, *All of them*). The one chosen has
    the number, and the other keeps its structure and its place without it
    (`CompoundSource.was`): neither is to check for the number any more. It
    is the chemist's word, so the PDF read on, or its pages gone through
    again, does not change it, and the doubt is not asked again
    (`CompoundSource.checked`). A row in doubt for its drawing too is asked
    about that after.
  - *Handed to a conversation*, at the card's foot once it is open, to one
    whose frame holds the set: it reads the questions, looks at the figures
    where the PDF lies in its frame too, and proposes answers, each kept or
    discarded under its row (docs/CONVERSATIONS.md, *A PDF's rows to check*).
  - *Put right by hand*, a row is no longer one to check, so nothing is
    asked of it: the questions are worked out from the page as it is, and
    kept nowhere. No line answers all at once: each is compared by itself.
  - An answer is one step to undo. What is put on the page keeps clear of the
    card, folded (`workflow/place`). A file that holds an answered number
    opens in a Meno before this with the other structure unnumbered, and is
    to be checked there as before.
- **Undoing it.** Making the set is one step: *Undo* takes it away,
  rows and all; *Redo* brings it back filled. What the reading finds is
  learnt of the PDF, not done by the chemist, and comes in as a step's
  results do, with no undo step of its own; each entry has its lasting id
  as it comes in. A row taken out of the set
  (deleted, or dragged out) is not put back, the workspace saved and
  opened again included - until the set is emptied and asked for again,
  which fills it anew, or a conversation is asked for that number. An
  edited row keeps the chemist's drawing and only gains places. *Put on
  the page* is one step too.
- **Asked of a conversation.** A conversation that may propose changes puts
  the compounds it names by their numbers in the same set - or one made as
  this one is - as one step that waits for *Keep* or *Discard*, the PDF's
  pages read for their numbers first as the menu reads them, for up to 30
  seconds, then from what Meno holds of it; the column is left as it is
  (docs/CONVERSATIONS.md, *A PDF's compounds as a set*).

**What makes a row.**

- **One structure, one row**, by Meno's identity - the rule *Remove duplicates*
  goes by. A compound drawn on two pages is one row with two sources, its
  numbers all on it. A drawing whose identity is not worked out in full
  (a wedge that does not read, a label that names no group) is a row of
  its own, never taken for another.
- **A structure drawn with no number** - a compound drawn again unnamed,
  a reagent over or under a scheme's arrow - is a row too, its number cell
  empty, its place and picture as a numbered row's (the maintainer's
  ruling). Where its identity is whole and the same as a numbered row's,
  it is one more place on that row; drawn again and again with one whole
  identity, it is one row listing every place; else - its identity not
  whole, a wedge not read - a row of its own, to check as a numbered one
  is. Its figures are those the PDF's pages are gone through for, and
  any the pointer reads.
- **One number under two different structures** is two rows, each marked
  to check, naming the other's page.
- **A family's generic drawing** - one with an R group or Ar - gives a row
  for each number set under it ("4a, R = Me", "4b, R = Cl"), its groups
  filled in where the PDF states them (below), else the drawing as it is
  (the maintainer's ruling). A number that stands for its family alone
  ("5" under it, *A compound's number*) gives a row for each member the
  PDF's text names that has no drawing of its own ("compounds 5a and 5b"),
  else a row for the number itself - only once every page is read, as a
  compound's card waits for it.
- **Its groups filled in** (the maintainer's ruling). Where the PDF says
  what a number's R is, its row is that compound's own structure: the
  family's drawing with the group in the R's place, every other atom and
  bond where the figure has it. So it goes on as any compound does - into
  *Conformers*, into an SD file. It is always a row to check: the sign
  says "To check: R = Me filled in (p. 3)", the page being the one that
  says so, and the group has the dashed ring of a part not read with
  certainty, until it is said to be checked or the group is changed.
  - *Where it is said.* First the number's own line under the drawing
    ("4a, R = Me", "4a (R1 = OMe, R2 = H), 85%"): its row comes filled in
    as its page is read. Where that line says none, the rest of the PDF,
    once every page has been gone through - the row waits till then,
    rather than change: just after the number in the text ("Nitriles 5a
    (R = OMe) and 5b (R = CF3)"), or in a table with a column headed by
    the group's name (R, R1, R', Ar, X) and one of the compounds' numbers,
    row by row. An *Entry* column's numbers are no compounds'.
  - *What is filled in.* One group, whole, as a label typed on an atom is
    read (Me, t-Bu, CO2Me, 4-MeOC6H4), or an element with its hydrogens
    (H, Cl, OH, NH2, the O or NH of an X in a ring) where the bonds there
    are as many as it has. Every place in the drawing with a group stated
    is filled in by its name, in a label too: OR, SR, NHR, CO2R, RO.
  - *What is never guessed.* A value that is no one group ("alkyl"), or a
    list of several ("R = Me, Et"); a place with no group stated, the
    others then left too - never half a structure; two places of the PDF
    that disagree. The row is the family's drawing then, its R and all.
  - *One with the same structure.* A compound filled in and one the PDF
    draws whole are one row where their structures are the same, shown as
    it is drawn whole. If the whole drawing has another number, the number
    that was filled in is to check: "4a with R = Me filled in (p. 3)".
- **Not made a row**: a structure in a figure that is a picture (numbers
  read from pictures are not taken, nor are their structures), and a
  structure that could not be read - a numbered one counted in the
  table's head, its pages on hover.

**A paper and its supporting information.** Two PDFs or more, selected
together, give one set (the maintainer's ruling): the structures and their
numbers are often in the one, the data under those numbers in the other.

- *Asked for* by *Compounds as a set* on the selection's right-click menu,
  over *Combine into one PDF*. The PDFs are taken in the order they are read
  on the page, and read one after another, the head naming the one being
  read ("analyzing SI.pdf, 10 %"). The set is named by them:
  "Compounds of paper.pdf and SI.pdf", of three "Compounds of paper.pdf and
  2 more PDFs". Where one of them has a set, the others are added to that
  set, one step, its name following unless it was changed; a set filled from
  just these PDFs is opened again. Of one PDF, its own set is opened before
  one it shares.
- *One compound, one row*: the same structure under the same number, in
  whichever PDFs, with every place. The same structure under another number
  in another PDF is another row, and each is to check, saying so: "the same
  structure is also S3 (SI.pdf, p. 7)"; *Remove duplicates* takes them for
  one. A structure drawn with no number is on that structure's row where
  there is one alone, else on a row of its own.
- *One number, two structures* is two rows, both to check, each saying which
  PDF has the other: "3 also numbers a different structure (SI.pdf, p. 5)".
  A number in a supporting information is not always the paper's.
- *A number with no structure* in one PDF, set by a structure in another, is
  on that row: the page that first names it is one of the row's places. On
  none where two rows have the number, nor where the PDF sets the number by
  a drawing of its own that could not be read. Named surely, as a compound's
  number in the text is (*A compound's number*), and not just after a year,
  where a bold number is a journal's volume, nor where it counts something
  else ("Step 1", "General procedure 2", "Page 3") or is a piece of another
  number ("3.1", "7.26"). One that begins a line as a heading's does ("2.
  General"), or ends or begins a page's first or last line, may be a
  heading's or the page's own: it is taken only where nothing names the
  number more surely, and is to check, saying so.
- *Numbers written otherwise*: spaces, primes and dashes aside, a number is
  the same only where it is the same whole. "12 a" with both bold is 12a;
  where it may be 12 and the word "a", it is neither. S12 is never 12, nor
  12A 12a.
- *Groups filled in* are each PDF's own: a family's drawing is filled in from
  what its own PDF says, the PDF named with the page. A compound filled in
  in one and drawn whole under that number in another is shown as drawn
  whole, and is not to check.
- *What waits*: a row that a page still to be read may join to another PDF's,
  or draw whole, comes once every page has been gone through, so no row
  comes twice. The rows are the same whichever order the PDFs are in, and
  whether they are added one at a time or all together: a drawing with no
  number leaves a number's row where a PDF added since gives its structure
  another, a place only named goes where one sets the number under another
  structure, and a group filled in is no longer to check where one draws the
  compound whole. One difference is left: two rows of one structure under two
  numbers, which a PDF added since sets under both, stay two, since a drawing
  on the page is never taken off it; both are to check, "another row of this
  set has the same places".
- *Which PDF*: in the table's *Source*, each PDF's name, shortened where it is
  long, before its pages; a page pressed shows that PDF there. *Source*
  orders by PDF, then by page. *Copy* has a column more, *PDF*, and an SD
  file names each PDF with its pages. A set of one PDF's rows says pages
  alone, as before.
- *Undoing it*: the set's making, or the PDFs added to it, is one step; the
  rows an added PDF gave go with it.
- *A PDF taken off the page*: its rows stay, their places said to be of "a PDF
  no longer on the page", and a number it sets still counts, so the other
  PDF's row stays to check.

**Where its rows are kept.** Each row is a structure on the page, a member
of the set; the record it carries (*A structure drawn's record*,
docs/WORKFLOWS.md) holds its sources, each a lasting reference to a region
of the PDF (lib/chem/reference: `pdf:<SHA-256>/<page>/l,t,r,b`) - the
structure's box, its caption's, its number, the place the text names a
family's member, and why it is to be checked. They are saved with the
workspace and read back as data, a source whose region does not read left
out and counted; two rows joined by an edit keep both's sources. The set
itself says which PDFs it is filled from and every place a row was put
from (`WorkflowSet.compounds`), so that a row taken out stays out; a set
of a workspace saved before it said so is told as the PDF's by its rows'
sources, and says it from the next filling on. A set of rows put on the
page says it is filled from none.

**How it is built.** `utils/compoundIndex` (the PDF's index of its
numbers, which now says when it grows, how far through its pages it is
and whether it is going through them now, and which figures were
pictures), `utils/compoundSet` (the rows, pure), `utils/statedGroups` (what a page
states of a number's groups, and a drawing with them filled in, pure),
`utils/compoundSetPage` (the set on the page, filled), `utils/compoundSetFill`
(the menu's command, and the filling as the index grows),
`utils/compoundsJoined` (several PDFs' rows as one set's, and the numbers a
text surely names, pure),
`workflow/CompoundSetTableBody` (the table), `utils/compoundSetPage`
`chosenAsSet` (*Put on the page*), `utils/compoundsExported` and
`utils/compoundItems` (what *Export...* writes), `workflow/rowsAsked` and
`workflow/figureAsked` (what is asked beside *To check*, and the figure
beside it, pure), `utils/rowCheck` (which rows are to check, for the
table's sign, the *To check* port and that card alike;
the ports' rows: flow `wiredMembers`). The known answers are read
from a PDF made of Meno's own drawings by the figure script
(scripts/figure), printed with its words kept as words, and read by the
app's PDF reader (`utils/compoundSetPdf.test.ts`); the SD file written
from its rows is read back atom by atom, by Meno's reader and by one that
knows only a record's columns (`utils/compoundsSent.test.ts`).

**Not yet.** Of several PDFs: a family drawn in the one whose groups only
the other states keeps its R, and a member drawn whole in the other is a
second row under that number, both to check; two rows already in a set that a
PDF added since shows to be one compound stay two, both to check. A family's generic drawing whose groups are not filled in goes
into a step as drawn, its R group and all, so *Conformers* cannot make it
in 3D. Not filled in: a place written NR2, whose 2 may be how many; a group
with two bonds that is no element (NMe, CMe2 at an X); a number that shares
its line with another ("4a,b"); a group named before its number ("the
methyl ester 4a", "R = Me (4a)"); a table set in two halves side by side.
A set filled by an earlier Meno keeps its rows' drawings: emptied and asked
for again, it is filled anew. Each figure is read as the
column reads it, when the hands rest: a set asked for while the chemist
goes on working fills a little later. The set grows downward as rows come,
and may come to lie over what is under it. A row put from a drawing that
is read otherwise later - its box another - is a place not seen before,
and comes in again even if it was taken out.

### A picture read (part B, built 2026-10-11)

*Read as structure* reads a figure in a box of a PDF that is a picture -
Meno finds no lines in it - and any picture on the page that is not a
film, by Meno's own reader first, traced (*A picture traced*, since
2026-11-18). Where Meno reads nothing, its line says why and, where the
chemist chose a plugin for the role *Structures read from pictures*
(Settings, *Chemistry*) or added one, offers it by name: "Read with ...".
Only then does the plugin read it. The first time, the plugin is set up
as any is: Meno asks first, saying what it downloads, how large, and from
where.

**The plugins** - folders of their own, neither knowing of the other;
each one's code installed from its makers' repository at a fixed commit,
pinned by the archive's hash, and its trained model fetched by Meno:
- **MolScribe**: code under MIT (github.com/thomas0809/MolScribe, 7296a30);
  its trained model under MIT (huggingface.co/yujieq/MolScribe), 1.13 GB;
  53 packages, about 290 MB on a Mac, 310 MB on Windows.
- **MolNexTR**: code under Apache-2.0 (github.com/CYF2000127/MolNexTR,
  6f6502b); its trained model under Apache-2.0
  (huggingface.co/datasets/CYF200127/MolNexTR), 1.13 GB; 54 packages,
  about 290 MB on a Mac, 310 MB on Windows.

Each about 1.5 GB to download, about 2.2 GB kept; for macOS and Windows
(their locks leave out torch's GPU libraries for Linux).

**How a picture is read**: the plugin's model reads it, and Meno lays
what it read on the picture - the same for any plugin that fills the role
(`lib/figure/inkFit.ts`, then `lib/figure/picture.ts`):
- the picture goes to the worker as a PNG or a JPEG - a PDF's box drawn by
  PDFium at 200 dpi, a picture on the page as it is shown - and the model
  reads its atoms and bonds. The worker gives them as the model does: each
  atom's place, its symbol, each bond, and the model's confidence in each;
- **where its atoms lie** (Meno): the models give them across the picture
  as they cropped it, or across the structure itself, each way - they
  learnt from both - so Meno stretches and moves them, each way, until the
  bonds lie on the picture's lines and the atoms on what is drawn. A
  pixel is drawn where its red, green and blue come to less than three
  times 160; how far from the ink each bond's middle (from three tenths of
  it to seven) and each atom lies is counted up to 20 pixels; the
  structure's extent is tried over the ink's, and 4 % and 8 % in from its
  edges, as is the model's crop with its white; then each way's scale and
  place are stepped by 4 % of the scale, halving, for 80 rounds or until a
  step is under 0.05 pixel;
- **wedges** (Meno): the models say only which end of a wedge or a hash
  lies nearer - a wedge narrow at one end is a hash narrow at the other -
  so Meno looks at the picture for which end its ink draws narrow: how far
  the ink (any pixel under three times 210) reaches to each side of the
  bond, up to 15 % of its length, between a quarter and nearly half of
  the way in from each end; a wedge under 6 pixels long, or whose wider end is under
  1.5 pixels wide, or whose ends differ by less than a quarter, is not
  told. Where it cannot tell, Meno draws it narrow at the end that can be
  a stereocentre. An end with no other bond (a methyl, an H, a group's
  label) is never a stereocentre, so a wedge seen narrow there, its other
  end bonded on, is taken as one whose narrow end could not be told: a
  label, or a wide end drawn short of it, misleads what is measured;
- **atoms**: an element as the model reads it, with its charge (its
  notation's hydrogens and stereo marks are not a label); a group's name
  read as a typed label is; an atom the model gives no symbol, a carbon;
- the rest as a figure's lines are: the structure in Meno's units, beside
  the PDF or the picture, selected, as one step.

These numbers were set on pictures made for the purpose, and are kept as
they were when the workers worked them out; their basis is still to be
stated.

**Tied to the picture**: an atom read from a PDF's box keeps its place on
the page, as part A's do; one read from a picture on the page keeps its
place in the picture, in its pixels (`seen` without a page), ringed there
as it is in the drawing, and lit from there.

**Marked as unsure** (the same dashed ring as part A's, going once the
part is changed): an atom or a bond its model reports less confidence in
than its plugin declares for that model (the role's `unsure` in its
manifest, with what it was set on: PLUGINS.md), an isotope - seldom drawn,
so likely misread - and an atom the model gives no symbol. Each model's
confidence is its own, not on one scale with another's, so each plugin
declares its own. What a model reports low confidence in is marked, so
that a mark is a hint, not a check.

**How long**: a picture takes well under a second on a Mac's processor
once its model is loaded, which the first picture waits for - a few
seconds, and about a minute the first time a computer loads it, as macOS
looks over each new library (the workers say they are ready at once, so
that this does not count against a worker's start).

**What the workers do besides**: each reads one picture at a time, in its
one process; what a model prints as it reads goes to stderr, stdout being
Meno's answers; and a package reading never loads, pyonmttok, is left out
of MolNexTR's lock. Each takes the atoms and bonds its model predicts and
leaves the model's own step of writing them as SMILES and a molfile
undone (`graphs_unwritten`): Meno does not use what it writes.

Not yet: a picture with several structures, or a scheme, read as more
than one structure; Linux.

## In order

0. **A trial, kept off main** (done, 2026-10-09; *The trial*, above):
   - PDFium bound, in its own process, on the Mac and on Windows, and the
     Mac's signed app loading it;
   - how long a paper's first page, and a tile, take to show, and how
     fast pictures go from the process to the window;
   - one canvas drawing the workspace and the column, a page going from
     one to the other;
   - how a word broken across a line's end is found.
1. **A PDF on the page** (built, 2026-10-09; *As built*, above): opened,
   dropped or pasted, held and saved; its stack, coming up as it is zoomed
   into, its pages turned and spread.
2. **The column on the canvas** (built, 2026-10-09; *As built*, above): a
   PDF read there, joined to its stack; its page number and links; texts
   still in HTML beside it until step 5.
3. **Text and search** (built, 2026-10-09; *As built*, above): selecting
   and copying, on the stack and in the column; *This PDF* and *All PDFs*;
   words dragged out onto the page.
4. **Pictures**: from image files and the clipboard (built, 4a,
   2026-10-09; *As built*, above), and figures dragged out of a PDF
   (built, 4b, 2026-10-09; *As built*, above); moved, scaled, turned,
   tied to their source.
5. **Texts drawn with WebGL**: first a small trial of typing alone,
   Japanese through the IME on a Mac and on Windows, shown before the
   rest; then a text's sheet on the page, the column's text and its
   typing drawn by Meno, and its colouring; and words on the page written
   in place drawn by Meno too, so that they break into lines as they will
   be kept (the maintainer, 2026-10-09).

Each step is a pull request of its own, checked in the built app on the
Mac (and on Windows for steps 0, 1 and 5). Then stage 5 (*Stage 5*,
above): the paths and letters a PDF's vector figure is made of read
straight from PDFium (part A, built), and a picture read as a structure by
a model, as a plugin with consent for its weights (part B, built), each
drawn beside its figure and tied to it.

## Not yet

- **Pictures in Export and *Copy picture*** of the drawing. They come
  when it is clear how a picture should go into a picture of the
  drawing (EMF, SVG, PDF).
- **Annotating a PDF** (highlights, notes on its pages). Notes go on the
  page beside it instead.
- **Opening a PDF from the web**, by its address or its DOI.
- **A polymer's repeat unit read** from a figure, its count an n: it is
  marked as not read (*A figure read*, *Marked as unsure*). One counted
  with a whole number is read, written out so many times.

## Questions

None left open (2026-10-09). The specification as a whole is for the
maintainer to agree to before step 0's trial is shown.
