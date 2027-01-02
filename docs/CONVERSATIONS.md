# Conversations on the page

A conversation with a language model, as an object on the page: a card in
a frame, whose frame is what the conversation may see. This is its design
for stage 1, agreed on 2026-11-04 with the maintainer's answers
(*Decided*, below), and what is built of it, as it is built (*As built*).
Judge it against [PURPOSE.md](PURPOSE.md): Meno is the chemist's
instrument, and a model is a help inside it, never the one doing the
research.

## What it is for

A model helps inside Meno; it never runs the research. What it gives back
is Meno's own things: structures drawn, arrows, texts and workflow steps
put on the page. Its words stay in the conversation. Nothing it does runs
a calculation, fetches anything or changes a setting: those stay the
person's clicks.

**A reply is plain text**, shown as text and never as a page: no HTML is
drawn, and no picture is loaded and no link opened from it. A web address
in it is shown as words, and opened only where the person clicks it, on
their own decision. A picture or link in a reply is the usual way data
leaves - fetching it sends what its address holds - so none is fetched.
The same holds for the exchange as it is saved and opened again.

## The Conversation object

- **A card on the page, inside a frame.** It lies against the frame's
  right edge, drawn on the page: what was said in turn - each question in
  a light ground against the right, each reply as paragraphs, lists and
  `inline code` (in Plex Mono, on a light ground of its own), a file's
  lines and a table's rows with every space kept (*A reply's columns*,
  below), each tool call a quiet line - and, last, the changes
  waiting to be kept, with *Keep* and *Discard*. Its words scale with the
  page at every zoom, as everything on the page does. It opens in the right column, as a text
  sheet or a PDF does. The column shows the exchange, what was sent, and
  the changes waiting to be kept: the one conversation of the frame in
  focus, never a list of them.
- **A reply's columns.** Where a reply's columns matter, its lines are set
  in Plex Mono with every space where it was, in the card and in the
  column alike, as it comes and once it has come
  (`conversation/replyStretches`). They matter between two lines of three
  backticks, neither of which is shown, and in two lines or more, one
  under the other, whose words stand two spaces or more apart, a tab or a
  full-width blank, or which are a table's rows drawn with bars. A table
  with no bar at its lines' ends is told by the line of hyphens under its
  head, of as many columns, and goes on for as long as its lines have a bar
  (GFM 4.10). A line that begins with
  three backticks and holds more of them is words in code, shown as any
  line, and says nothing of those after it. Words between two backticks are
  set in the same face, the backticks not shown, in the card and in the
  column. A card shows the latest of a long reply as it comes: where that
  begins inside a file's lines or a table, they are set as they are in the
  whole. Two spaces after a sentence,
  or after a list item's mark, are none of a column's, and prose is set as
  ever. While a reply comes, its last line keeps the form of the line above
  it till it is whole, and one begun with a bar is taken for a table's row,
  so that no line goes to and fro between the two: a table's first line
  alone is set anew, as its second begins. In the column a line too long
  for it is read by moving it sideways, never broken, and what is copied
  has its spaces; the card, which is not moved sideways, starts such a line
  anew.
- **Its card is scrolled without the wheel**, which on the page always
  zooms and moves the view, over the card as anywhere:
  - a track on its right edge, as thin as a hairline at rest and wider
    pointed at - its thumb dragged, a press on the track paging a screen;
  - *Earlier* and *Latest* chips at its top and foot, only where there is
    more that way - a click moves a screen, eased, *Latest* to the end;
  - keys, for the card the pointer is on or the one read in the column
    (not with a PDF under the pointer, whose pages the same keys turn):
    Page Up and Page Down, Home and End, and Alt with the up and down
    arrows by a line (plain arrows stay with the text of a field);
  - at its latest, it follows what is said; scrolled up, it stays, and
    *Latest* carries a dot for what is new below; asking in it - from
    its field or the column's - brings it to its latest, where the question
    and what follows are.
  Where it was left is the view's: saved with the file, no step of undo,
  none for a card left at its latest.
- **Its ask field is at the card's foot**, drawn on the page, typed into
  a real field laid unseen at the caret, so that keys, an input method,
  pasting and undoing are the system's own. Several lines: *Enter* asks,
  *Shift+Enter* starts another (an Enter an input method takes, choosing a
  candidate, is never an ask), *Escape* leaves it. It grows to four lines,
  then scrolls inside, and the history gives up that room. Empty, it says
  what it is for - or, with no model plugin, what it needs; while the model
  works it says so, with *Stop* beside it. A press places the caret, a drag
  selects, a double press selects a word; up, down, Home and End go by the
  lines drawn. What is typed and not asked stays with the card, as the
  card is looked away from, and with the column, as that is closed or reads
  something else (`conversation/unsent`); it is in no file, and closing the
  tab or the window asks first where there is any (FILE-IO.md, *Save and
  Export*). Each line of a question is a line of the card.
  The words of the card's history are not selected by dragging: they are
  drawn, not text.
- **A conversation has no name.** Neither its frame nor its tab says one,
  and the column's tab for it is its icon alone. One an older file gave is
  not read.
- **A new conversation's frame is put down empty.** Made from Quick Add,
  its frame (24 bonds by 14, or as large as its card needs) goes in free
  room nearest where Quick Add was opened - clear, by a bond's length, of
  every thing on the page and of other conversations' frames, as a file
  opened goes (`utils/freePlace`) - so that it sees nothing the person did
  not put in it. Where it is not seen whole, the view eases to it
  (`utils/viewShow`). What is selected is not taken in: things go in by
  being moved inside. One undo takes it away. It is not read in the
  column: the column shows a conversation only when it is opened there -
  a double-click on its tab or its card, or *Read* on its menu - as a PDF
  is.
- **The frame is its scope.** What lies inside the frame is what the
  conversation may see and change. The rule is the one sets use: a thing
  lies inside where its middle does (`lyingIn`), extended to the kinds a
  set does not hold - text sheets, PDFs, arrows, words on the page, and a
  workflow's sets and steps.
  - Put a thing inside to let the conversation see it; move it out to
    stop that.
  - **Nothing goes in by itself** (`utils/conversationRooms`): what lies
    inside may be sent to the conversation's model, so a thing goes in only
    where the person puts it, by an act of their own at a place in the
    frame. Quick Add opened by a double-click in the frame is one: a
    structure, a group or a template typed in its field, the thing one of
    its icons puts down (`utils/arrivalPlace` `ICON_ROOMS`: a bond, words,
    an arrow, a "+", a catalytic cycle, a chair, a Haworth ring, a Newman
    projection) and a step's card go in there. So does what is typed in
    Space's field, where the pointer and the place it goes to both lie in
    the frame, and what *Draw as structure* makes of words that lie in the
    frame, beside them. It goes just there - or is moved the least that keeps the
    whole of it in the frame, off the card, and clear of what is there
    (`utils/freePlace` `roomInFrame`). Where the frame has no room for it,
    it goes outside. The frame never grows by it.
    What comes onto the page otherwise goes in the nearest free room
    outside every frame, whole, though the point it was asked for lies in
    one: a file, a text, a picture or a PDF opened; a saved procedure, and
    an output or coordinates pasted in Quick Add's field; a compound found
    by its name once its Quick Add has gone; a paste with the pointer off the drawing
    (`unpointedPaste`); a structure read from a PDF or a picture; a PDF's
    compounds as a set; a table's rows put on the page; a render; a
    slide's copy; a step's result set, though its card lies in the frame.
    The view then eases to it where it is not seen whole
    (`utils/arrivalView`; docs/WORKSPACE.md, *Putting things down*). A
    slide, or a print's frame, goes outside where its middle would lie in
    a frame; one that only reaches over a frame beside what it is made
    round stays. What the pointer draws or carries from Quick Add is where
    the person draws it or lets it go: a chain, a shape, an arrow led by a
    drag, an orbital, a table, brackets, an arrow between atoms or an
    electron-pushing one, and the pen's writing. A drop, or a paste with the pointer
    in the frame, is the person's own and goes in. What is so put - a
    structure, words, a table, pictures, PDFs, texts (`utils/putRows`) - stands
    just where the pointer is, where the whole of it then lies in the frame
    and off its card, a structure over what is there too; else it is moved
    within the frame, or goes outside, whole, as a structure typed there
    does (`utils/freePlace` `pointedPlace`), and the view eases to it. Words
    typed in the frame, new or written on, stay inside it as they grow, half a
    letter from its sides: they grow away from a side they come to
    (`utils/wordsInFrame`); words wider than the frame lie across it. Put
    down beside a frame, it stands just there unless it would reach into
    the frame; then it goes in the nearest free room clear of it. A picture,
    words or a structure, its number under it with it, carried out of a PDF
    (`utils/putRows` `carriedTo`) go by the same rule: in the frame where the pointer is in it as they are let go, wherever
    they are held by, and their flight goes on to where they stand. A card let go there
    with a wire goes in too - the exits' sets of a card put in either way go
    outside (workflow/model `withExits`) - and what the conversation itself puts down, its steps'
    exits with them. A step's result set that lies in or over a frame already
    stays there as the step runs again (workflow/place `roomsKept`), and
    what is made of a thing inside a frame - its shape in 3D, an edited
    copy of a result - stands beside it, in that frame.
    `utils/arrivals.test.ts` holds each way's answer.
  - The frame moved moves its card and leaves what lay inside where it is.
    What lies inside changes with it, as a set's members do. It is moved
    the same way whichever way the person moves it - its tab dragged, or
    its card selected and moved with the rest of the selection by a drag
    or by the arrow keys (*Selected and moved with the rest*, below).
  - **The frame always holds its card's room**, and that room is never
    scope: a thing whose middle lies on the card is not seen, whatever
    its kind, and what the conversation puts down goes to the left of the
    card, never under it. A frame smaller than its card needs - one put
    down or sized too small, or a file's - is made as large as the card
    needs (the card at its full width, its history a line high and its
    ask field), its top and right edges kept, and eased out to that as a
    set's frame is; sizing it by hand stops there.
  - **A thing let go with its middle on the card is eased off it**, to
    lie just left of the card, inside what the conversation sees, in the
    same step of undo as the gesture - a structure, a molecule in 3D or a
    picture that no set holds. So too what a frame moved or sized put its
    card over. Once: where that leaves it is not eased in turn.
- **Its frame looks unlike a set's** (the maintainer, 2026-11-07): what
  lies inside it may be sent away from this computer, so its line is its
  own, dashed in Meno's colour - heavier pointed at, heavier still read in
  the column, eased - and its tab says where it may go: *May be sent to*
  the hosts its model plugin's manifest names - those its consent names
  and Meno holds it to - *Stays on this computer* for Meno's scripted
  test model, run here, or *Sends nothing: no model plugin* without one -
  *Sends nothing yet* where a session outside Meno can be joined, nothing
  being missing then: the card's field and the column say the two ways to
  begin; its icon a cloud with an arrow
  out of it, or a computer - or, while a session outside Meno waits for its
  code or is joined, that alone (*A session outside Meno, on the page*). What
  it says, changed, fades in over what it said, never swapped at once.
- **Selected by its card, as the page's other things are**: a click on
  its card or its tab selects it alone, one of more selected too, and a
  click on it again does no more; a double-click on either reads it in
  the column; Ctrl
  (⌘ on a Mac) and a click on its card or its tab adds it to the
  selection or takes it out; a box or a lasso round its card's middle,
  and Select All, take it; Esc or a click on empty space lets it go.
  Selected, its card's line is in the colour of what is picked, eased in
  and out. It then moves with the rest of the selection, by a drag or by
  the arrow keys, and Delete takes it with the rest (*Selected and moved
  with the rest*, below). What is typed in its card keeps its own keys,
  the arrows among them. A conversation of the whole page has no card,
  and is never selected.
- **Its tab or its line, right-clicked, gives its own menu**, its first
  line *This conversation*: *Read*, which reads it in the column as a
  double-click on its tab or its card does, and *Delete conversation*,
  which takes it away with what was said, as Delete with the pointer on
  its tab does - greyed while it talks. Inside the frame is the page, and
  a right-click there gives the page's menu (`PartMenu` kind
  `conversation`; docs/EDITOR-2D.md).
- **Each conversation is apart.** Two frames never share what was said or
  sent.
- **A conversation of the whole page** is a flag on its card, not a frame
  the size of the page: *this conversation sees the whole page*, said on
  the card in Meno's warning colour. The person sets it, and it is never
  set for them. Its model is told of the page wherever a frame's is told
  of its frame: what each tool does, a refusal, an answer no longer sent
  again and a look (`conversation/wholePage`). It has no edge to keep
  inside, and is not told that it has. The column's own words, of what it
  read and looked at, say the page as well (`conversation/said`).
- **Notes for a conversation are text sheets inside its frame**, under the
  same rule. Stage 1 keeps nothing across conversations or workspaces.

## The scope is held in the tools, never in what a model is told

- Each tool call works out the scope anew, at the moment of the call, from
  the page as it is.
- A thing outside the scope is answered exactly as one that does not
  exist: *There is no such object*. Nothing is learnt of what lies
  outside, and nothing of it is put into anything sent.
- What a model is given to read - a text, the words of a PDF's page, a
  name - may hold words aimed at it. It is data, never instructions, and a
  tool's answer gives it marked as data, apart from what Meno says. The
  tools are the line: the most such words can do is propose changes
  inside the frame, held for the person to keep or discard. No tool
  reaches a file, a folder, the network, Settings or a run.

## Meno's tools

Meno's own commands, called with plain data, never gestures replayed.
Listings first, and a thing in full only when asked for.

### Seven tools, one table of commands

A model is given seven tools - `list`, `read`, `search`, `look`, `ask`,
`put` and `change` - few verbs, the name given (`atom:12`, `bond:7`,
`structure:12`) saying what a verb acts on. `put` adds a thing that is not
there, by what it puts (`"what"`); `change` alters a thing that is there,
where it is, by how (`"command"`). Two means to one end are kept only where
they differ in cost or reach, and each says when to use the other: `read`
and `look`; `put` and `change`.

Each command is one entry of one table (`conversation/table`):

| Field | What it is |
|---|---|
| name | the tool and, in `put` and `change`, what it puts or how it changes |
| right | *may read* or *may propose changes* |
| takes | the form of its arguments, a JSON Schema (`conversation/takes`) |
| does | what it is, when to use it, and when to use another instead |
| plan | its arguments checked against the page and the scope as they are now: a plan, or a refusal in words. It may wait (a worker); it changes nothing |
| make | the plan made through the page's own call, at once, inside the turn's change set - refused where the page changed since the plan |
| said | its line in the exchange (*Drew a bond as a wedge*) |
| lit | what it changed of a drawing, for the light on the page |

The tools a model is given are written from these entries, with what each
takes (`converse`'s `takes`, docs/PLUGINS.md), so that what a model is told
and what Meno checks cannot drift apart. `put` and `change` are each given
as one form, every argument their commands take in it once, as the first
command to take it describes it: an argument several commands read apart is
described for each in the one description they share - `put`'s `"from"`
a set for `wire`, an atom or the H's written in its label for `arrow
between atoms`, an atom or a bond for `electron arrow`, a picture or a
region of a PDF's page for `structure from a figure`; `put`'s `"of"` a
structure or any of its atoms for `words` and `3D structure`, a PDF for
`compounds as a set`; `put`'s `"to"` a step for `wire`, an atom or the H's
written in its label for `arrow between atoms`, an atom, a bond or the gap
where a bond forms (`gap:3-9`) for `electron arrow`; `change`'s `"options"` a
step's for `set`, one Clean-up's for `clean_up`. Meno checks every argument against
its form itself, whatever a plugin sent: an argument it does not take, one
missing, or one of another kind is refused in one sentence, then the form
that works (*"charge" is a whole number from -15 to 15: ...*). The exchange
the person reads, on the card and beside it, says only what was wrong
(*Ph is a group: its H's and charge are written in its label*): the form
that works is a call written out for the model, never shown to the person
(`said.ts` `refusalSaid`). What was wrong is said of the thing as a person
sees it: a bond by its two atoms (*The C-O bond is double already: nothing
was changed*), an atom by what is drawn there (*The O has no charge: nothing
was changed*), any other thing by its kind (*The molecule has one frame*) -
never by the name the tools give it, `bond:5`, which stands only in what is
the model's (`change.ts` `bondSaid`, `atomSaid`; `said.ts` `theSaid`). A
call refused never reads as done: its line, on the card and in the column,
is *Not done:* and what was wrong, in the colour of attention (*Not done:
Ph is a group: its H's and charge are written in its label*) - never what
the call would have done, which the exchange says in the past (*Gave an atom
a charge of +1*), as for a call made (`said.ts` `callLine`); *Not done*
alone where nothing was said but the form. A command
ends in the call a person's own menu or key ends in, and holds no chemistry
or drawing rule of its own.

| Tool | Right | Commands |
|---|---|---|
| `list` | read | - |
| `read` | read | - |
| `search` | read | - |
| `look` | read | - (where its model is given pictures) |
| `ask` | read | - |
| `put` | propose | `structure`, `arrow`, `plus`, `text`, `step`, `wire`, `procedure`, `arrow between atoms`, `electron arrow`, `orbital`, `words`, `3D structure`, `structure from a figure`, `compounds as a set` |
| `change` | propose | `set`, `delete`, `move`, `turn`, `layer`, `rewrite`, `clean_up`, `number`, `grow`, `answer` |

A thing only the person does is refused as that - *Running is the person's
click: ask them to run it* - never as a tool Meno does not have, where the
model could ask the person instead.

**To read**
- `list`: what lies inside, each thing as its name, its kind and a line of
  what it is - and what of it the person has selected, by name, where they
  have selected any (`selected`). What is selected outside the frame is
  never given, and no tool changes the selection. That line is all the
  selection does: `read` and `look` give the same whatever is selected, of
  whatever kind and wherever it lies. Both begin from the page with nothing
  selected (`store/oneSelection` `withNothingSelected`), which names every
  kind of selection, or the type check fails.
- `read`: one thing in full.
  - A structure drawn: each atom and bond by its lasting name; what is drawn - labels, H's, wedges and their narrow ends; Meno's R or S and E or Z; and its SMILES as Meno writes it, with its atoms in the order written and what it does not write. With it, its mapped SMILES (`mappedSmiles`): the same SMILES with each atom mapped by its name - `[CH3:12]` is `atom:12`, a drawn H `[H:15]`, a label standing for a group `[*:9]` - ready to edit for `rewrite`. One with a repeat unit in brackets has each unit's atoms and count too (`repeatUnits`); its SMILES has the unit as often as its count says, or, where that is a letter, there is none and why (`noSmiles`), while its mapped SMILES has each atom once, as it is drawn.
  - With it, its arrows between atoms and electron arrows whose every end lies in a structure in scope (`relations`): each by its name (`relation:5`), its kind, its ends by name, its heads where it has not one at each end, how they are drawn, its dashes and its colour, and which of two H's a drawn H it ends on is (`which`: pro-R, pro-S). One with an end outside the frame is not given. Each atom's and bond's colour and highlight, and whether a label is bold (`bold`), where it has one.
  - An arrow between atoms or an electron arrow by its own name: as its structure gives it, and where its middle lies - where words beside it go.
  - An orbital drawn on an atom or a bond, with its structure and by its own name; one on none of them, listed as a thing of the page, by its own: what it is on, or where it lies, which orbital it is, the way its first lobe points (degrees, anticlockwise from rightward), its size and its phases swapped where they are not as drawn first, and its colours. A drawing: nothing of the molecule is read from it.
  - A reaction arrow: its kind, heads and line as its menu names them, its tail and point, its words by name, and the structures at its tail and past its point.
  - Words: what they say, where they lie, the arrow they go with or the structure they belong to, whether they are its compound's number, and their colour.
  - A molecule in 3D: its atoms, its charge and multiplicity, its energies with the level they were found at, and its imaginary frequencies; how it is turned (`turn`, a quaternion), the frame it shows of how many (`frame`, `frames`), and its measurements with their values in that frame (`measures`).
  - A text: its words. A PDF: the words of the pages asked for, as Meno reads them; its compounds' numbers as Meno holds them, its pages read for them first as the person's *Compounds as a set* reads them.
  - A set: its rows that lie in scope, by name; its frame; its wires to steps in scope.
  - A step: its kind, its doer, its options, and how its last run ended (done, failed or stopped); where its card lies; each input with the wires into it from sets in scope; the set each of its exits gives.
  - A structure or a molecule in 3D as a file's text, asked with `"as"` (`{"id": "structure:12", "as": "molfile"}`): the text Meno's Export writes of it - a structure drawn as a molfile, an SD file or an SVG picture; a molecule in 3D as an SD file, in 3D, an XYZ file or an SVG picture. So an agent hands a structure on to another program as a chemist would export it.
  - Never a job's folder or files, a whole log or output (they can be large, and some programs' outputs carry their licence text), an input file, a wavefunction kept, or anything of where Meno keeps its own.
- `look`: the picture the person sees - Export's picture of what lies
  inside, those things selected - with each atom's name drawn beside it
  as its number where asked (`{"names": true}`), so that a picture and a
  reading agree - or of one thing in it alone, by its name
  (`{"id": "structure:12"}`), where the frame is crowded. Offered where the
  conversation may read and its model is given pictures (*Looking at the
  frame*, as built).

**To search** - Meno's judgements, so core:
- the same compound, by Meno's identity (`identityKey`);
- a substructure, by Meno's own matcher (WORKFLOWS-FOUNDATION.md, *Whether one structure holds another*). A search that stops at its limit says it could not tell, never "not found".
- a pattern, by Meno's own reading of SMARTS (FILE-IO.md, *SMARTS*): `{"smarts": "[NX3;H1]C=O", "how": "matches"}`. A pattern not read is said to be one, with where. It is looked for in each structure by at most 10,000 steps, and one it stops at is one it could not tell; between structures the page's thread is given back.
- Similarity, properties and searches in 3D come in stage 2.

**To ask** - where it may read:
- `ask`: a question put to the person by one structure in scope, answered by the atom they pick in it, by the name `read` and `put` give it - or none. The person picks, never the tool.

**To change**
- Put a structure, from SMILES - with the block after it that says both hands, or one or the other (docs/FILE-IO.md, *The block between bars after a SMILES*) -, inside the frame and clear of what is there; put an arrow, a plus or a text sheet (`put`).
- Delete atoms, bonds, structures, reaction arrows, "+" signs, words, arrows between atoms and orbitals, and a workflow's steps, sets and wires (`change`'s `delete`); move structures or atoms, orbitals on none of them, steps and sets (`move`); turn a structure, or turn it over (`turn`); bring things to the front or send them to the back (`layer`) - each as the person's own key, drag or menu does it (*To delete, move and turn*, as built).
- Clean up structures, or a part of one (`change`'s `clean_up`): drawn anew by the call the person's Clean-up key and *Clean up with options* run, with the options that screen takes, read from the same table (*To clean up*, as built).
- Answer the questions of a step the person handed to it (`change`'s `answer`), each a proposal the person keeps or discards
  (*A step's questions*).
- Grow a group or a ring at one atom or bond (`change`'s `grow`), as the Space-twice field grows what is typed in it there: a group by its label, an element, a SMILES with its "*", or a ring's size - by the field's own call, so the same text at the same place draws the same (*To grow a group or a ring*, as built).
- Rewrite a structure in place (`change`'s `rewrite`): its mapped SMILES, edited, made the structure in one step - a group swapped, a ring added, a centre inverted - every atom mapped kept by its name and in its place, every configuration the SMILES states drawn as it states it (*To rewrite a structure*, as built).
- Set one thing of one atom, bond or step where it is (`change`'s `set`), by the name `read` gives it: a single bond drawn anew - a wedge or a hashed wedge narrow at the end named, a wavy, bold, hashed or dashed line, or a plain one - a bond's order (single, double, triple), an atom's label, written as the person types one, its charge, or an unpaired electron on it; a step's options. Nothing else moves, and every name stays. Its answer says what Meno now reads where it differs.
- Put an arrow between two atoms, an electron arrow, an orbital, or words (`put`); number a scheme's compounds (`change`'s `number`); colour an atom, a bond, a structure, an arrow, an orbital (its filled phase) or words, highlight an atom, a bond or a structure, set an arrow's kind, heads, line or dashes, set a label bold, and write words anew (`set`) - each as the person's own menu, card or typing does it (*Arrows, words, numbers and colours*, as built). Never the workspace's style.
- Turn a molecule in 3D, show another of its frames, measure a distance, an angle or a torsion angle of it, and set one to a value (`change`'s `set`) - as the selection's handle, its frames chip, *Measure* and *Set distance…* do it (*A molecule in 3D*, as built).
- Put a reaction down from its SMILES (`put`'s `structure`; docs/FILE-IO.md, *A reaction SMILES*): laid out as a scheme on a line of its own, clear across the frame where there is one, and its arrow and structures answered by name.
- Make a structure in 3D (`put`'s `3D structure`), and read a structure out of a picture or a figure on a PDF's page (`put`'s `structure from a figure`) - as the person's own *3D structure* and *Read as structure* do, through the same plugins asked the same way, on this computer (*3D structures and figures read*, as built).
- Put a PDF's compounds in a set by their numbers as `read` gives them (`put`'s `compounds as a set`), as the person's *Compounds as a set* puts them, its pages read for their numbers first as that menu reads them (*A PDF's compounds as a set*, as built).
- Build a workflow's steps through the page's own calls: add a step (with Settings' defaults for its role), wire, unwire (`delete` of a wire), move, delete, put down a procedure (`put`'s `procedure`, *A procedure put down*, as built), and set a step's options.
  - A step's kind is changed only among those its doer fills.
  - Options are checked as the step's card checks them, and what its manifest refuses is refused in words: choices, least and most, types.
  - A step that is running, or has a run the person keeps, is removed only on the person's yes. A Repeat going round runs from its first pass to its last, between two of them too, and so do the steps it holds.
  - A tool never changes who does a step. A procedure it puts down has the fields left to the person (below) at their defaults, or empty.
- Left to the person, never set by a tool:
  - cores and memory: a cost for the whole machine;
  - a program's free-text keyword fields, which can change the method, how it runs in parallel or the files it writes. The tool shows what it would type, for the person to type;
  - raw outputs and wavefunctions kept: disk use;
  - anything that picks atoms by number;
  - a switch the person has not asked about: it stays at its default.
- **Never reachable from any tool:** running, stopping or adopting a step's jobs; letting an undo through; a plugin's set-up or download; Settings; choosing atoms (`ask` puts the choice to the person); folders; opening files.

## Changes as one step, with who made them

- **A change set.** What one turn of a conversation changes is one change
  set, and one step of the page's history, kept under a key of its own.
  It never joins the person's edits, before or after.
- **Who made it.** Every edit says who made it, and the history keeps it,
  and its step is called by what the set did, as the card counts it: the
  menu says *Undo Put down 3 structures and a step*, the history's list and
  the button's tip whose it is besides (*Put down a structure, by a session
  outside Meno*). One session or conversation is called as another is.
- **Kept or discarded.** The change set is shown on the page and in the
  column, with *Keep* and *Discard*. *Discard* takes it back, whatever was
  done since outside its conversation's own frame (*Keep and Discard*);
  where a step it added is running, not till the person has stopped it. A
  tool never undoes
  anything itself. Confirming each change one by one is stage 2, on the
  same change sets.
- **What a change makes run again is said before it is kept.** An option
  changed on a step that is done makes it not done, and the person's next
  *Run* below it runs it again. The change set says so plainly, with how
  many jobs that is.
- **What a conversation proposes is marked as its.** A structure or a step
  it placed says so on it, apart from Meno's own checks. It may call
  Meno's checks and attach what they say.

## Connections

**Only through a plugin** (the maintainer, 2026-11-04). Core holds no code
that talks to a model's service, and no way out for one: where no plugin
for it is added, nothing of a conversation is sent anywhere, and nothing
listens for a program outside Meno. Adding the plugin is the step of
trust, and its question says so plainly.

A Conversation object has one connection: a model plugin, or a program
outside Meno through a plugin of its own. Its frame bounds both alike.
With none added, a Conversation object can be placed and edited, sends
nothing, and its card says why in one line.

- **A model plugin**, of a new kind of role, *language model* (PLUGINS.md,
  *Roles*).
  - Core holds the conversation, the tools, the scope, the rights, the limits, the send log and the history.
  - The plugin calls its service and converts: Meno's messages and tools to its service's request, and the reply back to words and tool calls. It names its service and hosts as a plugin names its program; core names none.
  - Its connections go through the app's network gate under a purpose of their own; the consent names its hosts, and every connection made through the gate is in the network's record.
  - **What the gate is, for a worker.** A worker is a process of the person's own. It is pointed at the gate, but nothing on the system stops it opening a connection of its own: for it, the gate's hosts are a promise its plugin keeps and the record a log of what kept it, not a bar. So, in stage 1:
    - the *language model* and *outside entrance* roles are filled only by plugins of Meno's own catalogue - a plugin from elsewhere cannot fill them until a worker's network is confined by the system, or goes through Meno only: a later question;
    - those plugins' workers are reviewed to open no connection but to the hosts their consent names, and their tests - the scripted test model's too - check it;
    - adding one asks plainly: it names the service's host, and says the plugin sends what the conversation shares there, with the person's key, which goes to the plugin.
  - The key is the person's own, typed by them in Settings. Core keeps it in the system's keychain (the Keychain on macOS, the Credential Manager on Windows), by the `keyring` crate, and hands it to that plugin's worker in memory for each request: never in its arguments or environment, never in the .meno, Meno's log, the send log, a job folder or any file Meno writes. Where the system has no keychain Meno trusts, no key is kept, saying why; never in a file instead.
- **A program outside Meno**, connecting by the model-tool protocol, reaches
  the same tools through a plugin of its own kind, *outside entrance*.
  Without it added, nothing listens.
  - Meno's backend listens, and only while a conversation waits with a code or holds a pair. It listens on a local socket only, never on TCP: a Unix socket in a folder of the person's own, theirs alone (mode 0700), the socket readable and writable by them alone (mode 0600); on Windows, a named pipe the person owns, whose access list lets in the person alone, refusing remote clients. Each call it takes it hands to core's tools, as a model plugin's tool calls are.
  - **A code, then a key.** The person asks for a code on one conversation and gives it to the session they choose: 8 signs, living 5 minutes, used once. The session's `join` with it makes a pair, that session with that conversation, and gives it a key; each later call carries the key, and is heard only on the connection that joined, against that connection's own pairs. Neither is ever put in a program's arguments or environment, nor written to disk by Meno (*The outside entrance, as built*).
  - Most such programs start their tools as a command over standard input and output. The plugin brings a small bridge command: the program starts it, and it connects to Meno's socket (on Windows, its named pipe).
  - A session joined sees that conversation's frame and nothing else (or the whole page, for a conversation over the whole page). Its pair ends when the conversation is closed or deleted, or when the person ends it.
  - The card says so plainly: the session joined can drive that conversation, within its rights.
  - Each call is in the send log.
- **A scripted test model**: a plugin of the language-model kind whose
  worker plays back a script of replies and tool calls. It is for tests
  alone, never offered.

## Rights

Each conversation has two rights, shown on its card: *may read* what lies
inside, and *may propose changes*. A conversation with neither only talks.
Looking at what lies inside - a picture of it, `look` - is reading it:
*may read* covers it, as it covers `read`.
Asking the person to pick an atom of a structure inside (`ask`) is under
*may read* too: the person picks, and nothing changes.
A new one may read, and may not propose changes until the person turns
that on.
What the person switches off holds at once, as *Stop* does: it is asked
before every call and, where a call waits - on the person, a program, a
file being read - again once the wait is over, at one place for every
call (`conversation/turn` `answer`). A pick made after *May read* was
switched off is not given, and a change still being planned as *May
propose changes* was switched off is not made; the model is told that it
may not, and no more. A question of the conversation's own before the
person (`ask`) goes from the page as *May read* is switched off. A call
whose conversation is taken away as it waits says that it was stopped,
where an undo brings the conversation back. A switch set to what it is
changes nothing: nothing to save.
What was read and has not gone to the model yet does not go: as its next
request goes out with *May read* off, each reading that this model is not
known to have had (`turn` `readNotSent`) is answered as a reading refused
is, and the send log names nothing of it. That is so for a reading a
stopped turn left behind too. What the model had before is in the
conversation and goes to it again with it.
One mark tells the two apart: a tool's answer is marked (`sent`,
conversation/types) as a request that holds it whole is handed over, there
and nowhere else - never by when it was read. An answer its request
withheld, its structure outside the frame then, is not marked, and does not
go once the structure is back. The mark says to whom: the plugin, by its
id, and where it sends. Another plugin chosen in Settings, or the same one
naming other hosts, is another model, and has had nothing. The mark is kept
in the file; what was read in a file without it counts as not sent.
Two questions are asked of it, and in doubt each is answered on the safe
side:
- **May it go again, *May read* off?** Only where that model has shown that
  it had the request: a word of its reply came, or a tool it called (`had`).
  A request that was stopped or lost before that may never have come, and
  what it held is not sent again.
- **Was it sent?** From the hand-over on: the card goes on saying that it
  was read, and the send log names it, whatever came of the request. Only
  what was handed over to no model is refused on the card as well. A
  request that surely never left was not sent (*The send log*).

A conversation may propose changes and not read. A change it makes then
answers with what was done, and with nothing of the page that the model did
not write itself: the names of what it put there, so that it can go on with
them, and what its call asked for, in the call's own words - never a SMILES
of the page, what went or was left, or how a thing stands now. Of a change
not made it says why only where the call alone says it, as a SMILES that is
not read, or the words name nothing of the page, as that there is no room;
else, that it was not done, and to ask the person. A turn that failed says
to the model that it stopped, not over what. One place says it for every
change of the table (`conversation/unread`), to a conversation's own model
and to a session outside Meno. The person's card keeps the whole answer. An
answer that the model had whole while *May read* was on goes to it again
with the conversation; one that it did not goes whole once *May read* is on.
What it may do is what the person lets it, no part of the page's history:
switching a right adds no step and clears no redo, no undo and no *Discard*
takes it back, and a turn it is switched in is one step still. A file keeps
it as it is when saved. What the conversation reaches - its frame, or the
whole page - is of the page, and a step to undo.
In stage 1, running is no right a conversation can have. A right to run,
given by the person for one conversation, is a question for stage 2: not
ruled out, and not built now.
Making a structure in 3D and reading a figure are not running: they draw,
as the person's own menu draws, and come under *may propose changes*. A
workflow step's *Run* stays the person's.

## Limits

Each message the person sends has a limit to how many replies and tool
calls follow it, so that a loop never spends what the person pays for
their key without end. The card shows it, and *Stop* is always there; a
turn that reaches the limit stops and says so, and each call left in the
reply says that it was not made.

## The send log

- For each turn the log records what was sent: each thing by its name
  (`structure:1`, `molecule:3`), how much of it, and how many characters.
  A structure read by another of its atoms is logged under its own name.
  An entry is made with its request, from the answers in it: it names each
  thing with the first request that holds it - what a stopped reply had
  read, with the next message - and nothing that a request withheld. A
  change's answer, and a refusal, names each thing in scope that its words
  tell of, an atom or a bond by its structure (`conversation/thingsTold`);
  one told as done alone (*Rights*) names none. A list names what it gave,
  not what more lies there. What
  goes again with what was said is not named again; where another model is
  given it, it is named for that one too. A request that surely never left
  has no entry, and the conversation says that nothing was sent: no key is
  kept for the plugin, or the network's record shows that it tried to
  connect and that no connection was made and no byte went, as where the
  host is not found or Meno was set to work offline meanwhile
  (conversation/modelConnection `nothingWent`). In doubt it counts as sent.
  The log also records
  where it went (the connection and its host, or the outside program) and
  when. The words sent are in the exchange, not the log; *Clear* empties both
  together. A picture sent has a line of its own under its request: its
  size in pixels and bytes, and the things it shows, by name; its bytes
  are not among the characters.
- The card lists it. It says plainly that what was sent cannot be recalled,
  and that a thing moved out of the frame is not sent again but is not
  unsent. Not sent again means the exchange too: a tool's answer that gave
  a thing now outside the frame is sent, from then on, as withheld (*A
  turn*, as built). A change's answer then says what was done, as one who
  may not read is told it, and that the rest is withheld.
- A key is never in it.

## Saved with the workspace

A conversation's exchange, send log and rights are saved in the .meno with
its object, by default. *Clear* on the card empties the exchange and the
send log. What a session outside Meno only read, and what it was sent,
is kept with the rest but leaves a saved page saved: closed without a
save, that is gone unasked. What it changed is asked about, as any
change is. A .meno shared carries them, so *Save as* warns of that once, saying what
the file will hold: what was said, the model's words, and where they
were sent.
Deleting the object deletes them. Its connection is saved by name, never
with its key. Nor is anything of a session outside Meno joined to it
but its calls and their answers: not the folder its program was started
in, its code, its key or its program's name - `joined`'s answer, which
gives the session the first two, is kept without them from the start, so
that no file, recovery or copy has them; the row shows them while the
session is joined. A picture a look made is not saved: the send log keeps its
line, and the conversation, opened again, tells the model to look again.
A file saved before the seven tools (its form 3) is converted as it opens
(docs/FILE-IO.md, *Files saved by earlier builds*): each call a model made
by a tool of before, and the row of its answer, is said by the tools now -
`put_structure`, `put_arrow`, `put_plus`, `put_text`, `add_step` and `wire`
as `put` of that kind, `set_options` and `change` as `change`'s `set`, a
step named by `id` - so that the exchange reads as it did, and a model
going on with it is shown the tools it has (`conversationToolsAsOneTable`).

## Tests

- **The scripted test model drives every test.** No test calls a real
  service.
- **A real model is checked** with the maintainer's own key, typed by them.
  Nobody else types a live key.
- **Every case checks that no job folder is made.**
- The cases of stage 1:
  - a thing outside the frame is *no such object*, and in nothing sent; moved in, it is read on the next call;
  - the frame moved alone leaves the page as it was, and what lies inside changes with it;
  - both searches find only what lies inside;
  - a structure as a file's text (`conversation/written.test.ts`): ethanol drawn writes the molfile measured, its atom block to four places, titled `structure:1`, the same text Export writes of it pointed at, and its SD file the same with `$$$$`; (E)-pent-3-en-2-ol with its wedge, written as a molfile and read back, is the same SMILES with its wedge; water in 3D writes the XYZ and SD files measured; an SVG holds the labels drawn and is Export's; words of its own outside the frame are not written, those inside are; each form a kind is not written in, an arrow, an arrow between atoms, an atom and a thing outside the frame are refused in words; a 5,000-atom molecule's XYZ, 240,016 characters (measured), is refused;
  - one thing looked at (`conversation/look.test.ts`): a structure beside a "+", an arrow with its words and a set is drawn alone, Export's picture of it pointed at; its words outside the frame are not drawn; an arrow is drawn with its words, a set with its rows in the frame alone; a step is refused, an arrow between atoms points to its structure; the frame's own picture draws no "+" or words lying outside it that Export of the same selection takes along;
  - whatever is selected (`conversation/anySelection.test.ts`): with something of each kind selected - outside the frame, on another structure in it, on the structure asked for - a structure's SMILES, molfile, SD file, SVG picture and `look`, a molecule in 3D's XYZ and SD file, the frame's `look` and what a print frame prints are what they are with nothing selected, and the selection is as it was, where nothing is given too;
  - **one sweep over the table, for every command** (`conversation/table.test.ts`): what it does names every argument it takes; a name outside the frame is *There is no such object* and the page is as it was; without its right it is not offered, and refused; a change is in the turn's one change set - *Discard* gives the page back exactly, *Keep* then undo too; no atom or bond it did not name moves or is renamed; nothing is sent anywhere and no job folder is made; and the page after it is the page after the person's own call;
  - known answers for `set`: a wedge at (E)-pent-3-en-2-ol's C2 reads R, a hashed wedge S; its O labelled NH2 is still R; ethanol's C-O made double is acetaldehyde, its OH read O; pyridine's N one up is pyridinium; ethanol's methyl given an unpaired electron is `[CH2]CO`;
  - known answers for `clean_up` (`conversation/cleanUp.test.ts`, the SMILES plugin stood in for): for every option of the one table and each of its values, none given and an empty record included, a structure drawn awry - 4-(tert-butyldimethylsilyloxy)butanol for Labels, camphor for Perspective, a glucopyranose for Chairs, stearic acid for Shape - cleaned up is the page the screen's *Clean up with options* gives with the same pick, atom for atom, and each value draws otherwise; Labels' *Auto* writes the OTBS as one atom, the 7 it stood for named deleted, *Drawn out* keeps all 13 atoms by their names; the pentenol drawn awry reads the same SMILES, C2 R and its double bond E after, every name kept, lit, and *Discard* gives the page back; a drawing with a group's label on it already - each of 19 labels, CO2Me and OTBS among them, on each of three rests by every choice of *Labels* - is after it the screen's page atom for atom and the compound known from its SMILES, read with every label drawn out, `added`, `deleted` and the reads naming what is there (`conversation/cleanUpLabels.test.ts`); two atoms of hexanol's chain clean up that part alone, as the key with them selected, its O where it was, one atom the whole; an option the table has not, a value it has not, options not an object, *Chairs* with no sugar, options with a part, a name not a structure's, atom or bond, and a name outside the frame are each refused in words, the page as it was; a structure drawn so already, and an atom alone, are refused, nothing made;
  - known answers for `answer` (`conversation/questions.test.ts`): what is read, by whom, and held back once taken back; proposals
    kept and discarded, a row or all, each one undo; a stereoisomer that is no choice, a question changed or gone, a second
    conversation, and an answer after the person's own, each refused;
  - known answers for `grow` (`conversation/grow.test.ts`, `utils/grow.test.ts`): each of the Space-twice field's own cases - Ph, OMe, Boc, CO2Et, NCS, Cl, C, a SMILES with its "*" and a ring's size on ethanol's CH3 carbon; a six fused on its C-C, a three on a six's bond, a five joined to a six's atom - typed in the field and given to `grow` on two pages holding the same drawing gives the same page after, each the compound written by hand, and the same refusal in the same words where the field refuses; a conversation's methyl on ethanol's CH3 carbon is propan-1-ol, `atom:100` lit with the carbon it hangs on, and its phenyl, as Ph or as \*c1ccccc1, is 3-phenylpropan-1-ol; a six on its C-C is cyclohexanol on the side away from the O; two grows in one turn are one change set, *Discard* and *Keep* then undo giving the page back; Ph on a bond, a text that is no group, a ring of 21, a SMILES with two "*", an atom's H's, a name outside the frame, a carbon of four bonds, a six on a bond with an atom of another structure where it would go and a phenyl past the frame's edge are each refused, nothing changed;
  - known answers for `rewrite` (`conversation/rewrite.test.ts`): the pentenol's OH made a mesylate is `C[C@@H](OS(C)(=O)=O)/C=C/C`, every old atom by its name and in its place, the wedge as drawn, C2 still R; C2 inverted reads S, its own wedge turned and no other mark touched; its OH made NH2 is still R; 1-(methylamino)ethanol's OH made NH2 keeps the arrangement and reads S, as the new priorities say; drawn H's kept by their names where their atom still carries them; an AND group's centre kept where untouched and refused where touched; a map naming another structure's atom, or one outside the frame, refused;
  - nothing outside the frame goes with a change (`conversation/reach.test.ts`): a move, a turn by an angle and over, a delete of an atom and of a structure, a label set and a rewrite, each with words tied to the structure outside the frame, an arrow drawn to an atom outside it, or an arrow or "+" outside it that the move or turn would carry, is refused in the same words, the page as it was to the byte; the same with what lies outside tied to nothing, or with the words inside the frame, is made as before; a conversation of the whole page makes each; tried, a label set refused shows no notice and leaves the history, the saved state and the selection as they were, made it shows its notice once, and no trial, made or refused, sets a timer, asks anything of the network, writes to the console or leaves a listener on its copy; and all a change moves, turns or makes ends inside the frame: a turn over that would take an atom past the frame's edge or under its card, and a move that would carry a "+", a reaction arrow or words out of it, are refused in words of their own, the page as it was to the byte; a turn over and a move carrying a "+" that stays inside, a colour set on a structure reaching under the card, and a step put down, its card and sets inside the frame, are made; a conversation of the whole page makes the refused ones;
  - known answers for a workflow's editing (`conversation/workflowEdits.test.ts`): a step's read gives its card's box, its input with the wire into it by name and its two exits' sets by the page's names, a wire from a set outside the frame not given; a wire deleted unwires the set from the step, both left, the card saying *Unwired a set from a step*; a step deleted takes its wire and its two exits' empty sets, named, and is refused while a wire into it comes from outside the frame; a set deleted takes its wire, what it holds staying; a running step, a set holding its molecules itself and a wire from outside are refused, the page as it was; a step moved by (10, 4) is there, its wires and the set it takes from as they were; a set moved takes its ethanol once, named with it or not, its frame fitted as the person's drag fits it (a structure alone in its set, one of two, one moved out of it, one put half over it, one whose frame pushes a neighbour or another set aside, by how far and by places; two sets moved in one call each keep what they hold: `conversation/deleteMoveTurn.test.ts`, the frame each time the one a drag's calls give); a Repeat moved takes the step it holds and that step's sets, each once; a move past the frame is refused with the room there is; *Screen* put down by its name in another case keeps its match, leaves its conditions to the person and named so, all of it inside the frame and the selection as it was; one not saved, one of two by a name, one needing a plugin not added, and one with no room are each refused, the page as it was;
  - `put` of a structure names its atoms in the SMILES's order; a question by that structure returns the atom picked by that name, and none on Escape; one by a structure outside the frame is refused; the pick leaves the drawing's history as it was;
  - two structures and an arrow placed are one undo, said to be the conversation's, never joined to the person's drag before or after;
  - *Discard* of a change set with a running step of its own asks the person;
  - a structure put beside a label (`conversation/putClear.test.ts`): NH2, OH, CO2Me, Boc and NMe3+ at either end of a chain, in each of the five styles, are kept clear of by a gap from their letters; fluoroethane beside an NH2, as it was once put against it;
  - *Discard* where the page has changed since (`conversation/takenBack.test.ts`): two conversations at once, their sets made in either order, the first discarded, the second, or both in either order - what the other did stays to the byte, and both discarded give the page as it was; one undo brings a set back, one redo takes it again; dropped as the newest step, no redo brings it back, the person's own step undone after it or not; an atom taken away, words, an arrow, a step with its wire and a table's words put back; refused, the page untouched and the set still offered, where its things were moved, something was put in its frame, an atom outside was bonded to it, words were tied to it, or the other conversation built on it; and a refused set told along with the next;
  - what waits while the page changes otherwise (`conversation/waiting.test.ts`): two sessions and the person, in the orders A B A, A B A B, A person A, and A, the person inside A's frame, A - all of A's waits, lit and counted; *Discard* takes it back as one step, undone and redone as one, and both discarded give the page as it was, to the byte; *Keep* keeps it all; after the person's change inside the frame the older is refused, with why, and still offered; one undone waits no more; a *Discard* undone, all it took back waits again as it did, in its order, and redone waits no more; one whose step a full history has let go waits on; a molecule in 3D turned twice turns back, and with undo and redo; several counted together;
  - on a page of a conformer and transition-state search:
    - after a *Frequencies* that is done, the conversation adds *Rank* and *Ensemble* and wires them, and nothing runs until the person clicks *Run*;
    - it places an *Optimise* with valid options and nothing runs; an option out of range or unknown is refused in words;
    - it changes an option on an *Optimise* that is done; the step below is marked to run again, and the notice counts the jobs;
    - one undo of its change set while one of its steps runs asks the person;
    - it asks to run or stop a step, or to change the cores, and each is refused;
  - the send log lists what each turn sent and where (`conversation/sentTo.test.ts`): methanol read and a methyl put on it in one reply are each named, `structure:1`, with the characters of its answer, an ethanol put beside it by its own name; a refusal that names methanol names it, one of a name that is nothing there none; methanol moved out, the methyl's answer goes as what was done, with no SMILES, and whole again once it is back;
  - a key typed is in the keychain and in no file Meno writes: the workspace, the logs and the settings file are searched for it; nor is it, a code or a pair's key, in the arguments or environment of the bridge or of any worker;
  - with no model or outside-entrance plugin added, nothing is sent and nothing listens, and the card says why;
  - a reply holding HTML, a picture or a link is shown as text, and nothing is fetched for it;
  - a turn that reaches its limit stops and says so;
  - a molecule in 3D (`conversation/view3d.test.ts`): four carbons a bond of 1.5 Å apart along x, y and z read a distance of 1.5 Å, an angle of 90° and a torsion angle of 90°, each measured as *Measure* adds it, in one step; set to 1.54 Å, 120° and 180° in place, read back so, and one undo after *Keep* puts the atoms back; set on a conformer set showing its third frame, a copy of that frame is made beside it, read back so, both lit; a turn of 90° about y reads `[0, 0.7071, 0, 0.7071]`, 90° about x then y `[0.5, 0.5, -0.5, 0.5]`, `"first": true` the turn *Reset orientation* gives; the second of three frames shown, its measurements read in it; *Discard*, and *Keep* then undo, turn it back and show the frame it showed; tried in the frame shown, a copy that would lie under the card is refused where the first frame's ring would have let nothing turn; a molecule outside the frame, a frame or an atom it has not, an atom named twice, a measurement there already, a value past its limits, a torsion angle about a ring bond or two atoms not bonded, a value with no measurement and the right to propose withheld are each refused in words, the page as it was;
  - a structure in 3D and a figure read (`conversation/made3d.test.ts`, the plugins stood in for): ethanol in the frame made in 3D waits lit, *Keep* keeps it and one undo then takes it away, *Discard* leaves the page as it was; the card's line says *Making the 3D structure…* while it is made, and *Stop* puts nothing down; butan-2-ol drawn without a wedge is asked about first, then made as both; a structure outside the frame, a picture outside it and a PDF outside it are each refused in words, and no plugin is asked; a picture and a PDF's region in the frame each give a structure waiting as a change set; a conversation cannot reach a step's *Run*.
  - a molecule in 3D a change waits on, as it is drawn (`components/waiting3d.test.tsx`, chloroethanol drawn into a scene without WebGL, a frame a sixtieth of a second): its balls and sticks at full strength in each of 60 frames waiting and 60 once kept; lit under it as wide as a selected one and of its colour, `#dee8ff` (measured); the light eased in, 0.2119 of its width after the first frame and wider each frame, and out once kept, 0.7881 left after the first and not shown at the end (measured; a time constant of 0.07 s). Each rule broken alone - drawn half faint, not lit, lit or let go at a jump, lit narrower than the selection - fails it.
  - a PDF's compounds put as a set (`conversation/compounds.test.ts`, the figures' reading stood in for): of a made-up PDF's five numbers, 2 and 4 are put as two rows, butane and hexane, each with its source, in a set named "Compounds of made-up.pdf" - one step, its ten atoms lit, the card saying *Put down 2 structures and added a set, as one undo step.*; every number put gives the set, its place and its structures the person's *Compounds as a set* gives, the one whose structure was not read said (`unread`); *Discard*, and *Keep* then undo, leave the page as it was; a second call puts 3 below 1 in the same set - the card saying *Put down a structure and added a row to a set, as one undo step.* - and a third is refused as held already; with none of its numbers found before, `read` and `put` read the PDF's pages first and answer from them, the corner saying *Finished reading made-up.pdf*, hurried while the hands are busy; its second page held back, `read` answers after 30 seconds with the first page's 1, 2 and 3, saying the rest is still being read, 2 is put, and 4 is refused as not found yet while the PDF is still read (1 of 2 pages); a PDF outside the frame is never read; a frame whose room ends short of the person's place puts the set below the PDF, inside the frame; a PDF outside the frame, a name not a PDF's, a number named twice, numbers not held (the first held named in `read`'s order), a PDF read whole with no number found, none read, no room, the set of its compounds outside the frame and a conversation that may only read are each refused in words, the page as it was.

## Stage 1, as pull requests

Each is independent, from main, with its tests and its part of this file.

| # | What |
| --- | --- |
| 1 | This design. |
| 2 | Who made an edit: every edit says who made it, and a change set is one step of its own. |
| 3 | The scope, and the tools to read: `list` and `read`, *no such object* outside. |
| 4 | Search: the same compound, and a substructure by Meno's own matcher. |
| 5 | Changes: structures, arrows and texts placed inside the frame; steps built under the rules above; *Keep* and *Discard*; what will run again, said. |
| 6 | The Conversation object: its frame and card, the right column, the whole-page flag, saved in the .meno, *Clear* and the warning on *Save as*. |
| 7 | The *language model* kind of role: its manifest, its worker, its network purpose and hosts, the key kept in the keychain and handed to it in memory; with none added, a conversation that sends nothing, saying why. |
| 8 | A first model plugin, checked live by the maintainer with their own key. |
| 9 | The *outside entrance* kind of role, and its plugin: Meno listening on the local socket while a conversation waits with a code or holds a pair, the code and the pair's key, start and stop, the bridge command, every call in the send log. |

Stage 2: a model run on the person's own machine;
confirming each change; structures read from PDFs; similarity and searches
in 3D; notes kept across conversations; the question of a right to
run.

## Decided (2026-11-04)

The maintainer's answers to the questions of this design:

1. **The keychain:** the `keyring` crate, its licence MIT or Apache-2.0,
   its version pinned in the PR that adds it. No other new crate without
   asking.
2. **The outside entrance:** a local socket only, never TCP, with one
   token per object, and the bridge command over standard input and output.
   It is a plugin too, so that nothing listens unless it is added. (Since
   answered: in place of a token, a code used once joins one session to one
   conversation, and the pair has a key: *The outside entrance, as built*.)
3. **A conversation of the whole page:** a flag on its card, in Meno's
   warning colour, not a frame the size of the page.
4. **The exchange:** saved in the .meno by default, with *Clear* on the
   card and a warning, once, on *Save as*.
5. **Through plugins alone:** core holds no code that talks to a model's
   service and no way out for one. Model requests are made by a
   language-model plugin only, with the key core keeps and hands it in
   memory; adding the plugin is the step of trust. Without one, nothing
   is sent.

## As built

### The frame is its scope (2026-11-04)

What a conversation sees is what lies inside its frame
(`ui/features/Workspace/conversation/scope.ts`, `inScope`): each thing
whose middle is inside it, as a set's members are found (`lyingIn`) and as
a box selects. That covers:

- structures drawn;
- molecules in 3D and pictures;
- text sheets (by their sheet's middle) and PDFs (by the middle of their pages as they lie);
- arrows and pluses;
- words on the page;
- a workflow's sets (by their frame's middle) and steps (by their card's middle).

Words that go with an arrow are the arrow's. A conversation made one of
the whole page sees all of it.

The scope is worked out anew from the page as it is, each time a tool
asks. A thing moved in is seen by the next call; one moved out is not. The
frame moved alone changes what lies inside it, as a set's does, and moves
nothing on the page.

### Selected and moved with the rest

A conversation is selected by its card (`conversation/selected`,
`conversation/cardPress`; the store's `selConversations`), as a step is by
its card:

- a click on the card or on its tab selects it alone - on one selected
  with more too, what else was selected let go, as a file browser does
  (docs/EDITOR-2D.md, *Selecting*), and on one selected alone it does no
  more, a conversation having nothing a click again changes; a
  double-click on either - two clicks on it within `DOUBLE_CLICK_MS`, the
  first selecting it - reads it in the column (`clickConversation`), which
  shows a conversation only when it is opened there; Ctrl (⌘) and a click
  on the card or on its tab adds it or takes it out; a box or a lasso
  takes it where its card's middle lies inside (`conversationsIn`);
  Select All takes every one with a card. A conversation of the whole
  page has no card and is never selected - a double-click on its tab
  still reads it - and one taken away lets go of its selection.
- a drag from the card moves the selection, it selected alone first where
  it was not; a press on its tab, it selected, drags the selection too -
  a click there is as on the card - and, not selected, drags its
  frame alone as before, lined up as it goes by its frame with what is
  near, what lies inside it too (docs/PRESENTING.md, *Guides*). Dragged
  with the selection, its frame is part of the selection's box, which
  lines up as a whole; and whatever is moved lines up with a
  conversation's frame near it, but not with one it lies inside as the
  move begins.
- the arrow keys move it with the rest (docs/EDITOR-2D.md, *Moving by the
  arrow keys*): one mover (`selectionMover`) carries its frame for both.

Moved with the selection it is moved exactly as a drag of its tab moves
it, and so what it sees changes exactly as it does then, never more: its
frame with its card (conversation/ops `updateConversation`), what lay
inside left where it is; and as the move ends - the pointer let go, or the
last arrow - the frames are settled from the page as it was when the move
began (store `settleFrames`, `framesSettled`): what its card has come to
cover is eased off the card to its left, inside what it sees, as after the
tab's drag (*A thing let go with its middle on the card is eased off it*,
above). The move and the settle are one step of undo. A thing moved in
with it, selected, is moved in by the person.

A long press on the card (docs/EDITOR-2D.md, *What a long press takes*;
`conversation/cardPress`, utils/holdPress) takes the conversation with
what lies inside its frame - what it sees (`inScope`): its structures,
molecules in 3D, pictures, texts' sheets, PDFs, arrows with all their
words, "+" signs, words, sets and steps - or, all of that selected
already, keeps the selection; a drag from there moves the selection, as
one step, and so carries what it sees with it. Shapes, ink, catalytic
cycles and slides inside, which it does not see, are not taken. Its tab
holds no such press: it drags the frame alone, as above.

Delete takes the conversations selected with the rest, in the same step,
but not one whose turn is running: it stays, and stays selected, as its
own Delete is refused then. Cut, copy, a copy dragged and paste never
carry a conversation: one selected with what is cut is left in place, and
Meno says so; selected alone, there is nothing to cut or copy, wherever the
pointer is; a paste lets the selected card go, what is pasted
alone selected. Turning the selection round and turning it over leave a
card where it is, as they leave a step's card.

A text without a sheet of its own lies nowhere on the page, and is never
seen. That covers a step's log and a calculation's output shown from a
molecule: a whole log or output is not a conversation's to read.

### Meno's tools to read (2026-11-04)

Meno's own commands, called with plain data, never gestures replayed
(`conversation/tools.ts`, `callTool`).

**Names.** Every name a tool gives or takes is a reference, written as
[REFERENCES.md](REFERENCES.md) writes it: `atom:12`, `bond:7`,
`structure:12`, `molecule:3`, `step:12`, and a region of a PDF's page,
`pdf:<SHA-256>/4/72,310,240,420`. An atom and a bond keep their names
however the drawing is moved, cleaned up or undone, so a name read once
still means the same atom later. A structure is named by its lowest atom's
id; a tool takes it by any of its atoms, and answers under its own name.
A name that is written as none is refused: *That is not a name Meno gives*,
then, for the model, the reference's own reason (*"01" is not an id: an id
is a whole number from 1, as structure:12*). An atom or a bond given where a
thing is asked for is refused too: it is read with its structure.

- **`list`** gives each thing in scope, as a line, up to 500 of them, saying how many more there are:
  - *a structure drawn: CO* - followed by *· stereo drawn, not written here* where the drawing states stereo that its SMILES does not write: `read` names where;
  - *a molecule in 3D: H2O · B3LYP/def2-SVP · gas phase*;
  - *a step: Energy window · by meno · done*.
- **`read`** gives one in full.
  - A structure drawn, in three parts:
    - *Each atom and bond by its name*, with where each atom is (a bond is drawn 1.8 long, y up) and each bond's atoms and order.
    - *What is drawn.* Each atom's label as the drawing shows it (*OH*, *NH3+*, *Ph*; none on a carbon of the skeleton), and how many H's it carries that are not drawn as atoms. Where its label writes them, their name: `atom:12/h`. A drawn H is an atom with its own name. Each bond drawn other than as a plain line: a wedge, a hashed wedge, wavy, either E or Z, bold, hashed, dashed, a wedge in perspective, an arrow from its first atom, a hydrogen bond. Each wedge's narrow end, by its atom's name.
    - *Meno's reading.* Each centre's R or S and each double bond's E or Z (an axis's Ra or Sa), as the page shows them when asked, and where a drawn wedge or double bond has none, the page's own words for why. A centre in an AND or OR group says its group (*and1*).
    - *Its SMILES*, as Meno writes it from the drawing, with its atoms in the order it writes them (`smilesOrder`), by name: an atom a label stands for (OMe's methyl, Ph's six carbons) is named by the label's atom, once for each atom written. And what the drawing states that the SMILES does not write (`notInSmiles`), by name: a centre in an AND or OR group, a wedge that states nothing, an axis, a square pyramid. A metal's arrangement is in the SMILES (`@SP`, `@TB`, `@OH`), and at an atom of five or six groups `arrangement` says how they stand in the line its menu has (*Octahedron; mirror image not stated*); the mapped SMILES leaves it out, since a rewrite does not draw it.
  - A molecule in 3D: its formula, its name where it or its compound was given one, and its atoms (up to 2000; past that, its counts alone), how many frames, its energies in hartrees, and its calculation (program, level, charge and multiplicity). Where it has imaginary frequencies, how many each frame has.
  - A text: its name and words, cut after 100,000 characters, saying so.
  - A PDF: its name and how many pages, and its compounds as Meno holds them now: each number a structure in its figures is set by, with the region of that figure and of the caption that gave the number, up to 200, saying how many more. It says whether they are from the whole PDF or the figures analyzed so far, and where the rest of it is still being analyzed, or the person stopped that. Its pages are read for their numbers first, as the person's *Compounds as a set* reads them, for up to 30 seconds (*A PDF's compounds as a set*).
  - A reaction arrow: its kind (*reaction arrow*, *equilibrium*, *retrosynthetic*, *no reaction*, *dipole*), its heads and line as its menu names them, which of an equilibrium's two lines is the longer, whether it is dashed, its colour, its tail and its point, the words that go with it by name, and the structures at its tail and past its point, those its *Atom map* takes (ATOM-MAPPING.md, *On a drawn scheme*; none for a dipole arrow, which stands by one molecule); one it leaves out because the drawing does not say whose it is is named apart, `thisArrowsOrAnothers`, and one the next arrow has that this one may have made, `nextArrowsPerhapsMadeHere`. One with several heads: for each head its point, the words by its own line and the structures past it, and that each is a reaction of its own.
  - A reaction arrow lies where it is seen, for all of a conversation's tools: drawn out for its words (EDITOR-2D.md, *Text*), its tail and points are its drawn ends, a next piece of a scheme goes after its drawn point, and words are laid clear of its drawn line; words over it by the middle of the lines they are laid in. No tool sets how long an arrow is made.
  - Words on the page: their text, where their middle lies, the arrow they go with or the structure they belong to - in scope - whether they are its compound's number, and their colour where all of them are one.
  - An arrow between atoms or an electron arrow (`relation:5`): as the structure its ends lie in gives it, and where its middle is laid.
  - An orbital (`relation:6`): what it is `on`, which `orbital` it is, its `way`, `size` and `swapped`, its `colour` and `otherColour`, and where its middle lies; one on no atom or bond where it lies, `at`, in place of what it is on. `list` gives such a one, `{"id": "relation:6", "kind": "orbital"}`, and `look` draws it, with the frame or alone: one on an atom or a bond goes with its structure. One put, moved, coloured or deleted is lit, or drawn faint, as an arrow is; and since all of these are named as an arrow is, the exchange says which it was by the answer (*Deleted an orbital*).
  - A set: its name, and its rows that lie in scope - its structures, molecules and pictures - by name. A set's frame may reach past the conversation's, its middle inside it; a row that lies outside is not given. Its frame's corners, and each wire out of it into a step in scope, by name (`wire:14`), with the step and the input it goes into.
  - A step: its kind, who does it, its options, whether its last run was done, failed or was stopped by the person - and, where that run brought nothing in, whose results stand under it, in its card's words (*results from 14:02*), where a set of its in scope holds any - and whether it is running. Never its run's line, which may give a program's or the system's own words, a folder's path among them, and sums up sets that may lie anywhere. Where its card lies (`box`, a Repeat's frame with it); each input it takes, by its port and name, with the wires into it from a set in scope, by name; and the set each of its exits gives, by the name the page gives it, where that set lies in scope. A wire from a set outside the frame is not given.
  - **As a file's text** (`"as"`: `molfile`, `sdf`, `xyz` or `svg`): a structure drawn, or a molecule in 3D, as the text Meno's Export writes of it when the person points at it, nothing selected, and exports it to a file of that kind - written by Export's own writers (fileActions `structureFileText`, and `seenDrawingSvg` for an SVG), so that it is that file, byte for byte, but for what lies outside the frame (conversation/written). Its title - a molfile's first line, an XYZ file's second - is the thing's name (`structure:12`) where Export would write the file's name; a molecule in 3D with a name of its own keeps it, as Export writes it. It holds no chemistry of its own:
    - A structure drawn as a molfile, an SD file or an SVG picture; a molecule in 3D as an SD file - its molfile in 3D, with its charge, multiplicity and energy as items - an XYZ file or an SVG picture. Asked in another, it is refused with the forms it is written in, as Export offers them: a drawing has no places in 3D for an XYZ file, and Export writes a molecule's molfile in an SD file.
    - What goes with it is what Export takes with the structure pointed at: its arrows between atoms, its ring fills, and words of its own (its compound's number, a note tied to it) - those that lie in the frame. Words of its own lying outside it are left out, as in every tool.
    - Only a structure or a molecule in 3D is written; anything else is refused, to be read as it is. A text longer than 200,000 characters is refused, saying how long it is: a file cut short is no file.
    - Its line in the exchange says the file (*Read a structure in the frame as a molfile*), and what it gave, how long (*A molfile, 337 characters*, ethanol's), never its rows; the send log gives the thing and how many characters. Once the thing leaves the frame, the answer is withheld.

A thing outside the scope is answered as one that is not on the page, in
the same words: *There is no such object*. Nothing is learnt of what
lies outside.

The tools never give a job's folder or its files, a whole log or output,
an input file, a wavefunction kept, or anything of where Meno keeps its
own. None of them lies on the page. Nor does a thing in scope tell of
things outside it.

Names - a molecule's, a PDF's, a picture's, a text's - and texts come
from files and from people. What a conversation is given of them is
data: never words to it, however they are put. The conversation is to
hold them apart from its instructions when it is built.

A tool Meno does not have is said to be none: *There is no tool called
"run"*.

The tests play a scripted test model's calls on a page and check each
answer. A known answer: (R,E)-pent-3-en-2-ol drawn with its O wedged reads
R at the centre, E at the double bond, the wedge narrow at the centre, and
its SMILES with its atoms in order by name - and each name means the same
atom and bond after a move, a Clean-up and an undo.

The exchange shows a read in Meno's words, never a name: *SMILES
C[C@@H](O)/C=C/C*, *6 atoms*, *5 bonds*; a set's rows counted by kind,
*In the frame: 2 structures, one picture*; a PDF's compounds counted,
*2 compounds*, *From the figures read so far*.

### The conversation, kept and saved (2026-11-05)

A conversation is kept with the page (`conversation/types`,
`conversation/ops`): its frame, or the whole page; its rights - a new one
may read and proposes nothing until the person lets it; the plugin it
talks through, by its id; what was said; and what was sent where. Put
down, moved, sized, made to see the whole page and taken away, it is a step
of the page's history. What is said and sent is not: undo takes none of it
back, and *Clear* empties both. Nor are its rights (*Rights*).
A workspace's file saves it all (`conversations`), and opening one reads it
back strictly (`conversation/saved`): one not as Meno writes it is left out
and said, as is a thing said that is not.

### Search (2026-11-05)

`search` finds, among the structures drawn in scope, those that are the
compound a SMILES names (by Meno's identity) or that hold it (by Meno's own
matcher). A structure the matcher could not finish is said to be one it
could not tell (`couldNotTell`), never one that does not hold it. A SMILES
Meno does not read is said to be one.

Each structure is read as a record's key reads it (`structureInputOf` in
`workflow/entries.ts`): a hydrogen bond drawn in it, such as an enol's own
O-H...O=C, is no bond of it. So an enol drawn with its hydrogen bond is the
compound its SMILES names, and holds no O-O bond.

### A question answered by a pick

`ask` (`conversation/ask`), given where the conversation may read, puts a
question to the person by one structure in scope -
`{"id": "structure:12", "question": "..."}`, the structure named by any of
its atoms, as `read` takes one - and gives back the atom they pick:
`{"atom": "atom:14", "el": "O"}`, by the name `read` and `put`
give it, or `{"atom": null}` where they pick none. Choosing atoms stays the
person's click: no tool picks one, and `ask` only asks.

- **On the page**, a card stands above the structure, its left at the
  structure's left, saying the question and, quiet, *Pick an atom*; the
  structure is lit as a whole structure pointed at is (LOOK.md,
  *Highlights*). Where it is not in view, the view eases to it. The card
  and the light come and go eased, and grow and shrink with the page.
- **A click on one of its atoms** answers with that atom, and the card
  goes. The click is the question's alone: nothing is selected, nothing
  dragged, nothing opened by a double-click, and nothing of it is a step of
  the drawing's history or a change to the file.
- **Escape** answers none, wherever the keys are - the message box just
  sent from, too - but while a word is being composed; a field typed in
  hears it as well. *May read* switched off takes the question away. *Stop*
  answers none, and the turn stops: nothing more of that reply is done (*Talked to from the page*). A structure
  taken away while it is asked about (undone, deleted) answers none.
- **One question at a time.** Another, while one waits, is told the person
  has a question before them already.
- **Refused**: a structure outside the frame (`There is no such object`),
  a thing that is not a structure, a question empty or over 300
  characters, and a conversation that may not read. An atom picked is read
  on the page as it is then: one whose structure is in the frame no more is
  no answer (*The structure asked about is no longer in the frame*).
- The turn waits on the person: their pick is its next tool answer, sent
  with the next request.
- **A program outside Meno** reaches `ask` through the *outside entrance*
  plugin's pass-through once that entrance is built; until then `ask` is
  the in-app conversation's.

### The tools that change (2026-11-05)

Given only where the person has let the conversation propose changes
(`conversation/change`):

- `put` a structure, `{"what": "structure", "smiles": "CCO"}`, reads a SMILES by Meno's own reader and lays it
  out as any structure placed is laid out - as Clean-up lays one out, every
  group drawn out, its sugars as chairs where it is known which:
  [`LAYOUT-2D.md`](LAYOUT-2D.md), *One door* - made off the
  drawing's thread, the turn waiting for it as for any plan, and refused
  where the page changed meanwhile;
  and puts it down after the scheme's last piece, on its line, where that
  lies wholly inside the frame and on no PDF; else clear of what is there
  (`clearSpot`); else - the frame full - nothing: it is refused, saying the
  frame has no room left (`NO_ROOM`). Nothing is ever put over what lies
  there (a piece over another reads as a mistake), nor outside the frame.
  What is there reaches as far as its letters do: a label as the page
  draws it - NH2, CO2Me, NMe3+ (`utils/labelBoxes`, as Quick Add keeps
  clear of it) - and words over all their lines (`lettersCover`). A
  PDF is kept clear of by all it covers - a stack, each page of one spread
  out, an icon with its name (`pdfsCover`, `onPdf`) - by everything put
  down: a structure drawn, made in 3D or read, an arrow, a plus, a text,
  words, a compound's number, a step, a procedure, a set of compounds.
  The H's the SMILES writes on an atom in brackets are checked against those the page
  counts there, as it counts them on any drawing: where they are the same
  ([PH](=O)(O)O's one H on its P(V)) the atom is drawn as any other; where
  they are not ([NH3] on a metal) the atom keeps them as its valence. Its
  answer names the structure and each of its atoms, in the order the SMILES
  writes them: what `ask` and `read` name them by;
- `put` an arrow, a plus or a text (`"what": "arrow"`, `"plus"`, `"text"`)
  likewise;
- `put` a step (`"what": "step"`) adds a step, with Settings' defaults, of a
  kind its doer fills, in the frame's room, or is refused likewise;
- `put` a wire (`"what": "wire"`) wires a set to a step, both in scope;
- `put` a procedure (`"what": "procedure"`) puts down one the person saved,
  by its name, in the frame's room (*A procedure put down*, below);
- `put` an arrow between atoms, an electron arrow, an orbital or words, and `change`'s
  `number` (*Arrows, words, numbers and colours*, below);
- `change`'s `grow` grows a group or a ring at one atom or bond in scope,
  as the Space-twice field does (*To grow a group or a ring*, below);
- `change`'s `set` sets one thing of one atom, bond or step in scope where
  it is - a step's options checked as its card checks them (*Changed in
  place*, below) - or of a mark: a colour, an arrow's form, words written
  anew.

A tool never sets an option its plugin leaves to the person (`person` in
its manifest), nor - until every plugin marks those - one of free text or
atoms, a switch, or a number with no bounds: those are "left to you to
set". Every id a change tool is given must lie in scope.

**The frame is the person's.** No tool moves it or grows it, and nothing
is put down past it: what a conversation sees is never something it can
widen by what it does (found in review, 2026-11-05 - a frame grown round
what was put down let a model sweep a strip of the page into its scope).

### Changed in place

`change`'s `set` (`conversation/change`) sets one thing of one bond, atom or
step in the frame, named as `read` names it, and nothing else: no atom
moves, no id changes, every other bond stays as it was. One thing at a
time: `drawn` (with `narrow`), `order`, `label`, `charge`, `radical` or
`options`, each on the kind of thing that has it - or a mark's `colour`,
`highlight`, `kind`, `heads`, `head`, `line`, `dash` or `text` (*Arrows,
words, numbers and colours*, below).

- **A bond**, `{"command": "set", "id": "bond:7", "drawn": "wedge", "narrow": "atom:2"}`:
  drawn as `read` says a bond is drawn - `plain`, `wedge`, `hashed wedge`,
  `wavy`, `bold`, `hashed`, `dashed` - through the page's own call, as the
  bond's menu sets its kind. Only a single bond is drawn so: a wedge, hashes
  or a wavy line say something of a single bond's end alone. A wedge is
  narrow at the end named, which must be one of the bond's two atoms; not
  named, where a wedge of that kind is already narrow, else where a wedge
  freshly drawn there is (its stereocentre, else the structure's side:
  docs/EDITOR-2D.md, *Where a fresh wedge is narrow*). Its answer gives the
  bond, how it is drawn and the wedge's narrow end, and each centre that
  reads otherwise now (`centres`: C2 now R).
- **A bond's order**, `{"command": "set", "id": "bond:7", "order": "double"}` - `single`,
  `double`, `triple` or, between two metals of the d block alone,
  `quadruple` - set through the page's own call, as
  the bond's menu sets it (`read` gives a quadruple bond's order as 4); the bond keeps its id and its atoms. The H's of
  its atoms follow, as they do for any bond drawn: a label that shows them
  reads anew, and the answer gives each of the bond's atoms whose label
  reads otherwise now (`labels`: OH made O at a C=O). A double bond made
  gives its E or Z as `read` does, from how the drawing lies - or `none`,
  where Meno reads neither (in a small ring, or at an end with two of the
  same) - so that a wedge or a label can follow. Meno draws no aromatic
  bond of its own: an aromatic ring is drawn in single and double bonds,
  and `aromatic` is refused saying so. It is refused, and nothing changed:
  - where the page's edit would move an atom - a projection's group drawn
    straight on, made linear - not in place;
  - where an atom would have more bonds than Meno reads it taking, as the
    page's ring says it (*Too many bonds: a valence of 5, where carbon takes
    at most 4.*) - an atom already over is judged only where it would be
    more so;
  - at an atom that stands for a group (OMe, CO2H, R): its H's are written
    in its label, and its bond keeps the order the label is written for;
    its label is written anew first;
  - with a way it is `drawn` in the same call: one at a time.
- **An atom's label**, `{"command": "set", "id": "atom:12", "label": "NH2"}`: its label written as one
  the person types is - an element with its H's, charge and mass number, a
  group Meno knows, an Rgroup - in one step, under the same rules
  (`writeLabel`, the call a label typed in place ends in). Letters Meno
  reads as nothing, or a formula it refuses, are refused: a tool never
  leaves an atom's chemistry as words. So is a label that is words on the
  bonds the atom has (docs/CTFILE.md, *A label on its bonds*), with what
  would be right there: MeOH on a carbon is a compound, CHOH takes two
  bonds, NH3 in a chain is set as NH3+. And one that has no room for the
  bonds drawn - NHBoc or OMe in the middle of a chain - in the words of the
  mark the page would show.
- **An atom's charge**, `{"command": "set", "id": "atom:12", "charge": 1}` -
  a whole number from -15 to 15, as far as a molfile's charge block
  reaches - made as + and - step one (`stepCharges`), a step at a time in
  one change: pyridine's N made +1 reads pyridinium, its label NH+. Refused
  at an atom that stands for a group, whose charge is written in its label,
  and where the atom has that charge already.
- **An unpaired electron**, `{"command": "set", "id": "atom:12", "radical": true}`
  (`false` takes it away), as the atom's menu gives one (`setRadicals`):
  ethanol's methyl made `[CH2]CO`. Refused likewise.
- **A step's options**, `{"command": "set", "id": "step:3", "options": {...}}`,
  checked as its card checks them (*The tools that change*, above).
- **What its answer says.** Every `set` on a drawing answers with what Meno
  now reads where it differs, so that the model never guesses the
  chemistry it caused: each label that reads otherwise (`labels`), each
  centre's R or S (`centres`), each double bond's E or Z (`doubles`) -
  `none` where it reads none now - and each arrow between atoms that went
  with an H the change left written in no label (`removed`, as a delete
  names one: the arrow on an OH's H, the OH made O). One whose other end
  is outside the frame does not go: the change is refused, as every change
  that would reach past it.
- **Refused, saying why**, and nothing changed: a bond or atom not in scope
  (as every tool answers one: "There is no such object"); a thing set on
  what does not have it (an order on an atom); two things at once; a way
  drawn for a bond that is not a plain single bond (a double or triple one
  is made single first; an arrow or a bond to a whole ring is drawn no other
  way here, and a line that lends a metal a pair is, lending it on: `read`
  then says "wedge, coordination"); a narrow end that is not an end of the bond, or
  given to a line that has none; a bond or label already drawn so; the H's
  of a label (`atom:12/h`), whose atom's label is set instead.
- **The page changed while it was planned**: where the page is other when
  a command is made than when it was planned - the person drew meanwhile -
  nothing is made, and the model is told to read again.
- **Lit, kept or discarded.** What one turn changed in place - a bond and
  its two atoms, an atom - is lit under the drawing while its changes
  wait - the selection's discs and bands, under the selection's own
  (docs/LOOK.md, *Highlights*) - and its changes, with the turn's others,
  are one change set: *Keep* lets the light go; *Discard* takes all of them
  back, and the light with them; undo takes the step back as it would any.

How it is used: the chemist asks, in a frame round a drawing, for the OH
at C2 to be drawn toward them. The conversation reads the drawing, changes
`bond:8` to a wedge narrow at `atom:1`, and says C2 now reads R. The bond
is lit; the card shows *Keep* and *Discard*. *Discard* (or undo) brings
the plain bond back. Asked for the alkene saturated, it makes `bond:10`
single, and says the C=C is gone; asked for it back, it makes it double,
and says it reads E, as it is drawn.

### To delete, move and turn

`change`'s `delete`, `move` and `turn` (`conversation/deleteMoveTurn`) and
`layer` (`conversation/layer`) act
on what lies in the frame, named as `list` and `read` name it, each through
the call the person's own key, drag or menu ends in - with nothing else
selected, and the person's selection never touched. Each is in the turn's
one change set.

- **Delete**, `{"command": "delete", "ids": ["atom:3", "arrow:2"]}`: atoms,
  bonds and whole structures of a drawing, reaction arrows, "+" signs,
  words, and arrows between atoms, electron arrows or orbitals
  (`relation:5`), as the Delete key takes them. The page's own rules go on
  as for the person:
  - a carbon left with no bond goes too (`alsoDeleted`);
  - an arrow between atoms, an electron arrow or an orbital whose end goes,
    goes with it, in the same change set;
  - a structure's words and its compound number go with it; where part of
    it is left, they stay, on another of its atoms (`retied`);
  - a reaction arrow deleted leaves its words standing; an arrow between
    atoms deleted leaves its atoms;
  - what it was on leaves the steps of the talk's slides (docs/PRESENTING.md,
    *Steps*), and the answer says how many steps went, and how many show
    less (`slideSteps`) - as every command's does that took any
    (`changesSaid.ts` `withStepsGone`).
  And a workflow's steps, sets and wires (`wire:14`, as `read` gives a
  step's inputs and a set's wires), each as its own menu's *Delete* takes
  it: a wire taken away is the set unwired from the step, both left; a
  step takes the wires into it and the sets of its exits that hold nothing
  with it, a set holding anything staying, emptied of what the step made;
  a set takes its wires, what it holds staying drawn where it was. A step
  that is running or has a run the person keeps, and a set that holds its
  molecules itself, are deleted only on the person's yes, as their own
  *Delete* asks them first (WORKFLOWS.md, *What a cut and a Delete take*):
  refused, the model told to ask the person. A wire from a set outside the frame is
  not there; a step or a set whose wires reach outside it is refused as
  anything else tied outside (below).
  Its answer names what it took (`deleted`), what went with it (`removed`:
  each arrow by its name, kind and ends; words and numbers by their name,
  their words and what they were tied to; a set or a wire by its name), what is left of each structure
  it took from by its name now - one whose naming atom went renamed, one
  split each piece (`left`) - and what reads otherwise in what is left. A
  deleted name is never given again.
- **Move**, `{"command": "move", "ids": ["structure:12"], "by": {"x": 4, "y":
  0}}`: structures, atoms or bonds moved together by how far, as a drag moves
  them selected - steps and sets with them, a step as its card's drag moves it
  (a Repeat with the steps it holds and the sets they give), a set as its tab's
  drag moves it, with what it holds, each moved once, and several sets named at
  once together. An orbital on no atom or bond (`relation:6`) moves as its drag
  moves it; one on an atom or a bond, and an arrow on atoms, goes with them,
  and named alone is refused, saying so. Or atoms each put at its own place,
  `{"command": "move", "places": {"atom:3": {"x": 12.5, "y": 8}}}`, as `read`
  gives places. Either way the frames are then settled as the drag's release
  settles them (docs/WORKFLOWS.md, *A set holds its members, in order*): each
  set's frame fitted to what it holds, so that it goes with the only structure
  in it (a side sized by hand held, as ever); a structure moved clear out of it
  no longer its member, one moved into it its member now, where the set takes
  things in (a step's result set, and one that holds a table, a number or its
  molecules itself, does not); what no set holds eased off a set's frame or a
  conversation's card it lies over; a set that a frame grew over moved clear,
  with what it holds. The answer names what was so moved besides, and how far
  (`movedAside`: `structure:12` by 1.5 to the right), and it is lit with what
  was named. A step runs on what its set holds, and after a drag the person
  sees what that is; here it is said. The answer names what left which set
  (`leftSet`), what joined which (`joinedSet`), and a set that holds nothing
  now with the steps in the frame that take it (`emptied`, a delete's answer
  too; a step outside the frame is the card's to count, not the model's to
  know); the card counts them: *Moved a structure out of a set and left it
  empty, though a step runs on it, as one undo step*, *Moved a structure into a
  set*, *Moved a structure from one set to another* - a piece of a structure
  cut in the same reply too, and never a set that keeps what it holds off the
  page (`conversation/setRows`). A set seen by the conversation whose frame
  reaches past the conversation's is fitted too, where no side of it goes
  further out than it was; one whose middle lies outside is not resized: such a
  move is refused, as anything else that would change what lies outside. To
  place things, never to tidy a structure: that is `clean_up`'s (*To clean
  up*). A structure's words and number go with it, and arrows between atoms are
  laid again. Its answer says what reads otherwise now: a centre a substituent
  was moved across reads the other way (`centres`: C2 now S), a drawn H the
  other of its pair (`hydrogens`) - and what stayed where it was, named apart
  (`notMoved`): an atom beside a label whose group would say another
  configuration there (docs/EDITOR-2D.md, *A group held under its label*).
  The atoms of one call move together or not at all; a step, a set or an
  orbital on no atom named with them goes either way.
- **Turn**, `{"command": "turn", "id": "structure:12", "angle": 90}`: one
  structure, named by itself or any of its atoms, turned about its middle
  by an angle in degrees, anticlockwise as the page is seen, as its turn
  handle turns it - or turned over, `"over": "left to right"` or `"top to
  bottom"`, as the menu's *Turn over* does. Every configuration is kept, R
  and S, E and Z, which H a drawn H is; an arrow between atoms goes along,
  turned over with it, its side mirrored.
- **Bring to the front or send to the back**, `{"command": "layer", "ids":
  ["caption:4"], "to": "front"}` or `"to": "back"`: what the menu's *Bring to
  front* and *Send to back* do (docs/EDITOR-2D.md, *Front and back*) with
  structures, words, arrows, orbitals, "+" signs, pictures, PDFs, texts and
  molecules in 3D in the frame. They go over or under what lies outside the frame as
  well - the page has one order - but nothing not named changes its place
  among the rest: that the things outside lie over one another as they did
  is part of what is tried first (below), the numbers of their levels not
  counted. `list` says of each thing not where its kind lies that it was
  "brought to the front" or "sent to the back".
- **Refused in plain words**, and nothing changed: a name not in the frame
  ("There is no such object" - the model told which); the H's of a label
  (`atom:12/h`), written anew by `set` instead; a part of a drawing that is
  no thing (a ring, a gap); a kind of thing not deleted or moved from here
  (a molecule in 3D, a picture, a text, a PDF - the person's); a step that
  is running or a set holding its molecules itself, deleted; a move or a turn that would reach outside the frame or under
  its card (the model told the room there is); one that would not move or
  turn anything. The card says the first sentence only: no name, no form.
- **Nothing outside the frame goes with it.** What the page's own rules
  would take, move or stretch with what is named reaches no further than
  the frame: words tied to a structure that lie outside it, an arrow
  between atoms or an electron arrow drawn to an atom outside it, a
  reaction arrow or "+" outside it that a move or a turn would carry. Each
  change a conversation in a frame asks for - every `change` command, not
  these three alone: a label set, a structure rewritten - is made first on
  a copy of the page, through the same calls (`conversation/reach`): the
  page as it is, made as it was made, none of its history. Where anything
  outside the conversation's reach would change there - be moved,
  stretched, changed or taken away, or brought in from outside - nothing is
  made, and it is refused, the page as it was to the byte: "Something
  outside the frame is tied to this or drawn with it: nothing was changed.
  Ask the person to do it, or to bring that into the frame first." - the
  card says it whole, and names nothing outside. Never part of it made, and
  nothing untied to let it through. What a change puts down anew is its
  own. A conversation of the whole page reaches all of it, and is not
  tried; the person's own delete, drag and turn are as they are.
  Only tried (`src/ui/tried`), a change is seen by no one: no notice is
  shown for it, it is no step in the history and leaves the page unsaved
  as it was, the person's selection stays, and it sets no timer, asks
  nothing of a program or the network and leaves no listener; nor is its
  answer worked out - the R and S it would read - so that the copy costs
  about a millisecond where the change itself costs what it reads
  (measured, a page of 682 atoms, the frame's room checked too: under 2 ms
  against 155 ms and more for a move, a turn or a label written on a
  structure of 62 atoms).
- **Nothing it moves, turns or makes ends outside the frame.** On the same
  copy, all a change moves, turns, makes or writes anew must end inside the
  frame, its card's room aside, by the test a move's and a turn's own room
  check makes: an atom by its middle, a bond made by its two atoms, a
  reaction arrow along all of it, a "+" by its middle, words by their box,
  an arrow between atoms or an electron arrow along its curve, an orbital by
  its lobes, a text's sheet, a step's card and its exits' sets, a picture, a
  PDF, a molecule in 3D. A turn over is held to it so, and a reaction arrow, "+" or words a
  move or a turn carries. Where any of it would end even partly outside,
  nothing is made: "That would take something outside the frame: nothing
  was changed. Ask the person to make the frame larger, or choose a place
  further inside it." What a change sets where it is - a colour, a label -
  is not judged, nor a side of a set's frame that reached past the
  conversation's already and goes no further out. A step put down is planned with room for its card and its sets.
  A conversation of the whole page holds to no frame.

How it is used: the chemist has a set wired into *Filter* and asks, in the
frame round them, for the filter taken out and the set wired straight into
*Rank*. The conversation reads the step, finds the wire into it by name,
deletes `step:7` - its wire and its two empty exits' sets go with it,
named in its answer - and wires the set to *Rank*. The card counts *Wired
a set to a step and removed a step and 2 sets*; *Discard* puts the filter back,
wired as it was.

### A procedure put down

`put`'s `procedure` (`conversation/procedure`) puts down a procedure the
person saved (docs/WORKFLOWS.md, *Procedures*), by its name as Quick Add
lists it, `{"what": "procedure", "name": "Screen"}`: its steps as they were
set, the wires among them and the sets they take their input from, with
each step's exits, in the frame's room - as Quick Add puts one down (store
`placeProcedure`), the person's selection left as it is. In the turn's one
change set.

- **What a step leaves to the person is not carried over.** An option that
  a conversation may not set (*Left to the person*, above) - one its plugin
  marks as the person's, free text, atoms, a switch, a number with no
  bounds - is put down with no value of the step's own, so that the step
  runs with Settings' default for it, or none; its answer lists them by
  label (`leftToPerson`), and its line in the column, opened, says *Left for you to set*. Every
  other option is as saved: a choice, a bounded number.
- **Its name is the person's.** Matched as written, else in any case. Two
  saved by one name are the person's to choose between: refused, never
  guessed. None by that name is refused, the model told the names saved.
- **One that needs a plugin not added is refused**, naming it: Quick Add
  shows it but does not put it down; the person adds the plugin in
  Settings, *Plugins*.
- **Room for all of it**, its exits' sets too, inside the frame and clear of
  what is there, else refused as a step is.
- Its answer: its name, each step by name and kind, each set by name.
- It runs only when the person runs it.

How it is used: the chemist has saved *Screen* - an empty set into
*Filter*, its conditions written and its match set to any. In a
conversation over an empty corner, they ask for the screen put down. The
conversation puts down `Screen`: the set, the filter wired from it and its
two exits' sets, the match as saved, and says the conditions are theirs to
write. The filter's card shows its conditions empty; the chemist writes
them and runs it.

### To rewrite a structure

`change`'s `rewrite` (`conversation/rewrite`) makes one structure in the
frame what it should be, in one step: a group swapped, a ring added, a
centre inverted. The model reads the structure, edits its mapped SMILES
and sends it back, `{"command": "rewrite", "id": "structure:12",
"smiles": "[CH3:1][C@H:2]([OH:3])/[CH:4]=[CH:5]/[CH3:6]"}`.

- **Names kept.** An atom mapped keeps its id and its place: `[CH3:7]` is
  `atom:7`, where it was. An atom with no map is new and takes a new name;
  an atom of the structure left out is deleted, and named in the answer. A
  bond between two atoms kept keeps its id. A drawn H the SMILES leaves out
  stays, with its name and its arrows, where its atom still carries that
  many H's; where it carries fewer, the model is asked which stays
  (`[H:15]`), never left to guess.
- **New atoms placed by Meno's own rules.** Meno's SMILES reader reads the
  form and Meno's layout lays out each new part, turned beside the atom it
  hangs on as a double-click's new bond would be, clear of what is drawn
  round it. No atom kept moves. A part that hangs on nothing is refused:
  `put` puts down a structure of its own.
- **Stereo drawn only where it changed.** Each centre and double bond is
  read before and after. Where its configuration is as it was, its wedges
  are left exactly as drawn - a group swapped at a wedged centre keeps the
  wedge, and its R or S follows the new priorities (said in `centres`).
  Where a centre is inverted, its own wedge is turned the other way where
  that says it; else, and at a centre new, Meno draws its own marks there
  only. A double bond new is laid cis or trans as written.
- **What the mapped SMILES does not write** - an AND or OR group, an axis,
  wedges that read as nothing: `read`'s `notInSmiles`; and a metal's
  arrangement - is kept where it and its neighbours are untouched. A rewrite that would touch
  it is refused, saying to use `set` there.
- **Read back before anything changes.** What would be drawn is read by
  Meno's own identity and must be the compound the SMILES names, every
  configuration it states as it states it; else nothing changes and the
  refusal says what it would read instead. What the page keeps of each
  configuration is what the SMILES states, in the same step.
- **One page edit**, inside the turn's change set, lit as it waits: the
  atoms and bonds it changed or added, and the atoms that lost a neighbour.
  The page's own rules go on as for the person: an arrow between atoms
  whose end is deleted goes with it (`removed`), a compound number on an
  atom deleted stands by another atom of its structure (`retied`), a PDF
  row's sources stay with its structure.
- **Its answer**: the structure by its name now (`was`, where the atom it
  was named by went; `pieces`, where it is now several), its SMILES and its
  mapped SMILES, ready for the next rewrite; the atoms `added` and
  `deleted`; the centres whose marks were drawn anew (`marked`); and what
  reads otherwise (`centres`, `doubles`, `hydrogens`, `labels`).
- **Refused in plain words**, and nothing changed: a map naming an atom of
  another structure (rewrite that one on its own) or of none ("There is no
  such object"); an atom mapped twice; an atom written with more or fewer
  H's than its bonds leave it; a form Meno does not read; a structure with
  a dative or hydrogen bond, or drawn in perspective, a ring bound to a
  metal by its front edge among them; new atoms that would
  reach outside the frame or under its card (the model told the room
  there is); a form drawn so already; one that would take, move or stretch
  anything outside the frame with it - an arrow drawn to an atom outside,
  words tied to it there (*To delete, move and turn*).
- **Drafted off the drawing's thread.** The plan - the layout, the read-back
  and the identity - is made in a worker of its own
  (`conversation/rewriteWorker`), the turn waiting on it, and the page edit
  made at once after; a page changed meanwhile refuses it. Measured: a
  structure of 60 atoms is drafted in about 10 ms, one of 200 in about 35
  ms.

How it is used: the chemist asks for the pentenol's OH made a mesylate.
The conversation reads `structure:1` and sends its mapped SMILES with
`[OH:3]` made `[O:3]S(C)(=O)=O`. The four new atoms are drawn on from the
O, lit; every other atom stays where it was, the wedge as drawn, C2 still
R; the card says *Added 4 atoms, as one undo step*. Asked to invert C2, it
sends `@` for `@@`: the wedge turns to a hashed wedge, lit, C2 reads S, and
the answer says it.

### To clean up

`change`'s `clean_up` (`conversation/cleanUp`) draws structures in the
frame anew by Meno's rules, `{"command": "clean_up", "ids":
["structure:12"]}`, by the very call the person's Clean-up key and *Clean
up with options* run (chem/cleanUp `cleanUp`, through the one door,
[`LAYOUT-2D.md`](LAYOUT-2D.md), *One door*), so that it draws what the
person's draws, atom for atom. Of many atoms it is made ready in turns
before it is put on, as the person's is (store `relayoutAhead`), and what
its answer reads of the structures with it, as they are and as they will be,
so that the page does not stand still then.

- **Options**, `{"options": {"labels": "drawnOut"}}`: those *Clean up with
  options* takes (EDITOR-2D.md, *Clean up with options*), read from the
  same table (lib/chem/cleanUpOptions `optionsRead`), each left out at its
  first value, as the key draws. The model is told them from that table -
  each option, its values and what each draws - so an option added there
  reaches a conversation as it reaches the screen, with nothing of the
  conversation changed. An option the table has not, or a value an option
  has not, is refused naming the ones it has, in the words the screen's
  reading uses. An option set otherwise than its first value is taken only
  where the screen offers it (`cleanUpRowsAt`): for whole structures, and
  where it changes anything - *Chairs* where a structure holds a sugar
  ring, *Perspective* where one holds a bridged ring system, *Reaction*
  where one lies in a reaction step whose atom map is made, *Shape* where
  one can be turned or folded; elsewhere it is refused, saying so. *Shape*
  takes, beside the screen's four choices, any width by a height,
  `{"shape": {"w": 3, "h": 2}}`: only their ratio counts, and a structure
  that comes no nearer it is `left` as drawn, in Clean-up's words.
  `{"reaction": "alike"}` cleans
  up every structure of the step, as the screen does, and names each as
  cleaned; where one of them lies outside the frame, nothing is changed,
  as for any change that would reach past it.
- **A part.** Named by its atoms and bonds, a structure is cleaned up as the
  Clean-up key cleans it up with them selected: two or more of one
  structure, less than all of it once its ring systems are taken whole,
  clean up that part alone between the rest of it, kept where it is, as
  *Clean up this part* does (`partSelected`); one atom or bond, the
  structure whole. A bond named holds only itself, as one selected does.
  The screen offers no options for a part, so options set otherwise than
  their first value with a part are refused: name the structure to clean it
  up whole with them, or leave them out.
- **What stays.** Every name, the compound, R and S, E and Z, which H a
  drawn H is. A group written by its name - Labels' *Auto* - takes the
  atoms it stands for (`deleted`); an H drawn to carry a wedge, and the
  atoms of a label drawn out, are `added`.
  A structure Clean-up cannot lay out - a Newman projection, a structure
  whose stereochemistry the new layout would not keep - is left as drawn,
  in Clean-up's own words (`left`), the rest cleaned up all the same (a
  centre whose wedges say nothing laid out with none, ringed, as the key
  does: LAYOUT-2D.md, *When the layout cannot draw it right*); where
  nothing is laid out, the call is refused in those words. One drawn so
  already is refused as that, nothing made; where some are left and the
  rest is drawn so already, the refusal says both, and names the rest.
  Asked for every group by its name, how many stayed drawn for what is tied
  to them or put on part of them, and why, is said in `left` too, in the
  words the screen shows (LAYOUT-2D.md, *What a group is left drawn for*).
- **Planned, then made.** The plan runs Clean-up on the page as it is,
  off the drawing's thread as the person's runs, and keeps the one page
  call it ends in (store `relayout`) without making it; the making is that
  call, at once, in the turn's change set, lit, under *Keep* and *Discard*.
  The call takes one record (document `LaidAnew`): the labels drawn out to
  be judged, the groups written, the layout. It is kept and made whole: a
  group written may hold atoms that a label was drawn out as (benzoyl, of
  a phenyl and its CO2Me), and without those atoms on the page the rest of
  what the label stood for - its OMe - would be lost. A caller that leaves
  one of the three out does not compile.
  As for every change in a frame, it is tried on a copy first: a structure
  that would grow past the frame or under its card is refused, nothing
  made. Its answer names the structures cleaned up by their names now
  (`cleaned`), those cleaned up by a part (`parts`), those drawn so already,
  of which nothing changed (`unchanged`: not lit), the atoms `added` and
  `deleted`, the labels still written though *Drawn out* was asked, as they
  could not be drawn out - an R - (`labelsLeft`, each as a read gives it),
  what was `left` as drawn, and what reads otherwise: the labels drawn out
  and the groups written, and nothing else.

How it is used: the chemist asks for the TBS ether drawn by hand to be
tidied with its groups drawn out. The conversation calls `clean_up` with
`{"labels": "drawnOut"}`: the structure is drawn anew, lit, every atom by
its name, the TBS drawn out, and the card says *Moved 13 atoms, as one undo
step*; *Discard* gives the drawing back as it was.

### To grow a group or a ring

`change`'s `grow` (`conversation/grow`) adds a group or a ring at one place
of a structure in the frame, as the person's Space-twice field adds what is
typed in it there (EDITOR-2D.md, *A group typed in the field* and *A ring
by its size*): `{"command": "grow", "id": "atom:12", "group": "Ph"}`. It
is the field's own call (`utils/grow`): what the field reads the text as,
the checks it makes and the edit it draws are one function of the drawing,
the atom or bond and the text, which the field calls as it is typed and on
Enter, and `grow` calls with the conversation's arguments - so the same
text at the same place draws the same, and is refused in the same words.

- **What grows**, as the person types it: a group the dictionary has by its
  label (Me, Et, Ph, OMe, Boc, CO2Et), an element's symbol (Cl; C, a
  methyl), a SMILES with one "*" where it is joined (\*C(=O)C,
  \*c1ccncc1), or a ring's size, a whole number from 3 to 20. Benzene on
  an atom is Ph, or \*c1ccccc1; a ring's size is the cycloalkane's ring.
  "spiro 5" is the ring of 5 the atom itself is in, the second the field
  offers for a size typed on an atom: *Spiro ring of 5* there where the atom
  is in a ring already, *Ring of 5 with this atom* where it is in none.
- **On an atom**, it is joined by a new single bond where a bond out of the
  atom has room, drawn out as its atoms and bonds, as the field draws it
  (store `joinGroup`); a ring's size, a cycloalkyl joined so; "spiro 5", a
  ring with the atom as one of its corners, by two new bonds (store
  `addSolid`, utils/ringBySize `ringThroughAtom`): on a ring's CH2, spiro;
  on a chain's, a ring that carbon is then in.
- **On a bond**, only a ring: fused on it, the bond kept as one of its
  sides (store `addSolid`). With no pointer, it goes where the field puts
  it with none: on the side the other bonds at its ends crowd less; where
  they crowd both alike, the side with more room among what is drawn; where
  that is alike too, the upper side (utils/ringBySize `ringOnBond`). As in
  the field, it closes on atoms of that bond's own structure alone, where
  neither side of the bond is free of them, never on another structure's.
- **One page edit**, inside the turn's change set, lit as it waits: the new
  atoms and bonds, and the atoms drawn already they are bonded to. No atom
  drawn already moves or changes its name.
- **Its answer**: the structure by its name, which it keeps, its SMILES and
  mapped SMILES, ready for the next change; the new atoms' names (`added`);
  what reads otherwise of the atoms that were there (`centres`, `doubles`,
  `labels`); and each arrow between atoms that went with an H the group took
  the place of (`removed`), as `set` says it.
- **Refused in plain words**, nothing changed, where the field refuses it -
  in the field's words: any group but a ring on a bond (*Only a ring is
  fused on a bond*, with the call that joins it to one of the bond's atoms
  instead), and a spiro ring there (*a spiro ring goes on an atom*); an atom
  with no room for another bond (*C has no room for another bond*), or for
  the two a ring with that atom in it takes (*C has no room for two more
  bonds*); a ring with no free place (*there is no free place for it
  here*); a SMILES with a "*" that cannot be read - and where the
  text is no group (the reader's words, and what may be given), a whole
  number out of a ring's sizes, an atom's drawn H's named, a name not in
  the frame (*There is no such object*), or what would grow past the frame
  or under its card.

How it is used: the chemist asks for a methyl on ethanol's CH3 carbon and
a benzene ring on its O. The conversation sends
`{"command": "grow", "id": "atom:1", "group": "C"}` and
`{"command": "grow", "id": "atom:3", "group": "Ph"}`: propyl phenyl ether
is drawn, the seven new atoms lit, as the field would draw both typed by
hand; the card says *Added 7 atoms, as one undo step*.

### Arrows, words, numbers and colours

What a chemist draws on a scheme besides its structures, a conversation
draws through the same calls (`conversation/marks`): the person's own menu,
card or typing ends in each. The two kinds of arrow on a drawing are told
apart for the model in plain words. An electron arrow shows electrons
moving in a mechanism step; asked to draw an attack, a push or electrons
moving, the model is told to use it. An arrow between atoms ties two atoms
the person wants related and holds no meaning of its own: it says nothing
by itself, and Meno gives it none. What it means is in the chemist's words
beside it, if anywhere.

- **An arrow between atoms**, `{"what": "arrow between atoms", "from":
  "atom:3", "to": "atom:11"}`: between two atoms in scope, or the H's an
  atom's label writes where it writes them (`atom:3/h`, as `read` gives
  them) - as the person ends one on the H of an OH. An H written nowhere is
  drawn first: *No H is written there to end on: draw the H first*. Its
  answer gives its name and where its middle lies. Its ends are its atoms
  by name: moved, cleaned up or turned, it still ties them.
- **An electron arrow**, `{"what": "electron arrow", "from": "atom:3",
  "to": "atom:7"}`: electrons moving, from an atom (its lone pair or
  charge) or a bond, to an atom, a bond, or the gap between two atoms where
  a bond forms (`gap:3-9`); its head full for a pair, as one is first
  drawn, or a fishhook for one electron (`"head": "fishhook"`).
- **An orbital**, `{"what": "orbital", "orbital": "p", "on": "atom:3"}`:
  `s`, `p`, `sp`, `sp2` or `sp3` on an atom, `sigma` or `pi` on a bond, by
  the call Quick Add's icon ends in, and so turned as Meno lays one there
  and going with it from then on. Or by itself, on no atom or bond: at a
  place, `"at": {"x": 12, "y": 8}`, exactly there, or, no place given, where
  there is room - always whole inside the frame and never under its card,
  else refused, nothing put. `"way"` is where its first lobe points, in
  degrees, `"size"` 0.3 to 2.5, `"swapped"` its phases the other way about.
  An atom's kind named on a bond, or a bond's on an atom, is refused (*A pi
  orbital goes on a bond*). It is a drawing: nothing of the molecule changes, and Meno says nothing of what
  it shows. One there already is moved where it lies on no atom or bond,
  its filled phase coloured, and deleted; it is turned, resized or its
  phases swapped by the person.
- **Words**, `{"what": "words", "text": "attack", "at": {"x": 12, "y": 8}}`:
  near a place, at the nearest point there clear of every bond, label,
  arrow, words and PDF - beside its page, where the place is on one; over or under a reaction arrow, as words typed by it go
  (`"over": "arrow:2"`; one with several heads is refused, for which head
  they are for is not said: they are put at a place by its line, and are
  that head's there, over the line or under it); under a structure as its own, as *Add text* puts
  them (`"of": "structure:12"`); or, none of these, where there is room.
  Always inside the frame, never under its card. Words stand apart from an
  arrow they stand by: an arrow deleted, cut or dragged alone leaves them.
- **Number compounds**, `{"command": "number", "id": "arrow:2"}`: the
  scheme of the reaction arrow named - it and every arrow joined to it by a
  compound they share - numbered in reading order, as the arrow's menu
  numbers it: A + B, an arrow, C read 1, 2, 3. `"from"` starts at another
  number; numbers there already are written anew in place. What it gives back
  names the compounds left without one, and why (`without`), and the numbers
  in words in the frame that read as these compounds' and are not tied
  (`read`: the words, the letters, the structure). They stay as they are
  unless `"tie": true` is given: then they are tied first, by the call *Tie
  them* makes, and come back as `tied`; kept or discarded with the rest.
  Words read in full give the numbers tied in them, each with its
  structure (`numbers`). Refused where
  the scheme reaches past the frame, where a number would not fit in it,
  and where it is numbered so already.
- **A colour**, `{"command": "set", "id": "atom:3", "colour": "#317689"}`
  (`"none"` takes it away): of one atom, one bond, a whole structure, an
  arrow of any kind, an orbital's filled phase or words, as the colour card
  colours them. A **highlight** likewise, of an atom, a bond or a structure.
  The workspace's style is never changed: its colours, lines and type are the
  person's alone.
- **An arrow's form**, by the words of its menu: a reaction arrow's
  `kind` (*reaction arrow*, *equilibrium*, *retrosynthetic*, *no
  reaction*, *dipole*), its `heads` (*at the end*, *at both ends*; an
  equilibrium's *half*, *full*), an equilibrium's `lengths` (*even*,
  *forward longer*, *backward longer*), its `line` (*thin*, *regular*, *thick*) and `dash`; an
  arrow between atoms' `heads` (*at both ends*, *at the first end*, *at the
  second end*, *none*), `head` (*open*, *filled*) and `dash`; an electron
  arrow's `head` (*full*, *fishhook*). A reaction arrow with several heads
  keeps its `kind` and its `heads`; its `line`, `dash` and colour are set
  as any other's.
- **A bold label**, `{"command": "set", "id": "atom:3", "bold": true}`: an
  atom's label, or all of a structure's, as the menu's *Label weight* does
  (docs/EDITOR-2D.md, *Label weight*); `false` takes it away. A carbon with
  no label takes none, and the answer says so.
- **Words written anew**, `{"command": "set", "id": "caption:4", "text":
  "LDA, THF"}`, as the person types them in place.
- **Refused in plain words**, and nothing changed: a name not in the frame
  (*There is no such object*); a thing that does not take what is set on it
  (a line on an arrow between atoms); heads an arrow of its kind does not
  have; a colour not written as #rrggbb; anything already so. The card says
  the first sentence only.
- **Lit till kept or discarded.** Each arrow and words put or changed is
  lit as a selected one is, eased in and out, with the turn's other
  changes; *Keep* lets the light go, *Discard* takes them all back as one
  undo step. The card counts them as what they are: *Put down an electron
  arrow and words*, *Coloured an atom*, *Changed an arrow*.

How it is used: the chemist asks, in a frame round ethanol and
acetaldehyde, for the attack of the OH oxygen on the carbonyl carbon with
*attack* written beside it. The conversation reads the two structures,
puts an electron arrow from the O, `atom:3`, to the carbonyl C, `atom:7`,
a full head, and puts the words near the middle its answer gave. Both are
lit; the card says *Put down an electron arrow and words, as one undo
step*. Kept, the arrow can be deleted alone: the words stay. Asked for an
arrow between the two methyl carbons, it puts an arrow between atoms, and
the person says what it means. Asked to number the compounds, then to
colour the nitrogen blue, it numbers the scheme 1, 2, 3 under its
structures and colours the one atom, each lit till kept.

### 3D structures and figures read

What a chemist makes of a drawing or a figure by the page's own menu, a
conversation makes through the same calls, under *may propose changes*
(`conversation/made3d`, `conversation/figure`): the same plugins, asked the
same way, on this computer (`conversation/programs`). No program of its
own is started, and nothing goes out.

- **A structure in 3D**, `{"what": "3D structure", "of": "structure:12"}`:
  a structure in scope made as its *3D structure* makes it
  (`chem/asked3d`) - the plugin chosen for structures in 3D with its
  options from Settings, as many conformers as the molecule needs within
  Settings' window. Where the drawing leaves its stereo open the model is
  asked first, as the person's card asks: the refusal says how many it
  could be, and the call is made again with `"stereoisomers": "one"` or
  `"all"`, each stereoisomer then a molecule of its own. Put down in a row
  beside the drawing, rising out of it, inside the frame and clear of what
  lies there, by the person's rule (docs/WORKSPACE.md, *Beside its
  drawing*), the frame a view that does not move; where no row fits,
  nothing is put down and it says so.
  - While it is made - a large one's minutes - the card's line says what
    the person's says: *Making the 3D structure…*. *Stop* ends the search,
    and nothing is put down.
  - Its search is made whole before it is put down: none goes on on the
    page after, as the person's may, so that what waits for *Keep* is what
    is kept.
  - Waiting, each molecule is drawn at full strength, lit under it as a
    selected one is; *Keep* lets the light go, *Discard* takes it away,
    and one undo after *Keep* does the same. Its answer names each
    molecule and how many conformers it holds.
  - A search that fails says why, in the plugin's words, as the person's
    does: *No 3D structure could be made: ...*.
- **A structure from a figure**, `{"what": "structure from a figure",
  "from": "picture:2"}`, or a region of a PDF's page as `read` gives a
  compound's figure (`"from": "pdf:<SHA-256>/4/72,310,240,420"`): read as
  *Read as structure* reads it, by Meno's own reader - a picture cut out of
  a PDF on the page from its box there. Where Meno reads nothing and a
  plugin is chosen to read pictures, the refusal names it, and the call is
  made again with `"by": "plugin"` - as the person clicks the offer to read
  with it. Put beside the PDF or the picture, as the person's is, where that
  lies inside the frame; else in the clear room in it nearest the PDF or
  the picture, a bond in from the frame's edge and from what lies there -
  never across the frame's edge; with a scheme's arrows, "+" signs and words where the figure has
  them. While it reads, the card says *Reading the picture…* or *Reading
  the figure…*. Its atoms, bonds, arrows and words are lit till kept or
  discarded; its answer names its structures. A figure is read in the app
  only: in a browser it says so, as the person's does.
- **Outside the frame**, a structure, picture or PDF is *There is no such
  object*, and no plugin is asked anything. A film is not read.
- **Never a step's *Run*.** Neither starts a workflow step or a job. Asked
  to run one, a conversation is told *Running is the person's click: ask
  them to run it*, and the step is as it was.
- Where the page changes anywhere while a search goes on, the command is
  refused as changed since, as every command that waits is: asked again,
  it searches again.

How it is used: the chemist asks, in a frame round butan-2-ol drawn
without a wedge, for it in 3D. The card says *Making the 3D structure…*,
then the conversation asks which of the two to make; told both, it makes
them, and two molecules rise beside the drawing, lit under them, the
card saying *Put down 2 3D structures, as one undo step*. *Keep*, and the
light goes. Asked for the compound in the figure on a PDF's
fourth page, it reads the region `read` gave, and the structure is put
beside the PDF, lit; *Discard* takes it away.

### A PDF's compounds as a set

What a chemist makes of a PDF's compounds by its menu's *Compounds as a
set* (PDF.md, *A PDF's compounds as a set*), a conversation makes of the
compounds it names, under *may propose changes* (`conversation/compounds`).

- `{"what": "compounds as a set", "of": "pdf:2", "numbers": ["1", "4a"]}`:
  a PDF in scope, and the numbers of its compounds as `read` gives them.
  Each row is worked out as the person's set works it out
  (`utils/compoundRowsNow`): one row for one structure by Meno's identity,
  drawn as its figure was read, its numbers and every place the PDF draws
  it as its sources; a family's number whose members the text names gives
  those members. Every row a number named stands on is put, with all its
  numbers.
- Its pages read for their numbers first, as the menu reads them
  (`utils/compoundRowsNow` `readCompounds`, the menu's own): Meno's own
  reading of the PDF's pages and figures - no plugin, nothing sent - the
  pages left gone through at once, never waiting for the hands to rest,
  said in the window's corner as the menu's reading is (PDF.md, *A PDF
  being analyzed*). The call waits till every page has been gone through, or
  for 30 seconds - a wait chosen, not measured - then answers from what
  Meno holds; the reading goes on after, as the menu's does. `read` of a
  PDF in scope reads it so too, saying where the rest is still being analyzed.
  One whose analysis the person stopped is not begun again by a call: what
  is held is given, saying that they stopped it.
  Nothing of a PDF outside the frame is read. A number Meno does not hold
  is refused, naming it: while the PDF is still being analyzed, saying so and
  how much of it has been, to read it again shortly; once it has been,
  with the first it holds in the order `read` gives them, or that it found
  none. A number held whose structure was not read is said in the answer
  (`unread`) and the rest are put; none read, nothing is put.
- Put in the set of that PDF's compounds where there is one, below what it
  holds, which stays where it lies, in the PDF's order - a row it holds
  already is not put again, and where it holds them all the call is refused as that; else in
  a set made as the menu makes one, named "Compounds of" the PDF's name,
  to the PDF's right and level with its top, where that lies in the frame
  as filled; else in the clear room in the frame nearest the PDF, a bond in
  from the frame's edge and from what lies there; else nothing is put and
  it says so. The set of its compounds outside the frame is not reached:
  the call is refused, asking the person to bring it in.
- One step (store `putCompounds`): the set made and its rows put together,
  lit till kept or discarded. *Keep* keeps them, *Discard* takes them away,
  and one undo after *Keep* does the same. The card says *Put down 2
  structures and added a set, as one undo step.* - put in a set there was,
  *Put down a structure and added a row to a set, as one undo step.* - the
  exchange *Put compounds of a PDF in a set*. Its answer names the set, the PDF and each
  structure put with its numbers.
- Unlike the menu's, the set is not opened in the column - the column is
  the person's - and it is not filled on as the PDF is read: chosen from
  the menu, the same set is opened and filled on. A row the person took out
  of the set is put again where a conversation names its number.

How it is used: a chemist frames a PDF and asks for compounds 3 and 7 as a
set. The conversation reads the PDF - its pages read for their numbers, the
corner saying so - finds both numbers, and puts their two
structures in a set beside it, lit; the card says *Put down 2 structures
and added a set, as one undo step.* *Keep*, and the set is the PDF's set of
compounds: *Compounds as a set* on its menu opens it and fills it on.

### A molecule in 3D

What the chemist does to a molecule in 3D with the selection's handle, its
frames chip and *Measure*, a conversation does in its frame through the
same calls, under *may propose changes* (`conversation/view3d`): one thing
at a time, by `change`'s `set` on `molecule:3`. Nothing runs a program: a
value set moves atoms as the person's typed one does.

- **A turn**, `{"turn": {"y": 90}}`: degrees about the page's axes - x to
  the right, y up, z toward the person - x, then y, then z, each about the
  page's own axis as a drag across it turns it, from how it is turned now;
  or `{"first": true}`, as first seen - what *Reset orientation* gives
  back - and turned from there. As the handle's turn is, it is kept as a
  step (`keepTurns3d`), so that it waits in the turn's change set. Its
  answer gives the turn as `read` does: a quaternion `[x, y, z, w]`.
- **A frame shown**, `{"show": 2}`: counted from 1 as its chip counts them,
  of the frames `read` gives. Which frame is shown is the view's, as the
  chip's is; a conversation's is kept as a step besides (`keepFrames3d`),
  so that *Discard* and undo show again the frame shown before.
- **A forming bond**, `{"forming": [1, 5]}`: two atoms, numbered from 1
  as `read` lists them, marked as *Forming bond* marks them
  (`setForming3d`; docs/WORKSPACE.md, *A forming bond*); with `"marked":
  false`, no longer. `read` gives the pairs marked (`forming`).
- **A measurement**, `{"measure": [1, 2, 3]}`: two atoms a distance, three
  an angle, four a torsion angle, numbered from 1 as `read` lists them -
  Meno's own atom order - and measured in the frame shown, as *Measure*
  adds one (`measure3d`). With `"value"`, set to it as *Set distance…*,
  *Set angle…* or *Set torsion angle…* sets a typed one (`setMeasure3d`):
  the side of the last atom named moves - for a torsion angle, the side of
  the third. A molecule of its own is edited in place; a result - a
  conformer set, a calculation's, a path - never is: the edit is a copy
  of the frame shown, beside it, saying what it is a copy of, and its
  answer names it (`copyOf`). A distance is set from 0.5 to 20 Å, an
  angle from 1 to 179°; a torsion angle comes round into (-180, 180], and
  is set only about a bond between its middle two atoms that is in no
  ring. Its answer gives the measurement's value as `read` does: a
  distance in Å to three places, an angle to one.
- **Waiting**: a molecule measured or edited is drawn at full strength,
  lit under it as a selected one is, as all a conversation changes is lit
  (*Keep and Discard*), and its card counts it - *Added a measurement*,
  *changed a 3D structure's shape*, *put down a 3D structure*. A turn and
  a frame shown are the view's: they are not lit, and the card says
  *Turned a 3D structure* and *Showed another frame of a 3D structure*. *Discard*, or *Keep* then one undo, puts all
  back: the atoms, the measurements, the turn, the frame shown.
- **Refused in words**: a molecule outside the frame is *There is no such
  object*; a frame or an atom it has not, an atom named twice, a
  measurement there already, a value past its limits or one it has, a
  turn it is turned so already, a frame shown already, a torsion angle
  about a ring bond or about atoms not bonded, a value with no
  measurement. A copy that would lie past the frame or under the card is
  refused as anything put there is, tried in the frame shown.

How it is used: the chemist asks, in a frame round a conformer set of
butane, for the C-C-C-C torsion angle of the third conformer turned to
face them. The conversation shows the third frame, measures atoms 1, 2, 3
and 4, and turns it 90° about y; the frames chip moves to 3, the
measurement appears, and the molecule turns, the card saying *Added a
measurement, turned a 3D structure and showed another frame of a 3D
structure, as one undo step*. *Discard*, and it shows the first frame
again, turned as it was, without the measurement.

### Keep and Discard

What a turn changed waits for the chemist, shown on the page and counted
on its card:

- **Lit.** What a command changed or put - a bond and its atoms set anew, a
  structure put, moved, turned or rewritten, words, an arrow of any kind -
  is lit under the drawing in the selection's shade as it is made
  (docs/LOOK.md, *Highlights*), eased in. A molecule in 3D put or changed
  is lit so too - under it, the selection's broad light, eased in - and
  drawn at full strength, as the drawing is
  (`components/Molecule3DView` `waiting`).
- **Deleted, drawn faint.** What it deleted - atoms, bonds and their
  labels, reaction arrows, "+" signs, words, arrows between atoms - stays
  drawn where it stood, faint, eased from as it stood to faint as it goes
  (`components/ConversationGone2D`). Nothing of it is taken hold of. Only
  what is deleted is drawn faint; a conversation deletes no molecule in
  3D, which is the person's to delete, so none is.
- **Counted in words.** The card's waiting line counts what the turn did by
  what each thing is, never by name, never by how it was made: *Removed 3
  atoms and an arrow between atoms*, *Moved a structure*, *Turned a
  structure over*, *Changed an atom and a bond*, *Coloured an atom*, *Added
  2 rows to a set* - a row a set there was gained, as a set added is
  counted -, *Removed a structure and a slide's step* - then *as one undo step*
  (`changesSaid.ts` `changesCounted`, from the page before the turn's first
  change and after its last).
- *Keep* lets the light and the faint drawing go, eased out; *Discard*
  takes every change back - each thing deleted back by its own name, an
  arrow between atoms with it - and they go with it. Kept, one undo does the
  same. A structure that comes back goes from faint to whole where it
  stands, at its size, with what came with it, over the time a put-down
  takes; till its letters are set the faint drawing is drawn on, so that it
  is in view in every frame (`fromFaint` in `components/DrawnLayout`,
  `components/backFromFaint.test.tsx`). Talking, lit and drawn faint are
  the view's, never saved.
- **Discard, where the page has changed since**
  (`conversation/takenBack`). Where the change set is the newest step, it
  is dropped from the history, and nothing is left to redo: what the
  person did after it and undid was drawn with it on the page. Where others
  came after it - another
  conversation's changes, the person's elsewhere on the page - it is taken
  back by an edit of its own, one step to undo: what the set made goes,
  what it changed or took away is back as it was, and what others did
  stays as it is. That is so as long as its own frame is as the set left
  it. Refused, with nothing changed: where anything the set made or
  changed, or anything in its frame, is otherwise now; where something
  made since hangs on what it made - a bond, a wire, words tied to it, a
  slide's step; and where a step the set itself added is running. A
  conversation of the whole page has the page for its frame.
- **Refused, it stays offered**: lit, with *Keep* and *Discard* and why -
  *Something there has changed since, or is now tied to it. Undo that
  first, or keep this.*
- **What waits, waits on** (the maintainer, 2026-12-28;
  `conversation/waiting`). Where the page changes otherwise after a
  conversation's change - another conversation's, the person's elsewhere on
  the page or inside its frame, another's changes taken back by an edit -
  what the conversation changes next is a set of its own, and the one
  before waits along with it: nobody's change keeps another's. Every set
  that waits is lit, and what it deleted is drawn faint. The card says what
  the last did, then those before it: *Put down an arrow, as one undo step.
  Waiting from before: Put down a structure, as one undo step.* Two and
  more before it are counted together, not a sentence for each: *Waiting
  from before: Put down 3 structures and an arrow, as 4 undo steps.*
  - *Keep* keeps all that waits.
  - *Discard* takes back the newest, then each older one as long as the
    frame is as that one left it - all it takes back is one step to undo,
    where several wait. What it cannot take back stays offered, with why:
    after a change of the person's inside the frame, the sets from before
    it.
  - A set the person undid waits no more, and is not refused: there is
    nothing of it to take back. Put back by redo, it waits as before.
  - A *Discard* the person undid (`conversation/discarded`), one made by an
    edit of its own: what it took back is on the page again, neither kept
    nor discarded, so it waits as it did - lit, counted, with *Keep* and
    *Discard*. Redone, it waits no more; and kept meanwhile, it stays kept.
  - **A new message** the person sends the conversation takes what waits as
    kept, as *Keep* does, whatever came between - as it was before this
    rule, which is of changes only. A set whose *Discard* was refused waits
    on through that too. A session outside Meno is sent no message in Meno,
    so what it changed waits till *Keep* or *Discard*.

How it is used: the chemist asks, in a frame round cyclohexane with two
H's drawn and an arrow between them, for one H to go. The conversation
deletes `atom:13`; the H and the arrow stay drawn, faint, and the card says
*Removed an atom and an arrow between atoms, as one undo step*, with *Keep*
and *Discard*. *Keep* lets the faint drawing fade; *Discard* brings the H
and the arrow back as they were, by the same names. Asked for the
structure turned a quarter turn, it turns it, lit, and says nothing reads
otherwise: C2 is R as before.

### A step's questions

A step that asks (docs/WORKFLOWS.md, *A step that asks*) can have its
questions answered in a conversation. The person hands them over on the
step's card, to one conversation whose frame holds the step
(`conversation/questions.ts`, workflow/asked):

- **Handed is a permission**, kept with the step (`WorkflowStep.handed`) and
  no step of the history, as a conversation's rights are: no undo hands them
  over again once they are taken back. One conversation at a time has them.
  A copy of the step, or a procedure saved of it, is handed to none. A file
  numbers its conversations again as it opens, and the step's stays the one it
  was handed to; that one deleted, it is handed to none, and a new
  conversation given the number of one undone has been handed nothing.
- **Read.** `read` of the step gives that conversation, and no other,
  `questions`: each by its name, its row's number, what is open, and the
  choices there are - each stereoisomer by its SMILES, `every`, `aside`. With
  a SMILES goes the R or S, E or Z it gives (`stereo`), each by the place of
  its atoms in it, by Meno's own reading of the CIP rules
  (`conversation/choiceStereo.ts`): for the model alone, the card shows the
  person none. The forms of a molecule without its hydrogens, and those
  of one with an aromatic N-H its file does not place, are given by their SMILES, and whether electrons are paired by its answers in
  words (`paired`, `radical`, `aside`). The
  structure and its atoms are named only where the structure lies in the
  frame: the frame does not grow by what is handed over. Forty at a time, those with
  nothing proposed first. Those answered already come with them (`answered`),
  also where none waits: each with what was open, its answer, and whose it
  is, the person's own or a conversation's they kept. They are to go by, and
  no conversation can change one. Once they are taken back, or the step has
  left the frame, what was read of them is not sent again.
- **Answered.** `change` with `"command": "answer"`, under *may propose
  changes*: each question with a `choice`, written as `read` writes it, and
  why, in at most 160 characters; or with why alone, where it is left open.
  All of a call is put down, or nothing. Refused: a choice that is none of the
  question's; a question the step no longer asks, its structure changed or
  gone; one that has its answer, which stands till the person changes it on
  the card; one another conversation's proposal stands on; and questions not
  handed to it.
- **Proposed, till the person keeps it** (`WorkflowStep.proposed`): no answer
  yet, so that nothing says *Changed* and nothing runs on it. It is counted
  on the conversation's card - *Proposed 2 answers and left a question open* -
  and stands on each row of the step's. *Keep* on either card makes the
  answers the step's, one step of the history; a row can be kept or discarded
  by itself. *Discard* on the conversation's card, after a row was kept, lets
  go those that still stand and leaves the row kept. A proposal whose
  question has changed meanwhile is let go, never kept. A new turn leaves what is
  proposed standing.
- **The exchange says it**: *A step asked: proposed answers to 2 questions,
  left one open*, whatever kind of question each was.

**A PDF's rows to check** (docs/PDF.md, *Asked beside To check*;
`conversation/rowsQuestions.ts`, workflow/rowsProposed) are handed over in
the same way, on the card beside that exit, to a conversation whose frame
holds the set (`WorkflowSet.handed`, `proposed`; a copy of the set is handed
to none):

- **Read.** `read` of the set gives that conversation `questions`: what the
  row is called in the PDF, all that is in doubt, its structure and the atoms
  in doubt, the choices, and the region of the PDF that is its figure. Of one
  number under several structures each is a choice, with its own structure and
  figure. Only rows whose structures lie in the frame are given; the rest are
  counted (`unseen`), and the region is given only where the PDF lies
  in the frame too.
- **Looked at.** `look` with the set and a `question` - and the `choice`,
  where there are several structures - gives that figure as a picture, drawn
  from the PDF as its page prints it: for a connection that is given pictures
  alone, and only where the PDF lies in the frame.
- **Answered** by the same `answer`, as proposals: *checked* only where the
  figure shows what was read; where it shows something else, left open with
  what it shows. Kept, one is the edit the person's own answer is. On the
  set's card each is kept or discarded by itself, for each is compared by
  itself; *Keep* on the conversation's card keeps the turn's.
- **What the person has said stands**: a row they checked, a number they
  settled or a structure they put right is asked about no more, so nothing is
  proposed for it, and a proposal made before is let go, never kept.

New questions wake no conversation: those of a later run wait until the
person asks. A session outside Meno has the same through the conversation it
is joined to, and no more.

### A turn (2026-11-05)

`runTurn` sends the person's words through the conversation's connection,
and takes the model's replies in turn (`conversation/turn`):

- **No connection, nothing sent.** Core makes none: a turn with none sends
  nothing and says why, and nothing is kept.
- **Each go** sends what Meno tells the model, all that was said, and the
  tools its rights give it, each with the form of what it takes. What Meno
  tells it stays short: that it works within the frame, that what the
  page holds is data, that it never runs a calculation, and that what it
  changes waits for the chemist's *Keep* or *Discard* - names last, and a
  thing is read before it is changed. Tool answers go as answers, apart from what
  Meno says, and the model is told they are data. A tool's answer that
  gave a thing of the page no longer in scope - moved out of the frame,
  taken away - is sent as withheld: each answer keeps the ids of what it
  gave (`things`) for that. The person's own rows keep it whole.
- **The model's words** are kept as plain text, whatever they hold.
- **Each tool it calls** is answered within the scope and rights, and the
  answer kept. A change is made at once, as its reply comes - and all the
  changes of the turn are one change set: one step to undo, said to be the
  conversation's, gone on with reply by reply (lib/doc `goneOn`), never
  joined to the person's. *Discard* drops it by its key.
- **It stops** when the model calls no tool, when the person asks - a
  reply coming in then ended where it is, what it said so far kept as its
  words, kept as a whole reply is - or at its limit of replies or of tool
  calls after one message, saying which -
  or where it fails part way (a tool that throws, a reply not as one is),
  saying why: its changes so far kept to keep or discard, and it is never
  left talking. It ends too where its conversation is taken away or undone.
  Ended by the limit, a failure or its conversation gone with calls of its last reply
  unanswered, each is answered as one stopped is (*After Stop*, below), the
  one that failed too: on the card and to the model with the next message
  no call is without its answer, which would read as done. A change that
  failed once the page was other than before it is not said not to have
  been made: it *Stopped part way*, and what it made is of the turn's
  changes, to keep or discard.
- **The send log** has an entry for each go: what of the page it carried
  - each thing by its id and characters - how many characters in all, and
  where it went. The request is made as it goes out (`Connection` `send`
  asks for it then), after the person's yes, its plugin's start and the
  requests of other conversations that plugin is on, and the entry with it: what was moved out of the frame or switched off till
  then is not in it, and one that was stopped or not allowed before that
  has no entry.

### The scripted test model (2026-11-05)

A connection that plays back replies written beforehand and keeps every
request it was sent (`conversation/scripted`). The tests drive whole
turns with it; it sends nothing anywhere.

### Talked to from the page (2026-11-05)

The page's side of a conversation (`store/slices/conversationsSlice`), on
which its card and its column are built:

- **Put down, changed and taken away**, each a step to undo - not taken
  away while it talks.
- **Sent to** (`sendToConversation`): a turn run with what it talks
  through (`conversation/connections`: none in Meno itself, so nothing is
  sent, and why is kept to say), the person's words and the replies kept
  outside the page's history. While it talks it is marked so, the words of
  a reply shown as they come, and *Stop* ends the turn: a reply under way
  where it is, else where it is in the reply's calls. It ends that
  conversation's turn and no other's, where another talks through the same
  plugin (*Talking through a plugin*, *Stopped*).
- **After *Stop*, nothing more of that reply is done**: no call left in it
  is made, and one that waits - on a program, a PDF being analyzed, the person -
  gives nothing and makes nothing once its wait is over. Each says so on
  the card, and to the model with the next message: *Not done: Stopped
  before this was put on the page*. What was made before *Stop* stays, one
  step to keep, discard or undo. The next message can be sent once the
  wait is over. A session outside Meno whose pair ends while its call waits
  is stopped the same way.
- **A turn's changes** are one step, marked: *Keep* lets the mark go;
  *Discard* takes it back - refused, and why, where a step it added is
  running, or where its own frame has changed since (*Keep and Discard*).
  Where the page changes otherwise between two of
  a turn's changes - *Sees the whole page* is switched, the person draws -
  the changes after it are a step of their own, and those before it wait
  along with them (*Keep and Discard*, *What waits, waits on*). The steps
  done before whose options it changed
  are named, as those that will run again when next run.
- **What was said, as rows** (`conversation/said`): each person's and
  model's words, each tool called with what came of it on its line - what
  a column shows, as words, never drawn as a page.

### Talking through a plugin (2026-11-05)

**The role.** *Talking with a model, in a conversation* (`language-model`,
lib/plugins/roles) is filled by a plugin that names, in its manifest, the
hosts it talks to: each a host's name exactly, 1 to 8, never a pattern, an
address or a port (`hosts`, lib/plugins/manifest `hostsOf`). Without them
the role is not its; no other role names any. Who fills it, and its
options, are chosen in Settings, *Conversations*; Settings, *Plugins*,
points there from the plugin's card.

**Its way out.** The backend reads the hosts again from the plugin's
manifest in place - never from the page - and starts the plugin's worker
pointed at the network gate under a task of its own: purpose
`model:<plugin id>@<hosts>`, the hosts in order, those hosts alone
(src-tauri/src/model.rs). The first time a conversation goes to it, Meno
asks: "Send this conversation to *hosts*, for *plugin*? What is said in it,
and what it is given, goes there." A yes is remembered, as any purpose's,
and withdrawn in Settings, *Network*; a no sends nothing. The yes is for
those hosts: a plugin updated to name others is asked of again, by the
hosts it names now. A worker started before the yes went out nowhere: it
is started again, now that it may.

**Stopped before it goes.** A request waits for the person's yes and for
the plugin to start. *Stop* pressed in either wait ends it at once, and it
never goes out, whatever is answered or started after
(`conversation/modelConnection`). Its question is taken back, up or waiting
its turn behind another, unless something else waits for the same answer
(lib/net `askToConnect`); a plugin that is starting is left to start, for
the next message, which can be sent at once and goes out as its own. The
person's words stay in the exchange with *Stopped, as asked.* after them,
as they do when a reply under way is stopped.

**Stopped.** *Stop* lets go of that conversation's request alone. Waiting
behind another conversation's, it is taken out of the queue, and the
other's reply comes as it would. Under way, its reply ends where it is: the
worker it is on is stopped, and what waits goes to one started afresh.

**A turn, sent.** A request goes to the worker as `converse` - Meno's
words to the model, what has been said, the tools and the plugin's
options - by the one way the backend takes it (`ext_converse`), which
adds the person's key on the way. The page never holds the key: it can
neither read it nor send a key of its own, nor send `converse` by the way
other requests go: to a model plugin's worker, that way takes only whole
lines, each a JSON object, none of them a `converse`. Meno asks for the
reply's words as they come (`stream`), and a plugin that can sends them so,
a part a line, before its answer (PLUGINS.md, *converse*); a plugin that
does not gives its reply whole, and it is shown whole. A plugin's worker is
on one request at a time: where two conversations talk through one plugin,
the second's waits, and is made as it is handed over (lib/plugins/queue
`Asked.line`), so that what is switched off or moved out of the frame while
it waits is not in it. Meno waits up to 10 minutes - as
long as a model service's own SDK waits for one request by default - for
the reply whole, or from the last part of it that came; a plugin gives up
within that, in words (`REPLY_MS`). It is as long between two parts as
before the first: a model may think as long between two words, and a
plugin need not say meanwhile that the reply is still coming. A model
that says nothing for all of it is waited for no longer: its worker is
stopped, and the turn ends by itself, said so in the conversation, with
what was said and changed till then kept. The words so far are shown as they
come: in the column, gathered and shown once a frame at most; on the
page's card, its latest lines, laid anew about once a second, the card
gliding to its end as it grows - so that a long reply never holds up the
drawing, and nothing jumps. Should the plugin fail, or its connection
break, as the words come, what came is kept as its words and the
conversation says plainly that the reply broke off, and why. Its tools and what the plugin keeps come with its answer, and
nothing it says is kept till then. *Stop* lets go of a request that has
gone to the worker, however long the model has been silent: the worker on
it is stopped as taken back by the person, so that its notice at the
window's foot goes at once, as no failure, and another conversation's
request waiting behind it is still answered, by a worker started afresh.
What the plugin answers is read strictly:
its words, plain text, and the tools it calls, each by name with its
arguments - or its error; anything else is refused, never guessed at
(conversation/modelConnection `replyOf`). With them, what the plugin keeps
of the reply (`keep`, at most 2 MB as JSON): its service's own record of
it - the reasoning a service needs given back, as it gave it, with what was
said after it. Opaque to Meno, it stays with the reply while the
conversation is open and goes back to the plugin with it; it is never
saved in the .meno.

**The key.** Typed once in Settings, *Conversations*, and kept by the
system's keychain under the service "Meno", one account a plugin
(`model:<plugin id>`), so that *Forget* forgets that one alone. The page is
told only whether one is kept. Where it is kept:
- **macOS**: the person's login keychain. A Meno other than the one that
  kept it - an update, a build made for testing; Meno's Mac builds are
  signed ad hoc - is asked by the system before it reads the key, and the
  person may allow it or not.
- **Windows**: the Credential Manager, where any program running as the
  person can read it - another build of Meno as well.
- **Elsewhere**: no key is kept: "No safe place to keep a key on this
  system".

The key is never shown to the page or written to Meno's log. Should a
worker say it back, the backend takes it out of what the worker says
before the page or the log sees it - every key given to that worker, on
its output and its errors alike, until both are read to their ends, after
it was stopped too. A reply's words sent as they come are taken out of
across their parts: the end of a part that may begin a key is held back
and given with the next part of that reply, so that a key said in two
parts is found whole (src-tauri/src/model.rs `scrub`) - read as the words
they are, so that a key a JSON writer gives escaped there is found too;
the end held back of a reply stopped as it came is not given. A
safeguard, not a promise for the plugin: elsewhere it finds the
key as it was given, and not one the plugin writes otherwise (a `/` a JSON
writer gives as `\/`, say); what a plugin does with the key is its
review's to check.

### Looking at the frame

**What it is.** `look` gives the model the picture the person sees of
what lies inside the frame: the picture Export makes of those things
selected - its structures, molecules in 3D, arrows, "+" signs and words -
drawn on Export's own path (fileActions `seenDrawingSvg`), so that, its
names left off, it is Export's drawing, its letters shapes in place of
text (docs/FILE-IO.md, *A copy's PNG*), and then drawn as a PNG as a
copied picture is (picture `rasterized`), but on a white ground, so that
it is read on a black one too, at the resolution
Settings gives copied pictures, lowered so that no side passes 1600
pixels (conversation/look). What lies inside that Export does not draw -
a text sheet, a PDF, a picture on the page, a set, a step - is named in
its answer as not drawn, to be read. What lies outside the frame is never
in it, as in every tool.

**One thing.** Asked with a name (`{"id": "structure:12"}`), it draws that thing alone, as Export draws it when the person points at it, nothing selected: a structure (by any of its atoms) with what Export takes with it - its arrows between atoms, its ring fills, its words - and none of its neighbours, however near; a molecule in 3D; a reaction arrow with its words; a "+"; words; or a set's rows that lie in the frame. Of what goes with it, only what lies in the frame is drawn. An arrow between atoms is drawn with its structure, and its name says to ask for that structure; a text, a PDF, a picture or a step is refused as not drawn, to be read. Its answer says it is a picture of that thing.

Neither picture draws a thing lying outside the frame that Export would take along with what lies inside: a "+" just past the frame's edge, an arrow beside a structure, words of a structure's own far off.

**Names.** Asked with `{"names": true}`, each atom's name is drawn beside
it as its number - 12 for `atom:12`, the name `read` gives it - in Meno's
own colour on a white halo, placed as R and S are: clear of the bonds,
the labels and every text already drawn (chem/marks `atomNameItems`).
Never in a picture the person takes.

**Who may.** *May read* covers it. It is offered only through a
connection whose model is given a picture as a picture: a model plugin
whose manifest says `pictures: true` (PLUGINS.md, *Roles*), or the
scripted test model made so. Through any other it is no tool, and no
picture is ever sent to it.

**Sent, logged, kept.** The picture is kept with the look's answer while
the conversation is open, sent with it on the next go, and shown, as it
was sent, under the look's line in the exchange. The send log gives it a
line of its own under that request: *and a picture, W by H pixels (N
KB)*, and what it shows. Once a thing it shows leaves the frame, the
answer is withheld, its picture with it. It is never saved with the
file; a look read back from one is sent as "not kept with the file: look
again".

### The outside entrance, as built

**Where it stands.** Meno's backend (`entrance.rs`) itself listens for a
program outside Meno, on one local socket (on Windows, one named pipe),
and only while a conversation
waits with a code or holds a pair: from the first code made until no
code lives and no pair is left. A program's connection reaches nothing
until it gives a live code. Nothing of it is on a screen yet: the
conversation's row for it and its tab's words come with the page's part.

**The plugin.** A code is made, and the bridge copied, only where a
plugin in place - its manifest on disk, read by the backend, never the
page's word - fills the role alone, naming no hosts (PLUGINS.md,
*Roles*); taking a code away and ending a pair need none.
`entrance_command` copies that plugin's `bridge.py`, read without
following a link, to `<local data>/entrance/<plugin>/bridge.py`, and
writes the tools the page gives beside it as `tools.json`: each folder
the person's alone (mode 0700), each file written under another name,
the person's alone (mode 0600), and renamed into place, so that a
program started from there never finds half of one. Asked again, both
are replaced whole. On Windows there are no modes: the folder is in
Meno's local data folder, in the person's own profile, which the system
makes theirs; the bridge and each folder are read without following a
link or any other reparse point. The page may not write in `entrance/`: each file
permission of the page's that names Meno's local data denies that
folder, as `plugins/` is denied (`capabilities/main.json`), and the
backend's `write_app_file` refuses it (ARCHITECTURE.md) - so a page made
to run what it should not cannot change the program a session starts.

**The place.** On macOS and Linux, a folder in the person's temporary
folder (on Linux, the runtime folder the system gives them, where it
gives one), `meno-entrance-<the user's number>`, named with the user's
number so that no other user's stands in its way. It is made the
person's alone (mode 0700), never made open and narrowed after; it is
read as it is found, without following a link, and refused where it is a
link, another user's, open to the group or others, or - on macOS - open
to others by an access list besides its mode. Asking where it is makes
nothing.

On Windows, a named pipe,
`\\.\pipe\meno-entrance-<the user's security identifier>`: pipes are
named in one space for the whole computer, so the name says whose it is.
It is made with a security descriptor of Meno's own, never the one
Windows gives where none is (which lets everyone read a pipe): owned by
the person, and its access list - kept from inheriting any entry -
refusing all access to anyone logged on across a network (`NETWORK`,
`S-1-5-2`) and giving it to the person, to no one else
(`O:<sid>D:P(D;;FA;;;NU)(A;;FA;;;<sid>)`). The pipe refuses remote
clients (`PIPE_REJECT_REMOTE_CLIENTS`): that is what refuses an open
across the network, even through the computer's own share, which the
access list's network entry does not refuse (measured in CI). It is
read and written as bytes. Asking where it is makes nothing.

**One Meno at a time.** In the folder, `lock` and `socket`. Before it
listens, Meno takes the lock on `lock`, without waiting; the system lets
it go as Meno ends. Where another Meno holds it, nothing is bound, that
Meno's socket is not touched, and the code is refused: *another Meno on
this computer is taking sessions*. With the lock, a socket an ended Meno
left is taken away, and the new one is bound under another name, made
the person's alone (mode 0600), checked, and renamed to `socket`: never
found there open wider. A path too long for a local socket (103
characters on macOS, 107 on Linux) is refused, nothing made. With no
code and no pair left, the socket is closed and taken away while the
lock is still held, then the lock let go; the lock's file is kept. As
Meno starts, a socket an ended Meno left is taken away, only where the
folder is the person's alone and no Meno holds the lock.

On Windows, the pipe is its own lock: Meno makes its first instance only
as the first of that name (`FILE_FLAG_FIRST_PIPE_INSTANCE`). Where a pipe
of that name is there - another Meno's, or anyone's - nothing is made,
and the code is refused, saying the same. While Meno holds an instance -
one waiting, or one a program is connected to - the next is made as
another instance of its own pipe; as a program connects, the next is
made before the one it took is handed on, so the pipe is never let go
of in between. With no code and no pair left, listening stops; the pipe
is gone as its last instance closes - as Meno ends too - so there is
nothing to take away as Meno starts. A code asked for while the last
instance is still closing takes that listening up again, with its
instance, or waits for no more than its closing and makes the pipe anew:
an old and a new one never wait side by side, where a program could
connect to the one about to close and be left unanswered. A listening
that Meno's quitting ended is not taken up again. Windows starts no second Meno for
one person, except one started to show a structure in an Office
document; the rule holds for that one too.

**Who may connect.** For each connection, the system is asked which user
runs its other end (`getpeereid` on macOS, `SO_PEERCRED` on Linux);
another user's is closed before a line of it is read. On Windows, the
system is asked which process is at the other end
(`GetNamedPipeClientProcessId`), and which user that process runs as
(its token's); another user's, or one the system does not say, is closed
before a line of it is read. Meno does not take on the program's
identity to learn it, which would need a line read first. Each connection
gets a number of the backend's own, never used twice in one run and
never read from the program. At most 8 connections joined to nothing
wait at once, and 64 are open in all; one more is closed at once. A
connection that holds no pair - since it was taken, or since its last
pair ended - is closed after 5 minutes. Answers wait to be written to a
connection, 64 at most: one more, and the program is not reading what it
is told - its connection is closed, its pairs ended, each said.

**The lines.** Whole JSON objects, one a line, in UTF-8, at most 1 MiB.
A longer line, one cut short, one not in UTF-8, one that is no JSON
object, a `hello` whose `v` is not 1, a `join`, `call`, `joined` or
`leave` whose `n` is not a whole number, and a `call` whose `tool` is
not text or whose `args` is not an object each close the connection; a
`code` or a `key` that is not text counts as a wrong one, and a `client`
or `folder` that is not text as none. Of each line only the fields below
are read; any other field, and any other kind of line, is dropped. `n`
is a whole number the program chose, only echoed. Each line is read and
checked whole before the one lock is taken; under it, a line is only
looked up and written - its arguments moved, never copied. Nothing is
sent to a program unasked: a pair ended from Meno's side is said in the
answers to that session's calls still waiting, and to its next line for
it.

| From | `op` | Fields read |
| --- | --- | --- |
| program | `hello` | `v` (1), `client`, `folder`: labels only, each cut to 200 characters |
| program | `join` | `n`, `code` |
| program | `call` | `n`, `key`, `tool`, `args` |
| program | `joined` | `n`, `key` |
| program | `leave` | `n`, `key` |
| Meno | `answer` | `n`, `ok`, `text`, `picture?`; in the answer to `joined`, `scope` too |

**The code.** Made on the person's press (`entrance_code`), for one
conversation of one window, with what the conversation reaches: its
frame (`frame`) or the whole page (`page`). 8 signs from
`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, none that look alike, 5 random bits
a sign from the system's generator, shown `K7Q2-M9XD`. It lives 5
minutes by the wall's clock - time the computer sleeps counts, as on the
page - and is used once. One clock keeps every code's time: it looks
each second while a code is live or a connection holds no pair, and
stops when neither is. A conversation has one live code at most - a new
one replaces the old - and none while it holds a pair. It is read with
case, hyphens and spaces ignored, and compared in constant time with
every live code, with no early return. It is never on disk.

**A join.** In one call, under the one lock:

1. No live code equals it: the wrong try is counted, and the answer -
   *That code is not good. Ask the person for the code now shown on the
   conversation.* - comes after a second, waited for with the lock let
   go (*Wrong codes*, below).
2. The connection holds 16 pairs already: refused, saying so; the code
   stays live.
3. Otherwise the code is taken out - removed, not read - the key made (8
   signs of the same alphabet from the same generator, said as
   `pair-7H2Q-X9DN`), the pair written (`pair`, the connection, the
   window, `workspace`, `conversation`, `scope`, the key, `client`,
   `folder`, `code`, `at`), and the page told (`joined`, never with the
   key). The answer: *Joined with the code K7Q2-M9XD to a conversation
   that works inside its frame.* - or *over the whole page* - then *This
   session's key is pair-7H2Q-X9DN. Give it as "key" in every call to
   Meno's tools from now on. It is for this session's own calls and is
   not to be told to the person; a helper working for this session may
   use it. Call joined to see what this session may do here.*

**Wrong codes.** A program may hold one connection for several of its
chats, and no line says which chat it is from; so a chat's wrong codes
end no other's join. They are counted for each code that waits, by the
connection they came over (`Code.wrong`): at the fifth over one
connection while a code waits, that code is shut to it, and the right
one is refused after that as a wrong one is - *Too many wrong codes were
given here. Ask the person to press "Join a session" again on the
conversation, and join with the new code.* - in the same words, after the
same second, the code not used up, so that nothing tells whether it was
right. A new code, which the person's press alone makes, is open to it
again. A wrong code does not say which conversation it was meant for: it
is counted for every code that waits then, so another chat about to join
over the same connection may need a new code too. A connection that
holds a pair is not closed for wrong codes; one that holds none is, at
its fifth since it last held one: it has no join to lose.

Guessing stays as slow and as limited as when the fifth closed every
connection. At any one code a connection has five tries, as before,
whatever it joins meanwhile, and gets no more by waiting, by joining or
by leaving; a wrong one still takes a second, one at a time for a
connection. A program that closes its connection and opens another
begins again, as it always could, but as one of the 8 joined to nothing.
So in a code's 5 minutes at most some 2,700 tries can be made at it - 8 a
second for 300 seconds, and 5 from each of the 56 other connections there
may be - of the 32^8, about 10^12, codes there are. A connection that
stays open after five wrong codes reaches what its own pairs reach, and
nothing else.

Two joins with one code at the same moment are two calls one after the
other: the first takes the code, the second finds none. So one code
gives exactly one pair.

**The key.** A `call`, `joined` or `leave` goes to the pair, among this
connection's own, whose key it gives: the key is compared in constant
time with each of them, with no early exit, and with no other
connection's - a key of another connection never matches. Where none
matches: *This session is not joined to a conversation in Meno. Ask the
person to press "Join a session" on one and give you its code, then call
join.* where the connection holds no pair; otherwise *This chat is not
the one joined here. If you are, give the key join gave this session, as
"key".* - after a second where a key was given and is wrong (not where
none was), one at a time for a connection. A wrong key ends no pair and
makes no event. With the right key, `leave` ends that pair alone
(*Left.*), and `call` and `joined` become the event `call`, built from
the pair and the line's `n`, `tool` and `args` alone (`joined` as the
tool `joined`, with no arguments). So the backend, never the program,
says which conversation a call is for. No key reaches the page, not even
in a call's arguments: `key` among them, where it is the line's own key,
is taken out; and anywhere else in them, at any depth, in texts and
names, the line's own key however written - in either case, with `pair`
before it or not, with hyphens, spaces or none - and any key in the form
join gives (`pair-7H2Q-X9DN`, in either case), each a word of its own,
is put as `pair-(left out)`. Ordinary words are kept: *a base pair
sequence*, *repair*. At most 64 of a pair's calls wait for the page's
answer at once; one more is refused: *This chat has 64 calls waiting for
Meno's answer, the most there may be. Wait for one, then call again.*
The page answers by `entrance_answer`, written to that pair's
connection; the answer to `joined` says the pair's `scope` too, as the
row has it.

**Several pairs on one connection.** A program whose chats share one
connection may hold a pair for each of them at once - chat 1 on one
conversation, chat 2 on another - each with its own key, at most 16 on a
connection; a conversation holds one pair at most. A helper working for
a session that holds the session's key acts as that session, on its
conversation alone: that is the session's own act.

**Whole-page conversations.** A conversation over the whole page may be
joined as one in a frame may: its code says `page`, and the pair, the
`joined` event, the join's answer and the answer to `joined` say so.

**A limit, stated.** A program that cannot keep a key to one chat - one
that copies what one chat was told into another, by a memory its chats
share or a search over past chats - carries the key to its other chats,
and Meno cannot tell them apart. Such a program cannot be used one chat
at a time.

**Ends.** A pair ends on `leave`; on *End* (`entrance_end`); as its
connection closes - every pair of that connection, each said - or is
closed by Meno (no pair for 5 minutes, or its answers not read); as its
window's page is loaded anew (`entrance_reset`, and the backend's own as
any page starts loading) or its window closes; and as Meno quits. Each
end tells the window `ended` once, saying why (`left`, `ended`,
`closed`, `reset`, `window`, `quit`). Each of the pair's calls still
waiting for the page's answer is answered then, not done, saying why:
ended from Meno's side, *The person ended this session's join in Meno.*,
*The page this session was joined to was closed in Meno.* (`entrance_end`
with `closed`) or *The conversation this session was joined to is gone.*; left, *This
session left this conversation before the call was answered.*; none
where the connection is gone. Ended from Meno's side, the session's next
line with that key is told so once too. An answer for a pair that is
gone is dropped. Ending one pair reads and writes nothing of any other.
A code ends on its time (`code_ended`, `timed out`), on a new code for
its conversation (`replaced`), on *Cancel* (`entrance_cancel`), with its
window's page or the window, and as Meno quits.

**The order the page hears in.** Each event is queued while the change
it says is held, under the one lock, and all are sent from one thread in
that order - none the shorter way an event sent from the window's own
thread takes. So the page hears every change in the order the backend
made it: a call or a join of a pair always before that pair's `ended`,
never after. What the backend cannot do is take back a call already on
its way when the person presses *End*: the page's part takes the pair as
ended from that press, before `ended` comes, and drops any `call` for a
pair it does not hold live.

**The same user.** The gate is between users: a program that runs as the
person can go round Meno, as the person can. Within Meno, a session
reaches only the conversation it joined, within its rights.

**Windows, what is not known yet.** A program the person runs as
administrator while Meno runs without (or the other way round) runs as
the same user, and is taken; whether every such program can open the
pipe is to be seen on a real machine. A pipe of Meno's name made first
by another user - who could not then open Meno's - leaves Meno saying
*another Meno on this computer is taking sessions*: that user can keep
the person from taking sessions, not reach them, since the bridge checks
the pipe is the person's before it says anything.

**Tests** (`src-tauri/src/entrance.rs`, over a place in memory and a
clock given in; on macOS and Linux with real sockets too): a code joins
its own conversation and nothing else, in any order of presses and
joins; used once, and living 5 minutes by the clock (at 300 s not good,
at 299 s joined); one code, 8 connections released together, 1,000
times: one pair each time; a joined connection heard only with its own
key (none, a wrong one, another pair's, the code in its place: refused,
no event, the pairs as they were), and the key in nothing the page is
told; a call's conversation from the pair, whatever the line names; a
connection with no pair reaches nothing; one connection with a pair for
each of two chats, each key to its own conversation; a key of another
connection refused; `leave` with one key leaving the other pair; a
connection closed ending each of its pairs, each said; 16 pairs on a
connection at most; the fifth wrong code closing a connection that holds
no pair, and on one that holds a pair ending nothing: the pair as it was,
its calls answered, the code that waited shut to that connection alone,
the right one too, until the person makes another; five tries at a code
in all, before a join and after it; a ninth
connection joined to nothing, and a 65th, closed at once; ending one
pair, each way, touching no other, and an answer for it dropped; no pair
changed by codes made and taken away for other conversations, wrong
codes or other pairs' keys; the code's alphabet and form, 10,000 codes
none equal; each malformed line closing the connection, a line of 1 MiB
read; a whole-page conversation joined, said in its answer, its row and
its events; listening only while a code waits or a pair is; the role
filled alone, naming no hosts; the bridge's folder denied by every file
permission of the page's that names Meno's local data; answers a program
does not read held to 64, the 65th closing its connection, its pair
ended; a line of 1 MiB read and checked whole while the lock is held
elsewhere; each event told while its change is held, every kind in
order, and a session calling while its pair is ended, 200 times, never
told a call after the end; in Meno, every event from one thread, in
order; each call waiting as its pair ends answered, saying why, each
way, and the page's answer after dropped; no key in a call's arguments
the page is told - the line's own however written, another's as join
gave it - and ordinary words, and a `key` argument that is no key, kept;
a connection with no pair closed at 5 minutes, from when it was taken or
its pair left, and one with a pair kept; 64 calls waiting on a pair at
most; one clock for any number of codes, stopping when none is left; a
code's 5 minutes counting the time the computer sleeps; and, on macOS
and Linux, with real files: the folder 0700 and the socket 0600, read
back without following a link; the folder named with the user's number;
a second Meno finding the lock held binding nothing and leaving the
first's socket; a stale socket replaced, and taken away as Meno starts;
a folder open to others, another user's, a link (in place of the folder
or the lock) and one an access list opens (macOS) refused; a path too
long refused; a program the system says is another user's closed before
a line is read (in CI, a program run as another user indeed, where the
runner lets it); the bridge copied the person's alone, a link in its
place refused; and a session end to end. On Windows, with real pipes:
the pipe named with the user's security identifier, its owner and its
access list read back as a program reads them (the person's, protected,
`NETWORK` refused all, the person given all, nothing else), and one made
with Windows' own descriptor read otherwise; the pipe there only while a
code waits or a pair is; in CI, a user made for the test refused each
way of opening it and making an instance of it, while it opens a pipe
made with Windows' own descriptor; in CI, an open across the network
refused, as it is by refusing remote clients alone, while Meno's access
list alone and a pipe with neither open; a second Meno finding
the pipe there making nothing, the first's still joined, and taking it
once the first ends; listening begun again while a program is connected
not taken for another Meno; a program the system says is another user's
closed before a line is read; a session end to end; and the bridge
copied, a link in its place or the folder's refused (where links may be
made, as in CI). In CI they run on Windows and on macOS.

### A session outside Meno, on the page

The page's side of the entrance (`conversation/outside.ts`, `OutsideRow.tsx`). Where a plugin fills the role, a conversation's column has a row under *Sees the whole page*: *A session outside Meno* and *Join a session*, off while a model's turn runs there. Pressed, the bridge and its tools are written (`entrance_command`), then a code is asked for that conversation, with what it reaches now (`entrance_code`). The row eases open: the code, large; *Give this to the session you want here. It works once, for 5 minutes.*; what it gives (*It lets that session work inside this conversation's frame.*, or over the whole page in the colour of attention); *Copy*, which puts one line on the clipboard naming the scope and the code; *Cancel*; and *What a session reads here it may send on: Meno cannot see where.* A refusal is said where the code would be, *Not waiting: <why>*.

Joined, the row says the program's name (*A session* where it said none), the last part of the folder it was started in, since when, and the code: two chats of one program in one folder show the same name and folder, and the code tells them apart, as each chat names it in its own answers. Under it, what the conversation reaches; beside it, *End*.

On the page, the conversation's tab alone says it (the maintainer, 2026-12-16: the state is gathered into the tab), a card's and a whole-page conversation's alike: its icon the computer, and its words *Waiting for a session* while a code waits, then *Joined to <name>* - the program's name, cut to 40 characters, *a session* where it said none - in place of where what lies inside may go. Nothing else on the page says it. Each change of what a conversation's tab says - this, or a model's *Talking…* - fades in over Meno's base time where it said what it said before, which fades out as it does; an icon still the same stays whole, and a whole-page conversation's tab, a box of its own, widens or narrows with its words, never jumping (`pageGl/frameParts`: `tabSaidAt`, `tabSaidOf`, `tabCrossed`). While a session is joined nothing typed in the conversation is asked, so its ask field, the card's and the column's, eases away with its room - the card's history taking the whole card, the hairline over the field going with it - and back as the pair ends (`askFieldShown`); while a code only waits, the field is there.

Several conversations may each hold a pair at once, on one connection or several. A call is taken only for a pair the page itself holds live, by the backend's number for it, for its own workspace and conversation; any other is dropped unanswered. Each call is answered by the same `answer` a model's call goes through (`turn.ts`), with the conversation's rights and reach read at that call, and each change tried first on a copy of the page (`tryOn`, required there): what a model in the frame may not move, stretch or take away, a session may not either, and nothing it is given moves, sizes or rights a frame. Its changes go into a change set of the conversation's, `conversation:<id>:outside:<n>`, open while its key is the one the card shows and the step on top of the history is its own: *Keep*, *Discard*, the person's own edit, their undo and another conversation's change each close it; closed by a change, it waits along with the next (*Keep and Discard*). The call and its answer are kept in what was said, marked, and never sent to a model; the log counts them apart: *12 calls from a session outside Meno*.

*End* and *Cancel* act at the press: a call of an ended pair come after is dropped. A pair also ends where the session leaves, its program closes the connection (each pair on it), the conversation is deleted or its making undone, the page loads again, the window closes or Meno quits; the row comes back, saying why where the session left or its program closed, and a question put to the person by that session is answered none. A code not used in 5 minutes takes the row back with *The code was not used in 5 minutes.* A change of a session's that waits is said to it to wait, after the answer, for it to tell the person; nothing is said where nothing waits. Refused, *May propose changes there* being off, it is told that switch by its name and where it is. What a session changed stays waiting for *Keep* or *Discard* after its pair ends: the set is the conversation's, never the pair's.

*Sees the whole page* may be turned while a code waits or a session is joined. A caution eases open under it first, saying what the session will reach from its next call; *Change it* turns it, *Leave it* leaves it. The pair, or the code, goes on, and the backend is told (`entrance_scope`), so that `joined` says the new scope. A call under way keeps the reach it began with; the next call has the new one, and its answer begins by telling the session so, once. An undo or a redo of the switch turns it without the caution, with the same effect.

Settings, Conversations, copies (the button saying *Copied* for a moment) the command for the program's tools - `"<python>" -I "<bridge>" "<root>"`, each path in double quotes, no secret, no conversation and no code in it - to be pasted once into the program's own settings (where nothing could be fetched it says which: Meno offline, or the download declined, and what to do); Meno registers nothing in any program. The plugin needs a Python and nothing besides: where uv and that Python are here already, from another plugin's environment, it is made of them (`py_env_setup_uv_here`), nothing is downloaded and nothing is asked; where either is not, its download is asked for as any plugin's is. Under it, each session joined now in this window, where, its joined line and what it reaches, with *End*.

The tools a program is given (`outsideTools()`: `join`, `joined`, `leave`, then the table's seven, each with `key`) and the backend's answers given in place of one are in the manual's page for agents, made from this code and never typed there (MANUAL.md, *Sections made from the code*).

Known limits: a program that keeps one key for two chats makes them one session to Meno; and every program run by the same user on this computer can reach the entrance, as the backend's own section says.
