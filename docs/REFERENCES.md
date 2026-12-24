# References

How Meno names one thing on a page so that the name lasts: through moves,
turns, Clean-up, deletes, pastes, undo, saving and opening. Judge it, like
everything else, against [PURPOSE.md](PURPOSE.md).

A reference is the one way to point at an atom, a bond, a ring or any other
thing on the page - for an arrow between two hydrogens, a scheme arrow's
compounds, a compound's number and its sources in a PDF, and a program
talking to Meno about the drawing the chemist has open. It is defined once,
in `src/lib/chem/reference.ts`: plain data, a text form, and the rules by
which it is kept, moved or let go when what it names is edited. That file is
pure (no DOM, Tauri or network).

Electron-pushing arrows, arrows between atoms and orbitals drawn on a
structure hold references: each is a relation (below), its ends references.
Words tied to a structure and the other pointers on the page keep their own
data until each is moved onto this one definition.
A conversation's tools give and take every name as a reference's text
([CONVERSATIONS.md](CONVERSATIONS.md), *Meno's tools to read*).

## Relations

A relation ties things of the drawing together, each by a reference. It is
defined once, in `src/lib/chem/relation.ts`, as pure as the reference file.
A relation is its id among the page's relations, its kind, its ends in order,
and only what the chemist chose of it.

There are three kinds. No kind's name says what the chemistry is; a
kind says only how its ends are taken and how it is drawn.

- **An electron-pushing arrow** (`electrons`). It has two ends, the first
  where electrons leave and the second where they go. Each end is an atom,
  a bond, or the gap between two atoms where a bond forms, and the two are
  never the same. What the chemist chose is kept: a half head, a curve bent
  by hand, a lone pair's dots left off, and a tail at a lone pair.
- **An arrow between atoms** (`link`). It has two ends, each an atom - a
  bare vertex, a labelled atom or a drawn H - or the H written in an atom's
  label (`{atom, h: true}`), on two atoms. What the chemist chose is kept:
  which ends have heads (both, unless set), the heads open or filled, a
  dashed line, and the side of the line from its first end to its second
  the arc stands on, where it was set by hand. A MOL or SD file holds it
  as a data Sgroup over its two atoms (docs/EDITOR-2D.md, *Arrows between
  atoms*).
- **An orbital** (`orbital`). It has one end: an atom, for an s, a p or a
  hybrid; a bond, for a sigma or a pi. Or none, where it is by itself on the
  page: then it keeps the place of its middle (`at`), and never both. Kept
  are which orbital it is, the way its first lobe points, where it points
  one, and what the chemist chose: its size, its phases swapped, and a colour
  for each (docs/EDITOR-2D.md, *Orbital lobes*). A form this Meno does not know is not read, and the rest of the
  file is.

The curve itself, an arrow's or a lobe's, is never kept: Meno lays it by its
rule each time it is drawn, in pictures and Office objects as on the page.
The figure script (scripts/figure/draw/README.md, *Arrows tied to atoms*)
takes both kinds of arrow from its manifest, each end named by its number in
the file it draws - an address turned into a reference as the file is read -
and lays them by the same code.

Every edit keeps a relation's ends by the references' own rules (*Through
an edit*), and the page and a copy read them from the file by the same
code. An arrow saved by an earlier build, before arrows were relations, is
converted to one as its file is read (docs/FILE-IO.md, *Files saved by
earlier builds*).

## What a reference names

| Names | Data | Text |
|---|---|---|
| an atom (a drawn H is an atom) | `{atom: 12}` | `atom:12` |
| the H's written in an atom's label (OH, NH2, CH3) | `{atom: 12, h: true}` | `atom:12/h` |
| a bond | `{bond: 31}` | `bond:31` |
| the gap where a bond forms | `{gap: [12, 40]}` | `gap:12-40` |
| a ring | `{ring: [3, 4, 5, 6, 7, 8]}`, ids ascending | `ring:3-4-5-6-7-8` |
| one face of a ring | `{face: [3, 8, 7, 6, 5, 4]}`, ids in order round the ring from the lowest | `face:3-8-7-6-5-4` |
| a group of atoms | `{group: [12, 13, 14]}`, ids ascending | `group:12-13-14` |
| a structure, all its joined parts | `{structure: 12}`, one of its atoms | `structure:12` |
| any other thing on the page | `{thing: "molecule", id: 3}` | `molecule:3`, `step:12`, `pdf:2` |
| a region of a PDF's page | `{pdf: <SHA-256>, page: 3, box: [72, 310, 240, 420]}` | `pdf:<SHA-256>/4/72,310,240,420` |

- **A particular H is a drawn H.** An H a reference points at is an atom of
  its own, with its own id. Which of two H's is never a second kind of
  reference. The H's written in a label are named as the label's
  (`atom:12/h`), not one by one.
- **Which of two H's a drawn H is** is read, never kept: where a drawn H is
  one of two plain H's on its atom, it is the pro-R H if, raised to
  deuterium, it makes the atom R, and the pro-S H if S (pro-r and pro-s
  where the atom is r or s) - K. R. Hanson, J. Am. Chem. Soc. 1966, 88,
  2731-2742; G. P. Moss, Pure Appl. Chem. 1996, 68, 2193-2222, the entry
  *prochirality*. The structure is read as the page's R and S are, with
  the one H raised and what it keeps of the atom read again from its
  marks, by the same CIP (lib/chem/hydrogenSaid; Workspace/chem/
  hydrogensSaid). Two H's drawn flat are not told apart, and nothing is
  said. An arrow between atoms ending on such an H says it in its tip.
- **A ring and its two faces.** A ring is its atoms, ascending - the key a
  ring's colour fill goes by. A face is the same atoms in order round the
  ring, from the lowest id: the face from which that order runs
  anticlockwise. The other face runs the other way round. A face is a kind
  of its own because a ring's ids often run up round it, and then the ring
  and one of its faces would be written alike. No word for a side is kept:
  a drawing turned over is mirrored, and the face that was toward the viewer
  is then away, with no change to the data (`facesViewer`).
- **A structure is named by one of its atoms**, as words tied to a structure
  and the conversation's tools name it. When that atom goes and the
  structure stays, the name moves (below).
- **Any other thing** is named by its kind and id, as the conversation's
  tools name things: `molecule:3`, `step:12`, `pdf:2`. A kind is any word in
  small letters other than the kinds above; whether the page has such a
  thing is the page's to say, not the text's.
- **A region of a PDF's page is a value**, not an id: the file by its
  SHA-256, the page, and a box in points from the page's top left (left,
  top, right, bottom), as a picture cut out of a PDF keeps one. It stays true
  in any workspace. The data counts pages from 0, as Meno holds a PDF's
  pages; the text counts them from 1, as a reader does, so `/4/` is the
  fourth page.
- **There is no reference to a place.** A thing pointing at bare paper is a
  free thing.

## The text

`refText` writes a reference; `readRef` reads one. There is one text for one
thing, and other texts are refused with a plain reason and, where there is
one, the form to write - never read as a guess:

- an id is a whole number from 1, with no sign and no leading zero;
- a ring's and a group's ids are ascending (`ring:4-3-5-6-7-8` is refused:
  *a ring's atoms are written in ascending order: ring:3-4-5-6-7-8*);
- a face is written from its lowest id;
- a ring and a face have three atoms or more; no atom is named twice;
- a gap is between two different atoms, in either order: `gap:12-40` and
  `gap:40-12` name the same gap (`sameRef`), and each is written as it is
  held;
- a PDF's SHA-256 is 64 digits and small letters a to f, its page a whole
  number from 1, and each side of its box a number as Meno writes one - the
  shortest text that reads back as it (`310.5`, not `310.50`), the left not
  past the right nor the top below the bottom;
- there are no spaces.

A reference is plain data, so a snapshot of the page and a saved file keep
it as it is.

## On a page

A page is read for its references as its atoms (id and element), its bonds
(id and ends) and its structures, each the ids of one structure's atoms as
the page reads them, its joined parts one. What a structure is is the page's
to say; the reference file is given it, and never works it out.

`refAtoms` says which atoms of the drawing a reference stands on - an
atom's, a bond's two ends, a gap's two atoms, a ring's, a face's, a group's,
every atom of a structure - or that it names nothing on the page. A ring is
there while its atoms are, and among the bonds between them a ring runs
through them all: one of the smallest rings of those atoms alone. So a bond
put across a ring, or its closing bond broken, ends it, while each of a
cage's faces stays a ring. A bond to several atoms at once (to a ring's pi
system) closes no ring. The page's ring fills ask the same question of the
same code. A face is there while its ring is, in the face's own order.

## Through an edit

`referencesSettled` takes references true of the page before an edit and
gives each as it stands after it - the same object where nothing about it
changed - or nothing where what it named is gone. `endsSettled` does the
same for the ends of one relation, all of them or none. `refsCopied`
carries references onto a copy.

| Edit | What happens |
|---|---|
| Move, turn, Clean-up | The same ids: every reference the same. An H drawn as an atom on a stereocentre, which Clean-up draws again only where it carries the centre's mark, is drawn again all the same where a relation has an end on it, its bond or a gap at it: the same atom, the relation kept (docs/LAYOUT-2D.md, *An H the page refers to*). No group is written by name that would take away an atom or a bond a relation has an end on, or an atom of a drawing that a standing atom map was made of (docs/LAYOUT-2D.md, *What a group is left drawn for*). A relation with an end on an atom or a bond a Clean-up moved - on any of its paths, Draw flat and Draw as chair among them - is laid again for the new drawing: an electron-pushing arrow's bend and an arrow between atoms' side are let go, Meno's rule laying it, and its ends, heads, lone pair, dashes and colour are kept (utils/relations `laidAgainWhereMoved`). One with no end moved is kept as it was, the same object. An orbital turns with its atom's bonds; one that points as Meno laid it is laid again for the drawing as it now is, and one turned by hand keeps its turn from there (lib/chem/orbitals `orbitalsSettled`). |
| Turn over | The same data. A face that was toward the viewer is now away. A relation whose every atom was turned over is set on its other side: an electron-pushing arrow's bend, an arrow between atoms' side. An orbital points the way the mirror shows it, and one by itself, turned over with the rest, goes where the mirror puts it. |
| An atom or bond deleted | A reference to it goes; a gap goes with either of its atoms. A relation with an end gone goes; an orbital by itself has none to lose. A group loses the atom, and goes when it has none left. A ring or face goes when its atoms are no longer a ring. |
| A structure's naming atom deleted | The name moves to the lowest id of its atoms left. Where the delete cut it in pieces, to the piece with the most atoms other than H; between pieces as heavy, the one with the lowest id. Every atom of it deleted: it goes. |
| Atoms added, a label changed | Nothing changes, but for the H's a label writes (the next row). Two structures bonded into one: each name stays, and both now name the one structure. |
| A label writes its H no more: OH made O by a double bond, a bond drawn on it or a negative charge, or retyped Cl or OCH3 | A reference to its H's (`atom:12/h`) goes, and a relation with that end; the atom's own references stay. Where the same edit drew the H as an atom, the reference names that atom; where it drew a group's label out as its atoms, the atom that has the H now (the O of CO2H's OH). A label with an H still on that atom keeps it (OH retyped NH2 or NHt-Bu), and so does one a style does not show. A group's name writes none: OH retyped OTHP. |
| An atom dropped onto another | What named it names the atom it was dropped on. A gap between the two goes, and a relation whose two ends are now one thing goes. |
| Copy, paste | References whose every end is in the copy go with it, on the copy's ids; any other is left behind, and an orbital by itself goes where it is selected. A face goes the same way round the copy. A region of a PDF is a value and always goes. A structure goes by its naming atom; where only some of it is copied, it is first settled against what is copied, as if the rest were deleted. A thing is carried by its own list, not by the drawing's ids. |
| Undo, redo | The page's history is snapshots, and references are plain data: each comes back as it was. The page's counter of ids does not go back (*Ids*). |

## Ids

A page hands out ids to its atoms, bonds and their Sgroups from one
counter, and moves, turns, Clean-up, undo and saving keep them. No id is
handed out twice, so a reference held outside the drawing (a conversation's,
an outside program's) never comes to mean another atom.

- **A delete.** An atom or bond deleted leaves its id unused.
- **Undo and redo.** They take the page back, but never its counter: what
  an undone step was given is not handed out again. A press taken back,
  as a pinch's first finger is, keeps the counter the same way.
- **Save and open.** The workspace file keeps the page's counter
  (`nextId`). Opening it, the counter goes on from the larger of the one
  kept and one past the largest id the file holds, of every kind,
  Sgroups' too. A file saved before the counter was kept goes on from its
  largest id and one, which nothing in it has been given.

`src/ui/features/Workspace/idsNotReused.test.ts` states the rule.

A page's relations are numbered among themselves from their own counter,
which opening starts again from one. Nothing outside the page names a
relation by its id.
