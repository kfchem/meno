# Conversations with an assistant

How to ask a language model about what you put in a frame on the page: it reads what lies there, answers in words, and may put structures and steps there for you to keep or discard. It talks only through a plugin, and nothing leaves the computer until you allow it.

## Putting one down {#putting-down}

1. Double-click empty space, and choose *Conversation* in the row of icons ([Starting on empty space](drawing#quick-add)).
2. An empty frame is put down in free room near where you double-clicked, with a card against its right edge: the card is where you ask, and where what was said is shown. The column on the right stays as it was: a conversation is read there only when you open it there.

Nothing on the page is in it yet, even what you had selected. One undo takes it away; moving it, sizing it and turning *Sees the whole page* on or off are steps to undo of their own, taken back first. The two switches for what it may do are not: undo leaves them as you set them.

## What it sees {#frame}

The frame is what the conversation sees. Drag a structure, a molecule in 3D, a text, a PDF, an arrow or a workflow's steps into the frame, to the left of the card: it can read them. Move them out, and it can no longer. What lies inside may be sent to the model, so nothing goes in by itself: a file you open or a step's results go beside the frame, even where the frame fills the view. The page moves to show them where they would be out of view. What you put in the frame yourself goes in: what you drop on it, what you paste with the pointer in it, and what you put down from Quick Add after a double-click in it - a structure you type, a bond, words, an arrow, a plus, a catalytic cycle, a chair, a Haworth ring, a Newman projection or a step. So does what *Draw as structure* draws from text that lies in the frame. It is moved just enough to lie inside the frame, off the card and off what is there; where the frame has no room for it, it goes beside the frame. What you drop or paste beside a frame stays out of it, whole. A step's results go beside the frame all the same, and so do a slide, a print frame and a saved procedure. A step added by a wire let go in the frame stays where you let it go.

- Drag the frame's tab to move the frame. What lay inside stays where it is, so what the conversation sees changes with it. As it moves, the frame lines up with the edges and middles of what is near it, as anything moved does; hold ⌘ (Alt on Windows) to move it without the guide lines. Anything else you move lines up with the frame too, unless it lay inside the frame when you started to move it.
- Drag an edge or a corner to size the frame.
- Double-click the tab or the card to read the conversation in the column on the right. A click on the tab chooses the conversation, as a click on the card does; a click on it again does nothing more.
- Click the card to choose the conversation, as you choose anything else on the page; ⌘-click (Ctrl-click on Windows) the card or the tab to add it to what is chosen or take it out. Chosen, it moves with the rest of what is chosen - dragged, or with the arrow keys - just as dragging its tab moves it; dragged, all that is chosen lines up with what is near as one. Delete deletes it with the rest, unless it is talking. What you type in the card keeps its keys.

In the column, three switches say what it may do: *May read what lies inside its frame*, on for a new one; *May propose changes there*, off until you turn it on; and *Sees the whole page*, off unless you turn it on. Turned off, either of the first two holds at once, in the middle of a reply too: nothing more is read, or nothing more is changed. What it read and had not sent yet is not sent, and a question it was asking you about an atom goes. What it had read before and the model had stays in the conversation and still goes to that model, but not to another one you choose later. With *May propose changes there* on and *May read what lies inside its frame* off, it can still change what is there, but of each change the model is told only that it was done, by the names of what it put there and in the words of its own request; the card shows you all of it. With *Sees the whole page* on, the conversation sees everything on the page: the frame and its card go, and only the tab stays, saying *Sees the whole page*. The first switch then says *May read what lies on the page*.

## Asking {#asking}

Click the field at the foot of the card and type your question.

- Enter asks. Shift+Enter starts another line. Escape leaves the field. Without a model plugin, Enter sends nothing and *Send* is greyed; the column says *Nothing is sent: no plugin for talking to a model is added. Add one in Settings, Plugins.*
- To ask about *this structure*, choose it in the frame first: the model is told what you have chosen there, and never what is chosen outside the frame. What it can read is the same, whatever is chosen.
- It can look through the structures in the frame for a compound, a part of one or a pattern. Ask in words: *Which of these have an N-H beside a carbonyl?*
- The column has a field of its own at its foot, with *Send*.
- While the model works, the field says *Working…*, the card says *Talking…*, and *Stop* is beside the field. *Stop* ends the turn: nothing more of the reply is done, and each thing not done says so, as *Not done: Stopped before this was put on the page*. What it said and changed before *Stop* is kept. A model that says nothing for 10 minutes is waited for no longer: the turn ends, the conversation says so, and what was said and done before is kept.
- The card shows what was said in turn: your questions on the right, the replies under them, and each thing it looked at or did as a quiet line. A file's text or a table in a reply keeps its spacing, on the card and in the column, and when it is copied from the column. A thing it asked for that was not done says so, in the colour of attention: *Not done:* and why, as *Not done: There is no such object*. Where it holds more than it shows, *Earlier* and *Latest* at its top and foot scroll it.
- It may read a structure in the frame as the text *Export* writes of it, to hand it to another program: a structure as a *MOL file*, *SD file* or *SVG picture*, a molecule in 3D as an *SD file*, *XYZ file* or *SVG picture*. Its line says so, as *Read a structure in the frame as a molfile*, and how many characters the text has. Where its model is given pictures, it may look at the frame, or at one structure, arrow or set in it alone, drawn as *Export* draws it.
- Each question has its limit, said in the column: *At most 8 replies and 24 tool calls for each message*. What it asked for past that is not done, and each says so as after *Stop*.

## What an answer may change {#changes}

Where you let it propose changes, an answer may put structures, whole reactions, arrows, pluses and texts inside the frame, add a workflow's steps, wire a set to a step or take a wire away, move or delete steps and sets, put down a procedure you saved, and set a step's options. Nothing is put outside the frame, nor over a PDF that lies in it.

A structure it moves out of a set's frame leaves the set, and one it moves into a set's frame joins it, as when you drag it ([Workflows](workflows#sets)). The card says so, and says too where a set is left empty though a step runs on it.

A procedure it puts down is one you saved with *Save as procedure…*, by its name, put down wired as from *Calculations*. A setting a step leaves to you - a *Filter*'s *Conditions*, a program's keywords, atoms picked, a switch - is left at its default, and its line in the column, opened, says *Left for you to set*. It deletes no step that is running and no set that holds its own molecules: those are yours to delete.

It may also rewrite a structure in the frame in one step: swap a group, add a ring, invert a centre. The structure stays where it is: each atom it keeps stays in its place, and a wedge stays as drawn wherever its centre keeps its configuration. What it changed is highlighted until you choose *Keep* or *Discard*.

It may also tidy structures in the frame as *Clean up this structure* does, with the options of *Clean up with options* - *Labels* set to *Drawn out*, for example - or only part of one, as *Clean up this part* does ([Tidying a drawing](drawing#clean-up)). Each is drawn just as those menu items draw it. An option is taken only where the menu offers it: for a structure tidied whole, and *Chairs* only for one with a sugar ring. *Shape* takes any width to height besides the menu's three, such as three to two. A structure it cannot tidy is left as drawn, and the answer says why; a label it cannot draw out stays written, and the answer says which. What it tidied is highlighted until you choose *Keep* or *Discard*.

It may also add a group or a ring at one atom or bond in the frame, as the field that opens when you press Space twice adds one typed there: a label such as Ph or OMe, an element's symbol, a SMILES with one `*` where the group is attached, or a ring's size from 3 to 20. On an atom, the group is joined by a new bond, or a ring is drawn with that atom in it - a spiro ring, where the atom is in a ring already; on a bond, only a ring, fused on it, on the side its neighbouring bonds crowd less. The same text on the same atom or bond draws what you would draw by typing it, and where the field would refuse it, it is refused in the same words. What it added is highlighted until you choose *Keep* or *Discard*.

It may also put compounds of a PDF in the frame in a set, by their numbers: each structure as Meno read it from the PDF's figures, with where it was read. They go in the set of that PDF's compounds where you have one in the frame, else in a new set beside the PDF, as *Compounds as a set* in the PDF's right-click menu makes one. It first reads the PDF's pages for their numbers, as *Compounds as a set* does, and says which numbers Meno has not found; for a long PDF still being analyzed, it says so, and you can ask again in a moment. The set is not opened in the column, and does not fill on as the PDF is analyzed: choose *Compounds as a set* on the PDF for that. What it put is highlighted until you choose *Keep* or *Discard*.

It may also turn a molecule in 3D in the frame, show another of its conformers or frames, measure a distance, an angle or a torsion angle of it, set one to a value, and mark two atoms as joined by a forming bond, as you do by turning it, with its chip and with *Measure distance*, *Set distance…* and *Forming bond*. A conformer set or a calculation's result is never changed: a value set on one is set on a copy of the conformer shown, put beside it. A molecule it measured or changed is highlighted until you choose *Keep* or *Discard*. *Discard* also turns the molecule back and shows the conformer it showed.

All that one turn changed is one step to undo. The card, and the column, say what it changed, as *Put down a structure, as one undo step.*, with *Keep* and *Discard*; Edit > *Undo* names it too, as *Undo Put down a structure*.

- *Keep* keeps all the changes that wait.
- *Discard* takes them all away, the newest first. Where a step it added is running, it says to stop that step first. What you, or another conversation, did elsewhere on the page since stays as it is, and one undo brings the changes back, to be kept or discarded as before. Where something in its own frame has changed since, or something is now tied to what it added, what it did before that stays and it says so: undo that first, or keep the changes. They stay offered till then.
- Where it changed the options of a step that is done, it says which steps run again the next time you run them.

The changes wait also while you, or another conversation, change the page. What the conversation changes after that waits with them: the card says what the last change did, then what waits from before, as *Waiting from before: Put down 3 structures and an arrow, as 4 undo steps.* A new message you send the conversation keeps what waits, as *Keep* does; only changes that *Discard* could not take away wait on.

Until you choose *Keep* or *Discard*, what it put or changed is drawn at full strength, highlighted behind as a selection is, a molecule in 3D as well. What it deleted stays drawn, faint, where it stood.

## Answering what a step asks {#questions}

A workflow step that [asks which stereoisomer you mean](steps#asks) can have its answers proposed in a conversation.

1. Make sure that the frame holds the step's card, and that *May read* and *May propose changes there* are on.
2. On the card *Which stereoisomer?*, click *Hand to a conversation* and choose the conversation.
3. Ask, for example: *Answer the step's questions from the names beside the structures.*

The assistant sees the questions, their choices and what lies in its frame. It can choose only among the choices on the card, and it can leave a question open and say why. Its answers are proposals: no step runs on them until you choose *Keep*, on the conversation's card for all of them or on the step's card one by one. It also sees the answers already given, and cannot change them: you change one on the step's card. Check each proposal against your source before you keep it.

The [rows to be checked in a set of a PDF's compounds](pdfs#compound-set) can be handed over in the same way: click *Compare with the PDF*, then *Hand to a conversation*. The assistant sees only the rows inside its frame. It can look at a figure in the PDF only if the PDF is inside the frame too, and the model takes pictures. A row you have already checked or corrected stays as you left it.

## What leaves the computer {#sending}

The tab of a conversation's frame says where what lies inside may go:

- *Sends nothing: no model plugin*, while no plugin for talking to a model is added. The field then says *Nothing is sent without a model plugin*. Where the plugin *Sessions outside Meno* is added, the tab says *Sends nothing yet*, and the field *Join a session, or add a model plugin*.
- *May be sent to*, and the plugin's hosts, once one is added.
- *Stays on this computer*, where what it talks through runs on this computer.

The first time you ask, Meno asks before anything goes: *Send this conversation to* the plugin's hosts, *for* the plugin, and what goes there. *Not now* sends nothing; *Allow* lets it go. Settings, *Network*, lists what you allowed, with *Withdraw* ([Settings](settings#network)).

In the column, the fold under the field counts the requests sent, and lists each one: when, how many characters, where to, and the things on the page that it told of for the first time. *Stop* pressed before a request goes, while the plugin is still starting, say, sends nothing, and nothing is listed for it. What was sent cannot be recalled: a thing moved out of the frame is not sent again - of a change made to it, only that it was made is - but what went is gone.

## The plugin and its key {#key}

A conversation talks through a plugin added in Settings, *Plugins* ([Plugins](plugins)). Settings, *Conversations*, shows which plugin does it - *Talking with a model, in a conversation* - and the options it has ([Settings](settings#conversations)).

Where that plugin's service needs a key, type it under *Its key*, in that part of Settings, and choose *Keep*. It is kept in the system's keychain, never shown again, and never written to Meno's log: the field says only *Kept* or *None kept*. *Forget* takes it away.

## A session outside Meno {#outside}

Where the plugin *Sessions outside Meno* is added, a chat of another program on this computer can work in a conversation in place of a model. Settings, *Conversations*, has *Copy the command*: paste the command once into that program's own settings ([Settings](settings#conversations)).

- In the column, under *Sees the whole page*, choose *Join a session*. A code shows, with *Copy*, which copies a line with the code in it, and *Cancel*: give it to the chat you want there. It works once, for 5 minutes. While it waits, the conversation's tab says *Waiting for a session*.
- Once the chat has joined, the tab says *Joined to* and the program's name, by the computer icon - the one sign of it on the page. The field at the foot of the card, and the column's, go while it is joined: you talk with that chat in its own program. What it does inside the frame is shown on the card, and what it changes waits for *Keep* or *Discard*. It changes something only while *May propose changes there* is on, in the column.
- The column shows the program, the folder it was started in, since when and the code, with *End*. *End* ends it at once, and the fields come back; what it changed still waits for *Keep* or *Discard*. Settings, *Conversations*, lists each session joined now, each with *End*.

What a session reads there it may send on: Meno cannot see where.

## Clearing and deleting {#clearing}

What was said and sent is saved with the workspace, in its file.

- *Clear what was said and sent*, in the fold at the foot of the column, empties both. Undo does not bring them back.
- To delete a conversation, point at its frame's tab and press Delete, or right-click the tab or the frame's line and choose *Delete conversation*. What was said with it goes too. A conversation that is talking is not deleted: the menu's *Delete conversation* is greyed while it talks. The same menu has *Read*, which reads it in the column, as a double-click on the tab or the card does; a right-click inside the frame gives the page's menu.

## What it never does {#never}

A conversation never runs anything: a step it adds runs when you run it. It cannot stop a run, open a file or a folder, fetch anything from the network, or change Settings. It sees nothing outside its frame unless *Sees the whole page* is on. Its replies are shown as plain words: no picture in them is loaded, and no link in them is opened.
