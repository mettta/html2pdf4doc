// Shared overflow helpers for table-like pagination. Keep geometry decisions reusable.
// The decision functions (decideRowOverflow, decideRowSplitFailure) return what
// to do with a row that does not fit; the element (table, grid) does it, so
// table, grid and future splitters share the tail-vs-full-page logic.
// Important: helpers operate on problematic cell content only — caller controls
// which nodes are scaled so TR/grid-row structure remains unchanged.

// * What to do with a row that does not fit in the current window.
export const ROW_OVERFLOW_ACTION = Object.freeze({
  // * Start a new part at the row: it moves to the next page.
  moveRow: 'moveRow',
  // * Reduce the content of the problematic cells to the room of a full page,
  // * then start a new part at the row.
  reduceRowAndMove: 'reduceRowAndMove',
  // * Leave the row where it is: nothing more can be done with it.
  keepRow: 'keepRow',
});

import { debugFor } from '../../utils/debugFor.js';
const _isDebug = debugFor('pagination');

// * Rows that already had a full-page attempt.
// * Scaling cannot always shrink a row, for example a TR or a grid cell
// * with an explicit height. The caller re-evaluates the row after each
// * attempt, so without this record the same row would be evaluated forever.
const rowsWithFullPageAttempt = new WeakSet();

/**
 * Whether the row already had its full-page attempt: its cells were reduced
 * to the room of a page (see decideRowOverflow). The attempt is a step taken
 * once for a row, and after it the row is measured again: the split loop
 * counts it in the state of its steps (see _checkRowProgress).
 *
 * @param {Element|Element[]} row
 * @returns {boolean}
 */
export function hasRowFullPageAttempt(row) {
  return row !== null && typeof row === 'object' && rowsWithFullPageAttempt.has(row);
}

/**
 * 🤖 Shrink only the content of those cells that cause the overflow, using caller-supplied fitters.
 * 🤖 Geometry: keeps the root/row shell and other cells untouched
 *    while scaling problematic cells content
 *    so the total row height matches the tail/full-page budget.
 *
 * @param {object} params
 * @param {string} [params.ownerLabel] - debug label for logs.
 * @param {object} params.DOM - DOM facade with getChildren().
 * @param {HTMLElement} params.row - row whose cells should be scaled.
 * @param {number} params.targetHeight - height budget for the row content.
 * @param {Array<number>} [params.cachedShells] - optional pre-measured shell heights.
 * @param {function(HTMLElement):Array<number>} params.getRowShellHeightsCallback - callback returning per-cell shell heights.
 * @param {function(HTMLElement[], number, Array<number>):boolean} params.scaleCellsToHeightCallback - fits cell content into target height.
 * @returns {boolean}
 */
export function scaleRowCellsToHeight({
  ownerLabel,
  DOM,
  row,
  targetHeight,
  cachedShells,
  getRowShellHeightsCallback,
  scaleCellsToHeightCallback,
}) {
  if (!ownerLabel) {
    _isDebug(this) && console.warn('[scaleRowCellsToHeight] 👤 Owner wanted!', { owner: ownerLabel });
  }
  if (!row) {
    _isDebug(this) && console.warn('[pagination.overflow] Missing row for scaling.', { owner: ownerLabel });
    return false;
  }
  if (typeof scaleCellsToHeightCallback !== 'function') {
    _isDebug(this) && console.warn('[pagination.overflow] scaleCellsToHeight callback is required.', { owner: ownerLabel });
    return false;
  }
  const domFacade = DOM;
  const children = domFacade && typeof domFacade.getChildren === 'function'
    ? domFacade.getChildren(row)
    : null;
  const cells = children ? [...children] : [];
  const shells = Array.isArray(cachedShells)
    ? cachedShells
    : typeof getRowShellHeightsCallback === 'function'
      ? getRowShellHeightsCallback(row)
      : [];
  return scaleCellsToHeightCallback(cells, targetHeight, shells);
}

/**
 * Decide how to resolve overflow for the current window.
 *
 * 🤖 Geometry: compares remaining window height with the dedicated full-page budget
 *    and triggers scaling only when full height is available.
 *
 * @param {object} params
 * @param {string} [params.ownerLabel]
 * @param {number} params.rowIndex
 * @param {HTMLElement|HTMLElement[]} params.row
 * @param {number} params.availableRowHeight - remaining space in current window.
 * @param {number} params.fullPageHeight - height budget for a dedicated page.
 * @param {string} [params.reasonFull] - log message for full-page handling.
 * @param {Object} [params.debug] - the debug flags of the element
 * @returns {string} one of ROW_OVERFLOW_ACTION
 */
export function decideRowOverflow({
  ownerLabel,
  rowIndex,
  row,
  availableRowHeight,
  fullPageHeight,
  reasonFull,
  debug,
}) {
  if (!ownerLabel) {
    _isDebug(this) && console.warn('[decideRowOverflow] 👤 Owner wanted!', { owner: ownerLabel });
  }

  // * decideRowOverflow (and its wrapper decideRowSplitFailure) are only called
  // * after the split loop has found that the row does not fit in the current window.
  // * Next come three specific branches, each with its own conditions.
  // *
  // * 1) ROWSPAN fallback
  //      rowHasSpan(row) == true
  //      _resolveOverflowingRow (table) → _forwardOverflowFallback (branch 'rowspan') → decideRowOverflow
  // * 2) Already-sliced row, which again does not fit
  //      isSlice(row) == true
  //      _resolveOverflowingRow → _forwardOverflowFallback (branch 'alreadySliced') → decideRowOverflow
  //      (in the grid: _resolveGridOverflowingRow → _forwardOverflowFallback)
  // * 3) A fresh row that could not be sliced into fragments
  //      Entry condition: the row went through the splittable row path,
  //      but the cut of the row (paginationCutRowCells) gave no pieces: newRows is empty.
  //      classifyRowSplitResult gives notCut, and _applyRowSplitResult (rowSplitter.js) falls back:
  //      _forwardOverflowFallback (branch 'splitFailure') → decideRowSplitFailure → decideRowOverflow
  // * 4) A grid row whose cells give no line height to plan a cut
  //      _resolveGridSplittableRow → _forwardOverflowFallback (branch 'metricsMissing') → decideRowOverflow
  // *************
  //  So these cases involve scaling problematic content.
  //  But the budget for scaling is always maximum — and that is fullPageHeight.
  //  If the current window tail is smaller than the maximum budget, we move the row (return rowIndex - 1)%
  if (availableRowHeight < fullPageHeight) {
    //      Here, availableRowHeight is the same as evaluation.tailWindowHeight,
    //      passed without changes (if there is no remainder, the value will be ≤ 0).
    //      When it is not given (undefined), the comparison is false, and the
    //      row goes to the full-page branch below.
    return ROW_OVERFLOW_ACTION.moveRow;
  }

  //  A row that still overflows a full page after one attempt cannot be fixed
  //  by moving or scaling it again: keep it in place and let it overflow.
  const canTrackRow = row !== null && typeof row === 'object';
  if (canTrackRow && rowsWithFullPageAttempt.has(row)) {
    debug && debug._ && console.log('⚠️ Full-page overflow persists after scaling: keep the row', { owner: ownerLabel, rowIndex });
    return ROW_OVERFLOW_ACTION.keepRow;
  }
  canTrackRow && rowsWithFullPageAttempt.add(row);

  debug && debug._ && console.log('⚠️ Full-page overflow: scaling row before moving', { owner: ownerLabel, rowIndex, reasonFull });

  //  ... otherwise we can try to “resolve” it in the full window by scaling the problematic CELLs content
  //  (scaleProblematicCells), then register/update splitBottom, and reevaluate the row (rowIndex - 1)).
  return ROW_OVERFLOW_ACTION.reduceRowAndMove;
}

//  decideRowSplitFailure exists so the “split produced no usable fragments” branch
//  has its own gatekeeper before we hand control back to the general overflow resolver.
//  When Stage 5 fails to slice a row we’re dealing with the highest-risk scenario:
//  the DOM may already contain half-inserted nodes, geometry caches might be stale,
//  and we must stop and look at the inputs before reusing the tail/full-page machinery.
//  The wrapper does exactly that. First, it validates we still have the row node
//  and a non‑negative availableRowHeight; missing data here means we cannot safely
//  call the generic resolver. Second, it emits the failure‑specific diagnostics,
//  making it obvious in logs that the slicer returned nothing and we’re falling back.
//  Only after these guardrails does it delegate to decideRowOverflow,
//  which assumes geometry is sane and focuses on the pure decision
//  “move to next page or scale in full-page context”.
//  Putting those checks directly into decideRowOverflow would force
//  every normal overflow call to pay for failure-specific validation and logging,
//  and would blur responsibility—decideRowOverflow would silently be doing two different jobs.
//  By keeping decideRowSplitFailure as a dedicated shim, we isolate the slow path,
//  retain explicit logging for the failure case, and keep the core overflow logic tight and single-purpose.
/**
 * Wrapper around decideRowOverflow used when slicing failed and the row must fallback.
 * Performs additional validation so callers see diagnostics before routing to overflow resolver.
 *
 * 🤖 Validate fallback parameters and forward to tail/full-page resolver when slicing produced no usable fragments.
 *
 * @returns {string} one of ROW_OVERFLOW_ACTION
 */
export function decideRowSplitFailure(params) {
  // * If only short tail space is available, move the row to next page (no scaling on tail).
  // * If we are already in full-page context, scale ONLY problematic TD/Cell content to fit full-page height.
  const {
    ownerLabel,
    rowIndex,
    row,
    availableRowHeight,
  } = params;

  if (!ownerLabel) {
    _isDebug(this) && console.warn('[decideRowSplitFailure] 👤 Owner wanted!', { owner: ownerLabel });
  }

  if (!Number.isFinite(availableRowHeight) || availableRowHeight < 0) {
    _isDebug(this) && console.warn('[pagination.overflow] availableRowHeight is missing or negative.', {
      owner: ownerLabel,
      rowIndex,
      availableRowHeight,
    });
  }
  if (!row) {
    _isDebug(this) && console.warn('[pagination.overflow] Missing row in split failure handler.', {
      owner: ownerLabel,
      rowIndex,
    });
    return ROW_OVERFLOW_ACTION.keepRow;
  }

  return decideRowOverflow.call(this, params);
}
