# Splitting tables and grids: plan, decide, apply

This note describes how the splitting of table and grid rows is meant to
work, and how it differs from the code today. The work to get there is in
progress.

## The goal: three stages

1. **Plan.** Measure the rows and find where they can be cut. For each
   block that cannot be split and does not fit, find how much it would need
   to be reduced and what height it would have. This stage does not change
   the page.
2. **Decide.** The level that knows the whole situation decides what
   happens: the row, the rows that must stay with it (no-hanging rows),
   or the whole table. Decisions about reducing media follow the media
   policy ([MEDIA_POLICY.md](../MEDIA_POLICY.md)).
3. **Apply.** Reduce the blocks and cut the rows once, after the decision
   is final.

## Why

Today measuring and changing the page are mixed:

- The slicer reduces the block a row starts with while it measures the row
  (`fitElementWithinHeight` in `getSplitPointsPerCells`). The decision
  whether the row stays on the page comes later, and nothing undoes the
  reduction if the row moves on after all.
- Measuring a cell asks it for its children (`getSplitChildren`). For a
  nested table or `pre` this cuts it, so a row measured for one window and
  then moved to a larger one keeps nested pieces cut for the smaller window
  (see the comment on `_fitGridRowStart` in `grid.js`).
- When a reduction makes the whole table fit, the table has no way to say
  so. The page layout measured the table before, saw that it does not fit,
  and has to measure it again when splitting returns no parts
  (`_parseNode` in `pages.js`).

Rows themselves are already cut once: the slicer only returns cut points,
and `paginationBuildBalancedRowSlices` cuts the row after that.

## What already exists

- `src/mutations/queue.js`: a queue of DOM changes that are registered
  during pagination and applied in the preview. It suits changes that do
  not affect measurements. A reduction does affect them (the content below
  moves up), so the plan has to account for it in numbers, not by changing
  the page.
- Older plans for the table refactoring are in `docs/2025/__refactor_plans/`
  and `docs/2025/__new_table_plan.md`.
