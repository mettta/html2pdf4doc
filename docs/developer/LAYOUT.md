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

## Where a row is cut

A row of a table or grid is cut at the same place in all its columns. The
slicer returns the split points of each cell. `null` as the first point of
a cell means that nothing of this cell fits in the space left on the page.
Then the first piece is empty in all columns, and `getSplitPointsPerCells`
makes a second pass for a full page. If a cell still has only `[null]`
after that, the row needs to be reduced to fit a full page
(`needsScalingInFullPage`).

## Paragraphs

A paragraph is cut between two of its lines. The task is to find this
place exactly, and its position measured from the root of the content
flow. The browser gives the positions of elements, not of lines of text,
so `src/node/elements/paragraph.js` turns the lines into elements, in two
steps. First it only reads: the content is taken apart into pieces (words,
BR, inline elements that are not divided), and the box of each piece,
taken through a Range, tells where a new line starts. Then it writes once:
the groups of lines are cut out of the paragraph and become blocks
(`html2pdf4doc-text-group`). An inline element that a cut goes through,
such as a long link, is divided, and its copy keeps the marks of the
original (`copyMarksToClone`). A group can then start a page: its top is
the top of the new page, and the preview later inserts the page break
before it. The page break is a block that makes the gap between pages in
the preview and holds the element that tells the printer to start a new
page.

The older way, which wrapped every word in a tag and measured the tags
one change after another, is kept in the code for reference and marked
`LEGACY(paragraph-lines)`. It is not called.

`src/node/elements/paragraph.js` keeps the first two and the last two lines
of a paragraph together, so a break never leaves one line alone. A
paragraph of three lines or less is not divided.

## The edges of a cut

When an element is cut, the cut side should not show the padding and the
border of the element, as if the element went on. `normalizeContentCuts`
(slicers.js) marks the elements at the edge of a piece: the parents of the
split point lose their padding and border on that side (`cleanTopCut`,
`cleanBottomCut`). Other elements at the edge lose only their margin
(`topCut`, `bottomCut`). The CSS for these marks is in `src/style.js`.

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
- In a grid, `_placeRowAfterNoHangingRows` (grid.js) handles rows of such
  elements; its steps are described in the comment above it. A grid row
  counts as no-hanging only when all its cells are.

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
  `getEmptyNodeHeightByProbe`, `getTableRowHeight` and
  `getTableRowShellHeightByTD` (`src/node/modules/getters.js`), and the
  division of a paragraph into lines works in the same way.
- The library turns off `contain` and `content-visibility` for all
  elements of the content flow (`src/utils/forceLayoutParticipation.js`),
  so that the document cannot make the browser skip the layout of parts
  of it.
- Values from `offsetTop` and `offsetHeight` are whole pixels, while a
  collapsed border can add half a pixel. Some windows keep 1px in reserve
  for this.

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
