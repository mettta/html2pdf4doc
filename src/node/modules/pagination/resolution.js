// Shared branching logic for resolving overflowing rows during pagination.
// Heavy DOM mutations are delegated through adapter callbacks so table/grid can reuse the same flow.

import { debugFor } from '../../utils/debugFor.js';
const _isDebug = debugFor('pagination');

/**
 * 🤖 Route an overflowing row through ROWSPAN fallback, fresh slicing, or already-sliced handling.
 * 🤖 Geometry: inspects flags (ROWSPAN, slice markers) to pick the appropriate Stage-5 branch without duplicating caller logic.
 */
export function paginationResolveOverflowingRow({
  evaluation,
  utils = {},
  handlers = {},
}) {
  if (!evaluation || !evaluation.row) {
    return evaluation?.rowIndex ?? 0;
  }

  const {
    rowHasSpan = () => false,
    isSlice = () => false,
  } = utils;

  const {
    handleRowWithRowspan = () => evaluation.rowIndex,
    handleSplittableRow = () => evaluation.rowIndex,
    handleAlreadySlicedRow = () => evaluation.rowIndex,
  } = handlers;

  const { row } = evaluation;

  if (rowHasSpan(row, evaluation)) {
    return handleRowWithRowspan({ evaluation });
  }

  if (!isSlice(row, evaluation)) {
    return handleSplittableRow({ evaluation });
  }

  return handleAlreadySlicedRow({ evaluation });
}

/**
 * 🤖 Apply conservative overflow strategy for ROWSPAN rows: move to next page or scale in a full-page window.
 * 🤖 Geometry: ROWSPAN prevents slicing, so we reuse the overflow resolver with the current tail height as available budget.
 */
export function paginationResolveRowWithRowspan({
  evaluation,
  splitStartRowIndexes,
  fullPageHeight,
  resolveOverflow,
  debug,
  afterResolve,
}) {
  const { rowIndex, tailWindowHeight } = evaluation;
  _isDebug(this) && console.log('%c ⚠️ Row has ROWSPAN; use conservative fallback (no slicing)', 'color:DarkOrange; font-weight:bold');
  const result = resolveOverflow({
    rowIndex,
    evaluation,
    availableRowHeight: tailWindowHeight,
    splitStartRowIndexes,
    fullPageHeight,
  });
  afterResolve?.({ evaluation, tailWindowHeight, fullPageHeight, result });
  return result;
}

/**
 * 🤖 Handle rows that are already marked as slices but still overflow, forwarding to overflow fallback.
 * 🤖 Geometry: re-evaluates tail space and logging before invoking row-level recovery.
 */
export function paginationResolveAlreadySlicedRow({
  evaluation,
  splitStartRowIndexes,
  resolveSplitFailure,
  fullPageHeight,
  debug,
}) {
  const { rowIndex, row, tailWindowHeight, delta } = evaluation;
  _isDebug(this) && console.log(`%c Row # ${rowIndex} is slice! but don't fit`, 'color:DarkOrange; font-weight:bold', row);
  _isDebug(this) && console.warn('%c SUPER BIG', 'background:red;color:white', delta, {
    part: fullPageHeight,
  });
  return resolveSplitFailure({
    evaluation,
    splitStartRowIndexes,
    availableRowHeight: tailWindowHeight,
    fullPageHeight,
  });
}

/**
 * 🤖 Compute the height budget for the first slice: stay in tail window or escalate to full page if tail space is too small.
 */
export function paginationCalculateRowSplitBudget({
  tailWindowHeight,
  minMeaningfulRowSpace,
  fullPartHeight,
  debug,
}) {
  // * Insufficient remaining page space:
  // * Remaining space cannot host a meaningful fragment of the row on the current page,
  // * so we escalated to full-page height for the first part.
  if (tailWindowHeight < minMeaningfulRowSpace) {
    debug && debug._ && console.log(
      `%c ${tailWindowHeight} < ${minMeaningfulRowSpace} %c (remainingPageSpace < minMeaningfulRowSpace) → use full-page budget for the first part`,
      'color:red; font-weight:bold; background:#F1E9D2',
      '',
    );
    return {
      firstPartHeight: fullPartHeight,
      insufficientRemainingWindow: true,
    };
  }

  return {
    firstPartHeight: tailWindowHeight,
    insufficientRemainingWindow: false,
  };
}

/**
 * 🤖 Cut the cells of a row by shared split-point calculations.
 * 🤖 Geometry: pre-measures cell shells then slices each cell so resulting rows preserve column alignment.
 *
 * Finds where each cell of the row is cut for the first part and the full
 * parts (getSplitPointsPerCells), applies the reductions the cuts were
 * planned with, and cuts the cells. The element (a table, a grid) builds
 * the rows from the pieces: each element has its own row (a TR, or an array
 * of cells of a grid).
 *
 * The caller marks the original row as sliced before this call.
 *
 * @this {Node}
 * @param {Object} params
 * @param {HTMLElement[]} params.cells - the cells of the row
 * @param {number[]} params.shells - the height each cell takes besides its
 *   content (padding, borders)
 * @param {HTMLElement|null} params.parentForSplit - the element the cells
 *   are measured in
 * @param {number} params.firstPartHeight - the room of the first piece
 * @param {number} params.fullPageHeight - the room of the next pieces
 * @param {Object} [params.debug]
 * @returns {{ cellPieces: HTMLElement[][], isFirstPartEmptyInAnyTD: boolean,
 *   needsScalingInFullPage: boolean, isFirstPartReduced: boolean }}
 *   cellPieces holds the pieces of each cell, in the order of the cells;
 *   it is empty when the row is not cut.
 */
export function paginationCutRowCells({
  cells,
  shells,
  parentForSplit,
  firstPartHeight,
  fullPageHeight,
  debug,
}) {
  if (!Array.isArray(cells) || cells.length === 0) {
    return { cellPieces: [], isFirstPartEmptyInAnyTD: false, needsScalingInFullPage: false };
  }

  debug && debug._ && console.log('🧿 row shell heights', shells);

  const computed = this.getSplitPointsPerCells(
    cells,
    shells,
    firstPartHeight,
    fullPageHeight,
    parentForSplit,
  ) || {};
  debug && debug._ && console.log('[✖️] getSplitPointsPerCells result:', computed);

  let splitPointsPerCell = computed.splitPointsPerCell || [];
  const isFirstPartEmptyInAnyTD = computed.isFirstPartEmptyInAnyCell;
  const needsScalingInFullPage = computed.needsScalingInFullPage;
  const isFirstPartReduced = computed.isFirstPartReduced;

  // * The row is cut by these split points, so the reductions they were
  // * planned with are applied now, before the cells are cut.
  const reductionWrappers = this.applyCellReductions(computed.reductions);
  splitPointsPerCell = this.moveSplitPointsToReductionWrappers(splitPointsPerCell, reductionWrappers);

  const hasSplits = splitPointsPerCell.some(points => Array.isArray(points) && points.length);
  if (!hasSplits) {
    _isDebug(this) && console.log('🔴 There is no Split');
    return { cellPieces: [], isFirstPartEmptyInAnyTD, needsScalingInFullPage, isFirstPartReduced };
  }

  const cellPieces = this.sliceCellsBySplitPoints({
    cells,
    splitPointsPerCell,
    sliceCell: ({ cell, index, splitPoints }) => this.sliceNodeBySplitPoints({ index, rootNode: cell, splitPoints }),
  });

  return { cellPieces, isFirstPartEmptyInAnyTD, needsScalingInFullPage, isFirstPartReduced };
}

/**
 * The number of rows a cut row becomes: the largest number of pieces of
 * one of its cells. A cell with fewer pieces gets an empty copy of itself
 * in the rows after its last piece, so that every row has all the columns.
 *
 * @param {HTMLElement[][]} cellPieces
 * @returns {number}
 */
export function countRowPieces(cellPieces) {
  return cellPieces.length ? Math.max(...cellPieces.map(pieces => pieces.length)) : 0;
}

/**
 * 🤖 Orchestrate DOM replacement, recorder updates, placement, and fallback after slicing.
 * 🤖 Geometry: decides whether the new slices stay on current page, absorb tail, or require full-page scaling.
 */
export function paginationProcessRowSplitResult({
  evaluation,
  splitResult,
  splitStartRowIndexes,
  insufficientRemainingWindow,
  extraCapacity,
  fullPageHeight,
  debug,
  handlers = {},
}) {
  // * Shared post-processing: coordinates DOM replacement, recorder updates, placement, and fallback.
  const { newRows, isFirstPartEmptyInAnyTD, needsScalingInFullPage, isFirstPartReduced } = splitResult || {};
  const { rowIndex, row, isLastRow, tailWindowHeight } = evaluation;

  const {
    onReplaceRow,
    onAbsorbTail,
    onRefreshRows,
    onPlacement,
    onSplitFailure,
  } = handlers;

  if (Array.isArray(newRows) && newRows.length) {
    onReplaceRow?.({ evaluation, newRows });
    if (isLastRow) {
      onAbsorbTail?.({ evaluation, newRows, extraCapacity });
    }
    onRefreshRows?.({ evaluation, newRows, splitStartRowIndexes });
    return onPlacement?.({
      evaluation,
      newRows,
      insufficientRemainingWindow,
      isFirstPartEmptyInAnyTD,
      needsScalingInFullPage,
      splitStartRowIndexes,
    }) ?? evaluation.rowIndex;
  }

  // * The slicer reduced the element the row starts with, and now the whole row
  // * fits in the first window: there is nothing to split.
  // * Roll back the index so that the split loop measures the row again.
  if (isFirstPartReduced) {
    _isDebug(this) && console.log(`%c The row fits after reducing its first element. (ROW.${rowIndex})`, 'color:green', row);
    return rowIndex - 1;
  }

  // * If the split failed and the array of new rows is empty,
  // * we need to take action, because the row did not fit.
  _isDebug(this) && console.log(
      `%c The row is not split. (ROW.${rowIndex})`,
      'color:orange',
      row,
    );

  return onSplitFailure?.({
    evaluation,
    splitStartRowIndexes,
    availableRowHeight: tailWindowHeight,
    fullPageHeight,
  }) ?? evaluation.rowIndex;
}

/**
 * 🤖 Decide where the first slice lives: stay in tail window (with optional trimming) or move entire row to a full-page window.
 * 🤖 Geometry: compares slice top/bottom against current splitBottom and registers page starts accordingly.
 */
export function paginationHandleRowSlicesPlacement({
  evaluation,
  table,
  newRows,
  insufficientRemainingWindow,
  isFirstPartEmptyInAnyTD,
  needsScalingInFullPage,
  splitStartRowIndexes,
  pageBottom,
  fullPageHeight,
  debug,
  resolveRowBounds, // for GRID only
  registerPageStartCallback,
  scaleProblematicSliceCallback,
  applyFullPageScalingCallback,
}) {
  // Decide where freshly generated slices should live: keep first slice in the current
  // tail window (possibly trimming to the remaining height) or escalate the whole row
  // to a full-page window. Returns the updated rowIndex (usually decremented to re-check).

  const { rowIndex } = evaluation;
  const firstSlice = Array.isArray(newRows) ? newRows[0] : null;

  if (!firstSlice) {
    // Defensive fallback: if we somehow lost the first slice, move the row to next page.
    registerPageStartCallback?.({ targetIndex: rowIndex, reason: 'Row split produced empty first slice' });
    return rowIndex - 1;
  }

  // * Table row is HTML element.
  // * Grid row is array of cells; compute bounds via provided resolver or generic helper.
  const fallbackResolveRowBounds = (row) => this.resolveRowBoundsGeneric(row, table); // for TABLE
  const resolveBounds = typeof resolveRowBounds === 'function' ? resolveRowBounds : fallbackResolveRowBounds;
  const { top: firstSliceTop, bottom: firstSliceBottom } = resolveBounds(firstSlice);

  // * Decide whether the first slice can remain in the current tail window or must escalate to a full-page window.
  const placement = this.evaluateRowSplitPlacement({
    usedRemainingWindow: !insufficientRemainingWindow,
    isFirstPartEmpty: isFirstPartEmptyInAnyTD,
    firstSliceTop,
    firstSliceBottom,
    pageBottom,
    epsilon: 0,
  });

  // TODO: "Scale only the first slice..."
  // ? Find out why we have a reduction in the first piece and in which case was this required?
  // ? All our tests are performed without height fitting (with commented helpers earlier).
  //    ? Commit:
  //    ? node/Table: Ensure the first slice fits the current page window (before registration)
  //    ? Maryna Balioura on 9/7/2025, 5:23:42 PM

  // TODO: CASE IN /table.html in the 1st slice (empty space vs ???)
  if (placement.placeOnCurrentPage) {
    // * Scale only the first slice to fit the remaining page space.
    if (placement.remainingWindowSpace > 0) {
      scaleProblematicSliceCallback?.(firstSlice, placement.remainingWindowSpace);
    }
    registerPageStartCallback?.({ targetIndex: rowIndex + 1, reason: 'Row split — next slice starts new page' });
  } else {
    // * Escalate to full-page window and scale the first slice if slicer reported it.
    applyFullPageScalingCallback?.({
      row: firstSlice,
      needsScalingInFullPage,
      fullPageHeight,
    });
    registerPageStartCallback?.({ targetIndex: rowIndex, reason: 'Empty first part — move row to next page' });
  }

  // * Roll back index to re-check from the newly updated splitBottom context.
  return rowIndex - 1;
}
