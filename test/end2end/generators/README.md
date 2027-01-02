# Generators of end2end fixtures

Each script here writes the HTML fixtures of one end2end test group. The
fixtures are ordinary HTML files kept in git next to their `test_case.py`.
They can be opened in a browser without the tests, like any other fixture.
A generator is needed only to change the cases or to add new ones.

## Why the fixtures are generated

Most cases of a group differ by a few numbers: the height of a pusher, a
row, a gap. The point of a case is often an exact edge, such as "the last
row fits exactly" and "the last row is 1px too tall". A generator keeps
that arithmetic in one place and writes the same structure into every
case, so a case cannot drift by a pixel from what its description says,
and a change to the common part goes to all cases at once.

## What a generator holds

- At the top, a description of the group: what property the cases check
  and how the fixtures are built (for example, lines of 20px, no padding).
- A table of cases. Each case has a title, a description, and the numbers
  or markup that make it. The description says what the case checks, how
  its sizes are chosen, and what is expected. The generator writes it into
  the comment at the top of the fixture, so the fixture explains itself.
- The common head and tail of the HTML: the mark that the file is
  generated, the page size of the print, the stylesheet, the bundle, and
  a grey page background (#efeded), so that a generated fixture is told
  from one written by hand at a glance.

The tests themselves, with their own descriptions, are in `test_case.py`
of the group and are written by hand.

## How to use

Run a generator with Python 3 from any folder:

    python3 -I test/end2end/generators/gen_grid_span_rows.py

It finds the repository from its own place and overwrites the fixtures of
its group. Then look at `git diff` of the group: only the cases you meant
to change must differ.

Some generators also have a scan mode. It writes one case with a given
number, such as the height of a pusher, to a file of your choice. It is
used to find the range of numbers where a case shows its property. The
usage line at the top of such a generator describes it.

## How to keep them in order

- Change a case in its generator and run it. Do not edit a generated
  fixture by hand: the next run of the generator would undo the edit.
- If a fixture had to be edited by hand, put the same change into the
  generator, run it, and check that `git diff` shows nothing.
- A new case gets a description that a reader understands without the
  code: what it checks, why the sizes are what they are, what is expected.
  An element that is odd on purpose (a tiny TFOOT, a pusher of 237px) says
  why it is so.
- A new test must fail when the property it checks is broken. Check this
  once on a build where the code is broken on purpose.
- The parts of the HTML that several generators share are in
  `common.py`: the head of every fixture with the mark that it is
  generated, the rule for the body, and the whole page of the groups that
  are built on the same page (2120 and 2130; 2335 and 2345). A
  generator takes them from there by import, never from the source or the
  fixtures of another generator. After a change to `common.py`, run every
  generator that imports it and check `git diff`.

## Generators and their groups

| Generator | Group |
|---|---|
| gen_table_grid_row_middle_block.py | 2000_splitters/2345_table_grid_row_middle_block |
| gen_table_grid_row_end_block.py | 2000_splitters/2350_table_grid_row_end_block |
| gen_table_grid_row_block_matrix.py | 2000_splitters/2360_table_grid_row_block_matrix |
| gen_table_grid_row_block_types.py | 2000_splitters/2365_table_grid_row_block_types |
| gen_table_grid_row_cut_edges.py | 2000_splitters/2335_table_grid_row_cut_edges |
| gen_block_moves_with_title.py | 2000_splitters/2400_block_moves_with_title |
| gen_grid_row_window.py | 2000_splitters/2230_grid_row_window |
| gen_grid_base.py | 2000_splitters/2200_grid_base |
| gen_grid_cell_margins.py | 2000_splitters/2240_grid_cell_margins |
| gen_table_tfoot.py | 2000_splitters/2120_table_tfoot |
| gen_table_rowspan_groups.py | 2000_splitters/2130_table_rowspan_groups |
| gen_table_grid_row_part_room.py | 2000_splitters/2300_table_grid_row_part_room |
| gen_grid_row_gap_at_cut.py | 2000_splitters/2210_grid_row_gap_at_cut |
| gen_grid_row_edge.py | 2000_splitters/2220_grid_row_edge |
| gen_table_grid_cell_container_end.py | 2000_splitters/2325_table_grid_cell_container_end |
| gen_table_thead_space.py | 2000_splitters/2110_table_thead_space |
| gen_table_grid_cell_inline_end.py | 2000_splitters/2330_table_grid_cell_inline_end |
| gen_grid_span_rows.py | 2000_splitters/2260_grid_span_rows |
| gen_table_base.py | 2000_splitters/2100_table_base |
| gen_table_no_hanging.py | 2000_splitters/2170_table_no_hanging |
| gen_table_no_break.py | 2000_splitters/2175_table_no_break |
| gen_table_grid_nested_split.py | 2000_splitters/2370_table_grid_nested_split |
| gen_table_grid_page_break_in_row.py | 2000_splitters/2375_table_grid_page_break_in_row |
| gen_table_grid_row_numbers.py | 2000_splitters/2380_table_grid_row_numbers |
| gen_table_row_last_cut.py | 2000_splitters/2150_table_row_pieces_same_page (case_04, case_05; the other cases are written by hand) |
| gen_inline_svg.py | 5000_whole_blocks/5009_inline_svg |
| gen_media_recognition.py | 5000_whole_blocks/5010_media_recognition |
| gen_page_break_rules.py | 3000_page_break_rules/3010_no_break, 3000_page_break_rules/3020_no_hanging |
| gen_no_hanging_inline.py | 3000_page_break_rules/3028_no_hanging_inline |
| gen_formulas.py | 5000_whole_blocks/5011_formulas, 6000_extreme_geometry/6040_tall_blocks_in_a_row |
| gen_reduce_by_transform.py | 5000_whole_blocks/5012_reduce_by_transform |
| gen_sized.py | 5000_whole_blocks/5013_sized, 6000_extreme_geometry/6030_set_height_taller_than_page |
| gen_media_config.py | 5000_whole_blocks/5014_media_config |
| gen_figure_images.py | 5000_whole_blocks/5015_figure_several_images |
| gen_print.py | 5000_whole_blocks/5016_reduced_in_print |
| gen_reduced_block_margins.py | 5000_whole_blocks/5017_reduced_block_margins |

Each generator writes only the cases in its table. A group can also hold
fixtures written by hand, and a generator leaves them alone.
