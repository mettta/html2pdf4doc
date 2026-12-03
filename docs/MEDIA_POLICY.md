# How media is placed on pages

This document describes how the library treats images and other blocks
that cannot be split, what users will be able to change about it, and how
the code is meant to be organized for that. Some parts are done, some are
planned. Each part says which.

## What counts as media

A block that cannot be split is treated like an illustration. This covers:

- images and other replaced elements (`img`, `svg`, `canvas`, `video` and so on);
- blocks with a set height, which the layout treats like an image;
- any other block that the splitter cannot cut, found by its geometry.

The library does not cut such a block between pages. It can only move it
or reduce it. Reducing means scaling the block down (for an image, by
changing its size; for other blocks, by a CSS transform).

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

"Half of a page" is half of the full window the block would get on a new
page. For a table row this is the page without the signposts that a table
part shows above and below ("continued on the next page" and the like).

The rule applies in the main flow of the page and in table and grid rows,
so a block behaves the same inside and outside a table.

## What users will be able to change (planned)

These options build on the base rule. They do not replace it. Names are
not final, except `noScaleSelectors`.

1. **Do not reduce some blocks.** `data-no-scale-selectors` in the config
   (`noScaleSelectors`) lists selectors. Matching elements, and everything
   inside them, are not reduced to fit the space left on a page. Such a
   block gets the best window it can: a full page, limited only by what
   must stay with it on the same page, such as a heading before it.
   It is reduced only if it does not fit even there.
   Each place in the code that reduces blocks will be reviewed with
   examples before this option is added, because the right behavior is
   not the same everywhere.
2. **Do not reduce any media.** One option that makes every media block
   follow the path of item 1, without listing selectors. Then every image
   is shown at the largest size the page allows.
3. **A media library at the end of the document.** Media is taken out of
   the flow. In its place stays a small preview, possibly with a caption,
   that links to the full copy. The full copies go to the end of the
   document, one per page, each taking the whole page.
4. **A full-size media library.** Like item 3, but each image is printed
   at a set size in millimeters or pixels (with conversion between units),
   and an image larger than a sheet is cut across as many sheets as it
   needs. This is not planned for now. It is listed to show where the code
   may go.

Items 3 and 4 change the document before pagination: the flow then holds
only small previews, and the library pages are added at the end. Items 1
and 2 change the decisions made during pagination.

## How the code is meant to be organized

Today the decision "reduce or move" is made in several places:

- the main flow of the page: images, and blocks with a set height
  (`src/pages/pages.js`);
- the first part of a table or grid row (`getSplitPointsPerCells` in
  `src/node/modules/slicers.js`);
- the grid steps for rows that must not be left alone at the bottom of a
  page (`src/node/elements/grid.js`);
- the handling of table rows that do not fit
  (`src/node/modules/pagination/`).

To let the user options above work everywhere in the same way, the
decision should be made in one place, by one policy. Given a block, the
space left, and the full window it would get on a new page, the policy
answers: reduce it to a given height here, or move it on (and how much to
reduce it there).

For tables and grids this goes together with splitting the work into
three stages:

1. **Plan.** Measure the rows and find where they can be cut, and which
   blocks would need reducing and to what height. Do not change the page.
2. **Decide.** The level that knows the whole situation (the row, the
   rows that must stay with it, the whole table) decides what happens,
   using the media policy.
3. **Apply.** Reduce the blocks and cut the rows once, after the decision
   is final.

Today measuring and changing the page are mixed: a block is reduced while
the row is being measured, before it is known whether the row stays on
the page. Splitting the stages removes that, and gives the media policy a
clear place to work.
