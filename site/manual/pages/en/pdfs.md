# PDFs

How to put a paper on the page, read it beside your work, take its structures out as structures you can edit, and make new PDFs from its pages.

## Opening a PDF {#opening}

- Drop a PDF on Meno's window: it is put down where you drop it, as an icon with its name under it. Several can be dropped at once.
- Or press and hold the *Save* button at the top right of the window, or right-click it, and choose *Open…* (⌘O on a Mac, Ctrl+O on Windows).
- Right-click the PDF and choose *Show full size* to see its pages as a stack on the page; *Minimize to an icon* makes it an icon again.
- On a PDF shown full size, a drag moves the view, as on empty space. To move the PDF, press and hold anywhere on it until it is taken up - the whole PDF - and drag it. A click selects it.
- *Delete PDF*, on the same menu, or the Delete key with the pointer over it, takes it off the page.

## Turning pages {#pages}

- With the pointer over a PDF shown full size, ← and → (or Page Up and Page Down) turn its pages. As the pointer rests on the top page its corners fold: click the right one for the next page, the left one for the page before.
- *Previous page* and *Next page* are on its right-click menu too.
- *Spread pages* lays its pages out side by side, and *Gather pages* stacks them again. Pages dragged to places of their own go back into rows with *Put pages in rows*.
- With its pages spread, click a page to select it alone. Drag it, or press the arrow keys, to move it to a place of its own; it lines up with the other pages and with what is near it. Delete puts it back in its row. *Cut* and *Copy* take the whole PDF, not the page alone. Click the PDF's name to select the whole PDF.

## Reading {#reading}

Double-click a PDF, or choose *Read* on its right-click menu. It opens in a column on the right of the page, its pages one under another, with a tab at the top for each PDF or text you are reading.

- Turn the wheel to scroll; pinch, or hold ⌘ (Ctrl on Windows) and turn the wheel, to zoom. On a touch screen, drag with one finger to scroll and pinch with two to zoom. ← and → go a page at a time.
- Click the page number to go to a page; double-click it to fit the pages to the column's width.
- A link in a PDF opens only from its right-click menu, in the column and on the page alike: right-click the link and choose *Open link* for a web or mail address, or *Go to page 3* (with its own page number) for a place in the PDF. A click on a link does what a click elsewhere on the PDF does. To come back from a place gone to, press ⌘[ (Alt+← on Windows) or the mouse's back button.
- *Fill the workspace* (⇧⌘F, or Ctrl+Shift+F) gives the column the whole window; *Back beside the canvas* puts it back.
- A PDF or a Markdown text that you open from Finder or File Explorer begins that way: in a tab of its own, its pages or words over the whole window. *Back beside the canvas* shows the page, where the file lies as an icon.
- As the column opens, or its left edge is dragged, the page moves with it: what you saw whole stays whole beside it, made smaller only where it must be. Close the column and the page is back as it was.
- *Hide texts* closes the column, and the PDF stays on the page. *Show texts*, on the right-click menu of empty space, opens it again.

A text file or a Markdown text (.txt, .md) dropped on the window is read the same way, under a tab of its own beside the PDFs. Click a tab to show what it holds, and the × on it to stop reading it. A Markdown text is shown formatted. A link in it opens only from its right-click menu, as a PDF's does: right-click the link and choose *Open link* for a web or mail address, or *Go to “Results”* (with the heading's own name) for a heading in the text. A click on a link does what a click elsewhere on the words does. While its tab is chosen, the top of the column has a button marked `</>`, its tip *Show source*: a click shows what the text is written in, and a second click, its tip now *Show formatted*, goes back.

A shell script (.sh, .bash, .slurm, .pbs, .sge, or a text whose first line begins `#!` and names a shell) is shown in colour, with the lines a queue reads (`#SBATCH`, `#PBS`, `#$`) set apart from comments. In a Markdown text a footnote (`[^1]`) is shown as a small raised number, and its note at the foot of the text: right-click the number and choose *Go to note*, and to come back right-click the arrow after the note and choose *Back to the text*.

## Finding words {#find}

While a PDF is on the page, right-click empty space and choose *Find in PDF…* (⌘F, or Ctrl+F). A field opens at the top of the column: type what to find, and choose *This PDF* or *All PDFs*. Enter goes to the next place it is found, Shift+Enter to the one before, and Escape closes the field.

A text in the column is searched with the same field. Click in the text, then press ⌘F (Ctrl+F); words selected there are put in the field. Case does not count. The places found are marked in the text, and Enter, Shift+Enter and Escape work as for a PDF. A Markdown text shown formatted is searched as it reads.

## Taking structures out {#structures}

Structures drawn in a PDF with lines and letters, as journals draw them, are read by Meno itself, with no plugin.

- In the reading column, point at a structure: it lights up. Drag it onto the page, and it is put down there as a structure to edit like any you draw.
- Or click structures to choose them (⌘ or Shift and a click for more), right-click, and choose *Put structures on the page* to put them beside the PDF, or *Copy structures*. A structure put on the page has its number from the PDF under it, where Meno has found one that belongs to it alone.
- Select words in the column and drag them onto the page: they become text there, and *Show in the PDF*, on the text's right-click menu, goes back to where they came from. To copy them instead, press ⌘C (Ctrl+C on Windows), or right-click and choose *Copy words*.
- On a PDF shown full size on the page, hold ⌘ (Alt on Windows) before you press, then drag across its words to select them. While the key is held, the pointer is the text cursor over words.

A structure read from a figure has a small mark at its top right. Point at the mark to see where the structure came from. While Meno is unsure of some of it, the mark is a warning sign, and it also says "Read from a figure: check it", with how many parts are unsure. Compare the structure with the figure; when it is right, right-click one of its atoms or bonds, or the mark, and choose *Checked against the figure*.

## Compounds by their numbers {#compounds}

A paper names its compounds by numbers. Rest the pointer on one in the text - a **12** set in bold, or the 12 of "compound 12" - and a card opens beside it: a picture of where the PDF draws that compound, its number, its page, and the other pages it is drawn on, as "p. 2 · also on p. 5".

- Drag the picture onto the page: where Meno read the structure whole, it is put down there, as when it is dragged out of its figure.
- Click its page to go to the figure in the reading column; the structure is marked there for a moment.
- A number set plainly, not in bold and not after a word like "compound", brings a card while ⌥ (Alt on Windows) is held with the pointer on it.
- While Meno is still going through the figures, the card says "Analyzing this PDF’s figures…". When the number is drawn nowhere in the PDF, it says "No drawing of this compound was found in this PDF."
- While Meno analyzes a PDF’s pages for their numbers, the bottom-right corner of the window says so and how much of it is done, as "Analyzing paper.pdf 35 %". It goes when the analysis is done. If some pages could not be analyzed, a notice says how many.
- Press *Stop* there to end the analysis. What Meno has found so far stays. To analyze the rest, press *Go on* on the card of a number not found yet, or above the table of the PDF’s compounds.
- The analysis ends by itself once the PDF is open in no tab. Open the PDF again while Meno is still running, and it goes on from where it was.

The card comes in the reading column, and on a PDF shown full size on the page once its words are large enough to read.

## All its compounds in one table {#compound-set}

Right-click a PDF and choose *Compounds as a set*. Every structure Meno reads from its figures is put in a set beside the PDF, clear of what already stands there, and the set opens as a table in the reading column: a row for each compound, with its numbers as the PDF prints them, its structure, its SMILES and the pages that draw it. The rows come as the pages are read.

- Click a number or a page to see that place in the PDF.
- A warning sign before a number says the row is to be checked; rest the pointer on it to see why. Compare the structure with the figure. When it is right, right-click one of its atoms or bonds on the page and choose *Checked against the figure*.
- The rows to be checked can also be gone through one by one beside the set. Click *Compare with the PDF* at its right side: each is shown under the figure as the PDF prints it, with the part Meno is unsure of highlighted. When the structure is right, click *Checked against the figure*. Where the PDF gives one number to two structures, click *Choose…* and pick *This one*, *That one* or *Both*; the other structure stays, without the number. A structure you have corrected yourself is not asked about.
- Where a paper draws a family of compounds once, with an **R**, each number has a row of its own. If the PDF says what its R is, as "4a, R = Me" or in a table with an R column, the row is that compound's own structure with the group filled in, and has the warning sign until you have checked it. Where Meno finds no one group, the drawing keeps its R.
- Figures that are pictures give no structures. The top of the table says how many there are, as "3 figures are pictures"; rest the pointer on it to see their pages. So it does for a drawing as wide as its page, such as a very long chain, as "1 drawing as wide as the page left out". Draw a box round one in the PDF to read it.
- To take a compound out, delete its structure on the page. It is not put back.

A paper and its supporting information can share one table. Choose both PDFs, right-click one of them, and choose *Compounds as a set*.

- A compound with the same number and the same structure in both PDFs is one row. If only one of them draws the structure and the other names its number, the row has both places.
- *Source* says which PDF each page is in. Click the page to see it there.
- A number that stands for different structures in the two PDFs has a row for each, both with the warning sign. So does a structure with a different number in each PDF.
- If one of the PDFs has a table already, the other is added to it.

Click rows to choose them (Shift and a click for a run of them, ⌘ or Ctrl and a click for one more). Then, at the top of the table:

- *Put on the page* copies the rows chosen to a set of their own beside this one, in the table's order.
- *Export…* writes the rows chosen, and *Export all…*, when none is chosen, every row. An *SD file* has a record for each compound, with its structure as it is drawn, its number, its pages, the PDF's name, and why it is still to be checked, if it is.
- *Copy*, or *Copy all*, puts their numbers, SMILES and pages on the clipboard as text, to paste into a spreadsheet.

## Figures as pictures {#figures}

- In the reading column, drag across a figure, or where there are no words, to draw a box; a click in a figure takes the whole figure. On a PDF shown full size on the page, hold ⌘ (Alt on Windows) before you press, then drag across a figure or where there are no words; while the key is held, the pointer is a cross there.
- Drag the box onto the page for a picture of it, or right-click it for *Copy picture*, *Put picture on the page* and *Read as structure*.
- *Read as structure* puts the structure in the box beside the PDF. Meno reads it itself, whether the figure is drawn with lines or is a picture - a scan, or a figure saved as an image. A picture on the page has *Read as structure* on its right-click menu too.
- Where Meno reads nothing, it says why. If a plugin that reads structures from pictures has been added ([Plugins](plugins#roles)), *Read with* and the plugin's name is offered then, and the plugin reads the picture only when that is chosen.

## Writing on a PDF {#writing}

On a PDF shown full size, choose *Write on it* on its right-click menu. The pen's card opens, with *Pen*, *Marker* and *Eraser*; *Done*, or Escape, ends it. What you write stays on its page.

## New PDFs from its pages {#making}

Meno never changes a PDF it was given: each of these makes a new one, put beside it as an icon.

- *Page numbers…*: numbers at the foot of every page - 1, 2, 3 or S1, S2, S3, from the number you choose, at the left, in the centre or at the right. *Make numbered copy* makes it.
- *Pages…*: its pages in a row. Drag them into another order; choose some (a click, Shift and a click, ⌘ or Ctrl and a click, or their numbers typed under *Select pages*, such as 1-3); *Turn left*, *Turn right* or *Take out* them. *Make new PDF* makes it; for the pages chosen alone, the button beside it says how many, as *Extract selected (2)*.
- Choose two PDFs or more, right-click one of them, and choose *Combine into one PDF*.
- *Save as PDF…* saves a PDF as a file, where you choose.

## Printing {#printing}

- With a PDF in the reading column, press ⌘P (Ctrl+P on Windows), press the printer button at the top of the column, or right-click the PDF and choose *Print…*. The system's own print dialog opens; where to print, how many copies and which pages are chosen there, and *Save as PDF* in it makes a file of every page.
- A PDF whose author does not allow printing cannot be printed: the printer button is greyed and its tip says "Its author does not allow printing." *Print…* on its right-click menu is greyed for the same reason - a PDF can say whether it may be printed, and Meno keeps to what it says.
- On a Mac, the first print asks to find devices on your local network. That is the system looking for printers: printing to a PDF file works whichever answer is given.

## Kept in the workspace {#kept}

A PDF on the page is saved in the .meno file with the workspace, so the workspace opens again with it, wherever the PDF itself has gone.
