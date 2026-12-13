// Shared helpers for building row evaluation snapshots during pagination.
// Mixed into Node so helpers can reuse its measurement utilities.

import { debugFor } from '../../utils/debugFor.js';
const _isDebug = debugFor('pagination');

/**
 * 🤖 Capture per-row geometry relative to the current split bottom.
 * 🤖 Geometry: stores row top/bottom, next marker, and tail window height
 * so the decisions about a row that does not fit can reason about available space.
 *
 * Returns null when rowIndex falls outside the provided rows array.
 */
export function paginationBuildRowEvaluationContext({
  rows,
  rowIndex,
  table,
  splitBottom,
}) {
  if (!Array.isArray(rows)) {
    return null;
  }
  const row = rows[rowIndex];
  if (!row) {
    return null;
  }
  const rowTop = this.getTop(row, table);
  const rowBottom = this.getBottom(row, table);
  const nextRow = rows[rowIndex + 1];
  const nextMarker = nextRow
    ? this.getTop(nextRow, table)
    : rowBottom; // For the last row fall back to rowBottom.
  // * The row fits when its bottom is within the window. The border-spacing
  // * below the row (the distance to the next TR) is already counted in the
  // * shell of the table below its rows (see _collectCurrentTableMetrics),
  // * so the window ends above it. Checked by the top of the next TR, the
  // * row would need that spacing twice.
  const delta = rowBottom - splitBottom;
  const tailWindowHeight = splitBottom - rowTop;
  const fitsCurrentWindow = delta <= 0;

  return {
    rowIndex,
    row,
    rowTop,
    rowBottom,
    nextMarker,
    delta,
    tailWindowHeight,
    isLastRow: !nextRow,
    fitsCurrentWindow,
  };
}

/**
 * 🤖 Check whether reclaimed tail budget (no signpost + TFOOT) allows the last row to stay intact.
 *
 * Check whether the reclaimed budget of the final slice (no bottom signpost + TFOOT)
 * is sufficient to keep the last row without an extra split.
 */
export function paginationCanAbsorbLastRow({
  evaluation,
  extraCapacity,
  splitBottom,
  debug,
}) {
  if (!evaluation || !evaluation.isLastRow) {
    return false;
  }
  const overflow = evaluation.rowBottom - splitBottom;

  _isDebug(this) && console.log('🫟 last-row-extra-check', {
      overflow,
      extraCapacity,
      rowBottom: evaluation.rowBottom,
      splitBottom,
    });

  return overflow <= extraCapacity;
}
