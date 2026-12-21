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

## Where the code is now

Done:

- Rows are cut once: the slicer only returns cut points, and
  `paginationCutRowCells` (`src/node/modules/pagination/resolution.js`)
  cuts the cells of the row after that.
- The slicer plans reductions and does not apply them
  (`getSplitPointsPerCells` returns `reductions`). It finds the split
  points as if the blocks were already reduced, by measuring the cell with
  a first window larger by the planned reduction. The caller applies the
  reductions when it decides to cut the row (`paginationCutRowCells`), or
  when a table or a grid decides that a row starts on this page
  (`_fitRowStart`).
  Before, a grid row that was only asked where it could start had its block
  reduced for a full page, and then reduced again where it ended up.
- The decision whether a block that cannot be split is reduced into the
  space left or moved on is made by one function, `canReduceBlockIntoSpace`
  (`src/node/modules/media.js`), for the slicer and for the main flow of
  the page. It is the place where the user options of the media policy
  will be applied.
- An atomic element (`getAtomicType`) in the middle of a cell is planned to be
  reduced to end its part by the same rule (`planMiddleBlockReduction`),
  and is returned in `reductions` with the blocks at the start of the
  first part. Nothing needs to be measured again: the content after the
  block moves up by the same amount as the whole next part, and each part
  is measured from its own first element.

Still mixed:

- Measuring a cell asks it for its children (`getSplitChildren`). For a
  nested table or `pre` this cuts it, so a row measured for one window and
  then moved to a larger one keeps nested pieces cut for the smaller window
  (see the comment on `_fitRowStart` in `grid.js`).
- When a reduction makes the whole table fit, the table has no way to say
  so. The page layout measured the table before, saw that it does not fit,
  and has to measure it again when splitting returns no parts
  (`_parseNode` in `pages.js`).

## What already exists

- `src/mutations/queue.js`: a queue of DOM changes that are registered
  during pagination and applied in the preview. It suits changes that do
  not affect measurements. A reduction does affect them (the content below
  moves up), so the plan accounts for it in numbers instead of changing
  the page.
- Older plans for the table refactoring are in `docs/2025/__refactor_plans/`
  and `docs/2025/__new_table_plan.md`.
