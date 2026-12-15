// Shared logic for rows that overflow their window during pagination.
// The functions compute and decide; the element (table, grid) changes the DOM.

import { debugFor } from '../../utils/debugFor.js';
const _isDebug = debugFor('pagination');

/**
 * 🤖 Log the conservative overflow strategy for ROWSPAN rows: move to next page or scale in a full-page window.
 * 🤖 Geometry: ROWSPAN prevents slicing, so the caller reuses the overflow resolver with the current tail height as available budget.
 */
export function logRowWithRowspanFallback() {
  _isDebug(this) && console.log('%c ⚠️ Row has ROWSPAN; use conservative fallback (no slicing)', 'color:DarkOrange; font-weight:bold');
}

/**
 * 🤖 Log a row that is already marked as a slice but still overflows; the caller forwards it to the overflow fallback.
 */
export function logAlreadySlicedRowOverflow({ evaluation, fullPageHeight }) {
  const { rowIndex, row, delta } = evaluation;
  _isDebug(this) && console.log(`%c Row # ${rowIndex} is slice! but don't fit`, 'color:DarkOrange; font-weight:bold', row);
  _isDebug(this) && console.warn('%c SUPER BIG', 'background:red;color:white', delta, {
    part: fullPageHeight,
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
 * @param {number} [params.lastPartExtra] - the extra room of the last part
 *   of the element, when the row is its last row (see dropLastCutIfRowEndFits)
 * @param {number} [params.movedWholeExtra] - the extra room of the first
 *   part of the element when the row starts a new page and the element moves
 *   there whole (see dropLastCutIfRowEndFits)
 * @param {number} [params.rowEndExtra] - the height below the row in the
 *   part where the row ends, which the parts that end inside the row do not
 *   have (see planCellsThatEndBeforeTheRow in getSplitPointsPerCells)
 * @param {number} [params.nextPartsHeight] - the room of the pieces where
 *   the row goes on from the piece before, when it differs from the room of
 *   a part that starts with the row (fullPageHeight)
 * @param {Object} [params.debug]
 * @returns {{ cellPieces: HTMLElement[][], isFirstPartEmptyInAnyTD: boolean,
 *   needsScalingInFullPage: boolean, isFirstPartReduced: boolean,
 *   reductions: Object[] }}
 *   cellPieces holds the pieces of each cell, in the order of the cells;
 *   it is empty when the row is not cut. reductions are the blocks reduced
 *   for the cut, as planned by getSplitPointsPerCells: they are applied
 *   whether the row is cut or not, and the element writes them to the
 *   journal of decisions.
 */
export function paginationCutRowCells({
  cells,
  shells,
  parentForSplit,
  firstPartHeight,
  fullPageHeight,
  lastPartExtra = 0,
  movedWholeExtra = 0,
  rowEndExtra = 0,
  nextPartsHeight = fullPageHeight,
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
    { lastPartExtra, movedWholeExtra, rowEndExtra, nextPartsHeight },
  ) || {};
  debug && debug._ && console.log('[✖️] getSplitPointsPerCells result:', computed);

  let splitPointsPerCell = computed.splitPointsPerCell || [];
  const isFirstPartEmptyInAnyTD = computed.isFirstPartEmptyInAnyCell;
  const needsScalingInFullPage = computed.needsScalingInFullPage;
  const isFirstPartReduced = computed.isFirstPartReduced;

  // * The row is cut by these split points, so the reductions they were
  // * planned with are applied now, before the cells are cut.
  const reductions = computed.reductions || [];
  const reductionWrappers = this.applyCellReductions(reductions);
  splitPointsPerCell = this.moveSplitPointsToReductionWrappers(splitPointsPerCell, reductionWrappers);

  const hasSplits = splitPointsPerCell.some(points => Array.isArray(points) && points.length);
  if (!hasSplits) {
    _isDebug(this) && console.log('🔴 There is no Split');
    return { cellPieces: [], isFirstPartEmptyInAnyTD, needsScalingInFullPage, isFirstPartReduced, reductions };
  }

  const cellPieces = this.sliceCellsBySplitPoints({
    cells,
    splitPointsPerCell,
    sliceCell: ({ cell, index, splitPoints }) => this.sliceNodeBySplitPoints({ index, rootNode: cell, splitPoints }),
  });

  return { cellPieces, isFirstPartEmptyInAnyTD, needsScalingInFullPage, isFirstPartReduced, reductions };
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

// * What the cut of a row gave (see classifyRowSplitResult).
export const ROW_SPLIT_OUTCOME = Object.freeze({
  // * The row is cut into pieces.
  cut: 'cut',
  // * The slicer reduced the element the row starts with, and now the whole
  // * row fits in the first window: there is nothing to cut.
  fitsAfterReduction: 'fitsAfterReduction',
  // * The row is not cut, and it does not fit: the overflow fallback decides.
  notCut: 'notCut',
});

/**
 * 🤖 Classify the result of the cut of a row, before the element places the pieces, measures the row again, or falls back.
 *
 * @this {Node}
 * @param {Object} params
 * @param {Object} params.evaluation - the evaluation of the row
 * @param {Object} params.splitResult - { newRows, isFirstPartReduced, ... }
 * @returns {string} one of ROW_SPLIT_OUTCOME
 */
export function classifyRowSplitResult({ evaluation, splitResult }) {
  const { newRows, isFirstPartReduced } = splitResult || {};
  const { rowIndex, row } = evaluation;

  if (Array.isArray(newRows) && newRows.length) {
    return ROW_SPLIT_OUTCOME.cut;
  }

  // * The slicer reduced the element the row starts with, and now the whole row
  // * fits in the first window: there is nothing to split.
  // * The caller rolls back the index so that the split loop measures the row again.
  if (isFirstPartReduced) {
    _isDebug(this) && console.log(`%c The row fits after reducing its first element. (ROW.${rowIndex})`, 'color:green', row);
    return ROW_SPLIT_OUTCOME.fitsAfterReduction;
  }

  // * If the split failed and the array of new rows is empty,
  // * we need to take action, because the row did not fit.
  _isDebug(this) && console.log(
      `%c The row is not split. (ROW.${rowIndex})`,
      'color:orange',
      row,
    );
  return ROW_SPLIT_OUTCOME.notCut;
}

/**
 * 🤖 Decide where the first slice lives: stay in tail window (with optional trimming) or move entire row to a full-page window.
 * 🤖 Geometry: compares slice top/bottom against current splitBottom; the element registers page starts accordingly.
 *
 * The element measures the first piece of the cut row (its top and bottom)
 * and acts on the decision:
 * - placeOnCurrentPage: the first piece stays in the current window, and
 *   the next piece starts a new part. When the piece goes past the bottom
 *   of the window (exceedsWindow), it is scaled to fit the remaining page
 *   space (remainingWindowSpace).
 * - otherwise: the whole row moves to a full-page window, and the first
 *   piece is scaled there if the slicer reported it (needsScalingInFullPage).
 *
 * @this {Node}
 * @returns {{ placeOnCurrentPage: boolean, remainingWindowSpace: number, exceedsWindow: boolean }}
 */
export function decideRowSlicesPlacement({
  firstSliceTop,
  firstSliceBottom,
  insufficientRemainingWindow,
  isFirstPartEmptyInAnyTD,
  pageBottom,
}) {
  // * Decide whether the first slice can remain in the current tail window or must escalate to a full-page window.
  const placement = this.evaluateRowSplitPlacement({
    usedRemainingWindow: !insufficientRemainingWindow,
    isFirstPartEmpty: isFirstPartEmptyInAnyTD,
    firstSliceTop,
    firstSliceBottom,
    pageBottom,
    epsilon: 0,
  });

  // * When the first piece stays on the current page, the element reduces it
  // * to the room left if it goes past the bottom of the window (see
  // * _placeRowPieces in rowSplitter.js; added in "node/Table: Ensure the
  // * first slice fits the current page window (before registration)",
  // * 2025-09-07). The piece is measured exactly, as the window is: the
  // * check is exceedsWindow, with no allowance (epsilon 0).
  // * The slicer plans the first piece to fit that room, so this is a safety
  // * net for a piece that comes out taller than planned. It was seen in the
  // * StrictDoc documents: a piece of a block of code (PRE) kept the white
  // * space from after the end of the code, one more line in a PRE (see
  // * cloneAndCleanOutsideRange). With that fixed, it does not happen in the
  // * tests or in the StrictDoc documents. When it does, the journal shows
  // * it: a rowReduced record for the first piece of a row ("row-N/1").
  // TODO: CASE IN /table.html in the 1st slice (empty space vs ???)
  return {
    placeOnCurrentPage: placement.placeOnCurrentPage,
    remainingWindowSpace: placement.remainingWindowSpace,
    exceedsWindow: placement.exceedsWindow,
  };
}
