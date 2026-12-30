# How the layout works: notes from the code

Written on 2026-12-11, from the code at commit bb399da8 (after PR #249).

These are notes, not a full description of the algorithm. They cover the
parts that were read closely during the work on tables, grids, media and
the reports of a run, in December 2026. Other parts, such as the preview,
the templates of headers and footers, the table of contents and the
preprocessing of the page, are only mentioned or left out. Where the code
and these notes disagree, the code is right, and the notes need an update.

The names of functions and files are given so that a reader can find the
place in the code. They are correct for the commit above.

## The idea

The library takes an HTML document with its own styles and divides it
into printed pages. The flow of elements is divided into parts no taller
than the printable area of a page. The places of the breaks are first found
by geometry and then improved by meaning: a heading is not left alone at
the bottom of a page, and a paragraph is not cut so that one line stays
alone.

A table and a grid are divided physically. Each part is a separate copy
of the container with some of the rows, and between the parts there are
signposts, short notes such as "table continued". This is called slicing.
The other way, to keep an element whole and push its content down with
spacers, does not work for tables and is not used.

## Three levels

1. **The main flow.** `_parseNode` in `src/pages/pages.js` walks the
   elements from top to bottom. An element that fits stays. An element that
   does not fit is either divided into its children (`getSplitChildren`),
   or placed whole on this page or the next one (`_placeWholeBlock`).
2. **The slicer.** `getSplitPoints` and `getSplitPointsPerCells` in
   `src/node/modules/slicers.js` go into the cells of a table or grid row
   and find where the row can be cut. The slicer does not change the page.
   When a block has to be reduced to make a cut work, the slicer only plans
   it and returns it in `reductions`. The caller applies the reductions
   when it cuts the row (`paginationCutRowCells` in
   `src/node/modules/pagination/resolution.js`).
3. **The rows.** `RowSplitter` (`src/node/elements/rowSplitter.js`) is the
   base class of `Table` and `Grid`. It keeps the window of the current
   part (the height the part may take), starts new parts, moves or reduces
   a row that does not fit, places the pieces of a cut row, and writes the
   journal of decisions. A subclass measures its own rows and builds its
   own parts. The functions that make the decisions are in
   `src/node/modules/pagination/`.

   Table and grid still differ where the markup differs: a table has
   ROWSPAN groups and TFOOT, a grid has rows that must not end a page
   (no-hanging rows), and they measure the room of a row differently.

   The split of a table or grid is written once, as a generator of steps
   (`_splitSteps`). `split` runs it at once, which the slicer needs for a
   table inside a cell. `splitWithPauses` runs it with pauses, so that the
   progress of a long table can be reported (see [PROGRESS.md](PROGRESS.md)).

   A table, a grid and a PRE keep the original element as their first part.
   Links to the original element, such as the start of a page, then stay
   correct.

   Each part of a table or grid after the first one comes after a forced
   page break (`_putEachPartOnNewPage`, and `_extendTableSlices` for a
   table with signposts). The split plans each part for a page of its own,
   but the main flow moves an element to the next page only when it does
   not fit. A piece of a cut row is smaller than the content it comes from:
   the cut takes away its padding, border and margins on the cut side. So
   without the break, the piece could stand under the part before it, on
   the same page, though the content does not fit there uncut.

## Where a row is cut

A row of a table or grid is cut at the same place in all its columns. The
slicer returns the split points of each cell. `null` as the first point of
a cell means that nothing of this cell fits in the space left on the page.
Then the first piece is empty in all columns, and `getSplitPointsPerCells`
makes a second pass for a full page. If a cell still has only `[null]`
after that, the row needs to be reduced to fit a full page
(`needsScalingInFullPage`).

When the slicer checks whether the last child of an element fits in a part,
it checks the bottom of the highest ancestor that ends with that child
(`findContainerEndingWith`): the bottom padding and border of these
ancestors are right below the child, in the same part. Where the content of
the cell ends there, the bottom margin and the height below the content of
the cell are counted too. Where something follows the ancestor, its bottom
margin is not counted: a part that ends with it does not keep the margin.

### A table or a grid inside a cell

A table or a grid in a cell (a nested element) is split by its own
splitter, and that splitter writes the page: it makes the parts of the
element, cuts its rows and reduces its blocks. The plan of a row is made
many times (the two passes, the plans of the cells that end before the row
and of the last part, the questions of a grid about where its row could
start), and most plans are not used. A part made for a plan that is not used
stays on the page, cut for a window the element does not get.

Decision: the plan does not split a nested element. It walks the rows of
the element as blocks that are not split, which is enough to decide which
pass is used and where the element starts. Only when the row is really cut
and a nested element was met, the chosen pass is planned once more with the
element split for real, and the next plans of that row place its parts as
blocks. The cost is one more plan, only for the rows with a nested element.
The plan with rows as blocks is not exact: it does not count the THEAD and
the signposts of the next parts of a table, and a nested row taller than its
part cannot start it. One question is planned exactly, because the choice
of the pass depends on it: whether a nested table starts in the current
part. A table keeps its first row in a part only with the signpost below
the part. When the two do not fit, the splitter of the table cuts the first
row if its smallest piece (two lines in each cell) and the signpost fit,
and otherwise moves the table to the next part: the plan asks the same
(`planNestedTableStart` in slicers.js). A table of one row is still planned
as a block: its long row does not start in the rest of a page. Otherwise the plan could find
that the table starts in the rest of a page while its splitter moves it:
the row would then go to a new page after the nested elements of its other
cells were already split for the rest of the page.
When the real split still moves a table that starts its cell (the plan
does not count the bottom border of the table, for example), the row starts a part on
a new page, and the parts are placed there as blocks. They fit: a nested
element that starts its cell and moves whole gets the room of a part that
starts with the row, with the top padding of the cell above it
(`startsPartHeight` in `getSplitPoints`).

Not taken: undoing the split of the element between the plans (the split
also cuts rows and reduces blocks, so undoing it is as hard as the split
itself), and keeping a nested element whole while the row is planned (a row
that starts with a nested table could then never start in the rest of
a page).

Code: `getSplitPointsPerCells` and `nestedSplit` in `getSplitPoints`
(slicers.js). What is not split at all (a table in a table, a grid in
a grid, a cell that is itself a table or a grid) is in
[../UNSUPPORTED.md](../UNSUPPORTED.md).

## Paragraphs

A paragraph is cut between two of its lines. The task is to find this
place exactly, and its position measured from the root of the content
flow. The browser gives the positions of elements, not of lines of text,
so `src/node/elements/paragraph.js` turns the lines into elements: the
groups of lines become blocks (`html2pdf4doc-text-group`). A group can
then start a page: its top is the top of the new page, and the preview
later inserts the page break before it. The page break is a block that
makes the gap between pages in the preview and holds the element that
tells the printer to start a new page.

The first two and the last two lines of a paragraph make one group each,
so a break never leaves one line alone. Every other line is a group of
its own. A paragraph of three lines or less is not divided.

### Which blocks are divided this way

`getSplitChildren` (`src/node/modules/children.js`) sends a block to
`Paragraph.split` when its content is only text and inline elements
(`_isTextBlock`): an ordinary paragraph, a list item or a table cell
with text. The block itself must not be inline, its children must be
inline-level by their computed display (an SVG or a formula counts, an
image too), a plain inline element inside it must hold only inline
content as well (an unknown tag, such as a custom element, is inline by
default and may hold blocks), and there must be some text. A block with
only media on its lines is left to the rules for media.

Inline content that stands between blocks has no element of its own, so
`getPreparedChildren` wraps it in a `html2pdf4doc-complex-text-block`,
and that block is divided in the same way. So is a standalone inline
element, such as a long `<tt>` among blocks, which is wrapped whole.

### Two steps: read, then write

The division is done in two steps, so that the browser lays out the
document once and not after every change (see Measuring).

1. Read. The paragraph is not changed. Its content is taken apart into
   pieces, in the order of the text: the words of its text nodes (a word
   ends after a space or a hyphen), BR, and inline elements that are
   whole pieces of a line (an image, an SVG, an inline-block, an element
   marked not to be divided; see `isPlainInline`). The box of each piece
   is read through a `Range` (`getClientRects`), which needs no change of
   the DOM. Then the cuts are planned, still by reading.
2. Write. The groups of lines are cut out of the paragraph with
   `Range.extractContents`, from the last one to the first, so that the
   places of the earlier cuts stay valid. Where a cut goes through an
   inline element, such as a long link, the browser makes a copy of it
   for the part after the cut, and the copy is given the marks of the
   original (`copyMarksToClone`).

### How a new line is found

A piece starts a new line when it is below the previous piece, or when it
is lower and back at the start side of it (the left side, or the right
side in right-to-left text). The second rule is needed when the line
height is small: the boxes of the text on two lines overlap, and a piece
of the next line is not wholly below the previous one. Lower alone is not
enough, because a subscript is lower on the same line. The positions are
taken from DOMRect: `offsetTop` does not give the lines of an inline
element.

A word longer than a line runs on over two or more lines. Its letters
are then measured one by one, and the word becomes a piece for each of
its lines, so that it can be cut there too.

### Where exactly a cut goes, and what it must keep

The aim is that the groups look exactly as the paragraph looked before:
no letter moves. Several things are needed for that.

- The cut goes just after the last piece of a line, not before the first
  piece of the next one. The space between them goes to the next group,
  where it stands at the start of a block and is not drawn. Left at the
  end of the line before, it could stand in front of the right edge of an
  inline element and make the line too long.
- A line break that the styles keep (`white-space: pre`, `pre-wrap`,
  `pre-line`, `break-spaces`) is the one exception: the cut goes just after
  it. At the start of the next group it would be drawn as an empty line.
  This matters for a preformatted block that is not `display: block`, such
  as a `PRE` with `display: flow-root`: it is divided as a paragraph is.
- When nothing but spaces is left after the cut inside an inline element,
  the cut moves out of the element, so that no empty copy of it is made:
  an empty copy would still show its border or background.
- An inline element that the cut goes through keeps the edges that its
  fragments had at that place. With `box-decoration-break: slice` (the
  default) a fragment has no padding, border or margin at a line break,
  so the part before the cut loses them at its end and the copy at its
  start. With `clone` each fragment has them, but the browser does not
  count those at the end of a line, so the part before the cut keeps them
  drawn and takes no room for them (a negative margin).
- Each group is a block, so it would take the indent of the first line
  (`text-indent`) for its own first line. Only the first group keeps it
  (`src/style.js`).
- The last line of a block is aligned by `text-align-last`, and in
  justified text it is not stretched. The only line of a group in the
  middle of a paragraph is given the alignment of a line in the middle,
  unless it ends with a BR.

Chains of first or last children (used for the margins at the edges of
a page) stop at a group of lines: the inline elements inside a line take
no part in them.

The test `test/end2end/2000_splitters/2035_paragraph_lines` checks these
cases: small line heights, inline elements with their own line height,
font size or vertical-align, inline-blocks and SVG in the lines, cut
elements with borders and margins, alignment, indent, right-to-left text,
BR and long words. A script in the case writes down the place of each
letter before the library runs, and the test checks that no letter moved
and that every line became a group.

### Why every line becomes a group

A paragraph needs only one cut on each page, so it may seem enough to cut
it only there. This was weighed and not done, for these reasons.

- Speed. Cutting all groups is one write, and it costs little: about 1 or
  2 percent of the time of the layout of a document of long paragraphs.
  What costs time is the read that follows the write: the browser lays out
  the document again, once on each page, and in a long flat document this
  layout costs more the longer the document is. One cut instead of many
  is still a write on each page, so the time stays almost the same.
- The cost of exact positions. The walk compares the bottom of each group
  with the bottom of the page, by reading the group. Without the groups,
  only the boxes of the words are known, and the bottom of a line box is
  not among them. It can be taken as the middle between the words of one
  line and the words of the next: this is exact for lines of one height,
  and up to about 1.5px off for lines of different heights.
- The way that would be faster is not to write at all during the walk:
  to mark the places of the breaks inside the text, and to make all cuts
  in one write before the preview. Then the layout of a long text would
  stop growing faster than its length. But until the cuts are made, the
  start of a page would be a place in the text and not an element, while
  findBetterPageStart, getPageStartTopInfo, the marks of the pages, the
  preview and the validator all work with elements. This is a large
  change, left for later. The positions of the lines would then also be
  estimates, as above.

So every line of a divided paragraph becomes a group: the groups give
exact positions to the walk, cost one write, and keep the start of a page
an element.

### The older way

The older way wrapped every word in a tag, changed the line height,
inserted test elements and measured them one change after another. It is
kept in the code for reference and marked `LEGACY(paragraph-lines)`. It
is not called.

## The edges of a cut

When an element is cut, the cut side should not show the padding and the
border of the element, as if the element went on. `normalizeContentCuts`
(slicers.js) marks the elements at the edge of a piece: the parents of the
split point lose their padding and border on that side (`cleanTopCut`,
`cleanBottomCut`). Other elements at the edge lose only their margin
(`topCut`, `bottomCut`). The CSS for these marks is in `src/style.js`.

Only the edges at a cut are taken away. A margin that the browser draws
inside a parent that is not cut there stays, by decision: for example, the
bottom margin of the last paragraph of a closed cell. The background of
the parent may show in it, and the layout does not change what the
browser draws inside a closed element. A piece that starts a page lost
its top margin for that reason, so it must start a page: it is not put
under the part before it, even when it would fit there (see the page
break before each part in "Three levels"; tested in 2300_table_grid_row_part_room,
cases 03 and 07).

The pieces of a cut table row or grid row follow the same rule: the TR and
the cells go on across the cut, so their cut sides lose the margin, the
padding and the border (`markSliceCutsInRows`). The slicer plans the parts
of the row without them: a cell keeps the height above its content only
where the row starts, and the height below its content only where its
content ends (`getSplitPointsPerCells`). The tables of the parts of a
cut table and the grids of the parts of a cut grid go on across a cut as
well, and lose their padding and border there too (`markSliceCuts` with
`clean`). The window of a table part is measured on the original table, so
a part may end a little higher on its page, by the border and padding of
the table. The parts of a PRE are drawn as closed boxes: they lose only
their margin at a cut (`markSliceCuts`).

A table part that starts with a piece of a cut row gives that piece the
top padding of its cells back as space under the THEAD: an empty row at
the end of the THEAD of the part, with no border and no background
(`_getHeadSpacerOfRow` and `_addHeadSpacer` in table.js). Without it, the
text of the piece would stand right under the line of the THEAD. In the
separate border model the space is never less than the vertical
border-spacing. A table without a THEAD gets no space. The room of such a
part is smaller by the space (`_getExtraTopRoomOfPartAt`), and the slicer
plans the next pieces of the row for that room.

The rows of a table or a grid keep their numbers among their siblings in
the parts (`_keepNumbersInParts` in rowSplitter.js). A part is a new
element, so without this its first row would be counted from 1, and the
styles that count rows, such as a table in two colors by
`tr:nth-child(odd)` or `:last-child`, would change from part to part, and
the pieces of one cut row could get different colors. Hidden elements
(`display: none`) are put before the first row and after the last row of
a part: the browser counts them, and they take no room. Their number keeps
the number of the row up to a period of 12 rows (styles that count by 2,
3, 4, 6 or 12 work), and a row that had siblings before or after it keeps
at least one there. The hidden elements have the `numberKeeper` mark and
are not rows: a part may be split again, and then they are put again by
the same rule. This happens to the first part of an element that moves to
the next page whole: it stays where the element stood, and the pages lay
it out there again.

A grid is read as a table in a document, so a cut grid keeps the look of
a table. Where a grid is cut:
- the grid loses its border and padding on the cut side;
- a cut between rows shows the row gap on both sides of the cut: at the
  bottom of the part before it and at the top of the part after it. The
  cells there keep their own padding and border. The background of the grid
  shows through the gap, as between the rows of the grid, so the reader sees
  where the grid structure ends and starts again;
- a cut inside a row shows no gap: the cells are open there, without their
  padding and border on the cut side, and reach the edge of the part. So
  the reader sees that the row goes on.
A row gap of 0 adds nothing. In a table, the `border-spacing` below the last
row of a part stays at any cut, also inside a row: a table part keeps its
shell.

The room of a grid part is counted with these edges (`_splitSteps`,
`_getExtraTopRoomOfPartAt` and `_getExtraBottomRoomOfRow` in grid.js): the
row gap on a cut side, nothing above a piece that goes on from the part
before, and the edges of the grid only where the grid starts and ends.
The pieces of a cut grid row are planned for the room of a part that ends
inside the row, with nothing below it. The edge below the row (the row gap,
or the bottom edge of the grid after its last row) is given only to the
part where the row ends, which is known when all the cells are planned:
each cell is planned with the edge below its content, so that a block
reduced to let the row fit whole leaves room for it, and a cell that ends
before the last part of the row is planned again without it
(`planCellsThatEndBeforeTheRow` in `getSplitPointsPerCells`). The order
matters: planned without the edge and checked after, a block at the end of
a cell would be reduced to the room without the edge, and the row would
then not fit whole with the edge below it. The
pieces where the row goes on get the room of a whole page
(`nextPartsHeight`), and a part that starts with the row gets the room
under the row gap above it.

A table or a grid may be the last child of a wrapper that ends right after
it with its own bottom edge, such as a padding (and the bottom margin of
the table inside such a wrapper). These edges stand below the last part of
the element, on its page, as its own bottom frame does. The pages give
their height to the splitter (`tailBelow` in `getSplitChildren`), and the
last part keeps room for it: in a table it is counted with the bottom frame
(`_getEndBelowRows`), in a grid with its bottom edge. Without it the
splitter found that the element fits, the pages did not, and the element
moved to the next page whole and went past its bottom.

The bottom margin of the last element of the document is always removed
(`_findLastFlowElement` in pages.js): it separates the content from
nothing, and it could push the end of the content past the bottom of the
last page.

## Marks on elements

The layout marks elements to remember what it learned about them: "do not
break", "must not end a page", "a piece of a cut row" and so on. The code is
in `src/node/markers/`, and [../MARKERS.md](../MARKERS.md) describes it.

- Most marks are kept outside the page, in a WeakMap. They are written to
  the page as attributes only in the debug and markup modes, and are not
  read from there.
- `cloneNode` does not copy these marks. The slicer copies elements with
  `cloneWithMarks`, which copies the marks that are meant to follow a copy
  (`followsClones` in `defs.js`).
- Marks that CSS needs, such as `cleanTopCut` or `widthLocked`, are always
  written as attributes.

## Elements that must not end a page (no-hanging)

An element such as a heading introduces the content after it and must not
be left at the bottom of a page without it. The option is
`data-no-hanging-selectors`, with selectors separated by spaces. H1 to H6
are added by default.

- In the main flow, `findBetterPageStart` (`src/node/modules/pagebreaks.js`)
  moves the start of a page up over such elements. If the chain of them
  reaches the top of the page, the break goes above the last one.
- An element that moves to the next page with such a chain gets less room
  in its first part: the room under the chain (`firstFullPageHeight`, passed
  from pages.js to the split of a table or grid).
- In a table and in a grid, `_placeRowAfterNoHangingRows` (rowSplitter.js)
  handles rows of such elements; its steps are described in the comment
  above it. A TR counts as no-hanging when it is marked itself or when any
  of its cells is: the structure of a table is fixed, and the cells of a TR
  stand side by side. A grid row counts as no-hanging only when all its
  cells are: the CSS of the page decides where the cells of a grid go
  (see `_isRowNoHanging` in table.js and grid.js).

## Media and blocks that are not cut

The full rules, with the reasons, are in
[../MEDIA_POLICY.md](../MEDIA_POLICY.md). In short:

- A block that cannot be cut is treated as an illustration. It is reduced
  to stay on the page when it keeps more than 80% of its height, or when at
  least half of the full window is left. Otherwise it moves on, and on the
  new page it is fitted to the page if it is taller. The share is counted
  against the height the block would have at the top of a full page.
- One function makes this decision for the main flow and for the slicer:
  `canReduceBlockIntoSpace` (`src/node/modules/media.js`). The parameters
  of each kind of block are in `_blockReductionParams` (node.js). Text and
  tables kept whole are never reduced into the space left: they move on,
  and are fitted only on a full page, as a last resort.
- What counts as media is found by content and geometry, and the options
  `mediaSelectors` and `captionSelectors` can add to it: images and other
  replaced elements in thin wrappers, a block with a height in absolute
  units (`hasSetHeight`), a FIGURE with one media block and a FIGCAPTION
  (only the image is reduced, `getReducedPart`), an inline SVG in its own
  wrapper (`wrapStandaloneSvgs`). Formulas (MathJax, KaTeX) count as text
  and are never cut.
- A block that must keep its size (`data-no-scale-selectors`) is reduced
  in the main flow only to fit a full page, or the room under its heading.
  In a table or grid row the rule is softer: a block taller than a part is
  reduced on this page when the room here is at least 3/4 of the room it
  would get on the next one (`_reduceAnywayHereMinRoomShare` in node.js).
  The same share is used for the last row before a TFOOT.
- A reduced block gets a wrapper with a CSS transform. The wrapper is an
  inline-block: Chrome does not divide it between printed pages. A wrapper
  with display: block was divided, and the tail of the block was printed on
  the next page.
- The widths of table cells are locked before a table is cut
  (`lockTableWidths`), so that every part has the same columns.
- Cases that are not supported yet are replaced with a short note
  (`src/node/modules/unsupported.js`, [../UNSUPPORTED.md](../UNSUPPORTED.md)).

## Tables: rules for the parts

The room of a part. When the code or a text says that something fits on
a page, the page means the room of a part: the height of the content of
a page less all the shells the part has there. For a table these are the
signposts above and below the part, the CAPTION and the THEAD that each
part repeats, the frame of the table, and the TFOOT in the last part; for
a grid, its row gaps and its edges. The splitters compute this room
(`_currentPageFullPartHeight`, `_getRoomOfPartThatMovesWhole`,
`_getMostRoomOfRow` in rowSplitter.js), and every rule that compares
a height with a page compares it with this room, not with the page.

- TFOOT is counted once, as the last row, and is never left alone in a
  part. When it does not fit under the last row, the layout tries in order:
  cut the last row so that a small piece goes with TFOOT, reduce a block of
  the row by the media rules, move the row with TFOOT and reduce it in the
  new part. If even that does not fit, the last part is reduced as a whole
  (`_keepTfootWithLastRow` in table.js).
- A part never starts inside a ROWSPAN group. A group taller than a page is
  reduced as one block (`_fitBlockParts`).
- A part that moves to the next page whole has no signpost above it on the
  page it leaves, so its window is larger by that signpost
  (`_getExtraRoomOfPartThatMovesWhole`).
- `data-split-label-height` set to 0, false or an empty value turns the
  signposts off.

## Grids: spans and row lines

- The cells of a grid are collected into grid rows by their places: a new
  grid row starts with a cell below the band of the current one. A cell
  that spans several rows reaches below the band of the row it starts in,
  so the band grows and the cells of the tracks it spans join the same grid
  row. The rows of a span then stay together in one part, as the rows of a
  ROWSPAN group do in a table, and the spanning cell is not cut between
  parts. A cell that spans columns stays in its row. So a grid with spans
  is split as any other grid, however the span is written (`_splitSteps` in
  grid.js, tests in 2260_grid_span_rows).
- A cell placed above the top of the current grid row (a column of cells
  beside rows that come before it in the document, or cells out of the
  order of the document) starts a grid row of its own, in the order of the
  document. The parts then follow the document, not the screen. Such grids
  are examples in not_implemented_cases/600_grid.
- A cell that names its row line (`grid-row: 5`, `5 / span 2`) keeps it
  when it moves to a part, and a part is a grid of its own. So the lines of
  the cells of a part are counted again from the first track of the part
  (`_placeCellsInPartTracks`).
- A known limit: when a row with cells that name their row lines is cut
  into pieces, the pieces are put into the grid to be measured, and they
  all take the same line. The measurements are then wrong, and the parts
  may go past their pages. Cells without named lines are cut correctly.
- A grid whose cells name tracks beyond the tracks its rows take (empty
  tracks between the cells), or with dense auto flow, template areas or
  named lines, is not split.

## The run, the journal and the reports

- `src/runContext.js` holds one object per run, with the config, the DOM
  helpers, the node helpers, the pages, the marks, the journal, the layout
  issues and the progress. Classes get it in their constructor. Not all
  classes use it yet.
- The journal of decisions (`src/journal/decisionJournal.js`, the names of
  decisions in `decisions.js`) records what the table and grid decided and
  why, with exact and rounded values. It is always written. It goes to the
  console only in the debug mode with the journal flag on
  (`debugConfig.journal`). `HTML2PDF4DOC.getJournal()` returns it.
  Tools compare the journals of two builds to see what a change affects.
  A record that comes after the layout is finished, such as the record of
  a font that came after the document was shown, has `afterComplete`.
- Layout issues (`src/journal/layoutIssues.js`) are results worse than
  planned, such as a page that overflows. Each is sent as the
  `html2pdf4doc:layout-issue` event and written with console.warn, and
  `HTML2PDF4DOC.getLayoutIssues()` returns them all. The README describes
  the kinds.
- The progress (`src/progress.js`, [PROGRESS.md](PROGRESS.md)): the layout
  pauses at least 250 ms apart, sends the `html2pdf4doc:progress` event,
  and writes a `Progress:` line to the console at most once a second.
- The status panel (`src/statusPanel.js`) shows the progress and the result
  on the page. Its comment explains where it is placed and how it is
  protected from the styles of the document.
- A page saved from the browser after the layout is recognized by
  `html2pdf4doc-root[success]` and shown as it is.
- The console of an ordinary run: `Version`, `Config`, a warning when the
  printable area is not set, `Resource ...` for resources that did not
  load, `Progress: ...`, `Layout issue: ...`, then `Page count` and
  `Total time`. html2pdf4doc_python waits for `Total time`.

## Content wider than the page

Content that goes past the right edge of the printed area is cut there in
print. Chrome also makes the printed page wider to hold it, prints the whole
document smaller, every page of it, and keeps the root of the layout in the
middle of the wider page, so about half of what goes past the edge is still
cut. One wide table makes every page of the document smaller.

Such content is found once, before the layout, and changed so that it
fits where the document allows it (`fitWideContent` in
`src/node/modules/wideContent.js`, called from `Pages.calculate`). How the
wide elements are found (`findWideContent`):

- All positions are read in one pass, with nothing written between them,
  so the browser lays out the document once for all of them. The styles
  are read only for the few elements found.
- An element is wide when its own box goes past the edge (a wide table, a
  block with a minimum width), or when its box fits but its text goes past
  it (a paragraph with a long word: its `scrollWidth` is wider than its box,
  and no element in it is wide). Only the outermost wide element is taken.
  `scrollWidth` is counted before a zoom or a transform, and the box on the
  screen after them, so `scrollWidth` is scaled by the ratio of the box on
  the screen to `offsetWidth`: inside a table reduced with zoom, a cell is
  not taken for wide.
  The items of a grid whose columns go past the grid count as the grid.
- Not taken: what the document keeps out of the page on purpose, such as an
  element out of the flow and its children, and what a parent clips
  (`overflow: hidden` or `clip`). A parent that scrolls does count: paper
  cannot be scrolled. An atomic element wider than the page is not taken
  either: the layout reduces it to the width of the page
  (`_fitWideAtomicElements`).

Then the steps, from the mildest to the strongest. Each one is taken only
for the elements still wide after the one before, and each reads first and
writes after, so the browser lays out the document once for a step, not
once for an element:

1. Media. A media element wider than the page, anywhere in the content
   (an image, a video, a canvas, an iframe, an image input, an SVG with a
   viewBox), is made no wider than its parent, with its proportions
   (`max-width: 100%; height: auto`, its proportions in `aspect-ratio`, and
   `box-sizing: border-box`, in its style attribute). Such an element was
   reduced to the width of the page only after the layout, with a
   transform (`_fitWideAtomicElements`, still there for the other atomic
   elements). A transform changes only the drawing: in the layout the
   element kept its full width. A column of a table that held it stayed as
   wide, and, worse, the layout of the content was wider than the printed
   area, so Chrome printed every page of the document smaller. Here the
   element is reduced before the layout, with its place in it. A smaller
   element, such as an icon in a table that is wide for another reason, is
   not changed: its column could become much narrower than it. An SVG
   without a viewBox does not scale its drawing to a new size, it would be
   cut, so it is left for the later steps.
   Another atomic element wider than the page, such as an inline-block or a
   button, is still reduced after the layout with a transform
   (`_fitWideAtomicElements`), to the room of its wrapper: the content of
   its parent, but no wider than the page. The wrapper clips the full width
   the element keeps in the layout (`overflow-x: clip` in
   `wrapReducedElement`), so the layout of the content stays inside the
   printed area. With CSS zoom the element would be reduced in the layout
   too, without a wrapper, but the measurements of the main flow
   (`offsetHeight` and the others) give the size before a zoom; this waits
   for the research on zoom (#233, `TODO(zoom-reduction)`).
2. Long words. In each wide element, a word of at least `longTokenLength`
   characters without spaces (24 by default, the option
   `data-long-token-length`), such as a URL or a hash, is wrapped in its own
   inline element, `html2pdf4doc-soft-token`, which may break anywhere
   (`overflow-wrap: anywhere`). The rest of the text keeps its own rules.
   `anywhere`, unlike `break-word`, also lowers the smallest width of the
   content, so a column of a table can become narrower than the word. The
   soft token has `white-space: normal` too: `overflow-wrap` does nothing
   where the text may not wrap, and a word has no spaces, so nothing else
   in it changes. The words of a PRE are not wrapped one by one; the PRE is
   adapted as a whole (see below).
   A PRE in a wide element, or a wide PRE, gets `white-space: pre-wrap` and
   `overflow-wrap: anywhere`: its long lines wrap, and its spaces, indents
   and line breaks are kept (`pre-line` would join the spaces and lose the
   indents of code). The user gets a note, `wideContentAdapted`. A PRE is
   not reduced with zoom: its splitter measures with `offsetHeight`, which
   gives the size before a zoom.
   Only strings are read to find the words; the wide elements are measured
   again after the change.
   The media and the words are changed together, and then the wide
   elements are measured once.
3. Elements with their own width. A block, a table, a grid or a flex
   container (not a block laid out as one piece, such as a block of a set
   height) that is still wide because of its own width, such as
   `width: 900px`, `width: 160%`, `min-width` or `width: max-content`, is
   made no wider than the room from its own left edge to the right edge of
   the printed area, and its content wraps in it. A table cannot become
   narrower than its content, and a grid keeps its tracks of set widths:
   such an element stays wide and goes to the next step. The user gets a
   note, `wideContentAdapted`, for each element that fits after this.
   `max-width` wins over `width`, and `min-width` wins over `max-width`, so
   `min-width` is set to 0. The padding and the borders of the element are
   taken from the room; an element whose padding and borders alone take the
   room is left to the next steps. Then the wide elements are measured
   again.
4. Tables, grids and flex containers. One that is still wide is reduced
   as a whole with CSS zoom, to the room from its left edge to the right
   edge of the printed area. Unlike a transform, zoom reduces the element
   in the layout too, and the parts of a table or a grid split later are
   copies of it with the same zoom. Their splitters measure with
   `getBoundingClientRect`, which gives the sizes after the zoom. Borders of
   1px do not get thinner with zoom, so the element is measured once more
   and reduced by the rest. A zoom the document gives the element is kept:
   the new one is multiplied by it. The user gets a note,
   `wideContentReduced`, in the group of layout notes.
   A width in percent wider than the parent, such as `width: 160%`, is not
   reduced by zoom, since a percentage is counted from the parent after the
   zoom; it is limited in step 3.
5. Each element that is still wide is a layout issue `contentWiderThanPage`:
   - a block of text that the document asks not to wrap
     (`white-space: nowrap`) and that has no long word: the document asked
     for it;
   - a block whose padding and borders alone are wider than the page;
   - an element moved past an edge by the document: a negative margin, a
     relative shift or a transform.
   A shadow host is laid out as one piece (`getAtomicType`): the layout does
   not see its shadow tree. When the shadow tree is wider than the page, the
   host is reduced with a transform after the layout, by its drawn width,
   with the shadow tree (`getDrawnWidth`). A host with a long text in its
   slot stays one piece by decision (see [../MEDIA_POLICY.md](../MEDIA_POLICY.md)).
   The search compares both edges of the printed area: an element that
   starts before the left edge is cut there the same way. An inline element
   that is wide by its text, such as a link or a code with a long word,
   counts as the block it stands in, and the items of a grid or a flex
   container as the container. A block or a table around a media element,
   such as a div with only an image in it, is taken as media by the layout,
   which then reduces only the image; when the wrapper itself is wide, it is
   narrowed or reduced as a block or a table. Tests:
`test/end2end/1300_horizontal_overflow`.

## Measuring

- Measuring the page is expensive for the browser. Good code reuses
  measurements it already has and does not add passes over the document.
- What costs time is reading a position or a size after the DOM has
  changed. The browser then lays out the document again before it
  answers. Reads with no change between them are cheap. In Chrome such a
  layout goes over all the children of the element in which the change
  was made, even when only one of them changed. In a long document whose
  elements are all children of one element, each layout costs more the
  longer the document is. A few such layouts on every page make the time
  of the layout grow with the square of the number of pages.
- So the order matters: first read everything that is needed, then
  write. A PRE is divided this way, and its time grows in step with its
  length. A probe works the other way: it inserts a temporary element,
  reads its position or size, and removes it, so every probe costs a new
  layout. Probes are used in `getLineHeight`, `getBottomWithMargin`,
  `getEmptyNodeHeightByProbe`, `getContentTop` and
  `getTableRowShellHeights` (`src/node/modules/getters.js`), and the
  division of a paragraph into lines works in the same way.
  A table is laid out as a whole, so in a long table each layout is slow.
  `getTableRowShellHeights` puts all its probes into a row at once, and
  measures the shells of the cells, where their content starts and the
  smallest height of the row in one layout; the table and the slicer take
  all three from it. A row that is cut costs two layouts of the table:
  this one, and the one after the cut is written, when the lines of the
  next paragraph are read.
- The same goes for reading styles after a change: `getComputedStyle`
  then makes the browser work out the styles of the document again. The
  forced page breaks of the selectors are planned in a pass that only
  reads and inserted in a pass that only writes
  (`_planForcedPageBreaks` and `_insertForcedPageBreaks` in
  `src/pages/pages.js`). The checks of the plan see the planned breaks as
  if they were inserted already, so the breaks go where a check after each
  insert put them. With a check after each insert, a document with
  thousands of breaks took most of its time in this step, and the time
  grew as the square of the number of breaks.
- The library turns off `contain` and `content-visibility` for all
  elements of the content flow (`src/utils/forceLayoutParticipation.js`),
  so that the document cannot make the browser skip the layout of parts
  of it.
- Positions are exact. `getTop` and `getBottom` take the boxes of the
  element and of the root from `getBoundingClientRect`, in fractions of a
  pixel. Rounded positions drift away from the drawn ones on a page of
  lines whose height is a fraction of a pixel, such as 19.6px, and the
  last line of a page could end about a pixel below it. Reading a box costs
  about as much as reading `offsetTop`. The root is required.
- Since positions do not depend on the offset parent, a measurement does
  not make an element positioned. A style set only for the time of a
  measurement may move the element, and then the room counted from its
  place is not the room it has afterwards: `position: relative` would let
  the offsets in the styles of a grid that is not positioned (`top`,
  `bottom`, `inset`) move it, and the first part of the grid would get a
  room it does not have. So a grid keeps its own styles while it is split,
  and a cell gets only its alignment to the top while the slicer measures
  it (`setMeasurementAlignment`).
- The scroll of the page is held at its top while the library measures it,
  from the start of the layout to the end of the validator, and given back
  at the end (`src/scrollLock.js`). `getBoundingClientRect` gives a box in
  the coordinates of the window, which move with the scroll, and the layout
  pauses from time to time to show its progress, so the page could be
  scrolled in a pause. A difference of two boxes read at the same moment
  does not depend on the scroll, but the scroll still changes what is
  measured: an element with `position: sticky`, a script of the page that
  changes the document when it is scrolled, CSS that depends on the scroll,
  and the scroll anchoring of the browser. A box itself is still never kept
  across a pause.
- Heights in the code of the rows of tables and grids are exact too, so
  that they can be added to and compared with the positions: `getHeight`
  reads the same box as `getTop`. A block is reduced by its exact height,
  counted without its own transform (`fitElementWithinHeightExactly`), and
  a block that is already reduced is reduced again in its own wrapper.
  The main flow of the pages still uses `offsetHeight` there
  (`fitElementWithinHeight`, `getReducedPart`).
- In a cell, positions are counted from the top of its content, and what
  the cell takes besides its content (its shell) is measured, not read
  from the styles (`getTableRowShellHeights`, `getContentTop`). With
  collapsed borders a cell takes half of the border that wins on each of
  its edges, which may be the border of a cell next to it, of the row or
  of the table; the styles give only the border of the cell itself, and
  `clientTop` rounds the share to a whole pixel. The shells of grid cells
  are read from the styles: grid items do not share borders.
- The room of a part of a table is measured in the table itself: from its
  top to the top of the first row, and from the bottom of the last row to
  its bottom. No window keeps a pixel in reserve, and the signposts are
  drawn at the height reserved for them.

## Other notes and their state

As of the date at the top:

- [ROW_SPLITTING.md](ROW_SPLITTING.md): the plan to split rows in three
  stages (plan, decide, apply). Up to date. The slicer already only plans
  reductions. The parts listed as "still mixed" are still open.
- [PROGRESS.md](PROGRESS.md): up to date.
- [../MEDIA_POLICY.md](../MEDIA_POLICY.md), [../UNSUPPORTED.md](../UNSUPPORTED.md):
  up to date. MEDIA_POLICY marks its temporary decisions.
- [../MARKERS.md](../MARKERS.md): the idea is current. It does not
  mention `cloneWithMarks`.
- [../SLICEABLE_ELEMENTS.md](../SLICEABLE_ELEMENTS.md): outdated. It
  describes adapters for tables and grids, which were replaced by the base
  class `RowSplitter`.
- [../GRID_SPLIT_EDGE_CASES.md](../GRID_SPLIT_EDGE_CASES.md),
  [../MEDIA_CASES.md](../MEDIA_CASES.md), [../PAGING.md](../PAGING.md):
  older working notes, from 2025. Partly outdated, not checked line by line.
- `docs/2025/`, `docs/2026_04/`: old working notes and plans.
