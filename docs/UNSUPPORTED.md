# Cases that are not supported yet

Some kinds of content cannot be laid out on pages yet. The library does
not stop on them. It replaces the element of such a case with a short note
that says what is not supported, writes a warning to the browser console,
and lays out the rest of the document as usual. The reader sees that
something is missing and why, instead of a broken or empty document.

The list of cases in the code is in `src/node/modules/unsupported.js`.
When a case becomes supported, it is removed from that list and from this
document, and its tests are changed to check the real layout.

## A table inside a table cell

A `table` anywhere inside a `td` or `th` of another table is replaced with
the note "A table inside a table cell is not supported yet."

This happens even when the outer table fits on one page and would not need
to be split. The result does not depend on where the table falls on the
page.

Why it is not supported: to split a row across pages, the library splits
the content of each cell, and a nested table would have to be split
together with the row it is in. This is not implemented. Splitting the
outer table and the nested one at the same time also breaks the outer
split.

A table inside a grid, or a grid inside a table, is supported.

Tests: `test/end2end/2000_splitters/2085_table_nested`.
