// Shared helpers for balancing row slices across table-like elements.
// Each helper takes the data and the callbacks it needs as parameters, so
// a table and a grid can use it with their own rows and cells.

import { debugFor } from '../../utils/debugFor.js';
const _isDebug = debugFor('pagination');

/**
 * 🤖 Slice each cell by split points reported by the slicer.
 * 🤖 Geometry: preserves column alignment by generating per-cell fragments before reassembling row slices.
 * @this {Node}
 * @param {Object} params
 * @param {HTMLElement[]} params.cells
 * @param {Array<Array<number>>} params.splitPointsPerCell
 * @param {Function} params.sliceCell - ({ cell, index, splitPoints }) => HTMLElement[]
 */
export function sliceCellsBySplitPoints({ cells, splitPointsPerCell, sliceCell }) {
  return splitPointsPerCell.map((splitPoints, index) => {
    const cell = cells[index];
    return sliceCell({ cell, index, splitPoints });
  });
}

/**
 * 🤖 Evaluate whether the first slice stays in the current tail window and how much space is left.
 * 🤖 Geometry: compares first slice top/bottom with splitBottom to drive placement/scale decisions.
 * @this {Node}
 */
export function evaluateRowSplitPlacement({
  usedRemainingWindow,
  isFirstPartEmpty,
  firstSliceTop,
  firstSliceBottom,
  pageBottom,
  epsilon = 0.5,
}) {
  // usedRemainingWindow — remaining window was attempted (portion of current page before escalating).
  // isFirstPartEmpty — slicer reported an empty first fragment.
  // remainingWindowSpace — remaining vertical space in the current window ("remaining window")
  // (from the top of the first slice to pageBottom). Used to decide tail scaling.
  const remainingWindowSpace = Math.max(0, pageBottom - firstSliceTop);
  // hasRemainingWindowSpace — true when we are operating in a tail window and the first slice is not empty;
  // only then the fragment may stay on the current page.
  const hasRemainingWindowSpace = usedRemainingWindow && !isFirstPartEmpty;
  // exceedsWindow: the first slice bottom exceeds pageBottom + epsilon, so the slice
  // is reduced if it stays on the current page (see _placeRowPieces in rowSplitter.js).
  const exceedsWindow = firstSliceBottom > pageBottom + epsilon;
  return {
    placeOnCurrentPage: hasRemainingWindowSpace,
    remainingWindowSpace,
    exceedsWindow,
  };
}

/**
 * 🤖 Replace the working row list entry with generated slices so future passes read updated geometry.
 * @this {Node}
 */
export function replaceCurrentRowsAfterRowSplit({ currentRows, index, rowSlices }) {
  if (!Array.isArray(currentRows)) return [];
  currentRows.splice(index, 1, ...rowSlices);
  return currentRows;
}
