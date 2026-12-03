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
  The table is treated like an image: a block that cannot be split. It
  moves to the next page with its row, or is reduced to fit, by the same
  rules as images (see [MEDIA_POLICY.md](MEDIA_POLICY.md)), with its own
  parameters.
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

Why longer tables are not supported: to split a row across pages, the
library splits the content of each cell, and a nested table would have to
be split together with the row it is in. This is not implemented.
Splitting the outer table and the nested one at the same time also breaks
the outer split, because both are split by the same object, which keeps
the state of a split.

A table inside a grid, or a grid inside a table, is supported.

Tests: `test/end2end/2000_splitters/2085_table_nested`.
