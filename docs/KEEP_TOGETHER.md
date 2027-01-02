# Content that stays together

A user can ask the library to keep content together across a page break
with two selectors:

- `data-no-hanging-selectors`: the element must not stay alone at the
  bottom of a page. It introduces what follows it, such as a heading or
  the label of a field, and must not be separated from it. The headings
  H1-H6 are no-hanging by default.
- `data-no-break-selectors`: the element must not be cut between pages.
  How it is reduced depends on the type of the block (see
  [MEDIA_POLICY.md](MEDIA_POLICY.md)): a block with no type of its own
  moves to the next page whole, and it is reduced only when it is taller
  than a page. An image listed here is still placed as an image.

A no-break block in a cell of a table or in an item of a grid keeps its row
whole (see below). The library uses the same mark for what it cannot cut,
and both are treated the same way.

This note says how the two selectors work in the flow of the page and in the
rows of tables and grids, and why.

## No-hanging in the flow of the page

"Must not be the last element on a page" is only the means: the purpose is
to keep the element with the content after it. When the rule cannot be
kept in full, it is broken as close to its purpose as possible. If a chain
of no-hanging elements cannot go to the next page whole with the content
after it, the break goes above the last element of the chain: the one that
introduces the content stays with it.

An element that ends its parent (its last child, through several levels)
passes the mark to the outermost such parent, so that the parent is not
left at the end of a page either.

Whether an element is no-hanging does not change how it may be cut. A
block that is placed whole, such as an image, and that could be reduced to
stay at the bottom of a page, moves on instead when it is no-hanging, so
that the content after it follows it. On the new page it is reduced, if
needed, to leave room for the start of that content, by the same rules as
any reduction. It is reduced where it is only when on the new page it would
be the last element too: the start of the content does not fit even under
the reduced element.

A TFOOT is not a row of the body of a table and is never cut.

A page break asked by the user does not take the no-hanging rule into
account (see [PAGE_BREAKS.md](PAGE_BREAKS.md)).

### Which parent gets the mark

An element that ends its parent makes the parent no-hanging too, so that the
parent is not left at the bottom of a page: a section that ends with a
heading. Two things stop this:

- text follows the element inside the parent: what it introduces is there;
- the element is inline and other text or elements are in the parent too.
  A bold label or a bold word does not make its paragraph no-hanging. A bold
  title that is the whole paragraph does.

This holds also when a broad selector such as `b` puts the mark on elements
that are not titles.

A table cell is an exception: an element that ends a cell marks the cell, also
when text stands before it. The next row of the table follows it. So a table
that ends with such a phrase moves with the block after it.

### A no-hanging element inside a paragraph

A page does not end right after a no-hanging element:

- A paragraph is not cut after the line on which the element ends, when the
  element takes that line to its end. When it ends in the middle of a line,
  the text after it is on the same line already.
- A paragraph that ends with an inline no-hanging element, after other text,
  sends its last lines on together with the content after it. A paragraph
  too short to be cut moves whole.

## No-hanging rows of tables and grids

A row that does not fit on the page and whose row above is no-hanging is
placed by the same steps in a table and in a grid:

1. The start of the row fits on the page: the row is cut as usual, and the
   no-hanging row is not separated from it.
2. Otherwise the chain of no-hanging rows above it moves to the next page
   with the row.
3. When the chain cannot move whole (the table or the grid already starts
   at the top of the page, so on the next page it would meet the same
   situation), the chain breaks above its last row, which goes on with
   the row it introduces.
4. When a single no-hanging row starts the page and the row after it does
   not fit under it even with the usual reduction, an image or another
   block that cannot be cut at the start of that row is reduced more than
   usual, with a warning. If that does
   not help, the no-hanging row may stay alone, with a warning.

Steps 2 and 3 move no-hanging rows only when this keeps the last of them
from staying alone. Sometimes it would stay alone anyway: even at the top
of the next page, the row after it would not start under it (step 4 would
fail there). For example, a very tall title leaves less than two lines
under it on any page. Then moving it gives nothing and costs room: the
page it leaves would end with an empty space, and the document would take
one more page. In this case the no-hanging rows do not move. They are laid
out as usual rows, the row after them goes on as usual, and the user is
warned that the no-hanging row may stay alone. The usual layout is often
the better one: the no-hanging row stays on its page, where it fits.

When the first row of a table or a grid is no-hanging and the row after
it moves on, the whole table or grid moves to the next page, if it starts
below the top of its page.

What makes a row no-hanging is different in a table and in a grid.

**A table.** A TR is no-hanging when it is marked itself, or when any of
its cells is. The structure of a table is fixed: a TR is always one row,
and the CSS of the page cannot lay out its cells in another way. All the
cells of a TR stand side by side, so for each of them the TR is the block
above and below it on the page. The rule looks at the places of the
blocks on the page, not at the tree of the HTML, so a mark on any cell is
a mark on its row.

**A grid.** A row of a grid is not an element: it is a set of items that
the CSS of the page puts side by side, and another style can lay out the
same markup in another way. A row is no-hanging only when all its items
are. In a table and in a grid, a cell that ends with an inline no-hanging
phrase counts as marked: the next row follows that phrase. For example, a table-like view (as in StrictDoc) turns a block that
was a whole line into a label, a key next to its field in the same row.
The mark of the key still asks to keep it with what follows, and what
follows is its field, in the same row. If one marked item made the whole
row no-hanging, the row with the field would be kept with the next row,
which the author did not ask for. The library does not control the CSS,
so it does not guess which item is the key: a marked item next to an empty
one does not make the row no-hanging either.

Tests: `test/end2end/2000_splitters/2170_table_no_hanging`,
`test/end2end/2000_splitters/2270_grid_no_hanging`.
Code: `_placeRowAfterNoHangingRows` in `src/node/elements/rowSplitter.js`,
`_isRowNoHanging` in `table.js` and `grid.js`.

## No-break rows of tables and grids

**A cell** of a table or an item of a grid with the no-break mark is one
block that the row cannot be cut through, so the row is kept whole with
it: it moves to the next page, and it is reduced only when it is taller
than a page.

**A TR** with the no-break mark is kept whole in the same way, as the rows
of a ROWSPAN group are. It is not cut for the TFOOT either: when the TFOOT
does not fit under it, the row moves to the next page with the TFOOT.

**A row of a grid** has no element of its own to mark. The mark on its
items works as for a table cell.

Tests: `test/end2end/2000_splitters/2175_table_no_break`.
Code: `_isRowNoBreak` in `src/node/elements/table.js`.
