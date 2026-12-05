# How media is placed on pages

This document describes how the library treats images and other blocks
that cannot be split, what users will be able to change about it, and how
the code is meant to be organized for that. Some parts are done, some are
planned. Each part says which.

## What counts as media

The library lays out any HTML, so it recognizes media by the content and
the geometry of a block. Selectors in the config are an extra option for
the cases where this is not enough, not the main way.

The library does not cut media between pages. It can only move it or
reduce it. Reducing means scaling the block down (for an image, by
changing its size; for other blocks, by a CSS transform).

A block is treated like an illustration when:

- it is an image or another replaced element (`img`, `svg`, `canvas`,
  `video`, `iframe`, `object` and so on), alone in its wrappers (done).
  Icons and buttons are images or `svg` too: they are small and never
  need to be split.
  An inline `svg` that stands on its own (a block, or the only content of
  its parent) is wrapped in a plain block before the layout, so that it can
  be measured (an `svg` element has no layout offsets), and is placed like
  an image. It is reduced with a CSS transform, so an `svg` without
  a `viewBox` is scaled, not cut (done: `wrapStandaloneSvgs`; tests in
  `test/end2end/5000_media/5009_inline_svg`). An `svg` inside a line of
  text, such as an icon, is left as it is.
- it is a box of a set size: its height is set in the `style` attribute
  or by a stylesheet, as for the place of a chart or of a diagram. The
  author made a box of this size, so it is printed as it is, with whatever
  is drawn in it, even past its edges, and it is scaled as a whole, with a
  CSS transform, to fit the page (done: `hasSetHeight`). Only a height
  that describes the block in the document counts: a length in absolute
  units (px, cm, mm, pt...) or in units of the font (em, rem, lh...).
  A height in percents or in units of the screen (`100%`, `100vh`) makes
  a block fill a screen or a frame of a site layout and says nothing about
  the printed document; a keyword (`fit-content`, `min-content`) follows
  the content; a minimum height does not count. Such blocks are laid out
  by their content. Tables and grids are cut by their own rules.
  The height from a stylesheet is read with `computedStyleMap()`; a browser
  without it (Firefox) checks only the `style` attribute. To do: the
  browser gives a height in units of the screen from a stylesheet only in
  pixels, so such a block still counts as a box. To do: a box wider than
  the page is to be fitted to its width too.
- it is a figure with its caption: a `figure` that holds one block
  treated like an image and a `figcaption` right before or after it. It
  is one picture with a caption, and it is placed as one block, so the
  caption stays with the picture (done: `isMediaWithCaption`). This is the
  HTML standard, and docutils and Sphinx make this markup from an RST
  figure. A caption is known only by its tag, not by its length: in RST a
  caption can hold a legend of several paragraphs. A short text next to an
  image in an ordinary block is not a caption, since such markup is common
  in documents: that block is laid out as usual. To do: a figure with
  several images and one caption.
- Content out of the flow (absolutely positioned elements) is skipped:
  where it is drawn is up to the author. A block in the flow that holds
  such layers, as many charts do, takes space only through the height set
  for it, so it is a box with a set height (see above).

Each of the "to do" kinds must be recognized precisely, by the content
and the geometry, with tests for each, so that ordinary content is not
taken for media by mistake. Tests of the kinds that are done:
`test/end2end/5000_media/5010_media_recognition`, and in table cells
`test/end2end/2000_splitters/2091_row_block_types`.

Other content that cannot be split is not media:

- Text that cannot be split: a short paragraph that is kept in one piece,
  a text block marked as not to be split. To stay readable, it is never
  reduced into the space left on a page: it moves to the next page. Only
  when it is taller than that whole page, or that whole part of a table
  row, is it reduced to fit it, since there is no larger room for it.
  A very long text marked as not to be split is the author's choice.
  (Done, in the main flow of the page and in table and grid cells:
  `isWholeTextBlock` and the `text` kind in `_blockReductionParams`.
  A whole text block is fitted in the main flow only when the next
  element is below it; items side by side, such as grid items that are
  not split, move as they are.)
  The lines of a paragraph that is cut between pages are not such blocks.
  The library groups them (the first and the last lines are kept together)
  only to cut the paragraph well. These groups are never reduced: they
  move to the next page. The same holds for other pieces made by cutting
  an element: the lines of a `pre`, the parts of a grid row (the
  `cutPiece` mark).
- Formulas (MathJax, KaTeX, MathML) are text, not media. A formula is not
  cut, and a formula on its own line is placed whole by the rules for
  text above: moved on, and fitted to the next page only if it is taller
  than that page. An SVG that draws a MathJax formula is part of
  the formula, not a picture. A MathML formula on its own line is wrapped
  in a block before the layout, since a MathML element, like an SVG one,
  has no layout offsets. A formula inside a line of text is part of the
  line (done: `isFormula`, `wrapBlockMathFormulas`; tests in
  `test/end2end/5000_media/5011_formulas`). Temporary: formulas are found
  by the outer elements these libraries make (`mjx-container`,
  `.katex-display`, `.katex`, `math`).
- A table that is not cut into rows but kept whole (`unsplitTable` in
  `_blockReductionParams`): a short table inside a table cell, or a table
  marked as not to be split. Its text must stay readable, like the text
  above, so it follows the same rule: it is never reduced into the space
  left, it moves on (done in table and grid cells, and in the main flow
  of the page). The parts of a table
  that the library cut are not such tables.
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

The two conditions do different jobs. The 80% limit keeps a small block
from moving on and leaving a gap for the sake of a small reduction: an
image of 200px with 170px left near the bottom of a page is reduced a
little and stays. The half-page rule keeps a large block from leaving
half of a page empty. Once less than half of a page is left, the 80% limit
decides only for a block lower than about 5/8 of a page (0.5 / 0.8): a
taller block would need more reduction than that.

Each kind of block has its own parameters for these rules
(`_blockReductionParams` in `src/node/node.js`). Images and other media
use the values above. A table that is not cut into rows but kept whole
(`unsplitTable`), such as a short table inside a table cell, and a text
kept in one piece (`text`) are never reduced into the space left: they
use only rule 3. A table kept whole also has a limit of how much it may
be reduced to fit a page and stay readable (see
[UNSUPPORTED.md](UNSUPPORTED.md)).

"Half of a page" is half of the full window the block would get on a new
page. For a table row this is the page without the signposts that a table
part shows above and below ("continued on the next page" and the like).

The rule applies in the main flow of the page and in table and grid rows,
so a block behaves the same inside and outside a table. For the reader,
the content of a table cell is a flow like the main flow of the page.
The only difference is in how the page break is made: in the main flow the
library marks where the next page starts, and a row is cut into parts
across all its cells. A block in the middle of a cell, after some
paragraphs, is reduced by the same rule and then ends the part of the row,
and the content after it starts the next part. A block at the end of a
cell is reduced by the same rule too, and then the cell ends with it.
Each cell decides on its own blocks.
Tests: `test/end2end/2000_splitters/2088_row_middle_block` and
`test/end2end/2000_splitters/2089_row_end_block`.

In a table cell, the blocks recognized as media today
(`isMediaLikeBlock` in `src/node/modules/media.js`) are: an image or other
replaced element alone in its wrappers, a block with a height set by CSS,
a figure with its caption, and a short table inside a table cell. Such a
block is not split, even if it has children. See "What counts as media" for the kinds that
are still to be recognized.

## What users can change

These options build on the base rule. They do not replace it. Item 1 is
done. The others are planned, and their names are not final.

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

   This works in the main flow of the page and in table and grid rows.
   Tests: `test/end2end/5000_media/5008_no_scale` and
   `test/end2end/2000_splitters/2087_row_no_scale`, and cases 05 and 08
   of `test/end2end/2000_splitters/2088_row_middle_block` for a block in
   the middle of a cell.
2. **Do not reduce any media.** One option that makes every media block
   follow the path of item 1, without listing selectors. Then every image
   is shown at the largest size the page allows.
3. **Media and caption selectors.** Two options, which can be set
   separately. One lists selectors of blocks to be treated as media, for
   the markup that the library does not recognize by itself. The other
   lists selectors of captions, for markup without the tags of a figure,
   such as `div.figure` with `p.caption` made by older versions of docutils
   and Sphinx. A caption takes effect only right before or right after a
   media block: then the two are placed as one block.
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
no-hanging rows in the grid splitter (`src/node/elements/grid.js`).

Some reductions are not decided by the policy:

- the grid may reduce a whole row of text under no-hanging rows, within
  the same 80% limit (`_getGridRowReductionRatio`); this is skipped for
  a row with a block that must keep its size;
- a block or row taller than a full page is reduced to fit the page, since
  there is no larger room;
- small corrections of a few pixels, when a table part and its signpost
  are a little taller than planned.

For tables and grids, the decision needs the splitting to be done in
stages, so that the page is changed only after the decision is made.
See [developer/ROW_SPLITTING.md](developer/ROW_SPLITTING.md).
