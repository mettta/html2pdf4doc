# Tests of the elements that are split between pages

Each folder is a group of tests of one property. The name of a group says
which element it is about and what it checks: the number, the element,
then `base` or the property, such as `2120_table_tfoot`.

The numbers go in blocks, one block for each element, with free numbers
between the groups, so that a new group can be put next to the groups it
belongs with:

| Numbers | Element | Groups |
|---|---|---|
| 2030-2059 | text, lists, PRE | the lines of paragraphs, lists, code blocks |
| 2100-2199 | TABLE | `2100_table_base`, then THEAD, TFOOT, ROWSPAN, nested tables, the rules that only a table has for a cut row |
| 2200-2299 | GRID | `2200_grid_base`, then the row gap, the edges, the cells, spans, no-hanging rows |
| 2300-2399 | rows of tables and grids | `table_grid_*` |
| 2400-2499 | other blocks | `2400_block_moves_with_title` |

## The base groups

`2100_table_base` and `2200_grid_base` check the basic split of the
element on rows of one line with a set height, so the room of each part
is plain arithmetic: where the element starts, how it is split between
its rows, what each part holds besides the rows, the rules of CSS that
change the room of a part. The other groups of the block check one
harder property each, with the content it needs.

## Why the rows of tables and grids share a block

A table and a grid are split by the same code: both are a `RowSplitter`
(src/node/elements/rowSplitter.js), and a row of either is cut by the
content of its cells with the same slicers (getSplitPointsPerCells,
markSliceCutsInRows, canReduceBlockIntoSpace in src/node/modules). What
differs is what stands around the rows: the signposts, THEAD, TFOOT and
CAPTION of a table, the row gap and the cell margins of a grid. These are
checked in the TABLE and GRID blocks.

The groups `table_grid_*` check the shared code: how a row is cut, how a
block in a cell is moved or reduced, what the edges look like at a cut.
Most of them have a case with a table and the same case with a grid, so
that a change of the shared code that breaks only one of them is seen.

## Fixtures

Many groups have fixtures written by a generator (see
test/end2end/generators/README.md). Such a fixture says so at its top and
has a grey page background.
