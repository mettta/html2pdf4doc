# Cases that are not supported yet

Some kinds of content cannot be laid out on pages yet. The library does
not stop on them. It replaces the element of such a case with a short note
that says what is not supported, writes a warning to the browser console,
and lays out the rest of the document as usual. The reader sees that
something is missing and why, instead of a broken or empty document.

The list of cases in the code is in `src/node/modules/unsupported.js`.
When a case becomes supported, it is removed from that list and from this
document, and its tests are changed to check the real layout.

## A long table inside a table cell

A table inside a `td` or `th` of another table is not split between pages.

- A nested table that fits on a page, if needed reduced no more than its
  text stays readable, is kept. For now this limit is 80% of its height.
  The table is placed whole, as an element that the library cannot split
  yet (`unimplemented`, see [MEDIA_POLICY.md](MEDIA_POLICY.md)): it moves
  to the next page with its row, and it is reduced only when it is taller
  than the part of the row it gets there.
- A longer nested table, one that would need more reduction to fit on a
  page, is replaced with the note "A long table inside a table cell is not
  supported yet."

The limit is checked against the height of a page, not the exact space of
the cell, so a nested table close to the limit may be reduced a little more
than 80%.

To check: the half-page rule applies to nested tables as it does to images,
and it may reduce a table into half of a page, below the limit of
readability. This needs checking on real tables; if the text becomes hard
to read, the rule will be limited for tables.

Why longer tables are not supported: the reason is in the code, not in
the layout. To split a row across pages, the library splits the content
of each cell, and a nested table in a cell is split by the usual table
splitter. All tables are split by one object, and it keeps the state of
the current split in its own fields. When the outer table is being split
and the nested table is split in the middle of it, the nested split
overwrites the state of the outer one, and the outer split fails.
To support longer nested tables, the splitter must keep the state of each
split separately.

A table inside a grid cell does not have this reason: a grid is split by
another object, so the table is the only table being split, and it is
split with the grid row it stands in (case 06 of 2140_table_nested).

A grid inside a table cell is split with the table row it stands in, in
the same way (case 02 of 2370_table_grid_nested_split).

The note that the reader sees only says that the case is not supported
yet; the reason above is for the developers.

Tests: `test/end2end/2000_splitters/2140_table_nested`.

## A long grid inside a grid

A grid inside a cell of another grid, at any depth (for example in a table
in a grid cell), is not split, for the same reason as a table in a table
cell: all grids are split by one object, which keeps the state of the
current split. The same rule applies: a short inner grid is kept whole and
placed like an image, and a longer one is replaced with the note "A long
grid inside a grid is not supported yet." A grid is found by its style,
not by a selector, so the inner grids are looked for only when the outer
grid is split (`handleNestedGrids` in unsupported.js).

Tests: `test/end2end/2000_splitters/2370_table_grid_nested_split`, cases 08-10.

## A cell that is itself a table or a grid

An item of a grid may be a table or a grid itself, not a block that holds
one. Such a cell is not split. When the row of the grid is cut, it is cut
by its other cells, and this cell is laid out as one block: it stays whole
in the first piece of the row when it fits there, otherwise the row starts
a new part, and the cell is reduced to fit the page if it is still taller.
Unlike an image, it is not reduced into the rest of the page it starts on.
The user is told about it in the layout issues (`unsupportedCellLayout`).

Why it is not split: a table or a grid is split by a splitter that makes
its parts next to it, in its parent. For an element inside a cell this
works, as the parts stay in the cell. When the cell itself is split this
way, its parts go into the row, out of the cell that the cut of the row
works with, and the cut fails. To split such a cell, the cut of a row has
to take the parts of the cell as its pieces.

Tests: `test/end2end/2000_splitters/2370_table_grid_nested_split`, cases 05-07.

## A page break inside a row of a table or a grid

A forced page break, or a page break asked before or after an element
(`data-forced-page-break-selectors`, `data-page-break-before-selectors`,
`data-page-break-after-selectors`), is not followed inside a row of a table
or a grid: in a cell of a table or in an item of a grid. The row is laid
out as if the break were not there, and the user is told about it in the
layout issues (`pageBreakInRowIgnored`). A break before the first element
of a table or a grid is the break before the whole element: it is not
inside a row, and it is followed. A break before the first element of
a row that is not the first, or after the last element of a row that is
not the last, falls between two rows inside the table or the grid: it is
not followed either.

Why: a forced page break is a break of the flow of the page, not a break of
a structure of several columns. A row is cut in all its columns at once, and
a break in one column has no place in the others, while the breaks in
several columns may not match. So the meaning of the break is lost in a row,
and a cut of a row that agrees with all the breaks of its columns would need
too much complexity.

How the page breaks asked by the user are placed: [PAGE_BREAKS.md](PAGE_BREAKS.md).

Tests: `test/end2end/2000_splitters/2375_table_grid_page_break_in_row`.

## A grid whose layout is not supported

A grid is split between its rows, and the rows are found by the places of
its cells. Some layouts cannot be split this way yet: a grid with an empty
row track between its cells (no cell stands in it), and the layouts that
the check of the grid finds unsafe (`_scanGridLayout` in grid.js): cells
that flow by columns or fill the holes of the grid (`grid-auto-flow:
column` or `dense`), named areas (`grid-template-areas`), named lines,
subgrid, and rows with set heights (`grid-template-rows`). Such a grid is
not split. It is laid out as one block: it moves to the next page,
or it is reduced to fit the page, as an image is. A tall grid may become
small, but nothing of it goes past the bottom of a page. The user is told
about it in the layout issues, on the page of the grid
(`unsupportedGridLayout`).

When a grid with an empty row track is split, the empty track will be
split as an empty row.

Rows with set heights. Each part of a split grid is a copy of the grid
with the same styles, so each part would get all the row tracks of the
grid: a grid of 20 rows of 40px would give parts of 800px, past the bottom
of their pages. A cell across such tracks is not helped by its reduction
either: the tracks keep their height. The check reads the value of
`grid-template-rows` as the styles set it, not as the layout made it (the
layout gives every track in pixels, also the rows made for the cells). A
row has a set height when its size has a length in pixels (em and other
units of length come in pixels), also as the least size of `minmax()`.
Rows of `auto`, `fr` and percents are sized by their content in a grid
without a set height, and such a grid is split as usual.
To split such a grid later: give each part only the tracks of its own
rows (its template of rows made from the heights of those tracks), and
reduce as one block a part whose row is taller than a page. The part is
reduced, not the cell: the tracks get smaller together with the part, and
the heights the user set are not removed.

Tests: `test/end2end/2000_splitters/2200_grid_base`, cases F1-F6.

## An element that cannot be reduced

An element that is not cut is reduced with a CSS transform, in a wrapper
of the reduced height (see [MEDIA_POLICY.md](MEDIA_POLICY.md)). If the
wrapper still takes more height in the layout than it was given, the
element would make the page overflow. Such an element is replaced with the
note "An element that cannot be reduced to fit the page is not supported
yet.", and the wrapper takes the height of the note.

This is found during the layout, after the reduction, not before it as for
a long table (`replaceUnreducedElement` in
`src/node/modules/unsupported.js`). No document is known to do this yet:
the check is there so that such a case is seen when it comes.

## A wrapper whose padding or border is taller than a page

A wrapper whose padding or border is taller than the room of a page, with
content in it, cannot be laid out by its children: a page break is
inserted before a child, and the padding or the border above the first
child, or below the last one, stays in one piece that does not fit on a
page. The pages after it go wrong, and the printer adds pages.

Such a padding or border, also of several wrappers in a row, is usually cut
off into a piece of its own (see "An edge that is too tall" in
[OVERFLOW.md](OVERFLOW.md)). The rest of this section is about the two cases
where it is not: an edge that the cut cannot remove, and two edges that are
too tall around content that cannot be split.

What the library does: such a wrapper is placed as one piece that cannot be
split. It moves to a new page and is reduced as a whole, with its content,
to fit it, whatever the content is. The user is told about the problem,
with the number of the page, in a note (`oversizedEdgeMitigated`): the
pages are right, and only the content of the block may be hard to read. The wrapper is
found before it is split by its children: its padding and border above its
first child, or below its last child, do not fit in a page (`hasEdgeTallerThan` in
`src/node/modules/media.js`, used in `_parseNode` in
`src/pages/pages.js`). Tests: `test/end2end/6000_extreme_geometry/6010_edge_taller_than_page`.

Why: the whole document comes first. The pages must be split correctly,
and their numbers must be right. An element whose sizes do not fit the
format of the paper is transformed so that it stays whole and keeps its
proportions, and it is put on a page of its own. Its content may become
hard to read: this is the price, and for this case there is no other way
that keeps the document whole. Probes: the wrappers with a top padding,
a bottom padding and a top border taller than a page (see
[OVERFLOW.md](OVERFLOW.md)).

## A shadow host with a closed shadow root

A shadow host draws its shadow tree, not its children: the children are
drawn only through a slot, and a child that no slot takes is not drawn at
all. An open shadow root is seen from the document (`element.shadowRoot`),
and its host is placed whole and reduced when needed (see
[MEDIA_POLICY.md](MEDIA_POLICY.md)). A long text in its slot is reduced to
one page by decision, it is not a case to support.

A closed shadow root cannot be seen from the document. The library takes
its host for an ordinary element and lays it out by its children, but what
is drawn is the shadow tree. The pages may then be wrong in ways that are
not known yet: the children that the layout measures and moves may be
drawn in another order, inside a frame, or not drawn at all. To do: find
what the library sees of such a host and what it does with it, then find
the host by what is drawn and place it whole, as an open one. Tests: none
yet. `TODO(closed-shadow-root)` in the code.
