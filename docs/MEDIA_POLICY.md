# How media is placed on pages

This document describes how the library treats images and other blocks
that cannot be split, what users will be able to change about it, and how
the code is meant to be organized for that. Some parts are done, some are
planned. Each part says which.

## What is placed whole

The library cuts an element between pages by its type: a paragraph by its
lines, a table by its rows, a block by its children. An element that it
does not cut is atomic: it is placed whole. An atomic element is never
cut. It can only be moved or reduced. Reducing means scaling the element
down with a CSS transform, in a wrapper of the reduced height that holds
its place in the layout (`fitElementWithinHeight`). The size of the
element itself is not changed: the styles of a document may set the size
of an image with `!important` or with a minimum height, and a new size
would not take effect. An element that a transform does not reduce, an
inline element that is not replaced, such as a custom element, and a shadow
host, is reduced with CSS zoom in the same wrapper instead (done:
`setReductionScale`, tests in `test/end2end/5000_whole_blocks/5019_inline_reduced`;
temporary until the research on zoom, #233). The element is scaled from the
point that keeps its alignment in its line, so an image in the center stays in the center
(tests: `test/end2end/5000_whole_blocks/5012_reduce_by_transform`). The wrapper
keeps the space above the element as it was: the top margin of the element
does not stay inside the wrapper, where it would push the drawn element
below its room (`keepSpaceAboveReducedElement`; tests:
`5017_reduced_block_margins`). In an image
with its wrappers, or in a figure with its caption, only the image is
reduced: the caption and the padding and borders of the wrappers keep
their size, so the caption stays readable and the frames stay as the
author made them. The rules for the space count the image and the space
left for it under the rest of the block (done: `getReducedPart`, tests in
`5010_media_recognition`).
The type of an atomic element tells why it is not cut, and it
decides how the element is placed (`getAtomicType` in
`src/node/modules/media.js`):

- `sized`: a block with a set height and content (see below). The author
  has given the block its own size, such as a chart with its legend, a card,
  or a frame that scrolls, so the layout works with the block, not with its
  content: the block is placed whole, whatever it holds, even an image. It
  may hold text, so it is never reduced into the space left on a page: it
  moves on, and it is reduced as a whole only when it is taller or wider
  than a page, to fit one page, keeping its proportions. When it already
  stands at the top of a page, for example as the first block of the
  document, it has all the room it could get: it is reduced there, and
  does not leave the page empty.
  **Open question:** a frame that scrolls is printed as the browser shows
  it, with only the visible part of its content. Whether to open the scroll
  for print is to be decided;
- `media`: an image or a similar element, which cannot be cut by its
  nature (see below);
- `box`: an empty block with a height (see below). The library would
  cut it by its children, but it has none;
- `unimplemented`: an element that the library knows but has no way to cut
  yet: a formula, a short table inside a table cell, an element of a form,
  an inline-block, a shadow host (see below), and any other block that
  must not be cut (no-break). Who forbids the cut does not matter: the
  user (`data-no-break-selectors`) or the library, such as for a grid whose
  layout is not supported. A block that has no type of its own is placed as
  text. Its text must stay readable, so it is never reduced into the space left on a page: it moves on, and
  only when it is taller than the page it moves to is it reduced to fit
  there. At the top of a page it is reduced where it stands, as a sized
  block is.

A block of any of these types that is the last child of a wrapper with
a bottom padding or border gets the room above them, on the page where it
stands and on the page it moves to: the wrapper ends right after the
block, so its bottom edge is on the same page, under the block. An image
is placed by the same rule.

The types are checked in this order. If an element was reduced and its
wrapper still takes more height in the layout than it was given, the
library cannot place the element: it replaces the element with a note and
writes a warning to the browser console, as for a long table inside a
table cell (`replaceUnreducedElement`; see [UNSUPPORTED.md](UNSUPPORTED.md)).
No document is known to do this yet: the check is there so that such a
case is seen when it comes.

Planned: a sized block taller than a page is to be cut the way a printer
would cut it, roughly, instead of being reduced. The block is shown
through several frames, one per page, that clip what is outside them
(`overflow: hidden` or `clip`). The frames together are as tall as the
block. The first frame holds the block itself, and each next one holds a
copy, moved up so that the frame shows the next piece of the block. A block
can also be wider than a page, so the frames may have to cut it across too.
This needs testing before it is done.

Small pieces that are not cut, such as the lines of a paragraph, a short
paragraph of up to three lines, or a part made by cutting an element, are
not atomic: they move to the next page as they are. A paragraph that is
not cut is never taller than a page, so it never needs to be reduced.

The library lays out any HTML, so it recognizes media by the content and
the geometry of a block. Selectors in the config are an extra option for
the cases where this is not enough, not the main way.

A block is media, or a box, when:

- it is an image or another replaced element (`img`, `svg`, `canvas`,
  `video`, `iframe`, `object` and so on), alone in its wrappers (done).
  Icons and buttons are images or `svg` too: they are small and never
  need to be split.
  An inline `svg` that stands on its own (a block, or the only content of
  its parent) is wrapped in a plain block before the layout, so that it can
  be measured (an `svg` element has no layout offsets), and is placed like
  an image. It is reduced with a CSS transform, so an `svg` without
  a `viewBox` is scaled, not cut (done: `wrapStandaloneSvgs`; tests in
  `test/end2end/5000_whole_blocks/5009_inline_svg`). An `svg` inside a line of
  text, such as an icon, is left as it is.
- it is a box: an empty block whose height is set in the `style`
  attribute or by a stylesheet, as the place where a chart or a diagram is
  drawn. It has no content in the flow, neither elements nor text, so there
  is nothing to cut. It is printed as it is, with whatever is drawn in it
  out of the flow, and it is scaled as a whole, with a CSS transform, to
  fit the page (done: `isEmptyBox`, `hasSetHeight`). An empty block whose
  height comes from elsewhere, such as its padding, its border, a
  `::before` element or a shadow tree, is a box too: where the height
  comes from does not change that there is nothing to cut (done:
  `hasDrawnHeight`, tests in `test/end2end/6000_extreme_geometry/6020_nothing_to_split`,
  see [OVERFLOW.md](OVERFLOW.md)). A block with a set
  height and content is a sized block (done: `isSizedBlock`, tests in
  `test/end2end/5000_whole_blocks/5013_sized`). Only a height
  that describes the block in the document counts: a length in absolute
  units (px, cm, mm, pt...) or in units of the font (em, rem, lh...).
  A height in percents or in units of the screen (`100%`, `100vh`) makes
  a block fill a screen or a frame of a site layout and says nothing about
  the printed document; a keyword (`fit-content`, `min-content`) follows
  the content. A minimum height counts when the block stands at it, that
  is, when its content is lower; a block whose content is taller than its
  minimum height is laid out by its content. Tables and grids are cut
  by their own rules.
  A block around an image is a sized block too when a wrapper on the way
  from the block to the image holds its own height: a set height, as
  above, or the rows of a grid with set heights (`grid-template-rows` in
  pixels, for example a cell across rows of 100px). An image is placed by
  reducing the image itself, and the wrappers around it are expected to
  follow it; such a wrapper does not, it keeps its height around the
  reduced image and runs past the bottom of the page. So the block is
  placed whole and reduced as a whole, with the wrapper in it (done:
  `holdsHeightAroundMedia`, tests in `5013_sized`, cases 22-23, and
  `6030_set_height_taller_than_page`, case 21).
  The height from a stylesheet is read with `computedStyleMap()`; a browser
  without it (Firefox) checks only the `style` attribute.
  A height or a minimum height in units of the screen or of a container
  (`100vh`, `calc(100vh - 20px)`) is removed before the layout, and such
  a block is laid out by its content. The window of the browser is not
  a page, so this height means nothing in print, and a block held at it
  could run off the page with its empty part. `computedStyleMap()` gives
  such a height in pixels, like a height in pixels, so the height is found
  by the rules of the stylesheets and by the `style` attribute. This is
  a part of the usual work, with no warning: such heights are common on
  sites, for example for the frame of a page with its own scrolling (done:
  `releaseScreenHeights`, tests in `5013_sized`). A block
  wider than a page is fitted to the width of the page (see the base rule
  below).
- it is a figure with its caption: a `figure` that holds one block
  treated like an image and a `figcaption` right before or after it. It
  is one picture with a caption, and it is placed as one block, so the
  caption stays with the picture (done: `isMediaWithCaption`). This is the
  HTML standard, and docutils and Sphinx make this markup from an RST
  figure. A caption is known only by its tag or by the config (see "What
  users can change", item 3), not by its length: in RST a
  caption can hold a legend of several paragraphs. A short text next to an
  image in an ordinary block is not a caption, since such markup is common
  in documents: that block is laid out as usual.
  A figure with several images and one caption may be cut between its
  images, but its caption is not left without the image next to it: the
  caption is placed as one block with the image right before it, or right
  after it if the caption comes first. Images side by side in one line are
  one picture for the reader, and they are not separated. The part of
  a figure on one page is one picture too, and its author has likely
  aligned its images: so when a block of the figure is reduced, all the
  images of the figure on that page are reduced with it, with one scale.
  Whether the block stays on the page is decided by the block alone; the
  other images only share the reduction. Each page of a figure that is cut
  has its own scale, and so does each part of a table or grid cell (done:
  `groupFigures`, `getFigureImagesAbove`, tests in
  `5015_figure_several_images`).
- Content out of the flow (absolutely positioned elements) is skipped:
  where it is drawn is up to the author. A block in the flow that holds
  only such layers, as many charts do, takes space only through the height
  set for it, so it is a box (see above).
- A row or a cell of a table, or an item of a grid, is a part of
  a structure, not a block of its own: a set height does not make it a box
  or a sized block. A row whose set height (of the row or of a cell: a
  height, a minimum height or the attribute height) is more than the room
  of a part cannot be placed as it is. Here and everywhere, the room of
  a part is the page less all the shells a part has: the signposts, the
  THEAD and the CAPTION it repeats, the frame of the table, the TFOOT for
  the last row. The splitter of the table or the grid, which knows that
  room exactly, changes such a height before the split, and the user is
  told (done: `_fitSetHeightsToParts` in rowSplitter.js, tests in
  `6030_set_height_taller_than_page` cases 12-14 and 24-27,
  `2120_table_tfoot` case 12):
  - when the set height holds the row, it is reduced to a share of the
    room of a part (`_setHeightPartShare`, half of it). A whole part would
    leave the row alone on its page; half keeps the row tall, as its
    author made it, and lets the rows around it stand on the same page.
    A row made tall for the design, even with no content, keeps its look
    and does not vanish. The share is a constant, so no layout is computed
    for it. This is safe for the content: a set height of a cell is only
    its least height, and content taller than the new height holds the
    row by itself;
  - when the content holds the row and is taller than the room, the set
    height is removed: the row is cut by its content, and its pieces, which
    are copies of the row with its styles, must not each keep that height.
  The last row of a table counts with the TFOOT, which always goes with it:
  a row lower than a page may be taller than any part together with the
  TFOOT. An image in a cell with a set height is laid out by the table or
  the grid, not as an image, so that the cell does not keep its height
  around a reduced image (`holdsSetCellAroundMedia`). A structure that no
  splitter handles, such as an element with the display of a table cell
  outside a table, still loses a set height taller than a page before the
  layout (`releaseTallCells`).
  These are the only cases where a set height is changed. The library does
  not know what the author meant by the styles and the structure of the
  document, so it keeps them wherever the layout has another way out, and
  changes them only when there is none. A row whose set height fits in
  a part keeps it: when it has to be smaller where it stands, the row and
  what must go with it are reduced as a whole, as a block, not by taking
  the height away from the cell.
  An image that stands in the flow by itself has no wrapper on the way,
  so the set height of a container around it, such as the main area of a
  page layout, does not make it a sized block.

Each of the "to do" kinds must be recognized precisely, by the content
and the geometry, with tests for each, so that ordinary content is not
taken for media by mistake. Tests of the kinds that are done:
`test/end2end/5000_whole_blocks/5010_media_recognition`, and in table cells
`test/end2end/2000_splitters/2365_table_grid_row_block_types`.

Other content that is not cut:

- Formulas (MathJax, KaTeX, MathML) are text, not media. A formula is not
  cut, and a formula on its own line is placed whole as an `unimplemented`
  element: moved on, and fitted to the next page only if it is taller
  than that page. This holds also for a formula that already starts its
  page, such as one after another block that is taller than a page. An SVG
  that draws a MathJax formula is part of the formula, not a picture. A MathML formula on its own line is wrapped
  in a block before the layout, since a MathML element, like an SVG one,
  has no layout offsets. A formula inside a line of text is part of the
  line (done: `isFormula`, `wrapBlockMathFormulas`; tests in
  `test/end2end/5000_whole_blocks/5011_formulas`, and several tall blocks in a row
  in `test/end2end/6000_extreme_geometry/6040_tall_blocks_in_a_row`). Temporary: formulas are found
  by the outer elements these libraries make (`mjx-container`,
  `.katex-display`, `.katex`, `math`).
- A short table inside a table cell is not cut into rows but kept whole
  (see unsupported.js): it is an `unimplemented` element. Its text must
  stay readable, so it is never reduced into the space left, it moves on.
  The parts of a table that the library cut are not such tables.
- A shadow host, the element of a web component, is placed whole as an
  `unimplemented` element, whatever its shadow tree holds, also when its
  slot holds a long text such as an article: such a text is reduced to one
  page, not continued on the next pages (decided, done: `getAtomicType`;
  tests in `test/end2end/1600_shadow_dom/1610_host_is_one_piece`).
  Why: a web component is foreign code. The host draws its shadow tree,
  not its children, and only the author of the component knows how the
  two go together: how many slots there are, what is drawn around them,
  and which styles count on the host being one element. Splitting by the
  children in a slot would work only for a simple component, the library
  would have to recognize that case with checks of its own and keep them
  up to date, and the result would still depend on how each component is
  written. A copy of a host made for a next page gets its shadow tree only
  from a defined custom element or from a shadow root created as
  `clonable`, so the same is true of any way that copies the host. The
  library keeps what it can promise: the host stays whole, as its author
  drew it, and is reduced when it is larger than the page.
  The library does not wrap an inline SVG or a formula that is a child of
  such a host: in a wrapper it would leave its slot and not be drawn
  (test case `1610_host_is_one_piece/case_040_slotted_media`).
  A closed shadow root cannot be seen from the document, so its host is
  not recognized yet (see [UNSUPPORTED.md](UNSUPPORTED.md)). For an SVG
  or a formula the sign of such a host is the `slot` attribute on a child
  of a web component (an element with a hyphen in its name). On an ordinary
  element, such as a `div` with a closed shadow root, the sign is not read:
  the attribute also stays in markup copied out of a component
  (test case `1610_host_is_one_piece/case_041_slot_attribute_without_host`).
- An atomic element reduced so much that its text may not be readable,
  such as a long text in a shadow host, must be told to the user as a
  layout issue (decided, to do).
- Blocks side by side in a flex row, such as a row of cards or columns
  of text, are not media either. A flex row is a separate type of element,
  like a table row or a grid row, and it needs its own way of cutting.
  To do, as a separate task: the layout does not handle flex rows yet and
  takes their children one after another, as if they stood one under
  another. Examples: `test/end2end/not_implemented_cases/700_flex_row`.

## The base rule (done)

When a block like this does not fit in the space left on the page:

1. If it keeps more than 80% of its height after reduction, it is reduced
   and stays on the page.
2. Otherwise, if the space left is at least half of a page, it is also
   reduced into that space and stays. Moving it on would leave that space
   empty, and a smaller block is better than a half-empty page.
3. Otherwise it moves to the next page. If it is taller than a full page,
   it is reduced there to fit the page.

The rule is the same for blocks taller than a full page. Such a block does
not keep its own size on the next page either, so moving it on gains less
than it costs.

A block wider than a page is reduced to the width of the page in any case,
keeping its proportions, and its height gets smaller with it. So the rules
above count only the reduction beyond that: the height of the block is
taken as it is after it is fitted to the width. The block is then reduced
by one scale, the smaller of the two: to fit the space left and to fit the
width. When the scale for the width is the smaller one, the block ends
above the bottom of the page, and the content after it goes on in the rest
of the page as usual. A wide block that fits on its page after it is
fitted to the width is reduced only to the width, also in a document
shorter than a page and inside a block that fits as a whole
(`_fitWideAtomicElements`). Tests:
`test/end2end/5000_whole_blocks/5012_reduce_by_transform` and
`test/end2end/5000_whole_blocks/5013_sized`. Blocks with a set height that a page
cannot hold are tested in
`test/end2end/6000_extreme_geometry/6030_set_height_taller_than_page`.

The two conditions do different jobs. The 80% limit keeps a small block
from moving on and leaving a gap for the sake of a small reduction: an
image of 200px with 170px left near the bottom of a page is reduced a
little and stays. The half-page rule keeps a large block from leaving
half of a page empty. Once less than half of a page is left, the 80% limit
decides only for a block lower than about 5/8 of a page (0.5 / 0.8): a
taller block would need more reduction than that.

Each type of atomic element has its own parameters for these rules
(`_blockReductionParams` in `src/node/node.js`). Media and boxes use the
values above. An `unimplemented` element, such as a formula or a block that
must not be cut, and a `sized` block are
never reduced into the space left: they use only rule 3. A table kept
whole also has a limit of how much it may be reduced to fit a page and
stay readable (see [UNSUPPORTED.md](UNSUPPORTED.md)).

Whether a padding or border is too tall to share a page with the atomic
element next to it (see [OVERFLOW.md](OVERFLOW.md)) is asked by the
values for media, whatever the type of the element. So a moderate edge
shrinks the element together with it, and only a taller one is cut off.
A sized block of 420px under a padding of 200px on a page of 500px is
drawn about 290px high.

"Half of a page" is half of the full window the block would get on a new
page. For a table row this is the page without the signposts that a table
part shows above and below ("continued on the next page" and the like).

The rule applies in the main flow of the page and in table and grid rows,
so a block behaves the same inside and outside a table. The one exception
is a block that must keep its size and is taller than a page (see item 1
of "What users can change"). For the reader,
the content of a table cell is a flow like the main flow of the page.
The only difference is in how the page break is made: in the main flow the
library marks where the next page starts, and a row is cut into parts
across all its cells. A block in the middle of a cell, after some
paragraphs, is reduced by the same rule and then ends the part of the row,
and the content after it starts the next part. A block at the end of a
cell is reduced by the same rule too, and then the cell ends with it.
Each cell decides on its own blocks.
Tests: `test/end2end/2000_splitters/2345_table_grid_row_middle_block` and
`test/end2end/2000_splitters/2350_table_grid_row_end_block`.

In a table cell, the atomic elements are the same as in the main flow
(`getAtomicType`). Such an element is not split, even if it has children.
When the space left on a page is less than two lines of text, a table or
grid row is not cut there: its first piece would be a small part torn off
the row, read as cut off too early, even when the content of the cell
would allow it (a one-line paragraph before more text). Nothing is
reduced into that space for such a piece, not even an image. A row that
fits in that space whole is not torn, and it stays: for example a row of
an image that fits there reduced by the rules above
(`_fitRowWholeIntoSmallRoom`; tests 2170_table_no_hanging cases 09 and
13, 2270_grid_no_hanging cases 14 and 18).

## What users can change

These options build on the base rule. They do not replace it. Items 1
and 3 are done. The others are planned, and their names are not final.

1. **Do not reduce some blocks (done).** `data-no-scale-selectors` in the config
   (`noScaleSelectors`) lists selectors. Matching elements, and everything
   inside them, are not reduced to fit the space left on a page. Such a
   block moves to the next page and keeps its size there. It is reduced
   only to fit on a page, and that page is limited only by:
   - one element right before the block that must not be separated from
     it, such as a heading or a field label;
   - the frame of a table row the block is in;
   - another container the block is in, if that container can be cut
     between pages. The block then moves to the next page in its own piece
     of the container. A paragraph does not count: it is not cut into
     pieces that hold a block.

   A chain of elements that must not be separated (for example a title, a
   label and the block) breaks before its last link. The last link moves to
   the next page with the block, and the rest of the chain stays.
   A small reduction of a few pixels is allowed, so that a tiny difference
   does not leave an empty space on a page.

   In the main flow of the page this means the largest size the block can
   have. A block taller than a page also moves on and is reduced to fit
   the next page, even when it leaves most of the current page empty: the
   user asked for its size, and the empty space is the price of that.

   In table and grid rows the rule is softer, and this is the one place
   where a block in a row is placed differently from the main flow.
   A large image in a table that must not be reduced is not what a table
   is for, and the room of a row is bound by its part, the signposts and
   the other cells anyway. A block that fits a new part still moves on
   and keeps its size. A block that is reduced in any case, because it is
   taller than a new part, is reduced into the space left when that space
   is at least 3/4 of the room it would get there
   (`_reduceAnywayHereMinRoomShare` in `src/node/node.js`), so that it does
   not leave a page of the table almost empty. Its height counts after it
   is fitted to the width of the page. The same share decides for the last
   row of a table that does not fit on a new page together with the TFOOT
   (see `_keepTfootWithLastRow` in `src/node/elements/table.js`): that row
   is reduced in any case too.

   This works in the main flow of the page and in table and grid rows.
   Tests: `test/end2end/5000_whole_blocks/5008_no_scale` and
   `test/end2end/2000_splitters/2355_table_grid_row_no_scale`, and cases 05 and 08
   of `test/end2end/2000_splitters/2345_table_grid_row_middle_block` for a block in
   the middle of a cell.
2. **Do not reduce any media.** One option that makes every media block
   follow the path of item 1, without listing selectors. Then every image
   is shown at the largest size the page allows.
3. **Media and caption selectors (done).** Two options, which can be set
   separately. `data-media-selectors` (`mediaSelectors`) lists selectors
   of blocks to be treated as media, for the markup that the library does
   not recognize by itself, such as a chart drawn in a `div`. Such a block
   is not cut, and it is placed like an image, whatever it holds.
   `data-caption-selectors` (`captionSelectors`) lists selectors of
   captions, for markup without the tags of a figure, such as `div.figure`
   with `p.caption` made by older versions of docutils and Sphinx.
   A caption takes effect only right before or right after a media block:
   then the two are placed as one block, like a figure with its caption,
   and only the image is reduced. When the block that holds them has other
   content too, the two are wrapped in a block of their own
   (`groupCaptionsWithMedia`). A caption anywhere else is ordinary text.
   Tests: `test/end2end/5000_whole_blocks/5014_media_config`.
4. **A media library at the end of the document.** Media is taken out of
   the flow. In its place stays a small preview, possibly with a caption,
   that links to the full copy. The full copies go to the end of the
   document, one per page, each taking the whole page.
5. **A full-size media library.** Like item 4, but each image is printed
   at a set size in millimeters or pixels (with conversion between units),
   and an image larger than a sheet is cut across as many sheets as it
   needs. This is not planned for now. It is listed to show where the code
   may go.

Items 4 and 5 change the document before pagination: the flow then holds
only small previews, and the library pages are added at the end. Items 1,
2 and 3 change the decisions made during pagination.

## How the code is organized

One function decides whether a block that cannot be split is reduced
into the space left or moved on: `canReduceBlockIntoSpace` in
`src/node/modules/media.js`. The main flow of the page
(`src/pages/pages.js`) and the slicer of table and grid rows
(`getSplitPointsPerCells` and `planMiddleBlockReduction` in
`src/node/modules/slicers.js`) use it. It
takes the kind of block, with its parameters (`_blockReductionParams` in
`src/node/node.js`), and applies the no-scale rule.

Where a block that must keep its size moves to is found by
`findNoScalePageStart` in the main flow, and by the steps for rows after
no-hanging rows in the table and grid splitters
(`src/node/elements/rowSplitter.js`, see [KEEP_TOGETHER.md](KEEP_TOGETHER.md)).

Some reductions are not decided by the policy:

- a block or row taller than a full page is reduced to fit the page, since
  there is no larger room;
- small corrections of a few pixels, when a table part and its signpost
  are a little taller than planned;
- a safety net, not a rule: when a part of a table or grid row overflows
  its page after it has been cut, because of an error in the measurements,
  its content is reduced to fit (`scaleCellsToHeight`). When the
  measurements are right, this does not happen.

For tables and grids, the decision needs the splitting to be done in
stages, so that the page is changed only after the decision is made.
See [developer/ROW_SPLITTING.md](developer/ROW_SPLITTING.md).
