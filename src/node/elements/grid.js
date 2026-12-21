import RowSplitter from './rowSplitter.js';
import * as PartsRecorder from '../modules/parts.recorder.js';
import { DECISION } from '../../journal/decisions.js';
import { LAYOUT_ISSUE } from '../../journal/layoutIssues.js';
// LEGACY(loop-guard): import { createLoopGuard } from '../../utils/loopGuard.js';

const CONSOLE_CSS_END_LABEL = `background:#999;color:#FFF;padding: 0 4px;`;

export default class Grid extends RowSplitter {
  constructor({
    config,
    DOM,
    node,
    selector,
  }) {
    super({ config, DOM, node, selector, elementKind: 'grid' });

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
   *   _currentFullPartHeight in rowSplitter.js). A whole page by default.
   */
  // * Called through split or splitWithPauses (see rowSplitter.js).
  *_splitSteps(gridNode, pageBottom, fullPageHeight, root, computedStyle, { firstFullPageHeight } = {}) {
    this._resetCurrent();

    // Flow outline (the same as for simple tables):
    // 1. Collect the grid cells and group them into grid rows. The rows of
    //    a cell that spans several rows are one grid row. A grid with empty
    //    grid rows between its cells is not split: no parts are returned,
    //    and the page layout places the grid as a whole.
    // 2. Measure the space: what is left on this page, and a full page.
    // 3. Walk the grid rows and register a new part where the next grid row
    //    does not fit. A grid row that does not fit is cut by the content of
    //    its cells with the shared row slicers, as a table row is. A block
    //    that cannot be cut, such as an image, is reduced or moved by the
    //    same rules as in the main flow (see canReduceBlockIntoSpace).
    // 4. Build the parts by cloning the grid wrapper and moving the grid
    //    rows into them.
    // 5. The original grid stays as the first part, as for a table. Grid
    //    parts have no signposts.
    // * A table part gets the signposts "(table continues on the next page)"
    // * and "(table continued)"; a grid part gets none, by decision. A table
    // * part repeats the THEAD, so it looks like a table of its own, and the
    // * signposts tell that it is not. A grid has no part that plays the role
    // * of a header, and nothing is copied into its parts: a part shows that
    // * the grid goes on by its open cut edges (clean cut classes, see
    // * markSliceCuts below). The height of a signpost is read from the config
    // * (_signpostHeight) but not used: the windows below keep no room for
    // * it (see the lines left in comments there).

    this._debug._ && console.group('%c split Grid Node', 'background:#00FFFF', gridNode);

    // LEGACY(nested-grid-order): the grids inside were handled here, before
    // the checks below that keep this grid whole. A long inner grid was
    // replaced with a note, and then the outer grid was kept whole anyway.
    // this._node.handleNestedGrids(gridNode, { fullPageHeight });

    // * The hidden cells that keep the numbers of the rows of a part are not
    // * cells (see _keepNumbersInParts).
    const gridCells = this._node.getPreparedChildren(gridNode)
      .filter(cell => !this._node.isNumberKeeper(cell));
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
      this._keepGridWhole(gridNode, layoutScan.reason);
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
    // * The row tracks each grid row takes: a grid row of a cell that spans
    // * several tracks takes them all (see getRowTrackSpan).
    const rowTracks = [];

    gridCells.forEach((gridCell) => {
      const cellStyle = this._getComputedStyleCached(gridCell);
      const rowStart = parseInt(cellStyle.gridRowStart, 10);
      const hasRowIndex = Number.isFinite(rowStart);
      const trackSpan = getRowTrackSpan(cellStyle, rowStart);
      const top = this._node.getTop(gridCell, gridNode);
      const bottom = this._node.getBottom(gridCell, gridNode);

      let startNewRow = false;

      if (!currentRows.length) {
        // 🤖 first cell always seeds the row bucket
        startNewRow = true;
      } else if (hasRowIndex && currentRowTrack != null) {
        // 🤖 when CSS explicitly names grid row tracks, rely on that index
        // * A cell of the next track that starts inside the band of the
        // * current row is covered by a cell that spans down into its track:
        // * both tracks are one grid row, so that the spanning cell is not
        // * cut between parts (see the spans below).
        // * A cell above the top of the current row comes later in the
        // * document than the rows below it (a column of cells beside them,
        // * or cells placed out of the order of the document): it starts a
        // * grid row of its own, as before spans were split.
        startNewRow = rowStart !== currentRowTrack
          && (currentRowBottom == null
            || top >= currentRowBottom - ROW_TOP_STEP
            || top < currentRowTop - ROW_TOP_STEP);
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
        rowTracks.push({ first: Infinity, last: -Infinity, span: 1 });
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
      const tracks = rowTracks[rowTracks.length - 1];
      tracks.span = Math.max(tracks.span, trackSpan);
      if (hasRowIndex) {
        tracks.first = Math.min(tracks.first, rowStart);
        tracks.last = Math.max(tracks.last, rowStart + trackSpan - 1);
      }
      // todo: span w/o 'span' keyword
      // todo: gridRowEnd/gridColumnEnd as Num/-1
      // todo: gridRowStart asNaN (named lines)
      // todo: improve "implicit row gaps"?
      // - misses within a set of starts:
      // - for example, if rowIndexSet contains {1,3,5}, and 2 and 4 are missing?
    });

    // * The grid has empty row tracks between its cells when a cell names a
    // * track beyond the tracks its grid rows take. A grid row takes the
    // * tracks between the first and the last track of its cells that name
    // * them, or as many as its tallest span.
    const trackCount = rowTracks.reduce((sum, tracks) => sum + (Number.isFinite(tracks.first)
      ? Math.max(tracks.last - tracks.first + 1, tracks.span)
      : tracks.span), 0);
    const hasImplicitRowGaps = rowIndexSet.size > 0 && Math.max(...rowIndexSet) > trackCount;
    // LEGACY(grid-span): counted one track for each grid row, so the rows of
    // a span, which are one grid row, looked like missing tracks.
    // const hasImplicitRowGaps = rowIndexSet.size > 0 && Math.max(...rowIndexSet) > currentRows.length;
    if (hasImplicitRowGaps) {
      this._debug._ && console.warn('[grid.split]', 'Unsupported implicit row gap detected; keeping grid unsplit.', { hasImplicitRowGaps });
      this._node.setInitStyle(false, gridNode, nodeComputedStyle);
      this._keepGridWhole(gridNode, 'an empty row track between the cells');
      this._debug._ && console.groupEnd();
      return [];
    }

    // * A grid inside this grid is not split: it is kept whole, or replaced
    // * with a note when it is long (see handleNestedGrids). The note exists
    // * because this splitter does not split a grid inside the one it splits.
    // * So it is done only now, when this grid is known to be split: a grid
    // * kept whole above keeps its inner grids as they are, with their
    // * content. And it is done before the heights are measured below, as
    // * a note changes them. The cells were grouped into rows above, before
    // * the notes: a note changes the height of a row, not the cells that
    // * make it.
    this._node.handleNestedGrids(gridNode, { fullPageHeight });

    // * A grid with cells that span several rows or columns is split as any
    // * other grid. A cell that spans rows reaches below the band of the row
    // * it starts in, so the band grows, and the cells of the tracks it spans
    // * start inside the band and join the same grid row (see above): the
    // * rows of a span stay together in one part, and the spanning cell is
    // * never cut between parts. A cell that spans columns stays in its row.
    // * The spans are still found, for the log. The span keyword may be in
    // * the start of the cell (grid-row: span 2), where they are not looked
    // * for: that does not matter for the split.
    this._debug._ && (hasRowSpan || hasColumnSpan) && console.log('[grid.split]', 'Grid contains row/column spans.', { hasRowSpan, hasColumnSpan });
    // LEGACY(grid-span): a grid with a span found in grid-row-end or
    // grid-column-end was not split and moved whole to the next page
    // (_fallbackMoveGridToNextPage). A grid taller than a page then went
    // past the bottom of its pages. The same grid with the span written as
    // "grid-row: span 2" was split, since the span was not found there.
    // if (hasRowSpan || hasColumnSpan) {
    //   this._debug._ && console.warn('[grid.split]', 'Grid contains row/column spans; keeping grid unsplit.', { hasRowSpan, hasColumnSpan });
    //   this._debug._ && console.groupEnd();
    //   return this._fallbackMoveGridToNextPage({ gridNode, nodeComputedStyle });
    // }

    this.log('grid.split', 'currentRows:', currentRows)

    // ** Prepare gridNode parameters for splitting
    // * What a part of the grid takes besides its rows, measured exactly in
    // * the grid itself, as for a table (see _collectCurrentTableMetrics in
    // * table.js): above the rows, from the top of the grid to the top of its
    // * first row (the top border and padding); below the rows, from the
    // * bottom of its last row to the bottom of the grid (the bottom padding
    // * and border). The bounds of a row include the margins of its cells
    // * (see _getRowBounds).
    // * This replaces an empty copy of the grid inserted to measure it
    // * (getEmptyNodeHeightByProbe): its height was rounded to a whole pixel,
    // * held the margins of the grid, which a part does not have at a cut,
    // * and was taken from the first window too, where the rows already
    // * stand below the top of the grid.
    // * The grid has these edges only where it starts and where it ends.
    // * At a cut, a part loses them (see markSliceCuts below), and gets
    // * the row gap instead when the cut is between rows (see
    // * _getExtraTopRoomOfPartAt and _getExtraBottomRoomOfRow). So the room
    // * of a part is counted with the row gap on its cut sides, and the row
    // * that ends the grid gets its own bottom edge back.
    const nodeTop = this._node.getTop(gridNode, root);
    const rowsTop = this._getRowTop(currentRows[0], gridNode);
    const rowsBottomShell = Math.max(0,
      this._node.getBottom(gridNode, gridNode) - this._getRowBottom(currentRows.at(-1), gridNode));
    const rowGap = this._getRowGap(gridNode, nodeComputedStyle);
    this._currentRowGap = rowGap;
    this._currentRowsBottomShell = rowsBottomShell;
    const partShell = rowsTop + rowGap;
    const firstPartHeight = pageBottom
      - nodeTop
      // - this._signpostHeight
      - rowGap;
    const fullPagePartHeight = fullPageHeight
      // - 2 * this._signpostHeight
      - 2 * rowGap;

    this.log('grid.split', {firstPartHeight, fullPagePartHeight});

    // * The split state: the grid, its rows and the room of a part that
    // * starts a page (see _resetSplitState in rowSplitter.js). The rows are
    // * also shared through the entries container, which collects the parts
    // * for analysis and debugging.
    this._currentElement = gridNode;
    this._currentRows = currentRows;
    this._currentFullPageHeight = fullPageHeight;
    this._currentPageFullPartHeight = fullPagePartHeight;
    this._currentFirstFullPartHeight = Number.isFinite(firstFullPageHeight)
      ? Math.min(fullPageHeight, firstFullPageHeight) - partShell
      : fullPagePartHeight;
    this._currentMovedWhole = false;
    this._currentSplitBottomLog = [];
    this._currentGridEntries = PartsRecorder.createEntries({ owner: gridNode, currentRows });
    this._currentGridRecordedParts = this._currentGridEntries;
    // FIXME: the journal of decisions (see journal/decisionJournal.js) is to
    // replace this property; it is kept until the telemetry is done, as
    // external code may read it.
    this._currentElement.__html2pdf4docRecordedParts = this._currentGridRecordedParts; // Expose for DevTools and external diagnostics
    // * The labels of the rows in the journal of decisions: "row-N" for the
    // * N-th row of the grid, "row-N/K" for the K-th piece of a cut row.
    // * A row is an array of cells, and the same array stays in the list of
    // * rows until the row is cut, so the label is kept for the array.
    this._currentRowLabels = new WeakMap();
    currentRows.forEach((row, index) => this._currentRowLabels.set(row, `row-${index + 1}`));
    this._rememberPlaces(currentRows.flat());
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
    // * The window of the current part and the starts of the parts are kept
    // * by the same methods as for a table (_updateSplitBottom and
    // * _registerPageStartAt in rowSplitter.js).

    const splitStartRowIndexes = [];
    this._currentSplitStarts = splitStartRowIndexes;
    const entries = this._currentGridEntries;
    // LEGACY(loop-guard): a count of the steps of the loop, with a limit of
    // 6 steps for each row. The split loop is now stopped by
    // _checkRowProgress (rowSplitter.js), which the table uses too.
    // //  *** #tempLoopGuard
    // //  loopGuardLimit is just a safety cap: the while-loop should process each grid row
    // //  a handful of times (tail window, full-page attempt, scaling).
    // //  Even in the worst case we don’t expect to revisit any row more than a few passes,
    // //  so we multiply the row count by 6 to give enough slack.
    // //  If the loop ever exceeds that budget, something is wrong and the guard
    // //  fires an assertion instead of spinning forever.
    // //  The budget follows the current row count: slicing a tall row replaces it
    // //  with its slices in currentRows, and the loop then visits every slice.
    // //  A single row that spans many pages becomes many rows.
    // const tickLoopGuard = createLoopGuard({
    //   label: 'grid.split',
    //   limit: () => Math.max(1, (currentRows.length || 1) * 6),
    //   assert: this._assert,
    // });

    this._updateSplitBottom(firstPartHeight, 'start with initial window');

    for (let rowIndex = 0; rowIndex < currentRows.length; rowIndex += 1) {
      // LEGACY(loop-guard): tickLoopGuard();
      // * A pause may come here, before the row (see splitWithPauses in
      // * rowSplitter.js).
      yield;

      // * A piece of a cut row starts a part of its own, and it is checked
      // * in the window of that part.
      this._startPartAtPieceOfCutRow(rowIndex, splitStartRowIndexes);

      // 🤖 Measure the row against the window; includes cached cell styles for reuse in split helpers.

      const evaluation = this._buildGridRowEvaluation({
        rows: currentRows,
        rowIndex,
        gridNode,
        splitBottom: this._currentSplitBottom,
      });

      if (!evaluation?.row) {
        this._debug._ && console.warn('[grid.split] Missing row during evaluation; keeping grid unsplit at this row.', { rowIndex });
        continue;
      }

      this._checkRowProgress(evaluation);

      if (evaluation.fitsCurrentWindow) {
        this._record(DECISION.rowFits, {
          row: evaluation.row,
          values: { rowBottom: evaluation.rowBottom, splitBottom: this._currentSplitBottom, delta: evaluation.delta },
        });
        this.log('grid.split', 'Row fits current window', { rowIndex, splitBottom: this._currentSplitBottom });
        continue;
      }

      const updatedIndex = this._resolveGridOverflowingRow({ evaluation, splitStartRowIndexes });
      // 🤖 If the cut gives no slices, _forwardOverflowFallback moves the row or scales it to a full page before we retry the row.
      if (updatedIndex < rowIndex) {
        rowIndex = Math.max(updatedIndex, -1);
      }
    }

    // * The original grid stays as the first part, with the rows before the
    // * first split. The other parts are new copies of the grid wrapper,
    // * each with the rows from its split up to the next one. The pages may
    // * already refer to the original grid, for example as the element that
    // * starts a page, and that reference must stay on the start of the grid.
    // * The table and PRE keep their original as the first part too.
    const firstPart = this._keepGridOriginalAsFirstPart({
      node: gridNode,
      entries,
      endId: splitStartRowIndexes[0],
    });
    const nextParts = splitStartRowIndexes
      .map((startId, index, array) => this._buildGridSplit({
        startId,
        endId: array[index + 1],
        node: gridNode,
        entries,
      }))
      .filter(Boolean)
      .map(result => result.part);
    const nextPartsOnPages = this._putEachPartOnNewPage(nextParts);
    this._DOM.insertAfter(gridNode, ...nextPartsOnPages);

    const splits = [firstPart, ...nextParts];
    // * The grid goes on across a cut, so the grids of the parts are open
    // * there: no border and no padding on the cut side, as the cells that
    // * are cut (see markSliceCutsInRows) and as the tables of the parts of
    // * a table. A cut between rows gets the row gap back on both sides
    // * (see _showRowGapAtCuts).
    // todo: include in user config
    this._node.markSliceCuts(splits, { clean: true });
    this._showRowGapAtCuts(splits, splitStartRowIndexes);
    this._keepRowNumbersInGridParts(splits, splitStartRowIndexes);

    this._disableGridPartsScrolling(splits, nodeComputedStyle);
    this._record(DECISION.elementLaidOut, {
      values: { parts: splits.length, movedWhole: Boolean(this._currentMovedWhole) },
    });

    this.log('grid.split', {
      splitStartRowIndexes,
      splits,
      'recordedParts': this._currentGridRecordedParts?.parts
    });

    // * The other parts are copies of the grid made while it had the styles
    // * for the split (see setInitStyle above), with the attributes that keep
    // * its own values: they get them back too.
    splits.forEach(part => this._node.setInitStyle(false, part, nodeComputedStyle));
    this._resetCurrent();
    this.logGroupEnd('split Grid Node');
    // * The pages get the parts with the page breaks between them.
    return [firstPart, ...nextPartsOnPages];
  }

  // LEGACY(grid-span): not called; it kept a grid with spans unsplit (see
  // the spans in _splitSteps).
  /**
   * A grid whose layout is not supported yet is not split. Until it is,
   * it is laid out as one block: it is marked so (protected), and the page
   * places it as a block that cannot be split, reduced to fit the page if
   * it is taller than the room it gets (see getAtomicType and
   * _placeWholeBlock in pages.js). It may become small, but nothing of it
   * goes past the bottom of a page. The user is told, on the page of the
   * grid, that its layout is not supported.
   * When such a layout is split, the case is removed from here.
   */
  _keepGridWhole(gridNode, reason) {
    this._node.markProtected(gridNode);
    this._node._context?.layoutIssues.report({
      kind: LAYOUT_ISSUE.unsupportedGridLayout,
      message: `The layout of this grid is not supported yet (${reason}). The grid is laid out as one block and reduced to fit the page if needed.`,
      element: gridNode,
    });
  }

  _fallbackMoveGridToNextPage({ gridNode, nodeComputedStyle }) {
    // 🤖 Span-heavy or otherwise unsupported layout: keep the grid intact and reset state.
    this._node.setInitStyle(false, gridNode, nodeComputedStyle);
    this._resetCurrent();
    return [];
  }

  _resetCurrent() {
    // * The split state shared with Table: the grid (_currentElement), its
    // * rows (_currentRows), the window of the current part
    // * (see _resetSplitState in rowSplitter.js).
    this._resetSplitState();
    this._currentGridEntries = undefined;
    this._currentGridRecordedParts = undefined;
    this._currentGridRowFlags = undefined;
    this._currentGridShellCache = undefined;
    this._currentRowGap = 0;
    this._currentRowsBottomShell = 0;
    this._currentFullPageHeight = undefined;
    this._gridCellLineHeightCache = new WeakMap();
    this._gridComputedStyleCache = new WeakMap();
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
    // * The row fits when its bottom is within the window. The window ends
    // * above the edge the part has below this row, if the part ends here
    // * (see _getExtraBottomRoomOfRow). The row gap below the row in the
    // * grid is not counted: a part draws its own gap at a cut.
    const windowBottom = splitBottom + this._getExtraBottomRoomOfRow(rowIndex);
    const delta = rowBottom - windowBottom;
    const tailWindowHeight = windowBottom - rowTop;
    // * When the row is cut, its first piece ends the part inside the row,
    // * where the part has no edge below. The edge below the row is then
    // * needed only where the row ends (see _getEdgeBelowRow).
    const firstPieceRoom = splitBottom + this._currentRowGap - rowTop;
    return {
      rowIndex,
      row,
      rowTop,
      rowBottom,
      nextMarker,
      delta,
      tailWindowHeight,
      firstPieceRoom,
      isLastRow: !nextRow,
      fitsCurrentWindow: delta <= 0,
      cellStyles,
    };
  }


  // * The row gap of the grid, in pixels. The browser gives it in pixels
  // * for any length. A gap in percent stays in percent in the computed
  // * style; it is taken as 0 here, and no gap is drawn at a cut then.
  _getRowGap(gridNode, style) {
    const value = style?.rowGap;
    if (!value || value === 'normal') {
      return 0;
    }
    if (!value.endsWith('px')) {
      this._debug._ && console.warn('[grid.split] The row gap is not in pixels; it is taken as 0.', { gridNode, value });
      return 0;
    }
    return Math.max(0, parseFloat(value) || 0);
  }

  // * A part of the grid has the edges of the grid only where the grid
  // * starts and ends. At a cut, the part has:
  // * - the row gap, when the cut is between rows: the part shows where one
  // *   row ends and the next one starts, as the grid does between them;
  // * - nothing, when the cut is inside a row: the cells are open there
  // *   (see markSliceCutsInRows), and the row goes on in the next part.
  // * The room of a part is counted with the row gap on both sides (see the
  // * window in _splitSteps). These two methods give the difference.

  // * A part that starts with a piece of a cut row has no edge above.
  _getExtraTopRoomOfPartAt(rowIndex) {
    return this._isRowContinuedFromAbove(rowIndex) ? this._currentRowGap : 0;
  }

  // * Below the last row, the part ends with the bottom edge of the grid
  // * (its padding and border). Below a piece of a cut row that goes on in
  // * the next part, the part has no edge.
  _getExtraBottomRoomOfRow(rowIndex) {
    if (rowIndex === (this._currentRows?.length ?? 0) - 1) {
      return this._currentRowGap - this._currentRowsBottomShell;
    }
    return this._isRowContinuedFromAbove(rowIndex + 1) ? this._currentRowGap : 0;
  }

  // * The edge below the row in the part where the row ends: the row gap
  // * at a cut between rows, or the bottom edge of the grid after its last
  // * row. The pieces of a cut row are planned without it, with the room of
  // * a part that ends inside the row, and the slicer gives it to the part
  // * where the row ends (see planCellsThatEndBeforeTheRow in getSplitPointsPerCells). So
  // * a piece that ends inside the row uses the room the gap would take.
  // * The first piece is planned for the room up to the bottom of the page
  // * (firstPieceRoom), and when the row is not cut at all, for example
  // * when a block at its end is reduced to fit, the edge is below it.
  // * The room of the first piece of a row in a part that starts with the
  // * row: the row gap is above it (or the top of the grid, when the grid
  // * moves to the next page whole), and the piece ends inside the row.
  _getRoomOfPartStartingWithRow() {
    return this._currentFullPartHeight + this._currentRowGap;
  }

  _getEdgeBelowRow(rowIndex) {
    const isLastRow = rowIndex === (this._currentRows?.length ?? 0) - 1;
    return isLastRow ? this._currentRowsBottomShell : this._currentRowGap;
  }

  // * The cells keep their numbers in the parts (see _keepNumbersInParts).
  // * A grid row is counted by its cells: the period is 12 rows.
  _keepRowNumbersInGridParts(parts, splitStartRowIndexes) {
    const rows = this._currentRows;
    if (parts.length !== splitStartRowIndexes.length + 1) {
      return;
    }
    const columns = rows[0]?.length || 1;
    // * The hidden cells have the tag of the cells, for `:nth-of-type`.
    const tag = (rows[0]?.[0]?.tagName || 'div').toLowerCase();
    this._keepNumbersInParts({
      parts: parts.map((part, i) => ({
        container: part,
        first: this._getSourceRow(rows[i === 0 ? 0 : splitStartRowIndexes[i - 1]])?.[0],
        last: this._getSourceRow(rows[(i < splitStartRowIndexes.length ? splitStartRowIndexes[i] : rows.length) - 1])?.at(-1),
      })),
      period: 12 * columns,
      createHidden: () => this._node.create(tag),
    });
  }

  // * Draws the row gap at each cut between rows: at the bottom of the part
  // * before the cut and at the top of the part after it. The parts are open
  // * at a cut (see markSliceCuts), so the padding of the part is free for
  // * it, and the background of the grid shows through it, as through the
  // * gap between rows in the grid. At a cut inside a row, nothing is drawn.
  _showRowGapAtCuts(parts, splitStartRowIndexes) {
    const gap = this._currentRowGap;
    if (!(gap > 0) || parts.length !== splitStartRowIndexes.length + 1) {
      return;
    }
    const padding = [`${gap}px`, 'important'];
    splitStartRowIndexes.forEach((start, index) => {
      if (this._isRowContinuedFromAbove(start)) {
        return;
      }
      this._DOM.setStyles(parts[index], { 'padding-bottom': padding });
      this._DOM.setStyles(parts[index + 1], { 'padding-top': padding });
    });
  }

  _resolveGridOverflowingRow({ evaluation, splitStartRowIndexes }) {
    // * A grid with row spans is not split at all (see _scanGridLayout),
    // * so a row here never spans other rows: it is either cut, or, when it
    // * is already a piece of a cut row, moved or scaled.
    if (!this._isGridRowSlice(evaluation.row)) {
      return this._resolveGridSplittableRow({ evaluation, splitStartRowIndexes });
    }
    // * A piece of a cut row is sized for a full page: when it does not fit
    // * in the rest of the window, it moves to the next page, and it is
    // * reduced only when it does not fit in a full page either
    // * (see decideRowOverflow).
    return this._forwardOverflowFallback({
      rowIndex: evaluation.rowIndex,
      row: evaluation.row,
      availableRowHeight: evaluation.tailWindowHeight,
      splitStartRowIndexes,
      reasonTail: 'Grid slice overflow — move row to next page',
      reasonFull: 'Grid slice overflow — scaled cells to full page',
      branch: 'alreadySliced',
    });
  }

  _resolveGridSplittableRow({ evaluation, splitStartRowIndexes }) {
    const { rowIndex } = evaluation;

    this._debug._ && console.group('%c[grid.split] cut a row that does not fit', 'color:#0080ff', {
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
      return this._forwardOverflowFallback({
        rowIndex: evaluation.rowIndex,
        row: evaluation.row,
        splitStartRowIndexes,
        availableRowHeight: evaluation.tailWindowHeight,
        branch: 'metricsMissing',
        reasonTail: 'Grid row metrics missing — move row to next page',
        reasonFull: 'Grid row metrics missing — scaled cells to full page',
      });
    }

    const budget = this._node.paginationCalculateRowSplitBudget({
      // * The first piece ends the part inside the row (see
      // * _getEdgeBelowRow). When it moves to a new part, that part starts
      // * with the row: the row gap is above it, and nothing is below it.
      tailWindowHeight: evaluation.firstPieceRoom,
      minMeaningfulRowSpace,
      fullPartHeight: this._getRoomOfPartStartingWithRow(),
      debug: this._debug,
    });

    // * A row after no-hanging rows is placed before any slicing.
    const placedIndex = this._placeRowAfterNoHangingRows({
      evaluation,
      splitStartRowIndexes,
      budget,
    });
    if (placedIndex != null) {
      this.logGroupEnd('[grid.split] cut a row that does not fit');
      return placedIndex;
    }

    const splitResult = this._cutCurrentGridRow({
      row: evaluation.row,
      rowIndex,
      cellStyles: evaluation.cellStyles,
      firstPartHeight: budget.firstPartHeight,
    });

    // * Shared post-processing: replace the row with its pieces
    // * (see _replaceRowWithPieces), place them, or fall back when the row
    // * is not cut.
    const updatedIndex = this._applyRowSplitResult({
      evaluation,
      splitResult,
      insufficientRemainingWindow: budget.insufficientRemainingWindow,
      splitStartRowIndexes,
      reasonTail: 'Grid split failed — move row to next page',
      reasonFull: 'Grid split failed — scaled cells to full page',
    });

    this.logGroupEnd('[grid.split] cut a row that does not fit');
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
    const { rowIndex, row, firstPieceRoom } = evaluation;
    const rows = this._currentRows;
    const currentPartStart = this._getPartStartOfRow(rowIndex, splitStartRowIndexes, 0);
    const previousRowIsOnThisPage = rowIndex - 1 >= currentPartStart;
    if (!previousRowIsOnThisPage || !this._isGridRowNoHanging(rows?.[rowIndex - 1])) {
      return null;
    }

    // * The window has space for at least two lines of text
    // * (insufficientRemainingWindow is not set), see step 1.
    const canAskSlicer = !budget.insufficientRemainingWindow;

    // * 1. The row starts on this page.
    const rowStart = canAskSlicer ? this._fitGridRowStart(evaluation, firstPieceRoom) : null;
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
      ? this._fitGridRowStart(evaluation, firstPieceRoom, { minReductionRatio: 0, isBestWindow: true })
      : null;
    if (reducedRowStart?.startsInWindow) {
      this._record(DECISION.rowReducedBeyondLimitAfterNoHanging, { row, level: 'warning' });
      // * The layout issue writes the warning to the console too.
      this._node._context?.layoutIssues.report({
        kind: LAYOUT_ISSUE.rowReducedBeyondLimitAfterNoHanging,
        message: 'A grid row after a no-hanging row was reduced beyond the usual limit, so that the no-hanging row does not stay alone on a page.',
        element: row[0],
      });
      // * The loop measures the row again when it fits whole now;
      // * otherwise its first piece fits, and the row is sliced as usual.
      return reducedRowStart.fitsWhole ? rowIndex - 1 : null;
    }
    // * This happens only when the no-hanging rows take almost the whole
    // * page: under them there is no room even for the start of the row
    // * after them. Then nothing better can be done here.
    this._record(DECISION.noHangingRowMayStayAlone, { row: rows[rowIndex - 1], level: 'warning' });
    this._node._context?.layoutIssues.report({
      kind: LAYOUT_ISSUE.noHangingRowMayStayAlone,
      message: 'A no-hanging grid row may stay alone on a page: the grid row after it does not fit under it even reduced.',
      element: rows[rowIndex - 1][0],
    });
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
      this._getRoomOfRow(rowIndex, windowHeight),
      this._currentElement,
      { minReductionRatio, isBestWindow },
    ) || {};
    const startsInWindow = isFirstPartEmptyInAnyCell === false;
    if (startsInWindow) {
      this._node.applyCellReductions(reductions);
      this._recordBlockReductions(row, reductions);
    }
    const fitsWhole = Boolean(isFirstPartReduced) && Boolean(this._buildGridRowEvaluation({
      rows: this._currentRows,
      rowIndex,
      gridNode: this._currentElement,
      splitBottom: this._currentSplitBottom,
    })?.fitsCurrentWindow);
    return {
      startsInWindow,
      fitsWhole,
    };
  }

  _findNoHangingPageStart(rowIndex, splitStartRowIndexes) {
    const rows = this._currentRows;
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
      && !this._currentMovedWhole
      && this._currentSplitBottom < this._currentFullPartHeight;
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
    // * A row of a grid is not an element: it is a set of items that the CSS
    // * of the page puts side by side, and another style can lay out the same
    // * markup in another way. So the no-hanging mark belongs to the element
    // * that has it, not to the row where the CSS has put it. For example,
    // * a table-like view (as in StrictDoc) turns a block that was a whole
    // * line into a label, a key next to its field in the same row. The mark
    // * still says "keep me with what follows", but what follows the key is
    // * its field, in the same row. If one marked cell made the whole row
    // * no-hanging, the whole row with the field would be kept with the next
    // * row, which the author did not ask for. Only when all the items of
    // * the row are marked, the row as a whole carries the signal.
    // * (An empty cell next to a marked one is not an exception: the library
    // * does not control the CSS, so it does not guess which cell is the key.)
    return Array.isArray(row)
      && row.length > 0
      && row.every(cell => this._node.isNoHanging(cell));
  }

  // * The room of the parts a row goes into when it is cut, for the slicer
  // * (see getSplitPointsPerCells): the first piece has the given room
  // * in the current window; a part that starts with the row has the row gap
  // * above it; each next piece starts a new page with nothing above it;
  // * the part where the row ends has the edge below the row.
  _getRoomOfRow(rowIndex, firstPartHeight) {
    return {
      first: firstPartHeight,
      startsPart: this._getRoomOfPartStartingWithRow(),
      goesOn: this._currentFullPageHeight,
      endBelow: this._getEdgeBelowRow(rowIndex),
    };
  }

  _cutCurrentGridRow({ row, rowIndex, cellStyles, firstPartHeight }) {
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

    const cut = this._node.paginationCutRowCells({
      cells,
      shells,
      parentForSplit: this._currentElement,
      room: this._getRoomOfRow(rowIndex, firstPartHeight),
      debug: this._debug,
    });

    this._recordBlockReductions(row, cut.reductions);

    const newRows = this._assembleGridRowPieces({ row, cells, cellPieces: cut.cellPieces });

    // * A row that is not cut but whose first block the slicer reduced is
    // * measured again (see classifyRowSplitResult). It is marked as a slice,
    // * so that when it still does not fit, it is moved or reduced as a whole
    // * and not cut again: a new cut would plan the same reduction again.
    // * A row that is not cut and not reduced keeps no mark: on the next page
    // * it is a row like the others, and it may be cut there. A row that is
    // * cut is replaced by its pieces, which are marked on their own.
    !newRows.length && cut.isFirstPartReduced && cells.forEach(cell => this._node.markSlice(cell));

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

  _replaceRowWithPieces({ evaluation, newRows }) {
    // * The cells of the slices are already in the grid
    // * (see _assembleGridRowPieces), so only the original cells are removed here.
    // * The list of rows is updated once, in _replaceCurrentGridRowWithSlices:
    // * updating it twice would put the slices into the list twice.
    // * A grid does not absorb a short last piece (there is no bottom signpost
    // * to give back in a grid part).
    this._removeOriginalGridRowCells(evaluation.row);
    this._replaceCurrentGridRowWithSlices(evaluation.rowIndex, newRows);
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
    // * (see _recordRowCut).
    if (!Array.isArray(this._currentRows)) return;
    this._recordRowCut(this._currentRows[rowIndex], rowSlices);
    this._node.replaceCurrentRowsAfterRowSplit({
      currentRows: this._currentRows,
      index: rowIndex,
      rowSlices,
    });
    if (this._currentGridEntries) {
      this._currentGridEntries.currentRows = this._currentRows;
    }
    if (this._currentGridRecordedParts) {
      this._currentGridRecordedParts.currentRows = this._currentRows;
    }
    // * The flags of the structure of the rows are computed again after each
    // * cut. This reads the attributes of the cells only, with no layout.
    // * Nothing reads these flags yet.
    this._currentGridRowFlags = this._node.computeRowFlags({
      rows: this._currentRows,
      DOM: this._DOM,
    });
  }

  _scaleProblematicCellsToHeight(cells, targetHeight) {
    // * Reduces the content of the cells of a grid row (an array of cells)
    // * so that the row fits in the target height (see
    // * paginationScaleCellsToHeight). Returns true when something is reduced.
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

  // * endId is undefined for the last part: its rows go up to the end of the grid.
  _buildGridSplit({ startId, endId, node, entries }) {
    const currentRows = entries?.currentRows || this._currentRows || [];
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
    const part = this._createGridSlice({ startId, endId, node, entries });
    const telemetryRows = this._collectGridTelemetryRows(currentRows, startId, endId);
    this._recordGridPart(part, {
      startId,
      endId: endId ?? currentRows.length,
      type: 'slice',
      rows: telemetryRows,
    });
    return { part, telemetryRows };
  }

  // * Creates a part that is not the first one: a copy of the grid wrapper
  // * with the grid rows [startId, endId) moved into it.
  // * The caller inserts it after the original grid.
  _createGridSlice({ startId, endId, node, entries }) {
    // We do not wrap with createWithFlagNoBreak to avoid CSS breakage; clone wrapper instead.
    // * createSliceWrapper also clears a possible page start mark on the copy:
    // * the mark stays on the original grid, the first part.
    const part = this._node.createSliceWrapper(node);
    this._node.copyNodeWidth(part, node);

    const currentRows = entries?.currentRows || this._currentRows || [];
    // currentRows arrive via the shared entries container; fallback keeps older callers working.

    // Allow the DOM module to tell us what counts as an element.
    // The cells may be plain HTMLElements or wrappers returned by getPreparedChildren,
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

    this._placeCellsInPartTracks(partEntries);
    this._DOM.insertAtEnd(part, ...partEntries);
    return part;
  }

  // * A cell that names its row line (grid-row: 5, or 5 / span 2) keeps it
  // * when it moves to a part, and the part is a grid of its own: its first
  // * row would stand at line 5, below four empty tracks, and the cells that
  // * do not name a line would fill the first track instead. So the lines
  // * of the cells of a part are counted again from the first track of the
  // * part: a cell gets its line less the line of the first track, plus one.
  // * The columns are kept. The lines are read from the computed styles,
  // * while the cells are still in the grid in the document, and are set
  // * in the styles of the cells.
  _placeCellsInPartTracks(cells) {
    const lines = cells.map(cell => {
      const style = this._DOM.getComputedStyle(cell);
      return {
        cell,
        start: parseInt(style.gridRowStart, 10),
        end: style.gridRowEnd,
      };
    });
    const firstTrack = Math.min(...lines.map(({ start }) => start).filter(Number.isFinite));
    if (!Number.isFinite(firstTrack) || firstTrack === 1) {
      return;
    }
    const shift = firstTrack - 1;
    lines.forEach(({ cell, start, end }) => {
      if (!Number.isFinite(start)) {
        return;
      }
      const endLine = parseInt(end, 10);
      this._DOM.setStyles(cell, {
        gridRowStart: String(start - shift),
        // * An end line that is a number moves with the start; a span or
        // * auto stays as it is.
        ...(Number.isFinite(endLine) && !/span/.test(end) ? { gridRowEnd: String(endLine - shift) } : {}),
      });
    });
  }

  // * The first part is the original grid node, left in place (flagged no-break),
  // * with the grid rows before endId. The rows after it move to the other parts.
  // * endId is undefined when the grid has one part.
  _keepGridOriginalAsFirstPart({ node, entries, endId }) {
    const firstPart = node;
    this._node.markNoBreak(firstPart);
    this._node.markCutPiece(firstPart);

    const currentRows = entries?.currentRows || this._currentRows || [];
    const telemetryRows = this._collectGridTelemetryRows(currentRows, 0, endId);
    this._recordGridPart(firstPart, {
      startId: 0,
      endId: endId ?? currentRows.length,
      type: 'first',
      rows: telemetryRows,
    });
    return firstPart;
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
    // * The height above the content of each cell (its top border and
    // * padding) is kept in `parts`, as getTableRowShellHeights keeps it for
    // * a table row: the slicer counts the positions in a cell from the top
    // * of its content (see rootContentTop in getSplitPoints), and takes it
    // * from here instead of putting a probe into the cell. Grid items do not
    // * share borders, so the styles give it; the layout keeps it in units of
    // * 1/64 px, so it may differ from the styles by less than that.
    // * The margins are kept there too. The cuts of a row take away the
    // * margin, border and padding of a cell on the cut sides, and the
    // * slicer counts them only where the row starts and where the content
    // * of the cell ends (see getSplitPointsPerCells).
    const parts = [];
    const shells = cells.map((cell, index) => {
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
      parts[index] = { top: borderTop + paddingTop, marginTop: Math.max(0, marginTop), marginBottom: Math.max(0, marginBottom) };

      // Avoid probe-based content measurements in grids: stretched rows make probes misleading.
      // Shell here is strictly padding+border, with margins added separately.
      const shell = Math.max(0, paddingBorder);
      // 🤖 Align with Table: ensure shell always covers padding/border + margin so slicing budgets remain conservative.
      return Math.max(0, shell + margin);
    });
    shells.parts = parts;
    return shells;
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

  // * A new part starts at the top of its first row, which is the top of
  // * the highest cell of the row (see _updateSplitBottom in rowSplitter.js).
  // * The cells of a row may start at different heights (align-items: end
  // * or center), so the top of one cell is not enough: counted from a cell
  // * that starts lower, the window would reach past the bottom of the page.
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

    // * The values are computed: the browser gives the tracks of the grid in
    // * pixels, so auto-fill, auto-fit and fit-content are not seen here.
    // * Such a grid has plain columns then, and it is split as any other.
    // * Only subgrid and the names of the lines stay in the computed values.
    // * In the same way, "row dense" is computed as "dense", and it is found
    // * by the check of the flow above.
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

/**
 * How many row tracks a grid cell takes: the number of a span ("span 2",
 * in the start or in the end of the cell), or the distance from its start
 * line to its end line when both are numbers. Otherwise one.
 *
 * @param {CSSStyleDeclaration} cellStyle - the computed style of the cell
 * @param {number} rowStart - the start line of the cell, NaN when it is
 *   not a number
 * @returns {number}
 */
function getRowTrackSpan(cellStyle, rowStart) {
  const span = /span\s+(\d+)/.exec(`${cellStyle.gridRowStart} ${cellStyle.gridRowEnd}`);
  if (span) {
    return Math.max(1, parseInt(span[1], 10));
  }
  const rowEnd = parseInt(cellStyle.gridRowEnd, 10);
  if (Number.isFinite(rowStart) && Number.isFinite(rowEnd) && rowEnd > rowStart) {
    return rowEnd - rowStart;
  }
  return 1;
}
