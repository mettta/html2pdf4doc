import * as Logging from '../../utils/logging.js';
import * as Paginator from './structuredElementPaginator.js';
import * as PartsRecorder from '../modules/parts.recorder.js';
import { DECISION } from '../../journal/decisions.js';
import { ROW_OVERFLOW_ACTION } from '../modules/pagination/overflow.js';
import { ROW_SPLIT_OUTCOME } from '../modules/pagination/resolution.js';
import { createLoopGuard } from '../../utils/loopGuard.js';

const CONSOLE_CSS_END_LABEL = `background:#999;color:#FFF;padding: 0 4px;`;

export default class Grid {
  constructor({
    config,
    DOM,
    node,
    selector,
  }) {
    // * From config:
    this._debug = config.debugMode ? { ...config.debugConfig.grid } : {};
    this._assert = config.consoleAssert ? true : false;
    Object.assign(this, Logging);

    // * Private
    this._DOM = DOM;
    this._selector = selector;
    this._node = node;

    this._resetCurrent();

    // todo
    // 1) move to config
    // Grid:
    this._minBreakableGridRows = 1;
    this._minGridRowContentLines = 2; // minimum lines of content a slice must retain in a tail window
    this._gridCellLineHeightCache = new WeakMap();
    this._gridComputedStyleCache = new WeakMap();

    // TODO make function
    // * From config:
    // - if null is set - the element is not created in createSignpost().
    this._signpostHeight = parseFloat(config.splitLabelHeight) || 0;

  }

  /**
   * @param {Object} [options]
   * @param {number} [options.firstFullPageHeight] - the room the grid gets on
   *   the next page if it moves there whole: a page under the elements that
   *   move with it, such as the title of the block it is in (see
   *   _currentGridFullPartHeight). A whole page by default.
   */
  split(gridNode, pageBottom, fullPageHeight, root, computedStyle, { firstFullPageHeight } = {}) {
    this._resetCurrent();

    // Flow outline (the same as for simple tables):
    // 1. Collect the grid cells and group them into grid rows. A grid with
    //    cells that span several rows or columns, or with empty grid rows
    //    between its cells, is not split: no parts are returned, and the
    //    page layout places the grid as a whole.
    // 2. Measure the space: what is left on this page, and a full page.
    // 3. Walk the grid rows and register a new part where the next grid row
    //    does not fit. A grid row that does not fit is cut by the content of
    //    its cells with the shared row slicers, as a table row is. A block
    //    that cannot be cut, such as an image, is reduced or moved by the
    //    same rules as in the main flow (see canReduceBlockIntoSpace).
    // 4. Build the parts by cloning the grid wrapper and moving the grid
    //    rows into them.
    // 5. The original grid stays as the last part. Grid parts have no
    //    signposts.

    this._debug._ && console.group('%c split Grid Node', 'background:#00FFFF', gridNode);

    const gridCells = this._node.getPreparedChildren(gridNode);
    this._node.lockNodesWidths(gridCells);

    const nodeComputedStyle = computedStyle ? computedStyle : this._getComputedStyleCached(gridNode);
    // * Use this._node.setInitStyle:
    // * In some layouts grid stays `position: static`; force a relative context so
    // * offset-based getters work (otherwise offsets are taken from body and rows
    // * start looking like a single chunk).

    if (!gridCells.length) {
      this._node.setInitStyle (false, gridNode, nodeComputedStyle);
      this._debug._ && console.groupEnd();
      return [];
    }

    this._node.setInitStyle (true, gridNode, nodeComputedStyle);

    const layoutScan = this._scanGridLayout(gridNode, nodeComputedStyle);
    if (!layoutScan.safe) {
      this._debug._ && console.warn('[grid.split] skip unsafe layout', layoutScan); // { safe:false, reason: … }
      this._debug._ && console.warn('[grid.split] Unsupported grid layout detected; keeping original grid intact.', layoutScan);
      this._node.setInitStyle(false, gridNode, nodeComputedStyle);
      this._debug._ && console.groupEnd();
      return [];
    }

    const ROW_TOP_STEP = 0.5; // tolerate sub-pixel jitter when detecting row breaks
    const currentRows = [];
    let hasRowSpan = false;
    let hasColumnSpan = false;
    const rowIndexSet = new Set();

    // ***** Rely on vertical position only:
    // ***** we support linear, monotonic grids for now.
    // * We track a row’s vertical band (top/bottom) and only start a new row
    // * when a cell falls outside that band;
    // * explicit grid-row-start indices still short-circuit when present.
    let currentRowTrack = null;
    let currentRowTop = null;
    let currentRowBottom = null;

    gridCells.forEach((gridCell) => {
      const cellStyle = this._getComputedStyleCached(gridCell);
      const rowStart = parseInt(cellStyle.gridRowStart, 10);
      const hasRowIndex = Number.isFinite(rowStart);
      const top = this._node.getTop(gridCell, gridNode);
      const bottom = this._node.getBottom(gridCell, gridNode);

      let startNewRow = false;

      if (!currentRows.length) {
        // 🤖 first cell always seeds the row bucket
        startNewRow = true;
      } else if (hasRowIndex && currentRowTrack != null) {
        // 🤖 when CSS explicitly names grid row tracks, rely on that index
        startNewRow = rowStart !== currentRowTrack;
      } else if (currentRowBottom != null) {
        // 🤖 fallback: treat the row as a vertical band;
        //    if the next cell sits below the band, start a new row
        startNewRow = top >= (currentRowBottom - ROW_TOP_STEP);
      } else if (currentRowTop != null) {
        startNewRow = Math.abs(top - currentRowTop) > ROW_TOP_STEP;
      } else {
        startNewRow = true;
      }

      if (startNewRow) {
        currentRows.push([gridCell]);
        currentRowTrack = hasRowIndex ? rowStart : null;
        currentRowTop = top;
        currentRowBottom = bottom;
      } else {
        currentRows[currentRows.length - 1].push(gridCell);
        if (hasRowIndex && currentRowTrack == null) {
          currentRowTrack = rowStart;
        }
        if (currentRowTop == null || top < currentRowTop) {
          currentRowTop = top;
        }
        if (currentRowBottom == null || bottom > currentRowBottom) {
          currentRowBottom = bottom;
        }
      }

      // ** Detect spans and collect row-start indices.
      // ** If row-starts jump beyond known current rows (implicit tracks/gaps),
      // ** or any cell spans rows/columns, skip splitting this grid.
      const rowEnd = cellStyle.gridRowEnd || '';
      const colEnd = cellStyle.gridColumnEnd || '';
      hasRowSpan = hasRowSpan || rowEnd.includes('span');
      hasColumnSpan = hasColumnSpan || colEnd.includes('span');

      hasRowIndex && rowIndexSet.add(rowStart);
      // todo: span w/o 'span' keyword
      // todo: gridRowEnd/gridColumnEnd as Num/-1
      // todo: gridRowStart asNaN (named lines)
      // todo: improve "implicit row gaps"?
      // - misses within a set of starts:
      // - for example, if rowIndexSet contains {1,3,5}, and 2 and 4 are missing?
    });

    const hasImplicitRowGaps = rowIndexSet.size > 0 && Math.max(...rowIndexSet) > currentRows.length;
    if (hasImplicitRowGaps) {
      this._debug._ && console.warn('[grid.split]', 'Unsupported implicit row gap detected; keeping grid unsplit.', { hasImplicitRowGaps });
      this._node.setInitStyle(false, gridNode, nodeComputedStyle);
      this._debug._ && console.groupEnd();
      return [];
    }

    if (hasRowSpan || hasColumnSpan) {
      this._debug._ && console.warn('[grid.split]', 'Grid contains row/column spans; keeping grid unsplit.', { hasRowSpan, hasColumnSpan });
      this._debug._ && console.groupEnd();
      return this._fallbackMoveGridToNextPage({ gridNode, nodeComputedStyle });
    }

    this.log('grid.split', 'currentRows:', currentRows)

    // ** Prepare gridNode parameters for splitting
    const nodeTop = this._node.getTop(gridNode, root);
    const nodeWrapperHeight = this._node.getEmptyNodeHeightByProbe(gridNode);
    const firstPartHeight = pageBottom
      - nodeTop
      // - this._signpostHeight
      - nodeWrapperHeight;
    const fullPagePartHeight = fullPageHeight
      // - 2 * this._signpostHeight
      - nodeWrapperHeight;

    this.log('grid.split', {firstPartHeight, fullPagePartHeight});

    //? #grid_refactor
    //  captures the active grid node, current rows, and full-page metrics
    //  in instance fields, letting the adapter feed consistent data
    //  into the shared paginator log, share currentRows through a single entries container,
    //  and collect the parts we build for downstream analysis/debugging.
    this._currentGridNode = gridNode;
    this._currentGridRows = currentRows;
    this._currentGridPageFullPartHeight = fullPagePartHeight;
    this._currentGridFirstFullPartHeight = Number.isFinite(firstFullPageHeight)
      ? Math.min(fullPageHeight, firstFullPageHeight) - nodeWrapperHeight
      : fullPagePartHeight;
    this._currentGridMovedWhole = false;
    this._currentGridSplitLog = [];
    this._currentGridEntries = PartsRecorder.createEntries({ owner: gridNode, currentRows });
    this._currentGridRecordedParts = this._currentGridEntries;
    // FIXME: the journal of decisions (see journal/decisionJournal.js) is to
    // replace this property; it is kept until the telemetry is done, as
    // external code may read it.
    this._currentGridNode.__html2pdf4docRecordedParts = this._currentGridRecordedParts; // Expose for DevTools and external diagnostics
    // * The labels of the rows in the journal of decisions: "row-N" for the
    // * N-th row of the grid, "row-N/K" for the K-th piece of a cut row.
    // * A row is an array of cells, and the same array stays in the list of
    // * rows until the row is cut, so the label is kept for the array.
    this._currentGridRowLabels = new WeakMap();
    currentRows.forEach((row, index) => this._currentGridRowLabels.set(row, `row-${index + 1}`));
    this._currentGridShellCache = new WeakMap();

    // ** If there are enough rows for the split to be readable,
    // ** and the gridNode is not too big (because of the content),
    // ** then we will split it.
    if (
      currentRows.length < this._minBreakableGridRows
      && this._DOM.getElementOffsetHeight(gridNode) < fullPageHeight
    ) {
      this._record(DECISION.elementLaidOut, { detail: 'too few rows to split, and it fits in a page', values: { parts: 1 } });
      this._node.setInitStyle(false, gridNode, nodeComputedStyle);
      this._resetCurrent();
      this.logGroupEnd(`%c END [grid.split]: DON'T SPLIT, it isn't breakable and fits in the page`);
      return []
    }

    // === Pagination across rows ===
    //? #grid_refactor
    //  replaces bespoke split-bottom math with updateSplitBottom/registerPageStartAt,
    //  so page windows and split indexes are maintained by the same helpers Table uses.

    const splitStartRowIndexes = [];
    this._currentGridSplitStarts = splitStartRowIndexes;
    const entries = this._currentGridEntries;
    //  *** #tempLoopGuard
    //  loopGuardLimit is just a safety cap: the while-loop should process each grid row
    //  a handful of times (tail window, full-page attempt, scaling).
    //  Even in the worst case we don’t expect to revisit any row more than a few passes,
    //  so we multiply the row count by 6 to give enough slack.
    //  If the loop ever exceeds that budget, something is wrong and the guard
    //  fires an assertion instead of spinning forever.
    //  The budget follows the current row count: slicing a tall row replaces it
    //  with its slices in currentRows, and the loop then visits every slice.
    //  A single row that spans many pages becomes many rows.
    const tickLoopGuard = createLoopGuard({
      label: 'grid.split',
      limit: () => Math.max(1, (currentRows.length || 1) * 6),
      assert: this._assert,
    });

    this._updateCurrentGridSplitBottom(firstPartHeight, 'start with initial window');

    for (let rowIndex = 0; rowIndex < currentRows.length; rowIndex += 1) {
      tickLoopGuard();

      // 🤖 Stage 5 — build row evaluation shared with Table; includes cached cell styles for reuse in split helpers.

      const evaluation = this._buildGridRowEvaluation({
        rows: currentRows,
        rowIndex,
        gridNode,
        splitBottom: this._currentGridSplitBottom,
      });

      if (!evaluation?.row) {
        this._debug._ && console.warn('[grid.split] Missing row during evaluation; keeping grid unsplit at this row.', { rowIndex });
        continue;
      }

      if (evaluation.rowBottom <= this._currentGridSplitBottom) {
        this._record(DECISION.rowFits, {
          row: evaluation.row,
          values: { rowBottom: evaluation.rowBottom, splitBottom: this._currentGridSplitBottom },
        });
        this.log('grid.split', 'Row fits current window', { rowIndex, splitBottom: this._currentGridSplitBottom });
        continue;
      }

      const updatedIndex = this._resolveGridOverflowingRow({ evaluation, splitStartRowIndexes });
      // 🤖 If Stage 5 fails to produce slices (needsScalingInFullPage), _forwardGridOverflowFallback handles full-page scaling before we retry the row.
      if (updatedIndex < rowIndex) {
        rowIndex = Math.max(updatedIndex, -1);
      }
    }

    const finalStartId = splitStartRowIndexes.length ? splitStartRowIndexes.at(-1) : 0;
    // For telemetry: finalStartId mirrors table slices even though final build does not need it
    const sliceResults = splitStartRowIndexes
      .map((value, index, array) => this._buildGridSplit({
        startId: array[index - 1] || 0,
        endId: value,
        node: gridNode,
        entries,
      }))
      .filter(Boolean);

    const splits = [
      ...sliceResults.map(result => result.part),
      this._createAndInsertGridFinalSlice({ node: gridNode, entries, startId: finalStartId }),
    ];

    this._disableGridPartsScrolling(splits, nodeComputedStyle);
    this._record(DECISION.elementLaidOut, {
      values: { parts: splits.length, movedWhole: Boolean(this._currentGridMovedWhole) },
    });

    this.log('grid.split', {
      splitStartRowIndexes,
      splits,
      'recordedParts': this._currentGridRecordedParts?.parts
    });

    this._node.setInitStyle(false, gridNode, nodeComputedStyle);
    this._resetCurrent();
    this.logGroupEnd('split Grid Node');
    return splits;
  }

  _fallbackMoveGridToNextPage({ gridNode, nodeComputedStyle }) {
    // 🤖 Span-heavy or otherwise unsupported layout: keep the grid intact and reset state.
    this._node.setInitStyle(false, gridNode, nodeComputedStyle);
    this._resetCurrent();
    return [];
  }

  _resetCurrent() {
    this._currentGridNode = undefined;
    this._currentGridRows = undefined;
    this._currentGridEntries = undefined;
    this._currentGridRecordedParts = undefined;
    this._currentGridSplitBottom = undefined;
    this._currentGridPageFullPartHeight = undefined;
    this._currentGridFirstFullPartHeight = undefined;
    this._currentGridMovedWhole = undefined;
    this._currentGridSplitStarts = undefined;
    this._currentGridSplitLog = undefined;
    this._currentGridRowFlags = undefined;
    this._currentGridShellCache = undefined;
    this._gridCellLineHeightCache = new WeakMap();
    this._gridComputedStyleCache = new WeakMap();
  }

  _placeCurrentGridRowPieces({
    evaluation,
    newRows,
    insufficientRemainingWindow,
    isFirstPartEmptyInAnyTD,
    needsScalingInFullPage,
    splitStartRowIndexes,
  }) {
    // Decide where freshly generated slices should live: keep first slice in the current
    // tail window (possibly trimming to the remaining height) or escalate the whole row
    // to a full-page window (see decideRowSlicesPlacement).
    // Returns the updated rowIndex (usually decremented to re-check).
    const { rowIndex } = evaluation;
    const firstSlice = newRows[0];

    if (!firstSlice) {
      // Defensive fallback: if we somehow lost the first slice, move the row to next page.
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, 'Row split produced empty first slice');
      return rowIndex - 1;
    }

    // * A grid row is an array of cells: its bounds are those of its cells.
    const { top: firstSliceTop, bottom: firstSliceBottom } = this._getRowBounds(firstSlice, this._currentGridNode);
    const placement = this._node.decideRowSlicesPlacement({
      firstSliceTop,
      firstSliceBottom,
      insufficientRemainingWindow,
      isFirstPartEmptyInAnyTD,
      pageBottom: this._currentGridSplitBottom,
    });

    if (placement.placeOnCurrentPage) {
      // * Scale only the first slice to fit the remaining page space.
      if (placement.remainingWindowSpace > 0) {
        this._scaleGridCellsToHeight(firstSlice, placement.remainingWindowSpace);
      }
      this._registerPageStartAt(rowIndex + 1, splitStartRowIndexes, 'Row split — next slice starts new page');
    } else {
      // * Escalate to full-page window and scale the first slice if slicer reported it.
      if (needsScalingInFullPage) {
        const fullPageHeight = this._currentGridFullPartHeight;
        const scaled = this._scaleGridCellsToHeight(firstSlice, fullPageHeight);
        this._node.paginationReportFullPageScaling({ scaled, payload: { cells: firstSlice, targetHeight: fullPageHeight } });
      }
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, 'Empty first part — move row to next page');
    }

    // * Roll back index to re-check from the newly updated splitBottom context.
    return rowIndex - 1;
  }

  _forwardGridOverflowFallback({ evaluation, splitStartRowIndexes, availableRowHeight, fullPageHeight = this._currentGridFullPartHeight, branch, reasonTail, reasonFull }) {
    // * The shared helpers decide what to do with the row that does not fit
    // * (see decideRowOverflow); the grid does it.
    const { rowIndex, row } = evaluation;
    const decisionInput = {
      ownerLabel: `grid:${branch}` ,
      gridNode: this._currentGridNode,
      evaluation,
      rowIndex,
      row,
      availableRowHeight,
      fullPageHeight,
      splitStartRowIndexes,
      reasonTail: reasonTail || (branch === 'splitFailure' ? 'Grid split failed — move row to next page' : 'Grid slice overflow — move row to next page'),
      reasonFull: reasonFull || (branch === 'splitFailure' ? 'Grid split failed — scaled cells to full page' : 'Grid slice overflow — scaled cells to full page'),
      debug: this._debug,
    };

    this._debug._ && console.log('[grid.overflow]', branch, decisionInput);

    const action = branch === 'splitFailure'
      ? this._node.decideRowSplitFailure(decisionInput)
      : this._node.decideRowOverflow(decisionInput);

    if (action === ROW_OVERFLOW_ACTION.moveRow) {
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, decisionInput.reasonTail);
      return rowIndex - 1;
    }
    if (action === ROW_OVERFLOW_ACTION.reduceRowAndMove) {
      // 🤖 Scale problematic cells before re-evaluating the row on a full page.
      // 🤖 Mirrors Table's _scaleProblematicCellsToHeight: shrink only overflowing cells so the row fits the window.
      Array.isArray(row) && this._scaleGridCellsToHeight(row, fullPageHeight);
      this._registerPageStartAt(rowIndex, splitStartRowIndexes, decisionInput.reasonFull);
      return rowIndex - 1;
    }
    return rowIndex;
  }

  _buildGridRowEvaluation({ rows, rowIndex, gridNode, splitBottom }) {
    if (!Array.isArray(rows)) {
      return null;
    }
    const row = rows[rowIndex];
    if (!row) {
      return null;
    }
    const cellStyles = Array.isArray(row) ? new Array(row.length) : null;
    const { top: rowTop, bottom: rowBottom } = this._getRowBounds(row, gridNode);
    const nextRow = rows[rowIndex + 1];
    const nextMarker = nextRow ? this._getRowTop(nextRow, gridNode) : rowBottom;
    const delta = nextMarker - splitBottom;
    const tailWindowHeight = splitBottom - rowTop;
    return {
      rowIndex,
      row,
      rowTop,
      rowBottom,
      nextMarker,
      delta,
      tailWindowHeight,
      isLastRow: !nextRow,
      fitsCurrentWindow: delta <= 0,
      cellStyles,
    };
  }


  _resolveGridOverflowingRow({ evaluation, splitStartRowIndexes }) {
    // * A grid with row spans is not split at all (see _scanGridLayout),
    // * so a row here never spans other rows: it is either cut, or, when it
    // * is already a piece of a cut row, moved or scaled.
    if (!this._isGridRowSlice(evaluation.row)) {
      return this._resolveGridSplittableRow({ evaluation, splitStartRowIndexes });
    }
    return this._forwardGridOverflowFallback({
      evaluation,
      splitStartRowIndexes,
      branch: 'alreadySliced',
    });
  }

  _resolveGridSplittableRow({ evaluation, splitStartRowIndexes }) {
    const { rowIndex } = evaluation;

    this._debug._ && console.group('%c[grid.split] Stage5 — splittable row', 'color:#0080ff', {
      rowIndex,
      row: evaluation.row,
      tailWindowHeight: evaluation.tailWindowHeight,
    });

    const minMeaningfulRowSpace = this._estimateGridRowMeaningfulSpace({
      row: evaluation.row,
      cellStyles: evaluation.cellStyles,
      minContentLines: this._minGridRowContentLines,
    });

    if (!(minMeaningfulRowSpace > 0)) {
      console.warn('[grid.metrics] Meaningful row space is unavailable; falling back to overflow handler.');
      return this._forwardGridOverflowFallback({
        evaluation,
        splitStartRowIndexes,
        availableRowHeight: evaluation.tailWindowHeight,
        fullPageHeight: this._currentGridFullPartHeight,
        branch: 'metricsMissing',
        reasonTail: 'Grid row metrics missing — move row to next page',
        reasonFull: 'Grid row metrics missing — scaled cells to full page',
      });
    }

    const budget = this._node.paginationCalculateRowSplitBudget({
      tailWindowHeight: evaluation.tailWindowHeight,
      minMeaningfulRowSpace,
      fullPartHeight: this._currentGridFullPartHeight,
      debug: this._debug,
    });

    // * A row after no-hanging rows is placed before any slicing.
    const placedIndex = this._placeRowAfterNoHangingRows({
      evaluation,
      splitStartRowIndexes,
      budget,
    });
    if (placedIndex != null) {
      this.logGroupEnd('[grid.split] Stage5 — splittable row');
      return placedIndex;
    }

    const splitResult = this._cutCurrentGridRow({
      row: evaluation.row,
      cellStyles: evaluation.cellStyles,
      firstPartHeight: budget.firstPartHeight,
    });

    // * Shared post-processing, done by the grid: replace the row with its
    // * pieces, place them, or fall back when the row is not cut.
    // * A grid does not absorb a short last piece (there is no bottom signpost
    // * to give back in a grid part).
    const outcome = this._node.classifyRowSplitResult({ evaluation, splitResult });
    let updatedIndex;
    if (outcome === ROW_SPLIT_OUTCOME.cut) {
      const { newRows } = splitResult;
      // * The cells of the slices are already in the grid
      // * (see _assembleGridRowPieces), so only the original cells are removed here.
      // * The list of rows is updated once, in _replaceCurrentGridRowWithSlices:
      // * updating it twice would put the slices into the list twice.
      this._removeOriginalGridRowCells(evaluation.row);
      this._replaceCurrentGridRowWithSlices(rowIndex, newRows);
      updatedIndex = this._placeCurrentGridRowPieces({
        evaluation,
        newRows,
        insufficientRemainingWindow: budget.insufficientRemainingWindow,
        isFirstPartEmptyInAnyTD: splitResult.isFirstPartEmptyInAnyTD,
        needsScalingInFullPage: splitResult.needsScalingInFullPage,
        splitStartRowIndexes,
      });
    } else if (outcome === ROW_SPLIT_OUTCOME.fitsAfterReduction) {
      // * Roll back the index so that the split loop measures the row again.
      updatedIndex = rowIndex - 1;
    } else {
      updatedIndex = this._forwardGridOverflowFallback({
        evaluation,
        splitStartRowIndexes,
        availableRowHeight: evaluation.tailWindowHeight,
        fullPageHeight: this._currentGridFullPartHeight,
        branch: 'splitFailure',
      });
    }

    this.logGroupEnd('[grid.split] Stage5 — splittable row');
    return updatedIndex;
  }

  // * A no-hanging row (for example, a field label or a heading) introduces
  // * the content after it and must not be separated from that content.
  // * See the no-hanging note in pages.js for the meaning of the rule.
  // *
  // * Called for a row that does not fit in the current window.
  // * When the row right before it is no-hanging and on the same page,
  // * this decides where the row goes, in this order:
  // * 1. The first piece of the row fits in the current window:
  // *    the row is sliced as usual, and nothing is separated.
  // *    The slicer may reduce the element the row starts with to make it fit,
  // *    if it is an atomic element, such as an image (see getAtomicType),
  // *    and the rules of its type allow it, as in the main flow
  // *    (see canReduceBlockIntoSpace).
  // *    The slicer is asked only when the window has space for at least two
  // *    lines of text (_minGridRowContentLines). A smaller window is too
  // *    little for any content: the row goes on, and nothing is reduced into
  // *    it, not even an image.
  // * 2. The no-hanging rows can move: the whole chain of them moves
  // *    to the next page, and the split loop measures the chain and the row
  // *    again in the new window. There the chain starts the window,
  // *    so this method runs again for the row and goes on with step 1 or 3.
  // * 3. The chain cannot stay whole with the row: break it above its last
  // *    no-hanging row. The rows above stay on this page, and the last
  // *    no-hanging row, the one that introduces the row, goes to the next page
  // *    with it. The split loop measures them again there, with step 1 or 4.
  // *    This needs at least one row above the last no-hanging row in this part.
  // *    When half of a page or more is left under the chain, step 1 has already
  // *    reduced the image into that space, so the break happens only with less
  // *    than half of a page under the chain. Then the space left under the rows
  // *    above is less than half of a page plus the last no-hanging row that moves.
  // * 4. One no-hanging row starts the window, and the row does not fit under it
  // *    even with the usual reduction. This happens with a tall no-hanging row.
  // *    Keeping the row with the no-hanging row is worth more than the size
  // *    of what is reduced, so the slicer reduces the atomic element the row
  // *    starts with beyond the usual limit, with a warning.
  // *    If this does not help, or the row starts with text, the row is sliced
  // *    as usual and moves to the next page, with a warning. The no-hanging
  // *    row stays where it was.
  // *
  // * A row with a block that must keep its size (isNoScaleBlock) moves on
  // * with only the last no-hanging row before it (see findNoScalePageStart
  // * for the same rule in the main flow): the block is not reduced in step 1
  // * unless the window is already the largest it can get, step 2 is
  // * skipped, and the chain breaks in step 3. Under a no-hanging row that
  // * starts the window (step 4), the block is reduced to fit: moving on
  // * would give it no more room.
  // *
  // * When the no-hanging rows have moved (step 2 or 3) and the row then
  // * moves alone anyway (the last case of step 4), the moved rows form
  // * a part of their own. The page layout places grid parts by their size,
  // * and this part still fits where it was, so it stays there.
  // * The result is the same as if the rows had not moved.
  // *
  // * The decision is made before slicing, because slices are sized
  // * for the window they are cut for. If the rows moved after slicing,
  // * the first slice would carry their height on top of a full page,
  // * overflow, and the overflow handler would cut the no-hanging rows off again.
  // *
  // * Returns the index for the split loop to continue from,
  // * or null when the row is sliced as usual.
  _placeRowAfterNoHangingRows({ evaluation, splitStartRowIndexes, budget }) {
    const { rowIndex, row, tailWindowHeight } = evaluation;
    const rows = this._currentGridRows;
    const currentPartStart = splitStartRowIndexes.at(-1) ?? 0;
    const previousRowIsOnThisPage = rowIndex - 1 >= currentPartStart;
    if (!previousRowIsOnThisPage || !this._isGridRowNoHanging(rows?.[rowIndex - 1])) {
      return null;
    }

    // * The window has space for at least two lines of text
    // * (insufficientRemainingWindow is not set), see step 1.
    const canAskSlicer = !budget.insufficientRemainingWindow;

    // * 1. The row starts on this page.
    const rowStart = canAskSlicer ? this._fitGridRowStart(evaluation, tailWindowHeight) : null;
    if (rowStart?.startsInWindow) {
      return rowStart.fitsWhole ? rowIndex - 1 : null;
    }

    const keepsSize = row.some(cell => this._node.isNoScaleBlock(cell));

    // * 2. Move the no-hanging rows with the row.
    const pageStartIndex = keepsSize ? null : this._findNoHangingPageStart(rowIndex, splitStartRowIndexes);
    if (pageStartIndex != null) {
      this._registerPageStartAt(pageStartIndex, splitStartRowIndexes, 'No-hanging rows move to the next page with the row after them');
      return pageStartIndex - 1;
    }

    // * 3. Break above the last no-hanging row.
    const lastNoHangingIndex = rowIndex - 1;
    if (lastNoHangingIndex > currentPartStart) {
      this._registerPageStartAt(lastNoHangingIndex, splitStartRowIndexes, 'Break above the last no-hanging row');
      return lastNoHangingIndex - 1;
    }

    // * 4. One no-hanging row starts the window.
    const reducedRowStart = canAskSlicer
      ? this._fitGridRowStart(evaluation, tailWindowHeight, { minReductionRatio: 0, isBestWindow: true })
      : null;
    if (reducedRowStart?.startsInWindow) {
      console.warn(
        '[grid.split] A row after a no-hanging row was reduced beyond the usual limit, so that the no-hanging row does not stay alone on a page.',
        { row },
      );
      // * The loop measures the row again when it fits whole now;
      // * otherwise its first piece fits, and the row is sliced as usual.
      return reducedRowStart.fitsWhole ? rowIndex - 1 : null;
    }
    console.warn(
      '[grid.split] A no-hanging row may stay alone on a page: the row after it does not fit under it even reduced.',
      { row },
    );
    return null;
  }

  // * Asks the slicer whether the first piece of the row fits in a window
  // * of the given height, without slicing the row.
  // * The slicer may plan to reduce the element the row starts with, when
  // * that makes the first piece fit and the element keeps more than
  // * minReductionRatio of its height or gets at least half of a page
  // * (see getSplitPointsPerCells). If the row starts in the window,
  // * this is decided now: the reduction is applied, and the row is sliced
  // * for this window, unless it fits there whole now.
  // * If the row does not start in the window, nothing is reduced: the row
  // * goes elsewhere, and is measured again there.
  // * Returns { startsInWindow, fitsWhole }.
  // * The slicer may also split nested content (tables, PRE) while it measures.
  // * Usually the window measured here is the one the row is then sliced for.
  // * The exception is steps 2 and 3 of _placeRowAfterNoHangingRows: the row is
  // * measured for the current window, then moves and is sliced for a larger one,
  // * so nested content may keep pieces sized for the smaller window.
  // * The slicer works the same way when it measures a row twice
  // * after finding an empty first piece.
  _fitGridRowStart(evaluation, windowHeight, { minReductionRatio, isBestWindow } = {}) {
    const { row, rowIndex, cellStyles } = evaluation;
    const shells = this._getGridShellHeights(row, cellStyles);
    const { isFirstPartEmptyInAnyCell, isFirstPartReduced, reductions } = this._node.getSplitPointsPerCells(
      row,
      shells,
      windowHeight,
      this._currentGridFullPartHeight,
      this._currentGridNode,
      { minReductionRatio, isBestWindow },
    ) || {};
    const startsInWindow = isFirstPartEmptyInAnyCell === false;
    if (startsInWindow) {
      this._node.applyCellReductions(reductions);
    }
    const fitsWhole = Boolean(isFirstPartReduced) && Boolean(this._buildGridRowEvaluation({
      rows: this._currentGridRows,
      rowIndex,
      gridNode: this._currentGridNode,
      splitBottom: this._currentGridSplitBottom,
    })?.fitsCurrentWindow);
    return {
      startsInWindow,
      fitsWhole,
    };
  }

  _findNoHangingPageStart(rowIndex, splitStartRowIndexes) {
    const rows = this._currentGridRows;
    if (!Array.isArray(rows) || !(rowIndex > 0)) {
      return null;
    }

    // * The part that ends on this page must keep at least one row.
    // * The first part may become empty only while the grid sits in the short window
    // * at the end of a page: then the whole grid moves to the next page.
    // * The first window is shorter than a full page only when the grid starts
    // * below the top of a page.
    // * A grid that already starts at the top of a page must stay there.
    // * Moved to the next page, it would meet the same situation at the top
    // * of that page and move again and again. This happens, for example,
    // * when a chain of no-hanging rows fills almost a whole page
    // * and leaves no space for even the start of the next row.
    // * The no-hanging rows then stay where they are.
    // * After the whole grid moves once, the window is a full page,
    // * so it cannot move a second time.
    const lastPageStart = splitStartRowIndexes.at(-1);
    const canMoveWholeGrid = lastPageStart == null
      && !this._currentGridMovedWhole
      && this._currentGridSplitBottom < this._currentGridFullPartHeight;
    const lowestStart = lastPageStart != null
      ? lastPageStart + 1
      : (canMoveWholeGrid ? 0 : 1);

    let start = rowIndex;
    while (start > lowestStart && this._isGridRowNoHanging(rows[start - 1])) {
      start -= 1;
    }

    if (start === rowIndex) {
      return null;
    }
    // * Every row of the part is no-hanging, so there is no better place for the break.
    if (start > 0 && this._isGridRowNoHanging(rows[start - 1])) {
      return null;
    }
    return start;
  }

  _isGridRowNoHanging(row) {
    // * A row is no-hanging only when all its cells are.
    // * A label next to its field in the same row (table-like view) does not hang.
    return Array.isArray(row)
      && row.length > 0
      && row.every(cell => this._node.isNoHanging(cell));
  }

  _cutCurrentGridRow({ row, cellStyles, firstPartHeight }) {
    // * Cuts the row into pieces: the shared code cuts its cells
    // * (see paginationCutRowCells), and each piece becomes a row of its own.
    // * A grid row is an array of cells in the grid itself: the cells of the
    // * pieces go into the grid, before the cells of the row.
    // * Returns the new rows (empty when the row is not cut) and what the
    // * cut found about the first piece.
    const cells = Array.isArray(row) ? [...row] : [];
    if (!cells.length) {
      return { newRows: [], isFirstPartEmptyInAnyTD: false, needsScalingInFullPage: false };
    }
    const shells = this._getGridShellHeights(row, cellStyles);
    cells.forEach(cell => this._node.markSlice(cell));

    const cut = this._node.paginationCutRowCells({
      cells,
      shells,
      parentForSplit: this._currentGridNode,
      firstPartHeight,
      fullPageHeight: this._currentGridFullPartHeight,
      debug: this._debug,
    });

    const newRows = this._assembleGridRowPieces({ row, cells, cellPieces: cut.cellPieces });

    // ********************
    // * normalize cuts in the resulting cells in rows
    newRows.length && this._node.markSliceCutsInRows(newRows);

    this._debug._ && console.log('%c newRows \n', 'color:magenta; font-weight:bold', newRows);

    return {
      newRows,
      isFirstPartEmptyInAnyTD: cut.isFirstPartEmptyInAnyTD,
      needsScalingInFullPage: cut.needsScalingInFullPage,
      isFirstPartReduced: cut.isFirstPartReduced,
    };
  }

  _assembleGridRowPieces({ row, cells, cellPieces }) {
    // * Each piece of the row is an array of cells. The cells share the grid
    // * of the row: they are put into the grid before the first cell of the
    // * row, with one fragment per piece. A cell with fewer pieces than the
    // * others gets an empty copy of itself, so that every piece has all the
    // * columns. Each cell of a piece is marked as a slice on its own: marks
    // * are kept outside the DOM, and a clone does not inherit them.
    const anchor = row[0] || null;
    const pieces = [];
    const count = this._node.countRowPieces(cellPieces);
    for (let pieceIndex = 0; pieceIndex < count; pieceIndex++) {
      const fragment = this._DOM.createDocumentFragment();
      const pieceCells = [];
      cells.forEach((cell, cellIndex) => {
        const cellClone = cellPieces[cellIndex][pieceIndex] || this._DOM.cloneNodeWrapper(cell);
        this._node.markSlice(cellClone);
        fragment.append(cellClone);
        pieceCells.push(cellClone);
      });
      if (anchor) {
        this._DOM.insertBefore(anchor, fragment);
      }
      pieces.push(pieceCells);
    }
    return pieces;
  }

  _removeOriginalGridRowCells(row) {
    if (!Array.isArray(row)) {
      return;
    }
    row.forEach(cell => {
      if (cell instanceof HTMLElement) {
        this._DOM.removeNode(cell);
      }
    });
  }

  _isGridRowSlice(row) {
    if (Array.isArray(row)) {
      const cell = row.find(candidate => candidate instanceof HTMLElement);
      return cell ? this._node.isSlice(cell) : false;
    }
    return row ? this._node.isSlice(row) : false;
  }

  _replaceCurrentGridRowWithSlices(rowIndex, rowSlices) {
    // * The pieces of a cut row take its place in the list of rows the split
    // * goes through. Each piece gets the label of the row with its number
    // * (see _record).
    if (!Array.isArray(this._currentGridRows)) return;
    const row = this._currentGridRows[rowIndex];
    const label = this._rowLabel(row);
    rowSlices.forEach((piece, index) => {
      label && this._currentGridRowLabels.set(piece, `${label}/${index + 1}`);
    });
    this._record(DECISION.rowCut, { row, values: { pieces: rowSlices.length } });
    this._node.replaceCurrentRowsAfterRowSplit({
      currentRows: this._currentGridRows,
      index: rowIndex,
      rowSlices,
    });
    if (this._currentGridEntries) {
      this._currentGridEntries.currentRows = this._currentGridRows;
    }
    if (this._currentGridRecordedParts) {
      this._currentGridRecordedParts.currentRows = this._currentGridRows;
    }
    // * The flags of the structure of the rows are computed again after each
    // * cut. This reads the attributes of the cells only, with no layout.
    // * Nothing reads these flags yet.
    this._currentGridRowFlags = this._node.computeRowFlags({
      rows: this._currentGridRows,
      DOM: this._DOM,
    });
  }

  /**
   * Updates the split bottom: the bottom of the window of the current part,
   * in the coordinates of the grid.
   * Accepts either a numeric value (absolute bottom) or a row from which
   * the bottom is computed. A row is an array of cells.
   * A new part starts at the top of its first row, which is the top of
   * the highest cell of the row. The cells of a row may start at
   * different heights (align-items: end or center), so the top of one
   * cell is not enough: counted from a cell that starts lower, the
   * window would reach past the bottom of the page.
   *
   * @param {number|HTMLElement[]} rowOrValue
   * @param {string} [message]
   */
  _updateCurrentGridSplitBottom(rowOrValue, message = 'unknown case') {
    const previous = this._currentGridSplitBottom;
    let next;
    if (typeof rowOrValue === 'number') {
      next = rowOrValue;
    } else if (!rowOrValue || !this._currentGridNode) {
      next = this._currentGridSplitBottom || 0;
    } else {
      next = this._getRowTop(rowOrValue, this._currentGridNode) + (this._currentGridFullPartHeight || 0);
    }
    this._currentGridSplitBottom = next;
    Array.isArray(this._currentGridSplitLog) && this._currentGridSplitLog.push(next);
    Paginator.logSplitBottomUpdate({
      label: 'grid',
      previous,
      next,
      source: rowOrValue,
      message,
      splitBottomLog: this._currentGridSplitLog,
      debug: this._debug,
    });
  }

  /**
   * Registers the start of a new part at a given row index and immediately
   * advances the split bottom to the window of that part.
   * Keeps splitStartRowIndexes strictly increasing; ignores invalid and
   * duplicate indexes (see resolvePageStartIndex). Row 0 is not added to the
   * starts: the grid moves to the next page whole.
   */
  _registerPageStartAt(index, splitStartRowIndexes, reason = 'register page start') {
    const rows = Array.isArray(this._currentGridRows) ? this._currentGridRows : [];
    const start = Paginator.resolvePageStartIndex({
      index,
      rowCount: rows.length,
      lastStart: splitStartRowIndexes.at(-1),
      assert: this._assert,
      debug: this._debug,
    });
    if (start !== null) {
      // * The start is added before the window is computed: the window of
      // * a part after another part is the room of a whole page
      // * (see _currentGridFullPartHeight).
      if (start > 0) {
        splitStartRowIndexes.push(start);
      }
      this._updateCurrentGridSplitBottom(rows[start], start === 0 ? `${reason} (index=0)` : reason);
    }
    // * The start may move to the next row, or be ignored
    // * (see resolvePageStartIndex): the journal gets the start that is taken.
    if (start > 0) {
      this._record(DECISION.partStartsAtRow, {
        row: this._currentGridRows?.[start],
        detail: reason,
        values: { splitBottom: this._currentGridSplitBottom },
      });
    }
    // * Row 0 starts the next page: the grid moves there whole.
    // * The flag is set after the window is computed: the window of the grid
    // * that moves whole is the room under the elements that move with it
    // * (see _currentGridFullPartHeight).
    if (index === 0) {
      this._record(DECISION.elementMovesWhole, {
        row: this._currentGridRows?.[0],
        detail: reason,
        values: { splitBottom: this._currentGridSplitBottom },
      });
      this._currentGridMovedWhole = true;
    }
  }

  // ===== Journal of decisions =====

  _rowLabel(row) {
    return (row && this._currentGridRowLabels?.get(row)) ?? null;
  }

  _record(decision, { row = null, reason = null, detail = null, level = 'decision', values = {} } = {}) {
    // * Adds a record about the current grid to the journal of decisions.
    const journal = this._node._context?.journal;
    if (!journal || !this._currentGridNode) return;
    journal.record({
      owner: this._currentGridNode,
      ownerKind: 'grid',
      target: row ? this._rowLabel(row) : null,
      decision,
      reason,
      detail,
      level,
      values,
    });
  }

  /**
   * The height of a part of the grid that starts a new page.
   *
   * A part after another part starts at the top of a page and gets a whole
   * page. But when nothing of the grid stays on the current page, the grid
   * moves to the next page whole, and the elements that must stay with it,
   * such as the title of the block it is in, move with it. Then the grid
   * gets only the room under them (firstFullPageHeight in split). The
   * decisions made before the grid has a part, such as whether a row fits
   * if it moves on, and the window of the part that moves whole use that
   * room. Without it, the grid would be measured for a whole page, kept
   * whole, and would go past the bottom of the page under the title.
   */
  get _currentGridFullPartHeight() {
    const movesWithTheElementsBefore = !this._currentGridMovedWhole && !this._currentGridSplitStarts?.length;
    return movesWithTheElementsBefore ? this._currentGridFirstFullPartHeight : this._currentGridPageFullPartHeight;
  }

  _scaleGridCellsToHeight(cells, targetHeight) {
    if (!Array.isArray(cells) || !cells.length || !(targetHeight > 0)) {
      return false;
    }
    const shells = this._getGridShellHeights(cells); // 🤖 reuse cached shell heights when possible
    // In debug builds log the cell heights before/after scaling so we can confirm
    // geometry changed; otherwise silent overflow is hard to diagnose.
    const beforeHeights = this._debug._ ? cells.map(cell => this._DOM.getElementOffsetHeight(cell)) : null;
    const scaled = this._node.paginationScaleCellsToHeight({ cells, targetHeight, shells });
    scaled && this._record(DECISION.rowReduced, { row: cells, values: { targetHeight } });
    if (this._debug._) {
      const afterHeights = cells.map(cell => this._DOM.getElementOffsetHeight(cell));
      console.log('[grid.scaleCells] target:', targetHeight, 'shells:', shells, 'before:', beforeHeights, 'after:', afterHeights, 'scaled:', scaled);
    }
    return scaled;
  }

  _buildGridSplit({ startId, endId, node, entries }) {
    const currentRows = entries?.currentRows || this._currentGridRows || [];
    if (startId === endId) {
      // Empty slice means pagination markers collided; log and assert in dev.
      this._debug._ && console.warn('[grid.split] _buildGridSplit: skip empty slice request', startId, endId);
      this.strictAssert(false, '[grid.split] _buildGridSplit: empty slice encountered');
      return null;
    }
    if (this._debug._) {
      const rowsPreview = currentRows.slice(startId, endId);
      console.log(`=> [grid.split] _buildGridSplit: slice rows [${startId}, ${endId})`, rowsPreview);
    }
    const part = this._createAndInsertGridSlice({ startId, endId, node, entries });
    const telemetryRows = this._collectGridTelemetryRows(currentRows, startId, endId);
    this._recordGridPart(part, {
      startId,
      endId,
      type: 'slice',
      rows: telemetryRows,
    });
    return { part, telemetryRows };
  }

  _createAndInsertGridSlice({ startId, endId, node, entries }) {
    // We do not wrap with createWithFlagNoBreak to avoid CSS breakage; clone wrapper instead.
    const part = this._DOM.cloneNodeWrapper(node);
    this._node.copyNodeWidth(part, node);
    this._node.markNoBreak(part);
    this._node.markCutPiece(part);

    if (startId) {
      // * normalize top cut for table slices
      // ? may affect the table design
      // todo: include in user config
      this._node.markTopCut(part);
    }
    // * normalize bottom cut for table slices
    this._node.markBottomCut(part);


    node.before(part);

    const currentRows = entries?.currentRows || this._currentGridRows || [];
    // currentRows arrive via the shared entries container; fallback keeps older callers working.

    // Allow the DOM module to tell us what counts as an element.
    // Grid adapters sit between plain HTMLElements and wrappers returned by getPreparedChildren,
    // and test/SSR environments may not expose global HTMLElement reliably.
    const isElementNodeFn = (this && this._DOM && typeof this._DOM.isElementNode === 'function')
      ? this._DOM.isElementNode.bind(this._DOM)
      : null;

    const partEntries = currentRows
      .slice(startId, endId)
      .flat()
      .map(candidate => {
        if (!candidate) return null;
        if (isElementNodeFn && isElementNodeFn(candidate)) {
          return candidate;
        }
        if (typeof HTMLElement !== 'undefined' && candidate instanceof HTMLElement) {
          return candidate;
        }
        const element = candidate.element;
        if (element) {
          if (isElementNodeFn && isElementNodeFn(element)) {
            return element;
          }
          if (typeof HTMLElement !== 'undefined' && element instanceof HTMLElement) {
            return element;
          }
        }
        // Returning null lets .filter(Boolean) drop non-element placeholders quietly;
        // getPreparedChildren may emit helper descriptors that are not renderable nodes.
        return null;
      })
      .filter(Boolean);

    this._DOM.insertAtEnd(part, ...partEntries);
    return part;
  }

  _createAndInsertGridFinalSlice({ node, entries, startId }) {
    const finalPart = node;

    // * Final slice is the original node (flagged no-break) left in place.
    // * normalize top cut for table slices
    // ? may affect the table design
    // todo: include in user config
    this._node.markTopCut(finalPart);
    this._node.markNoBreak(finalPart);
    this._node.markCutPiece(finalPart);

    const currentRows = entries?.currentRows || this._currentGridRows || [];
    const telemetryRows = this._collectGridTelemetryRows(currentRows, startId);
    this._recordGridPart(finalPart, {
      startId,
      endId: currentRows.length,
      type: 'final',
      rows: telemetryRows,
    });
    return finalPart;
  }

  // * Each grid part keeps the `overflow` value of the original grid.
  // * A part may end on a row whose content sticks out a little below the row box,
  // * for example a label with `line-height: 1` and no bottom padding.
  // * Inside the whole grid the next row covers this; in a part nothing follows,
  // * so with `overflow: auto` or `scroll` the browser adds scrollbars to the part.
  // * Scrollbars make the part taller than the space the split was measured for,
  // * so the part no longer fits on its page, and they are printed as grey bars.
  // * There is nothing to scroll on paper, so the parts let such content stay visible.
  // * `hidden` and `clip` are kept: they never add scrollbars and may be part of the design.
  _disableGridPartsScrolling(parts, nodeComputedStyle) {
    const scrolls = (value) => value === 'auto' || value === 'scroll';
    if (!scrolls(nodeComputedStyle.overflowX) && !scrolls(nodeComputedStyle.overflowY)) {
      return;
    }
    parts.forEach(part => this._DOM.setStyles(part, { overflow: 'visible' }));
  }

  // TODO(grid/table): evaluate moving telemetry collection into a shared helper (see docs/_Grid_Table_Refactor_Roadmap.md).
  _collectGridTelemetryRows(currentRows, startId, endId) {
    if (!Array.isArray(currentRows)) {
      return [];
    }
    const slice = currentRows.slice(startId, typeof endId === 'number' ? endId : undefined);
    return slice.map((row, offset) => {
      const cells = Array.isArray(row) ? [...row] : [row];
      return {
        rowIndex: startId + offset,
        row,
        cells,
      };
    });
  }

  _recordGridPart(part, meta = {}) {
    const entries = this._currentGridRecordedParts;
    if (!entries || !part) {
      return null;
    }
    const {
      startId = null,
      endId = null,
      type = 'unknown',
      rows = [],
      meta: extraMeta,
    } = meta || {};
    return PartsRecorder.recordPart({
      entries,
      part,
      startIndex: startId,
      endIndex: endId,
      type,
      rows,
      meta: extraMeta,
    });
  }

  // 🤖 Estimate how much vertical space (in px) the row needs to host the minimum meaningful amount of content before splitting.
  _estimateGridRowMeaningfulSpace({ row, cellStyles = null, minContentLines = this._minGridRowContentLines }) {
    if (!Array.isArray(row) || row.length === 0) {
      console.warn('[grid.metrics] Row payload missing while estimating split budget.');
      return null;
    }

    const shells = this._getGridShellHeights(row, cellStyles);
    const styles = Array.isArray(cellStyles) ? cellStyles : null;
    const fallbackLines = Math.max(1, minContentLines);
    let maxCellBudget = 0;

    row.forEach((cell, index) => {
      if (!(cell instanceof HTMLElement)) {
        console.warn('[grid.metrics] Unexpected non-element cell in row; ignoring during split budget calculation.', { cell, index });
        return;
      }

      let style = styles ? styles[index] : null;
      if (!style) {
        style = this._getComputedStyleCached(cell);
        if (styles) {
          styles[index] = style;
        }
      }

      const lineHeight = this._resolveGridCellLineHeight({ cell, style });
      const structuralShell = shells?.[index] || 0;
      const cellBudget = structuralShell + lineHeight * fallbackLines;
      maxCellBudget = Math.max(maxCellBudget, cellBudget);
    });

    if (!(maxCellBudget > 0)) {
      console.warn('[grid.metrics] Failed to measure meaningful row space.');
      return null;
    }

    return maxCellBudget;
  }

  // 🤖 Resolve the effective line-height for a grid cell, falling back to measured values when CSS omits explicit numbers.
  _resolveGridCellLineHeight({ cell, style }) {
    // * use cached value, if available
    const cache = this._gridCellLineHeightCache;
    const cached = cache?.get(cell);
    if (cached > 0) {
      return cached;
    }

    // * style must be passed
    if (!style) {
      console.warn('[grid.metrics] style not passed for _resolveGridCellLineHeight', { cell });
      style = this._getComputedStyleCached(cell);
    }

    // * check in style
    let numeric = parseFloat(style?.lineHeight);
    if (numeric > 0) {
      cache?.set(cell, numeric);
      return numeric;
    }

    // * check in style fontSize & approximate
    const fontSize = parseFloat(style?.fontSize);
    if (Number.isFinite(fontSize) && fontSize > 0) {
      const derived = fontSize * 1.2;
      cache?.set(cell, derived);
      return derived;
    }

    // * perform calculations (DOM mutation)
    numeric = this._node.getLineHeight(cell);
    if (numeric > 0) {
      cache?.set(cell, numeric);
      return numeric;
    }

    // * We are unlikely to get here after calculations via Probe.
    // * But if that happens, let's cache a frequently occurring value
    // * for the failed cell, and return it.
    const DEFAULT_BASELINE = 16;
    cache?.set(cell, DEFAULT_BASELINE);
    return DEFAULT_BASELINE;
  }

  _getGridShellHeights(row, cellStyles = null) {
    if (!this._currentGridShellCache) {
      this._currentGridShellCache = new WeakMap();
    }
    if (this._currentGridShellCache.has(row)) {
      return this._currentGridShellCache.get(row);
    }
    const targetCells = Array.isArray(row) ? row : [row].filter(Boolean);
    const shells = this._computeGridCellShellHeights(targetCells, cellStyles);
    this._currentGridShellCache.set(row, shells);
    return shells;
  }

  // 🤖 Cache computed styles per cell during a split run to avoid repeated layout reads across helpers.
  _getComputedStyleCached(element) {
    if (!element) {
      console.warn('[grid.split] the element was not passed to _getComputedStyleCached');
      return null;
    }
    const cache = this._gridComputedStyleCache;
    if (!cache) {
      return this._DOM.getComputedStyle(element);
    }
    const cached = cache.get(element);
    if (cached) {
      return cached;
    }
    const style = this._DOM.getComputedStyle(element);
    cache.set(element, style);
    return style;
  }


  _computeGridCellShellHeights(cells, styles = null) {
    // Grid rows do not wrap cells in TR shells; estimate each cell's structural contribution
    // so slicers operate on content height only. Reuse cached computedStyle via WeakMap to avoid
    // repeated layout reads when traversing the same row multiple times.
    if (!Array.isArray(cells) || !cells.length) {
      return [];
    }
    return cells.map((cell, index) => {
      if (!cell) return 0;
      let style = null;
      if (styles) {
        // 🤖 reuse entry-level cache when helper array provides slots
        style = styles[index];
        if (!style) {
          style = this._getComputedStyleCached(cell);
          styles[index] = style;
        }
      } else {
        style = this._getComputedStyleCached(cell);
      }
      const paddingTop = parseFloat(style?.paddingTop) || 0;
      const paddingBottom = parseFloat(style?.paddingBottom) || 0;
      const borderTop = parseFloat(style?.borderTopWidth) || 0;
      const borderBottom = parseFloat(style?.borderBottomWidth) || 0;
      const marginTop = parseFloat(style?.marginTop) || 0;
      const marginBottom = parseFloat(style?.marginBottom) || 0;
      const paddingBorder = paddingTop + paddingBottom + borderTop + borderBottom;
      // 🤖 margins treated as shell contribution so leftover height stays accurate
      const margin = Math.max(0, marginTop) + Math.max(0, marginBottom);

      // Avoid probe-based content measurements in grids: stretched rows make probes misleading.
      // Shell here is strictly padding+border, with margins added separately.
      const shell = Math.max(0, paddingBorder);
      // 🤖 Align with Table: ensure shell always covers padding/border + margin so slicing budgets remain conservative.
      return Math.max(0, shell + margin);
    });
  }

  // * The bounds of a grid row are the bounds of the margin boxes of its cells.
  // * The margins of grid items do not collapse: they are inside the row,
  // * and a part of the grid that ends on a row ends below the bottom margin
  // * of its cells. Measured by the border boxes, a row with bottom margins
  // * looks lower than it is, the split loop keeps it in a window it does
  // * not fit, and the part goes past the bottom of the page. The same holds
  // * for the top margins of the first row of a part.
  // * The margins are read from the styles, not by inserting a test element
  // * after the cell (getBottomWithMargin): in a grid such an element would
  // * become one more cell and move the others.
  _getRowBounds(row, gridNode, want = 'both') {
    const cells = Array.isArray(row) ? row.filter(cell => cell instanceof HTMLElement) : [];
    if (!cells.length) {
      // * Not a row of cells: the shared helper measures it or reports it.
      return this._node.resolveRowBoundsGeneric(row, gridNode, want);
    }
    let top = Infinity;
    let bottom = -Infinity;
    cells.forEach((cell) => {
      const style = this._getComputedStyleCached(cell);
      if (want !== 'bottom') {
        const marginTop = parseFloat(style?.marginTop) || 0;
        top = Math.min(top, this._node.getTop(cell, gridNode) - marginTop);
      }
      if (want !== 'top') {
        const marginBottom = parseFloat(style?.marginBottom) || 0;
        bottom = Math.max(bottom, this._node.getBottom(cell, gridNode) + marginBottom);
      }
    });
    if (want === 'top') {
      return { top, bottom: top };
    }
    if (want === 'bottom') {
      return { top: bottom, bottom };
    }
    return { top, bottom };
  }

  _getRowTop(row, gridNode) {
    return this._getRowBounds(row, gridNode, 'top').top;
  }

  _getRowBottom(row, gridNode) {
    return this._getRowBounds(row, gridNode, 'bottom').bottom;
  }

  _scanGridLayout(_node, nodeComputedStyle) {
    const autoFlow = nodeComputedStyle.gridAutoFlow || '';
    if (!autoFlow.startsWith('row')) {
      return { safe: false, reason: `grid-auto-flow=${autoFlow}` };
    }
    if (autoFlow.includes('dense')) {
      // TODO(grid): support dense flow by re-evaluating row ordering.
      return { safe: false, reason: 'grid-auto-flow dense not supported yet' };
    }

    const templateAreas = nodeComputedStyle.gridTemplateAreas || 'none';
    if (templateAreas !== 'none') {
      return { safe: false, reason: 'grid-template-areas present' };
    }

    const templateColumns = nodeComputedStyle.gridTemplateColumns || '';
    const templateRows = nodeComputedStyle.gridTemplateRows || '';
    const complexTemplate = (value) => (
      value.includes('subgrid') ||
      value.includes('auto-fit') ||
      value.includes('auto-fill') ||
      value.includes('fit-content')
    );
    if (complexTemplate(templateColumns) || complexTemplate(templateRows)) {
      return { safe: false, reason: 'complex track sizing (subgrid/auto-fit/fit-content)' };
    }

    const hasNamedLines = /\[.*?\]/.test(templateColumns) || /\[.*?\]/.test(templateRows);
    if (hasNamedLines) {
      // TODO(grid): replicate named lines per slice once templates are copied over.
      return { safe: false, reason: 'named grid lines detected' };
    }

    return { safe: true };
  }

}
